package central

import (
	"encoding/json"
	"io"
	"net/http"
	"slices"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/server"
)

// newcomer is the project a machine registers in these tests, as it answers
// and as it reports it.
const (
	newcomer = "a1"
	created  = `{"id":"a1","name":"new","checkout":"/work/new"}`
)

// withNewcomer is reporting() with the newcomer in it too.
func withNewcomer() string {
	state := &server.StateView{}
	if err := dd.BindJSON(state, []byte(reporting())); err != nil {
		panic(err)
	}
	state.Projects = append(state.Projects, &server.ProjectView{ID: newcomer, Name: "new", Checkout: "/work/new"})
	body, err := dd.UnbindJSON(state)
	if err != nil {
		panic(err)
	}
	return string(body)
}

// registers answers a registration as a machine does.
func registers(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	io.WriteString(w, created)
}

// registration is a registration's ask, into workspace if one is named.
func registration(workspace string) string {
	body, err := dd.UnbindJSON(&registerRequest{Name: "new", Checkout: "/work/new", WorkspaceID: workspace})
	if err != nil {
		panic(err)
	}
	return string(body)
}

// outcome is what central answers of a registration it saw confirmed.
type outcome struct {
	Project struct {
		ID      string
		Starred bool
	}
	Reported      bool
	Joined        bool
	WorkspaceGone bool `json:"workspace_gone"`
}

func (h *hub) outcomeOf(a answer) outcome {
	h.t.Helper()
	var got outcome
	if a.status != http.StatusCreated || json.Unmarshal([]byte(a.raw), &got) != nil {
		h.t.Fatalf("the registration: %d %s", a.status, a.raw)
	}
	return got
}

// untilWaiting waits for a registration at central to be waiting for a read.
func (h *hub) untilWaiting(id string) {
	h.t.Helper()
	deadline := time.Now().Add(linktest.Wait)
	for time.Now().Before(deadline) {
		h.server.environments.mu.Lock()
		n := len(h.server.environments.machines[id].waiting)
		h.server.environments.mu.Unlock()
		if n > 0 {
			return
		}
		time.Sleep(5 * time.Millisecond)
	}
	h.t.Fatal("no registration came to wait")
}

func (h *hub) membersOf(workspace string) []string {
	for _, w := range h.combined().Workspaces {
		if w.ID == workspace {
			return w.members()
		}
	}
	h.t.Fatalf("no workspace '%s'", workspace)
	return nil
}

// a report read before the machine confirmed a registration comes in after
// it, without the project. central installs it, and waits for the single
// read that follows, whichever of the machine's notice of the change and its
// answer came first. the project joins the workspace once, from that read.
func TestARegistrationWaitsForALaterRead(t *testing.T) {
	for _, noticeFirst := range []bool{true, false} {
		t.Run(map[bool]string{true: "the notice first", false: "the answer first"}[noticeFirst], func(t *testing.T) {
			h := newHub(t, testStore(t))
			f, rec, id := h.joinRecorder("fortyfive")
			c := h.until("live", isLive(1))
			hq := h.makeWorkspace("hq")
			before, _ := f.counts()
			reads := f.holds()
			f.says(heartbeat)
			older := f.next1(reads)
			rec.answers(func(w http.ResponseWriter, r *http.Request) {
				if noticeFirst {
					f.says(notice)
					time.Sleep(50 * time.Millisecond)
				}
				registers(w, r)
			})
			done := h.actLater("POST", "/api/environments/"+id+"/projects", registration(hq), viewOf(c, 0))
			h.untilWaiting(id)
			if !noticeFirst {
				f.says(notice)
			}
			older.answer <- reporting()
			later := f.next1(reads)
			select {
			case a := <-done:
				t.Fatalf("answered from the older report: %d %s", a.status, a.raw)
			default:
			}
			if got := h.membersOf(hq); len(got) != 0 {
				t.Errorf("joined before a later read: %v", got)
			}
			later.answer <- withNewcomer()
			got := h.outcomeOf(h.settled(done))
			if got.Project.ID != id+"."+newcomer || got.Project.Starred || !got.Reported || !got.Joined {
				t.Errorf("the outcome: %+v", got)
			}
			if members := h.membersOf(hq); !slices.Equal(members, []string{id + "." + newcomer}) {
				t.Errorf("hq holds %v", members)
			}
			time.Sleep(50 * time.Millisecond)
			if after, _ := f.counts(); after != before+2 {
				t.Errorf("%d reads, want the held one and one after it", after-before)
			}
		})
	}
}

// each step of a registration has an outcome of its own, and neither is
// repeated or undone. central never tells the machine of its workspace.
func TestWhatCameOfARegistration(t *testing.T) {
	start := func(t *testing.T) (*hub, *feed, *recorder, string, string) {
		h := newHub(t, testStore(t))
		f, rec, id := h.joinRecorder("fortyfive")
		c := h.until("live", isLive(1))
		return h, f, rec, id, viewOf(c, 0)
	}
	register := func(h *hub, id, view, workspace string) answer {
		h.t.Helper()
		return h.act("POST", "/api/environments/"+id+"/projects", registration(workspace), view)
	}

	t.Run("into all projects", func(t *testing.T) {
		h, f, rec, id, view := start(t)
		rec.answers(func(w http.ResponseWriter, r *http.Request) {
			f.answers(gives(withNewcomer()))
			registers(w, r)
		})
		if got := h.outcomeOf(register(h, id, view, "")); !got.Reported || got.Joined {
			t.Errorf("the outcome: %+v", got)
		}
		if got := h.combined(); len(got.Projects) != 2 || len(got.Workspaces) != 0 {
			t.Errorf("central holds %d projects and %d workspaces", len(got.Projects), len(got.Workspaces))
		}
	})

	t.Run("the workspace gone before", func(t *testing.T) {
		h, _, rec, id, view := start(t)
		hq := h.makeWorkspace("hq")
		h.arranges("DELETE", "/api/workspaces/"+hq, "", http.StatusNoContent)
		rec.answers(registers)
		if a := register(h, id, view, hq); a.status != http.StatusNotFound || a.body.Code != codeNotFound {
			t.Errorf("into a workspace already gone: %d %s", a.status, a.raw)
		}
		if n := rec.count(); n != 0 {
			t.Errorf("the machine was asked %d times", n)
		}
	})

	t.Run("the workspace goes while central waits", func(t *testing.T) {
		h, f, rec, id, view := start(t)
		hq := h.makeWorkspace("hq")
		reads := f.holds()
		var asked []byte
		rec.answers(func(w http.ResponseWriter, r *http.Request) {
			asked, _ = io.ReadAll(r.Body)
			registers(w, r)
		})
		done := h.actLater("POST", "/api/environments/"+id+"/projects", registration(hq), view)
		h.untilWaiting(id)
		later := f.next1(reads)
		h.arranges("DELETE", "/api/workspaces/"+hq, "", http.StatusNoContent)
		later.answer <- withNewcomer()
		if got := h.outcomeOf(h.settled(done)); !got.Reported || got.Joined || !got.WorkspaceGone || got.Project.ID != id+"."+newcomer {
			t.Errorf("the outcome: %+v", got)
		}
		var sent map[string]any
		if err := json.Unmarshal(asked, &sent); err != nil || len(sent) != 2 || sent["name"] != "new" || sent["checkout"] != "/work/new" {
			t.Errorf("the machine was asked %s", asked)
		}
		if got := h.combined(); len(got.Projects) != 2 || len(got.Workspaces) != 0 {
			t.Errorf("central holds %d projects and %d workspaces", len(got.Projects), len(got.Workspaces))
		}
		if n := rec.count(); n != 1 {
			t.Errorf("the machine was asked %d times, want once", n)
		}
	})

	t.Run("the read fails", func(t *testing.T) {
		h, f, rec, id, view := start(t)
		hq := h.makeWorkspace("hq")
		rec.answers(func(w http.ResponseWriter, r *http.Request) {
			f.answers(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusInternalServerError) })
			registers(w, r)
		})
		if got := h.outcomeOf(register(h, id, view, hq)); got.Reported || got.Joined || got.Project.ID != id+"."+newcomer {
			t.Errorf("the outcome: %+v", got)
		}
		f.answers(gives(withNewcomer()))
		h.until("back with the project", func(c combined) bool { return c.Environments[0].Live && len(c.Projects) == 2 })
		time.Sleep(50 * time.Millisecond)
		if got := h.membersOf(hq); len(got) != 0 {
			t.Errorf("a membership repaired: %v", got)
		}
		if n := rec.count(); n != 1 {
			t.Errorf("the machine was asked %d times", n)
		}
	})

	t.Run("the answer is lost", func(t *testing.T) {
		h, _, rec, id, view := start(t)
		hq := h.makeWorkspace("hq")
		lost := make(chan struct{})
		rec.answers(func(_ http.ResponseWriter, r *http.Request) {
			close(lost)
			<-r.Context().Done()
		})
		done := h.actLater("POST", "/api/environments/"+id+"/projects", registration(hq), view)
		<-lost
		h.conn(id).CloseWithError(0, "lost")
		if a := h.settled(done); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
			t.Errorf("a lost answer: %d %s", a.status, a.raw)
		}
		h.until("live again", func(c combined) bool { return c.Environments[0].Live })
		time.Sleep(50 * time.Millisecond)
		if n := rec.count(); n != 1 {
			t.Errorf("the machine was asked %d times", n)
		}
		if got := h.membersOf(hq); len(got) != 0 {
			t.Errorf("hq holds %v", got)
		}
	})

	t.Run("refused or stale", func(t *testing.T) {
		h, _, rec, id, view := start(t)
		rec.answers(func(w http.ResponseWriter, _ *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			w.WriteHeader(http.StatusConflict)
			io.WriteString(w, `{"code":"conflict","message":"already registered as mega"}`)
		})
		if a := register(h, id, view, ""); a.status != http.StatusConflict || a.body.Code != codeConflict {
			t.Errorf("a refusal: %d %s", a.status, a.raw)
		}
		for _, stale := range []string{"", "another.1", view + "0"} {
			if a := register(h, id, stale, ""); a.status != http.StatusConflict || a.body.Code != codeStale {
				t.Errorf("from view '%s': %d %s", stale, a.status, a.raw)
			}
		}
		if a := register(h, "ffffffffffffffff", view, ""); a.status != http.StatusNotFound {
			t.Errorf("on no machine: %d %s", a.status, a.raw)
		}
		if n := rec.count(); n != 1 {
			t.Errorf("the machine was asked %d times, want only the refused one", n)
		}
	})
}
