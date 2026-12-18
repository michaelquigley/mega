package model

import (
	"slices"
	"testing"
)

// the rules of a named workspace, wherever it is held.
func TestTheSharedRules(t *testing.T) {
	if _, err := WorkspaceName(" "); err != ErrNoWorkspaceName {
		t.Errorf("an empty name: %v", err)
	}
	if _, err := WorkspaceName("ALL projects"); err != ErrAllProjectsName {
		t.Errorf("all projects: %v", err)
	}
	w := Workspace{}
	w.Join("a")
	w.Star("a", true)
	w.Join("a")
	if !slices.Equal(w.Members, []Member{{ProjectID: "a", Starred: true}}) || w.Star("b", true) {
		t.Errorf("joining twice, or starring one not in it: %+v", w.Members)
	}
	w.Leave("b")
	w.Leave("a")
	if len(w.Members) != 0 {
		t.Errorf("leaving: %+v", w.Members)
	}
}
