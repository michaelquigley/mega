package server

import (
	"net/http"
	"time"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// ProjectView is the wire form of a project. the trust notice is computed and
// not persisted, so it travels here rather than through the model's bindings.
type ProjectView struct {
	ID        string
	Name      string
	Checkout  string
	Starred   bool
	Untrusted bool
	// CheckoutMissing says why the checkout cannot be worked in ("does not
	// exist", "not a directory", "not readable"); absent when it can.
	CheckoutMissing string `dd:",+omitempty"`
	// Environment is the project's environment as it stands now; it comes
	// with the state read.
	Environment *environmentView `dd:",+omitempty"`
	// RangerProject is the project's name in the Ranger this mega runs,
	// where Ranger is enabled, whether or not it is running now; absent
	// where it is not. central passes it on as it is, beside the id it
	// qualifies, since Ranger knows the project by the machine's own name.
	RangerProject string `dd:",+omitempty"`
	// MCPProfile is the MCP profile the project prefers for new
	// conversations; absent where it follows the machine's default.
	MCPProfile string `dd:"mcp_profile,+omitempty"`
	// Suspension is whether the project is active or suspended (Suspension*).
	// a mega built before suspension gives none, and central passes that on as
	// none: whether a machine can suspend a project is the machine's to say.
	Suspension string `dd:",+omitempty"`
}

// a project's suspension.
const (
	SuspensionActive    = "active"
	SuspensionSuspended = "suspended"
)

func newProjectView(project model.Project) *ProjectView {
	suspension := SuspensionActive
	if project.Suspended {
		suspension = SuspensionSuspended
	}
	return &ProjectView{
		ID:              project.ID,
		Name:            project.Name,
		Checkout:        project.Checkout,
		Starred:         project.Starred,
		Untrusted:       project.Untrusted,
		CheckoutMissing: project.CheckoutMissing,
		MCPProfile:      project.MCPProfile,
		Suspension:      suspension,
	}
}

type StateView struct {
	Projects      []*ProjectView
	Conversations []*ConversationView
	NeedsYou      []string
	Shutdown      *ShutdownView
	// Harnesses is whether each harness can run in the operator's shell
	// environment, as the start-up check found it; absent until it has run.
	Harnesses []*HarnessStatusView `dd:",+omitempty"`
	// TimeZone is the zone the service runs in (TimeZone), which the page
	// formats every time in; absent when it cannot be named.
	TimeZone string `dd:",+omitempty"`
	// Types are the types the launch dialog offers, as the config names
	// them.
	Types []string
	// MCPProfiles are the MCP profiles on offer, [] for none, and MCPDefault
	// the one suggested where a project prefers none. a mega built before
	// profiles gives neither.
	MCPProfiles []*MCPProfileView `dd:"mcp_profiles"`
	MCPDefault  string            `dd:"mcp_default,+omitempty"`
	// Workspaces are the named workspaces, in the order they were created;
	// [] for none.
	Workspaces []*WorkspaceView
	// UptimeMillis is how long this mega has been up, and RangerStartMillis
	// how long it had been when it launched the Ranger that runs now
	// (rangerStart), absent where none does. a mega built before them gives
	// neither.
	UptimeMillis      *int64 `dd:",+omitempty"`
	RangerStartMillis *int64 `dd:",+omitempty"`
}

// MCPProfileView is an MCP profile by its name and its servers' names. what
// the servers run is the machine's own, and never sent.
type MCPProfileView struct {
	Name    string
	Servers []string
}

// HarnessStatusView is one harness, found where or missing and why, with its
// version against its tested range once read.
type HarnessStatusView struct {
	Name     string
	Found    bool
	Where    string `dd:",+omitempty"`
	Path     string `dd:",+omitempty"`
	Reason   string `dd:",+omitempty"`
	Version  string `dd:",+omitempty"`
	Tested   string `dd:",+omitempty"`
	Standing string `dd:",+omitempty"`
	Note     string `dd:",+omitempty"`
	// Limits are the plan's limits as the harness's conversations last
	// reported them; absent until one has reported since mega started.
	Limits []*limitView `dd:",+omitempty"`
}

// limitView is one window of a plan's limits, in the adapter's words: its
// opaque id, its name, its length in minutes (absent when not known), how
// full (absent when the report gave no figure), when it resets, where it
// stands (absent when there is nothing to say), and when the report arrived.
type limitView struct {
	ID       string
	Name     string    `dd:",+omitempty"`
	Minutes  int64     `dd:",+omitempty"`
	Percent  *int      `dd:",+omitempty"`
	ResetsAt time.Time `dd:",+omitempty"`
	Status   string    `dd:",+omitempty"`
	At       time.Time
}

func newHarnessStatusView(h service.HarnessStatus) *HarnessStatusView {
	view := &HarnessStatusView{Name: h.Name, Found: h.Found, Where: h.Where, Path: h.Path, Reason: h.Reason, Version: h.Version, Tested: h.Tested, Standing: h.Standing, Note: h.Note}
	for _, w := range h.Limits {
		limit := &limitView{ID: w.ID, Name: w.Name, Minutes: w.Minutes, ResetsAt: w.ResetsAt, Status: w.Status, At: w.At}
		if w.HasPercent {
			percent := w.Percent
			limit.Percent = &percent
		}
		view.Limits = append(view.Limits, limit)
	}
	return view
}

// ShutdownView is the "shut down when idle" gate: whether it is armed, since
// when, whether nothing is in the way, and what is, by conversation and kind.
type ShutdownView struct {
	Armed    bool
	ArmedAt  time.Time `dd:",+omitempty"`
	Idle     bool
	Blockers []*blockerView
}

type blockerView struct {
	ConversationID string
	ProjectID      string
	Title          string
	Turn           bool
	Requests       int
	Background     int
	Settling       string `dd:",+omitempty"`
}

// foldersView is one folder as the register dialog's picker shows it
// (service.Folders): its folders by name, each marked a git checkout or
// registered, the way up (absent at the projects root), and whether the
// listing stopped at its bound.
type foldersView struct {
	Path    string
	Full    string
	Parent  string `dd:",+omitempty"`
	Root    string
	Entries []*folderView
	Stopped bool
	Note    string `dd:",+omitempty"`
}

type folderView struct {
	Name       string
	Git        bool
	Registered string `dd:",+omitempty"`
}

// folders lists a folder inside the projects root for the register dialog's
// picker; path empty is the root itself.
func (s *Server) folders(w http.ResponseWriter, r *http.Request) {
	found, err := s.svc.Folders(r.URL.Query().Get("path"))
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &foldersView{Path: found.Path, Full: found.Full, Parent: found.Parent, Root: found.Root, Stopped: found.Stopped, Note: found.Note, Entries: make([]*folderView, 0, len(found.Entries))}
	for _, f := range found.Entries {
		view.Entries = append(view.Entries, &folderView{Name: f.Name, Git: f.Git, Registered: f.Registered})
	}
	writeJSON(w, r, http.StatusOK, view)
}

// createProjectRequest registers a checkout, and when WorkspaceID is given
// admits it to that named workspace in the same write.
type createProjectRequest struct {
	Name        string
	Checkout    string
	WorkspaceID string `dd:",+omitempty"`
}

// updateProjectRequest changes a project's name, its star in all projects,
// or both; a field left out is left as it is.
type updateProjectRequest struct {
	Name    *string `dd:",+omitempty"`
	Starred *bool   `dd:",+omitempty"`
}

func (s *Server) getState(w http.ResponseWriter, r *http.Request) {
	w.Header().Set(BuildHeader, s.about.Interface)
	state, err := s.svc.State()
	if err != nil {
		writeError(w, r, err)
		return
	}
	view := &StateView{
		Projects:      make([]*ProjectView, 0, len(state.Projects)),
		Conversations: make([]*ConversationView, 0, len(state.Conversations)),
		NeedsYou:      state.NeedsYou,
		TimeZone:      s.zone,
		Types:         names(state.Types),
		MCPProfiles:   make([]*MCPProfileView, 0, len(state.MCPProfiles)),
		MCPDefault:    state.MCPDefault,
		Workspaces:    make([]*WorkspaceView, 0, len(state.Workspaces)),
		Shutdown: &ShutdownView{
			Armed:    state.Gate.Armed,
			ArmedAt:  state.Gate.ArmedAt,
			Idle:     state.Gate.Idle(),
			Blockers: make([]*blockerView, 0, len(state.Gate.Blockers)),
		},
	}
	for _, p := range state.MCPProfiles {
		view.MCPProfiles = append(view.MCPProfiles, &MCPProfileView{Name: p.Name, Servers: p.Servers})
	}
	for _, h := range state.Harnesses {
		view.Harnesses = append(view.Harnesses, newHarnessStatusView(h))
	}
	for _, b := range state.Gate.Blockers {
		view.Shutdown.Blockers = append(view.Shutdown.Blockers, &blockerView{ConversationID: b.ConversationID, ProjectID: b.ProjectID, Title: b.Title, Turn: b.Turn, Requests: b.Requests, Background: b.Background, Settling: b.Settling})
	}
	for _, project := range state.Projects {
		pv := newProjectView(project)
		if st, ok := state.Environments[project.ID]; ok {
			pv.Environment = newEnvironmentView(st)
		}
		if s.ranger != nil {
			// the name the manager writes into Ranger's config (ranger.Manager).
			pv.RangerProject = project.ID
		}
		view.Projects = append(view.Projects, pv)
	}
	for _, conv := range state.Conversations {
		view.Conversations = append(view.Conversations, newConversationView(conv))
	}
	for _, named := range state.Workspaces {
		view.Workspaces = append(view.Workspaces, NewWorkspaceView(named))
	}
	if s.ranger != nil {
		view.RangerStartMillis = s.rangerStart(s.ranger.Status())
	}
	// last, so that it is never less than the launch above.
	uptime := time.Since(s.began).Milliseconds()
	view.UptimeMillis = &uptime
	writeJSON(w, r, http.StatusOK, view)
}

func (s *Server) createProject(w http.ResponseWriter, r *http.Request) {
	var req createProjectRequest
	if !readJSON(w, r, &req) {
		return
	}
	project, err := s.svc.RegisterProject(req.Name, req.Checkout, req.WorkspaceID)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusCreated, newProjectView(project))
}

func (s *Server) updateProject(w http.ResponseWriter, r *http.Request) {
	var req updateProjectRequest
	if !readJSON(w, r, &req) {
		return
	}
	project, err := s.svc.UpdateProject(r.PathValue("id"), service.ProjectChange{Name: req.Name, Starred: req.Starred})
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, newProjectView(project))
}

// mcpProfileRequest names an MCP profile, for a project or a conversation.
// it is required, and empty is a choice: the machine's default for a
// project, none for a conversation.
type mcpProfileRequest struct {
	MCPProfile *string `dd:"mcp_profile"`
}

// readMCPProfile is the profile a request names, answering one that names
// none.
func readMCPProfile(w http.ResponseWriter, r *http.Request) (name string, ok bool) {
	var req mcpProfileRequest
	if !readJSON(w, r, &req) {
		return "", false
	}
	if req.MCPProfile == nil {
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "mcp_profile is required; give \"\" for none"})
		return "", false
	}
	return *req.MCPProfile, true
}

func (s *Server) setProjectMCPProfile(w http.ResponseWriter, r *http.Request) {
	name, ok := readMCPProfile(w, r)
	if !ok {
		return
	}
	project, err := s.svc.UpdateProject(r.PathValue("id"), service.ProjectChange{MCPProfile: &name})
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, newProjectView(project))
}

// suspendProject answers once the project is suspended or was not, which may
// wait for its idle runtimes to exit.
func (s *Server) suspendProject(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.SuspendProject(r.PathValue("id")))
}

func (s *Server) resumeProject(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.ResumeProject(r.PathValue("id")))
}

func (s *Server) deleteProject(w http.ResponseWriter, r *http.Request) {
	if err := s.svc.RemoveProject(r.PathValue("id")); err != nil {
		writeError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// pathsView is a path search's answer: the paths as the list shows them,
// relative to the checkout, or, for a search of the directories named beyond
// it, with ~ for the home directory; then Full, for those only, each path's
// absolute form in the same order, for a harness that is given it; and
// Stopped, each named directory whose listing stopped at its bound, so the
// list can say a path missing from it may only be unseen.
type pathsView struct {
	Paths   []string
	Full    []string `dd:",+omitempty"`
	Stopped []string `dd:",+omitempty"`
}

// paths searches a project's checkout by name, or the directories the
// operator named beyond it for a query starting with ~/ or /. directories
// end in a slash.
func (s *Server) paths(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	outside, searched, err := s.svc.OutsidePaths(r.PathValue("id"), q)
	if err != nil {
		writeError(w, r, err)
		return
	}
	if searched {
		view := &pathsView{Paths: make([]string, 0, len(outside.Paths)), Full: make([]string, 0, len(outside.Paths)), Stopped: outside.Stopped}
		for _, p := range outside.Paths {
			view.Paths = append(view.Paths, p.Shown)
			view.Full = append(view.Full, p.Full)
		}
		writeJSON(w, r, http.StatusOK, view)
		return
	}
	paths, err := s.svc.Paths(r.PathValue("id"), q)
	if err != nil {
		writeError(w, r, err)
		return
	}
	writeJSON(w, r, http.StatusOK, &pathsView{Paths: paths})
}
