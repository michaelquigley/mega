package central

import (
	"context"
	"net/http"
	"slices"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/server"
)

// registering a project at central is two steps, each with its own outcome.
// the machine registers the checkout, as an action from the view the
// operator chose it in (dispatch.go). then, once a read of the machine's
// state begun after its answer is installed, central adds the project to its
// own workspace, if one was named, the report it then holds is live, and it
// names the project. a workspace already gone when the registration is asked
// is refused, and nothing reaches the machine. neither step is repeated or
// undone: a membership that fails leaves the project registered, as one
// whose workspace goes while central waits does.

// awaited is a registration waiting for a read of its machine's state begun
// after the machine answered it, the read numbered after or later.
type awaited struct {
	after int64
	done  chan struct{}
}

// registerRequest is a checkout to register on a machine, and the central
// workspace it joins, if any. the machine is never told of that workspace.
type registerRequest struct {
	Name        string
	Checkout    string
	WorkspaceID string `dd:",+omitempty"`
}

// registered is what came of a registration the machine confirmed: the
// project, with central's id; whether central holds a report that names it;
// whether it joined the workspace asked for; and whether that workspace was
// gone by then.
type registered struct {
	Project       *server.ProjectView
	Reported      bool
	Joined        bool
	WorkspaceGone bool
}

// registerProject registers a checkout on the machine its path names (POST
// /api/environments/{id}/projects).
func (s *Server) registerProject(w http.ResponseWriter, r *http.Request, _ Session) {
	owner := r.PathValue("id")
	if !isID(owner) {
		refuseAsked(w, r, errNoEnvironment)
		return
	}
	generation, ok := s.viewedAt(r)
	if !ok {
		refuse(w, r, http.StatusConflict, codeStale, errStale.Error())
		return
	}
	var asked registerRequest
	if !readJSON(w, r, &asked) {
		return
	}
	if asked.WorkspaceID != "" && !s.environments.holdsWorkspace(asked.WorkspaceID) {
		refuseAsked(w, r, noWorkspace(asked.WorkspaceID))
		return
	}
	body, err := dd.UnbindJSON(&struct{ Name, Checkout string }{asked.Name, asked.Checkout})
	if err != nil {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "the request could not be read")
		return
	}
	const path = "/api/projects"
	answer, err := s.dispatch(r.Context(), owner, generation, http.MethodPost, path, nil, body)
	if err != nil {
		if r.Context().Err() == nil {
			refuseAction(w, r, owner, path, err)
		}
		return
	}
	if answer.status != http.StatusCreated {
		if answer.kind != "" {
			w.Header().Set("Content-Type", answer.kind)
		}
		w.WriteHeader(answer.status)
		w.Write(answer.body)
		return
	}
	project := &server.ProjectView{}
	if err := dd.BindJSON(project, answer.body); err != nil || project.ID == "" {
		dl.Warnf("environment '%s' answered a registration with what central could not read: %v", owner, err)
		refuse(w, r, http.StatusBadGateway, codeUnknown, "the machine's answer could not be read; check before asking again")
		return
	}
	project.ID, project.Starred = qualify(owner, project.ID), false
	settled := s.environments.settle(r.Context(), owner, project.ID, asked.WorkspaceID)
	settled.Project = project
	writeJSON(w, r, http.StatusCreated, settled)
}

// settle waits, outside the lock, for a report of a machine read after it
// confirmed a project, and then adds the project to central's workspace
// workspaceID if that report came and the report central holds now is live
// and names it. it stops waiting as the machine stops being live, or the
// page stops asking, and then joins nothing. it says whether the report
// central holds, live or last known, names the project, and whether it
// joined or the workspace was gone.
func (e *environments) settle(ctx context.Context, owner, projectID, workspaceID string) *registered {
	read := false
	if done, ready, err := e.await(owner); err == nil {
		select {
		case <-done:
			read = true
		case <-ready.Done():
		case <-ctx.Done():
		}
	}
	e.mu.Lock()
	defer e.mu.Unlock()
	settled := &registered{Reported: e.known(projectID)}
	if workspaceID == "" {
		return settled
	}
	held := e.store.Document().Workspaces
	i := slices.IndexFunc(held, func(w model.Workspace) bool { return w.ID == workspaceID })
	settled.WorkspaceGone = i < 0
	if i < 0 || !settled.Reported || !read || !e.machines[owner].live {
		return settled
	}
	next := held[i].Clone()
	next.Join(projectID)
	if err := e.store.Update(func(d *Document) { d.Workspaces[i] = next }); err != nil {
		dl.Errorf("adding '%s' to workspace '%s': %v", projectID, held[i].Name, err)
		return settled
	}
	e.publish(changed)
	settled.Joined = true
	return settled
}

// holdsWorkspace is whether central's record holds a named workspace now.
func (e *environments) holdsWorkspace(id string) bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	return slices.ContainsFunc(e.store.Document().Workspaces, func(w model.Workspace) bool { return w.ID == id })
}

// await asks a live machine for a read of its state begun from now on, and
// returns what ends as one is installed, and what ends as the machine stops
// being live.
func (e *environments) await(id string) (<-chan struct{}, context.Context, error) {
	e.mu.Lock()
	defer e.mu.Unlock()
	m := e.machines[id]
	if m == nil || !m.live {
		return nil, nil, errNoStream
	}
	waiting := awaited{after: m.reads, done: make(chan struct{})}
	m.waiting = append(m.waiting, waiting)
	select {
	case m.wake <- struct{}{}:
	default:
	}
	return waiting.done, m.ready, nil
}

// reading numbers a read of a machine's state as it begins. none begins
// while a shutdown central sent it is open (false).
func (e *environments) reading(id string, conn *quic.Conn) (int64, bool) {
	e.mu.Lock()
	defer e.mu.Unlock()
	m := e.on(id, conn)
	if m == nil {
		return 0, true
	}
	if m.halt != nil {
		return 0, false
	}
	m.reads++
	return m.reads, true
}

// wakeOf is what asks a machine's follow on conn for a read.
func (e *environments) wakeOf(id string, conn *quic.Conn) <-chan struct{} {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil {
		return m.wake
	}
	return nil
}
