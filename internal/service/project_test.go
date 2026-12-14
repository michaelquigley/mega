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
	if update := <-sub.Updates(); !update.WorkspaceChanged {
		t.Errorf("browsers were not told: %+v", update)
	}
	if !workspaceOf(t, svc).Projects[0].Starred {
		t.Error("memory did not move after the confirmed write")
	}

	svc.Close()
	again := newService(t, path, allTrusted)
	if got := workspaceOf(t, again).Projects[0]; !got.Starred || got.Name != "fixture" {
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
	projects := workspaceOf(t, svc).Projects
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

func addTags(given ...string) ProjectChange    { return ProjectChange{AddTags: given} }
func removeTags(given ...string) ProjectChange { return ProjectChange{RemoveTags: given} }

// tags are added and removed one by one, applied to the list the project
// holds when the change is written, so two adds made from the same earlier
// read both land. an added tag is cleaned and appended where not held; a
// held one added, or an absent one removed, changes nothing. tags leave the
// name and the star alone, and they leave the tags.
func TestProjectTagsRules(t *testing.T) {
	svc := tempService(t)
	project, err := svc.RegisterProject("a", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.UpdateProject(project.ID, star(true)); err != nil {
		t.Fatal(err)
	}
	tagged, err := svc.UpdateProject(project.ID, addTags(" music ", "", "music", "Music"))
	if err != nil || strings.Join(tagged.Tags, ",") != "music,Music" {
		t.Fatalf("cleaned: %q, %v", tagged.Tags, err)
	}
	if tagged.Name != "a" || !tagged.Starred {
		t.Errorf("an add moved the name or the star: %+v", tagged)
	}
	// a second add, as a page that has not yet read the first would send it.
	both, err := svc.UpdateProject(project.ID, addTags("hq"))
	if err != nil || strings.Join(both.Tags, ",") != "music,Music,hq" {
		t.Errorf("two adds one after the other: %q, %v", both.Tags, err)
	}
	unstarred, err := svc.UpdateProject(project.ID, star(false))
	if err != nil || strings.Join(unstarred.Tags, ",") != "music,Music,hq" {
		t.Errorf("a star alone moved the tags: %q, %v", unstarred.Tags, err)
	}
	if renamed, err := svc.RenameProject(project.ID, "b"); err != nil || len(renamed.Tags) != 3 {
		t.Errorf("a rename alone moved the tags: %q, %v", renamed.Tags, err)
	}
	removed, err := svc.UpdateProject(project.ID, removeTags(" Music "))
	if err != nil || strings.Join(removed.Tags, ",") != "music,hq" {
		t.Errorf("a remove: %q, %v", removed.Tags, err)
	}
	if same, err := svc.UpdateProject(project.ID, addTags("hq")); err != nil || strings.Join(same.Tags, ",") != "music,hq" {
		t.Errorf("adding a held tag: %q, %v", same.Tags, err)
	}
	if same, err := svc.UpdateProject(project.ID, removeTags("absent")); err != nil || strings.Join(same.Tags, ",") != "music,hq" {
		t.Errorf("removing an absent tag: %q, %v", same.Tags, err)
	}
	if moved, err := svc.UpdateProject(project.ID, ProjectChange{AddTags: []string{"music", "solo"}, RemoveTags: []string{"music"}}); err != nil || strings.Join(moved.Tags, ",") != "hq,music,solo" {
		t.Errorf("removed first, then added: %q, %v", moved.Tags, err)
	}
	emptied, err := svc.UpdateProject(project.ID, removeTags("hq", "music", "solo"))
	if err != nil || len(emptied.Tags) != 0 {
		t.Errorf("all removed: %q, %v", emptied.Tags, err)
	}
	for _, change := range []ProjectChange{{}, {AddTags: []string{}}, {RemoveTags: []string{}}} {
		_, err = svc.UpdateProject(project.ID, change)
		if wantCode(t, err, CodeInvalid); err == nil || !strings.Contains(err.Error(), "add_tags") || !strings.Contains(err.Error(), "remove_tags") {
			t.Errorf("the refusal for a change that names nothing does not name the tags' fields: %v", err)
		}
	}
}

// tags are written to the registry and survive a restart; a project with
// none writes no field, and a registry written before tags reads as none,
// with its version unchanged.
func TestProjectTagsArePersistedAcrossRestart(t *testing.T) {
	path := filepath.Join(t.TempDir(), "registry.yaml")
	checkout := t.TempDir()
	old := "version: 1\nprojects:\n  - id: p1\n    name: old\n    checkout: " + checkout + "\n"
	if err := os.WriteFile(path, []byte(old), 0o600); err != nil {
		t.Fatal(err)
	}
	svc := newService(t, path, allTrusted)
	if got := workspaceOf(t, svc).Projects[0]; len(got.Tags) != 0 {
		t.Fatalf("an old registry: %q", got.Tags)
	}
	if _, err := svc.UpdateProject("p1", star(true)); err != nil {
		t.Fatal(err)
	}
	if data, _ := os.ReadFile(path); strings.Contains(string(data), "tags") || !strings.Contains(string(data), "\nversion: 1\n") {
		t.Errorf("a project with no tags wrote the field, or the version moved:\n%s", data)
	}
	if _, err := svc.UpdateProject("p1", addTags("music", "hq")); err != nil {
		t.Fatal(err)
	}
	svc.Close()
	again := newService(t, path, allTrusted)
	if got := workspaceOf(t, again).Projects[0]; strings.Join(got.Tags, ",") != "music,hq" || !got.Starred {
		t.Errorf("after a restart: %+v", got)
	}
	if _, err := again.UpdateProject("p1", removeTags("music", "hq")); err != nil {
		t.Fatal(err)
	}
	if data, _ := os.ReadFile(path); strings.Contains(string(data), "tags") {
		t.Errorf("tags all removed still write the field:\n%s", data)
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
	for _, c := range workspaceOf(t, svc).Conversations {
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
	if update := <-sub.Updates(); !update.WorkspaceChanged {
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
