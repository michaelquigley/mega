package central

import (
	"net/http"
	"net/http/httptest"
	"os"
	"slices"
	"strings"
	"sync/atomic"
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

// two machines have a project of the same id, name and checkout, and a third
// was built before suspension. central shows each as its machine reports it,
// sends a command to the owner alone and once, and leaves the refusals to the
// machine.
func TestSuspensionIsItsMachines(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout), newStation(t, checkout)
	// loses the answer to a command it has carried out.
	var loses atomic.Bool
	one.join(h, "fortyfive", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Method == http.MethodPost && loses.CompareAndSwap(true, false) {
			one.api.ServeHTTP(httptest.NewRecorder(), r)
			panic(http.ErrAbortHandler)
		}
		one.api.ServeHTTP(w, r)
	}))
	two.join(h, "twentytwo", two.api)
	older := &feed{t: t, next: http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		w.Write([]byte(`{"id":"a0","name":"renamed"}`))
	}), state: gives(reporting())}
	eleven := h.joinServing("eleven", older).enrolled.Environment

	says := func(c combined) string {
		got := map[string]string{}
		for _, p := range c.Projects {
			got[p.Owner] = p.Suspension
		}
		return strings.Join([]string{got[one.id], got[two.id], got[eleven]}, " ")
	}
	c := h.until("all live, each as it reports", func(c combined) bool { return len(c.Projects) == 3 && says(c) == "active active " })
	at := func(id string) string {
		i := 0
		for c.Environments[i].ID != id {
			i++
		}
		return viewOf(c, i)
	}
	mine := "/api/projects/" + one.id + "." + project
	started := func(s *station, id string) {
		rt := s.start(t, id)
		rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
		s.says(rt, "unread")
	}
	started(one, talking)
	started(two, talking)
	h.until("both unread", func(c combined) bool { return len(c.NeedsYou) == 2 })
	one.reset()
	two.reset()

	if a := h.act("POST", mine+"/suspend", "", "another-run.1"); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("from a stale view: %d %s", a.status, a.raw)
	}
	if got := one.commands(); len(got) != 0 {
		t.Fatalf("a stale view reached the machine as %v", got)
	}
	loses.Store(true)
	if a := h.act("POST", mine+"/suspend", "", at(one.id)); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
		t.Errorf("an answer lost: %d %s", a.status, a.raw)
	}
	// the machine's own report settles it, and it asks for nothing now.
	h.until("suspended on fortyfive alone", func(c combined) bool {
		return says(c) == "suspended active " && slices.Equal(c.NeedsYou, []string{two.id + "." + talking})
	})
	if got := one.commands(); !slices.Equal(got, []string{"POST /api/projects/" + project + "/suspend"}) {
		t.Errorf("the machine was asked %v, want it once", got)
	}

	// a page that does not know of it is refused by the machine.
	launched := len(one.fake.Runtimes())
	for path, body := range map[string]string{
		mine + "/conversations": `{"harness":"claude","prompt":"go"}`,
		mine + "/models":        "",
		"/api/conversations/" + one.id + "." + talking + "/prompt": `{"text":"go"}`,
		"/api/conversations/" + one.id + "." + talking + "/start":  "",
	} {
		if a := h.act("POST", path, body, at(one.id)); a.status != http.StatusConflict || !strings.Contains(a.body.Message, "suspended") {
			t.Errorf("%s: %d %s", path, a.status, a.raw)
		}
	}
	if got := len(one.fake.Runtimes()); got != launched {
		t.Errorf("%d launches on a suspended project", got-launched)
	}

	// an answer that carries a project carries what its machine said of it.
	if a := h.act("PATCH", mine, `{"name":"renamed"}`, at(one.id)); a.status != http.StatusOK || !strings.Contains(a.raw, `"suspension": "suspended"`) {
		t.Errorf("renaming it: %d %s", a.status, a.raw)
	}
	if a := h.act("PATCH", "/api/projects/"+eleven+".a0", `{"name":"renamed"}`, at(eleven)); a.status != http.StatusOK || strings.Contains(a.raw, "suspension") {
		t.Errorf("renaming the older machine's: %d %s", a.status, a.raw)
	}

	if err := os.Rename(checkout, checkout+"-away"); err != nil {
		t.Fatal(err)
	}
	if a := h.act("POST", mine+"/resume", "", at(one.id)); a.status != http.StatusConflict || a.body.Code != "checkout_missing" {
		t.Errorf("resuming with no checkout: %d %s", a.status, a.raw)
	}
	if err := os.Rename(checkout+"-away", checkout); err != nil {
		t.Fatal(err)
	}
	if a := h.act("POST", mine+"/resume", "", at(one.id)); a.status != http.StatusAccepted || a.raw != "" {
		t.Errorf("resuming: %d %s", a.status, a.raw)
	}
	h.until("active, and unread again", func(c combined) bool { return says(c) == "active active " && len(c.NeedsYou) == 2 })
	if got := two.commands(); len(got) != 0 {
		t.Errorf("the other machine was asked %v", got)
	}
}
