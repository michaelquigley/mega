package central

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/ranger"
)

// stationRanger is the Ranger a station runs: it answers as the test says,
// and counts what reaches it.
type stationRanger struct {
	mu     sync.Mutex
	asked  []string
	answer http.HandlerFunc
	url    string
}

func (sr *stationRanger) Status() ranger.Status           { return ranger.Status{State: ranger.StateRunning} }
func (sr *stationRanger) Start() (ranger.Status, error)   { return sr.Status(), nil }
func (sr *stationRanger) Restart() (ranger.Status, error) { return sr.Status(), nil }
func (sr *stationRanger) URL() string                     { return sr.url }

func (sr *stationRanger) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	sr.mu.Lock()
	sr.asked = append(sr.asked, r.Method+" "+r.URL.RequestURI())
	answer := sr.answer
	sr.mu.Unlock()
	answer(w, r)
}

func (sr *stationRanger) count() int {
	sr.mu.Lock()
	defer sr.mu.Unlock()
	return len(sr.asked)
}

func (sr *stationRanger) answers(answer http.HandlerFunc) {
	sr.mu.Lock()
	defer sr.mu.Unlock()
	sr.answer = answer
}

// runRanger gives a station a Ranger that answers with its own name.
func (s *station) runRanger(t *testing.T, name string) *stationRanger {
	t.Helper()
	sr := &stationRanger{}
	sr.answer = func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.Method != http.MethodGet {
			body, _ := io.ReadAll(r.Body)
			w.WriteHeader(http.StatusConflict)
			io.WriteString(w, `{"reason":"item_conflict","message":"`+name+` refused `+strings.ReplaceAll(string(body), `"`, `'`)+`"}`)
			return
		}
		io.WriteString(w, `{"from":"`+name+`","query":"`+r.URL.RawQuery+`"}`)
	}
	ts := httptest.NewServer(sr)
	t.Cleanup(ts.Close)
	sr.url = ts.URL
	s.srv.SetRanger(sr)
	return sr
}

// a project's Ranger through central: the outer id picks the machine and
// its project, though both machines have a project of that id; a read
// passes with its whole query and comes back as Ranger gave it; a change
// goes only from the machine's live view, once, and Ranger's refusal comes
// back whole; and a path naming another project, or a change to a file,
// reaches no machine.
func TestRangerThroughCentral(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout), newStation(t, checkout)
	oneRanger, twoRanger := one.runRanger(t, "fortyfive"), two.runRanger(t, "twentytwo")
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	c := h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live && len(c.Projects) == 2 })
	// each project's Ranger name is its machine's own, beside the id central
	// qualifies.
	for _, p := range c.Projects {
		if p.RangerProject != project || p.ID != p.Owner+"."+project {
			t.Errorf("a project at central: %s on %s, Ranger's %q", p.ID, p.Owner, p.RangerProject)
		}
	}
	at := func(s *station, rest string) string {
		return "/api/projects/" + s.id + "." + project + "/ranger/" + rest
	}

	for _, s := range []*station{one, two} {
		name := map[*station]string{one: "fortyfive", two: "twentytwo"}[s]
		a := h.ask(h.browser, "GET", at(s, "api/v1/projects/"+project+"/search?q=lantern&tag=beacon"), "", nil)
		if a.status != http.StatusOK || a.raw != `{"from":"`+name+`","query":"q=lantern&tag=beacon"}` || a.header.Get("Content-Type") != "application/json" {
			t.Errorf("a search on %s: %d %s", name, a.status, a.raw)
		}
	}

	if a := h.ask(h.browser, "GET", at(one, "future/"+project+"/an-item/%7Bseq%7D"), "", nil); a.status != http.StatusOK {
		t.Errorf("a file named like a route's placeholder: %d %s", a.status, a.raw)
	}
	move := at(two, "api/v1/projects/"+project+"/v2/views/roadmap/place")
	if a := h.act("POST", move, `{"slug":"a"}`, viewOf(c, 1)); a.status != http.StatusConflict || a.raw != `{"reason":"item_conflict","message":"twentytwo refused {'slug':'a'}"}` {
		t.Errorf("a move Ranger refused: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", move, `{"slug":"a"}`, c.Run+".2"); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("a move from a generation not the machine's: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", move, `{"slug":"a"}`, ""); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("a move from no view: %d %s", a.status, a.raw)
	}

	for _, tc := range []struct {
		method, path string
		status       int
	}{
		{"GET", at(one, "api/v1/projects/00000000000000a1/board"), http.StatusNotFound},
		{"POST", at(one, "api/v1/projects/00000000000000a1/items"), http.StatusNotFound},
		{"GET", at(one, "future/00000000000000a1/a/index.md"), http.StatusNotFound},
		{"GET", at(one, "api/v1/projects"), http.StatusNotFound},
		{"GET", at(one, "index.html"), http.StatusNotFound},
		{"PUT", at(one, "roadmap/"+project+"/a.md"), http.StatusMethodNotAllowed},
	} {
		if a := h.act(tc.method, tc.path, "{}", viewOf(c, 0)); a.status != tc.status {
			t.Errorf("%s %s: %d %s", tc.method, tc.path, a.status, a.raw)
		}
	}
	if n, m := oneRanger.count(), twoRanger.count(); n != 2 || m != 2 {
		t.Errorf("fortyfive's Ranger was asked %d, twentytwo's %d, want 2 and 2", n, m)
	}
	time.Sleep(50 * time.Millisecond)
	for _, s := range []*station{one, two} {
		s.mu.Lock()
		for _, r := range s.asked {
			if strings.Contains(r.URL.Path, "00000000000000a1") || strings.HasSuffix(r.URL.Path, "/api/v1/projects") || strings.HasSuffix(r.URL.Path, "index.html") {
				t.Errorf("a refused path reached a machine: %s", r.URL.Path)
			}
		}
		s.mu.Unlock()
	}

	// a machine out of reach is central's to say.
	two.Close()
	h.until("twentytwo gone", func(c combined) bool { return !c.Environments[1].Live })
	if a := h.ask(h.browser, "GET", at(two, "api/v1/projects/"+project+"/v2/project"), "", nil); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("a read at a machine out of reach: %d %s", a.status, a.raw)
	}
}

// a checkout's file comes through central as it does at the machine, with
// the rules set on central's own answer, since central passes on only a
// read's type and length.
func TestRangerFilesThroughCentral(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir())
	sr := s.runRanger(t, "fortyfive")
	sr.answers(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/html")
		io.WriteString(w, "<svg><script>alert(1)</script></svg>")
	})
	s.join(h, "fortyfive", s.api)
	h.until("live", isLive(1))
	for _, tc := range []struct{ path, kind, disposition string }{
		{"future/" + project + "/an-item/diagram.svg", "image/svg+xml", "attachment; filename=diagram.svg"},
		{"roadmap/" + project + "/images/shot.png", "image/png", ""},
		{"future/" + project + "/an-item/page.html", "application/octet-stream", "attachment; filename=page.html"},
	} {
		a := h.ask(h.browser, "GET", "/api/projects/"+s.id+"."+project+"/ranger/"+tc.path, "", nil)
		if a.status != http.StatusOK || a.raw != "<svg><script>alert(1)</script></svg>" || a.header.Get("Content-Type") != tc.kind || a.header.Get("Content-Disposition") != tc.disposition ||
			a.header.Get("X-Content-Type-Options") != "nosniff" || a.header.Get("Content-Security-Policy") != "sandbox" {
			t.Errorf("%s: %d %q %v", tc.path, a.status, a.raw, a.header)
		}
	}
}

// a change whose answer is lost, between Ranger and its machine or between
// the machine and central, is not known, and nothing asks it again.
func TestRangerLostAnswerThroughCentral(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir())
	sr := s.runRanger(t, "fortyfive")
	s.join(h, "fortyfive", s.api)
	c := h.until("live", isLive(1))
	move := "/api/projects/" + s.id + "." + project + "/ranger/api/v1/projects/" + project + "/order/horizon"

	sr.answers(func(w http.ResponseWriter, _ *http.Request) {
		if conn, _, err := w.(http.Hijacker).Hijack(); err == nil {
			conn.Close()
		}
	})
	if a := h.act("PUT", move, `{"order":["a.md"]}`, viewOf(c, 0)); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
		t.Errorf("lost between Ranger and the machine: %d %s", a.status, a.raw)
	}

	reached, release := make(chan struct{}), make(chan struct{})
	defer close(release)
	sr.answers(func(_ http.ResponseWriter, r *http.Request) {
		close(reached)
		select {
		case <-r.Context().Done():
		case <-release:
		}
	})
	done := h.actLater("PUT", move, `{"order":["a.md"]}`, viewOf(c, 0))
	<-reached
	h.conn(s.id).CloseWithError(0, "lost")
	if a := h.settled(done); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
		t.Errorf("lost between the machine and central: %d %s", a.status, a.raw)
	}
	h.until("live again", func(c combined) bool { return c.Environments[0].Live })
	time.Sleep(50 * time.Millisecond)
	if n := sr.count(); n != 2 {
		t.Errorf("Ranger was asked %d times, want 2, each once", n)
	}
}
