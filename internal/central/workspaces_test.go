package central

import (
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"testing"
)

// makeWorkspace makes one of central's workspaces, and returns its id.
func (h *hub) makeWorkspace(name string) string {
	h.t.Helper()
	a := h.ask(h.browser, "POST", "/api/workspaces", fmt.Sprintf(`{"name":%q}`, name), nil)
	var made struct{ ID string }
	if err := json.Unmarshal([]byte(a.raw), &made); err != nil || a.status != http.StatusCreated || made.ID == "" {
		h.t.Fatalf("making '%s': %d %s", name, a.status, a.raw)
	}
	return made.ID
}

// arranges asks central to change its arrangement, and wants status.
func (h *hub) arranges(method, path, body string, status int) answer {
	h.t.Helper()
	a := h.ask(h.browser, method, path, body, nil)
	if a.status != status {
		h.t.Errorf("%s %s %s: %d %s, want %d", method, path, body, a.status, a.raw, status)
	}
	return a
}

func member(workspace, projectID string) string {
	return "/api/workspaces/" + workspace + "/projects/" + projectID
}

// starred is the ids of the projects starred in all projects.
func (c combined) starred() []string {
	got := []string{}
	for _, p := range c.Projects {
		if p.Starred {
			got = append(got, p.ID)
		}
	}
	return got
}

// central's workspaces and stars are its own. a machine's workspace of the
// same name, and its stars, are neither read nor changed, and nothing of
// central's arrangement reaches a machine. the rules are a mega's.
func TestCentralWorkspacesAreItsOwn(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout), newStation(t, checkout)
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	ones, twos := one.id+"."+project, two.id+"."+project
	tab := h.open(h.browser)

	local := h.makeWorkspace("local")
	h.hears(tab, "the new workspace", func(f frame) bool { return f.StateChanged && f.Owner == "" })
	h.arranges("POST", "/api/workspaces", `{"name":" LOCAL "}`, http.StatusConflict)
	h.arranges("POST", "/api/workspaces", `{"name":"All Projects"}`, http.StatusConflict)
	h.arranges("POST", "/api/workspaces", `{"name":"  "}`, http.StatusBadRequest)
	h.arranges("PUT", member(local, ones), "", http.StatusOK)
	h.arranges("PATCH", member(local, ones), `{"starred":true}`, http.StatusOK)
	h.arranges("PUT", "/api/stars/"+twos, "", http.StatusNoContent)

	got := h.combined()
	if len(got.Workspaces) != 1 || got.Workspaces[0].Name != "local" || !got.Workspaces[0].ShowOutside || !slices.Equal(got.Workspaces[0].members(), []string{ones + "*"}) {
		t.Errorf("central's workspaces: %+v", got.Workspaces)
	}
	if !slices.Equal(got.starred(), []string{twos}) {
		t.Errorf("starred in all projects: %v, want only twentytwo's", got.starred())
	}

	// what central refuses, as a mega would, and what it cannot know.
	h.arranges("PATCH", member(local, twos), `{"starred":true}`, http.StatusNotFound)
	h.arranges("PATCH", member(local, ones), `{}`, http.StatusBadRequest)
	h.arranges("PATCH", "/api/workspaces/"+local, `{}`, http.StatusBadRequest)
	h.arranges("PUT", member("ffffffffffffffff", ones), "", http.StatusNotFound)
	for _, unknown := range []string{project, one.id + ".ffffffffffffffff", "ffffffffffffffff." + project} {
		h.arranges("PUT", member(local, unknown), "", http.StatusNotFound)
		h.arranges("PUT", "/api/stars/"+unknown, "", http.StatusNotFound)
	}
	if a := h.act("PATCH", "/api/projects/"+ones, `{"starred":true}`, viewOf(got, 0)); a.status != http.StatusBadRequest {
		t.Errorf("a star sent to a machine: %d %s", a.status, a.raw)
	}

	h.arranges("PATCH", "/api/workspaces/"+local, `{"name":"hq","show_outside":false}`, http.StatusOK)
	h.arranges("PUT", member(local, twos), "", http.StatusOK)
	h.arranges("DELETE", member(local, ones), "", http.StatusOK)
	h.arranges("DELETE", "/api/stars/"+twos, "", http.StatusNoContent)
	got = h.combined()
	if w := got.Workspaces[0]; w.Name != "hq" || w.ShowOutside || !slices.Equal(w.members(), []string{twos}) || len(got.starred()) != 0 {
		t.Errorf("after the changes: %+v, starred %v", got.Workspaces, got.starred())
	}
	h.arranges("DELETE", "/api/workspaces/"+local, "", http.StatusNoContent)
	h.arranges("DELETE", "/api/workspaces/"+local, "", http.StatusNotFound)
	if got = h.combined(); len(got.Workspaces) != 0 {
		t.Errorf("a deleted workspace: %+v", got.Workspaces)
	}

	for _, s := range []*station{one, two} {
		state, err := s.svc.State()
		if err != nil {
			t.Fatal(err)
		}
		if len(state.Workspaces) != 1 || state.Workspaces[0].Name != "local" || len(state.Workspaces[0].Members) != 1 || state.Workspaces[0].Members[0].Starred || !state.Projects[0].Starred {
			t.Errorf("a machine's own arrangement changed: %+v, %+v", state.Workspaces, state.Projects)
		}
		select {
		case path := <-s.over:
			t.Errorf("'%s' reached a machine", path)
		default:
		}
	}
}

// a machine out of reach keeps its projects' places, and they can be
// changed while its last report is shown. central restarted with it still
// away holds them without showing them, and they return with it. revoking
// it forgets them, and enrolling again under its name is a machine anew.
func TestTheArrangementOutlivesAbsence(t *testing.T) {
	store := testStore(t)
	h := newHub(t, store)
	checkout := t.TempDir()
	here, away := newStation(t, checkout), newStation(t, checkout)
	here.join(h, "fortyfive", here.api)
	away.join(h, "twentytwo", away.api)
	h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	heres, aways := here.id+"."+project, away.id+"."+project
	hq := h.makeWorkspace("hq")
	h.arranges("PUT", member(hq, heres), "", http.StatusOK)
	h.arranges("PUT", "/api/stars/"+aways, "", http.StatusNoContent)

	away.Close()
	h.until("one gone", func(c combined) bool { return !c.Environments[1].Connected })
	h.arranges("PUT", member(hq, aways), "", http.StatusOK)
	h.arranges("PATCH", member(hq, aways), `{"starred":true}`, http.StatusOK)

	h.restart(t)
	got := h.until("the other back", func(c combined) bool { return c.Environments[0].Live })
	if len(got.Projects) != 1 || !slices.Equal(got.Workspaces[0].members(), []string{heres, aways + "*"}) {
		t.Errorf("after a restart with one away: %+v %+v", got.Projects, got.Workspaces)
	}
	// unreported, it cannot be arranged, and nothing of it is dropped.
	h.arranges("PUT", "/api/stars/"+aways, "", http.StatusNotFound)
	if stars := h.server.sessions.store.Document().Stars; !slices.Equal(stars, []string{aways}) {
		t.Errorf("the stars kept: %v", stars)
	}

	away.joined = h.start(away.enrolled, away.api)
	got = h.until("both back", func(c combined) bool { return c.Environments[1].Live && len(c.Projects) == 2 })
	if !slices.Equal(got.starred(), []string{aways}) || !slices.Equal(got.Workspaces[0].members(), []string{heres, aways + "*"}) {
		t.Errorf("on its return: starred %v, %+v", got.starred(), got.Workspaces)
	}

	if a := h.ask(h.browser, "DELETE", "/api/environments/"+away.id, "", nil); a.status != http.StatusNoContent {
		t.Fatalf("revoking: %d %s", a.status, a.raw)
	}
	got = h.until("revoked", func(c combined) bool { return len(c.Environments) == 1 })
	if !slices.Equal(got.Workspaces[0].members(), []string{heres}) || len(got.starred()) != 0 {
		t.Errorf("after revoking: %+v, starred %v", got.Workspaces, got.starred())
	}
	if doc := reopen(t, store).Document(); len(doc.Stars) != 0 || len(doc.Workspaces[0].Members) != 1 {
		t.Errorf("the record after revoking: %+v", doc)
	}

	again := newStation(t, checkout)
	again.join(h, "twentytwo", again.api)
	got = h.until("enrolled again", func(c combined) bool { return len(c.Environments) == 2 && c.Environments[1].Live })
	if again.id == away.id {
		t.Fatal("enrolling again gave back the old identity")
	}
	h.arranges("PUT", member(hq, aways), "", http.StatusNotFound)
	h.arranges("PUT", "/api/stars/"+aways, "", http.StatusNotFound)
	if a := h.act("PATCH", "/api/projects/"+aways, `{"name":"old"}`, viewOf(got, 1)); a.status != http.StatusNotFound {
		t.Errorf("an old address acted: %d %s", a.status, a.raw)
	}
}

// a project is gone from central's arrangement only when a whole, live
// report leaves it out. an ordinary report writes nothing, and a read that
// fails takes nothing away.
func TestRemovalIsLearnedFromALiveReport(t *testing.T) {
	store := testStore(t)
	h := newHub(t, store)
	s := newStation(t, t.TempDir())
	// the feed's event stream is the test's: it tells of each change itself.
	f := &feed{t: t, next: s.api}
	s.join(h, "fortyfive", f)
	h.until("live", isLive(1))
	ours := s.id + "." + project
	hq := h.makeWorkspace("hq")
	h.arranges("PUT", member(hq, ours), "", http.StatusOK)
	h.arranges("PUT", "/api/stars/"+ours, "", http.StatusNoContent)

	written := h.server.sessions.store.Document()
	if _, err := s.svc.RenameProject(project, "renamed"); err != nil {
		t.Fatal(err)
	}
	f.says(notice)
	h.until("the new name", func(c combined) bool { return c.Projects[0].Name == "renamed" })
	if h.server.sessions.store.Document() != written {
		t.Error("an ordinary report wrote central's record")
	}

	f.answers(func(w http.ResponseWriter, _ *http.Request) { w.WriteHeader(http.StatusInternalServerError) })
	f.says(notice)
	h.until("withdrawn", func(c combined) bool { return !c.Environments[0].Live })
	if err := s.svc.RemoveProject(project); err != nil {
		t.Fatal(err)
	}
	if got := h.combined(); !slices.Equal(got.Workspaces[0].members(), []string{ours}) || !slices.Equal(got.starred(), []string{ours}) {
		t.Errorf("a failed read took something away: %+v, starred %v", got.Workspaces, got.starred())
	}

	f.answers(nil)
	f.says(notice)
	got := h.until("live, without it", func(c combined) bool { return c.Environments[0].Live && len(c.Projects) == 0 })
	if len(got.Workspaces[0].Members) != 0 {
		t.Errorf("the members of a project gone: %+v", got.Workspaces)
	}
	if doc := reopen(t, store).Document(); len(doc.Stars) != 0 || len(doc.Workspaces[0].Members) != 0 {
		t.Errorf("the record: %+v", doc)
	}
}
