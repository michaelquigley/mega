package service

import (
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// the context use is in the view once the runtime reports it, with when it
// arrived, replaced by each report and announced. it is never attention and
// never recorded. a runtime that exits leaves its last figure and time, and
// the next runtime's report replaces it; one that is no longer the
// conversation's reports nothing. after mega restarts there is none.
func TestContextUseIsShownAndOutlivesTheRuntime(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	startedIn(rt, "default")
	finishTurn(rt, "a-1", "done")
	if err := r.svc.Read(conv.ID, r.view(conv.ID).LastSeq); err != nil {
		t.Fatal(err)
	}
	if view := r.view(conv.ID); view.Context != nil {
		t.Fatalf("before any report: %+v", view.Context)
	}
	recorded := len(r.events(conv.ID))
	sub := r.svc.Subscribe()
	defer sub.Close()

	before := time.Now().UTC()
	rt.Context(model.ContextUse{Tokens: 4242421, Window: 9000000, Percent: 47, CompactAt: 8000000, AutoCompact: true})
	expectChanged(t, sub)
	view := r.view(conv.ID)
	if got := view.Context; got == nil || got.Tokens != 4242421 || got.Window != 9000000 || got.Percent != 47 || got.CompactAt != 8000000 || !got.AutoCompact || got.At.Before(before) {
		t.Fatalf("context = %+v", got)
	}
	if view.Attention != model.AttentionIdle || len(workspaceOf(t, r.svc).NeedsYou) != 0 {
		t.Errorf("the context changed attention: %q", view.Attention)
	}
	// a read is a copy: changing it changes nothing held.
	view.Context.Tokens = 1
	rt.Context(model.ContextUse{Tokens: 4242422, Window: 9000000, Percent: 47})
	expectChanged(t, sub)
	if got := r.view(conv.ID).Context; got.Tokens != 4242422 || got.CompactAt != 0 || got.AutoCompact {
		t.Errorf("the second report did not replace the first: %+v", got)
	}

	// the runtime exits: the figure stays, with its time.
	held := r.view(conv.ID).Context
	rt.Exit(nil)
	waitFor(t, "the exit to be recorded", func() bool { return r.view(conv.ID).State == model.RuntimeNone })
	if got := r.view(conv.ID).Context; got == nil || *got != *held {
		t.Errorf("after the exit: %+v, want %+v", got, held)
	}
	// the gone runtime reports nothing more.
	rt.Context(model.ContextUse{Tokens: 1, Window: 2})
	if got := r.view(conv.ID).Context; got.Tokens != 4242422 {
		t.Errorf("a gone runtime's report was kept: %+v", got)
	}

	// the next runtime's report replaces it.
	if err := r.svc.Prompt(conv.ID, "two"); err != nil {
		t.Fatal(err)
	}
	next := r.fake.Last()
	if next == rt {
		t.Fatal("the prompt started no runtime")
	}
	startedIn(next, "default")
	next.Context(model.ContextUse{Tokens: 4242423, Window: 9000000, Percent: 47})
	if got := r.view(conv.ID).Context; got.Tokens != 4242423 {
		t.Errorf("the next runtime's report: %+v", got)
	}
	finishTurn(next, "a-2", "done")

	if got := len(r.events(conv.ID)); got <= recorded {
		t.Fatalf("the second turn recorded nothing: %d events", got)
	}
	for _, ev := range r.events(conv.ID) {
		if ev.Kind == model.EventNative || ev.Text == "4242421" {
			t.Errorf("a report was recorded: %+v", ev)
		}
	}
	if !r.registryLacks(t, "4242421") || !r.registryLacks(t, "4242423") {
		t.Error("the registry stores the context use")
	}

	r.restart()
	if got := r.view(conv.ID).Context; got != nil {
		t.Errorf("after a restart: %+v", got)
	}
}
