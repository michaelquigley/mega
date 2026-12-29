package central

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/gorilla/websocket"
	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/server"
)

// feed is a machine whose event stream and state reads the test decides.
type feed struct {
	t *testing.T
	// next answers what is not decided here: every other request, and a state
	// read where state is nil.
	next http.Handler

	mu      sync.Mutex
	state   http.HandlerFunc
	reads   int
	streams int
	socket  *websocket.Conn
	asked   []*http.Request
}

func (f *feed) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	f.mu.Lock()
	f.asked = append(f.asked, r)
	answer := f.next.ServeHTTP
	if r.URL.Path == "/api/state" {
		f.reads++
		if f.state != nil {
			answer = f.state
		}
	}
	f.mu.Unlock()
	if r.URL.Path != "/api/stream" {
		answer(w, r)
		return
	}
	conn, err := (&websocket.Upgrader{}).Upgrade(w, r, nil)
	if err != nil {
		return
	}
	defer conn.Close()
	f.mu.Lock()
	f.streams++
	f.socket = conn
	f.mu.Unlock()
	for {
		if _, _, err := conn.ReadMessage(); err != nil {
			return
		}
	}
}

// says sends a frame on the open event stream.
func (f *feed) says(frame string) {
	f.t.Helper()
	f.mu.Lock()
	defer f.mu.Unlock()
	if f.socket == nil {
		f.t.Fatal("the event stream is not open")
	}
	if err := f.socket.WriteMessage(websocket.TextMessage, []byte(frame)); err != nil {
		f.t.Fatal(err)
	}
}

const (
	heartbeat = `{"heartbeat":"2026-12-17T10:00:00Z"}`
	notice    = `{"state_changed":true}`
)

// cut ends the event stream and nothing else.
func (f *feed) cut() {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.socket.Close()
	f.socket = nil
}

// ends closes the event stream as the machine does when its subscription
// ends.
func (f *feed) ends() {
	f.mu.Lock()
	defer f.mu.Unlock()
	closing := websocket.FormatCloseMessage(websocket.CloseGoingAway, "")
	f.socket.WriteControl(websocket.CloseMessage, closing, time.Now().Add(time.Second))
	f.socket.Close()
	f.socket = nil
}

func (f *feed) answers(state http.HandlerFunc) {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.state = state
}

func (f *feed) counts() (reads, streams int) {
	f.mu.Lock()
	defer f.mu.Unlock()
	return f.reads, f.streams
}

// held is a state read that has arrived and waits for what to answer.
type held struct {
	r      *http.Request
	answer chan string
}

// holds makes every state read from now wait for the test.
func (f *feed) holds() <-chan *held {
	arrived := make(chan *held, 16)
	f.answers(func(w http.ResponseWriter, r *http.Request) {
		h := &held{r: r, answer: make(chan string, 1)}
		arrived <- h
		select {
		case body := <-h.answer:
			io.WriteString(w, body)
		case <-r.Context().Done():
		}
	})
	return arrived
}

func (f *feed) next1(arrived <-chan *held) *held {
	f.t.Helper()
	select {
	case h := <-arrived:
		return h
	case <-time.After(linktest.Wait):
		f.t.Fatal("no state read came")
		return nil
	}
}

func gives(body string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) { io.WriteString(w, body) }
}

// saying is a conversation as a machine reports it.
type saying struct{ id, attention, at string }

// reporting is a whole state with one project and these conversations in it.
func reporting(conversations ...saying) string {
	state := &server.StateView{}
	err := dd.BindJSON(state, []byte(`{
		"projects": [{"id": "a0", "name": "mega", "checkout": "/work/mega", "starred": true}],
		"needs_you": ["never-read"],
		"workspaces": [{"id": "b0", "name": "never read"}],
		"types": ["design"],
		"shutdown": {"blockers": [{"conversation_id": "c0", "project_id": "a0"}]}
	}`))
	for _, c := range conversations {
		conv := &server.ConversationView{ID: c.id, ProjectID: "a0", Title: c.id, Attention: c.attention}
		if c.at != "" && err == nil {
			conv.AttentionAt, err = time.Parse(time.RFC3339, c.at)
		}
		state.Conversations = append(state.Conversations, conv)
	}
	if err != nil {
		panic(err)
	}
	body, err := dd.UnbindJSON(state)
	if err != nil {
		panic(err)
	}
	return string(body)
}

// combined is central's state as a page reads it.
type combined struct {
	Run          string
	TimeZone     string `json:"time_zone"`
	Environments []struct {
		ID         string
		Name       string
		Connected  bool
		Live       bool
		Stopping   bool
		Generation int64
		ReportedAt string `json:"reported_at"`
		Types      []string
		Harnesses  []struct {
			Found bool
		}
		Shutdown *struct {
			Armed    bool
			ArmedAt  string `json:"armed_at"`
			Idle     bool
			Blockers []struct {
				ConversationID string `json:"conversation_id"`
				ProjectID      string `json:"project_id"`
			}
		}
	}
	Projects []struct {
		ID              string
		Owner           string
		Name            string
		Checkout        string
		Starred         bool
		Untrusted       bool
		CheckoutMissing string `json:"checkout_missing"`
		RangerProject   string `json:"ranger_project"`
		Suspension      string
	}
	Conversations []struct {
		ID        string
		ProjectID string `json:"project_id"`
		NativeID  string `json:"native_id"`
		Attention string
		// AttentionAt is as sent, empty where nothing was.
		AttentionAt string `json:"attention_at"`
		Pending     []struct{ ID string }
	}
	NeedsYou   []string `json:"needs_you"`
	Workspaces []shownWorkspace
}

// shownWorkspace is one of central's workspaces as a page reads it.
type shownWorkspace struct {
	ID          string
	Name        string
	ShowOutside bool `json:"show_outside"`
	Members     []struct {
		ProjectID string `json:"project_id"`
		Starred   bool
	}
}

// members is a workspace's members as "id" or "id*" for a starred one.
func (w shownWorkspace) members() []string {
	got := []string{}
	for _, m := range w.Members {
		got = append(got, m.ProjectID+map[bool]string{true: "*"}[m.Starred])
	}
	return got
}

func (h *hub) combined() combined {
	h.t.Helper()
	a := h.ask(h.browser, "GET", "/api/state", "", nil)
	var state combined
	if err := json.Unmarshal([]byte(a.raw), &state); err != nil || a.status != http.StatusOK {
		h.t.Fatalf("the state: %d %s", a.status, a.raw)
	}
	if state.Projects == nil || state.Conversations == nil || state.NeedsYou == nil || state.Workspaces == nil {
		h.t.Fatalf("a list is missing: %s", a.raw)
	}
	return state
}

// until waits for the combined state to be what the test wants.
func (h *hub) until(what string, want func(combined) bool) combined {
	h.t.Helper()
	var got combined
	for deadline := time.Now().Add(linktest.Wait); time.Now().Before(deadline); time.Sleep(2 * time.Millisecond) {
		if got = h.combined(); want(got) {
			return got
		}
	}
	h.t.Fatalf("%s: never so; the state is %+v", what, got)
	return got
}

// isLive is the only machine live, at a generation.
func isLive(generation int64) func(combined) bool {
	return func(c combined) bool { return c.Environments[0].Live && c.Environments[0].Generation == generation }
}

// frame is what a page hears of a machine.
type frame struct {
	Owner          string
	Generation     int64
	Withdrawn      bool
	StateChanged   bool   `json:"state_changed"`
	ConversationID string `json:"conversation_id"`
	Delta          string
	Event          *struct {
		Seq  int64
		Text string
	}
	ShutdownFinished bool `json:"shutdown_finished"`
}

// hears reads a page's stream to the first frame that passes.
func (h *hub) hears(tab *websocket.Conn, what string, want func(frame) bool) frame {
	h.t.Helper()
	tab.SetReadDeadline(time.Now().Add(linktest.Wait))
	for {
		var got frame
		if err := tab.ReadJSON(&got); err != nil {
			h.t.Fatalf("waiting to hear %s: %v", what, err)
		}
		if want(got) {
			return got
		}
	}
}

func ofDelta(text string) func(frame) bool {
	return func(f frame) bool { return f.Delta == text }
}

func withdrawal(f frame) bool { return f.Withdrawn }

// joinFeed is a machine live at generation 1, reporting state.
func (h *hub) joinFeed(name string, state http.HandlerFunc) (*feed, *joined) {
	h.t.Helper()
	f := &feed{t: h.t, next: http.NotFoundHandler(), state: state}
	return f, h.joinServing(name, f)
}

// the event stream drops and the connection stays. the machine is withdrawn at
// once with its report kept, the new stream has a generation of its own from
// its first frame, and a read from before the break can do nothing.
func TestALostEventStreamWithdrawsAMachine(t *testing.T) {
	h := newHub(t, testStore(t))
	f, m := h.joinFeed("fortyfive", gives(reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})))
	id := m.enrolled.Environment
	before := h.until("live", isLive(1))
	if want := []string{id + ".c0"}; !slices.Equal(before.NeedsYou, want) {
		t.Errorf("needs you: %v, want %v", before.NeedsYou, want)
	}
	conn := h.conn(id)
	tab := h.open(h.browser)
	f.says(`{"conversation_id":"c0","delta":"one"}`)
	if got := h.hears(tab, "a delta", ofDelta("one")); got.Owner != id || got.Generation != 1 || got.ConversationID != id+".c0" {
		t.Errorf("a delta arrives as %+v", got)
	}

	// a read is under way when the stream goes.
	reads := f.holds()
	f.says(heartbeat)
	old := f.next1(reads)
	f.cut()
	if got := h.hears(tab, "the withdrawal", withdrawal); got.Owner != id || got.Generation != 2 || !got.StateChanged {
		t.Errorf("the withdrawal is %+v", got)
	}
	recovery := f.next1(reads)
	old.answer <- reporting(saying{"late", "request", "2026-12-17T10:00:00Z"})
	f.says(`{"conversation_id":"c0","delta":"two"}`)
	if got := h.hears(tab, "a delta on the new stream", ofDelta("two")); got.Generation != 3 {
		t.Errorf("the first frame after the break is of generation %d, want 3", got.Generation)
	}
	during := h.combined()
	if e := during.Environments[0]; !e.Connected || e.Live || e.Generation != 3 || e.ReportedAt == "" {
		t.Errorf("recovering: %+v", e)
	}
	if len(during.Conversations) != 1 || during.Conversations[0].ID != id+".c0" || len(during.NeedsYou) != 0 {
		t.Errorf("recovering, the page has %+v, and needing the operator %v", during.Conversations, during.NeedsYou)
	}

	// nothing is asked of it meanwhile, though its connection is up.
	if a := h.ask(h.browser, "GET", "/api/environments/"+id+"/version", "", nil); a.status != http.StatusServiceUnavailable || a.body.Code != codeNotLive {
		t.Errorf("asked while recovering: %d %s", a.status, a.raw)
	}

	recovery.answer <- reporting(saying{"c1", "unread", "2026-12-17T10:00:00Z"})
	after := h.until("recovered", isLive(3))
	if want := []string{id + ".c1"}; !slices.Equal(after.NeedsYou, want) || len(after.Conversations) != 1 {
		t.Errorf("recovered: %v of %+v", after.NeedsYou, after.Conversations)
	}
	if _, streams := f.counts(); streams != 2 || h.conn(id) != conn {
		t.Errorf("%d streams; the connection is the same one: %v", streams, h.conn(id) == conn)
	}
}

// a read fails on a healthy stream. the machine is withdrawn and the stream
// stays, what it says meanwhile has the withdrawal's generation, and so does
// the report that brings the machine back. once live, it is not said again to
// have been withdrawn in that generation.
func TestAFailedReadWithdrawsAMachine(t *testing.T) {
	h := newHub(t, testStore(t))
	whole := reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})
	f, _ := h.joinFeed("fortyfive", gives(whole))
	h.until("live", isLive(1))
	tab := h.open(h.browser)
	for i, broken := range []http.HandlerFunc{
		func(w http.ResponseWriter, _ *http.Request) { http.Error(w, whole, http.StatusServiceUnavailable) },
		gives("{}"),
		gives("not json"),
	} {
		generation := int64(i + 2)
		f.answers(broken)
		f.says(notice)
		if got := h.hears(tab, "the withdrawal", withdrawal); got.Generation != generation {
			t.Errorf("failure %d: withdrawn at generation %d, want %d", i, got.Generation, generation)
		}
		if during := h.combined(); during.Environments[0].Live || len(during.NeedsYou) != 0 || len(during.Conversations) != 1 {
			t.Errorf("failure %d: %+v", i, during)
		}
		f.says(`{"conversation_id":"c0","delta":"meanwhile"}`)
		if got := h.hears(tab, "a delta meanwhile", ofDelta("meanwhile")); got.Generation != generation {
			t.Errorf("failure %d: a frame after it is of generation %d, want %d", i, got.Generation, generation)
		}
		f.answers(gives(whole))
		h.until("recovered", isLive(generation))
		f.says(`{"conversation_id":"c0","delta":"after"}`)
		h.hears(tab, "a delta once live", func(got frame) bool {
			if got.Withdrawn {
				t.Errorf("failure %d: withdrawn again in the generation it came back in", i)
			}
			return got.Delta == "after"
		})
	}
	if _, streams := f.counts(); streams != 1 {
		t.Errorf("%d event streams, want the one", streams)
	}
}

// half a state arrives and no more, with heartbeats all the while. the read is
// given up at its deadline, whatever has come of it, and the next one answers.
func TestAStalledReadIsGivenUp(t *testing.T) {
	h := newHub(t, testStore(t), func(h *hub) { h.pace.answer = 400 * time.Millisecond })
	whole := reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})
	f, _ := h.joinFeed("fortyfive", gives(whole))
	h.until("live", isLive(1))
	tab := h.open(h.browser)

	stalled, given := make(chan struct{}), make(chan struct{})
	f.answers(func(w http.ResponseWriter, r *http.Request) {
		f.answers(gives(whole))
		w.Header().Set("Content-Length", fmt.Sprint(len(whole)))
		io.WriteString(w, whole[:len(whole)/2])
		w.(http.Flusher).Flush()
		close(stalled)
		<-r.Context().Done()
		close(given)
	})
	f.says(notice)
	<-stalled
	began := time.Now()
	beating := true
	for beating {
		f.says(heartbeat)
		select {
		case <-given:
			beating = false
		case <-time.After(20 * time.Millisecond):
		}
		if time.Since(began) > linktest.Wait {
			t.Fatal("the stalled read was never given up")
		}
	}
	if got := h.hears(tab, "the withdrawal", withdrawal); got.Generation != 2 {
		t.Errorf("withdrawn at generation %d", got.Generation)
	}
	h.until("recovered", isLive(2))
	if _, streams := f.counts(); streams != 1 {
		t.Errorf("%d event streams, want the one", streams)
	}
}

// a request is answered at the machine while a report that still shows it is
// on its way. the machine is not live on that report, and is on the next,
// which a heartbeat does not hold up.
func TestASettledRequestDoesNotComeBack(t *testing.T) {
	h := newHub(t, testStore(t))
	f := &feed{t: t, next: http.NotFoundHandler()}
	reads := f.holds()
	h.joinServing("fortyfive", f)
	first := f.next1(reads)
	tab := h.open(h.browser)
	// once the delta has come through, so has what was said before it.
	passed := func(text string) {
		f.says(fmt.Sprintf(`{"conversation_id":"c0","delta":%q}`, text))
		h.hears(tab, text, func(got frame) bool {
			if got.StateChanged {
				t.Error("the page was told of a change before there was one to read")
			}
			return got.Delta == text
		})
	}
	f.says(notice)
	passed("answered")
	first.answer <- reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})
	second := f.next1(reads)
	if got := h.combined(); got.Environments[0].Live || got.Environments[0].ReportedAt != "" || len(got.Conversations) != 0 {
		t.Errorf("after the overtaken report: %+v", got)
	}
	f.says(heartbeat)
	passed("beat")
	second.answer <- reporting(saying{"c0", "idle", ""})
	if got := h.until("live", isLive(1)); len(got.NeedsYou) != 0 {
		t.Errorf("needs you: %v", got.NeedsYou)
	}
}

// whatever asks for a state read while one is under way gets a single one
// after it, however many ask and however many pages are open.
func TestOneReadFollowsAnother(t *testing.T) {
	h := newHub(t, testStore(t))
	f, _ := h.joinFeed("fortyfive", gives(reporting()))
	h.until("live", isLive(1))
	one, two := h.open(h.browser), h.open(h.browser)
	before, _ := f.counts()
	reads := f.holds()
	f.says(heartbeat)
	first := f.next1(reads)
	for range 3 {
		f.says(heartbeat)
	}
	f.says(notice)
	f.says(`{"conversation_id":"c0","delta":"all said"}`)
	for _, tab := range []*websocket.Conn{one, two} {
		h.hears(tab, "the delta", ofDelta("all said"))
	}
	first.answer <- reporting(saying{"c0", "idle", ""})
	second := f.next1(reads)
	second.answer <- reporting(saying{"c0", "unread", "2026-12-17T10:00:00Z"})
	h.until("the second read shown", func(c combined) bool { return len(c.NeedsYou) == 1 })
	// nothing else is asked for, so nothing else is read.
	time.Sleep(50 * time.Millisecond)
	if after, streams := f.counts(); after != before+2 || streams != 1 {
		t.Errorf("%d reads over %d streams, want 2 over 1", after-before, streams)
	}
}

// a stream that says nothing for too long is replaced.
func TestASilentStreamIsReplaced(t *testing.T) {
	h := newHub(t, testStore(t), func(h *hub) { h.pace.silence = 200 * time.Millisecond })
	tab := h.open(h.browser)
	h.joinFeed("fortyfive", gives(reporting()))
	if got := h.hears(tab, "the withdrawal", withdrawal); got.Generation != 2 {
		t.Errorf("withdrawn at generation %d", got.Generation)
	}
	h.until("live again", func(c combined) bool { return c.Environments[0].Live && c.Environments[0].Generation >= 3 })
}

// a machine revoked while its state is being read is gone, and that read
// brings none of it back. another machine is as it was throughout.
func TestRevokingDuringARead(t *testing.T) {
	h := newHub(t, testStore(t))
	f, m := h.joinFeed("fortyfive", gives(reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})))
	_, other := h.joinFeed("twentytwo", gives(reporting(saying{"c0", "request", "2026-12-17T11:00:00Z"})))
	h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	reads := f.holds()
	f.says(heartbeat)
	read := f.next1(reads)
	if a := h.ask(h.browser, "DELETE", "/api/environments/"+m.enrolled.Environment, "", nil); a.status != http.StatusNoContent {
		t.Fatalf("revoking: %d %s", a.status, a.raw)
	}
	read.answer <- reporting(saying{"c0", "request", "2026-12-17T10:00:00Z"})
	<-read.r.Context().Done()
	got := h.combined()
	if len(got.Environments) != 1 || !got.Environments[0].Live || got.Environments[0].Generation != 1 || len(got.Projects) != 1 || !slices.Equal(got.NeedsYou, []string{other.enrolled.Environment + ".c0"}) {
		t.Errorf("after revoking: %+v", got)
	}
}

// two machines report the same ids. what waits is put in one order by when it
// began to, whichever machine it is on, with the ids settling a tie. what is
// running or idle does not wait, and a machine that is not live has nothing
// that does.
func TestNeedsYouIsOneList(t *testing.T) {
	h := newHub(t, testStore(t))
	_, first := h.joinFeed("fortyfive", gives(reporting(
		saying{"c0", "unread", "2026-12-17T09:00:00Z"},
		saying{"c1", "request", "2026-12-17T10:00:00.2Z"},
		saying{"c2", "running", ""},
		saying{"c3", "request", "2026-12-17T10:00:00.4Z"},
		saying{"c4", "idle", ""},
	)))
	f, second := h.joinFeed("twentytwo", gives(reporting(
		saying{"c0", "unread", "2026-12-17T08:00:00Z"},
		saying{"c1", "request", "2026-12-17T10:00:00.3Z"},
		saying{"c3", "request", "2026-12-17T10:00:00.4Z"},
	)))
	a, b := first.enrolled.Environment, second.enrolled.Environment
	both := h.until("both live", func(c combined) bool { return c.Environments[0].Live && c.Environments[1].Live })
	tied := []string{a + ".c3", b + ".c3"}
	slices.Sort(tied)
	if want := slices.Concat([]string{a + ".c1", b + ".c1"}, tied, []string{b + ".c0", a + ".c0"}); !slices.Equal(both.NeedsYou, want) {
		t.Errorf("needs you:\n%v, want\n%v", both.NeedsYou, want)
	}
	if len(both.Projects) != 2 || both.Projects[0].ID != a+".a0" || both.Projects[0].Owner != a || both.Projects[1].ID != b+".a0" || both.Projects[1].Owner != b {
		t.Errorf("projects: %+v", both.Projects)
	}
	for _, c := range both.Conversations {
		if owner, _, ok := split(c.ID); !ok || c.ProjectID != owner+".a0" {
			t.Errorf("conversation '%s' is in project '%s'", c.ID, c.ProjectID)
		}
	}
	if got := both.Environments[1].Shutdown.Blockers; len(got) != 1 || got[0].ConversationID != b+".c0" || got[0].ProjectID != b+".a0" {
		t.Errorf("blockers: %+v", got)
	}

	f.answers(gives("{}"))
	f.says(notice)
	one := h.until("one withdrawn", func(c combined) bool { return !c.Environments[1].Live })
	if want := []string{a + ".c1", a + ".c3", a + ".c0"}; !slices.Equal(one.NeedsYou, want) || len(one.Projects) != 2 || !one.Environments[0].Live {
		t.Errorf("with the other not live: %v", one.NeedsYou)
	}
}

// a page that stops reading loses its own socket. nothing waits for it: not
// the machine's stream, nor another page.
func TestAStalledPageLosesOnlyItself(t *testing.T) {
	h := newHub(t, testStore(t))
	f, _ := h.joinFeed("fortyfive", gives(reporting()))
	h.until("live", isLive(1))
	h.open(h.browser) // and never read again
	reading := h.open(h.browser)
	sockets := func() int {
		h.server.sessions.mu.Lock()
		defer h.server.sessions.mu.Unlock()
		return len(h.server.sessions.sockets)
	}
	// far more than the queue and the network between hold.
	long := strings.Repeat("x", 64<<10)
	sent := 0
	for ; sockets() == 2; sent++ {
		if sent > 20*frameBuffer {
			t.Fatal("the stalled page still has its socket")
		}
		text := fmt.Sprint(sent, long)
		f.says(fmt.Sprintf(`{"conversation_id":"c0","delta":%q}`, text))
		h.hears(reading, "the next delta", func(got frame) bool {
			if got.Delta != "" && got.Delta != text {
				t.Fatalf("delta %d was missed", sent)
			}
			return got.Delta == text
		})
	}
	if _, streams := f.counts(); streams != 1 || !h.combined().Environments[0].Live {
		t.Errorf("after %d deltas the machine's stream was opened %d times", sent, streams)
	}
}

func TestIDs(t *testing.T) {
	if owner, local, ok := split(qualify("0a1b", "ff00")); !ok || owner != "0a1b" || local != "ff00" {
		t.Errorf("there and back: '%s', '%s', %v", owner, local, ok)
	}
	for _, id := range []string{"", ".", "0a1b", "0a1b.", ".ff00", "0a1b.ff00.11", "0a1b..ff00", "0A1B.ff00", "0a1b./ff", "0a1b.%2e%2e", "0a1b.ff00 "} {
		if _, _, ok := split(id); ok {
			t.Errorf("'%s' was taken for an id", id)
		}
	}
}
