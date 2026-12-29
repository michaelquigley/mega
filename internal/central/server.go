package central

import (
	"context"
	"errors"
	"mime"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/ui"
)

const (
	// cookieName carries the session's secret. the __Host- prefix makes a
	// browser hold it to this host, over HTTPS, at every path.
	cookieName = "__Host-mega"
	// csrfHeader carries csrfToken with every change a signed-in page asks for.
	csrfHeader = "Mega-CSRF"

	// maxBody bounds what any request to central may carry.
	maxBody = 4096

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
	codeConflict  = "conflict"
	codeForbidden = "forbidden"
	codeNotFound  = "not_found"
	codeInternal  = "internal"
	// codeNotLive is a machine that could not be asked, or did not answer.
	codeNotLive = "environment_not_live"
)

// Options is what a central needs beyond its store.
type Options struct {
	// Origin is where browsers reach central, such as
	// https://mega.hq.example: what a request's Host and Origin must match.
	Origin string
	// EnrollAt is what the page gives the operator to run 'mega enroll' with:
	// the host and, where it is not the default, the UDP port.
	EnrollAt string
	// About is what central says of its own build.
	About server.About
	// Exit ends the process at the first write to the store that fails,
	// since what the store then holds is not known until it is read again.
	Exit func(reason error)
}

// Server is central's two sides: the page a browser signs in to, and the
// environments that connect to it.
type Server struct {
	origin   string
	host     string
	enrollAt string
	about    server.About
	zone     string
	// run tells this run of central from any other.
	run          string
	sessions     *sessions
	environments *environments
	// protocol is the version central speaks with environments.
	protocol  int
	upgrader  websocket.Upgrader
	heartbeat time.Duration
	pace      pace
	// ending is closed once a page has shut central itself down.
	ending   chan struct{}
	endingAt sync.Once
	// upgraded is called between a stream's upgrade and its registration, for
	// a test to end the session there. awaiting is called as an action starts
	// to wait for a stream, with what ends the wait, and deciding just before
	// it is decided whether its first byte goes, for a test to hold either.
	upgraded func()
	awaiting func(context.Context)
	deciding func()
	// afterFunc calls f once d has passed, unless what it returns is called
	// first. a test keeps the time.
	afterFunc func(d time.Duration, f func()) func() bool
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
	store.failed = opts.Exit
	sessions := &sessions{store: store, sockets: map[*websocket.Conn]socket{}, now: time.Now}
	return &Server{
		origin:   opts.Origin,
		host:     origin.Host,
		enrollAt: opts.EnrollAt,
		about:    opts.About,
		zone:     server.TimeZone(os.LookupEnv, time.Now()),
		run:      registry.NewID(),
		sessions: sessions,
		environments: &environments{
			store:    store,
			tokens:   map[string]invitation{},
			machines: map[string]*machine{},
			began:    time.Now(),
			now:      time.Now,
			stats:    (*quic.Conn).ConnectionStats,
			publish:  sessions.publish,
		},
		protocol:  link.Version,
		heartbeat: defaultHeartbeat,
		pace:      defaultPace,
		ending:    make(chan struct{}),
		upgraded:  func() {},
		awaiting:  func(context.Context) {},
		deciding:  func() {},
		afterFunc: func(d time.Duration, f func()) func() bool { return time.AfterFunc(d, f).Stop },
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
	api.HandleFunc("GET /api/state", s.signedIn(s.state))
	api.HandleFunc("GET /api/version", s.signedIn(s.version))
	api.HandleFunc("GET /api/activity", s.signedIn(s.activity))
	api.HandleFunc("POST /api/shutdown", s.signedIn(s.shutDownCentral))
	for _, rt := range routes {
		switch rt.place {
		case read:
			api.HandleFunc(rt.pattern(), s.signedIn(s.pass(rt)))
		case action:
			api.HandleFunc(rt.pattern(), s.signedIn(s.act(rt)))
		}
	}
	api.HandleFunc("POST /api/environments", s.signedIn(s.addEnvironment))
	api.HandleFunc("PATCH /api/environments/{id}", s.signedIn(s.renameEnvironment))
	api.HandleFunc("DELETE /api/environments/{id}", s.signedIn(s.revokeEnvironment))
	api.HandleFunc("POST /api/environments/{id}/projects", s.signedIn(s.registerProject))
	api.HandleFunc("POST /api/environments/{id}/shutdown", s.signedIn(s.shutDown))
	api.HandleFunc("POST /api/workspaces", s.signedIn(s.createWorkspace))
	api.HandleFunc("PATCH /api/workspaces/{id}", s.signedIn(s.updateWorkspace))
	api.HandleFunc("DELETE /api/workspaces/{id}", s.signedIn(s.deleteWorkspace))
	api.HandleFunc("PUT /api/workspaces/{id}/projects/{projectID}", s.signedIn(s.joinWorkspace))
	api.HandleFunc("DELETE /api/workspaces/{id}/projects/{projectID}", s.signedIn(s.leaveWorkspace))
	api.HandleFunc("PATCH /api/workspaces/{id}/projects/{projectID}", s.signedIn(s.starInWorkspace))
	api.HandleFunc("PUT /api/stars/{id}", s.signedIn(s.starProject))
	api.HandleFunc("DELETE /api/stars/{id}", s.signedIn(s.starProject))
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
	if err := dd.BindJSONReader(&asked, http.MaxBytesReader(w, r.Body, maxBody)); err != nil {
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

// version is central's own build. a machine's is its own read.
func (s *Server) version(w http.ResponseWriter, r *http.Request, _ Session) {
	writeJSON(w, r, http.StatusOK, &s.about)
}

// ShutdownRequested is closed once a page has shut central itself down.
func (s *Server) ShutdownRequested() <-chan struct{} {
	return s.ending
}

// shutDownCentral ends central itself (POST /api/shutdown), as SIGTERM does.
// it waits for no agent, since every machine works on without central, and
// starting it again is its service manager's. a machine's own shutdown is
// shutDown.
func (s *Server) shutDownCentral(w http.ResponseWriter, _ *http.Request, _ Session) {
	w.WriteHeader(http.StatusAccepted)
	s.endingAt.Do(func() { close(s.ending) })
}

type nameRequest struct {
	Name string
}

// invitationView is the one answer a token is ever in, with the name as
// central took it and the id the machine will have.
type invitationView struct {
	ID    string
	Name  string
	Token string
}

func (s *Server) addEnvironment(w http.ResponseWriter, r *http.Request, _ Session) {
	var asked nameRequest
	if !readJSON(w, r, &asked) {
		return
	}
	invited, token, err := s.environments.invite(asked.Name)
	if err != nil {
		refuseAsked(w, r, err)
		return
	}
	dl.Infof("a token was issued for a machine to enroll as '%s'", invited.name)
	writeJSON(w, r, http.StatusCreated, &invitationView{ID: invited.id, Name: invited.name, Token: token})
}

func (s *Server) renameEnvironment(w http.ResponseWriter, r *http.Request, _ Session) {
	var asked nameRequest
	if !readJSON(w, r, &asked) {
		return
	}
	if err := s.environments.rename(r.PathValue("id"), asked.Name); err != nil {
		refuseAsked(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) revokeEnvironment(w http.ResponseWriter, r *http.Request, _ Session) {
	id := r.PathValue("id")
	if err := s.environments.revoke(id); err != nil {
		refuseAsked(w, r, err)
		return
	}
	dl.Infof("revoked environment '%s'", id)
	w.WriteHeader(http.StatusNoContent)
}

func readJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	if err := dd.BindJSONReader(target, http.MaxBytesReader(w, r.Body, maxBody)); err != nil {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "the request could not be read")
		return false
	}
	return true
}

// refuseAsked answers what was asked of an environment and not done.
func refuseAsked(w http.ResponseWriter, r *http.Request, err error) {
	var taken nameTaken
	var away notLive
	var refused *refusal
	switch {
	case errors.As(err, &refused):
		refuse(w, r, refused.status, refused.code, refused.message)
	case errors.Is(err, errBadName):
		refuse(w, r, http.StatusBadRequest, codeInvalid, err.Error())
	case errors.As(err, &taken):
		refuse(w, r, http.StatusConflict, codeConflict, err.Error())
	case errors.As(err, &away):
		refuse(w, r, http.StatusServiceUnavailable, codeNotLive, err.Error())
	case errors.Is(err, errNoStream):
		refuse(w, r, http.StatusServiceUnavailable, codeNotLive, err.Error())
	case errors.Is(err, errNoEnvironment), errors.Is(err, errNotHere):
		refuse(w, r, http.StatusNotFound, codeNotFound, err.Error())
	default:
		dl.Errorf("'%s %s': %v", r.Method, r.URL.Path, err)
		refuse(w, r, http.StatusInternalServerError, codeInternal, "central could not make the change")
	}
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
