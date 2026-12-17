// Package server exposes the service over HTTP and WebSocket and serves the
// embedded UI. it holds none of mega's state.
package server

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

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
	// zone is the time zone the service runs in (timeZone), read once.
	zone string
}

// New returns a server over svc, answering for its build with about.
func New(svc *service.Service, about About) *Server {
	return &Server{svc: svc, about: about, heartbeat: defaultHeartbeat, zone: timeZone(os.LookupEnv, time.Now())}
}

// Handler returns the complete local surface: API and stream under /api/, the
// embedded UI behind everything else, and the loopback guard in front of
// both. reload answers 'mega enroll', which only this machine may ask.
func (s *Server) Handler(reload func() (string, error)) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("/", s.api())
	mux.HandleFunc("POST /api/enrollment/reload", func(w http.ResponseWriter, r *http.Request) {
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
	return slowRequests(s.api(), slowAfter, logSlow)
}

func (s *Server) api() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/state", s.getState)
	mux.HandleFunc("GET /api/version", s.getVersion)
	mux.HandleFunc("POST /api/projects", s.createProject)
	mux.HandleFunc("GET /api/folders", s.folders)
	mux.HandleFunc("PATCH /api/projects/{id}", s.updateProject)
	mux.HandleFunc("DELETE /api/projects/{id}", s.deleteProject)
	mux.HandleFunc("POST /api/workspaces", s.createWorkspace)
	mux.HandleFunc("PATCH /api/workspaces/{id}", s.updateWorkspace)
	mux.HandleFunc("DELETE /api/workspaces/{id}", s.deleteWorkspace)
	mux.HandleFunc("PUT /api/workspaces/{id}/projects/{projectID}", s.joinWorkspace)
	mux.HandleFunc("DELETE /api/workspaces/{id}/projects/{projectID}", s.leaveWorkspace)
	mux.HandleFunc("PATCH /api/workspaces/{id}/projects/{projectID}", s.starInWorkspace)
	mux.HandleFunc("POST /api/projects/{id}/conversations", s.startConversation)
	mux.HandleFunc("GET /api/projects/{id}/discover", s.discover)
	mux.HandleFunc("GET /api/projects/{id}/look", s.look)
	mux.HandleFunc("GET /api/projects/{id}/models", s.models)
	mux.HandleFunc("GET /api/projects/{id}/paths", s.paths)
	mux.HandleFunc("POST /api/projects/{id}/adopt", s.adopt)
	mux.HandleFunc("POST /api/projects/{id}/environment/approve", s.approveEnvironment)
	mux.HandleFunc("PUT /api/projects/{id}/environment/override", s.setEnvironmentOverride)
	mux.HandleFunc("DELETE /api/projects/{id}/environment/override", s.clearEnvironmentOverride)
	mux.HandleFunc("POST /api/projects/{id}/environment/resolve", s.resolveEnvironment)
	mux.HandleFunc("GET /api/projects/{id}/environment/approved", s.approvedVersion)
	mux.HandleFunc("PATCH /api/conversations/{id}", s.updateConversation)
	mux.HandleFunc("DELETE /api/conversations/{id}", s.deleteConversation)
	mux.HandleFunc("POST /api/conversations/{id}/move", s.moveConversation)
	mux.HandleFunc("POST /api/conversations/{id}/archive", s.archiveConversation)
	mux.HandleFunc("POST /api/conversations/{id}/reactivate", s.reactivateConversation)
	mux.HandleFunc("GET /api/conversations/{id}/events", s.getEvents)
	mux.HandleFunc("GET /api/conversations/{id}/events/{seq}/invocation", s.getInvocation)
	mux.HandleFunc("GET /api/conversations/{id}/mcp", s.getMCP)
	mux.HandleFunc("POST /api/conversations/{id}/prompt", s.prompt)
	mux.HandleFunc("POST /api/conversations/{id}/answer", s.answer)
	mux.HandleFunc("POST /api/conversations/{id}/interrupt", s.interrupt)
	mux.HandleFunc("POST /api/conversations/{id}/permission-mode", s.setPermissionMode)
	mux.HandleFunc("POST /api/conversations/{id}/model", s.setModel)
	mux.HandleFunc("POST /api/conversations/{id}/release", s.release)
	mux.HandleFunc("POST /api/conversations/{id}/resume", s.resume)
	mux.HandleFunc("POST /api/conversations/{id}/start", s.start)
	mux.HandleFunc("POST /api/conversations/{id}/read", s.read)
	mux.HandleFunc("POST /api/shutdown/arm", s.armShutdown)
	mux.HandleFunc("POST /api/shutdown/cancel", s.cancelShutdown)
	mux.HandleFunc("POST /api/shutdown", s.shutDown)
	mux.HandleFunc("GET /api/stream", s.stream)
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
	case service.CodeHarnessFailed:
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

// shutDown asks for the orderly stop, refused unless armed and idle; once
// accepted, the process stops as it does on SIGINT and exits 0.
func (s *Server) shutDown(w http.ResponseWriter, r *http.Request) {
	s.command(w, r, s.svc.ShutDown())
}
