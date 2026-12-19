package central

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/internal/service"
)

// pace is how long central gives a machine, and waits before asking again. a
// test shortens it.
type pace struct {
	// answer is how long a state read may take, to the last byte, and how
	// long the event stream may take to open.
	answer time.Duration
	// silence is how long the event stream may say nothing, as the page's own
	// limit is (ui/src/stream.ts). a machine's heartbeat is every 20 seconds.
	silence time.Duration
	// first and last bound the waits between attempts, which double.
	first, last time.Duration
	// halt is how long a shutdown central sent may take to be heard
	// finishing: all a machine's stop allows.
	halt time.Duration
}

var defaultPace = pace{answer: 20 * time.Second, silence: 50 * time.Second, first: 500 * time.Millisecond, last: 8 * time.Second, halt: service.ReleaseTimeout + service.ShutdownTimeout}

// machineFrame is what a machine's event stream carries.
type machineFrame struct {
	service.Update
	Heartbeat time.Time
}

// follow keeps what central knows of one connected machine current until ctx
// ends. each connection has a follow of its own, and shares nothing with
// another's but the moment either changes what is held (environments.mu).
func (s *Server) follow(ctx context.Context, id string, conn *quic.Conn) {
	wait := s.pace.first
	for {
		err := s.followStream(ctx, id, conn, func() { wait = s.pace.first })
		if ctx.Err() != nil {
			return
		}
		if errors.Is(err, errFinished) {
			// the machine has said its last word. once a shutdown central
			// sent has its answer too, ending the connection tells the
			// machine it was heard.
			if answered := s.environments.lastWord(id, conn); answered != nil {
				select {
				case <-answered:
				case <-ctx.Done():
				}
			}
			dl.Infof("environment '%s' has shut down", id)
			return
		}
		s.environments.cutOff(id, conn)
		dl.Warnf("environment '%s': its event stream is down, trying again: %v", id, err)
		select {
		case <-ctx.Done():
			return
		case <-time.After(wait):
		}
		wait = min(2*wait, s.pace.last)
	}
}

// followStream holds one event stream and reads the machine's state under it:
// as it opens, at every change the machine tells of, and at every heartbeat,
// since a checkout or claude's trust in one can change with nothing said. one
// read is under way at a time, and whatever asks for another meanwhile is
// answered by a single one after it: a change, a heartbeat, or a page that
// waits for a read begun after it asked (register.go). none is begun while a
// shutdown central sent is open (shutdown.go). it returns why the stream
// ended, errFinished where its last frame said the machine had shut down.
func (s *Server) followStream(ctx context.Context, id string, conn *quic.Conn, opened func()) error {
	ctx, cancel := context.WithCancel(ctx)
	defer cancel()
	dialer := websocket.Dialer{
		HandshakeTimeout: s.pace.answer,
		NetDialContext:   func(ctx context.Context, _, _ string) (net.Conn, error) { return link.Open(ctx, conn) },
	}
	socket, _, err := dialer.DialContext(ctx, "ws://environment/api/stream", nil)
	if err != nil {
		return fmt.Errorf("opening it: %w", err)
	}
	defer socket.Close()
	opened()
	s.environments.opened(id, conn)
	defer s.environments.lost(id, conn)

	frames, ended := make(chan *machineFrame), make(chan error, 1)
	go func() { ended <- readFrames(ctx, socket, s.pace.silence, frames) }()
	wake := s.environments.wakeOf(id, conn)

	type answer struct {
		report *server.StateView
		number int64
		err    error
	}
	answers := make(chan answer, 1)
	// reading is a read under way; again, that another is wanted after it;
	// overtaken, that the machine has told of a change since it began. retry
	// is set while a failed read waits to be tried again.
	var reading, again, overtaken, finished bool
	var retry <-chan time.Time
	wait := s.pace.first
	read := func() {
		number, ok := s.environments.reading(id, conn)
		if !ok {
			return
		}
		reading, again, overtaken = true, false, false
		go func() {
			report, err := s.readReport(ctx, id, conn)
			answers <- answer{report, number, err}
		}()
	}
	refresh := func() {
		if reading {
			again = true
		} else if retry == nil {
			read()
		}
	}
	read()
	for {
		select {
		case <-ctx.Done():
			return ctx.Err()
		case err := <-ended:
			// the machine's stream closes going away when its subscription
			// ends. after its last word, only that is the end of the stream.
			if finished && websocket.IsCloseError(err, websocket.CloseGoingAway) {
				return errFinished
			}
			return err
		case <-wake:
			refresh()
		case frame := <-frames:
			// nothing the service says follows its last word; a heartbeat
			// the stream sends may.
			finished = finished || frame.ShutdownFinished
			switch {
			case frame.StateChanged:
				overtaken = true
				refresh()
			case !frame.Heartbeat.IsZero():
				refresh()
			default:
				s.environments.relay(id, conn, frame.Update)
			}
		case got := <-answers:
			reading = false
			if got.err != nil {
				dl.Warnf("environment '%s': its state could not be read, trying again: %v", id, got.err)
				s.environments.lost(id, conn)
				retry = time.After(wait)
				wait = min(2*wait, s.pace.last)
				continue
			}
			wait = s.pace.first
			s.environments.reported(id, conn, got.report, overtaken, got.number)
			if again {
				read()
			}
		case <-retry:
			retry = nil
			read()
		}
	}
}

// readFrames passes on what the machine says until it stops saying anything.
func readFrames(ctx context.Context, socket *websocket.Conn, silence time.Duration, frames chan<- *machineFrame) error {
	for {
		socket.SetReadDeadline(time.Now().Add(silence))
		_, data, err := socket.ReadMessage()
		if err != nil {
			return err
		}
		frame := &machineFrame{}
		if err := dd.BindJSON(frame, data); err != nil {
			return fmt.Errorf("reading a frame: %w", err)
		}
		select {
		case frames <- frame:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}

// readReport reads a machine's whole state, with its ids made central's.
func (s *Server) readReport(ctx context.Context, id string, conn *quic.Conn) (*server.StateView, error) {
	ctx, cancel := context.WithTimeout(ctx, s.pace.answer)
	defer cancel()
	resp, err := get(ctx, conn, "/api/state", nil)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("it answered '%s'", resp.Status)
	}
	report := &server.StateView{}
	if err := dd.BindJSON(report, body); err != nil {
		return nil, err
	}
	if report.Shutdown == nil {
		return nil, errors.New("it answered with something else")
	}
	qualifyReport(id, report)
	return report, nil
}

// get makes one read of a machine, with nothing in it but what is given here.
// a redirect is an answer like any other, and is not followed.
func get(ctx context.Context, conn *quic.Conn, path string, query url.Values) (*http.Response, error) {
	at := url.URL{Scheme: "http", Host: "environment", Path: path, RawQuery: query.Encode()}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, at.String(), nil)
	if err != nil {
		return nil, err
	}
	return link.Transport(conn).RoundTrip(req)
}
