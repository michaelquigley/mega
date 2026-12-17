package central

import (
	"errors"
	"mime"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/ui"
)

const (
	// cookieName carries the session's secret. the __Host- prefix makes a
	// browser hold it to this host, over HTTPS, at every path.
	cookieName = "__Host-mega"
	// csrfHeader carries csrfToken with every change a signed-in page asks for.
	csrfHeader = "Mega-CSRF"

	maxSignInBody = 4096

	defaultHeartbeat  = 20 * time.Second
	streamWriteWait   = 10 * time.Second
	streamReadLimit   = 4096
	heartbeatsPerRead = 3 // a peer may miss this many heartbeats before it is presumed gone
)

// the codes a refusal carries, which the page reads.
const (
	codeSignedOut = "signed_out"
	codeRefused   = "refused"
	codeTooMany   = "too_many"
	codeInvalid   = "invalid"
	codeForbidden = "forbidden"
	codeNotFound  = "not_found"
	codeInternal  = "internal"
)

// Options is what a central needs beyond its store.
type Options struct {
	// Origin is where browsers reach central, such as
	// https://mega.hq.example: what a request's Host and Origin must match.
	Origin string
	// Exit ends the process at the first write to the store that fails,
	// since what the store then holds is not known until it is read again.
	Exit func(reason error)
}

// Server is central's browser side: sign-in, and what a signed-in page reads.
type Server struct {
	origin    string
	host      string
	sessions  *sessions
	upgrader  websocket.Upgrader
	heartbeat time.Duration
	// upgraded is called between a stream's upgrade and its registration, for
	// a test to end the session there.
	upgraded func()
}

// New is a central over a store whose account is set up.
func New(store *Store, opts Options) (*Server, error) {
	if store.Account() == nil {
		return nil, errors.New("no account is set up")
	}
	if opts.Exit == nil {
		return nil, errors.New("central needs an Exit")
	}
	origin, err := url.Parse(opts.Origin)
	if err != nil {
		return nil, err
	}
	return &Server{
		origin:    opts.Origin,
		host:      origin.Host,
		sessions:  &sessions{store: store, sockets: map[*websocket.Conn]string{}, exit: opts.Exit, now: time.Now},
		heartbeat: defaultHeartbeat,
		upgraded:  func() {},
	}, nil
}

// Handler serves the page to anyone, the session's status and sign-in to the
// page, and everything else only to a signed-in one.
func (s *Server) Handler() http.Handler {
	api := http.NewServeMux()
	api.HandleFunc("GET /api/session", s.status)
	api.HandleFunc("POST /api/session", s.signIn)
	api.HandleFunc("DELETE /api/session", s.signedIn(s.signOut))
	api.HandleFunc("GET /api/stream", s.signedIn(s.stream))
	api.HandleFunc("/api/", s.signedIn(func(w http.ResponseWriter, r *http.Request, _ Session) {
		refuse(w, r, http.StatusNotFound, codeNotFound, "central has no such route")
	}))
	return s.guard(ui.Central(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		api.ServeHTTP(w, r)
	})))
}

// guard holds every request to the configured host, and to the configured
// origin. a browser names the origin on every change and every WebSocket
// upgrade, so one that comes without is refused; it may leave it off a read.
func (s *Server) guard(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.EqualFold(r.Host, s.host) {
			refuse(w, r, http.StatusForbidden, codeForbidden, "forbidden host")
			return
		}
		origin := r.Header.Get("Origin")
		if needed := changes(r) || websocket.IsWebSocketUpgrade(r); (needed || origin != "") && origin != s.origin {
			refuse(w, r, http.StatusForbidden, codeForbidden, "forbidden origin")
			return
		}
		next.ServeHTTP(w, r)
	})
}

// changes is whether a request asks for a change rather than a read.
func changes(r *http.Request) bool {
	return r.Method != http.MethodGet && r.Method != http.MethodHead
}

// signedIn lets a request through with the session its cookie belongs to,
// and a change only with that session's token.
func (s *Server) signedIn(next func(http.ResponseWriter, *http.Request, Session)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		secret := presented(r)
		session, ok := s.sessions.find(secret)
		if !ok {
			refuse(w, r, http.StatusUnauthorized, codeSignedOut, "sign in first")
			return
		}
		if changes(r) && r.Header.Get(csrfHeader) != csrfToken(secret) {
			refuse(w, r, http.StatusForbidden, codeForbidden, "the request does not carry this session's token")
			return
		}
		next(w, r, session)
	}
}

// presented is the secret in the request's cookie, or nothing.
func presented(r *http.Request) string {
	cookie, err := r.Cookie(cookieName)
	if err != nil {
		return ""
	}
	return cookie.Value
}

// sessionStatus is what a page learns of its own sign-in. the cookie's
// secret is never in it.
type sessionStatus struct {
	SignedIn bool
	ID       string `dd:",+omitempty"`
	Csrf     string `dd:",+omitempty"`
}

func (s *Server) status(w http.ResponseWriter, r *http.Request) {
	secret := presented(r)
	session, ok := s.sessions.find(secret)
	if !ok {
		writeJSON(w, r, http.StatusOK, &sessionStatus{})
		return
	}
	writeJSON(w, r, http.StatusOK, &sessionStatus{SignedIn: true, ID: session.ID, Csrf: csrfToken(secret)})
}

type signInRequest struct {
	Username string
	Password string
}

func (s *Server) signIn(w http.ResponseWriter, r *http.Request) {
	if kind, _, err := mime.ParseMediaType(r.Header.Get("Content-Type")); err != nil || kind != "application/json" {
		refuse(w, r, http.StatusUnsupportedMediaType, codeInvalid, "sign-in takes JSON")
		return
	}
	var asked signInRequest
	if err := dd.BindJSONReader(&asked, http.MaxBytesReader(w, r.Body, maxSignInBody)); err != nil {
		// the error may quote the body, which holds a password.
		refuse(w, r, http.StatusBadRequest, codeInvalid, "the sign-in could not be read")
		return
	}
	session, secret, err := s.sessions.signIn(asked.Username, asked.Password, presented(r))
	switch {
	case errors.Is(err, errBadSignIn):
		dl.Warnf("a sign-in was refused")
		refuse(w, r, http.StatusUnauthorized, codeRefused, err.Error())
		return
	case errors.Is(err, errTooMany):
		refuse(w, r, http.StatusTooManyRequests, codeTooMany, err.Error())
		return
	case err != nil:
		dl.Errorf("signing in: %v", err)
		refuse(w, r, http.StatusInternalServerError, codeInternal, "central could not sign you in")
		return
	}
	dl.Infof("signed in, session '%s'", session.ID)
	http.SetCookie(w, sessionCookie(secret, int(sessionLength/time.Second)))
	writeJSON(w, r, http.StatusOK, &sessionStatus{SignedIn: true, ID: session.ID, Csrf: csrfToken(secret)})
}

func (s *Server) signOut(w http.ResponseWriter, r *http.Request, session Session) {
	if err := s.sessions.signOut(session); err != nil {
		dl.Errorf("signing out: %v", err)
		refuse(w, r, http.StatusInternalServerError, codeInternal, "central could not sign you out")
		return
	}
	dl.Infof("signed out, session '%s'", session.ID)
	http.SetCookie(w, sessionCookie("", -1))
	w.WriteHeader(http.StatusNoContent)
}

func sessionCookie(secret string, maxAge int) *http.Cookie {
	return &http.Cookie{Name: cookieName, Value: secret, Path: "/", MaxAge: maxAge, Secure: true, HttpOnly: true, SameSite: http.SameSiteStrictMode}
}

type errorBody struct {
	Code    string
	Message string
}

func refuse(w http.ResponseWriter, r *http.Request, status int, code, message string) {
	writeJSON(w, r, status, &errorBody{Code: code, Message: message})
}

func writeJSON(w http.ResponseWriter, r *http.Request, status int, body any) {
	data, err := dd.UnbindJSON(body)
	if err != nil {
		dl.Errorf("encoding response for '%s %s': %v", r.Method, r.URL.Path, err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if _, err := w.Write(data); err != nil {
		dl.Debugf("writing response for '%s %s': %v", r.Method, r.URL.Path, err)
	}
}
