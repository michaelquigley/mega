package central

import (
	"bytes"
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"sync/atomic"

	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/link"
)

const (
	// generationHeader carries the view an action was asked from: this run of
	// central and the owner's generation in it, as <run>.<generation>. a
	// restart of central starts the numbers again, and its run tells them
	// apart.
	generationHeader = "Mega-Generation"
	// maxAction bounds what an action may carry, as the service's own limit
	// does. maxAnswer bounds what central holds of an answer before it passes
	// it on.
	maxAction = 1 << 20
	maxAnswer = 16 << 20
)

const (
	// codeStale is an action from a view that is not the machine's live one
	// now. nothing of it was sent.
	codeStale = "stale_view"
	// codeUnknown is an action that may have reached the machine, whose
	// answer was lost or cut short.
	codeUnknown = "outcome_unknown"
)

// errStale is an action asked from a view other than the machine's live one.
var errStale = errors.New("this was asked from a view of the machine that is out of date; look again and ask again")

// act answers an action (place action). the action goes to the machine its
// id names only if that machine is live, at the generation the operator's
// view had, as its first byte goes. what may have reached it is never asked
// again: an answer lost after that is outcome_unknown.
func (s *Server) act(rt route) func(http.ResponseWriter, *http.Request, Session) {
	method, _, _ := strings.Cut(rt.service, " ")
	return func(w http.ResponseWriter, r *http.Request, _ Session) {
		owner, path, err := rt.target(r)
		if err != nil {
			refuseTarget(w, r, err)
			return
		}
		generation, ok := s.viewedAt(r)
		if !ok {
			refuse(w, r, http.StatusConflict, codeStale, errStale.Error())
			return
		}
		body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxAction))
		if err != nil {
			refuse(w, r, http.StatusRequestEntityTooLarge, codeInvalid, "the request is too large")
			return
		}
		if rt.body != nil {
			if body, err = rt.body(owner, body); err != nil {
				refuse(w, r, http.StatusBadRequest, codeInvalid, err.Error())
				return
			}
		}
		answer, err := s.dispatch(r.Context(), owner, generation, method, path, passed(r, rt.args), body)
		if err != nil {
			if r.Context().Err() != nil {
				return
			}
			refuseAction(w, r, owner, path, err)
			return
		}
		data := answer.body
		if rt.answer != nil && answer.status/100 == 2 && len(data) > 0 {
			if data, err = rt.answer(owner, data); err != nil {
				dl.Warnf("environment '%s' answered '%s %s' with what central could not read: %v", owner, method, path, err)
				refuse(w, r, http.StatusBadGateway, codeUnknown, "the machine's answer could not be read; check before asking again")
				return
			}
		}
		if answer.kind != "" {
			w.Header().Set("Content-Type", answer.kind)
		}
		w.WriteHeader(answer.status)
		w.Write(data)
	}
}

// viewedAt is the generation of the view an action was asked from, if that
// view was of this run of central.
func (s *Server) viewedAt(r *http.Request) (int64, bool) {
	run, number, ok := strings.Cut(r.Header.Get(generationHeader), ".")
	if !ok || run != s.run {
		return 0, false
	}
	generation, err := strconv.ParseInt(number, 10, 64)
	return generation, err == nil && generation > 0
}

// errSent is an action that may have reached the machine and whose answer
// did not come back whole.
var errSent = errors.New("the machine's answer was lost")

// refuseAction answers an action that was not done, or not known to be.
func refuseAction(w http.ResponseWriter, r *http.Request, owner, path string, err error) {
	switch {
	case errors.Is(err, errStale):
		refuse(w, r, http.StatusConflict, codeStale, err.Error())
	case errors.Is(err, errSent):
		dl.Warnf("environment '%s': '%s %s' may have reached it, and its answer was lost", owner, r.Method, path)
		refuse(w, r, http.StatusBadGateway, codeUnknown, "the answer from the machine was lost, so whether it was done is not known; check before asking again")
	default:
		refuseAsked(w, r, err)
	}
}

// answered is a machine's whole answer.
type answered struct {
	status int
	kind   string
	body   []byte
}

// dispatch sends one action to a machine on a stream of its own, and returns
// the machine's whole answer. it waits for a stream only while the machine
// stays live, and the stream sends nothing until, as its first byte goes,
// the machine is found live at the generation given on the connection it was
// opened on: one check, made under the lock that withdraws it, with nothing
// waited on there. errors.Is(err, errSent) is an action that may have reached
// the machine.
func (s *Server) dispatch(ctx context.Context, owner string, generation int64, method, path string, query url.Values, body []byte) (*answered, error) {
	return s.send(ctx, owner, generation, method, path, query, body, nil)
}

// send is dispatch, and for a shutdown (h) withdraws the machine as the
// first byte goes. the withdrawal ends only the wait for a stream, which is
// over by then: the request itself runs on ctx.
func (s *Server) send(ctx context.Context, owner string, generation int64, method, path string, query url.Values, body []byte, h *halt) (*answered, error) {
	conn, ready, err := s.environments.ready(owner, generation)
	if err != nil {
		return nil, err
	}
	// the wait for a stream ends with the browser's request, or as the machine
	// stops being live.
	waiting, cancel := context.WithCancel(ctx)
	defer cancel()
	defer context.AfterFunc(ready, cancel)()
	s.awaiting(waiting)
	stream, err := link.Open(waiting, conn)
	if err != nil {
		return nil, s.environments.refusal(owner, generation)
	}
	g := &gate{Conn: stream, check: func() error {
		s.deciding()
		return s.environments.dispatching(owner, conn, generation, h)
	}}
	transport := &http.Transport{
		DialContext: func(context.Context, string, string) (net.Conn, error) {
			// one exchange, and never another on the transport's account.
			if g.dialed.Swap(true) {
				return nil, errors.New("an action is made once")
			}
			return g, nil
		},
		DisableKeepAlives: true,
	}
	defer transport.CloseIdleConnections()
	at := url.URL{Scheme: "http", Host: "environment", Path: path, RawQuery: query.Encode()}
	req, err := http.NewRequestWithContext(ctx, method, at.String(), bytes.NewReader(body))
	if err != nil {
		stream.Close()
		return nil, err
	}
	if len(body) > 0 {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := transport.RoundTrip(req)
	if err != nil {
		g.Close()
		// once the exchange is over nothing more is written, and what the
		// first write decided can be read.
		g.once.Do(func() {})
		switch {
		case g.refused != nil:
			return nil, g.refused
		case !g.mayHaveSent.Load():
			return nil, s.environments.refusal(owner, generation)
		}
		return nil, errSent
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxAnswer+1))
	if err != nil || len(data) > maxAnswer {
		return nil, errSent
	}
	return &answered{status: resp.StatusCode, kind: resp.Header.Get("Content-Type"), body: data}, nil
}

// gate is a stream that sends nothing until check, as its first byte goes,
// says it may. refused is why it may not; mayHaveSent, that it said so, after
// which any of the action may have reached the machine.
type gate struct {
	net.Conn
	check       func() error
	once        sync.Once
	refused     error
	mayHaveSent atomic.Bool
	dialed      atomic.Bool
}

func (g *gate) Write(p []byte) (int, error) {
	g.once.Do(func() {
		if g.refused = g.check(); g.refused != nil {
			g.Conn.Close()
			return
		}
		g.mayHaveSent.Store(true)
	})
	if g.refused != nil {
		return 0, g.refused
	}
	return g.Conn.Write(p)
}
