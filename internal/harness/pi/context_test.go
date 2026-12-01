package pi

import (
	"encoding/json"
	"fmt"
	"sync"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// get_session_stats's contextUsage is the context use: its tokens and window,
// and pi's own percent, the unrounded share, rounded. no tokens, as right
// after a compaction, or no contextUsage at all, reports nothing; a percent
// left null with tokens there is worked out.
func TestSessionStatsAreTheContextUse(t *testing.T) {
	cases := []struct {
		name string
		data map[string]any
		want model.ContextUse
		ok   bool
	}{
		{"a figure", map[string]any{"contextUsage": map[string]any{"tokens": 30500.0, "contextWindow": 128000.0, "percent": 23.828125}}, model.ContextUse{Tokens: 30500, Window: 128000, Percent: 24}, true},
		{"a new session", map[string]any{"contextUsage": map[string]any{"tokens": 0.0, "contextWindow": 128000.0, "percent": 0.0}}, model.ContextUse{Window: 128000}, true},
		{"no percent", map[string]any{"contextUsage": map[string]any{"tokens": 64000.0, "contextWindow": 128000.0, "percent": nil}}, model.ContextUse{Tokens: 64000, Window: 128000, Percent: 50}, true},
		{"after a compaction", map[string]any{"contextUsage": map[string]any{"tokens": nil, "contextWindow": 128000.0, "percent": nil}}, model.ContextUse{}, false},
		{"no model", map[string]any{"sessionId": "s"}, model.ContextUse{}, false},
	}
	for _, c := range cases {
		stats := &sessionStats{}
		if err := dd.Bind(stats, c.data); err != nil {
			t.Fatalf("%s: %v", c.name, err)
		}
		got, ok := stats.use()
		if ok != c.ok || got != c.want {
			t.Errorf("%s: %+v %v, want %+v %v", c.name, got, ok, c.want, c.ok)
		}
	}
}

// the adapter asks for the context use as a runtime comes up and after each
// turn's end is relayed, never before it. a turn whose answer has no tokens
// reports nothing; a resumed session has its figure with no prompt; nothing
// is reported after the exit.
func TestContextUseIsAskedAtStartAndAfterEachTurn(t *testing.T) {
	h := New(Config{Binary: fake(t)})
	p := place(t)
	rt, s := launch(t, h, p, "")
	s.until(t, "the start's context use", func() bool { return len(s.contexts) == 1 })
	s.mu.Lock()
	first := s.contexts[0]
	s.mu.Unlock()
	if first != (model.ContextUse{Window: 100000}) {
		t.Errorf("a new session's context use = %+v", first)
	}

	prompt(t, rt, s, "echo hello", 1)
	s.until(t, "the turn's context use", func() bool { return len(s.contexts) == 2 })
	s.mu.Lock()
	after, at, end := s.contexts[1], s.contextAt[1], turnEndIndex(s.events, 0)
	s.mu.Unlock()
	// the fake's session holds 12000 tokens and 1500 for each of its three
	// messages (system, prompt and reply), of 100000: pi's 16.5 rounds to 17.
	if after != (model.ContextUse{Tokens: 16500, Window: 100000, Percent: 17}) {
		t.Errorf("after the turn = %+v", after)
	}
	if end < 0 || at <= end {
		t.Errorf("the context use came before the turn's end was relayed: after %d events, the end at %d", at, end)
	}

	// the ask after a turn's end is on its way while the next prompt could
	// already change the fake's figure, so the turn with no tokens is given
	// time to report nothing before the next is sent.
	prompt(t, rt, s, "context none", 2)
	time.Sleep(300 * time.Millisecond)
	s.mu.Lock()
	quiet := len(s.contexts)
	s.mu.Unlock()
	if quiet != 2 {
		t.Errorf("a turn whose answer has no tokens reported something: %d reports", quiet)
	}
	prompt(t, rt, s, "context 4321", 3)
	s.until(t, "the third turn's context use", func() bool { return len(s.contexts) == 3 })
	time.Sleep(200 * time.Millisecond)
	s.mu.Lock()
	got := s.contexts
	s.mu.Unlock()
	if len(got) != 3 || got[2] != (model.ContextUse{Tokens: 4321, Window: 100000, Percent: 4}) {
		t.Errorf("the next turn's context use: %+v", got)
	}

	_ = rt.Close()
	<-s.done
	s.mu.Lock()
	late := s.lateContext
	s.mu.Unlock()
	if late != 0 {
		t.Errorf("%d context uses came after the exit", late)
	}

	// resumed, the session's figure comes with no prompt: its nine messages.
	_, resumed := launch(t, h, p, rt.NativeID())
	resumed.until(t, "the resumed start's context use", func() bool { return len(resumed.contexts) == 1 })
	resumed.mu.Lock()
	defer resumed.mu.Unlock()
	if resumed.contexts[0] != (model.ContextUse{Tokens: 25500, Window: 100000, Percent: 26}) {
		t.Errorf("resumed = %+v", resumed.contexts[0])
	}
	if len(resumed.turns()) != 0 {
		t.Errorf("the resumed start ran a turn: %v", resumed.turns())
	}
}

// wireWriter hands each record written to pi to the test.
type wireWriter struct{ lines chan map[string]any }

func (w *wireWriter) Write(p []byte) (int, error) {
	frame := map[string]any{}
	if err := json.Unmarshal(p, &frame); err != nil {
		return 0, err
	}
	w.lines <- frame
	return len(p), nil
}

func (w *wireWriter) Close() error { return nil }

// heldContextSink holds the first context use reported until released.
type heldContextSink struct {
	*sink
	first     sync.Once
	reporting chan struct{}
	release   chan struct{}
}

func (h *heldContextSink) Context(use model.ContextUse) {
	held := false
	h.first.Do(func() { held = true })
	if held {
		close(h.reporting)
		<-h.release
	}
	h.sink.Context(use)
}

// two asks for the context use that would cross, the first still reporting
// the older figure when the second has fetched the newer, report in the
// order they fetched: the last report is the newest figure. the second
// fetches either while the first is held, or once it has reported; either
// way the first's report comes first.
func TestContextAsksReportInTheOrderTheyFetched(t *testing.T) {
	h := &heldContextSink{sink: newSink(), reporting: make(chan struct{}), release: make(chan struct{})}
	r := newRuntime(h)
	w := &wireWriter{lines: make(chan map[string]any, 4)}
	r.conn = &conn{stdin: w, calls: map[string]chan reply{}, done: make(chan struct{})}
	asked := func(within time.Duration) map[string]any {
		select {
		case frame := <-w.lines:
			if frame["type"] != "get_session_stats" {
				t.Fatalf("sent %v", frame)
			}
			return frame
		case <-time.After(within):
			return nil
		}
	}
	answer := func(frame map[string]any, tokens int) {
		r.conn.dispatch([]byte(fmt.Sprintf(`{"type":"response","id":%q,"command":"get_session_stats","success":true,"data":{"contextUsage":{"tokens":%d,"contextWindow":100000,"percent":%d}}}`, frame["id"], tokens, tokens/1000)), r)
	}

	r.askContext()
	first := asked(2 * time.Second)
	if first == nil {
		t.Fatal("the first ask sent nothing")
	}
	answer(first, 1000)
	<-h.reporting
	r.askContext()
	if second := asked(200 * time.Millisecond); second != nil {
		// it fetched while the first was still reporting: given time, it
		// reports the newer figure before the older one is released.
		answer(second, 2000)
		time.Sleep(100 * time.Millisecond)
		close(h.release)
	} else {
		close(h.release)
		second = asked(2 * time.Second)
		if second == nil {
			t.Fatal("the second ask sent nothing once the first had reported")
		}
		answer(second, 2000)
	}
	h.until(t, "both reports", func() bool { return len(h.contexts) == 2 })
	r.asking.Wait()
	h.mu.Lock()
	defer h.mu.Unlock()
	if h.contexts[0].Tokens != 1000 || h.contexts[1].Tokens != 2000 {
		t.Errorf("reported %d then %d: the older figure came last", h.contexts[0].Tokens, h.contexts[1].Tokens)
	}
}

// turnEndIndex is the index of the nth turn end among events, or -1.
func turnEndIndex(events []*model.Event, n int) int {
	for i, ev := range events {
		if ev.Kind == model.EventTurnEnd {
			if n == 0 {
				return i
			}
			n--
		}
	}
	return -1
}

var _ harness.Sink = (*sink)(nil)
