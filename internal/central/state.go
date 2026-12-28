package central

import (
	"net/http"
	"slices"
	"time"

	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/server"
)

// stateView is what a signed-in page shows: every machine's last report as
// one. EnrollAt, Protocol and TimeZone are central's own.
type stateView struct {
	// Run is this run of central. a machine's generation means something only
	// within it.
	Run           string
	EnrollAt      string
	Protocol      int
	TimeZone      string `dd:",+omitempty"`
	Environments  []*environmentView
	Projects      []*projectView
	Conversations []*server.ConversationView
	// NeedsYou is across the live machines only.
	NeedsYou []string
	// Workspaces are central's own, in the order they were made. a machine's
	// own are its page's.
	Workspaces []*server.WorkspaceView
}

// environmentView is an enrolled machine. Connected is the link alone. Live
// says that what is shown of it is current; otherwise it is last known, as of
// ReportedAt, which is absent where it has reported nothing since central
// started. Generation is the machine's (machine.generation). Stopping is a
// shutdown central sent it, whose outcome is open.
type environmentView struct {
	ID         string
	Name       string
	Connected  bool
	Live       bool
	Stopping   bool `dd:",+omitempty"`
	Generation int64
	ReportedAt time.Time `dd:",+omitempty"`
	// Mismatched is the protocol the machine speaks, when that has kept it
	// out.
	Mismatched int                         `dd:",+omitempty"`
	Harnesses  []*server.HarnessStatusView `dd:",+omitempty"`
	Types      []string
	// MCPProfiles are the machine's own, and MCPDefault the one it suggests.
	// absent is a machine that offers no choice of them, as one built before
	// profiles; [] is one with none.
	MCPProfiles *[]*server.MCPProfileView `dd:"mcp_profiles,+omitempty"`
	MCPDefault  string                    `dd:"mcp_default,+omitempty"`
	Shutdown    *server.ShutdownView      `dd:",+omitempty"`
}

// projectView is a machine's project with whose it is. Environment, beside
// it, is the project's shell environment and no machine.
type projectView struct {
	server.ProjectView
	Owner string
}

func (s *Server) state(w http.ResponseWriter, r *http.Request, _ Session) {
	w.Header().Set(server.BuildHeader, s.about.Interface)
	view := s.environments.view()
	view.Run, view.EnrollAt, view.Protocol, view.TimeZone = s.run, s.enrollAt, s.protocol, s.zone
	writeJSON(w, r, http.StatusOK, view)
}

// view is every enrolled machine and what each last reported, in the order
// they joined and each report's own, with central's own workspaces and
// stars.
func (e *environments) view() *stateView {
	e.mu.Lock()
	defer e.mu.Unlock()
	view := &stateView{Environments: []*environmentView{}, Projects: []*projectView{}, Conversations: []*server.ConversationView{}, Workspaces: []*server.WorkspaceView{}}
	doc := e.store.Document()
	for _, w := range doc.Workspaces {
		view.Workspaces = append(view.Workspaces, server.NewWorkspaceView(w))
	}
	var attending []model.Attending
	for _, enrolled := range doc.Environments {
		m := e.machines[enrolled.ID]
		if m == nil {
			m = &machine{}
		}
		shown := &environmentView{ID: enrolled.ID, Name: enrolled.Name, Connected: m.conn != nil, Live: m.live, Stopping: m.halt != nil, Generation: m.generation, ReportedAt: m.reportedAt.UTC(), Types: []string{}}
		if m.conn == nil {
			shown.Mismatched = m.mismatched
		}
		view.Environments = append(view.Environments, shown)
		if m.report == nil {
			continue
		}
		shown.Harnesses, shown.Types, shown.Shutdown = m.report.Harnesses, m.report.Types, m.report.Shutdown
		if m.report.MCPProfiles != nil {
			shown.MCPProfiles, shown.MCPDefault = &m.report.MCPProfiles, m.report.MCPDefault
		}
		for _, p := range m.report.Projects {
			shown := &projectView{ProjectView: *p, Owner: enrolled.ID}
			shown.Starred = slices.Contains(doc.Stars, p.ID)
			view.Projects = append(view.Projects, shown)
		}
		view.Conversations = append(view.Conversations, m.report.Conversations...)
		if m.live {
			for _, c := range m.report.Conversations {
				attending = append(attending, model.Attending{ID: c.ID, Attention: c.Attention, At: c.AttentionAt})
			}
		}
	}
	view.NeedsYou = model.NeedsYou(attending)
	return view
}
