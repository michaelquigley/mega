package service

import (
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

func TestALaunchWithNoNameIsNamedForItsFirstWorkingContext(t *testing.T) {
	r := newRig(t)
	if conv := r.launch("", "first line\nsecond", nil, []string{"  ", "search", "archive"}); conv.Name != "search" {
		t.Errorf("named for its first context: %q", conv.Name)
	}
	if conv := r.launch("", "first line\nsecond", []string{"design"}, nil); conv.Name != "first line" {
		t.Errorf("named for its prompt, with no context: %q", conv.Name)
	}
	if conv := r.launch(" mine ", "first line", nil, []string{"search"}); conv.Name != "mine" {
		t.Errorf("a name typed wins: %q", conv.Name)
	}
}

func TestTheChangeReplacesEachListWholeAndRenamesNothing(t *testing.T) {
	r := newRig(t)
	conv := r.launch("", "go", []string{"design", "planning"}, []string{"search", "archive"})
	got, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "search", Types: []string{"implementation"}, WorkingContexts: []string{"filter"}})
	if err != nil {
		t.Fatal(err)
	}
	if got.Name != "search" || !slices.Equal(got.Types, []string{"implementation"}) || !slices.Equal(got.WorkingContexts, []string{"filter"}) {
		t.Errorf("replaced: %q, %q, %q", got.Name, got.Types, got.WorkingContexts)
	}
	got, err = r.svc.UpdateConversation(conv.ID, Naming{Name: "search"})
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
