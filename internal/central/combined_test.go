package central

import (
	"context"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/internal/service"
)

// the ids every station's registry has, so that two of them collide in all
// but whose they are.
const (
	project = "00000000000000a0"
	asking  = "00000000000000c1"
	talking = "00000000000000c2"
)

// station is a machine with a real service and its real API, over a
// disposable registry and a fake harness.
type station struct {
	*joined
	id        string
	svc       *service.Service
	fake      *harnesstest.Harness
	untrusted atomic.Bool
	// api is what central reaches, and srv the server it is from.
	api http.Handler
	srv *server.Server
	// onScan, when set, runs at each event a history read passes.
	onScan atomic.Pointer[func(id string, seq int64)]
	// asked are the requests that came from central, and over is sent the
	// path of each whose handler has returned.
	mu    sync.Mutex
	asked []*http.Request
	over  chan string
}

// newStation is a service that has joined nothing yet. stations given the
// same checkout have the same of everything.
func newStation(t *testing.T, checkout string, types ...string) *station {
	t.Helper()
	return newStationOffering(t, checkout, nil, types...)
}

// newStationOffering is newStation with MCP profiles, the first the default.
func newStationOffering(t *testing.T, checkout string, profiles []service.MCPProfile, types ...string) *station {
	t.Helper()
	preferred := ""
	if len(profiles) > 0 {
		preferred = profiles[0].Name
	}
	dir := t.TempDir()
	reg, err := registry.Load(filepath.Join(dir, "registry.yaml"))
	if err != nil {
		t.Fatal(err)
	}
	conversation := func(id string) model.Conversation {
		return model.Conversation{ID: id, ProjectID: project, Name: "same", Harness: model.HarnessClaude, NativeID: "native-" + id, Mode: model.ModeLongLived, Runtime: model.RuntimeNone, PermissionMode: model.PermissionModeDefault, Model: harnesstest.DefaultModel, Effort: harnesstest.DefaultEffort}
	}
	err = reg.Update(func(d *registry.Document) error {
		d.Projects = []model.Project{{ID: project, Name: "mega", Checkout: checkout, Starred: true}}
		d.Conversations = []model.Conversation{conversation(asking), conversation(talking)}
		d.Workspaces = []model.Workspace{{ID: "00000000000000b0", Name: "local", Members: []model.Member{{ProjectID: project}}}}
		return nil
	})
	if err != nil {
		t.Fatal(err)
	}
	s := &station{fake: harnesstest.New(model.HarnessClaude), over: make(chan string, 64)}
	resolver := service.DefaultResolver([]string{"HOME=" + t.TempDir(), "SHELL=/bin/bash"})
	resolver.SkipProfile = true
	s.svc, err = service.New(reg, service.Options{
		IsUntrusted:  func(string) bool { return s.untrusted.Load() },
		EventLogPath: func(id string) string { return filepath.Join(dir, "conversations", id, "events.jsonl") },
		Harnesses:    []harness.Harness{s.fake},
		Types:        types,
		MCPProfiles:  profiles,
		MCPDefault:   preferred,
		Resolver:     resolver,
		OnScan: func(id string, seq int64) {
			if fn := s.onScan.Load(); fn != nil {
				(*fn)(id, seq)
			}
		},
		Exit: func(reason error) { panic(reason) }, // no write fails here
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.svc.Close)
	s.srv = server.New(s.svc, server.About{Version: "v-" + strings.Join(types, "-")})
	api := s.srv.LinkHandler()
	s.api = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		s.mu.Lock()
		s.asked = append(s.asked, r)
		s.mu.Unlock()
		api.ServeHTTP(w, r)
		if r.URL.Path != "/api/state" && r.URL.Path != "/api/stream" {
			s.over <- r.URL.Path
		}
	})
	return s
}

func (s *station) join(h *hub, name string, handler http.Handler) {
	h.t.Helper()
	s.joined = h.joinServing(name, handler)
	s.id = s.enrolled.Environment
}

// start runs a conversation with no turn in it.
func (s *station) start(t *testing.T, id string) *harnesstest.Runtime {
	t.Helper()
	if err := s.svc.Start(id); err != nil {
		t.Fatal(err)
	}
	return s.fake.Last()
}

func (s *station) says(rt *harnesstest.Runtime, text string) {
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: text})
}

func ofEvent(text string) func(frame) bool {
	return func(f frame) bool { return f.Event != nil && f.Event.Text == text }
}

// history reads a conversation through central and returns what was said.
func (h *hub) history(id, query string) []string {
	h.t.Helper()
	a := h.ask(h.browser, "GET", "/api/conversations/"+id+"/events"+query, "", nil)
	var got struct {
		Events []struct{ Kind, Text string }
	}
	if err := json.Unmarshal([]byte(a.raw), &got); err != nil || a.status != http.StatusOK {
		h.t.Fatalf("the history of '%s': %d %s", id, a.status, a.raw)
	}
	said := []string{}
	for _, ev := range got.Events {
		if ev.Kind == model.EventAssistant {
			said = append(said, ev.Text)
		}
	}
	return said
}

// two services whose registries are the same: one checkout path, one project
// id, the same conversations and native sessions. each is reported, heard and
// read as its own.
func TestTwoMachinesWithTheSameIDs(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout, "design"), newStation(t, checkout, "review")
	two.fake.SetMissing(errors.New("not installed"))
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	two.fake.SetMissing(nil)
	tab := h.open(h.browser)

	oneAsks, twoAsks := one.start(t, asking), two.start(t, asking)
	twoTalks, oneTalks := two.start(t, talking), one.start(t, talking)
	two.says(twoTalks, "from twentytwo")
	one.says(oneTalks, "from fortyfive")
	for range 2 {
		got := h.hears(tab, "what each said", func(f frame) bool { return f.Event != nil && f.Event.Text != "" })
		from := map[string]*station{"from fortyfive": one, "from twentytwo": two}[got.Event.Text]
		if from == nil || got.Owner != from.id || got.ConversationID != from.id+"."+talking {
			t.Errorf("'%s' came as %+v", got.Event.Text, got)
		}
	}
	twoAsks.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	request := oneAsks.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	if err := two.svc.ArmShutdown(); err != nil {
		t.Fatal(err)
	}

	want := []string{two.id + "." + asking, one.id + "." + asking, two.id + "." + talking, one.id + "." + talking}
	got := h.until("what waits, in order", func(c combined) bool {
		return slices.Equal(c.NeedsYou, want) && c.Environments[1].Shutdown.Armed
	})
	if len(got.Projects) != 2 || got.Projects[0].ID != one.id+"."+project || got.Projects[0].Owner != one.id || got.Projects[1].ID != two.id+"."+project || got.Projects[1].Checkout != checkout {
		t.Errorf("projects: %+v", got.Projects)
	}
	if got.Environments[0].Shutdown.Armed || !slices.Equal(got.Environments[0].Types, []string{"design"}) || !slices.Equal(got.Environments[1].Types, []string{"review"}) {
		t.Errorf("the machines: %+v", got.Environments)
	}
	if len(got.Workspaces) != 0 || got.Projects[0].Starred || got.Projects[1].Starred {
		t.Errorf("a machine's own workspaces or stars are shown: %v, %+v", got.Workspaces, got.Projects)
	}
	for _, c := range got.Conversations {
		_, local, _ := split(c.ID)
		if c.NativeID != "native-"+local {
			t.Errorf("a native id was changed: %+v", c)
		}
		if c.AttentionAt == "" {
			t.Errorf("'%s' waits since no time given: %+v", c.ID, c)
		}
		if c.ID == one.id+"."+asking && (len(c.Pending) != 1 || c.Pending[0].ID != request) {
			t.Errorf("a request id was changed: %+v, want '%s'", c.Pending, request)
		}
	}

	for _, s := range []*station{one, two} {
		name := map[*station]string{one: "fortyfive", two: "twentytwo"}[s]
		if said := h.history(s.id+"."+talking, "?since=0"); !slices.Equal(said, []string{"from " + name}) {
			t.Errorf("the history at '%s': %v", name, said)
		}
	}

	// answered at the machine, the request leaves central's list too.
	if err := one.svc.Answer(asking, request, harness.Answer{Decision: harness.DecisionAllow}); err != nil {
		t.Fatal(err)
	}
	h.until("the answer", func(c combined) bool { return slices.Equal(c.NeedsYou, []string{want[0], want[2], want[3]}) })
}

// a machine goes and comes back, and the other is asked and heard
// throughout. nothing meant for the one that is away reaches the other,
// though it has a conversation of that id.
func TestOneMachineAway(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	here, away := newStation(t, checkout), newStation(t, checkout)
	here.join(h, "fortyfive", here.api)
	away.join(h, "twentytwo", away.api)
	rt, other := here.start(t, talking), away.start(t, talking)
	away.says(other, "before")
	h.until("both live, and one unread", func(c combined) bool {
		return c.Environments[0].Live && c.Environments[1].Live && len(c.NeedsYou) == 1
	})
	tab := h.open(h.browser)
	away.Close()
	if got := h.hears(tab, "the withdrawal", withdrawal); got.Owner != away.id {
		t.Errorf("withdrawn: %+v", got)
	}
	got := h.until("one gone", func(c combined) bool { return !c.Environments[1].Connected })
	if !got.Environments[0].Live || got.Environments[1].Live || len(got.Projects) != 2 || len(got.Conversations) != 4 || len(got.NeedsYou) != 0 {
		t.Errorf("with one gone: %+v", got)
	}
	here.says(rt, "still here")
	h.hears(tab, "the one that stayed", ofEvent("still here"))
	if a := h.ask(h.browser, "GET", "/api/conversations/"+away.id+"."+talking+"/events", "", nil); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("a history at the one gone: %d %s", a.status, a.raw)
	}
	select {
	case path := <-here.over:
		t.Errorf("the one that stayed was asked for '%s'", path)
	default:
	}
	away.says(other, "while away")

	// central restarts with it still gone. it stays enrolled, and what it last
	// reported is not known.
	run := got.Run
	h.restart(t)
	got = h.until("the other back", func(c combined) bool { return c.Environments[0].Live })
	if got.Run == run {
		t.Error("two runs of central have one id")
	}
	if e := got.Environments[1]; e.ID != away.id || e.Connected || e.Live || e.ReportedAt != "" || e.Generation != 0 || len(got.Projects) != 1 || len(got.Conversations) != 2 {
		t.Errorf("after a restart: %+v", got)
	}

	away.joined = h.start(away.enrolled, away.api)
	h.until("both live again", func(c combined) bool { return c.Environments[1].Live && len(c.Projects) == 2 })
	if said := h.history(away.id+"."+talking, ""); !slices.Equal(said, []string{"before", "while away"}) {
		t.Errorf("what it did while away: %v", said)
	}
}

// a checkout and claude's trust in it change with nothing said. the next
// heartbeat brings both, over the same stream.
func TestAHeartbeatBringsWhatNobodyAnnounced(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := filepath.Join(t.TempDir(), "mega")
	s := newStation(t, checkout)
	s.untrusted.Store(true)
	f := &feed{t: t, next: s.api}
	s.join(h, "fortyfive", f)
	got := h.until("live", isLive(1))
	if p := got.Projects[0]; p.CheckoutMissing == "" || !p.Untrusted {
		t.Fatalf("before: %+v", p)
	}
	if err := os.Mkdir(checkout, 0o755); err != nil {
		t.Fatal(err)
	}
	s.untrusted.Store(false)
	f.says(heartbeat)
	h.until("the checkout and the trust", func(c combined) bool {
		return c.Projects[0].CheckoutMissing == "" && !c.Projects[0].Untrusted
	})
	if reads, streams := f.counts(); reads != 2 || streams != 1 {
		t.Errorf("%d reads over %d streams, want 2 over 1", reads, streams)
	}
}

// the reads central passes on reach their handlers with the arguments they
// take and nothing else of the browser's, and the answers come back as they
// were given.
func TestWhatIsPassedOn(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir(), "design")
	s.join(h, "fortyfive", s.api)
	rt := s.start(t, talking)
	for _, text := range []string{"one", "two", "three"} {
		s.says(rt, text)
	}
	rt.Emit(&model.Event{Kind: model.EventToolUse, Tool: "Bash", Text: "ls", Raw: map[string]any{"command": "ls -l"}})
	seq := ""
	h.until("live, and all of it recorded", func(c combined) bool { return c.Environments[0].Live && len(c.NeedsYou) == 1 })
	conversation := "/api/conversations/" + s.id + "." + talking
	a := h.ask(h.browser, "GET", conversation+"/events?native=1", "", nil)
	var whole struct {
		Events []struct {
			Seq  json.Number
			Kind string
		}
	}
	if err := json.Unmarshal([]byte(a.raw), &whole); err != nil {
		t.Fatal(err)
	}
	for _, ev := range whole.Events {
		if ev.Kind == model.EventToolUse {
			seq = ev.Seq.String()
		}
	}
	for _, tc := range []struct {
		path, reaches string
		status        int
		says          string
	}{
		{conversation + "/events?since=2&native=1&turns=&extra=1", "/api/conversations/" + talking + "/events?native=1&since=2&turns=", 200, `"three"`},
		{conversation + "/events?turns=0", "/api/conversations/" + talking + "/events?turns=0", 400, `turns must be a positive integer`},
		{conversation + "/events/" + seq + "/invocation?x=1", "/api/conversations/" + talking + "/events/" + seq + "/invocation", 200, `ls -l`},
		{conversation + "/events/999/invocation", "/api/conversations/" + talking + "/events/999/invocation", 404, `"not_found"`},
		{"/api/conversations/" + s.id + ".ffff/events", "/api/conversations/ffff/events", 404, `"not_found"`},
		{"/api/environments/" + s.id + "/version?x=1", "/api/version", 200, `v-design`},
		{"/api/environments/" + s.id + "/folders?path=%2Fnowhere%2F..&x=1", "/api/folders?path=%2Fnowhere%2F..", 200, `outside the projects root`},
	} {
		s.mu.Lock()
		s.asked = nil
		s.mu.Unlock()
		a := h.ask(h.browser, "GET", tc.path, "", func(r *http.Request) { r.Header.Set("X-Browser", "yes") })
		if a.status != tc.status || !strings.Contains(a.raw, tc.says) || a.header.Get("Content-Type") != "application/json" {
			t.Errorf("%s: %d %s", tc.path, a.status, a.raw)
		}
		s.mu.Lock()
		reached := slices.DeleteFunc(slices.Clone(s.asked), func(r *http.Request) bool { return r.URL.Path == "/api/state" })
		s.mu.Unlock()
		if len(reached) != 1 || reached[0].Method != "GET" || reached[0].URL.String() != tc.reaches || reached[0].Header.Get("Cookie")+reached[0].Header.Get("X-Browser")+reached[0].Header.Get("Origin") != "" {
			t.Errorf("%s reached the machine as %+v", tc.path, reached)
		}
	}

	// and what is not passed on at all.
	s.mu.Lock()
	s.asked = nil
	s.mu.Unlock()
	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{"GET", "/api/conversations/" + talking + "/events", 404},
		{"GET", "/api/conversations/ffffffffffffffff." + talking + "/events", 404},
		{"GET", conversation + "/events/%2e%2e/invocation", 400},
		{"GET", "/api/environments/ffffffffffffffff/version", 404},
		{"GET", "/api/projects/" + s.id + "." + project + "/models", 404},
		{"POST", "/api/environments/" + s.id + "/shutdown", 409},
		{"POST", "/api/shutdown/arm", 404},
		{"POST", "/api/enrollment/reload", 404},
		{"POST", "/api/projects", 404},
	} {
		if a := h.ask(h.browser, tc.method, tc.path, "{}", nil); a.status != tc.status {
			t.Errorf("%s %s: %d %s", tc.method, tc.path, a.status, a.raw)
		}
	}
	for _, path := range []string{conversation + "/events", "/api/version", "/api/environments/" + s.id + "/version"} {
		if a := h.ask(browser{}, "GET", path, "", nil); a.status != http.StatusUnauthorized {
			t.Errorf("%s, signed out: %d", path, a.status)
		}
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for _, r := range s.asked {
		if r.URL.Path != "/api/state" {
			t.Errorf("'%s %s' reached the machine", r.Method, r.URL)
		}
	}
}

// the browser gives up a history read that the machine has only begun. the
// machine stops where it is, reads none of the rest and answers nothing, and
// its events go on arriving.
func TestAnAbandonedHistoryStopsAtTheMachine(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir())
	var writes atomic.Int64
	cancelled := make(chan struct{})
	s.join(h, "fortyfive", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasSuffix(r.URL.Path, "/events") {
			go func() { <-r.Context().Done(); close(cancelled) }()
			w = &countedWriter{w, &writes}
		}
		s.api.ServeHTTP(w, r)
	}))
	rt := s.start(t, talking)
	for range 50 {
		s.says(rt, "more")
	}
	h.until("live", func(c combined) bool { return c.Environments[0].Live })
	tab := h.open(h.browser)

	var scanned atomic.Int64
	reached, release := make(chan struct{}), make(chan struct{})
	hold := func(string, int64) {
		if scanned.Add(1) == 3 {
			close(reached)
			<-release
		}
	}
	s.onScan.Store(&hold)
	ctx, giveUp := context.WithCancel(context.Background())
	defer giveUp()
	req, _ := http.NewRequestWithContext(ctx, "GET", h.http.URL+"/api/conversations/"+s.id+"."+talking+"/events", nil)
	req.Host = strings.TrimPrefix(testOrigin, "https://")
	req.AddCookie(&http.Cookie{Name: cookieName, Value: h.browser.cookie})
	gave := make(chan error, 1)
	go func() {
		resp, err := http.DefaultClient.Do(req)
		if err == nil {
			_, err = io.Copy(io.Discard, resp.Body)
		}
		gave <- err
	}()
	wait := func(what string, done <-chan struct{}) {
		t.Helper()
		select {
		case <-done:
		case <-time.After(linktest.Wait):
			t.Fatalf("timed out waiting for %s", what)
		}
	}
	wait("the read to begin", reached)
	giveUp()
	wait("the machine to hear of it", cancelled)
	close(release)
	select {
	case path := <-s.over:
		if !strings.HasSuffix(path, "/events") {
			t.Errorf("'%s' ended", path)
		}
	case <-time.After(linktest.Wait):
		t.Fatal("the machine's handler never returned")
	}
	if err := <-gave; err == nil {
		t.Error("the abandoned read was answered")
	}
	if scanned.Load() != 3 || writes.Load() != 0 {
		t.Errorf("the machine went on to event %d and wrote %d times", scanned.Load(), writes.Load())
	}
	s.says(rt, "afterwards")
	if got := h.hears(tab, "an event afterwards", ofEvent("afterwards")); got.Generation != 1 {
		t.Errorf("the event stream was replaced: %+v", got)
	}
}

type countedWriter struct {
	http.ResponseWriter
	writes *atomic.Int64
}

func (w *countedWriter) Write(p []byte) (int, error) {
	w.writes.Add(1)
	return w.ResponseWriter.Write(p)
}

// an answer cut off on its way from the machine is cut off for the browser,
// and never ends as if it were whole.
func TestAHalfAnswerIsNotWhole(t *testing.T) {
	h := newHub(t, testStore(t))
	f := &feed{t: t, state: gives(reporting()), next: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.WriteString(w, `{"events":[`)
		w.(http.Flusher).Flush()
		panic(http.ErrAbortHandler)
	})}
	m := h.joinServing("fortyfive", f)
	h.until("live", isLive(1))
	req, _ := http.NewRequest("GET", h.http.URL+"/api/environments/"+m.enrolled.Environment+"/version", nil)
	req.Host = strings.TrimPrefix(testOrigin, "https://")
	req.AddCookie(&http.Cookie{Name: cookieName, Value: h.browser.cookie})
	resp, err := http.DefaultClient.Do(req)
	if err == nil {
		_, err = io.ReadAll(resp.Body)
		resp.Body.Close()
	}
	if err == nil {
		t.Error("half an answer was taken for a whole one")
	}
	if !h.combined().Environments[0].Live {
		t.Error("a read that failed took the machine out of use")
	}
}

// a page can tell central's build and time zone from a machine's.
func TestCentralAnswersForItself(t *testing.T) {
	h := newHub(t, testStore(t))
	h.server.about = server.About{Version: "v-central", Interface: "abc"}
	h.server.zone = "America/New_York"
	if a := h.ask(h.browser, "GET", "/api/version", "", nil); a.status != http.StatusOK || !strings.Contains(a.raw, `"v-central"`) || strings.Contains(a.raw, "claude_sdk") {
		t.Errorf("the version: %d %s", a.status, a.raw)
	}
	a := h.ask(h.browser, "GET", "/api/state", "", nil)
	if a.header.Get(server.BuildHeader) != "abc" || !strings.Contains(a.raw, `"time_zone": "America/New_York"`) {
		t.Errorf("the state: %v %s", a.header, a.raw)
	}
}
