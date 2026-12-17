package server

import (
	"context"
	"errors"
	"io"
	"net"
	"net/http"
	"slices"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/model"
)

// the tests here carry the existing HTTP and WebSocket surface over one QUIC
// connection, from an environment that dials to a central that makes the
// requests, and hold parts of it blocked while the rest must go on.

// wide is more than one stream takes unread, and any response in these tests
// that is written in one piece this long is the history under test.
const wide = 1 << 20

// linked is a fixture whose service is an environment, reached from central.
type linked struct {
	*fixture
	handler http.Handler
	central *linktest.Central

	// the connection in use: each end, and the environment's server on it.
	environmentEnd, centralEnd *quic.Conn
	server                     *http.Server
	served                     chan error

	connections int
	opened      atomic.Int64 // streams the environment accepted
	closed      atomic.Int64 // and those its server has closed
	active      atomic.Int64 // requests its handlers have not returned from
	wide        chan *wideWrite

	mu       sync.Mutex
	arrivals map[string]int // commands, by method and path
}

func startLinked(t *testing.T, onScan func(string, int64)) *linked {
	t.Helper()
	f, srv := build(t, onScan)
	l := &linked{fixture: f, central: linktest.Listen(t), wide: make(chan *wideWrite, 8), arrivals: make(map[string]int)}
	api := srv.LinkHandler()
	l.handler = http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		l.active.Add(1)
		defer l.active.Add(-1)
		if r.Method != http.MethodGet {
			l.mu.Lock()
			l.arrivals[r.Method+" "+r.URL.Path]++
			l.mu.Unlock()
		}
		api.ServeHTTP(w, r)
	})
	f.url = "http://environment"
	t.Cleanup(func() {
		f.svc.Close()
		l.server.Close()
	})
	l.connect(t)
	return l
}

// connect has the environment dial central and serve what central opens.
func (l *linked) connect(t *testing.T) {
	t.Helper()
	l.environmentEnd, l.centralEnd = l.central.Connect(t)
	l.connections++
	server, served := &http.Server{Handler: l.handler}, make(chan error, 1)
	streams := &watchedListener{Listener: link.Streams(l.environmentEnd), l: l}
	go func() { served <- server.Serve(streams) }()
	l.server, l.served = server, served
	conn := l.centralEnd
	l.client = &http.Client{Transport: link.Transport(conn)}
	l.dialer = &websocket.Dialer{NetDialContext: func(ctx context.Context, _, _ string) (net.Conn, error) { return link.Open(ctx, conn) }}
}

func (l *linked) arrived(command string) int {
	l.mu.Lock()
	defer l.mu.Unlock()
	return l.arrivals[command]
}

// settled waits for every handler to return and every stream to be closed
// but open of them, the event streams a test still holds.
func (l *linked) settled(t *testing.T, open int64) {
	t.Helper()
	waitUntil(t, func() bool { return l.active.Load() == open && l.opened.Load()-l.closed.Load() == open })
}

// watchedListener counts the environment's streams and reports each wide write.
type watchedListener struct {
	net.Listener
	l *linked
}

func (w *watchedListener) Accept() (net.Conn, error) {
	conn, err := w.Listener.Accept()
	if err != nil {
		return nil, err
	}
	w.l.opened.Add(1)
	return &watchedConn{Conn: conn, l: w.l}, nil
}

type watchedConn struct {
	net.Conn
	l    *linked
	once sync.Once
}

type wideWrite struct {
	returned chan struct{}
	err      error
}

func (c *watchedConn) Write(p []byte) (int, error) {
	if len(p) < wide {
		return c.Conn.Write(p)
	}
	write := &wideWrite{returned: make(chan struct{})}
	c.l.wide <- write
	n, err := c.Conn.Write(p)
	write.err = err
	close(write.returned)
	return n, err
}

func (c *watchedConn) Close() error {
	c.once.Do(func() { c.l.closed.Add(1) })
	return c.Conn.Close()
}

// scanGate stops one conversation's next history read at its first event.
type scanGate struct {
	mu   sync.Mutex
	held *heldScan
}

type heldScan struct {
	id      string
	reached chan struct{}
	release func()
	open    chan struct{}
}

func (g *scanGate) onScan(id string, _ int64) {
	g.mu.Lock()
	held := g.held
	if held == nil || held.id != id {
		g.mu.Unlock()
		return
	}
	g.held = nil
	g.mu.Unlock()
	close(held.reached)
	<-held.open
}

// hold arms the gate. the read is let go at the test's end if not before.
func (g *scanGate) hold(t *testing.T, id string) *heldScan {
	open := make(chan struct{})
	held := &heldScan{id: id, reached: make(chan struct{}), open: open, release: sync.OnceFunc(func() { close(open) })}
	t.Cleanup(held.release)
	g.mu.Lock()
	g.held = held
	g.mu.Unlock()
	return held
}

// within runs fn, which must not take longer than a link test waits.
func within(t *testing.T, what string, fn func()) {
	t.Helper()
	done := make(chan struct{})
	go func() { defer close(done); fn() }()
	await(t, what, done)
}

func await(t *testing.T, what string, done <-chan struct{}) {
	t.Helper()
	select {
	case <-done:
	case <-time.After(linktest.Wait):
		t.Fatalf("timed out waiting for %s", what)
	}
}

func returned(done <-chan struct{}) bool {
	select {
	case <-done:
		return true
	default:
		return false
	}
}

// awaitText reads the stream until an event with text arrives.
func awaitText(t *testing.T, conn *websocket.Conn, text string) {
	t.Helper()
	conn.SetReadDeadline(time.Now().Add(linktest.Wait))
	for {
		var frame map[string]any
		if err := conn.ReadJSON(&frame); err != nil {
			t.Fatalf("waiting for %q on the stream: %v", text, err)
		}
		if ev, ok := frame["event"].(map[string]any); ok && ev["text"] == text {
			return
		}
	}
}

func say(rt *harnesstest.Runtime, text string) {
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: text})
}

func spoken(evs []map[string]any) []string {
	var out []string
	for _, ev := range evs {
		if ev["kind"] == "assistant" {
			out = append(out, ev["text"].(string))
		}
	}
	return out
}

func lastSeq(evs []map[string]any) int { return int(evs[len(evs)-1]["seq"].(float64)) }

// answer allows a pending request and requires the service's acceptance.
func (f *fixture) answer(t *testing.T, id, request string) {
	t.Helper()
	status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/answer", jsonBody(map[string]string{"request_id": request, "decision": "allow"}))
	if status != http.StatusAccepted {
		t.Fatalf("answer: %d %v", status, body)
	}
}

// startTwo registers the fixture checkout and starts two conversations in it.
func (f *fixture) startTwo(t *testing.T) (string, *harnesstest.Runtime, string, *harnesstest.Runtime) {
	t.Helper()
	status, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("create project: %d %v", status, project)
	}
	first, firstRuntime := f.launch(t, project["id"].(string), "first")
	second, secondRuntime := f.launch(t, project["id"].(string), "second")
	return first, firstRuntime, second, secondRuntime
}

// how much a download reads before it stops: too little for quic-go to raise
// the stream's window, or enough, at speed, that it does.
const early, late = 64 << 10, 4 << 20

// fill records a history far longer than stall reads and a stream then takes
// unread, and returns how many replies it holds.
func fill(rt *harnesstest.Runtime) int {
	const replies, each = 64, 256 << 10
	for range replies {
		say(rt, strings.Repeat("x", each))
	}
	return replies
}

// stall asks for a whole history, reads that much of it and reads no more. it
// returns once the environment has sent all it may, with its write of the
// rest blocked.
func (l *linked) stall(t *testing.T, ctx context.Context, id string, read uint64) (*http.Response, *wideWrite) {
	t.Helper()
	before := l.centralEnd.ConnectionStats().BytesReceived
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, l.url+"/api/conversations/"+id+"/events?since=0", nil)
	if err != nil {
		t.Fatal(err)
	}
	resp, err := l.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { resp.Body.Close() })
	if _, err := io.ReadFull(resp.Body, make([]byte, read)); err != nil {
		t.Fatal(err)
	}
	var write *wideWrite
	select {
	case write = <-l.wide:
	case <-time.After(linktest.Wait):
		t.Fatal("the environment never wrote the history")
	}
	// nothing more arrives once the stream, or the connection, is full.
	last := uint64(0)
	waitUntil(t, func() bool {
		now := l.centralEnd.ConnectionStats().BytesReceived - before
		full := now == last && now > read
		last = now
		if !full {
			time.Sleep(50 * time.Millisecond)
		}
		return full
	})
	if returned(write.returned) {
		t.Fatalf("the history was written whole with nobody reading it: %v", write.err)
	}
	return resp, write
}

// a history read stopped in the log, before a byte of its response, holds up
// nothing: not an event in that same conversation, a state read, or an answer
// in another. the read then returns the history as it stood when it began.
func TestAHeldHistoryReadHoldsUpNothing(t *testing.T) {
	for _, transport := range []string{"tcp", "link"} {
		t.Run(transport, func(t *testing.T) {
			gate := &scanGate{}
			var f *fixture
			var l *linked
			if transport == "link" {
				l = startLinked(t, gate.onScan)
				f = l.fixture
			} else {
				var srv *Server
				f, srv = build(t, gate.onScan)
				f.listen(t, srv)
			}
			stream := dialStream(t, f)
			reading, readingRuntime, asking, askingRuntime := f.startTwo(t)
			say(readingRuntime, "before")
			request := askingRuntime.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})

			held := gate.hold(t, reading)
			var history []map[string]any
			read := make(chan struct{})
			go func() { defer close(read); history = f.events(t, reading, 0) }()
			await(t, "the read to reach the log", held.reached)

			within(t, "an event in the conversation being read", func() { say(readingRuntime, "during") })
			awaitText(t, stream, "during")
			within(t, "a state read and an answer", func() {
				if pending := pendingIDs(f.conversation(t, asking)); !slices.Equal(pending, []string{request}) {
					t.Errorf("pending = %v, want %s", pending, request)
				}
				f.answer(t, asking, request)
			})
			if n := len(askingRuntime.Deliveries()); n != 1 {
				t.Errorf("the answer reached the harness %d times", n)
			}
			if returned(read) {
				t.Fatal("the history read was not held")
			}

			held.release()
			await(t, "the history", read)
			if got := spoken(history); !slices.Equal(got, []string{"before"}) {
				t.Errorf("the held read returned %v, want the history when it began", got)
			}
			if got := spoken(f.events(t, reading, 0)); !slices.Equal(got, []string{"before", "during"}) {
				t.Errorf("the next read returned %v", got)
			}
			if l != nil {
				stream.Close()
				l.settled(t, 0)
				if l.connections != 1 || l.arrived("POST /api/conversations/"+asking+"/answer") != 1 {
					t.Errorf("%d connections, arrivals %v", l.connections, l.arrivals)
				}
			}
		})
	}
}

// two histories whose readers have stopped block their own streams and no
// other: a command is answered and an event arrives on the same connection
// meanwhile, whether the readers stop early or once their windows have grown.
// giving a read up frees the environment's writer of it alone.
func TestStalledDownloadsHoldUpNothing(t *testing.T) {
	for name, read := range map[string]uint64{"early": early, "late": late} {
		t.Run(name, func(t *testing.T) {
			l := startLinked(t, nil)
			reading, readingRuntime, asking, askingRuntime := l.startTwo(t)
			fill(readingRuntime)
			request := askingRuntime.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
			stream := dialStream(t, l.fixture)

			ctx, cancel := context.WithCancel(context.Background())
			defer cancel()
			resp, write := l.stall(t, ctx, reading, read)
			ctxSecond, cancelSecond := context.WithCancel(context.Background())
			defer cancelSecond()
			_, writeSecond := l.stall(t, ctxSecond, reading, read)

			within(t, "an answer", func() { l.answer(t, asking, request) })
			say(readingRuntime, "after the answer")
			awaitText(t, stream, "after the answer")
			if returned(write.returned) || returned(writeSecond.returned) {
				t.Fatalf("the writers were not both blocked throughout: %v, %v", write.err, writeSecond.err)
			}

			cancel()
			await(t, "the first blocked writer to exit", write.returned)
			if write.err == nil {
				t.Error("the abandoned history was written whole")
			}
			if _, err := io.Copy(io.Discard, resp.Body); !errors.Is(err, context.Canceled) {
				t.Errorf("reading on: %v, want the cancellation", err)
			}
			say(readingRuntime, "after the cancel")
			awaitText(t, stream, "after the cancel")
			if returned(writeSecond.returned) {
				t.Errorf("giving up one history ended the other: %v", writeSecond.err)
			}
			cancelSecond()
			await(t, "the second blocked writer to exit", writeSecond.returned)
			l.settled(t, 1)
			if l.connections != 1 || l.arrived("POST /api/conversations/"+asking+"/answer") != 1 || len(askingRuntime.Deliveries()) != 1 {
				t.Errorf("%d connections, arrivals %v, %d deliveries", l.connections, l.arrivals, len(askingRuntime.Deliveries()))
			}
		})
	}
}

// the event stream alone drops. its handler ends, another opens on the same
// connection, and a state read and the history since bring back the rest.
func TestTheEventStreamIsReplacedOnTheSameConnection(t *testing.T) {
	l := startLinked(t, nil)
	id, rt := l.startConversation(t)
	first := dialStream(t, l.fixture)
	say(rt, "before")
	awaitText(t, first, "before")
	seen := lastSeq(l.events(t, id, 0))

	first.Close()
	l.settled(t, 0)
	say(rt, "missed")

	second := dialStream(t, l.fixture)
	if seq := l.conversation(t, id)["last_seq"]; seq != float64(seen+1) {
		t.Errorf("state after the break: last seq %v, want %d", seq, seen+1)
	}
	if got := spoken(l.events(t, id, seen)); !slices.Equal(got, []string{"missed"}) {
		t.Errorf("recovered %v", got)
	}
	say(rt, "after")
	awaitText(t, second, "after")
	second.Close()
	l.settled(t, 0)
	if l.connections != 1 {
		t.Errorf("%d connections, want the one", l.connections)
	}
}

// the connection drops, from either end, with a read waiting in the log, a
// writer blocked on a reader that has stopped and the event stream idle.
// everything on both sides ends. the environment connects again and central
// recovers what it missed, once, and nothing sent before is sent again.
func TestADroppedConnectionEndsEverythingOnIt(t *testing.T) {
	for _, end := range []string{"central", "environment"} {
		t.Run(end, func(t *testing.T) {
			gate := &scanGate{}
			l := startLinked(t, gate.onScan)
			reading, readingRuntime, asking, askingRuntime := l.startTwo(t)
			replies := fill(readingRuntime)
			say(askingRuntime, "before")
			request := askingRuntime.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
			l.answer(t, asking, request)
			stillPending := askingRuntime.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
			seen := lastSeq(l.events(t, asking, 0))

			stream := dialStream(t, l.fixture)
			stream.SetReadDeadline(time.Time{})
			streamEnded := make(chan struct{})
			go func() {
				defer close(streamEnded)
				for {
					if _, _, err := stream.ReadMessage(); err != nil {
						return
					}
				}
			}()
			resp, write := l.stall(t, context.Background(), reading, early)
			held := gate.hold(t, asking)
			heldEnded := make(chan struct{})
			go func() {
				defer close(heldEnded)
				if late, err := l.client.Get(l.url + "/api/conversations/" + asking + "/events"); err == nil {
					late.Body.Close()
					t.Errorf("a held read answered over a dropped connection: %d", late.StatusCode)
				}
			}()
			await(t, "the read to reach the log", held.reached)

			dropped := l.centralEnd
			if end == "environment" {
				dropped = l.environmentEnd
			}
			dropped.CloseWithError(0, "")

			await(t, "the event stream's reader", streamEnded)
			await(t, "the read waiting for its response", heldEnded)
			await(t, "the blocked writer", write.returned)
			if _, err := io.Copy(io.Discard, resp.Body); err == nil {
				t.Error("the cut-off history ended as if it were whole")
			}
			select {
			case err := <-l.served:
				if err == nil || errors.Is(err, http.ErrServerClosed) {
					t.Errorf("the environment's server stopped with %v, want the connection's end", err)
				}
			case <-time.After(linktest.Wait):
				t.Fatal("the environment's server kept accepting")
			}
			held.release()
			l.settled(t, 0)

			answer := "/api/conversations/" + asking + "/answer"
			if resp, err := l.client.Post(l.url+answer, "application/json", strings.NewReader(jsonBody(map[string]string{"request_id": stillPending, "decision": "allow"}))); err == nil {
				resp.Body.Close()
				t.Errorf("a command over the dropped connection: %d", resp.StatusCode)
			}
			say(askingRuntime, "missed")

			l.connect(t)
			again := dialStream(t, l.fixture)
			if pending := pendingIDs(l.conversation(t, asking)); !slices.Equal(pending, []string{stillPending}) {
				t.Errorf("pending = %v, want %s", pending, stillPending)
			}
			if got := spoken(l.events(t, asking, seen)); !slices.Equal(got, []string{"missed"}) {
				t.Errorf("recovered %v", got)
			}
			if got := len(spoken(l.events(t, reading, 0))); got != replies {
				t.Errorf("the history read again has %d replies, want %d", got, replies)
			}
			<-l.wide
			say(askingRuntime, "after")
			awaitText(t, again, "after")
			again.Close()
			l.settled(t, 0)
			if l.connections != 2 || l.arrived("POST "+answer) != 1 || len(askingRuntime.Deliveries()) != 1 {
				t.Errorf("%d connections, arrivals %v, %d deliveries", l.connections, l.arrivals, len(askingRuntime.Deliveries()))
			}
		})
	}
}
