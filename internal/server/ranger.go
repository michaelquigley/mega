package server

import (
	"bytes"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"time"

	"github.com/michaelquigley/df/dl"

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

// codes for a project's Ranger that cannot be asked. a disabled Ranger is
// told apart from one that is not running, and both from a machine that is
// out of reach, which central answers.
const (
	codeRangerDisabled    = "ranger_disabled"
	codeRangerUnavailable = "ranger_unavailable"
	// codeOutcomeUnknown is central's code for a change whose answer was
	// lost, and the same here between mega and Ranger.
	codeOutcomeUnknown = "outcome_unknown"
)

// rangerClient asks the Ranger this mega runs, on loopback. it follows no
// redirect, and never asks a change again: Go's transport retries only a
// read whose connection was lost before it was written.
var rangerClient = &http.Client{
	Transport:     &http.Transport{Proxy: nil, MaxIdleConnsPerHost: 8, IdleConnTimeout: 30 * time.Second},
	CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
}

// passRanger carries one request under a project's namespace,
// /api/projects/{id}/ranger/, to the Ranger this mega runs, for that project
// alone: its installed module, its operations on the project, and the
// project's files. the project is mega's, by its id, which is its name in
// Ranger, and ranger.Route refuses a path that names any other. what Ranger
// does with the request is Ranger's: its status and body come back as it
// gave them. a read streams back; a change is answered whole, or as not
// known once it may have reached Ranger, and is never asked again. a
// checkout's file is answered as ranger.FileHeaders says.
func (s *Server) passRanger(w http.ResponseWriter, r *http.Request) {
	id, at := r.PathValue("id"), r.PathValue("path")
	kind, err := ranger.Route(r.Method, id, at, r.URL.EscapedPath())
	if err != nil {
		refuseRangerPath(w, r, err)
		return
	}
	// the project is not suspended or removed until Ranger has answered whole.
	done, err := s.svc.UseProject(id)
	if err != nil {
		writeError(w, r, err)
		return
	}
	defer done()
	if s.ranger == nil {
		writeJSON(w, r, http.StatusNotFound, &errorBody{Code: codeRangerDisabled, Message: "Ranger is not enabled on this mega"})
		return
	}
	base, err := url.Parse(s.ranger.URL())
	if err != nil || base.Host == "" {
		writeJSON(w, r, http.StatusServiceUnavailable, &errorBody{Code: codeRangerUnavailable, Message: rangerNotRunning(s.ranger.Status())})
		return
	}
	change := r.Method != http.MethodGet && r.Method != http.MethodHead
	var body io.Reader
	if change {
		data, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxRequestBody))
		if err != nil {
			writeJSON(w, r, http.StatusRequestEntityTooLarge, &errorBody{Code: service.CodeInvalid, Message: "the request is too large"})
			return
		}
		body = bytes.NewReader(data)
	}
	target := url.URL{Scheme: base.Scheme, Host: base.Host, Path: "/" + at, RawQuery: r.URL.RawQuery}
	req, err := http.NewRequestWithContext(r.Context(), r.Method, target.String(), body)
	if err != nil {
		writeError(w, r, err)
		return
	}
	if asked := r.Header.Get("Content-Type"); change && asked != "" {
		req.Header.Set("Content-Type", asked)
	}
	resp, err := rangerClient.Do(req)
	if err != nil {
		if r.Context().Err() != nil {
			return
		}
		var dial *net.OpError
		if change && !(errors.As(err, &dial) && dial.Op == "dial") {
			dl.Warnf("ranger: '%s %s' may have reached it, and its answer was lost: %v", r.Method, target.Path, err)
			writeJSON(w, r, http.StatusBadGateway, &errorBody{Code: codeOutcomeUnknown, Message: "Ranger's answer was lost, so whether it was done is not known; check before asking again"})
			return
		}
		dl.Warnf("ranger: did not answer '%s %s': %v", r.Method, target.Path, err)
		writeJSON(w, r, http.StatusBadGateway, &errorBody{Code: codeRangerUnavailable, Message: "Ranger did not answer"})
		return
	}
	defer resp.Body.Close()
	var answer []byte
	if change {
		// a change's answer is whole, or not known.
		if answer, err = io.ReadAll(resp.Body); err != nil {
			dl.Warnf("ranger: the answer to '%s %s' was cut short: %v", r.Method, target.Path, err)
			writeJSON(w, r, http.StatusBadGateway, &errorBody{Code: codeOutcomeUnknown, Message: "Ranger's answer was cut short, so whether it was done is not known; check before asking again"})
			return
		}
	}
	h := w.Header()
	if kind == ranger.File {
		ranger.FileHeaders(h, at, resp.StatusCode)
	} else {
		if given := resp.Header.Get("Content-Type"); given != "" {
			h.Set("Content-Type", given)
		}
		h.Set("X-Content-Type-Options", "nosniff")
	}
	if change {
		h.Set("Content-Length", strconv.Itoa(len(answer)))
		w.WriteHeader(resp.StatusCode)
		w.Write(answer)
		return
	}
	if resp.ContentLength >= 0 {
		h.Set("Content-Length", strconv.FormatInt(resp.ContentLength, 10))
	}
	w.WriteHeader(resp.StatusCode)
	if _, err := io.Copy(w, resp.Body); err != nil {
		// half an answer must not end as if it were whole.
		panic(http.ErrAbortHandler)
	}
}

// refuseRangerPath answers a path under a project's namespace that reaches
// nothing of Ranger's for that project. none of it is a 400, which Ranger's
// embedded view reads as the other convention.
func refuseRangerPath(w http.ResponseWriter, r *http.Request, err error) {
	if errors.Is(err, ranger.ErrReadOnly) {
		writeJSON(w, r, http.StatusMethodNotAllowed, &errorBody{Code: service.CodeInvalid, Message: err.Error()})
		return
	}
	writeJSON(w, r, http.StatusNotFound, &errorBody{Code: service.CodeNotFound, Message: err.Error()})
}

// rangerNotRunning says why an enabled Ranger cannot be asked now.
func rangerNotRunning(status ranger.Status) string {
	switch status.State {
	case ranger.StateStarting:
		return "Ranger is starting"
	case ranger.StateStopping:
		return "Ranger is stopping"
	case ranger.StateFailed:
		return "Ranger is not running: " + status.Reason
	default:
		return "Ranger is not running"
	}
}
