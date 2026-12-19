package central

import (
	"context"
	"errors"
	"net/http"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"
	"github.com/quic-go/quic-go"
)

// shutting a machine down from central is its own page's Shut down, for the
// gate armed at the armed_at the operator confirmed, which the machine
// checks. as the first byte goes the machine is withdrawn: nothing else is
// sent to it and its state is not read. only the event stream open then can
// say that it stopped: if it breaks, central may open another while the
// answer is still to come, but that one cannot confirm. central confirms
// once it has the machine's acceptance, whole, and that stream has said
// shutdown_finished and then ended, in either order. it then ends the
// connection, which tells the machine it was heard. a refusal is passed on,
// and the machine is live again only from a report read after it. anything
// short of both is outcome_unknown, and the machine is recovered as after
// any break. nothing is ever asked again.

// halt is a shutdown central has sent a machine, while its outcome is open.
// accepted is the machine's whole answer accepting it; finished, that its
// event stream said shutdown_finished and then ended. settled is closed once
// both are in, or once they no longer can be. mu covers it.
type halt struct {
	accepted, finished bool
	settled            chan struct{}
	over               bool
}

func (h *halt) settle() {
	if !h.over {
		h.over = true
		close(h.settled)
	}
}

// errFinished is an event stream that said shutdown_finished and then ended.
var errFinished = errors.New("the machine has shut down")

// shutdownRequest is the gate a shutdown was confirmed under, as the page
// read it. it goes to the machine as it came.
type shutdownRequest struct {
	ArmedAt string `dd:",+omitempty"`
}

// shutDown stops one machine's service (POST /api/environments/{id}/shutdown).
func (s *Server) shutDown(w http.ResponseWriter, r *http.Request, _ Session) {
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
	var asked shutdownRequest
	if !readJSON(w, r, &asked) {
		return
	}
	if asked.ArmedAt == "" {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "a shutdown names the armed_at of the gate it was confirmed under")
		return
	}
	body, err := dd.UnbindJSON(&asked)
	if err != nil {
		refuse(w, r, http.StatusBadRequest, codeInvalid, "the request could not be read")
		return
	}
	// the outcome is central's to learn whether or not the page still waits
	// for it, within the time the machine's stop is allowed.
	ctx, cancel := context.WithCancel(context.WithoutCancel(r.Context()))
	defer cancel()
	defer s.afterFunc(s.pace.halt, cancel)()
	const path = "/api/shutdown"
	h := &halt{settled: make(chan struct{})}
	answer, err := s.send(ctx, owner, generation, http.MethodPost, path, nil, body, h)
	if err != nil {
		s.environments.unhalt(owner, h)
		refuseAction(w, r, owner, path, err)
		return
	}
	if answer.status/100 != 2 {
		s.environments.unhalt(owner, h)
		if answer.kind != "" {
			w.Header().Set("Content-Type", answer.kind)
		}
		w.WriteHeader(answer.status)
		w.Write(answer.body)
		return
	}
	s.environments.accepted(h)
	select {
	case <-h.settled:
	case <-ctx.Done():
	}
	if !s.environments.unhalt(owner, h) {
		dl.Warnf("environment '%s' accepted a shutdown, and central did not hear it finish", owner)
		refuse(w, r, http.StatusBadGateway, codeUnknown, "the machine accepted the shutdown, and central did not hear it finish, so whether it stopped is not known; check before asking again")
		return
	}
	dl.Infof("environment '%s' has shut down, as asked from central", owner)
	w.WriteHeader(http.StatusOK)
}

// accepted is the machine's whole answer, accepting a shutdown.
func (e *environments) accepted(h *halt) {
	e.mu.Lock()
	defer e.mu.Unlock()
	h.accepted = true
	if h.finished {
		h.settle()
	}
}

// lastWord is a machine's event stream on conn saying shutdown_finished and
// then ending. what it returns is what to wait for before the connection is
// ended: the answer to a shutdown central sent, or nil for none.
func (e *environments) lastWord(id string, conn *quic.Conn) <-chan struct{} {
	e.mu.Lock()
	defer e.mu.Unlock()
	m := e.on(id, conn)
	if m == nil || m.halt == nil || m.halt.over {
		return nil
	}
	m.halt.finished = true
	if m.halt.accepted {
		m.halt.settle()
	}
	return m.halt.settled
}

// cutOff is a machine's event stream on conn ending without its last word: a
// shutdown central sent can no longer be heard to finish.
func (e *environments) cutOff(id string, conn *quic.Conn) {
	e.mu.Lock()
	defer e.mu.Unlock()
	if m := e.on(id, conn); m != nil && m.halt != nil {
		m.halt.settle()
	}
}

// unhalt ends a shutdown central sent, and reports whether it was heard to
// finish. if not, the machine is read again: live again only from a report
// begun after this, since a read is begun only now.
func (e *environments) unhalt(id string, h *halt) bool {
	e.mu.Lock()
	defer e.mu.Unlock()
	finished := h.accepted && h.finished
	h.settle()
	if m := e.machines[id]; m != nil && m.halt == h {
		m.halt = nil
		if !finished {
			select {
			case m.wake <- struct{}{}:
			default:
			}
		}
		e.publish(changed)
	}
	return finished
}

// endHalt ends a shutdown sent on a connection that has gone. mu is held.
func (m *machine) endHalt() {
	if m.halt != nil {
		m.halt.settle()
		m.halt = nil
	}
}
