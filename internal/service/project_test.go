package service

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
)

func star(starred bool) ProjectChange { return ProjectChange{Starred: &starred} }

// a star is written to the registry, browsers are told, and it survives a
// restart.
func TestProjectStarIsPersistedAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	svc := newService(t, path, allTrusted)
	project, err := svc.RegisterProject("fixture", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	sub := svc.Subscribe()
	defer sub.Close()

	starred, err := svc.UpdateProject(project.ID, star(true))
	if err != nil || !starred.Starred || starred.Name != "fixture" {
		t.Fatalf("star: %+v, %v", starred, err)
	}
	data, err := os.ReadFile(path)
	if err != nil || !strings.Contains(string(data), "starred: true") {
		t.Errorf("registry after the star:\n%s (%v)", data, err)
	}
	if update := <-sub.Updates(); !update.StateChanged {
		t.Errorf("browsers were not told: %+v", update)
	}
	if !stateOf(t, svc).Projects[0].Starred {
		t.Error("memory did not move after the confirmed write")
	}

	svc.Close()
	again := newService(t, path, allTrusted)
	if got := stateOf(t, again).Projects[0]; !got.Starred || got.Name != "fixture" {
		t.Errorf("after a restart: %+v", got)
	}
	unstarred, err := again.UpdateProject(project.ID, star(false))
	if err != nil || unstarred.Starred {
		t.Fatalf("unstar: %+v, %v", unstarred, err)
	}
	if data, _ := os.ReadFile(path); strings.Contains(string(data), "starred") {
		t.Errorf("an unstarred project still writes the field:\n%s", data)
	}
}

// a registry written before stars has no field: it reads as unstarred, and
// its version is unchanged.
func TestOldRegistryReadsAsUnstarred(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	checkout := t.TempDir()
	old := "version: 1\nprojects:\n  - id: p1\n    name: old\n    checkout: " + checkout + "\n"
	if err := os.WriteFile(path, []byte(old), 0o600); err != nil {
		t.Fatal(err)
	}
	svc := newService(t, path, allTrusted)
	projects := stateOf(t, svc).Projects
	if len(projects) != 1 || projects[0].ID != "p1" || projects[0].Starred {
		t.Fatalf("projects = %+v", projects)
	}
	if _, err := svc.UpdateProject("p1", star(true)); err != nil {
		t.Fatal(err)
	}
	if data, _ := os.ReadFile(path); !strings.Contains(string(data), "\nversion: 1\n") {
		t.Errorf("the registry version changed:\n%s", data)
	}
}

func TestUpdateProjectRules(t *testing.T) {
	svc := tempService(t)
	project, err := svc.RegisterProject("a", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	_, err = svc.UpdateProject(project.ID, ProjectChange{})
	wantCode(t, err, CodeInvalid)
	_, err = svc.UpdateProject("absent", star(true))
	wantCode(t, err, CodeNotFound)
	name := "b"
	both, err := svc.UpdateProject(project.ID, ProjectChange{Name: &name, Starred: &[]bool{true}[0]})
	if err != nil || both.Name != "b" || !both.Starred {
		t.Fatalf("both at once: %+v, %v", both, err)
	}
	// a rename alone leaves the star.
	if renamed, err := svc.RenameProject(project.ID, "c"); err != nil || !renamed.Starred {
		t.Errorf("rename dropped the star: %+v, %v", renamed, err)
	}
}

// seedConversations writes conversations into the registry behind the
// service, in the order given, as a launch or an adoption appends them.
func seedConversations(t *testing.T, svc *Service, convs ...model.Conversation) {
	t.Helper()
	svc.mu.Lock()
	err := svc.reg.Update(func(d *registry.Document) error {
		d.Conversations = append(d.Conversations, convs...)
		return nil
	})
	svc.mu.Unlock()
	if err != nil {
		t.Fatal(err)
	}
}

func conversationOrder(t *testing.T, svc *Service) string {
	t.Helper()
	var ids []string
	for _, c := range stateOf(t, svc).Conversations {
		ids = append(ids, c.ID)
	}
	return strings.Join(ids, " ")
}

// a move puts a conversation just before or just after a sibling in the
// registry's list, which is each project's order. the other project's
// conversations, interleaved with them, keep their places, browsers are told,
// and the order survives a restart.
func TestMoveConversationIsPersistedAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	svc := newService(t, path, allTrusted)
	p, err := svc.RegisterProject("p", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	q, err := svc.RegisterProject("q", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	seedConversations(t, svc,
		model.Conversation{ID: "a", Name: "a", ProjectID: p.ID},
		model.Conversation{ID: "x", Name: "x", ProjectID: q.ID},
		model.Conversation{ID: "b", Name: "b", ProjectID: p.ID},
		model.Conversation{ID: "c", Name: "c", ProjectID: p.ID},
		model.Conversation{ID: "y", Name: "y", ProjectID: q.ID})
	sub := svc.Subscribe()
	defer sub.Close()

	if err := svc.MoveConversation("c", Place{Before: "a"}); err != nil {
		t.Fatal(err)
	}
	if got := conversationOrder(t, svc); got != "c a x b y" {
		t.Errorf("c before a: %s", got)
	}
	if update := <-sub.Updates(); !update.StateChanged {
		t.Errorf("browsers were not told: %+v", update)
	}
	if err := svc.MoveConversation("c", Place{After: "b"}); err != nil {
		t.Fatal(err)
	}
	if got := conversationOrder(t, svc); got != "a x b c y" {
		t.Errorf("c after b: %s", got)
	}
	if err := svc.MoveConversation("a", Place{After: "b"}); err != nil {
		t.Fatal(err)
	}
	if got := conversationOrder(t, svc); got != "x b a c y" {
		t.Errorf("a after b: %s", got)
	}

	svc.Close()
	again := newService(t, path, allTrusted)
	if got := conversationOrder(t, again); got != "x b a c y" {
		t.Errorf("after a restart: %s", got)
	}
	// what is added after a move follows the conversations already there.
	seedConversations(t, again, model.Conversation{ID: "d", Name: "d", ProjectID: p.ID})
	if err := again.MoveConversation("c", Place{Before: "b"}); err != nil {
		t.Fatal(err)
	}
	if got := conversationOrder(t, again); got != "x c b a y d" {
		t.Errorf("a move made after an addition keeps it: %s", got)
	}
}

// a move is refused, with nothing written, across projects, for an unknown
// conversation or sibling, next to itself, and with neither or both places.
func TestMoveConversationRefusals(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	svc := newService(t, path, allTrusted)
	p, err := svc.RegisterProject("p", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	q, err := svc.RegisterProject("q", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	seedConversations(t, svc,
		model.Conversation{ID: "a", Name: "a", ProjectID: p.ID},
		model.Conversation{ID: "b", Name: "b", ProjectID: p.ID},
		model.Conversation{ID: "x", Name: "x", WorkingContexts: []string{"search"}, ProjectID: q.ID})
	before, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}

	err = svc.MoveConversation("a", Place{Before: "x"})
	wantCode(t, err, CodeInvalid)
	if err == nil || !strings.Contains(err.Error(), "'search · x'") {
		t.Errorf("the refusal across projects: %v", err)
	}
	wantCode(t, svc.MoveConversation("x", Place{After: "b"}), CodeInvalid)
	wantCode(t, svc.MoveConversation("nope", Place{Before: "a"}), CodeNotFound)
	wantCode(t, svc.MoveConversation("a", Place{Before: "nope"}), CodeNotFound)
	wantCode(t, svc.MoveConversation("a", Place{Before: "a"}), CodeInvalid)
	wantCode(t, svc.MoveConversation("a", Place{}), CodeInvalid)
	wantCode(t, svc.MoveConversation("a", Place{Before: "b", After: "b"}), CodeInvalid)

	if got := conversationOrder(t, svc); got != "a b x" {
		t.Errorf("a refused move changed the order: %s", got)
	}
	if after, _ := os.ReadFile(path); string(after) != string(before) {
		t.Errorf("a refused move wrote the registry:\n%s", after)
	}
}
