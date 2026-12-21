package server

import (
	"errors"
	"net/http"

	"github.com/michaelquigley/mega/internal/ranger"
	"github.com/michaelquigley/mega/internal/service"
)

// startRanger starts the Ranger this mega runs, if it is not running, and
// answers how it stands. asking again leaves a running Ranger alone.
func (s *Server) startRanger(w http.ResponseWriter, r *http.Request) {
	s.commandRanger(w, r, Ranger.Start)
}

// restartRanger replaces the Ranger this mega runs with one started from
// the executable found now, and answers how the replacement stands.
func (s *Server) restartRanger(w http.ResponseWriter, r *http.Request) {
	s.commandRanger(w, r, Ranger.Restart)
}

// commandRanger answers a command with Ranger's status. a Ranger that could
// not start is an answer, failed with its reason; a refusal is a mega with
// no Ranger enabled, none to serve, or one stopping.
func (s *Server) commandRanger(w http.ResponseWriter, r *http.Request, command func(Ranger) (ranger.Status, error)) {
	if s.ranger == nil {
		writeJSON(w, r, http.StatusNotFound, &errorBody{Code: service.CodeNotFound, Message: "Ranger is not enabled on this mega; set ranger.enabled in its config and restart it"})
		return
	}
	status, err := command(s.ranger)
	switch {
	case errors.Is(err, ranger.ErrNoProjects):
		writeJSON(w, r, http.StatusConflict, &errorBody{Code: service.CodeConflict, Message: err.Error()})
	case errors.Is(err, ranger.ErrClosed):
		writeJSON(w, r, http.StatusServiceUnavailable, &errorBody{Code: service.CodeUnavailable, Message: err.Error()})
	case err != nil:
		writeError(w, r, err)
	default:
		writeJSON(w, r, http.StatusOK, &status)
	}
}
