package service

import (
	"fmt"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

// members renders a workspace's members as "id*" for starred and "id" for
// not, in order.
func members(w model.Workspace) string {
	var out []string
	for _, m := range w.Members {
		if m.Starred {
			out = append(out, m.ProjectID+"*")
		} else {
			out = append(out, m.ProjectID)
		}
	}
	return strings.Join(out, " ")
}

// namedOf returns the named workspace id as the read shows it.
func namedOf(t *testing.T, svc *Service, id string) model.Workspace {
	t.Helper()
	for _, w := range workspaceOf(t, svc).Workspaces {
		if w.ID == id {
			return w
		}
	}
	t.Fatalf("no workspace '%s' in the read", id)
	return model.Workspace{}
}

func createWorkspace(t *testing.T, svc *Service, name string) model.Workspace {
	t.Helper()
	w, err := svc.CreateWorkspace(name)
	if err != nil {
		t.Fatal(err)
	}
	return w
}

func registerIn(t *testing.T, svc *Service, name, workspaceID string) model.Project {
	t.Helper()
	p, err := svc.RegisterProject(name, t.TempDir(), workspaceID)
	if err != nil {
		t.Fatal(err)
	}
	return p
}

// a name is trimmed, required, distinct among the named workspaces ignoring
// case, and never All projects; a rename may keep the workspace's own name in
// another case. a new workspace is empty and counts what waits outside it.
func TestWorkspaceNames(t *testing.T) {
	svc := tempService(t)
	music, err := svc.CreateWorkspace("  music ")
	if err != nil || music.Name != "music" || !music.ShowOutside || len(music.Members) != 0 || music.ID == "" {
		t.Fatalf("create: %+v, %v", music, err)
	}
	_, err = svc.CreateWorkspace(" ")
	wantCode(t, err, CodeInvalid)
	_, err = svc.CreateWorkspace("MUSIC")
	wantCode(t, err, CodeConflict)
	_, err = svc.CreateWorkspace(" all PROJECTS ")
	wantCode(t, err, CodeConflict)
	hq := createWorkspace(t, svc, "hq")

	rename := func(id, name string) (model.Workspace, error) {
		return svc.UpdateWorkspace(id, WorkspaceChange{Name: &name})
	}
	_, err = rename(hq.ID, "Music")
	wantCode(t, err, CodeConflict)
	_, err = rename(hq.ID, "All Projects")
	wantCode(t, err, CodeConflict)
	_, err = rename(hq.ID, "")
	wantCode(t, err, CodeInvalid)
	if same, err := rename(music.ID, "Music"); err != nil || same.Name != "Music" {
		t.Errorf("a rename to its own name in another case: %+v, %v", same, err)
	}
	_, err = svc.UpdateWorkspace(hq.ID, WorkspaceChange{})
	if wantCode(t, err, CodeInvalid); err == nil || !strings.Contains(err.Error(), "show_outside") {
		t.Errorf("a change that names nothing: %v", err)
	}
	_, err = rename("absent", "x")
	wantCode(t, err, CodeNotFound)
	off := false
	quiet, err := svc.UpdateWorkspace(hq.ID, WorkspaceChange{ShowOutside: &off})
	if err != nil || quiet.ShowOutside || quiet.Name != "hq" {
		t.Errorf("show_outside alone: %+v, %v", quiet, err)
	}
	if got := workspaceOf(t, svc).Workspaces; len(got) != 2 || got[0].Name != "Music" || got[1].Name != "hq" || got[1].ShowOutside {
		t.Errorf("the read, in the order created: %+v", got)
	}
}

// a project is admitted, starred and taken out one change at a time, each
// applied to what the workspace holds then. admitting it again keeps its
// star; taking it out takes the star; taking out one not admitted changes
// nothing. a star is never given to a project not admitted, so a stale page's
// star after a removal adds nothing back.
func TestWorkspaceMembershipRules(t *testing.T) {
	svc := tempService(t)
	music := createWorkspace(t, svc, "music")
	a := registerIn(t, svc, "a", "")
	b := registerIn(t, svc, "b", "")

	joined, err := svc.JoinWorkspace(music.ID, a.ID)
	if err != nil || members(joined) != a.ID {
		t.Fatalf("join: %+v, %v", joined, err)
	}
	if starred, err := svc.StarInWorkspace(music.ID, a.ID, true); err != nil || members(starred) != a.ID+"*" {
		t.Fatalf("star: %+v, %v", starred, err)
	}
	if again, err := svc.JoinWorkspace(music.ID, a.ID); err != nil || members(again) != a.ID+"*" {
		t.Errorf("joining again lost the star: %+v, %v", again, err)
	}
	if left, err := svc.LeaveWorkspace(music.ID, b.ID); err != nil || members(left) != a.ID+"*" {
		t.Errorf("leaving when not admitted: %+v, %v", left, err)
	}
	if left, err := svc.LeaveWorkspace(music.ID, a.ID); err != nil || members(left) != "" {
		t.Errorf("leave: %+v, %v", left, err)
	}
	_, err = svc.StarInWorkspace(music.ID, a.ID, true)
	wantCode(t, err, CodeNotFound)
	if got := namedOf(t, svc, music.ID); members(got) != "" {
		t.Errorf("a stale star added the project back: %q", members(got))
	}
	if back, err := svc.JoinWorkspace(music.ID, a.ID); err != nil || members(back) != a.ID {
		t.Errorf("a project admitted again after leaving starts unstarred: %+v, %v", back, err)
	}
	for _, change := range []func() (model.Workspace, error){
		func() (model.Workspace, error) { return svc.JoinWorkspace(music.ID, "absent") },
		func() (model.Workspace, error) { return svc.LeaveWorkspace(music.ID, "absent") },
		func() (model.Workspace, error) { return svc.StarInWorkspace(music.ID, "absent", true) },
		func() (model.Workspace, error) { return svc.JoinWorkspace("absent", a.ID) },
		func() (model.Workspace, error) { return svc.LeaveWorkspace("absent", a.ID) },
		func() (model.Workspace, error) { return svc.StarInWorkspace("absent", a.ID, true) },
	} {
		_, err := change()
		wantCode(t, err, CodeNotFound)
	}
}

// a project's star in each named workspace is its own, and its star in All
// projects is the project's: changing one leaves the others alone.
func TestWorkspaceStarsAreIndependent(t *testing.T) {
	svc := tempService(t)
	music := createWorkspace(t, svc, "music")
	hq := createWorkspace(t, svc, "hq")
	shared := registerIn(t, svc, "shared", music.ID)
	if _, err := svc.JoinWorkspace(hq.ID, shared.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.StarInWorkspace(music.ID, shared.ID, true); err != nil {
		t.Fatal(err)
	}
	if got := members(namedOf(t, svc, hq.ID)); got != shared.ID {
		t.Errorf("a star in music reached hq: %q", got)
	}
	if workspaceOf(t, svc).Projects[0].Starred {
		t.Error("a star in music reached All projects")
	}
	if _, err := svc.UpdateProject(shared.ID, star(true)); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.StarInWorkspace(music.ID, shared.ID, false); err != nil {
		t.Fatal(err)
	}
	if !workspaceOf(t, svc).Projects[0].Starred {
		t.Error("taking the star in music took the star in All projects")
	}
	if got := members(namedOf(t, svc, music.ID)); got != shared.ID {
		t.Errorf("music: %q", got)
	}
}

// two pages changing different memberships from the same earlier read both
// land, one after the other or at once.
func TestTwoEditorsChangingDifferentMemberships(t *testing.T) {
	svc := tempService(t)
	music := createWorkspace(t, svc, "music")
	var projects []model.Project
	for i := range 8 {
		projects = append(projects, registerIn(t, svc, fmt.Sprintf("p%d", i), ""))
	}
	if _, err := svc.JoinWorkspace(music.ID, projects[0].ID); err != nil {
		t.Fatal(err)
	}
	// the second page read before the first page's star, and stars nothing.
	if _, err := svc.StarInWorkspace(music.ID, projects[0].ID, true); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.JoinWorkspace(music.ID, projects[1].ID); err != nil {
		t.Fatal(err)
	}
	if got := members(namedOf(t, svc, music.ID)); got != projects[0].ID+"* "+projects[1].ID {
		t.Errorf("one after the other: %q", got)
	}
	var wg sync.WaitGroup
	for _, p := range projects[2:] {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if _, err := svc.JoinWorkspace(music.ID, p.ID); err != nil {
				t.Error(err)
			}
		}()
	}
	wg.Wait()
	if got := namedOf(t, svc, music.ID); len(got.Members) != len(projects) || got.Members[0] != (model.Member{ProjectID: projects[0].ID, Starred: true}) {
		t.Errorf("at once: %q", members(got))
	}
}

// a registration into a workspace adds the project and its membership in one
// write; one into a workspace that has gone registers nothing, and one
// refused for its checkout admits nothing. a registration with no workspace
// joins none.
func TestRegisterIntoAWorkspace(t *testing.T) {
	svc := tempService(t)
	music := createWorkspace(t, svc, "music")
	sub := svc.Subscribe()
	defer sub.Close()
	p := registerIn(t, svc, "p", music.ID)
	if update := <-sub.Updates(); !update.WorkspaceChanged {
		t.Errorf("browsers were not told: %+v", update)
	}
	select {
	case update := <-sub.Updates():
		t.Errorf("a registration into a workspace was announced twice: %+v", update)
	default:
	}
	if got := members(namedOf(t, svc, music.ID)); got != p.ID {
		t.Errorf("music after the registration: %q", got)
	}
	registerIn(t, svc, "alone", "")
	if got := members(namedOf(t, svc, music.ID)); got != p.ID {
		t.Errorf("a registration with no workspace joined music: %q", got)
	}

	checkout := t.TempDir()
	if err := svc.DeleteWorkspace(music.ID); err != nil {
		t.Fatal(err)
	}
	_, err := svc.RegisterProject("late", checkout, music.ID)
	wantCode(t, err, CodeNotFound)
	if got := workspaceOf(t, svc).Projects; len(got) != 2 {
		t.Errorf("a registration into a deleted workspace registered the checkout: %+v", got)
	}
	if _, err := svc.RegisterProject("late", checkout, ""); err != nil {
		t.Errorf("the checkout was left registered: %v", err)
	}

	hq := createWorkspace(t, svc, "hq")
	_, err = svc.RegisterProject("again", checkout, hq.ID)
	wantCode(t, err, CodeConflict)
	if got := members(namedOf(t, svc, hq.ID)); got != "" {
		t.Errorf("a refused registration admitted something: %q", got)
	}
}

// removing a project from mega takes its memberships, in every workspace, in
// the same write; deleting a workspace takes its memberships, stars and
// settings and leaves the projects, their stars in All projects and in other
// workspaces, and their conversations.
func TestRemovalInBothDirections(t *testing.T) {
	r := newRig(t)
	music := createWorkspace(t, r.svc, "music")
	hq := createWorkspace(t, r.svc, "hq")
	keep := registerIn(t, r.svc, "keep", music.ID)
	for _, w := range []string{music.ID, hq.ID} {
		for _, p := range []string{r.project.ID, keep.ID} {
			if _, err := r.svc.JoinWorkspace(w, p); err != nil {
				t.Fatal(err)
			}
			if _, err := r.svc.StarInWorkspace(w, p, true); err != nil {
				t.Fatal(err)
			}
		}
	}
	if _, err := r.svc.UpdateProject(keep.ID, star(true)); err != nil {
		t.Fatal(err)
	}
	conv := r.start("one")
	started(r.fake.Last())

	// a refused removal leaves the memberships.
	wantCode(t, r.svc.RemoveProject(r.project.ID), CodeConflict)
	if got := members(namedOf(t, r.svc, hq.ID)); got != r.project.ID+"* "+keep.ID+"*" {
		t.Errorf("a refused removal moved a membership: %q", got)
	}

	if err := r.svc.DeleteWorkspace(music.ID); err != nil {
		t.Fatal(err)
	}
	ws := workspaceOf(t, r.svc)
	if len(ws.Workspaces) != 1 || ws.Workspaces[0].ID != hq.ID || members(ws.Workspaces[0]) != r.project.ID+"* "+keep.ID+"*" {
		t.Errorf("after deleting music: %+v", ws.Workspaces)
	}
	if len(ws.Projects) != 2 || !ws.Projects[1].Starred || len(ws.Conversations) != 1 || ws.Conversations[0].ID != conv.ID || ws.Conversations[0].Runtime != model.RuntimeRunning {
		t.Errorf("deleting a workspace touched the projects or conversations: %+v %+v", ws.Projects, ws.Conversations)
	}
	wantCode(t, r.svc.DeleteWorkspace(music.ID), CodeNotFound)

	if err := r.svc.RemoveProject(keep.ID); err != nil {
		t.Fatal(err)
	}
	if got := members(namedOf(t, r.svc, hq.ID)); got != r.project.ID+"*" {
		t.Errorf("removing a project from mega left its membership: %q", got)
	}
}

// named workspaces, their members and stars survive a restart, an empty one
// included, and every change is announced once confirmed.
func TestWorkspacesArePersistedAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	svc := newService(t, path, allTrusted)
	sub := svc.Subscribe()
	defer sub.Close()
	blank := createWorkspace(t, svc, "blank")
	music := createWorkspace(t, svc, "music")
	p := registerIn(t, svc, "p", music.ID)
	if _, err := svc.StarInWorkspace(music.ID, p.ID, true); err != nil {
		t.Fatal(err)
	}
	off := false
	if _, err := svc.UpdateWorkspace(music.ID, WorkspaceChange{ShowOutside: &off}); err != nil {
		t.Fatal(err)
	}
	for range 5 {
		if update := <-sub.Updates(); !update.WorkspaceChanged {
			t.Errorf("browsers were not told: %+v", update)
		}
	}
	svc.Close()

	again := newService(t, path, allTrusted)
	got := workspaceOf(t, again).Workspaces
	if len(got) != 2 || got[0].ID != blank.ID || got[0].Name != "blank" || !got[0].ShowOutside || got[0].Members != nil {
		t.Fatalf("after a restart: %+v", got)
	}
	if got[1].Name != "music" || got[1].ShowOutside || members(got[1]) != p.ID+"*" {
		t.Errorf("music after a restart: %+v", got[1])
	}
}

// what a command returns and what the read holds share no member list with
// the service.
func TestWorkspaceCopiesShareNothing(t *testing.T) {
	svc := tempService(t)
	music := createWorkspace(t, svc, "music")
	p := registerIn(t, svc, "p", music.ID)
	joined, err := svc.JoinWorkspace(music.ID, p.ID)
	if err != nil {
		t.Fatal(err)
	}
	joined.Members[0].Starred = true
	read := workspaceOf(t, svc).Workspaces
	read[0].Members[0].Starred = true
	read[0].Members = append(read[0].Members, model.Member{ProjectID: "x"})
	if got := members(namedOf(t, svc, music.ID)); got != p.ID {
		t.Errorf("a copy changed the service: %q", got)
	}
}
