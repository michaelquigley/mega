package central

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
)

// hub is a rig that environments reach too, over loopback UDP, with a browser
// signed in.
type hub struct {
	*rig
	at       *linktest.Central
	protocol int
	browser  browser
	stop     func()
}

func newHub(t *testing.T, store *Store) *hub {
	t.Helper()
	return newHubSpeaking(t, store, link.Version)
}

// newHubSpeaking is a central of a build that speaks another protocol.
func newHubSpeaking(t *testing.T, store *Store, protocol int) *hub {
	t.Helper()
	h := &hub{at: linktest.Listen(t), protocol: protocol}
	h.serve(t, store)
	return h
}

func (h *hub) serve(t *testing.T, store *Store) {
	t.Helper()
	h.rig = newRig(t, store)
	h.server.environments.now = h.server.sessions.now
	h.server.protocol = h.protocol
	h.browser = h.signIn(browser{})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan struct{})
	go func() {
		defer close(done)
		h.server.ServeEnvironments(ctx, h.at.Listener)
	}()
	h.stop = func() {
		cancel()
		<-done
		h.http.Close()
	}
	t.Cleanup(func() { h.stop() })
}

// restart is central stopped and started again on the same record and port.
func (h *hub) restart(t *testing.T) {
	t.Helper()
	store := h.server.sessions.store
	h.stop()
	h.at.Reopen(t)
	h.serve(t, reopen(t, store))
}

type shownEnvironment struct {
	ID         string
	Name       string
	Connected  bool
	Mismatched int
}

func (h *hub) shown() []shownEnvironment {
	h.t.Helper()
	a := h.ask(h.browser, "GET", "/api/state", "", nil)
	var state struct {
		EnrollAt     string `json:"enroll_at"`
		Protocol     int
		Environments []shownEnvironment
	}
	if err := json.Unmarshal([]byte(a.raw), &state); err != nil || a.status != http.StatusOK || state.Protocol != h.protocol || state.Environments == nil {
		h.t.Fatalf("the state: %d %s", a.status, a.raw)
	}
	return state.Environments
}

// token adds a machine on the page.
func (h *hub) token(name string) string {
	h.t.Helper()
	_, token := h.invite(name)
	return token
}

func (h *hub) invite(name string) (id, token string) {
	h.t.Helper()
	a := h.ask(h.browser, "POST", "/api/environments", fmt.Sprintf(`{"name":%q}`, name), nil)
	var issued struct{ ID, Token string }
	if err := json.Unmarshal([]byte(a.raw), &issued); err != nil || a.status != http.StatusCreated || len(issued.Token) != 64 {
		h.t.Fatalf("adding '%s': %d %s", name, a.status, a.raw)
	}
	return issued.ID, issued.Token
}

func (h *hub) enroll(token string) (*enrollment.Enrollment, error) {
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()
	e, _, err := enrollment.Enroll(ctx, h.at.Address(), token, h.at.Trust.RootCAs)
	return e, err
}

// machine is an environment's service, as far as central can tell.
type machine struct {
	*enrollment.Connector
	enrolled *enrollment.Enrollment
	path     string
}

func (h *hub) join(name string) *machine {
	h.t.Helper()
	e, err := h.enroll(h.token(name))
	if err != nil {
		h.t.Fatal(err)
	}
	return h.start(e, name)
}

// start runs the machine's service from what enrolling saved, answering
// central with its name.
func (h *hub) start(e *enrollment.Enrollment, name string) *machine {
	h.t.Helper()
	m := &machine{enrolled: e, path: filepath.Join(h.t.TempDir(), "enrollment.yaml")}
	if err := e.Save(m.path); err != nil {
		h.t.Fatal(err)
	}
	m.Connector = enrollment.NewConnector(m.path, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { io.WriteString(w, name) }), h.at.Trust.RootCAs)
	if _, err := m.Reload(); err != nil {
		h.t.Fatal(err)
	}
	h.t.Cleanup(m.Close)
	return m
}

// becomes waits for the page to show exactly these environments.
func (h *hub) becomes(what string, want ...shownEnvironment) {
	h.t.Helper()
	var got []shownEnvironment
	for deadline := time.Now().Add(linktest.Wait); time.Now().Before(deadline); time.Sleep(5 * time.Millisecond) {
		if got = h.shown(); fmt.Sprint(got) == fmt.Sprint(want) {
			return
		}
	}
	h.t.Fatalf("%s: the page shows %+v, want %+v", what, got, want)
}

// conn is the connection central holds for a machine.
func (h *hub) conn(id string) *quic.Conn {
	h.server.environments.mu.Lock()
	defer h.server.environments.mu.Unlock()
	return h.server.environments.links[id]
}

// greets is a machine's opening exchange by hand, with the connection kept.
func (h *hub) greets(hello *link.Hello) (*quic.Conn, *link.Reply, error) {
	h.t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), linktest.Wait)
	defer cancel()
	conn, err := link.Connect(ctx, h.at.Address(), h.at.Trust)
	if err != nil {
		h.t.Fatal(err)
	}
	h.t.Cleanup(func() { conn.CloseWithError(0, "") })
	reply, err := link.Greet(ctx, conn, hello)
	return conn, reply, err
}

func over(t *testing.T, what string, conn *quic.Conn) {
	t.Helper()
	select {
	case <-conn.Context().Done():
	case <-time.After(linktest.Wait):
		t.Fatalf("%s is still open", what)
	}
}

// two machines join, and each answers central over its own connection.
func TestTwoMachinesJoin(t *testing.T) {
	h := newHub(t, testStore(t))
	if got := h.shown(); len(got) != 0 {
		t.Fatalf("before any: %+v", got)
	}
	one := h.join("fortyfive")
	two := h.join("twentytwo")
	h.becomes("both joined", shownEnvironment{one.enrolled.Environment, "fortyfive", true, 0}, shownEnvironment{two.enrolled.Environment, "twentytwo", true, 0})
	for name, m := range map[string]*machine{"fortyfive": one, "twentytwo": two} {
		client := &http.Client{Transport: link.Transport(h.conn(m.enrolled.Environment)), Timeout: linktest.Wait}
		resp, err := client.Get("http://environment/")
		if err != nil {
			t.Fatal(err)
		}
		if body, _ := io.ReadAll(resp.Body); string(body) != name {
			t.Errorf("'%s' answers as '%s'", name, body)
		}
		resp.Body.Close()
	}

	record, err := os.ReadFile(h.server.sessions.store.path)
	if err != nil {
		t.Fatal(err)
	}
	page := h.ask(h.browser, "GET", "/api/state", "", nil).raw
	for _, m := range []*machine{one, two} {
		if strings.Contains(string(record), m.enrolled.Credential) || strings.Contains(page, m.enrolled.Credential) || strings.Contains(page, digestOf(m.enrolled.Credential)) {
			t.Error("the record or the page holds a credential")
		}
	}
}

// every change to a machine reaches a page already open, each by itself.
func TestAPageHearsOfEachChange(t *testing.T) {
	h := newHub(t, testStore(t))
	token := h.token("fortyfive")
	var e *enrollment.Enrollment
	var m *machine
	for _, change := range []struct {
		what string
		make func()
	}{
		{"enrolled", func() {
			var err error
			if e, err = h.enroll(token); err != nil {
				t.Fatal(err)
			}
		}},
		{"connected", func() { m = h.start(e, "fortyfive") }},
		{"renamed", func() { h.ask(h.browser, "PATCH", "/api/environments/"+e.Environment, `{"name":"desk"}`, nil) }},
		{"disconnected", func() { m.Close() }},
		{"turned away", func() {
			_, _, _ = h.greets(&link.Hello{Version: h.protocol + 1, Environment: e.Environment, Credential: e.Credential})
		}},
		{"revoked", func() { h.ask(h.browser, "DELETE", "/api/environments/"+e.Environment, "", nil) }},
	} {
		tab := h.open(h.browser)
		change.make()
		tab.SetReadDeadline(time.Now().Add(linktest.Wait))
		if _, data, err := tab.ReadMessage(); err != nil || strings.TrimSpace(string(data)) != `{"state_changed":true}` {
			t.Errorf("%s: the page hears %s, %v", change.what, data, err)
		}
		tab.Close()
	}
}

// a token is used once, however close together two uses come, within ten
// minutes, and by the central that issued it.
func TestATokenIsUsedOnce(t *testing.T) {
	h := newHub(t, testStore(t))
	id, token := h.invite("fortyfive")
	var wg sync.WaitGroup
	results := make(chan error, 2)
	for range 2 {
		wg.Go(func() {
			_, err := h.enroll(token)
			results <- err
		})
	}
	wg.Wait()
	one, two := <-results, <-results
	if one != nil {
		one, two = two, one
	}
	if one != nil || !errors.Is(two, enrollment.ErrTokenRefused) {
		t.Errorf("two uses at once: %v and %v", one, two)
	}
	if got := h.shown(); len(got) != 1 || got[0].ID != id {
		t.Errorf("enrolled: %+v, want only '%s'", got, id)
	}

	late := h.token("twentytwo")
	h.skew.Store(int64(tokenLength))
	if _, err := h.enroll(late); !errors.Is(err, enrollment.ErrTokenRefused) {
		t.Errorf("an expired token: %v", err)
	}
	h.skew.Store(0)
	// a name asked for again gets a new token, and the one before it is void.
	lost := h.token("twentytwo")
	again := h.token("TwentyTwo")
	if _, err := h.enroll(lost); !errors.Is(err, enrollment.ErrTokenRefused) {
		t.Errorf("a replaced token: %v", err)
	}
	h.restart(t)
	if _, err := h.enroll(again); !errors.Is(err, enrollment.ErrTokenRefused) {
		t.Errorf("a token from before a restart: %v", err)
	}
	if got := h.shown(); len(got) != 1 {
		t.Errorf("enrolled after all that: %+v", got)
	}
}

// the machine goes away before it hears its credential. central has enrolled
// it, and the operator can revoke that and start again under the name.
func TestAnAnswerThatIsNeverHeard(t *testing.T) {
	h := newHub(t, testStore(t))
	token := h.token("fortyfive")
	conn, err := link.Connect(context.Background(), h.at.Address(), h.at.Trust)
	if err != nil {
		t.Fatal(err)
	}
	// held in the store, central has the token and has not answered.
	h.server.environments.mu.Lock()
	ctx, cancel := context.WithCancel(context.Background())
	gaveUp := make(chan error, 1)
	go func() {
		_, err := link.Greet(ctx, conn, &link.Hello{Version: link.Version, Token: token})
		gaveUp <- err
	}()
	time.Sleep(50 * time.Millisecond)
	cancel()
	if err := <-gaveUp; err == nil {
		t.Fatal("the machine was answered")
	}
	conn.CloseWithError(0, "")
	h.server.environments.mu.Unlock()

	for deadline := time.Now().Add(linktest.Wait); len(h.shown()) == 0; time.Sleep(5 * time.Millisecond) {
		if time.Now().After(deadline) {
			t.Fatal("central never enrolled it")
		}
	}
	unused := h.shown()[0]
	if unused.Name != "fortyfive" || unused.Connected {
		t.Errorf("the unused entry: %+v", unused)
	}
	if _, err := h.enroll(token); !errors.Is(err, enrollment.ErrTokenRefused) {
		t.Errorf("the token again: %v", err)
	}
	if a := h.ask(h.browser, "DELETE", "/api/environments/"+unused.ID, "", nil); a.status != http.StatusNoContent {
		t.Fatalf("revoking it: %d %s", a.status, a.raw)
	}
	m := h.join("fortyfive")
	h.becomes("enrolled afresh", shownEnvironment{m.enrolled.Environment, "fortyfive", true, 0})
}

func TestNamesAreDistinctAndOnlyNames(t *testing.T) {
	h := newHub(t, testStore(t))
	m := h.join("fortyfive")
	id := m.enrolled.Environment
	h.becomes("joined", shownEnvironment{id, "fortyfive", true, 0})
	held := h.conn(id)
	h.token("twentytwo")
	for what, a := range map[string]answer{
		"adding a name in use":             h.ask(h.browser, "POST", "/api/environments", `{"name":" FortyFive "}`, nil),
		"renaming to a name being awaited": h.ask(h.browser, "PATCH", "/api/environments/"+id, `{"name":"TWENTYTWO"}`, nil),
	} {
		if a.status != http.StatusConflict {
			t.Errorf("%s: %d %s", what, a.status, a.raw)
		}
	}
	// its own name in another case is no conflict.
	for _, name := range []string{"FortyFive", "hq desk"} {
		if a := h.ask(h.browser, "PATCH", "/api/environments/"+id, fmt.Sprintf(`{"name":%q}`, name), nil); a.status != http.StatusNoContent {
			t.Errorf("renaming to '%s': %d %s", name, a.status, a.raw)
		}
		h.becomes("renamed", shownEnvironment{id, name, true, 0})
	}
	if h.conn(id) != held {
		t.Error("a rename replaced the connection")
	}
	h.restart(t)
	h.becomes("after a restart, under the new name", shownEnvironment{id, "hq desk", true, 0})
	h.join("fortyfive") // the old name is free
}

// each end restarts by itself, and the machine comes back without enrolling.
func TestEitherEndRestarts(t *testing.T) {
	h := newHub(t, testStore(t))
	m := h.join("fortyfive")
	id := m.enrolled.Environment
	h.becomes("joined", shownEnvironment{id, "fortyfive", true, 0})
	h.restart(t)
	h.becomes("central restarted", shownEnvironment{id, "fortyfive", true, 0})
	m.Close()
	h.becomes("the machine stopped", shownEnvironment{id, "fortyfive", false, 0})
	h.restart(t)
	h.becomes("central restarted without it", shownEnvironment{id, "fortyfive", false, 0})
	h.start(m.enrolled, "fortyfive")
	h.becomes("the machine started", shownEnvironment{id, "fortyfive", true, 0})
}

// a second connection takes the first one's place, and the first one's end,
// coming after, changes nothing.
func TestAConnectionIsReplaced(t *testing.T) {
	h := newHub(t, testStore(t))
	e, err := h.enroll(h.token("fortyfive"))
	if err != nil {
		t.Fatal(err)
	}
	hello := &link.Hello{Version: link.Version, Environment: e.Environment, Credential: e.Credential}
	first, reply, err := h.greets(hello)
	if err != nil || reply.Refused {
		t.Fatalf("the first: %+v, %v", reply, err)
	}
	old := h.conn(e.Environment)
	if _, reply, err = h.greets(hello); err != nil || reply.Refused {
		t.Fatalf("the second: %+v, %v", reply, err)
	}
	over(t, "the replaced connection", first)
	current := h.conn(e.Environment)
	if current == nil || current == old {
		t.Fatal("the second did not take the first one's place")
	}
	h.server.environments.detach(e.Environment, old)
	if h.conn(e.Environment) != current {
		t.Error("the end of the first let the second go")
	}

	// a credential that is wrong, or another machine's, replaces nothing.
	other, err := h.enroll(h.token("twentytwo"))
	if err != nil {
		t.Fatal(err)
	}
	for _, credential := range []string{"", "wrong", other.Credential, digestOf(e.Credential)} {
		if _, reply, err := h.greets(&link.Hello{Version: link.Version, Environment: e.Environment, Credential: credential}); err != nil || !reply.Refused {
			t.Errorf("credential %q: %+v, %v", credential, reply, err)
		}
	}
	if h.conn(e.Environment) != current {
		t.Error("a refused credential replaced the connection")
	}
}

// revoking ends a connected machine's link and turns away one that was
// offline when it returns. a machine enrolled again is a new one.
func TestRevoking(t *testing.T) {
	store := testStore(t)
	h := newHub(t, store)
	online, offline := h.join("fortyfive"), h.join("twentytwo")
	h.becomes("both joined", shownEnvironment{online.enrolled.Environment, "fortyfive", true, 0}, shownEnvironment{offline.enrolled.Environment, "twentytwo", true, 0})
	offline.Close()
	h.becomes("one offline", shownEnvironment{online.enrolled.Environment, "fortyfive", true, 0}, shownEnvironment{offline.enrolled.Environment, "twentytwo", false, 0})
	held := h.conn(online.enrolled.Environment)
	for _, m := range []*machine{online, offline} {
		if a := h.ask(h.browser, "DELETE", "/api/environments/"+m.enrolled.Environment, "", nil); a.status != http.StatusNoContent {
			t.Fatalf("revoking: %d %s", a.status, a.raw)
		}
	}
	over(t, "the revoked connection", held)
	h.becomes("both revoked")
	for _, m := range []*machine{online, offline} {
		if _, reply, err := h.greets(&link.Hello{Version: link.Version, Environment: m.enrolled.Environment, Credential: m.enrolled.Credential}); err != nil || !reply.Refused {
			t.Errorf("a revoked credential: %+v, %v", reply, err)
		}
	}
	if kept := reopen(t, store).Document().Environments; len(kept) != 0 {
		t.Errorf("the record still holds %+v", kept)
	}
	again := h.join("fortyfive")
	if again.enrolled.Environment == online.enrolled.Environment || again.enrolled.Credential == online.enrolled.Credential {
		t.Error("enrolling again gave back the old identity")
	}
	h.becomes("enrolled again", shownEnvironment{again.enrolled.Environment, "fortyfive", true, 0})
}

// a peer of another protocol gets as far as the version and no further,
// whichever side is the older. its token and its enrollment are as they were.
func TestAnotherProtocolIsTurnedAway(t *testing.T) {
	for _, tc := range []struct{ environment, central int }{{1, 2}, {2, 1}} {
		h := newHubSpeaking(t, testStore(t), tc.central)
		// an updated machine speaks central's protocol.
		_, e, err := h.greets(&link.Hello{Version: tc.central, Token: h.token("fortyfive")})
		if err != nil || e.Refused {
			t.Fatalf("enrolling: %+v, %v", e, err)
		}
		token := h.token("twentytwo")
		turnedAway := func(what string, hello *link.Hello) {
			t.Helper()
			_, _, err := h.greets(hello)
			var mismatch *link.MismatchError
			if !errors.As(err, &mismatch) || *mismatch != (link.MismatchError{Environment: tc.environment, Central: tc.central}) {
				t.Errorf("%+v, %s: %v", tc, what, err)
			}
		}
		turnedAway("a token", &link.Hello{Version: tc.environment, Token: token})
		turnedAway("a stranger", &link.Hello{Version: tc.environment, Environment: e.Environment, Credential: "wrong"})
		h.becomes("only a stranger came", shownEnvironment{e.Environment, "fortyfive", false, 0})
		turnedAway("the machine", &link.Hello{Version: tc.environment, Environment: e.Environment, Credential: e.Credential})
		h.becomes("the machine came", shownEnvironment{e.Environment, "fortyfive", false, tc.environment})

		if _, reply, err := h.greets(&link.Hello{Version: tc.central, Environment: e.Environment, Credential: e.Credential}); err != nil || reply.Refused {
			t.Errorf("%+v: the machine updated: %+v, %v", tc, reply, err)
		}
		h.becomes("updated", shownEnvironment{e.Environment, "fortyfive", true, 0})
		if _, reply, err := h.greets(&link.Hello{Version: tc.central, Token: token}); err != nil || reply.Refused {
			t.Errorf("%+v: the token afterwards: %+v, %v", tc, reply, err)
		}
	}
}

// sign-ins and changes to the environments at once: each is applied to the
// record the one before it left.
func TestCompetingChangesToTheRecord(t *testing.T) {
	store := testStore(t)
	h := newHub(t, store)
	leaving, err := h.enroll(h.token("leaving"))
	if err != nil {
		t.Fatal(err)
	}
	const each = 6
	tokens := make([]string, each)
	for i := range tokens {
		tokens[i] = h.token(fmt.Sprintf("machine %d", i))
	}
	var wg sync.WaitGroup
	for _, token := range tokens {
		wg.Go(func() {
			if _, err := h.enroll(token); err != nil {
				t.Error(err)
			}
		})
		wg.Go(func() { h.signIn(browser{}) })
	}
	wg.Go(func() { h.ask(h.browser, "DELETE", "/api/environments/"+leaving.Environment, "", nil) })
	wg.Wait()
	held := reopen(t, store).Document()
	if len(held.Environments) != each || len(held.Sessions) != each+1 {
		t.Errorf("the record holds %d environments and %d sessions, want %d and %d", len(held.Environments), len(held.Sessions), each, each+1)
	}
}

// an enrollment whose write may not have been kept ends central, and no
// credential is given for it.
func TestAnUncertainEnrollmentEndsCentral(t *testing.T) {
	h := newHub(t, testStore(t))
	token := h.token("fortyfive")
	// under the lock the write is made under.
	setSync := func(fn func(string) error) {
		h.server.environments.mu.Lock()
		defer h.server.environments.mu.Unlock()
		syncDir = fn
	}
	setSync(func(string) error { return errors.New("input/output error") })
	t.Cleanup(func() { setSync(durable.SyncDir) })
	if _, err := h.enroll(token); !errors.Is(err, enrollment.ErrUncertain) {
		t.Errorf("enrolling: %v", err)
	}
	if n := h.exits.Load(); n != 1 {
		t.Errorf("central was ended %d times", n)
	}
}

// a page that has stopped reading holds up neither the notices to others nor
// the change itself.
func TestNoticesWaitOnNoPage(t *testing.T) {
	s := &sessions{sockets: map[*websocket.Conn]socket{}}
	stuck, reading := make(chan struct{}, 1), make(chan struct{}, 1)
	s.sockets[&websocket.Conn{}] = socket{changed: stuck}
	s.sockets[new(websocket.Conn)] = socket{changed: reading}
	for range 3 {
		s.announce()
		<-reading
	}
	if len(stuck) != 1 {
		t.Errorf("%d notices are held for the stuck page, want 1", len(stuck))
	}
}
