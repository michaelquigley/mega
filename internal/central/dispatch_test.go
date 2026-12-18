package central

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/server"
)

// viewOf is what a page acting on the machine at i in this state sends: the
// view it acted on.
func viewOf(c combined, i int) string {
	return fmt.Sprintf("%s.%d", c.Run, c.Environments[i].Generation)
}

// act sends an action as the page would, from the view given, none if "".
func (h *hub) act(method, path, body, view string) answer {
	h.t.Helper()
	return h.ask(h.browser, method, path, body, func(r *http.Request) {
		if view != "" {
			r.Header.Set(generationHeader, view)
		}
	})
}

// noRoute is what central answers for a route it has none for.
const noRoute = "central has no such route"

// every route the service serves has a place here, and the routes central
// passes on are served.
func TestEveryRouteHasAPlace(t *testing.T) {
	h := newHub(t, testStore(t))
	served := server.Patterns()
	for _, pattern := range served {
		if !slices.ContainsFunc(routes, func(rt route) bool { return rt.service == pattern }) {
			t.Errorf("'%s' has no place at central (routes.go)", pattern)
		}
	}
	for _, rt := range routes {
		if !slices.Contains(served, rt.service) {
			t.Errorf("'%s' is not a route the service serves", rt.service)
		}
		method, path, _ := strings.Cut(rt.pattern(), " ")
		path = strings.NewReplacer("{id}", "00000000000000e0.00000000000000a0", "{seq}", "1", "{projectID}", "00000000000000a0").Replace(path)
		if strings.HasPrefix(rt.pattern(), "GET /api/environments/") {
			path = strings.Replace(path, "00000000000000e0.00000000000000a0", "00000000000000e0", 1)
		}
		a := h.ask(h.browser, method, path, "{}", nil)
		unserved := a.status == http.StatusNotFound && a.body.Message == noRoute
		if want := rt.place == local || rt.place == later; unserved != want {
			t.Errorf("'%s' (%s %s): %d %s", rt.service, method, path, a.status, a.raw)
		}
	}
}

// the four reads that can run a checkout's activation are actions at
// central: only a POST from the page, with its token and the view it was
// asked from, reaches the read, once, and nothing else reaches the machine.
func TestTheLookupsAreActions(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir(), "design")
	s.join(h, "fortyfive", s.api)
	view := viewOf(h.until("live", func(c combined) bool { return c.Environments[0].Live }), 0)
	at := "/api/projects/" + s.id + "." + project
	for _, tc := range []struct{ name, query, reaches string }{
		{"models", "?harness=claude&x=1", "/api/projects/" + project + "/models?harness=claude"},
		{"discover", "?harness=claude&x=1", "/api/projects/" + project + "/discover?harness=claude"},
		{"look", "?harness=claude&session=s1&x=1", "/api/projects/" + project + "/look?harness=claude&session=s1"},
		{"paths", "?q=read&x=1", "/api/projects/" + project + "/paths?q=read"},
	} {
		path := at + "/" + tc.name + tc.query
		s.reset()
		for _, refused := range []struct {
			what   string
			method string
			edit   func(*http.Request)
			status int
		}{
			{"a GET", "GET", nil, http.StatusNotFound},
			{"another origin", "POST", func(r *http.Request) { r.Header.Set("Origin", "https://elsewhere.example") }, http.StatusForbidden},
			{"no token", "POST", func(r *http.Request) { r.Header.Del(csrfHeader) }, http.StatusForbidden},
			{"no view", "POST", func(r *http.Request) { r.Header.Del(generationHeader) }, http.StatusConflict},
		} {
			a := h.ask(h.browser, refused.method, path, "", func(r *http.Request) {
				r.Header.Set(generationHeader, view)
				if refused.edit != nil {
					refused.edit(r)
				}
			})
			if a.status != refused.status {
				t.Errorf("%s, %s: %d %s", tc.name, refused.what, a.status, a.raw)
			}
		}
		if reached := s.commands(); len(reached) != 0 {
			t.Errorf("%s: what was refused reached the machine as %v", tc.name, reached)
		}
		if a := h.act("POST", path, "", view); a.status != http.StatusOK {
			t.Errorf("%s: %d %s", tc.name, a.status, a.raw)
		}
		if reached := s.commands(); len(reached) != 1 || reached[0] != "GET "+tc.reaches {
			t.Errorf("%s reached the machine as %v", tc.name, reached)
		}
	}
}

// reset forgets what the station was asked.
func (s *station) reset() {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.asked = nil
}

// commands is what the station was asked, but its state and its stream.
func (s *station) commands() []string {
	s.mu.Lock()
	defer s.mu.Unlock()
	got := []string{}
	for _, r := range s.asked {
		if r.URL.Path != "/api/state" && r.URL.Path != "/api/stream" {
			got = append(got, r.Method+" "+r.URL.String())
		}
	}
	return got
}

// two machines with the same ids: an action reaches the one its id names and
// no other, with that machine's ids, and comes back with central's.
func TestAnActionReachesOnlyItsOwner(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout, "design"), newStation(t, checkout, "review")
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	c := h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	i := 0
	for c.Environments[i].ID != one.id {
		i++
	}
	view := viewOf(c, i)
	conversation := "/api/conversations/" + one.id + "."
	two.reset()

	a := h.act("PATCH", conversation+talking, `{"name":"renamed","types":["design"]}`, view)
	var named struct {
		ID        string
		ProjectID string `json:"project_id"`
		Name      string
	}
	if err := json.Unmarshal([]byte(a.raw), &named); err != nil || a.status != http.StatusOK || named.ID != one.id+"."+talking || named.ProjectID != one.id+"."+project || named.Name != "renamed" {
		t.Errorf("renaming: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", conversation+talking+"/move", `{"before":"`+two.id+"."+asking+`"}`, view); a.status != http.StatusBadRequest {
		t.Errorf("a move before another machine's conversation: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", conversation+talking+"/move", `{"before":"`+one.id+"."+asking+`"}`, view); a.status != http.StatusNoContent {
		t.Errorf("a move: %d %s", a.status, a.raw)
	}
	if a := h.act("PATCH", "/api/projects/"+one.id+"."+project, `{"starred":false}`, view); a.status != http.StatusBadRequest {
		t.Errorf("a star: %d %s", a.status, a.raw)
	}
	a = h.act("PATCH", "/api/projects/"+one.id+"."+project, `{"name":"renamed"}`, view)
	var renamed struct {
		ID      string
		Name    string
		Starred bool
	}
	if err := json.Unmarshal([]byte(a.raw), &renamed); err != nil || a.status != http.StatusOK || renamed.ID != one.id+"."+project || renamed.Name != "renamed" || renamed.Starred {
		t.Errorf("renaming the project: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", conversation+asking+"/archive", "", view); a.status != http.StatusNoContent {
		t.Errorf("archiving: %d %s", a.status, a.raw)
	}

	want := []string{
		"PATCH /api/conversations/" + talking,
		"POST /api/conversations/" + talking + "/move",
		"PATCH /api/projects/" + project,
		"POST /api/conversations/" + asking + "/archive",
	}
	if got := one.commands(); !slices.Equal(got, want) {
		t.Errorf("the machine was asked %v, want %v", got, want)
	}
	if got := two.commands(); len(got) != 0 {
		t.Errorf("the other machine was asked %v", got)
	}
	state, err := one.svc.State()
	if err != nil || !state.Projects[0].Starred || state.Projects[0].Name != "renamed" {
		t.Errorf("the machine's own project: %+v %v", state.Projects, err)
	}
	other, err := two.svc.State()
	if err != nil || other.Projects[0].Name != "mega" || other.Conversations[0].Name != "same" || other.Conversations[1].Name != "same" {
		t.Errorf("the other machine changed: %+v %+v %v", other.Projects, other.Conversations, err)
	}
}

// recorder is a machine's API that counts the actions it is asked and answers
// each as the test says.
type recorder struct {
	mu     sync.Mutex
	asked  []string
	answer http.HandlerFunc
}

func (rec *recorder) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	rec.mu.Lock()
	rec.asked = append(rec.asked, r.Method+" "+r.URL.Path)
	answer := rec.answer
	rec.mu.Unlock()
	if answer == nil {
		w.WriteHeader(http.StatusAccepted)
		return
	}
	answer(w, r)
}

func (rec *recorder) count() int {
	rec.mu.Lock()
	defer rec.mu.Unlock()
	return len(rec.asked)
}

func (rec *recorder) answers(answer http.HandlerFunc) {
	rec.mu.Lock()
	defer rec.mu.Unlock()
	rec.answer = answer
}

// joinRecorder is a machine live at generation 1 whose event stream and state
// the test decides, and whose actions rec counts.
func (h *hub) joinRecorder(name string) (*feed, *recorder, string) {
	h.t.Helper()
	rec := &recorder{}
	f := &feed{t: h.t, next: rec, state: gives(reporting(saying{"c0", "idle", ""}))}
	m := h.joinServing(name, f)
	return f, rec, m.enrolled.Environment
}

// an action from any view but the machine's live one now sends nothing:
// none, another run's, a generation not yet or no longer the machine's, or a
// machine that is not live.
func TestAStaleViewSendsNothing(t *testing.T) {
	h := newHub(t, testStore(t))
	f, rec, id := h.joinRecorder("fortyfive")
	c := h.until("live", isLive(1))
	prompt := "/api/conversations/" + id + ".c0/prompt"
	for _, tc := range []struct {
		view   string
		status int
		code   string
	}{
		{"", http.StatusConflict, codeStale},
		{"ffffffffffffffff.1", http.StatusConflict, codeStale},
		{c.Run + ".2", http.StatusConflict, codeStale},
		{c.Run + ".0", http.StatusConflict, codeStale},
		{c.Run + ".x", http.StatusConflict, codeStale},
	} {
		if a := h.act("POST", prompt, `{"text":"hi"}`, tc.view); a.status != tc.status || a.body.Code != tc.code {
			t.Errorf("from '%s': %d %s", tc.view, a.status, a.raw)
		}
	}
	f.cut()
	h.until("withdrawn", func(c combined) bool { return !c.Environments[0].Live })
	if a := h.act("POST", prompt, `{"text":"hi"}`, viewOf(c, 0)); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("to a machine that is not live: %d %s", a.status, a.raw)
	}
	again := h.until("live again", func(c combined) bool { return c.Environments[0].Live })
	if a := h.act("POST", prompt, `{"text":"hi"}`, viewOf(c, 0)); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("from the view before the break: %d %s", a.status, a.raw)
	}
	if n := rec.count(); n != 0 {
		t.Fatalf("the machine was asked %d actions", n)
	}
	if a := h.act("POST", prompt, `{"text":"hi"}`, viewOf(again, 0)); a.status != http.StatusAccepted {
		t.Errorf("from the live view: %d %s", a.status, a.raw)
	}
	if n := rec.count(); n != 1 {
		t.Errorf("the machine was asked %d actions, want 1", n)
	}

	// a restart of central starts the generations again, and the view from
	// before it is still not the machine's.
	h.restart(t)
	after := h.until("live after the restart", func(c combined) bool { return len(c.Environments) == 1 && c.Environments[0].Live })
	if after.Run == again.Run {
		t.Fatal("the run did not change")
	}
	old := fmt.Sprintf("%s.%d", again.Run, after.Environments[0].Generation)
	if a := h.act("POST", prompt, `{"text":"hi"}`, old); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("from before the restart, at the generation now: %d %s", a.status, a.raw)
	}
	if n := rec.count(); n != 1 {
		t.Errorf("the machine was asked %d actions, want 1", n)
	}
}

// actions run in the background, as a page's do.
func (h *hub) actLater(method, path, body, view string) <-chan answer {
	done := make(chan answer, 1)
	go func() {
		req, _ := http.NewRequest(method, h.http.URL+path, strings.NewReader(body))
		req.Host = strings.TrimPrefix(testOrigin, "https://")
		req.Header.Set("Origin", testOrigin)
		req.Header.Set(csrfHeader, h.browser.csrf)
		req.Header.Set(generationHeader, view)
		req.AddCookie(&http.Cookie{Name: cookieName, Value: h.browser.cookie})
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			done <- answer{status: -1, raw: err.Error()}
			return
		}
		defer resp.Body.Close()
		raw, _ := io.ReadAll(resp.Body)
		a := answer{status: resp.StatusCode, raw: string(raw)}
		_ = json.Unmarshal(raw, &a.body)
		done <- a
	}()
	return done
}

func (h *hub) settled(done <-chan answer) answer {
	h.t.Helper()
	select {
	case a := <-done:
		return a
	case <-time.After(linktest.Wait):
		h.t.Fatal("the action was never answered")
		return answer{}
	}
}

// an action waiting for a stream when its machine's event stream drops stops
// waiting, and sends nothing.
func TestWithdrawalEndsTheWaitForAStream(t *testing.T) {
	h := newHub(t, testStore(t))
	f, rec, id := h.joinRecorder("fortyfive")
	c := h.until("live", isLive(1))
	waiting := make(chan struct{}, 1)
	h.server.awaiting = func(ctx context.Context) {
		waiting <- struct{}{}
		select {
		case <-ctx.Done():
		case <-time.After(linktest.Wait):
		}
	}
	done := h.actLater("POST", "/api/conversations/"+id+".c0/interrupt", "", viewOf(c, 0))
	<-waiting
	f.cut()
	if a := h.settled(done); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("withdrawn while waiting: %d %s", a.status, a.raw)
	}
	h.until("live again", func(c combined) bool { return c.Environments[0].Live })
	if n := rec.count(); n != 0 {
		t.Errorf("the machine was asked %d actions", n)
	}
}

// a machine withdrawn after an action has its stream and before its first
// byte goes gets none of it: the withdrawal wins.
func TestWithdrawalWinsBeforeTheFirstByte(t *testing.T) {
	h := newHub(t, testStore(t))
	f, rec, id := h.joinRecorder("fortyfive")
	c := h.until("live", isLive(1))
	deciding, decide := make(chan struct{}, 1), make(chan struct{})
	h.server.deciding = func() {
		deciding <- struct{}{}
		<-decide
	}
	done := h.actLater("POST", "/api/conversations/"+id+".c0/interrupt", "", viewOf(c, 0))
	<-deciding
	f.cut()
	h.until("withdrawn", func(c combined) bool { return !c.Environments[0].Live })
	close(decide)
	if a := h.settled(done); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("withdrawn before the first byte: %d %s", a.status, a.raw)
	}
	again := h.until("live again", func(c combined) bool { return c.Environments[0].Live })
	if n := rec.count(); n != 0 {
		t.Errorf("the machine was asked %d actions", n)
	}
	// and from the view after the break, it goes.
	if a := h.settled(h.actLater("POST", "/api/conversations/"+id+".c0/interrupt", "", viewOf(again, 0))); a.status != http.StatusAccepted {
		t.Errorf("from the new view: %d %s", a.status, a.raw)
	}
	if n := rec.count(); n != 1 {
		t.Errorf("the machine was asked %d actions, want 1", n)
	}
}

// what the machine answers comes back whole, its refusals too. an answer lost
// or cut short after the action went is outcome_unknown, and the action is
// never sent again.
func TestAnAnswerIsWholeOrUnknown(t *testing.T) {
	h := newHub(t, testStore(t))
	_, rec, id := h.joinRecorder("fortyfive")
	c := h.until("live", isLive(1))
	prompt := "/api/conversations/" + id + ".c0/prompt"

	rec.answers(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusBadGateway)
		io.WriteString(w, `{"code":"harness_failed","message":"codex refused it"}`)
	})
	if a := h.act("POST", prompt, `{"text":"one"}`, viewOf(c, 0)); a.status != http.StatusBadGateway || a.body.Code != "harness_failed" || a.body.Message != "codex refused it" {
		t.Errorf("the machine's own refusal: %d %s", a.status, a.raw)
	}

	rec.answers(func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Length", "100")
		w.WriteHeader(http.StatusOK)
		io.WriteString(w, `{"half":`)
		w.(http.Flusher).Flush()
		panic(http.ErrAbortHandler)
	})
	if a := h.act("POST", prompt, `{"text":"two"}`, viewOf(c, 0)); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
		t.Errorf("an answer cut short: %d %s", a.status, a.raw)
	}

	lost := make(chan struct{})
	rec.answers(func(_ http.ResponseWriter, r *http.Request) {
		close(lost)
		<-r.Context().Done()
	})
	done := h.actLater("POST", prompt, `{"text":"three"}`, viewOf(c, 0))
	<-lost
	h.conn(id).CloseWithError(0, "lost")
	if a := h.settled(done); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
		t.Errorf("an answer lost with the connection: %d %s", a.status, a.raw)
	}
	h.until("live again", func(c combined) bool { return c.Environments[0].Live })
	time.Sleep(50 * time.Millisecond)
	if n := rec.count(); n != 3 {
		t.Errorf("the machine was asked %d actions, want 3, each once", n)
	}
}
