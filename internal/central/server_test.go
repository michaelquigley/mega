package central

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/michaelquigley/mega/internal/durable"
)

const testOrigin = "https://mega.example"

// rig is a central behind a plain HTTP test server, which the requests below
// reach as a proxy would: with the public host and the browser's origin.
type rig struct {
	t      *testing.T
	server *Server
	http   *httptest.Server
	exits  atomic.Int32
	skew   atomic.Int64 // what is added to the time, in nanoseconds
}

func newRig(t *testing.T, store *Store) *rig {
	t.Helper()
	r := &rig{t: t}
	server, err := New(store, Options{Origin: testOrigin, Exit: func(error) { r.exits.Add(1) }})
	if err != nil {
		t.Fatal(err)
	}
	server.sessions.now = func() time.Time { return time.Now().Add(time.Duration(r.skew.Load())) }
	r.server = server
	r.http = httptest.NewServer(server.Handler())
	t.Cleanup(r.http.Close)
	return r
}

// browser is one browser's cookie and what its page knows of its session.
type browser struct {
	cookie string
	id     string
	csrf   string
}

type answer struct {
	status  int
	header  http.Header
	cookies []*http.Cookie
	body    struct {
		SignedIn bool `json:"signed_in"`
		ID       string
		Csrf     string
		Code     string
		Message  string
	}
	raw string
}

// ask sends one request as the browser's page would, changed by edit.
func (r *rig) ask(b browser, method, path, body string, edit func(*http.Request)) answer {
	r.t.Helper()
	req, err := http.NewRequest(method, r.http.URL+path, strings.NewReader(body))
	if err != nil {
		r.t.Fatal(err)
	}
	req.Host = strings.TrimPrefix(testOrigin, "https://")
	if method != http.MethodGet {
		req.Header.Set("Origin", testOrigin)
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set(csrfHeader, b.csrf)
	}
	if b.cookie != "" {
		req.AddCookie(&http.Cookie{Name: cookieName, Value: b.cookie})
	}
	if edit != nil {
		edit(req)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		r.t.Fatal(err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(resp.Body)
	if err != nil {
		r.t.Fatal(err)
	}
	a := answer{status: resp.StatusCode, header: resp.Header, cookies: resp.Cookies(), raw: string(raw)}
	_ = json.Unmarshal(raw, &a.body)
	return a
}

func login(username, password string) string {
	return fmt.Sprintf(`{"username":%q,"password":%q}`, username, password)
}

// signIn signs a browser in, presenting whatever cookie it already has.
func (r *rig) signIn(b browser) browser {
	r.t.Helper()
	a := r.ask(b, "POST", "/api/session", login(testUser, testPassword), nil)
	if a.status != http.StatusOK || len(a.cookies) != 1 {
		r.t.Fatalf("signing in: %d %s", a.status, a.raw)
	}
	return browser{cookie: a.cookies[0].Value, id: a.body.ID, csrf: a.body.Csrf}
}

// dial opens the browser's stream, changed by edit.
func (r *rig) dial(b browser, edit func(http.Header)) (*websocket.Conn, int, error) {
	header := http.Header{"Origin": {testOrigin}, "Host": {strings.TrimPrefix(testOrigin, "https://")}}
	if b.cookie != "" {
		header.Set("Cookie", cookieName+"="+b.cookie)
	}
	if edit != nil {
		edit(header)
	}
	conn, resp, err := websocket.DefaultDialer.Dial("ws"+strings.TrimPrefix(r.http.URL, "http")+"/api/stream", header)
	status := 0
	if resp != nil {
		status = resp.StatusCode
	}
	if conn != nil {
		r.t.Cleanup(func() { conn.Close() })
	}
	return conn, status, err
}

// open is a stream whose first message has been read and names the session.
func (r *rig) open(b browser) *websocket.Conn {
	r.t.Helper()
	conn, _, err := r.dial(b, nil)
	if err != nil {
		r.t.Fatal(err)
	}
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, data, err := conn.ReadMessage()
	if err != nil {
		r.t.Fatal(err)
	}
	if want := fmt.Sprintf(`{"run":"%s","session":"%s"}`, r.server.run, b.id); strings.TrimSpace(string(data)) != want {
		r.t.Fatalf("the first message is %s, want %s", data, want)
	}
	return conn
}

// closed waits for a socket to close, with nothing more said on it.
func (r *rig) closed(conn *websocket.Conn, what string) {
	r.t.Helper()
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	_, data, err := conn.ReadMessage()
	var timeout interface{ Timeout() bool }
	if err == nil {
		r.t.Errorf("%s: the socket said %s", what, data)
	} else if errors.As(err, &timeout) && timeout.Timeout() {
		r.t.Errorf("%s: the socket is still open", what)
	}
}

func TestSigningInAndOut(t *testing.T) {
	r := newRig(t, testStore(t))
	if a := r.ask(browser{}, "GET", "/api/session", "", nil); a.status != http.StatusOK || a.body.SignedIn || a.header.Get("Cache-Control") != "no-store" {
		t.Fatalf("before signing in: %d %s", a.status, a.raw)
	}
	a := r.ask(browser{}, "POST", "/api/session", login(testUser, testPassword), nil)
	if a.status != http.StatusOK || len(a.cookies) != 1 {
		t.Fatalf("signing in: %d %s", a.status, a.raw)
	}
	cookie := a.cookies[0]
	if !cookie.Secure || !cookie.HttpOnly || cookie.SameSite != http.SameSiteStrictMode || cookie.Path != "/" || cookie.Domain != "" || cookie.MaxAge != 7*24*60*60 {
		t.Errorf("cookie: %s", cookie)
	}
	if len(cookie.Value) != 64 || strings.Contains(a.raw, cookie.Value) {
		t.Error("the secret is short, or is in the response")
	}
	b := browser{cookie: cookie.Value, id: a.body.ID, csrf: a.body.Csrf}
	if a := r.ask(b, "GET", "/api/session", "", nil); !a.body.SignedIn || a.body.ID != b.id || a.body.Csrf != b.csrf || strings.Contains(a.raw, b.cookie) {
		t.Errorf("the status read: %s", a.raw)
	}

	// the same browser's two tabs, and another browser.
	tabs := []*websocket.Conn{r.open(b), r.open(b)}
	other := r.signIn(browser{})
	otherTab := r.open(other)
	if a := r.ask(b, "DELETE", "/api/session", "", nil); a.status != http.StatusNoContent || len(a.cookies) != 1 || a.cookies[0].MaxAge != -1 {
		t.Fatalf("signing out: %d %s", a.status, a.raw)
	}
	for _, tab := range tabs {
		r.closed(tab, "after signing out")
	}
	if a := r.ask(b, "GET", "/api/session", "", nil); a.body.SignedIn {
		t.Error("still signed in after signing out")
	}
	if _, status, err := r.dial(b, nil); err == nil || status != http.StatusUnauthorized {
		t.Errorf("a stream after signing out: %d %v", status, err)
	}
	if a := r.ask(other, "GET", "/api/session", "", nil); !a.body.SignedIn {
		t.Error("signing one browser out signed another out")
	}
	otherTab.SetReadDeadline(time.Now().Add(50 * time.Millisecond))
	if _, _, err := otherTab.ReadMessage(); err == nil || !strings.Contains(err.Error(), "timeout") {
		t.Errorf("the other browser's socket: %v", err)
	}
}

func TestWhatIsRefused(t *testing.T) {
	r := newRig(t, testStore(t))
	b := r.signIn(browser{})
	from := func(origin string) func(*http.Request) {
		return func(req *http.Request) {
			req.Header.Del("Origin")
			if origin != "" {
				req.Header.Set("Origin", origin)
			}
		}
	}
	right := login(testUser, testPassword)
	for _, tc := range []struct {
		name         string
		who          browser
		method, path string
		body         string
		edit         func(*http.Request)
		status       int
	}{
		{"a wrong password", browser{}, "POST", "/api/session", login(testUser, "wrong"), nil, http.StatusUnauthorized},
		{"a wrong username", browser{}, "POST", "/api/session", login("someone", testPassword), nil, http.StatusUnauthorized},
		{"sign-in from another origin", browser{}, "POST", "/api/session", right, from("https://evil.example"), http.StatusForbidden},
		{"sign-in over http", browser{}, "POST", "/api/session", right, from("http://mega.example"), http.StatusForbidden},
		{"sign-in from no origin", browser{}, "POST", "/api/session", right, from(""), http.StatusForbidden},
		{"sign-in as a form", browser{}, "POST", "/api/session", right, func(req *http.Request) { req.Header.Set("Content-Type", "text/plain") }, http.StatusUnsupportedMediaType},
		{"sign-in that is not JSON", browser{}, "POST", "/api/session", "username=operator", nil, http.StatusBadRequest},
		{"sign-in past the size", browser{}, "POST", "/api/session", login(testUser, strings.Repeat("a", 5000)), nil, http.StatusBadRequest},
		{"another host", b, "GET", "/api/session", "", func(req *http.Request) { req.Host = "127.0.0.1" }, http.StatusForbidden},
		{"the page from another host", b, "GET", "/", "", func(req *http.Request) { req.Host = "evil.example" }, http.StatusForbidden},
		{"a read from another origin", b, "GET", "/api/session", "", from("https://evil.example"), http.StatusForbidden},
		{"a route with no session", browser{}, "GET", "/api/state", "", nil, http.StatusUnauthorized},
		{"a forwarded identity", browser{}, "GET", "/api/state", "", func(req *http.Request) { req.Header.Set("X-Forwarded-User", testUser) }, http.StatusUnauthorized},
		{"a made-up cookie", browser{cookie: strings.Repeat("a", 64)}, "GET", "/api/state", "", nil, http.StatusUnauthorized},
		{"the identifier as a cookie", browser{cookie: b.id}, "GET", "/api/state", "", nil, http.StatusUnauthorized},
		{"an unknown route, signed in", b, "GET", "/api/projects", "", nil, http.StatusNotFound},
		{"an added environment with no session", browser{}, "POST", "/api/environments", `{"name":"fortyfive"}`, nil, http.StatusUnauthorized},
		{"an added environment with no token", browser{cookie: b.cookie}, "POST", "/api/environments", `{"name":"fortyfive"}`, nil, http.StatusForbidden},
		{"an added environment with no name", b, "POST", "/api/environments", `{"name":" "}`, nil, http.StatusBadRequest},
		{"an added environment past the name's bound", b, "POST", "/api/environments", `{"name":"` + strings.Repeat("a", maxName+1) + `"}`, nil, http.StatusBadRequest},
		{"a rename with no token", browser{cookie: b.cookie}, "PATCH", "/api/environments/a", `{"name":"fortyfive"}`, nil, http.StatusForbidden},
		{"a rename of no environment", b, "PATCH", "/api/environments/a", `{"name":"fortyfive"}`, nil, http.StatusNotFound},
		{"a revocation with no token", browser{cookie: b.cookie}, "DELETE", "/api/environments/a", "", nil, http.StatusForbidden},
		{"a revocation of no environment", b, "DELETE", "/api/environments/a", "", nil, http.StatusNotFound},
		{"central's shutdown with no session", browser{}, "POST", "/api/shutdown", "", nil, http.StatusUnauthorized},
		{"central's shutdown with no token", browser{cookie: b.cookie}, "POST", "/api/shutdown", "", nil, http.StatusForbidden},
		{"sign-out with no session", browser{}, "DELETE", "/api/session", "", nil, http.StatusUnauthorized},
		{"sign-out with no token", browser{cookie: b.cookie}, "DELETE", "/api/session", "", nil, http.StatusForbidden},
		{"sign-out with another's token", browser{cookie: b.cookie, csrf: r.signIn(browser{}).csrf}, "DELETE", "/api/session", "", nil, http.StatusForbidden},
	} {
		a := r.ask(tc.who, tc.method, tc.path, tc.body, tc.edit)
		if a.status != tc.status {
			t.Errorf("%s: status %d, want %d: %s", tc.name, a.status, tc.status, a.raw)
		}
		if strings.HasPrefix(tc.path, "/api/") && a.status != http.StatusForbidden && a.header.Get("Cache-Control") != "no-store" {
			t.Errorf("%s: may be cached", tc.name)
		}
		if strings.Contains(a.raw, testPassword) {
			t.Errorf("%s: the answer repeats the password", tc.name)
		}
	}
	if a := r.ask(b, "GET", "/api/session", "", nil); !a.body.SignedIn {
		t.Error("a refused request signed the browser out")
	}
	select {
	case <-r.server.ShutdownRequested():
		t.Error("a refused request shut central down")
	default:
	}

	for name, edit := range map[string]func(http.Header){
		"another origin": func(h http.Header) { h.Set("Origin", "https://evil.example") },
		"no origin":      func(h http.Header) { h.Del("Origin") },
		"another host":   func(h http.Header) { h.Set("Host", "evil.example") },
	} {
		if _, status, err := r.dial(b, edit); err == nil || status != http.StatusForbidden {
			t.Errorf("a stream from %s: %d %v", name, status, err)
		}
	}
	if _, status, err := r.dial(browser{}, nil); err == nil || status != http.StatusUnauthorized {
		t.Errorf("a stream with no session: %d %v", status, err)
	}
}

// a signed-in page shuts central itself down, and is answered. two pages may
// ask at once.
func TestCentralIsShutDownFromAPage(t *testing.T) {
	r := newRig(t, testStore(t))
	b := r.signIn(browser{})
	for range 2 {
		if a := r.ask(b, "POST", "/api/shutdown", "", nil); a.status != http.StatusAccepted {
			t.Fatalf("shutting central down: %d %s", a.status, a.raw)
		}
	}
	select {
	case <-r.server.ShutdownRequested():
	default:
		t.Error("central was not told to stop")
	}
	if a := r.ask(b, "GET", "/api/session", "", nil); !a.body.SignedIn {
		t.Error("shutting central down signed the browser out")
	}
}

func TestFailedSignInsAreBounded(t *testing.T) {
	r := newRig(t, testStore(t))
	signedIn := r.signIn(browser{})
	for range maxFailures {
		if a := r.ask(browser{}, "POST", "/api/session", login(testUser, "wrong"), nil); a.status != http.StatusUnauthorized {
			t.Fatalf("a wrong password: %d", a.status)
		}
	}
	if a := r.ask(browser{}, "POST", "/api/session", login(testUser, testPassword), nil); a.status != http.StatusTooManyRequests {
		t.Errorf("the right password past the bound: %d", a.status)
	}
	if a := r.ask(signedIn, "GET", "/api/session", "", nil); !a.body.SignedIn {
		t.Error("the bound reached a browser already signed in")
	}
	r.skew.Store(int64(failureWindow))
	r.signIn(browser{})
}

// a browser signing in again gets a new session in place of the old one: its
// other tabs, still on the old one, are dropped.
func TestAReplacementSignInEndsTheOld(t *testing.T) {
	r := newRig(t, testStore(t))
	old := r.signIn(browser{})
	tab := r.open(old)
	replaced := r.signIn(old)
	if replaced.id == old.id || replaced.cookie == old.cookie || replaced.csrf == old.csrf {
		t.Error("the replacement repeats something of the old session")
	}
	r.closed(tab, "after a replacement")
	if a := r.ask(old, "GET", "/api/session", "", nil); a.body.SignedIn {
		t.Error("the old session still stands")
	}
	r.open(replaced)
}

func TestASessionOutlivesARestartAndExpires(t *testing.T) {
	store := testStore(t)
	first := newRig(t, store)
	b := first.signIn(browser{})
	first.http.Close()

	r := newRig(t, reopen(t, store))
	if a := r.ask(b, "GET", "/api/session", "", nil); !a.body.SignedIn || a.body.ID != b.id || a.body.Csrf != b.csrf {
		t.Fatalf("after a restart: %s", a.raw)
	}
	// a socket opened a moment before the session runs out closes with it.
	r.skew.Store(int64(sessionLength - 2*time.Second))
	tab := r.open(b)
	r.closed(tab, "at expiry")
	if a := r.ask(b, "GET", "/api/session", "", nil); a.body.SignedIn {
		t.Error("signed in past the expiry")
	}
	if _, status, err := r.dial(b, nil); err == nil || status != http.StatusUnauthorized {
		t.Errorf("a stream past the expiry: %d %v", status, err)
	}
	// the next sign-in drops it from the record.
	r.signIn(browser{})
	if held := reopen(t, store).doc.Sessions; len(held) != 1 {
		t.Errorf("the record holds %d sessions, want 1", len(held))
	}
}

func TestAPasswordResetSignsEveryoneOut(t *testing.T) {
	store := testStore(t)
	first := newRig(t, store)
	browsers := []browser{first.signIn(browser{}), first.signIn(browser{})}
	first.http.Close()

	store = reopen(t, store)
	if err := store.SetAccount(testUser, "another long password"); err != nil {
		t.Fatal(err)
	}
	r := newRig(t, reopen(t, store))
	for _, b := range browsers {
		if a := r.ask(b, "GET", "/api/session", "", nil); a.body.SignedIn {
			t.Error("signed in after a password reset")
		}
	}
	if a := r.ask(browser{}, "POST", "/api/session", login(testUser, testPassword), nil); a.status != http.StatusUnauthorized {
		t.Errorf("the old password: %d", a.status)
	}
	if a := r.ask(browser{}, "POST", "/api/session", login(testUser, "another long password"), nil); a.status != http.StatusOK {
		t.Errorf("the new password: %d", a.status)
	}
}

// a tab reconnects: its cookie is good when the request is let in, and the
// session ends in another tab before the socket is registered. the socket
// must close having said nothing.
func TestSigningOutDuringAReconnect(t *testing.T) {
	r := newRig(t, testStore(t))
	b := r.signIn(browser{})
	paused, resume := make(chan struct{}), make(chan struct{})
	r.server.upgraded = func() {
		close(paused)
		<-resume
	}
	conn, _, err := r.dial(b, nil)
	if err != nil {
		t.Fatal(err)
	}
	<-paused
	if a := r.ask(b, "DELETE", "/api/session", "", nil); a.status != http.StatusNoContent {
		t.Fatalf("signing out: %d %s", a.status, a.raw)
	}
	close(resume)
	r.closed(conn, "the reconnect")
	if n := len(r.server.sessions.sockets); n != 0 {
		t.Errorf("%d sockets are registered", n)
	}
}

// sign-ins and sign-outs at once, with streams opening meanwhile: each is
// applied to the record the one before it left.
func TestCompetingWriters(t *testing.T) {
	store := testStore(t)
	r := newRig(t, store)
	const pairs = 8
	leaving := make([]browser, pairs)
	for i := range leaving {
		leaving[i] = r.signIn(browser{})
	}
	var wg sync.WaitGroup
	for i := range pairs {
		wg.Go(func() { r.signIn(browser{}) })
		wg.Go(func() { r.ask(leaving[i], "DELETE", "/api/session", "", nil) })
		wg.Go(func() { r.dial(leaving[i], nil) })
	}
	wg.Wait()
	held := reopen(t, store).doc.Sessions
	if len(held) != pairs {
		t.Errorf("the record holds %d sessions, want %d", len(held), pairs)
	}
	for _, gone := range leaving {
		for _, s := range held {
			if s.ID == gone.id {
				t.Error("a session signed out is in the record")
			}
		}
	}
}

// a write whose outcome is unknown ends central, and the sign-in it was for
// is not reported as done.
func TestAnUncertainWriteEndsCentral(t *testing.T) {
	r := newRig(t, testStore(t))
	b := r.signIn(browser{})
	syncDir = func(string) error { return errors.New("input/output error") }
	t.Cleanup(func() { syncDir = durable.SyncDir })
	if a := r.ask(browser{}, "POST", "/api/session", login(testUser, testPassword), nil); a.status != http.StatusInternalServerError || len(a.cookies) != 0 {
		t.Errorf("signing in: %d %s", a.status, a.raw)
	}
	if a := r.ask(b, "DELETE", "/api/session", "", nil); a.status != http.StatusInternalServerError {
		t.Errorf("signing out: %d %s", a.status, a.raw)
	}
	if n := r.exits.Load(); n != 2 {
		t.Errorf("central was ended %d times, want once for each write", n)
	}
}

func TestAMissingAccountIsRefused(t *testing.T) {
	store, err := Open(t.TempDir() + "/record.yaml")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := New(store, Options{Origin: testOrigin, Exit: func(error) {}}); err == nil {
		t.Error("a central with no account was made")
	}
}
