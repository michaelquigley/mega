package server

import (
	"net/http"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// namedWorkspaceView is the wire form of a named workspace: its members in the
// order they joined, each with its star there; [] for none.
type namedWorkspaceView struct {
	ID          string
	Name        string
	ShowOutside bool
	Members     []*memberView
}

type memberView struct {
	ProjectID string
	Starred   bool
}

func newNamedWorkspaceView(w model.Workspace) *namedWorkspaceView {
	view := &namedWorkspaceView{ID: w.ID, Name: w.Name, ShowOutside: w.ShowOutside, Members: make([]*memberView, 0, len(w.Members))}
	for _, m := range w.Members {
		view.Members = append(view.Members, &memberView{ProjectID: m.ProjectID, Starred: m.Starred})
	}
	return view
}

type createWorkspaceRequest struct {
	Name string
}

// updateWorkspaceRequest renames a workspace, changes whether it counts what
// waits outside it, or both; a field left out is left as it is.
type updateWorkspaceRequest struct {
	Name        *string `dd:",+omitempty"`
	ShowOutside *bool   `dd:",+omitempty"`
}

// memberRequest stars a project in a workspace or takes its star away.
type memberRequest struct {
	Starred *bool `dd:",+omitempty"`
}

func (s *Server) createWorkspace(w http.ResponseWriter, r *http.Request) {
	var req createWorkspaceRequest
	if !readJSON(w, r, &req) {
		return
	}
	created, err := s.svc.CreateWorkspace(req.Name)
	s.workspaceResult(w, r, http.StatusCreated, created, err)
}

func (s *Server) updateWorkspace(w http.ResponseWriter, r *http.Request) {
	var req updateWorkspaceRequest
	if !readJSON(w, r, &req) {
		return
	}
	changed, err := s.svc.UpdateWorkspace(r.PathValue("id"), service.WorkspaceChange{Name: req.Name, ShowOutside: req.ShowOutside})
	s.workspaceResult(w, r, http.StatusOK, changed, err)
}

func (s *Server) deleteWorkspace(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.DeleteWorkspace(r.PathValue("id")); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) joinWorkspace(w http.ResponseWriter, r *http.Request) {
	changed, err := s.svc.JoinWorkspace(r.PathValue("id"), r.PathValue("projectID"))
	s.workspaceResult(w, r, http.StatusOK, changed, err)
}

func (s *Server) leaveWorkspace(w http.ResponseWriter, r *http.Request) {
	changed, err := s.svc.LeaveWorkspace(r.PathValue("id"), r.PathValue("projectID"))
	s.workspaceResult(w, r, http.StatusOK, changed, err)
}

func (s *Server) starInWorkspace(w http.ResponseWriter, r *http.Request) {
	var req memberRequest
	if !readJSON(w, r, &req) {
		return
	}
	if req.Starred == nil {
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "starred is required"})
		return
	}
	changed, err := s.svc.StarInWorkspace(r.PathValue("id"), r.PathValue("projectID"), *req.Starred)
	s.workspaceResult(w, r, http.StatusOK, changed, err)
}

// workspaceResult answers a workspace command with the workspace as written,
// or the service's refusal.
func (s *Server) workspaceResult(w http.ResponseWriter, r *http.Request, status int, changed model.Workspace, err error) {
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, status, newNamedWorkspaceView(changed))
}
