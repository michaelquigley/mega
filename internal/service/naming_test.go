package service

import (
	"bytes"
	"slices"
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

func (r *rig) launch(name, prompt string, types, contexts []string) ConversationView {
	r.t.Helper()
	conv, err := r.svc.StartConversation(r.project.ID, model.HarnessClaude, name, prompt, LaunchChoice{Types: types, WorkingContexts: contexts})
	if err != nil {
		r.t.Fatal(err)
	}
	return conv
}

func TestTypesAndWorkingContextsSetAtLaunchAreHeldAcrossARestart(t *testing.T) {
	r := newRig(t)
	conv := r.launch("implementer", "go", []string{"implementation", "review"}, []string{"types-and-working-contexts", "a phrase with spaces"})
	r.restart()
	got := r.view(conv.ID)
	if !slices.Equal(got.Types, []string{"implementation", "review"}) || !slices.Equal(got.WorkingContexts, []string{"types-and-working-contexts", "a phrase with spaces"}) {
		t.Errorf("after a restart: types %q, contexts %q", got.Types, got.WorkingContexts)
	}
	// review is no type the config names, and is kept all the same.
	if ws := workspaceOf(t, r.svc); len(ws.Conversations) != 1 || !slices.Contains(ws.Conversations[0].Types, "review") {
		t.Errorf("the workspace read: %+v", ws.Conversations)
	}
}

func TestALaunchWithNoNameStoresNoneWhenItHasAContextOrAType(t *testing.T) {
	r := newRig(t)
	if conv := r.launch("", "first line\nsecond", nil, []string{"  ", "search", "archive"}); conv.Name != "" || conv.Title() != "search" {
		t.Errorf("with a context: name %q, called %q", conv.Name, conv.Title())
	}
	if conv := r.launch("", "first line\nsecond", []string{"design", "planning"}, nil); conv.Name != "" || conv.Title() != "design · planning" {
		t.Errorf("with types only: name %q, called %q", conv.Name, conv.Title())
	}
	if conv := r.launch("", "first line\nsecond", nil, nil); conv.Name != "first line" {
		t.Errorf("with neither, named for its prompt: %q", conv.Name)
	}
	if conv := r.launch(" mine ", "first line", nil, []string{"search"}); conv.Name != "mine" || conv.Title() != "mine" {
		t.Errorf("a name typed wins: %q", conv.Name)
	}
}

func TestTheChangeReplacesEachListWholeAndTheNameWithThem(t *testing.T) {
	r := newRig(t)
	conv := r.launch("kept", "go", []string{"design", "planning"}, []string{"search", "archive"})
	got, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "kept", Types: []string{"implementation"}, WorkingContexts: []string{"filter"}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "kept" || !slices.Equal(got.Types, []string{"implementation"}) || !slices.Equal(got.WorkingContexts, []string{"filter"}) {
		t.Errorf("replaced: %q, %q, %q", got.Name, got.Types, got.WorkingContexts)
	}
	got, err = r.svc.UpdateConversation(conv.ID, Naming{Name: "kept"})
	if err != nil {
		t.Fatal(err)
	}
	if got.Types != nil || got.WorkingContexts != nil {
		t.Errorf("emptied: %q, %q", got.Types, got.WorkingContexts)
	}
	r.restart()
	if got := r.view(conv.ID); got.Types != nil || got.WorkingContexts != nil {
		t.Errorf("emptied, after a restart: %q, %q", got.Types, got.WorkingContexts)
	}
	// a name left out is emptied, and the conversation is called by the rest.
	got, err = r.svc.UpdateConversation(conv.ID, Naming{WorkingContexts: []string{"filter"}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "" || got.Title() != "filter" {
		t.Errorf("the name left out: name %q, called %q", got.Name, got.Title())
	}
}

func TestAnEmptyNameIsTakenWhileSomethingIsLeftToBeCalledBy(t *testing.T) {
	r := newRig(t)
	conv := r.launch("named", "go", nil, []string{"search"})
	got, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "  ", WorkingContexts: []string{"search"}})
	if err != nil || got.Name != "" || got.Title() != "search" {
		t.Fatalf("a context left: %q, %q, %v", got.Name, got.Title(), err)
	}
	got, err = r.svc.UpdateConversation(conv.ID, Naming{Types: []string{"review"}})
	if err != nil || got.Name != "" || got.Title() != "review" {
		t.Fatalf("a type left: %q, %q, %v", got.Name, got.Title(), err)
	}
	before := r.registryBytes()
	_, err = r.svc.UpdateConversation(conv.ID, Naming{Name: " ", Types: []string{""}, WorkingContexts: []string{"  "}})
	wantCode(t, err, CodeInvalid)
	if !bytes.Equal(r.registryBytes(), before) {
		t.Error("the refused change wrote the registry")
	}
	if got := r.view(conv.ID); got.Title() != "review" {
		t.Errorf("after the refusal: called %q", got.Title())
	}
}

func TestWhatAnUnnamedConversationIsCalledFollowsItsFirstContext(t *testing.T) {
	r := newRig(t)
	conv := r.launch("", "go", nil, []string{"search"})
	got, err := r.svc.UpdateConversation(conv.ID, Naming{WorkingContexts: []string{"filter", "search"}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Title() != "filter" {
		t.Errorf("a context put first: %q", got.Title())
	}
	r.restart()
	if got := r.view(conv.ID); got.Name != "" || got.Title() != "filter" {
		t.Errorf("after a restart: name %q, called %q", got.Name, got.Title())
	}
}

// a registry from before, whose conversations all have names, reads as it
// did: each is called by its name, a context it was named for included.
func TestARegistryOfNamedConversationsReadsAsBefore(t *testing.T) {
	r := newRig(t)
	named := r.launch("implementer", "go", []string{"implementation"}, []string{"search"})
	copied := r.launch("search", "go", nil, []string{"search", "archive"})
	r.restart()
	for _, conv := range workspaceOf(t, r.svc).Conversations {
		if want := map[string]string{named.ID: "implementer", copied.ID: "search"}[conv.ID]; conv.Name != want || conv.Title() != want {
			t.Errorf("%s: name %q, called %q, want %q", conv.ID, conv.Name, conv.Title(), want)
		}
	}
}

func TestNamesAreTrimmedEmptiesDroppedAndRepeatsKeptOnce(t *testing.T) {
	r := newRig(t)
	conv := r.launch("n", "go", []string{" design ", "", "design", "planning"}, []string{"search", " search", "   "})
	if !slices.Equal(conv.Types, []string{"design", "planning"}) || !slices.Equal(conv.WorkingContexts, []string{"search"}) {
		t.Errorf("at launch: %q, %q", conv.Types, conv.WorkingContexts)
	}
	got, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "n", Types: []string{"", " "}, WorkingContexts: []string{"b ", "a", "b"}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Types != nil || !slices.Equal(got.WorkingContexts, []string{"b", "a"}) {
		t.Errorf("on a change: %q, %q", got.Types, got.WorkingContexts)
	}
}

func TestTheWorkspaceReadCarriesTheConfigsTypes(t *testing.T) {
	svc := tempService(t)
	svc.mu.Lock()
	svc.types = []string{"design", "review"}
	svc.mu.Unlock()
	if ws := workspaceOf(t, svc); !slices.Equal(ws.Types, []string{"design", "review"}) {
		t.Errorf("types: %q", ws.Types)
	}
}
