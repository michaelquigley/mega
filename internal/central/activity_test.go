package central

import (
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"slices"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/quic-go/quic-go"

	"github.com/michaelquigley/mega/internal/link"
	"github.com/michaelquigley/mega/internal/link/linktest"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/internal/service"
)

// watching is a central whose clock and connection counters the test keeps,
// with a browser signed in. nothing samples but the test.
type watching struct {
	*rig
	*environments
	page    browser
	at      time.Time
	carried map[*quic.Conn]quic.ConnectionStats
}

func newWatching(t *testing.T) *watching {
	t.Helper()
	r := newRig(t, testStore(t))
	w := &watching{rig: r, environments: r.server.environments, page: r.signIn(browser{}), at: time.Now(), carried: map[*quic.Conn]quic.ConnectionStats{}}
	w.now = func() time.Time { return w.at }
	w.stats = func(conn *quic.Conn) quic.ConnectionStats { return w.carried[conn] }
	w.began = w.at
	return w
}

// tick is the sampler waking n intervals on.
func (w *watching) tick(n int) {
	w.at = w.at.Add(time.Duration(n) * activityInterval)
	w.observe()
}

// watched is an enrolled machine the test speaks for.
type watched struct {
	*watching
	id, credential string
	conn           *quic.Conn
	// up is what its reports say of its uptimes, as JSON fields.
	up string
}

func (w *watching) enrolls(name string) *watched {
	w.t.Helper()
	_, token, err := w.invite(name)
	if err != nil {
		w.t.Fatal(err)
	}
	e, credential, ok, err := w.enroll(token)
	if !ok || err != nil {
		w.t.Fatalf("enrolling: %v, %v", ok, err)
	}
	return &watched{watching: w, id: e.ID, credential: credential}
}

// connects opens a connection that has carried nothing, and an event stream.
func (m *watched) connects() {
	m.t.Helper()
	m.connectsOn(new(quic.Conn))
}

// connectsOn is connects with a connection of the test's, a real one where
// another is to replace it, which closes it.
func (m *watched) connectsOn(conn *quic.Conn) {
	m.t.Helper()
	m.conn = conn
	if _, ok := m.attach(m.id, m.credential, m.conn); !ok {
		m.t.Fatal("the machine was turned away")
	}
	m.opened(m.id, m.conn)
}

// reports is a whole report of these conversations, as JSON, in project a0
// unless one says otherwise.
func (m *watched) reports(conversations ...string) {
	m.t.Helper()
	report := &server.StateView{}
	if err := dd.BindJSON(report, []byte(`{"shutdown":{},`+m.up+`"conversations":[`+strings.Join(conversations, ",")+`]}`)); err != nil {
		m.t.Fatal(err)
	}
	for _, c := range report.Conversations {
		if c.ProjectID == "" {
			c.ProjectID = "a0"
		}
	}
	qualifyReport(m.id, report)
	m.reported(m.id, m.conn, report, false, 1)
}

func (m *watched) streams(conversation, delta string) {
	m.relay(m.id, m.conn, service.Update{ConversationID: conversation, Delta: delta})
}

func (m *watched) records(conversation, kind, text string) {
	m.relay(m.id, m.conn, service.Update{ConversationID: conversation, Event: &model.Event{Kind: kind, Text: text}})
}

// carries moves the connection's counters on.
func (m *watched) carries(received, sent uint64) {
	stats := m.carried[m.conn]
	stats.BytesReceived += received
	stats.BytesSent += sent
	stats.SmoothedRTT = 1500 * time.Microsecond
	m.carried[m.conn] = stats
}

// shownActivity is the history as a page reads it.
type shownActivity struct {
	Run             string
	UptimeMillis    *int64 `json:"uptime_millis"`
	IntervalSeconds int    `json:"interval_seconds"`
	End             time.Time
	Environments    []shownMachine
}

type shownMachine struct {
	ID                string
	Generation        *int64
	UptimeMillis      *int64 `json:"uptime_millis"`
	RangerStartMillis *int64 `json:"ranger_start_millis"`
	Link              struct {
		UptimeMillis    *int64 `json:"uptime_millis"`
		Received        []*int64
		Sent            []*int64
		RoundTripMicros []*int64 `json:"round_trip_micros"`
	}
	Projects []struct {
		ID            string
		Quiet         []*int64
		Output        []*int64
		Waiting       []*int64
		Conversations []struct {
			ID      string
			Quiet   []int
			Output  []int
			Waiting []int
		}
	}
}

func (r *rig) activity(b browser, query string) (shownActivity, string) {
	r.t.Helper()
	a := r.ask(b, "GET", "/api/activity"+query, "", nil)
	var got shownActivity
	if err := json.Unmarshal([]byte(a.raw), &got); err != nil || a.status != http.StatusOK {
		r.t.Fatalf("the activity: %d %s", a.status, a.raw)
	}
	for _, m := range got.Environments {
		series := [][]*int64{m.Link.Received, m.Link.Sent, m.Link.RoundTripMicros}
		for _, p := range m.Projects {
			series = append(series, p.Quiet, p.Output, p.Waiting)
		}
		for _, s := range series {
			if len(s) != activityWindow {
				r.t.Fatalf("a series has %d values", len(s))
			}
			for i := range s {
				if (s[i] == nil) != (m.Link.Received[i] == nil) {
					r.t.Fatalf("a gap at %d in one series and not another", i)
				}
			}
		}
	}
	return got, a.raw
}

// shows is one machine on its own page.
func (m *watched) shows() shownMachine {
	m.t.Helper()
	got, _ := m.rig.activity(m.page, "?environment="+m.id)
	if len(got.Environments) != 1 || got.Environments[0].ID != m.id {
		m.t.Fatalf("the read of one machine: %+v", got)
	}
	return got.Environments[0]
}

// value is a series n intervals ago, the newest being 0, as text.
func value(series []*int64, ago int) string {
	if v := series[len(series)-1-ago]; v != nil {
		return fmt.Sprint(*v)
	}
	return "gap"
}

// counts is a project's quiet, output and waiting n intervals ago.
func (m shownMachine) counts(project string, ago int) string {
	for _, p := range m.Projects {
		if p.ID == m.ID+"."+project {
			return fmt.Sprint(value(p.Quiet, ago), " ", value(p.Output, ago), " ", value(p.Waiting, ago))
		}
	}
	return "none"
}

// rates is what the link received and sent n intervals ago.
func (m shownMachine) rates(ago int) string {
	if m.Link.Received[activityWindow-1-ago] == nil {
		return "gap"
	}
	return value(m.Link.Received, ago) + " " + value(m.Link.Sent, ago)
}

// newest is what each conversation is counted as in the newest sample.
func (m shownMachine) newest() map[string]string {
	got := map[string]string{}
	for _, p := range m.Projects {
		for _, c := range p.Conversations {
			for kind, places := range map[string][]int{"quiet": c.Quiet, "output": c.Output, "waiting": c.Waiting} {
				if slices.Contains(places, activityWindow-1) {
					got[c.ID] += kind
				}
			}
		}
	}
	return got
}

func expect(t *testing.T, what, got, want string) {
	t.Helper()
	if got != want {
		t.Errorf("%s: %s, want %s", what, got, want)
	}
}

// each conversation has one place at most in a sample, a request before
// output and output before quiet work, whatever it has been doing. two
// machines with the same ids are counted apart.
func TestAConversationCountsOnce(t *testing.T) {
	w := newWatching(t)
	one, two := w.enrolls("fortyfive"), w.enrolls("twentytwo")
	for _, m := range []*watched{one, two} {
		m.connects()
		m.reports()
	}
	w.tick(1)

	for range 100 {
		one.streams("c1", "a piece")
	}
	one.records("c1", model.EventAssistant, "the whole of it")
	one.records("c2", model.EventToolResult, "")
	one.streams("c3", "a woken turn")
	one.records("c6", model.EventUser, "do it")
	one.records("c6", model.EventTurnEnd, "")
	one.streams("c7", "archived since")
	one.streams("c8", "uncertain")
	one.reports(
		`{"id":"c0","turn_active":true}`,
		`{"id":"c1","turn_active":true}`,
		`{"id":"c2"}`,
		`{"id":"c3","background":[{"id":"1"}],"pending":[{"id":"r"}]}`,
		`{"id":"c4","pending":[{"id":"r"}]}`,
		`{"id":"c5","project_id":"a1","background":[{"id":"1"},{"id":"2"},{"id":"3"}]}`,
		`{"id":"c6","attention":"unread"}`,
		`{"id":"c7","archived_at":"2026-12-24T10:00:00Z"}`,
		`{"id":"c8","state":"unsupervised","background":[{"id":"1"}]}`,
	)
	two.streams("c0", "the same id")
	two.reports(`{"id":"c0","turn_active":true}`, `{"id":"c1"}`)
	w.tick(1)

	here, there := one.shows(), two.shows()
	want := map[string]string{"c0": "quiet", "c1": "output", "c2": "output", "c3": "waiting", "c4": "waiting", "c5": "quiet"}
	got := here.newest()
	if len(got) != len(want) {
		t.Errorf("counted: %v", got)
	}
	for id, kind := range want {
		expect(t, id, got[one.id+"."+id], kind)
	}
	expect(t, "one project", here.counts("a0", 0), "1 2 2")
	expect(t, "another", here.counts("a1", 0), "1 0 0")
	expect(t, "the other machine", there.counts("a0", 0), "0 1 0")
	expect(t, "its conversations", fmt.Sprint(there.newest()), fmt.Sprint(map[string]string{two.id + ".c0": "output"}))

	// output counts in its own interval alone, and c2 has no turn beside it.
	w.tick(1)
	expect(t, "an interval on", one.shows().counts("a0", 0), "2 0 2")
	expect(t, "the one before", one.shows().counts("a0", 1), "1 2 2")
}

// a reply over before the machine's first report of its conversation counts
// if that report is in by the tick, and is missed if it comes after.
func TestAReplyBeforeItsFirstReport(t *testing.T) {
	w := newWatching(t)
	m := w.enrolls("fortyfive")
	m.connects()
	m.reports()
	w.tick(1)
	m.streams("c0", "done")
	m.reports(`{"id":"c0"}`)
	w.tick(1)
	m.streams("c1", "done")
	w.tick(1)
	m.reports(`{"id":"c0"}`, `{"id":"c1"}`)
	w.tick(1)
	got := m.shows()
	expect(t, "reported in time", got.counts("a0", 2), "0 1 0")
	expect(t, "reported late", got.counts("a0", 1), "0 0 0")
	expect(t, "after both", got.counts("a0", 0), "0 0 0")
}

// the window holds the newest intervals and no more. a second wake in one
// changes nothing, and what went on in a missed one is in no sample.
func TestTheWindowMoves(t *testing.T) {
	w := newWatching(t)
	m := w.enrolls("fortyfive")
	m.connects()
	m.reports(`{"id":"c0"}`)
	w.tick(1)
	m.streams("c0", "the oldest")
	w.tick(1)
	w.tick(activityWindow - 1) // missed, all but the last
	expect(t, "the oldest", m.shows().counts("a0", activityWindow-1), "0 1 0")
	w.tick(1)
	if got := m.shows(); len(got.Projects) != 0 || got.rates(activityWindow-1) != "gap" || got.rates(0) != "0 0" {
		t.Errorf("rolled over: %d projects, %s to %s", len(got.Projects), got.rates(activityWindow-1), got.rates(0))
	}

	for range activityWindow + 5 {
		m.carries(2000, 1000)
		w.tick(1)
	}
	if got := m.shows(); got.rates(activityWindow-1) != "1000 500" || got.rates(0) != "1000 500" || len(w.machines[m.id].samples) != activityWindow {
		t.Errorf("full: %s to %s, of %d", got.rates(activityWindow-1), got.rates(0), len(w.machines[m.id].samples))
	}

	m.carries(4000, 0)
	m.streams("c0", "said before the second wake")
	w.at = w.at.Add(activityInterval / 2)
	w.observe()
	w.at = w.at.Add(activityInterval / 2)
	w.observe()
	expect(t, "traffic across a second wake", m.shows().rates(0), "2000 0")
	expect(t, "output across it", m.shows().counts("a0", 0), "0 1 0")

	m.carries(1<<20, 1<<20)
	m.streams("c0", "missed")
	w.tick(2)
	m.carries(200, 100)
	w.tick(1)
	got := m.shows()
	expect(t, "after a missed wake", fmt.Sprint(got.rates(2), ", ", got.rates(1), ", ", got.rates(0)), "gap, gap, 100 50")
	expect(t, "the output in it", got.counts("a0", 0), "0 0 0")

	// a late wake is measured by the time that passed.
	m.carries(300, 0)
	w.at = w.at.Add(activityInterval * 3 / 2)
	w.observe()
	expect(t, "a late wake", m.shows().rates(0), "100 0")
}

// any break leaves a gap in every interval it touches, a break and recovery
// between two ticks included, and what was seen before it stays. the window
// moves on with no machine live.
func TestABreakLeavesAGap(t *testing.T) {
	w := newWatching(t)
	m := w.enrolls("fortyfive")
	if got := m.shows(); got.Generation != nil || got.rates(0) != "gap" {
		t.Errorf("never connected: generation %v, %s", got.Generation, got.rates(0))
	}
	const working = `{"id":"c0","turn_active":true}`
	steps := func(n int) (shown string) {
		got := m.shows()
		for ago := n - 1; ago >= 0; ago-- {
			shown += fmt.Sprintf("[%s] ", got.rates(ago))
		}
		return strings.TrimSpace(shown)
	}
	m.connects()
	w.tick(1) // connected and not yet live
	m.reports(working)
	m.carries(5000, 5000)
	w.tick(1) // the first base
	expect(t, "before two observations", steps(2), "[gap] [gap]")
	w.tick(1)
	m.carries(200, 0)
	w.tick(1)
	expect(t, "a measured zero, then traffic", steps(3), "[gap] [0 0] [100 0]")
	if g := m.shows().Generation; g == nil || *g != 1 {
		t.Errorf("the generation: %v", g)
	}

	// a failed read and a good one, between ticks and on one connection.
	m.streams("c0", "before the break")
	m.lost(m.id, m.conn)
	m.carries(1<<20, 0)
	m.reports(working)
	w.tick(1)
	if g := m.shows().Generation; g != nil {
		t.Errorf("the generation over a gap: %d", *g)
	}
	w.tick(1)
	expect(t, "a failed read", steps(3), "[100 0] [gap] [0 0]")
	expect(t, "the work since", m.shows().counts("a0", 0), "1 0 0")
	if g := m.shows().Generation; g == nil || *g != 2 {
		t.Errorf("the generation after it: %v", g)
	}

	// gone, and back on a connection whose counters start over.
	m.detach(m.id, m.conn)
	w.tick(1)
	w.tick(1)
	m.connects()
	m.reports(working)
	m.carries(100, 0)
	w.tick(1)
	m.carries(0, 400)
	w.tick(1)
	expect(t, "a new connection", steps(5), "[0 0] [gap] [gap] [gap] [0 200]")

	if err := m.rename(m.id, "desk"); err != nil {
		t.Fatal(err)
	}
	expect(t, "renamed", steps(1), "[0 200]")
	m.detach(m.id, m.conn)
	if err := m.revoke(m.id); err != nil {
		t.Fatal(err)
	}
	if a := w.ask(w.page, "GET", "/api/activity?environment="+m.id, "", nil); a.status != http.StatusNotFound || a.body.Code != codeNotFound {
		t.Errorf("revoked: %d %s", a.status, a.raw)
	}
	again := w.enrolls("desk")
	again.connects()
	again.reports()
	w.tick(1)
	expect(t, "enrolled again", again.shows().rates(1)+", "+again.shows().rates(0), "gap, gap")
}

// a page that arrives after the work reads what was seen, from central alone.
// the grid's read names no conversation, and nothing said is in either.
func TestReadingTheActivity(t *testing.T) {
	w := newWatching(t)
	m, never := w.enrolls("fortyfive"), w.enrolls("twentytwo")
	m.connects()
	m.reports(`{"id":"c0","title":"a planted title","turn_active":true}`)
	w.tick(1)
	m.streams("c0", "a planted delta")
	m.relay(m.id, m.conn, service.Update{ConversationID: "c0", Event: &model.Event{Kind: model.EventToolUse, Text: "a planted command", Raw: json.RawMessage(`{"a":"planted payload"}`)}})
	w.tick(1)
	m.detach(m.id, m.conn)
	w.tick(1)

	for _, query := range []string{"", "?environment=" + m.id} {
		if a := w.ask(browser{}, "GET", "/api/activity"+query, "", nil); a.status != http.StatusUnauthorized || a.body.Code != codeSignedOut {
			t.Errorf("signed out: %d %s", a.status, a.raw)
		}
	}
	for _, id := range []string{"", "00", m.id + ".c0"} {
		if a := w.ask(w.page, "GET", "/api/activity?environment="+id, "", nil); a.status != http.StatusNotFound {
			t.Errorf("a machine '%s': %d %s", id, a.status, a.raw)
		}
	}

	late := w.signIn(browser{})
	grid, raw := w.rig.activity(late, "")
	if grid.Run != w.server.run || grid.IntervalSeconds != 2 || !grid.End.Equal(w.at) {
		t.Errorf("the read: run '%s', %d seconds, to %s", grid.Run, grid.IntervalSeconds, grid.End)
	}
	if len(grid.Environments) != 2 || grid.Environments[0].ID != m.id || grid.Environments[1].ID != never.id {
		t.Fatalf("%d machines, or in another order", len(grid.Environments))
	}
	expect(t, "the machine that has gone", grid.Environments[0].counts("a0", 1)+", "+grid.Environments[0].counts("a0", 0), "0 1 0, gap gap gap")
	if strings.Contains(raw, m.id+".c0") || strings.Contains(raw, "conversations") {
		t.Error("the grid's read names a conversation")
	}
	one, rawOne := w.rig.activity(late, "?environment="+m.id)
	if p := one.Environments[0].Projects; len(p) != 1 || len(p[0].Conversations) != 1 || p[0].Conversations[0].ID != m.id+".c0" || !slices.Equal(p[0].Conversations[0].Output, []int{activityWindow - 2}) {
		t.Errorf("the read of one: %s", rawOne)
	}
	if strings.Contains(raw+rawOne, "planted") {
		t.Error("the activity holds what was said")
	}
}

// uptimes is what both reads say has been up how long: central, the link and
// its mega, in seconds, with the launch of its Ranger on the read of one.
func (m *watched) uptimes() string {
	m.t.Helper()
	said := func(millis *int64) string {
		if millis == nil {
			return "-"
		}
		return fmt.Sprint(float64(*millis) / 1000)
	}
	all, raw := m.rig.activity(m.page, "")
	one, _ := m.rig.activity(m.page, "?environment="+m.id)
	i := slices.IndexFunc(all.Environments, func(e shownMachine) bool { return e.ID == m.id })
	grid, own := all.Environments[i], one.Environments[0]
	shown := said(all.UptimeMillis) + " " + said(grid.Link.UptimeMillis) + " " + said(grid.UptimeMillis)
	if again := said(one.UptimeMillis) + " " + said(own.Link.UptimeMillis) + " " + said(own.UptimeMillis); again != shown {
		m.t.Errorf("the grid's read says %s, and the machine's own %s", shown, again)
	}
	if strings.Contains(raw, "ranger_start_millis") {
		m.t.Error("the grid's read says when a Ranger was launched")
	}
	return shown + " " + said(own.RangerStartMillis)
}

// the link counts from its connection alone, whatever happens on it, and a
// machine's mega from its own word and the time since. each starts over by
// itself, and neither is said over a gap.
func TestWhatStartsOver(t *testing.T) {
	w := newWatching(t)
	w.tick(5) // central, up for ten seconds first
	m, old := w.enrolls("fortyfive"), w.enrolls("twentytwo")
	_, conn := linktest.Listen(t).Connect(t)
	m.connectsOn(conn)
	old.connects()
	m.up = `"uptime_millis":100000,"ranger_start_millis":0,`
	m.reports()
	old.reports()
	expect(t, "with no sample yet", m.uptimes(), "10 - - -")
	w.tick(1)
	expect(t, "with only its base", m.uptimes(), "12 - - -")
	w.tick(1)
	expect(t, "sampled", m.uptimes(), "14 4 104 0")
	expect(t, "an older mega", old.uptimes(), "14 4 - -")
	w.tick(1)
	w.at = w.at.Add(500 * time.Millisecond)
	expect(t, "with nothing reported since", m.uptimes(), "16.5 6.5 106.5 0")
	w.at = w.at.Add(1500 * time.Millisecond)
	w.observe()
	m.up = `"uptime_millis":108500,"ranger_start_millis":108000,`
	m.reports()
	expect(t, "corrected by a report, with Ranger launched again", m.uptimes(), "18 8 108.5 108")

	// a report that fails and recovers, and then the event stream opened
	// again, on the same connection.
	for _, broken := range []struct {
		what string
		how  func()
		want string
	}{
		{"a failed report", func() { m.lost(m.id, m.conn) }, "22 12 112 108"},
		{"the stream reopened", func() { m.lost(m.id, m.conn); m.opened(m.id, m.conn) }, "26 16 116 108"},
	} {
		broken.how()
		expect(t, broken.what, strings.Fields(m.uptimes())[1]+strings.Fields(m.uptimes())[2], "--")
		m.up = fmt.Sprintf(`"uptime_millis":%d,"ranger_start_millis":108000,`, w.at.Sub(w.began).Milliseconds()+90_000)
		m.reports()
		w.tick(1)
		expect(t, broken.what+", over the gap", strings.Join(strings.Fields(m.uptimes())[1:], " "), "- - -")
		w.tick(1)
		expect(t, broken.what+", after it", m.uptimes(), broken.want)
	}

	// connected again in place of the connection it had, its mega the same,
	// and then again by one just started. a late report on the connection it
	// lost changes nothing.
	before := m.conn
	m.connects()
	m.reported(m.id, before, &server.StateView{UptimeMillis: new(int64)}, false, 9)
	m.up = `"uptime_millis":116000,`
	m.reports()
	w.tick(1)
	expect(t, "connected again", m.uptimes(), "28 - - -")
	w.tick(1)
	expect(t, "connected again, sampled", m.uptimes(), "30 4 120 -")
	m.detach(m.id, m.conn)
	w.tick(1)
	expect(t, "gone", m.uptimes(), "32 - - -")
	m.connects()
	m.up = `"uptime_millis":0,`
	m.reports()
	w.tick(1)
	w.tick(1)
	expect(t, "mega started again", m.uptimes(), "36 4 4 -")
	expect(t, "the other all this while", old.uptimes(), "36 26 - -")

	// a zero is measured, and said.
	w.at = w.at.In(time.FixedZone("", 3600))
	w.machines[m.id].attached = w.at
	m.reports()
	expect(t, "at once", m.uptimes(), "36 0 0 -")

	// the time of the report keeps its place on the page's clock, in UTC.
	var state struct {
		Environments []struct {
			ReportedAt string `json:"reported_at"`
		}
	}
	a := w.ask(w.page, "GET", "/api/state", "", nil)
	if err := json.Unmarshal([]byte(a.raw), &state); err != nil {
		t.Fatal(err)
	}
	if at := state.Environments[0].ReportedAt; !strings.HasSuffix(at, "Z") || at != w.at.UTC().Format(time.RFC3339Nano) {
		t.Errorf("reported at '%s', want %s", at, w.at.UTC().Format(time.RFC3339Nano))
	}
}

// what a machine sends central is received, and what central sends it sent.
func TestTheLinkIsMeasuredFromCentral(t *testing.T) {
	var ahead atomic.Int64
	start := time.Now()
	h := newHub(t, testStore(t), func(h *hub) {
		h.now = func() time.Time { return start.Add(time.Duration(ahead.Load())) }
	})
	tick := func() {
		ahead.Add(int64(activityInterval))
		h.server.environments.observe()
	}
	const size = 1 << 20
	f := &feed{t: t, state: gives(reporting()), next: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		io.Copy(io.Discard, r.Body)
		if r.Method == http.MethodGet {
			w.Write(make([]byte, size))
		}
	})}
	id := h.joinServing("fortyfive", f).enrolled.Environment
	h.until("live", isLive(1))
	client := &http.Client{Transport: link.Transport(h.conn(id)), Timeout: linktest.Wait}
	moves := func(method string, body []byte) (received, sent int64) {
		t.Helper()
		tick()
		req, err := http.NewRequest(method, "http://environment/file", bytes.NewReader(body))
		if err != nil {
			t.Fatal(err)
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := io.Copy(io.Discard, resp.Body); err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		tick()
		got, _ := h.rig.activity(h.browser, "")
		shown := got.Environments[0].Link
		last := activityWindow - 1
		if shown.Received[last] == nil || *shown.RoundTripMicros[last] <= 0 {
			t.Fatal("the link was not measured")
		}
		return *shown.Received[last], *shown.Sent[last]
	}
	if received, sent := moves(http.MethodGet, nil); received < size/2 || sent > received/4 {
		t.Errorf("a read of the machine: received %d a second, sent %d", received, sent)
	}
	if received, sent := moves(http.MethodPost, make([]byte, size)); sent < size/2 || received > sent/4 {
		t.Errorf("a write to it: received %d a second, sent %d", received, sent)
	}
}

// central samples for as long as it serves environments, with none enrolled
// and no page open.
func TestCentralSamplesByItself(t *testing.T) {
	h := newHub(t, testStore(t))
	first, _ := h.rig.activity(h.browser, "")
	time.Sleep(activityInterval + activityInterval/4)
	after, _ := h.rig.activity(h.browser, "")
	if !after.End.After(first.End) {
		t.Errorf("the history stayed at %s", after.End)
	}
}
