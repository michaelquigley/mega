package service

import (
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

func limitsOf(t *testing.T, svc *Service, name string) []model.LimitWindow {
	t.Helper()
	for _, h := range workspaceOf(t, svc).Harnesses {
		if h.Name == name {
			return h.Limits
		}
	}
	t.Fatalf("no harness %q in the workspace read", name)
	return nil
}

// the plan's limits belong to the harness: two conversations of one harness
// each bring a report, and the newest of each window is held, merged, with
// when it arrived. a window only one report named stays. a runtime that has
// exited leaves them, and one no longer the conversation's reports nothing.
// they are announced, never attention and never recorded, and a restart
// clears them.
func TestTheNewestReportOfEachWindowIsHeld(t *testing.T) {
	r := newRig(t)
	if got := limitsOf(t, r.svc, model.HarnessClaude); len(got) != 0 {
		t.Fatalf("before any report: %+v", got)
	}
	one := r.start("one")
	first := r.fake.Last()
	startedIn(first, "default")
	finishTurn(first, "a-1", "done")
	two := r.start("two")
	second := r.fake.Last()
	startedIn(second, "default")
	finishTurn(second, "a-2", "done")
	for _, id := range []string{one.ID, two.ID} {
		if err := r.svc.Read(id, r.view(id).LastSeq); err != nil {
			t.Fatal(err)
		}
	}
	recorded := len(r.events(one.ID)) + len(r.events(two.ID))
	sub := r.svc.Subscribe()
	defer sub.Close()

	reset := time.Date(2026, 12, 7, 14, 0, 0, 0, time.UTC)
	before := time.Now().UTC()
	first.Limits([]model.LimitWindow{
		{ID: "seven_day", Name: "Weekly", Minutes: 10080, Percent: 4242, HasPercent: true, ResetsAt: reset, Status: "near the limit"},
		{ID: "five_hour", Name: "5-hour", Minutes: 300, Percent: 12, HasPercent: true, ResetsAt: reset},
	})
	expectChanged(t, sub)
	second.Limits([]model.LimitWindow{{ID: "seven_day", Percent: 4343, HasPercent: true, Status: "limit reached"}})
	expectChanged(t, sub)

	got := limitsOf(t, r.svc, model.HarnessClaude)
	if len(got) != 2 || got[0].ID != "five_hour" || got[1].ID != "seven_day" {
		t.Fatalf("held = %+v", got)
	}
	if w := got[1]; w.Percent != 4343 || w.Name != "Weekly" || w.Minutes != 10080 || !w.ResetsAt.Equal(reset) || w.Status != "limit reached" || w.At.Before(before) {
		t.Errorf("the newest report, merged into what was held: %+v", w)
	}
	if w := got[0]; w.Percent != 12 || w.At.Before(before) || w.At.After(got[1].At) {
		t.Errorf("a window only the first report named stays, with its own time: %+v", w)
	}
	ws := workspaceOf(t, r.svc)
	if len(ws.NeedsYou) != 0 || r.view(one.ID).Attention != model.AttentionIdle || r.view(two.ID).Attention != model.AttentionIdle {
		t.Errorf("the limits changed attention: %v", ws.NeedsYou)
	}

	// the first runtime exits: the limits stay, and it reports nothing more.
	first.Exit(nil)
	waitFor(t, "the exit to be recorded", func() bool { return r.view(one.ID).State == model.RuntimeNone })
	first.Limits([]model.LimitWindow{{ID: "seven_day", Percent: 1, HasPercent: true}})
	if got := limitsOf(t, r.svc, model.HarnessClaude); len(got) != 2 || got[1].Percent != 4343 {
		t.Errorf("after the exit: %+v", got)
	}

	if got := len(r.events(one.ID)) + len(r.events(two.ID)); got != recorded+1 {
		t.Errorf("%d events recorded, want %d: the exit's alone", got, recorded+1)
	}
	if !r.registryLacks(t, "4343") || !r.registryLacks(t, "4242") {
		t.Error("the registry stores the limits")
	}
	r.restart()
	if got := limitsOf(t, r.svc, model.HarnessClaude); len(got) != 0 {
		t.Errorf("after a restart: %+v", got)
	}
}
