package model

import (
	"slices"
	"strings"
)

// AllProjects is the name of the workspace every registered project belongs
// to. it is never stored: its membership is the registered projects, and its
// stars are each project's own (Project.Starred). no named workspace may take
// the name, in any case.
const AllProjects = "all projects"

// Workspace is a named grouping of projects, the structure above a project: a
// project may be admitted to several, and a page shows one at a time. it is
// presentation only and guards nothing.
type Workspace struct {
	ID string
	// Name is trimmed and distinct among the named workspaces, ignoring case.
	Name string
	// ShowOutside says the page counts what waits in projects outside the
	// workspace beside its own. a workspace is created with it on.
	ShowOutside bool
	// Members are the projects admitted, in the order they joined, each once.
	// an empty workspace writes no field.
	Members []Member `dd:",+omitempty"`
}

// Member is a project's place in a workspace, with its star there: a project
// can be starred in one workspace and not in another.
type Member struct {
	ProjectID string
	Starred   bool `dd:",+omitempty"`
}

// Clone returns a copy of w that shares no member list with it.
func (w Workspace) Clone() Workspace {
	c := w
	c.Members = slices.Clone(w.Members)
	return c
}

// MemberIndex returns the position of projectID's membership in w.Members,
// or -1 for a project that is not a member.
func (w Workspace) MemberIndex(projectID string) int {
	return slices.IndexFunc(w.Members, func(m Member) bool { return m.ProjectID == projectID })
}

// SameWorkspaceName says whether two workspace names collide: the same once
// trimmed, ignoring case.
func SameWorkspaceName(a, b string) bool {
	return strings.EqualFold(strings.TrimSpace(a), strings.TrimSpace(b))
}
