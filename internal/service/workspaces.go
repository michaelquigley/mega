package service

import (
	"fmt"
	"slices"
	"strings"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
)

// the named workspaces are stored on the registry beside the projects, and
// every change to them is one registry write through update, announced to
// browsers as any other. a change names one workspace and, for a membership,
// one project, and is applied to what the registry holds when it is written,
// so two pages changing different memberships from the same earlier read both
// land. which workspace a page shows is the page's own and never reaches the
// service. All projects is not stored: its members are the registered
// projects and its stars are theirs (UpdateProject).

// WorkspaceChange is what an update of a named workspace changes; a nil field
// is left as it is.
type WorkspaceChange struct {
	Name        *string
	ShowOutside *bool
}

// CreateWorkspace adds a named workspace with no members, counting what
// waits outside it.
func (s *Service) CreateWorkspace(name string) (model.Workspace, error) {
	name, err := workspaceName(name)
	if err != nil {
		return model.Workspace{}, err
	}
	created := model.Workspace{ID: registry.NewID(), Name: name, ShowOutside: true}
	s.mu.Lock()
	defer s.mu.Unlock()
	err = s.update(func(doc *registry.Document) error {
		if err := nameFree(doc, name, ""); err != nil {
			return err
		}
		doc.Workspaces = append(doc.Workspaces, created)
		return nil
	})
	if err != nil {
		return model.Workspace{}, err
	}
	return created.Clone(), nil
}

// UpdateWorkspace renames a named workspace, changes whether it counts what
// waits outside it, or both.
func (s *Service) UpdateWorkspace(id string, change WorkspaceChange) (model.Workspace, error) {
	if change.Name == nil && change.ShowOutside == nil {
		return model.Workspace{}, newError(CodeInvalid, "nothing to change: give a name or show_outside")
	}
	var name string
	if change.Name != nil {
		var err error
		if name, err = workspaceName(*change.Name); err != nil {
			return model.Workspace{}, err
		}
	}
	return s.changeWorkspace(id, func(doc *registry.Document, w *model.Workspace) error {
		if change.Name != nil {
			if err := nameFree(doc, name, id); err != nil {
				return err
			}
			w.Name = name
		}
		if change.ShowOutside != nil {
			w.ShowOutside = *change.ShowOutside
		}
		return nil
	})
}

// DeleteWorkspace removes a named workspace with its memberships, stars and
// settings. its projects, their conversations and the native sessions are
// left alone, and stay in All projects.
func (s *Service) DeleteWorkspace(id string) error {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.update(func(doc *registry.Document) error {
		i := slices.IndexFunc(doc.Workspaces, func(w model.Workspace) bool { return w.ID == id })
		if i < 0 {
			return noWorkspace(id)
		}
		doc.Workspaces = slices.Delete(doc.Workspaces, i, i+1)
		return nil
	})
}

// JoinWorkspace admits a registered project to a named workspace, unstarred
// there. a project already admitted keeps its star.
func (s *Service) JoinWorkspace(id, projectID string) (model.Workspace, error) {
	return s.changeMember(id, projectID, func(w *model.Workspace, i int) error {
		if i < 0 {
			w.Members = append(w.Members, model.Member{ProjectID: projectID})
		}
		return nil
	})
}

// LeaveWorkspace takes a project out of a named workspace, with its star
// there. a project not admitted changes nothing.
func (s *Service) LeaveWorkspace(id, projectID string) (model.Workspace, error) {
	return s.changeMember(id, projectID, func(w *model.Workspace, i int) error {
		if i >= 0 {
			w.Members = slices.Delete(w.Members, i, i+1)
		}
		return nil
	})
}

// StarInWorkspace stars a project in a named workspace, or takes its star
// away. it never admits the project: a change for one not admitted, as a page
// that has not yet read its removal would send, is refused.
func (s *Service) StarInWorkspace(id, projectID string, starred bool) (model.Workspace, error) {
	return s.changeMember(id, projectID, func(w *model.Workspace, i int) error {
		if i < 0 {
			return newError(CodeNotFound, fmt.Sprintf("project '%s' is not in workspace '%s'", projectID, w.Name))
		}
		w.Members[i].Starred = starred
		return nil
	})
}

// changeMember applies fn to the named workspace and the index of projectID's
// membership in it (-1 for none), in one registry write that finds both still
// there.
func (s *Service) changeMember(id, projectID string, fn func(w *model.Workspace, i int) error) (model.Workspace, error) {
	return s.changeWorkspace(id, func(doc *registry.Document, w *model.Workspace) error {
		if !slices.ContainsFunc(doc.Projects, func(p model.Project) bool { return p.ID == projectID }) {
			return newError(CodeNotFound, fmt.Sprintf("no project '%s'", projectID))
		}
		return fn(w, w.MemberIndex(projectID))
	})
}

// changeWorkspace applies fn to the named workspace id in one registry write,
// and returns the workspace as written.
func (s *Service) changeWorkspace(id string, fn func(doc *registry.Document, w *model.Workspace) error) (model.Workspace, error) {
	var changed model.Workspace
	s.mu.Lock()
	defer s.mu.Unlock()
	err := s.update(func(doc *registry.Document) error {
		w, err := workspaceIn(doc, id)
		if err != nil {
			return err
		}
		if err := fn(doc, w); err != nil {
			return err
		}
		changed = w.Clone()
		return nil
	})
	if err != nil {
		return model.Workspace{}, err
	}
	return changed, nil
}

// workspaceIn returns the named workspace id in doc, to change in place.
func workspaceIn(doc *registry.Document, id string) (*model.Workspace, error) {
	i := slices.IndexFunc(doc.Workspaces, func(w model.Workspace) bool { return w.ID == id })
	if i < 0 {
		return nil, noWorkspace(id)
	}
	return &doc.Workspaces[i], nil
}

func noWorkspace(id string) error {
	return newError(CodeNotFound, fmt.Sprintf("no workspace '%s'", id))
}

// workspaceName trims a name and refuses an empty one or All projects.
func workspaceName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if name == "" {
		return "", newError(CodeInvalid, "name is required")
	}
	if model.SameWorkspaceName(name, model.AllProjects) {
		return "", newError(CodeConflict, fmt.Sprintf("'%s' is the workspace every project belongs to", model.AllProjects))
	}
	return name, nil
}

// nameFree refuses a name another named workspace than except holds,
// ignoring case.
func nameFree(doc *registry.Document, name, except string) error {
	for _, w := range doc.Workspaces {
		if w.ID != except && model.SameWorkspaceName(w.Name, name) {
			return newError(CodeConflict, fmt.Sprintf("there is already a workspace named '%s'", w.Name))
		}
	}
	return nil
}
