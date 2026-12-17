package service

import (
	"errors"
	"os/exec"
	"path/filepath"
	"slices"
	"testing"

	"github.com/michaelquigley/mega/internal/environ"
	"github.com/michaelquigley/mega/internal/harness/pi"
	"github.com/michaelquigley/mega/internal/model"
)

// unsupervised is whether ev is an unsupervised line, the one boundary
// recovery writes.
func unsupervised(ev *model.Event) bool {
	return ev.Kind == model.EventRuntime && ev.Status == model.StatusUnsupervised
}

func TestRestartKeepsOneBoundaryWhenTheExitWasRecordedButTheRegistryStillSaysRunning(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	started(rt)
	finishTurn(rt, "reply", "done")
	// the exit is recorded, and the registry write after it fails.
	r.svc.failUpdate = func() error { return errors.New("registry write interrupted") }
	reasons := exits(r.svc)
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	exited(t, reasons)
	r.crashed()
	if view := r.view(conv.ID); view.Runtime != model.RuntimeUnsupervised {
		t.Fatalf("recovered runtime = %s", view.Runtime)
	}
	boundaries := 0
	for _, ev := range r.events(conv.ID) {
		if unsupervised(ev) {
			boundaries++
		}
	}
	if boundaries != 1 {
		t.Fatalf("timeline contains %d unsupervised lines", boundaries)
	}
	wantCode(t, r.svc.Start(conv.ID), CodeConflict)
	if err := r.svc.Resume(conv.ID); err != nil {
		t.Fatal(err)
	}
	if view := r.view(conv.ID); view.Attention != model.AttentionUnread {
		t.Fatalf("the unread reply was lost: %+v", view)
	}
}

func TestReleaseWithoutAConfirmedExitLeavesOneBoundaryAtSupervisionLoss(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	started(rt)
	rt.HoldOnClose()
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "release to close input", rt.Closed)
	if slices.ContainsFunc(r.events(conv.ID), (*model.Event).HistoryBoundary) {
		t.Fatal("recorded a boundary before exit")
	}
	r.restart()
	evs := r.events(conv.ID)
	if last := evs[len(evs)-1]; last.Status != model.StatusUnsupervised {
		t.Fatalf("last event = %+v", last)
	}
	r.restart()
	if got := r.events(conv.ID); len(got) != len(evs) {
		t.Fatal("a further restart added another unsupervised line")
	}
	rt.Exit(nil)
}

// a turn a runtime's exit cut short is not joined to the next. released in the
// middle of a turn, or exiting by itself, then prompted: the log holds the cut
// turn with no end made up for it, and paging back one turn from the newest
// crosses between the two.
func TestARuntimesExitMidTurnStartsTheNextTurnAfresh(t *testing.T) {
	for _, how := range []string{"released", "exited"} {
		t.Run(how, func(t *testing.T) {
			r := newRig(t)
			conv := r.start("first prompt")
			rt := r.fake.Last()
			started(rt)
			rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "cut short", NativeID: "a-1"})
			if how == "released" {
				if err := r.svc.Release(conv.ID); err != nil {
					t.Fatal(err)
				}
			} else {
				rt.Exit(errors.New("exit status 1"))
			}
			waitFor(t, "the runtime to exit", rt.Exited)
			if err := r.svc.Prompt(conv.ID, "second prompt"); err != nil {
				t.Fatal(err)
			}
			next := r.fake.Last()
			started(next)
			finishTurn(next, "a-2", "second reply")

			evs := r.events(conv.ID)
			ends := 0
			for _, ev := range evs {
				if ev.Kind == model.EventTurnEnd {
					ends++
				}
			}
			if ends != 1 || slices.ContainsFunc(evs, unsupervised) {
				t.Fatalf("turn ends = %d, events = %v", ends, kinds(evs))
			}
			latest, err := r.svc.History(t.Context(), conv.ID, HistoryQuery{Turns: 1})
			if err != nil {
				t.Fatal(err)
			}
			earlier, err := r.svc.History(t.Context(), conv.ID, HistoryQuery{Turns: 1, Before: latest.From})
			if err != nil {
				t.Fatal(err)
			}
			for i, page := range []History{earlier, latest} {
				var speech []string
				for _, ev := range page.Events {
					if ev.Kind == model.EventUser || ev.Kind == model.EventAssistant {
						speech = append(speech, ev.Text)
					}
				}
				want := [][]string{{"first prompt", "cut short"}, {"second prompt", "second reply"}}[i]
				if !slices.Equal(speech, want) {
					t.Errorf("page %d speech = %v, want %v", i, speech, want)
				}
			}
		})
	}
}

func TestPiRecordsBothLiveRepliesWithoutFileEntryIDs(t *testing.T) {
	node, err := exec.LookPath("node")
	if err != nil {
		t.Skip("node is not on PATH")
	}
	binary, err := filepath.Abs("../harness/pi/fake/pi")
	if err != nil {
		t.Fatal(err)
	}
	svc := newService(t, filepath.Join(t.TempDir(), "registry.yaml"), allTrusted, pi.New(pi.Config{Binary: binary}))
	resolver := svc.resolver.(*environ.Resolver)
	resolver.Base = append(resolver.Base, "PATH="+filepath.Dir(node)+":/usr/bin:/bin")
	project, err := svc.RegisterProject("pi fixture", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}
	conv, err := svc.StartConversation(project.ID, model.HarnessPi, "pi fixture", "twins", LaunchChoice{})
	if err != nil {
		t.Fatal(err)
	}
	// the prompt opens no turn: pi's own start does, a moment later, so the
	// wait is for the turn's recorded end.
	waitFor(t, "both replies to end their turn", func() bool {
		evs, _ := svc.Events(conv.ID, 0)
		return slices.ContainsFunc(evs, func(ev *model.Event) bool { return ev.Kind == model.EventTurnEnd })
	})
	evs, err := svc.Events(conv.ID, 0)
	if err != nil {
		t.Fatal(err)
	}
	var replies []string
	var result string
	for _, ev := range evs {
		switch ev.Kind {
		case model.EventAssistant:
			replies = append(replies, ev.Text)
			if ev.NativeID != "" {
				t.Errorf("invented entry id %q", ev.NativeID)
			}
		case model.EventTurnEnd:
			result = ev.Status
		}
	}
	if !slices.Equal(replies, []string{"first", "second"}) || result != model.TurnSuccess {
		t.Fatalf("replies = %v, turn = %q", replies, result)
	}
	if err := svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "pi to exit", func() bool { view, _ := svc.view(conv.ID); return view.Runtime == model.RuntimeNone })
}
