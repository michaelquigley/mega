package central

import (
	"errors"
	"fmt"
	"net/http"
	"slices"

	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/server"
)

// central's own arrangement of what it shows: its named workspaces, each
// project's membership and star in them, and the stars in all projects. they
// are kept in central's record, by central's ids, and never sent to a
// machine, whose own page has its own. the rules are a mega's (model).
//
// every change is made under environments.mu, which also installs each
// machine's report. a project is joined or starred only while the report
// central holds of its machine names it, live or last known, and a reference
// is dropped only when a live report no longer names it (prune) or its
// machine is revoked. a machine's reports are installed in the order they
// were read, so a report cannot drop what a later one allowed.

// refusal is a change to central's arrangement that was not made, as the
// page is told.
type refusal struct {
	status        int
	code, message string
}

func (r *refusal) Error() string { return r.message }

func noWorkspace(id string) error {
	return &refusal{http.StatusNotFound, codeNotFound, fmt.Sprintf("no workspace '%s'", id)}
}

func unknownProject(id string) error {
	return &refusal{http.StatusNotFound, codeNotFound, fmt.Sprintf("central has no report of a project '%s'", id)}
}

// workspaceName trims a name and refuses an empty one or all projects.
func workspaceName(name string) (string, error) {
	name, err := model.WorkspaceName(name)
	switch {
	case errors.Is(err, model.ErrNoWorkspaceName):
		return "", &refusal{http.StatusBadRequest, codeInvalid, err.Error()}
	case err != nil:
		return "", &refusal{http.StatusConflict, codeConflict, err.Error()}
	}
	return name, nil
}

// nameFree refuses a name a named workspace other than except holds. mu is
// held.
func (e *environments) nameFree(name, except string) error {
	if w, taken := model.NameHolder(e.store.Document().Workspaces, name, except); taken {
		return &refusal{http.StatusConflict, codeConflict, fmt.Sprintf("there is already a workspace named '%s'", w.Name)}
	}
	return nil
}

// createWorkspace adds a named workspace with no members, counting what
// waits outside it.
func (e *environments) createWorkspace(name string) (model.Workspace, error) {
	name, err := workspaceName(name)
	if err != nil {
		return model.Workspace{}, err
	}
	created := model.Workspace{ID: registry.NewID(), Name: name, ShowOutside: true}
	e.mu.Lock()
	defer e.mu.Unlock()
	if err := e.nameFree(name, ""); err != nil {
		return model.Workspace{}, err
	}
	if err := e.store.Update(func(d *Document) { d.Workspaces = append(d.Workspaces, created) }); err != nil {
		return model.Workspace{}, err
	}
	e.publish(changed)
	return created, nil
}

// updateWorkspace renames a named workspace, changes whether it counts what
// waits outside it, or both.
func (e *environments) updateWorkspace(id string, rename *string, showOutside *bool) (model.Workspace, error) {
	if rename == nil && showOutside == nil {
		return model.Workspace{}, &refusal{http.StatusBadRequest, codeInvalid, "nothing to change: give a name or show_outside"}
	}
	var name string
	if rename != nil {
		var err error
		if name, err = workspaceName(*rename); err != nil {
			return model.Workspace{}, err
		}
	}
	return e.changeWorkspace(id, "", func(w *model.Workspace) error {
		if rename != nil {
			if err := e.nameFree(name, id); err != nil {
				return err
			}
			w.Name = name
		}
		if showOutside != nil {
			w.ShowOutside = *showOutside
		}
		return nil
	})
}

// deleteWorkspace removes a named workspace with its memberships and stars.
// its projects stay in all projects.
func (e *environments) deleteWorkspace(id string) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if !slices.ContainsFunc(e.store.Document().Workspaces, func(w model.Workspace) bool { return w.ID == id }) {
		return noWorkspace(id)
	}
	err := e.store.Update(func(d *Document) {
		d.Workspaces = slices.DeleteFunc(d.Workspaces, func(w model.Workspace) bool { return w.ID == id })
	})
	if err != nil {
		return err
	}
	e.publish(changed)
	return nil
}

// joinWorkspace, leaveWorkspace and starInWorkspace change one project's
// place in a named workspace, as a mega's do (model.Workspace).
func (e *environments) joinWorkspace(id, projectID string) (model.Workspace, error) {
	return e.changeWorkspace(id, projectID, func(w *model.Workspace) error {
		w.Join(projectID)
		return nil
	})
}

func (e *environments) leaveWorkspace(id, projectID string) (model.Workspace, error) {
	return e.changeWorkspace(id, projectID, func(w *model.Workspace) error {
		w.Leave(projectID)
		return nil
	})
}

func (e *environments) starInWorkspace(id, projectID string, starred bool) (model.Workspace, error) {
	return e.changeWorkspace(id, projectID, func(w *model.Workspace) error {
		if !w.Star(projectID, starred) {
			return &refusal{http.StatusNotFound, codeNotFound, fmt.Sprintf("project '%s' is not in workspace '%s'", projectID, w.Name)}
		}
		return nil
	})
}

// changeWorkspace applies fn to a copy of the named workspace id, and writes
// it. a change for one project needs central to know of the project, named
// in projectID.
func (e *environments) changeWorkspace(id, projectID string, fn func(w *model.Workspace) error) (model.Workspace, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	held := e.store.Document().Workspaces
	i := slices.IndexFunc(held, func(w model.Workspace) bool { return w.ID == id })
	if i < 0 {
		return model.Workspace{}, noWorkspace(id)
	}
	if projectID != "" && !e.known(projectID) {
		return model.Workspace{}, unknownProject(projectID)
	}
	next := held[i].Clone()
	if err := fn(&next); err != nil {
		return model.Workspace{}, err
	}
	if err := e.store.Update(func(d *Document) { d.Workspaces[i] = next }); err != nil {
		return model.Workspace{}, err
	}
	e.publish(changed)
	return next, nil
}

// star stars a project in all projects, or takes its star away.
func (e *environments) star(projectID string, starred bool) error {
	e.mu.Lock()
	defer e.mu.Unlock()
	if !e.known(projectID) {
		return unknownProject(projectID)
	}
	if slices.Contains(e.store.Document().Stars, projectID) == starred {
		return nil
	}
	err := e.store.Update(func(d *Document) {
		d.Stars = slices.DeleteFunc(d.Stars, func(id string) bool { return id == projectID })
		if starred {
			d.Stars = append(d.Stars, projectID)
		}
	})
	if err != nil {
		return err
	}
	e.publish(changed)
	return nil
}

// known is whether the report central holds of a project's machine names
// it, live or last known. mu is held.
func (e *environments) known(projectID string) bool {
	owner, _, ok := split(projectID)
	if !ok {
		return false
	}
	if _, enrolled := e.enrolled(owner); !enrolled {
		return false
	}
	m := e.machines[owner]
	return m != nil && m.report != nil && slices.ContainsFunc(m.report.Projects, func(p *server.ProjectView) bool { return p.ID == projectID })
}

// prune drops what central's arrangement holds of a machine's projects that
// its live report no longer names: a machine says a project is gone only by
// a whole report without it. the record is written only when there is
// something to drop. mu is held.
func (e *environments) prune(owner string, report *server.StateView) {
	named := map[string]bool{}
	for _, p := range report.Projects {
		named[p.ID] = true
	}
	gone := func(projectID string) bool {
		whose, _, _ := split(projectID)
		return whose == owner && !named[projectID]
	}
	if !refers(e.store.Document(), gone) {
		return
	}
	if err := e.store.Update(func(d *Document) { forget(d, gone) }); err != nil {
		dl.Errorf("environment '%s': dropping what central held of its removed projects: %v", owner, err)
	}
}

// ownedBy is every project of one machine.
func ownedBy(owner string) func(string) bool {
	return func(projectID string) bool {
		whose, _, _ := split(projectID)
		return whose == owner
	}
}

// refers is whether d holds a star or a membership of a project that gone
// says is gone.
func refers(d *Document, gone func(string) bool) bool {
	return slices.ContainsFunc(d.Stars, gone) || slices.ContainsFunc(d.Workspaces, func(w model.Workspace) bool {
		return slices.ContainsFunc(w.Members, func(m model.Member) bool { return gone(m.ProjectID) })
	})
}

// forget drops from d every star and membership of a project that gone says
// is gone.
func forget(d *Document, gone func(string) bool) {
	d.Stars = slices.DeleteFunc(d.Stars, gone)
	for i := range d.Workspaces {
		d.Workspaces[i].Members = slices.DeleteFunc(d.Workspaces[i].Members, func(m model.Member) bool { return gone(m.ProjectID) })
	}
}

// the page's requests.

func (s *Server) createWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	var asked nameRequest
	if !readJSON(w, r, &asked) {
		return
	}
	created, err := s.environments.createWorkspace(asked.Name)
	answerWorkspace(w, r, http.StatusCreated, created, err)
}

func (s *Server) updateWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	var asked server.UpdateWorkspaceRequest
	if !readJSON(w, r, &asked) {
		return
	}
	changed, err := s.environments.updateWorkspace(r.PathValue("id"), asked.Name, asked.ShowOutside)
	answerWorkspace(w, r, http.StatusOK, changed, err)
}

func (s *Server) deleteWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	if err := s.environments.deleteWorkspace(r.PathValue("id")); err != nil {
		refuseAsked(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) joinWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	changed, err := s.environments.joinWorkspace(r.PathValue("id"), r.PathValue("projectID"))
	answerWorkspace(w, r, http.StatusOK, changed, err)
}

func (s *Server) leaveWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	changed, err := s.environments.leaveWorkspace(r.PathValue("id"), r.PathValue("projectID"))
	answerWorkspace(w, r, http.StatusOK, changed, err)
}

func (s *Server) starInWorkspace(w http.ResponseWriter, r *http.Request, _ Session) {
	var asked server.MemberRequest
	if !readJSON(w, r, &asked) {
		return
	}
	if asked.Starred == nil {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "starred is required")
		return
	}
	changed, err := s.environments.starInWorkspace(r.PathValue("id"), r.PathValue("projectID"), *asked.Starred)
	answerWorkspace(w, r, http.StatusOK, changed, err)
}

// starProject is a project's star in all projects at central: PUT stars it
// and DELETE takes it away.
func (s *Server) starProject(w http.ResponseWriter, r *http.Request, _ Session) {
	if err := s.environments.star(r.PathValue("id"), r.Method == http.MethodPut); err != nil {
		refuseAsked(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func answerWorkspace(w http.ResponseWriter, r *http.Request, status int, changed model.Workspace, err error) {
	if err != nil {
		refuseAsked(w, r, err)
		return
	}
	writeJSON(w, r, status, server.NewWorkspaceView(changed))
}
