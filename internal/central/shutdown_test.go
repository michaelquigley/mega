package central

import (
	"context"
	"io"
	"net/http"
	"slices"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// deadlines stands in for the time a shutdown central sent is given: each
// deadline asked for is kept, and passes only when the test says that much
// time has.
type deadlines struct {
	mu    sync.Mutex
	asked []time.Duration
	due   []func()
}

func (d *deadlines) afterFunc(after time.Duration, f func()) func() bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	i := len(d.due)
	d.asked, d.due = append(d.asked, after), append(d.due, f)
	return func() bool {
		d.mu.Lock()
		defer d.mu.Unlock()
		pending := d.due[i] != nil
		d.due[i] = nil
		return pending
	}
}

// reach is elapsed gone by since each deadline was asked for.
func (d *deadlines) reach(elapsed time.Duration) {
	d.mu.Lock()
	var due []func()
	for i, f := range d.due {
		if f != nil && d.asked[i] <= elapsed {
			due, d.due[i] = append(due, f), nil
		}
	}
	d.mu.Unlock()
	for _, f := range due {
		f()
	}
}

// keepsTime has central give a shutdown what it would, on the test's clock.
func (h *hub) keepsTime() *deadlines {
	d := &deadlines{}
	h.server.afterFunc, h.server.pace.halt = d.afterFunc, defaultPace.halt
	return d
}

// armedAt is a gate's armed_at as a machine's report gives it.
const armedAt = "2026-12-18T10:00:00.123456789-05:00"

// shutDownLater asks central to shut a machine down, as a page does, from a
// view, for the gate armed at.
func (h *hub) shutDownLater(id, view, at string) <-chan answer {
	h.t.Helper()
	body, err := dd.UnbindJSON(&shutdownRequest{ArmedAt: at})
	if err != nil {
		h.t.Fatal(err)
	}
	return h.actLater("POST", "/api/environments/"+id+"/shutdown", string(body), view)
}

// notYet is an action central has not answered.
func (h *hub) notYet(done <-chan answer, what string) {
	h.t.Helper()
	select {
	case a := <-done:
		h.t.Fatalf("%s, central answered %d %s", what, a.status, a.raw)
	case <-time.After(50 * time.Millisecond):
	}
}

// halting is a machine whose event stream and state the test decides, as
// joinRecorder's, and whose answer to a shutdown waits for replies: a
// status, or 0 to lose the answer. what each shutdown carried is sent on
// carried.
type halting struct {
	*feed
	rec     *recorder
	m       *joined
	id      string
	replies chan int
	carried chan string
}

func (h *hub) joinHalting(name string) *halting {
	h.t.Helper()
	m := &halting{rec: &recorder{}, replies: make(chan int, 1), carried: make(chan string, 4)}
	m.feed = &feed{t: h.t, next: m.rec, state: gives(reporting(saying{"c0", "idle", ""}))}
	m.rec.answers(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/api/shutdown" {
			w.WriteHeader(http.StatusAccepted)
			return
		}
		body, _ := io.ReadAll(r.Body)
		m.carried <- string(body)
		status := <-m.replies
		if status == 0 {
			panic(http.ErrAbortHandler)
		}
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(status)
		if status != http.StatusAccepted {
			io.WriteString(w, `{"code":"conflict","message":"not every agent is idle yet"}`)
		}
	})
	m.m = h.joinServing(name, m.feed)
	m.id = m.m.enrolled.Environment
	return m
}

// shutdowns is how many shutdowns reached the machine.
func (m *halting) shutdowns() int {
	m.rec.mu.Lock()
	defer m.rec.mu.Unlock()
	return len(slices.DeleteFunc(slices.Clone(m.rec.asked), func(asked string) bool { return asked != "POST /api/shutdown" }))
}

const lastWord = `{"shutdown_finished":true}`

func stopping(c combined) bool {
	e := c.Environments[0]
	return e.Stopping && !e.Live
}

// central confirms a shutdown only with the machine's acceptance and its last
// word on the stream that was open, followed by that stream's end, in either
// order. it ends the connection only once it has both, and the armed_at goes
// to the machine as it came.
func TestAShutdownIsConfirmedOnlyWithBoth(t *testing.T) {
	for _, order := range []string{"accepted first", "finished first"} {
		t.Run(order, func(t *testing.T) {
			h := newHub(t, testStore(t))
			m := h.joinHalting("fortyfive")
			c := h.until("live", isLive(1))
			conn := h.conn(m.id)
			tab := h.open(h.browser)
			done := h.shutDownLater(m.id, viewOf(c, 0), armedAt)
			carried := &shutdownRequest{}
			if got := <-m.carried; dd.BindJSON(carried, []byte(got)) != nil || carried.ArmedAt != armedAt {
				t.Errorf("the machine was asked with %s", got)
			}
			if got := h.hears(tab, "the withdrawal", withdrawal); got.Owner != m.id || got.Generation != 2 {
				t.Errorf("the withdrawal is %+v", got)
			}
			h.until("stopping", stopping)
			m.m.StopRedial() // as the machine's stop begins
			if order == "accepted first" {
				m.replies <- http.StatusAccepted
				h.notYet(done, "with the acceptance alone")
				m.says(lastWord)
				m.says(heartbeat) // the stream's own, which may follow
				m.ends()
			} else {
				m.says(lastWord)
				m.ends()
				h.notYet(done, "with the last word alone")
				if conn.Context().Err() != nil {
					t.Fatal("central ended the connection before it had the answer")
				}
				m.replies <- http.StatusAccepted
			}
			if a := h.settled(done); a.status != http.StatusOK {
				t.Errorf("the shutdown: %d %s", a.status, a.raw)
			}
			over(t, "the machine's connection", conn)
			h.until("offline", func(c combined) bool { e := c.Environments[0]; return !e.Connected && !e.Live && !e.Stopping })
			if _, streams := m.counts(); streams != 1 {
				t.Errorf("%d event streams were opened", streams)
			}
			if n := m.shutdowns(); n != 1 {
				t.Errorf("the machine was asked to shut down %d times", n)
			}
		})
	}
}

// without both, the outcome is unknown, and central gets the machine back as
// after any break. nothing is asked again.
func TestAShutdownNotHeardToFinishIsUnknown(t *testing.T) {
	for _, tc := range []struct {
		name  string
		after func(*hub, *halting, *deadlines)
		// recovers is the machine live again after, as it is when its
		// connection stays.
		recovers bool
	}{
		{"the last word lost", func(_ *hub, m *halting, _ *deadlines) {
			m.replies <- http.StatusAccepted
			m.cut()
		}, true},
		{"the stream broken after the last word", func(_ *hub, m *halting, _ *deadlines) {
			m.replies <- http.StatusAccepted
			m.says(lastWord)
			m.cut()
		}, true},
		{"the answer lost", func(_ *hub, m *halting, _ *deadlines) {
			m.replies <- 0
		}, true},
		{"no last word in time", func(h *hub, m *halting, d *deadlines) {
			m.replies <- http.StatusAccepted
			d.reach(service.ReleaseTimeout + service.ShutdownTimeout)
		}, true},
		{"the connection lost", func(_ *hub, m *halting, _ *deadlines) {
			m.replies <- http.StatusAccepted
			m.m.Close()
		}, false},
	} {
		t.Run(tc.name, func(t *testing.T) {
			h := newHub(t, testStore(t))
			d := h.keepsTime()
			m := h.joinHalting("fortyfive")
			c := h.until("live", isLive(1))
			done := h.shutDownLater(m.id, viewOf(c, 0), armedAt)
			<-m.carried
			h.until("stopping", stopping)
			tc.after(h, m, d)
			if a := h.settled(done); a.status != http.StatusBadGateway || a.body.Code != codeUnknown {
				t.Errorf("the shutdown: %d %s", a.status, a.raw)
			}
			if tc.recovers {
				h.until("live again", func(c combined) bool { e := c.Environments[0]; return e.Live && !e.Stopping })
			} else {
				h.until("offline", func(c combined) bool { e := c.Environments[0]; return !e.Connected && !e.Stopping })
			}
			if n := m.shutdowns(); n != 1 {
				t.Errorf("the machine was asked to shut down %d times", n)
			}
			if !slices.Equal(d.asked, []time.Duration{service.ReleaseTimeout + service.ShutdownTimeout}) {
				t.Errorf("central gave the shutdown %v", d.asked)
			}
		})
	}
}

// a machine that refuses a shutdown is live again only from a report read
// after the refusal: not from a read that was under way as it was sent, and
// no read begins while it is out.
func TestARefusedShutdownWaitsForAFreshReport(t *testing.T) {
	h := newHub(t, testStore(t))
	m := h.joinHalting("fortyfive")
	c := h.until("live", isLive(1))
	reads := m.holds()
	m.says(heartbeat)
	before := m.next1(reads)
	done := h.shutDownLater(m.id, viewOf(c, 0), armedAt)
	<-m.carried
	h.until("stopping", stopping)
	// a heartbeat, and no notice of a change, which would make the read
	// under way stale by itself.
	m.says(heartbeat)
	select {
	case <-reads:
		t.Fatal("central read the state while the shutdown was out")
	case <-time.After(50 * time.Millisecond):
	}
	m.replies <- http.StatusConflict
	if a := h.settled(done); a.status != http.StatusConflict || a.body.Code != "conflict" {
		t.Errorf("the refusal: %d %s", a.status, a.raw)
	}
	before.answer <- reporting(saying{"c0", "idle", ""})
	fresh := m.next1(reads)
	if got := h.combined(); got.Environments[0].Live || got.Environments[0].Stopping {
		t.Errorf("before a fresh report the machine is %+v", got.Environments[0])
	}
	fresh.answer <- reporting(saying{"c0", "idle", ""})
	h.until("live from the fresh report", isLive(2))
	if a := h.act("POST", "/api/conversations/"+m.id+".c0/prompt", `{"text":"hi"}`, viewOf(c, 0)); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("from the view the shutdown was asked from: %d %s", a.status, a.raw)
	}
}

// the machine accepts at once and takes long over releasing its runtimes,
// longer than the ten seconds it allows itself after that. a read under way
// as the shutdown went comes back unavailable before the machine's last
// word. central keeps waiting, sends nothing more, reads nothing more,
// keeps to the stream that was open, and confirms once it ends.
func TestAnUnavailableReadDecidesNothing(t *testing.T) {
	h := newHub(t, testStore(t))
	d := h.keepsTime()
	m := h.joinHalting("fortyfive")
	c := h.until("live", isLive(1))
	arrived := make(chan chan struct{}, 4)
	m.answers(func(w http.ResponseWriter, _ *http.Request) {
		release := make(chan struct{})
		arrived <- release
		<-release
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusServiceUnavailable)
		io.WriteString(w, `{"code":"unavailable","message":"the service is shutting down"}`)
	})
	m.says(heartbeat)
	held := <-arrived
	done := h.shutDownLater(m.id, viewOf(c, 0), armedAt)
	<-m.carried
	m.replies <- http.StatusAccepted
	h.until("stopping", stopping)
	d.reach(service.ShutdownTimeout)
	h.notYet(done, "ten seconds in")
	close(held)
	reads, streams := m.counts()
	m.says(heartbeat)
	m.says(notice)
	h.notYet(done, "after the unavailable read")
	if got := h.combined(); !stopping(got) {
		t.Errorf("after the unavailable read the machine is %+v", got.Environments[0])
	}
	if a := h.act("POST", "/api/conversations/"+m.id+".c0/prompt", `{"text":"hi"}`, viewOf(c, 0)); a.status/100 == 2 {
		t.Errorf("a prompt during the shutdown: %d %s", a.status, a.raw)
	}
	if got := h.combined(); got.Environments[0].Live {
		t.Fatal("the machine is live during its shutdown")
	}
	if a := h.act("POST", "/api/conversations/"+m.id+".c0/prompt", `{"text":"hi"}`, viewOf(h.combined(), 0)); a.status/100 == 2 {
		t.Errorf("a prompt from the view during the shutdown: %d %s", a.status, a.raw)
	}
	if again, opened := m.counts(); again != reads || opened != streams || streams != 1 {
		t.Errorf("reads %d then %d, streams %d then %d", reads, again, streams, opened)
	}
	d.reach(15 * time.Second)
	h.notYet(done, "fifteen seconds in")
	m.says(lastWord)
	m.ends()
	if a := h.settled(done); a.status != http.StatusOK {
		t.Errorf("the shutdown: %d %s", a.status, a.raw)
	}
	if n := m.rec.count(); n != 1 {
		t.Errorf("the machine was asked %d actions", n)
	}
}

// a command that reaches the moment of its first byte just after a shutdown
// has gone is not sent.
func TestNewWorkAfterTheShutdownGoesNowhere(t *testing.T) {
	h := newHub(t, testStore(t))
	m := h.joinHalting("fortyfive")
	c := h.until("live", isLive(1))
	var first atomic.Bool
	entered, release := make(chan struct{}), make(chan struct{})
	h.server.deciding = func() {
		if first.CompareAndSwap(false, true) {
			close(entered)
			<-release
		}
	}
	prompt := h.actLater("POST", "/api/conversations/"+m.id+".c0/prompt", `{"text":"hi"}`, viewOf(c, 0))
	<-entered
	done := h.shutDownLater(m.id, viewOf(c, 0), armedAt)
	<-m.carried
	close(release)
	if a := h.settled(prompt); a.status/100 == 2 || a.body.Code == codeUnknown {
		t.Errorf("the prompt: %d %s", a.status, a.raw)
	}
	m.replies <- http.StatusConflict
	h.settled(done)
	m.rec.mu.Lock()
	defer m.rec.mu.Unlock()
	if !slices.Equal(m.rec.asked, []string{"POST /api/shutdown"}) {
		t.Errorf("the machine was asked %v", m.rec.asked)
	}
}

// the gate is cancelled and armed again on the machine, on the same stream,
// while the confirmation of the first is on its way. the machine refuses the
// old one and its new gate stays armed.
func TestAConfirmationOfAnEarlierGateIsRefused(t *testing.T) {
	h := newHub(t, testStore(t))
	s := newStation(t, t.TempDir())
	arrived, release := make(chan struct{}), make(chan struct{})
	s.join(h, "fortyfive", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path == "/api/shutdown" {
			close(arrived)
			<-release
		}
		s.api.ServeHTTP(w, r)
	}))
	c := h.until("live", isLive(1))
	if a := h.act("POST", "/api/environments/"+s.id+"/shutdown/arm", "", viewOf(c, 0)); a.status != http.StatusAccepted {
		t.Fatalf("arming: %d %s", a.status, a.raw)
	}
	c = h.until("armed and idle", func(c combined) bool {
		g := c.Environments[0].Shutdown
		return c.Environments[0].Live && g != nil && g.Armed && g.Idle
	})
	confirmed := c.Environments[0].Shutdown.ArmedAt
	done := h.shutDownLater(s.id, viewOf(c, 0), confirmed)
	<-arrived
	if err := s.svc.CancelShutdown(); err != nil {
		t.Fatal(err)
	}
	if err := s.svc.ArmShutdown(); err != nil {
		t.Fatal(err)
	}
	close(release)
	if a := h.settled(done); a.status != http.StatusConflict || a.body.Code != "conflict" {
		t.Errorf("the old confirmation: %d %s", a.status, a.raw)
	}
	select {
	case <-s.svc.ShutdownRequested():
		t.Fatal("the machine accepted a confirmation of an earlier gate")
	default:
	}
	after := h.until("live with the new gate", func(c combined) bool {
		g := c.Environments[0].Shutdown
		return c.Environments[0].Live && g.Armed && g.ArmedAt != confirmed
	})
	// withdrawn as the shutdown went, and live again in that generation.
	if after.Environments[0].Generation != 2 {
		t.Errorf("live again at generation %d", after.Environments[0].Generation)
	}
}

// the whole of it with real services: one machine shuts down from central
// while it releases a runtime that takes its time, the other is worked
// through central meanwhile, and the stopped one comes back as itself with
// a new generation, which the old view does not reach.
func TestOneMachineShutsDownFromCentral(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one, two := newStation(t, checkout), newStation(t, checkout)
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	rt := one.start(t, talking)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	rt.HoldOnClose()
	c := h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	if a := h.act("POST", "/api/environments/"+one.id+"/shutdown/arm", "", viewOf(c, 0)); a.status != http.StatusAccepted {
		t.Fatalf("arming: %d %s", a.status, a.raw)
	}
	c = h.until("armed and idle", func(c combined) bool {
		g := c.Environments[0].Shutdown
		return c.Environments[0].Live && g != nil && g.Armed && g.Idle
	})
	if g := c.Environments[1].Shutdown; g.Armed {
		t.Fatal("the other machine's gate was armed")
	}

	// the machine's own stop, as serve and the daemon run it (startup.go),
	// with the release left to the test.
	finished := make(chan time.Duration, 1)
	go func() {
		<-one.svc.ShutdownRequested()
		one.StopRedial()
		one.svc.Shutdown(context.Background())
		one.svc.Close()
		deadline, cancel := context.WithTimeout(context.Background(), linktest.Wait)
		defer cancel()
		began := time.Now()
		one.Finish(deadline)
		finished <- time.Since(began)
	}()
	conn := h.conn(one.id)
	done := h.shutDownLater(one.id, viewOf(c, 0), c.Environments[0].Shutdown.ArmedAt)
	h.until("stopping", func(c combined) bool { return c.Environments[0].Stopping })
	h.notYet(done, "while a runtime is released")

	if a := h.act("POST", "/api/conversations/"+two.id+"."+talking+"/start", "", viewOf(c, 1)); a.status != http.StatusAccepted {
		t.Errorf("the other machine, meanwhile: %d %s", a.status, a.raw)
	}
	if a := h.act("POST", "/api/conversations/"+one.id+"."+asking+"/start", "", viewOf(c, 0)); a.status/100 == 2 {
		t.Errorf("the stopping machine, meanwhile: %d %s", a.status, a.raw)
	}
	rt.Exit(nil)
	if a := h.settled(done); a.status != http.StatusOK {
		t.Fatalf("the shutdown: %d %s", a.status, a.raw)
	}
	select {
	case took := <-finished:
		if took > time.Second {
			t.Errorf("the machine waited %s for central to end the connection", took)
		}
	case <-time.After(linktest.Wait):
		t.Fatal("the machine's stop never finished")
	}
	over(t, "the connection", conn)
	h.until("offline, the other live", func(c combined) bool {
		return !c.Environments[0].Connected && !c.Environments[0].Stopping && c.Environments[1].Live
	})
	time.Sleep(50 * time.Millisecond)
	if got := h.combined(); got.Environments[0].Connected {
		t.Error("the stopped machine connected again")
	}

	// started again: the same enrollment, a service of its own.
	again := newStation(t, checkout)
	h.start(one.enrolled, again.api)
	back := h.until("back", func(c combined) bool { return c.Environments[0].Live })
	if back.Environments[0].Generation <= c.Environments[0].Generation || back.Environments[0].Shutdown.Armed {
		t.Errorf("back as %+v", back.Environments[0])
	}
	if a := h.act("POST", "/api/conversations/"+one.id+"."+asking+"/start", "", viewOf(c, 0)); a.status != http.StatusConflict || a.body.Code != codeStale {
		t.Errorf("from the view before the shutdown: %d %s", a.status, a.raw)
	}
}

// a shutdown central sends is given all a machine's stop allows: the release
// of its runtimes, and then what it allows for saying so.
func TestAShutdownIsGivenAllTheStopAllows(t *testing.T) {
	if want := 40 * time.Second; defaultPace.halt != want || service.ReleaseTimeout+service.ShutdownTimeout != want {
		t.Errorf("a shutdown is given %s", defaultPace.halt)
	}
}
