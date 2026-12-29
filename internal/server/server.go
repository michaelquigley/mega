// Package server exposes the service over HTTP and WebSocket and serves the
// embedded UI. it holds none of mega's state.
package server

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/ranger"
	"github.com/michaelquigley/mega/internal/service"
	"github.com/michaelquigley/mega/ui"
)

const (
	maxRequestBody    = 1 << 20
	defaultHeartbeat  = 20 * time.Second
	streamWriteWait   = 10 * time.Second
	streamReadLimit   = 4096
	heartbeatsPerRead = 3 // a peer may miss this many heartbeats before it is presumed gone
)

// Server adapts the service to its HTTP surface.
type Server struct {
	svc       *service.Service
	about     About
	heartbeat time.Duration
	upgrader  websocket.Upgrader
	// zone is the time zone the service runs in (TimeZone), read once.
	zone string
	// ranger is the Ranger this mega runs, nil where it is not enabled.
	ranger Ranger
	// began is when this server was made, which every uptime is counted from.
	began time.Time
}

// Ranger is the Ranger this mega runs over its projects (ranger.Manager).
type Ranger interface {
	Status() ranger.Status
	Start() (ranger.Status, error)
	Restart() (ranger.Status, error)
	// URL is the running Ranger's address, local to this mega, or empty.
	URL() string
}

// SetRanger gives the server the Ranger this mega runs. a server given none
// has no Ranger: its version read says nothing of one, and a command to
// start one is refused.
func (s *Server) SetRanger(r Ranger) {
	s.ranger = r
}

// New returns a server over svc, answering for its build with about.
func New(svc *service.Service, about About) *Server {
	return &Server{svc: svc, about: about, heartbeat: defaultHeartbeat, zone: TimeZone(os.LookupEnv, time.Now()), began: time.Now()}
}

// rangerStart is how long this mega had been up when it launched the Ranger
// status tells of, in milliseconds, or nil where none runs. it is the same for
// as long as that process runs, so it tells one launch from the next.
func (s *Server) rangerStart(status ranger.Status) *int64 {
	if status.State != ranger.StateRunning || status.Started.IsZero() {
		return nil
	}
	millis := status.Started.Sub(s.began).Milliseconds()
	return &millis
}

// Handler returns the complete local surface: API and stream under /api/, the
// embedded UI behind everything else, and the loopback guard in front of
// both. reload answers 'mega enroll', which only this machine may ask.
func (s *Server) Handler(reload func() (string, error)) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/", s.api())
	mux.HandleFunc(reloadPattern, func(w http.ResponseWriter, r *http.Request) {
		environment, err := reload()
		if err != nil {
			dl.Errorf("reloading the enrollment: %v", err)
			writeJSON(w, r, http.StatusInternalServerError, &errorBody{Code: "internal", Message: "the enrollment was not taken up; mega's log says why"})
			return
		}
		writeJSON(w, r, http.StatusOK, &Reloaded{Environment: environment})
	})
	return guard(slowRequests(ui.Middleware(mux), slowAfter, logSlow))
}

// Reloaded answers a reload with the environment this installation is now
// enrolled as, empty for none.
type Reloaded struct {
	Environment string
}

// LinkHandler returns what central may ask over the link: the API and the
// stream. the page and what only this machine may ask are not in it, nor is
// the loopback guard, since nothing but central can open a stream there.
func (s *Server) LinkHandler() http.Handler {
	api := s.api()
	return slowRequests(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		api.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), linkKey{}, true)))
	}), slowAfter, logSlow)
}

// linkKey marks a request that came over the link, from central.
type linkKey struct{}

// overLink is whether central asked r.
func overLink(r *http.Request) bool {
	asked, _ := r.Context().Value(linkKey{}).(bool)
	return asked
}

// routes is the API, every route with its handler. central gives each a
// place of its own (internal/central/routes.go), and a test there holds the
// two together, so a route added here and not there fails it.
var routes = []struct {
	pattern string
	handle  func(*Server, http.ResponseWriter, *http.Request)
}{
	{"GET /api/state", (*Server).getState},
	{"GET /api/version", (*Server).getVersion},
	{"POST /api/projects", (*Server).createProject},
	{"GET /api/folders", (*Server).folders},
	{"PATCH /api/projects/{id}", (*Server).updateProject},
	{"DELETE /api/projects/{id}", (*Server).deleteProject},
	{"PUT /api/projects/{id}/mcp-profile", (*Server).setProjectMCPProfile},
	{"POST /api/projects/{id}/suspend", (*Server).suspendProject},
	{"POST /api/projects/{id}/resume", (*Server).resumeProject},
	{"POST /api/workspaces", (*Server).createWorkspace},
	{"PATCH /api/workspaces/{id}", (*Server).updateWorkspace},
	{"DELETE /api/workspaces/{id}", (*Server).deleteWorkspace},
	{"PUT /api/workspaces/{id}/projects/{projectID}", (*Server).joinWorkspace},
	{"DELETE /api/workspaces/{id}/projects/{projectID}", (*Server).leaveWorkspace},
	{"PATCH /api/workspaces/{id}/projects/{projectID}", (*Server).starInWorkspace},
	{"POST /api/projects/{id}/conversations", (*Server).startConversation},
	{"GET /api/projects/{id}/discover", (*Server).discover},
	{"GET /api/projects/{id}/look", (*Server).look},
	{"GET /api/projects/{id}/models", (*Server).models},
	{"GET /api/projects/{id}/paths", (*Server).paths},
	{"POST /api/projects/{id}/adopt", (*Server).adopt},
	{"POST /api/projects/{id}/environment/approve", (*Server).approveEnvironment},
	{"PUT /api/projects/{id}/environment/override", (*Server).setEnvironmentOverride},
	{"DELETE /api/projects/{id}/environment/override", (*Server).clearEnvironmentOverride},
	{"POST /api/projects/{id}/environment/resolve", (*Server).resolveEnvironment},
	{"GET /api/projects/{id}/environment/approved", (*Server).approvedVersion},
	{"PATCH /api/conversations/{id}", (*Server).updateConversation},
	{"DELETE /api/conversations/{id}", (*Server).deleteConversation},
	{"POST /api/conversations/{id}/move", (*Server).moveConversation},
	{"POST /api/conversations/{id}/archive", (*Server).archiveConversation},
	{"POST /api/conversations/{id}/reactivate", (*Server).reactivateConversation},
	{"GET /api/conversations/{id}/events", (*Server).getEvents},
	{"GET /api/conversations/{id}/events/{seq}/invocation", (*Server).getInvocation},
	{"GET /api/conversations/{id}/mcp", (*Server).getMCP},
	{"POST /api/conversations/{id}/prompt", (*Server).prompt},
	{"POST /api/conversations/{id}/answer", (*Server).answer},
	{"POST /api/conversations/{id}/interrupt", (*Server).interrupt},
	{"POST /api/conversations/{id}/permission-mode", (*Server).setPermissionMode},
	{"POST /api/conversations/{id}/model", (*Server).setModel},
	{"PUT /api/conversations/{id}/mcp-profile", (*Server).setConversationMCPProfile},
	{"POST /api/conversations/{id}/release", (*Server).release},
	{"POST /api/conversations/{id}/resume", (*Server).resume},
	{"POST /api/conversations/{id}/start", (*Server).start},
	{"POST /api/conversations/{id}/read", (*Server).read},
	{"POST /api/ranger/start", (*Server).startRanger},
	{"POST /api/ranger/restart", (*Server).restartRanger},
	{"GET /api/projects/{id}/ranger/{path...}", (*Server).passRanger},
	{"POST /api/projects/{id}/ranger/{path...}", (*Server).passRanger},
	{"PUT /api/projects/{id}/ranger/{path...}", (*Server).passRanger},
	{"PATCH /api/projects/{id}/ranger/{path...}", (*Server).passRanger},
	{"POST /api/shutdown/arm", (*Server).armShutdown},
	{"POST /api/shutdown/cancel", (*Server).cancelShutdown},
	{"POST /api/shutdown", (*Server).shutDown},
	{"GET /api/stream", (*Server).stream},
}

// reloadPattern is the one route outside the API: only this machine may ask
// it, and never over the link.
const reloadPattern = "POST /api/enrollment/reload"

// Patterns is every route the service serves, the reload included.
func Patterns() []string {
	patterns := []string{reloadPattern}
	for _, route := range routes {
		patterns = append(patterns, route.pattern)
	}
	return patterns
}

func (s *Server) api() http.Handler {
	mux := http.NewServeMux()
	for _, route := range routes {
		mux.HandleFunc(route.pattern, func(w http.ResponseWriter, r *http.Request) { route.handle(s, w, r) })
	}
	return mux
}

type errorBody struct {
	Code    string
	Message string
}

func writeJSON(w http.ResponseWriter, r *http.Request, status int, body any) {
	data, err := dd.UnbindJSON(body)
	if err != nil {
		dl.Errorf("encoding response for '%s %s': %v", r.Method, r.URL.Path, err)
		http.Error(w, "internal error", http.StatusInternalServerError)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	if _, err := w.Write(data); err != nil {
		dl.Debugf("writing response for '%s %s': %v", r.Method, r.URL.Path, err)
	}
}

// writeError maps a service error to its status. anything without a code is an
// internal fault: it is logged in full and reported without detail.
func writeError(w http.ResponseWriter, r *http.Request, err error) {
	code := service.ErrorCode(err)
	switch code {
	case service.CodeInvalid:
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: code, Message: err.Error()})
	case service.CodeNotFound:
		writeJSON(w, r, http.StatusNotFound, &errorBody{Code: code, Message: err.Error()})
	case service.CodeConflict, service.CodeNotPending, service.CodeShutdownPending, service.CodeCheckoutMissing, service.CodeExecutableMissing,
		service.CodeEnvironmentUnapproved, service.CodeEnvironmentChanged, service.CodeEnvironmentInvalid, service.CodeEnvironmentFailed,
		service.CodeEnvironmentNamesChanged:
		writeJSON(w, r, http.StatusConflict, &errorBody{Code: code, Message: err.Error()})
	case service.CodeUnavailable:
		writeJSON(w, r, http.StatusServiceUnavailable, &errorBody{Code: code, Message: err.Error()})
	case service.CodeHarnessFailed, service.CodePromptUnconfirmed:
		// the harness, behind mega, failed: its reason, never internal error.
		writeJSON(w, r, http.StatusBadGateway, &errorBody{Code: code, Message: err.Error()})
	default:
		dl.Errorf("'%s %s': %v", r.Method, r.URL.Path, err)
		writeJSON(w, r, http.StatusInternalServerError, &errorBody{Code: "internal", Message: "internal error"})
	}
}

// readJSON binds a request body. dd reports a malformed body as an ordinary
// error, which is the caller's fault rather than an internal one.
func readJSON(w http.ResponseWriter, r *http.Request, target any) bool {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBody)
	if err := dd.BindJSONReader(target, r.Body); err != nil {
		status := http.StatusBadRequest
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		writeJSON(w, r, status, &errorBody{Code: service.CodeInvalid, Message: fmt.Sprintf("reading request body: %v", err)})
		return false
	}
	return true
}

// armShutdown arms "shut down when idle"; cancelShutdown lifts it. both are
// announced through state_changed.
func (s *Server) armShutdown(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.ArmShutdown())
}

func (s *Server) cancelShutdown(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.CancelShutdown())
}

// ShutdownRequest names the gate a shutdown was confirmed under, by the
// armed_at its page showed. this machine's own page may leave it out, and
// the tray never has one; central must give it.
type ShutdownRequest struct {
	ArmedAt *time.Time `dd:",+omitempty"`
}

// shutDown asks for the orderly stop, refused unless armed and idle; once
// accepted, the process stops as it does on SIGINT and exits 0. one that
// names its gate is refused for any other.
func (s *Server) shutDown(w http.ResponseWriter, r *http.Request) {
	raw, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBody))
	asked := &ShutdownRequest{}
	if err == nil && len(bytes.TrimSpace(raw)) > 0 {
		err = dd.BindJSON(asked, raw)
	}
	if err != nil {
		status := http.StatusBadRequest
		var tooLarge *http.MaxBytesError
		if errors.As(err, &tooLarge) {
			status = http.StatusRequestEntityTooLarge
		}
		writeJSON(w, r, status, &errorBody{Code: service.CodeInvalid, Message: fmt.Sprintf("reading request body: %v", err)})
		return
	}
	switch {
	case asked.ArmedAt != nil:
		s.command(w, r, s.svc.ShutDownArmedAt(*asked.ArmedAt))
	case overLink(r):
		writeJSON(w, r, http.StatusBadRequest, &errorBody{Code: service.CodeInvalid, Message: "a shutdown asked through central names the armed_at of the gate it was confirmed under"})
	default:
		s.command(w, r, s.svc.ShutDown())
	}
}
