package service

import (
	"bytes"
	"fmt"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/model"
)

// released starts a conversation, lets it reply, and releases it: no runtime,
// no request, and its reply unread.
func (r *rig) released(prompt string) ConversationView {
	r.t.Helper()
	conv := r.start(prompt)
	rt := r.fake.Last()
	started(rt)
	finishTurn(rt, "a-"+prompt, "done")
	if err := r.svc.Release(conv.ID); err != nil {
		r.t.Fatal(err)
	}
	waitFor(r.t, "the runtime to exit", rt.Exited)
	return r.view(conv.ID)
}

func (r *rig) registryBytes() []byte {
	r.t.Helper()
	body, err := os.ReadFile(r.path)
	if err != nil {
		r.t.Fatal(err)
	}
	return body
}

// order is the project's conversations as the registry lists them.
func (r *rig) order() []string {
	var ids []string
	for _, conv := range stateOf(r.t, r.svc).Conversations {
		ids = append(ids, conv.ID)
	}
	return ids
}

func TestAnArchiveHoldsAcrossARestartAndWritesNothingToTheLog(t *testing.T) {
	r := newRig(t)
	conv := r.released("one")
	before := kinds(r.events(conv.ID))

	sub := r.svc.Subscribe()
	defer sub.Close()
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatal(err)
	}
	if update := <-sub.Updates(); !update.StateChanged {
		t.Errorf("first update = %+v", update)
	}
	archivedAt := r.view(conv.ID).ArchivedAt
	if archivedAt.IsZero() {
		t.Fatal("the conversation is not archived")
	}
	if !strings.Contains(string(r.registryBytes()), "archived_at:") {
		t.Errorf("the registry does not hold the archive:\n%s", r.registryBytes())
	}
	// archiving again changes nothing, its time included.
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatal(err)
	}

	r.restart()
	view := r.view(conv.ID)
	if !view.ArchivedAt.Equal(archivedAt) {
		t.Errorf("archived at %v after the restart, want %v", view.ArchivedAt, archivedAt)
	}
	if after := kinds(r.events(conv.ID)); !slices.Equal(after, before) {
		t.Errorf("the log changed: %v, was %v", after, before)
	}
	if view.NativeID == "" {
		t.Error("the native session was let go")
	}
}

// idle starts a conversation and lets its turn end with a reply: its runtime
// running, nothing outstanding, and the reply unread.
func (r *rig) idle(prompt string) (ConversationView, *harnesstest.Runtime) {
	r.t.Helper()
	conv := r.start(prompt)
	rt := r.fake.Last()
	started(rt)
	finishTurn(rt, "a-"+prompt, "done")
	return r.view(conv.ID), rt
}

// refusedArchive asserts an archive is refused saying says, and leaves the
// conversation and its runtime as they were: nothing written, nothing
// stopped or interrupted.
func (r *rig) refusedArchive(id string, rt *harnesstest.Runtime, what, says string) {
	r.t.Helper()
	before := r.registryBytes()
	evs := len(r.events(id))
	interrupts := 0
	if rt != nil {
		interrupts = rt.Interrupts()
	}
	err := r.svc.Archive(id)
	wantCode(r.t, err, CodeConflict)
	if err == nil || !strings.Contains(err.Error(), says) {
		r.t.Errorf("%s: refusal = %v, want it to say %q", what, err, says)
	}
	if !bytes.Equal(r.registryBytes(), before) {
		r.t.Errorf("%s: the registry was written", what)
	}
	if n := len(r.events(id)); n != evs {
		r.t.Errorf("%s: %d events recorded", what, n-evs)
	}
	if !r.view(id).ArchivedAt.IsZero() {
		r.t.Errorf("%s: archived", what)
	}
	if rt != nil && (rt.Closed() || rt.Interrupts() != interrupts) {
		r.t.Errorf("%s: the runtime was stopped (closed %v, %d interrupts)", what, rt.Closed(), rt.Interrupts()-interrupts)
	}
}

func TestArchivingAnIdleRuntimeReleasesItAndArchivesInOneStep(t *testing.T) {
	r := newRig(t)
	conv, rt := r.idle("one")
	before := kinds(r.events(conv.ID))
	if view := r.view(conv.ID); view.State != StateRunning || view.Attention != model.AttentionUnread {
		t.Fatalf("before: state %q, attention %q", view.State, view.Attention)
	}

	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatalf("archiving an idle runtime: %v", err)
	}
	// the archive returns once the runtime has exited and the conversation
	// is archived, with nothing interrupted.
	if !rt.Exited() || !rt.Closed() || rt.Interrupts() != 0 || rt.Fences() == 0 {
		t.Errorf("runtime: exited %v, closed %v, %d interrupts, %d fences", rt.Exited(), rt.Closed(), rt.Interrupts(), rt.Fences())
	}
	view := r.view(conv.ID)
	if view.ArchivedAt.IsZero() || view.State != model.RuntimeNone || view.Runtime != model.RuntimeNone {
		t.Fatalf("after: archived %v, state %q, runtime %q", view.ArchivedAt, view.State, view.Runtime)
	}
	if view.NativeID != conv.NativeID || view.NativeID == "" {
		t.Errorf("native session %q, want %q", view.NativeID, conv.NativeID)
	}
	// the release is recorded as Release records it, and nothing else is.
	want := append(slices.Clone(before), "runtime:stopping", "runtime:stopped")
	if got := kinds(r.events(conv.ID)); !slices.Equal(got, want) {
		t.Errorf("events = %v, want %v", got, want)
	}
	if ws := stateOf(t, r.svc); len(ws.NeedsYou) != 0 {
		t.Errorf("needs you = %v", ws.NeedsYou)
	}

	// re-activated, it resumes its own session, its history whole.
	if err := r.svc.Reactivate(conv.ID); err != nil {
		t.Fatal(err)
	}
	if err := r.svc.Prompt(conv.ID, "again"); err != nil {
		t.Fatalf("a prompt to the re-activated conversation: %v", err)
	}
	next := r.fake.Last()
	if next == rt || next.Spec.NativeID != conv.NativeID {
		t.Errorf("resumed %q, want the conversation's own session %q", next.Spec.NativeID, conv.NativeID)
	}
	if got := kinds(r.events(conv.ID)); !slices.Equal(got[:len(want)], want) {
		t.Errorf("history = %v, want it to begin %v", got, want)
	}
}

func TestAnArchiveIsRefusedWhileWorkOrARequestHoldsItsRuntime(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()

	r.refusedArchive(conv.ID, rt, "starting", "starting")
	started(rt)
	r.refusedArchive(conv.ID, rt, "a turn in flight", "turn in flight")

	id := rt.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	r.refusedArchive(conv.ID, rt, "a pending request", "pending request")
	rt.Settle(id, model.OutcomeAborted)
	finishTurn(rt, "a-one", "done")

	rt.Background([]model.BackgroundJob{{ID: "b1", Description: "sleep"}})
	r.refusedArchive(conv.ID, rt, "a background job", "background work")
	rt.Background(nil)

	// a prompt another tab sent to the idle runtime, before the harness has
	// declared its turn: the work is the runtime's already.
	rt.HoldStarts()
	if err := r.svc.Prompt(conv.ID, "two"); err != nil {
		t.Fatal(err)
	}
	r.refusedArchive(conv.ID, rt, "a prompt whose turn has not started", "turn in flight")
	rt.StartTurn()
	r.refusedArchive(conv.ID, rt, "its turn started", "turn in flight")
	finishTurn(rt, "a-two", "done")

	rt.HoldOnClose()
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	before := r.registryBytes()
	err := r.svc.Archive(conv.ID)
	wantCode(t, err, CodeConflict)
	if err == nil || !strings.Contains(err.Error(), "stopping") || !bytes.Equal(r.registryBytes(), before) {
		t.Errorf("stopping: refusal = %v", err)
	}
	rt.Exit(nil)
	waitFor(t, "the runtime to exit", rt.Exited)

	other := r.start("three")
	started(r.fake.Last())
	r.restart()
	r.refusedArchive(other.ID, nil, "unsupervised", "resume it")
}

// a prompt the harness refused, or handled itself, settles only itself: one
// sent before it whose turn has not started still holds the archive off.
func TestAPromptRefusedOrHandledLeavesAnotherOutstandingPromptHoldingTheArchive(t *testing.T) {
	for name, settled := range map[string]error{
		"refused": fmt.Errorf("busy: %w", harness.ErrPromptRefused),
		"handled": &harness.Handled{Text: "handled by the harness"},
	} {
		t.Run(name, func(t *testing.T) {
			r := newRig(t)
			conv, rt := r.idle("one")
			rt.HoldStarts()
			if err := r.svc.Prompt(conv.ID, "two"); err != nil {
				t.Fatal(err)
			}
			rt.RefusePrompts(settled)
			r.svc.Prompt(conv.ID, "three")
			rt.RefusePrompts(nil)
			r.refusedArchive(conv.ID, rt, "the first prompt still outstanding", "turn in flight")

			// once its turn has started and ended, Archive is available again.
			rt.StartTurn()
			r.refusedArchive(conv.ID, rt, "its turn in flight", "turn in flight")
			finishTurn(rt, "a-two", "done")
			if err := r.svc.Archive(conv.ID); err != nil {
				t.Fatalf("archive once the work settled: %v", err)
			}
			if view := r.view(conv.ID); view.ArchivedAt.IsZero() || !rt.Exited() {
				t.Errorf("archived %v, runtime exited %v", view.ArchivedAt, rt.Exited())
			}
		})
	}
}

func TestAnArchiveWaitsForTheRuntimeItReleasedToExit(t *testing.T) {
	r := newRig(t)
	conv, rt := r.idle("one")
	rt.HoldOnClose()
	done := make(chan error, 1)
	go func() { done <- r.svc.Archive(conv.ID) }()
	waitFor(t, "the release", rt.Closed)

	// stopping and not yet archived; nothing new starts meanwhile.
	select {
	case err := <-done:
		t.Fatalf("the archive returned before the runtime exited: %v", err)
	case <-time.After(50 * time.Millisecond):
	}
	if view := r.view(conv.ID); view.State != StateStopping || !view.ArchivedAt.IsZero() {
		t.Errorf("while stopping: state %q, archived %v", view.State, view.ArchivedAt)
	}
	wantCode(t, r.svc.Prompt(conv.ID, "again"), CodeConflict)
	wantCode(t, r.svc.Archive(conv.ID), CodeConflict)

	rt.Exit(nil)
	if err := <-done; err != nil {
		t.Fatalf("archive: %v", err)
	}
	if view := r.view(conv.ID); view.ArchivedAt.IsZero() || view.State != model.RuntimeNone {
		t.Errorf("after the exit: state %q, archived %v", view.State, view.ArchivedAt)
	}
}

func TestAnArchiveWhoseRuntimeDoesNotExitInTimeLeavesTheConversationActive(t *testing.T) {
	r := newRig(t)
	conv, rt := r.idle("one")
	waited := archiveExit
	archiveExit = 20 * time.Millisecond
	t.Cleanup(func() { archiveExit = waited })
	rt.HoldOnClose()

	err := r.svc.Archive(conv.ID)
	wantCode(t, err, CodeConflict)
	if err == nil || !strings.Contains(err.Error(), "has not exited") {
		t.Errorf("refusal = %v", err)
	}
	if view := r.view(conv.ID); !view.ArchivedAt.IsZero() || view.State != StateStopping {
		t.Errorf("state %q, archived %v", view.State, view.ArchivedAt)
	}
	// its exit, when it comes, is ordinary, and archives nothing.
	rt.Exit(nil)
	waitFor(t, "the runtime to exit", rt.Exited)
	if view := r.view(conv.ID); !view.ArchivedAt.IsZero() || view.State != model.RuntimeNone {
		t.Errorf("after the late exit: state %q, archived %v", view.State, view.ArchivedAt)
	}
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Errorf("archiving it once stopped: %v", err)
	}
}

func TestAnArchiveWhoseRuntimeLeftProcessesRunningLeavesTheConversationActive(t *testing.T) {
	r := newRig(t)
	conv, rt := r.idle("one")
	rt.HoldOnClose()
	done := make(chan error, 1)
	go func() { done <- r.svc.Archive(conv.ID) }()
	waitFor(t, "the release", rt.Closed)
	rt.Exit(fmt.Errorf("pid 4242: %w", harness.ErrLeftRunning))

	err := <-done
	wantCode(t, err, CodeConflict)
	if err == nil || !strings.Contains(err.Error(), "did not stop cleanly") {
		t.Errorf("refusal = %v", err)
	}
	view := r.view(conv.ID)
	if !view.ArchivedAt.IsZero() || view.State != model.RuntimeNone {
		t.Errorf("state %q, archived %v", view.State, view.ArchivedAt)
	}
	evs := r.events(conv.ID)
	if last := evs[len(evs)-1]; last.Status != model.StatusError || !strings.Contains(last.Text, "left processes running") {
		t.Errorf("last event = %s %q", last.Status, last.Text)
	}
}

func TestAnArchiveLeavesARuntimeStartedAsItsLastOneExited(t *testing.T) {
	r := newRig(t)
	conv, rt := r.idle("one")
	// a prompt from another tab lands between the exit and the archive.
	r.svc.archiveExited = func() {
		if err := r.svc.Prompt(conv.ID, "two"); err != nil {
			t.Errorf("the prompt between: %v", err)
		}
	}
	err := r.svc.Archive(conv.ID)
	wantCode(t, err, CodeConflict)
	next := r.fake.Last()
	if next == rt || !rt.Exited() {
		t.Fatal("no second runtime")
	}
	if view := r.view(conv.ID); !view.ArchivedAt.IsZero() || !view.TurnActive || next.Closed() || next.Interrupts() != 0 {
		t.Errorf("archived %v, turn %v, the new runtime closed %v with %d interrupts", view.ArchivedAt, view.TurnActive, next.Closed(), next.Interrupts())
	}
}

func TestAnArchivedConversationWithUnreadOutputLeavesNeedsYou(t *testing.T) {
	r := newRig(t)
	conv := r.released("one")
	if view := r.view(conv.ID); view.Attention != model.AttentionUnread {
		t.Fatalf("attention = %q, want unread", view.Attention)
	}
	if ws := stateOf(t, r.svc); !slices.Equal(ws.NeedsYou, []string{conv.ID}) {
		t.Fatalf("needs you = %v", ws.NeedsYou)
	}
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatalf("unread output stopped the archive: %v", err)
	}
	ws := stateOf(t, r.svc)
	if len(ws.NeedsYou) != 0 {
		t.Errorf("needs you = %v", ws.NeedsYou)
	}
	if view := r.view(conv.ID); view.Attention != model.AttentionIdle {
		t.Errorf("attention = %q, want idle", view.Attention)
	}
	if !ws.Gate.Idle() {
		t.Errorf("the archived conversation holds the shutdown gate: %+v", ws.Gate)
	}

	if err := r.svc.Reactivate(conv.ID); err != nil {
		t.Fatal(err)
	}
	if ws := stateOf(t, r.svc); !slices.Equal(ws.NeedsYou, []string{conv.ID}) {
		t.Errorf("needs you after re-activating = %v", ws.NeedsYou)
	}
}

func TestAnArchivedConversationIsReadRenamedOrRemovedAndNothingElse(t *testing.T) {
	r := newRig(t)
	conv := r.released("one")
	sibling := r.released("two")
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatal(err)
	}
	launched := len(r.fake.Runtimes())
	before := kinds(r.events(conv.ID))
	written := r.registryBytes()

	wantCode(t, r.svc.Prompt(conv.ID, "again"), CodeConflict)
	wantCode(t, r.svc.Start(conv.ID), CodeConflict)
	wantCode(t, r.svc.Resume(conv.ID), CodeConflict)
	_, err := r.svc.SetPermissionMode(conv.ID, "plan")
	wantCode(t, err, CodeConflict)
	_, err = r.svc.SetModel(conv.ID, "m", "")
	wantCode(t, err, CodeConflict)
	wantCode(t, r.svc.MoveConversation(conv.ID, Place{After: sibling.ID}), CodeConflict)
	if err := r.svc.Prompt(conv.ID, "again"); err == nil || !strings.Contains(err.Error(), "archived") {
		t.Errorf("refusal = %v, want it to say the conversation is archived", err)
	}

	if n := len(r.fake.Runtimes()); n != launched {
		t.Errorf("%d runtimes launched", n-launched)
	}
	if after := kinds(r.events(conv.ID)); !slices.Equal(after, before) {
		t.Errorf("the log changed: %v, was %v", after, before)
	}
	if !bytes.Equal(r.registryBytes(), written) {
		t.Error("a refusal wrote the registry")
	}

	if err := r.svc.Read(conv.ID, r.view(conv.ID).LastSeq); err != nil {
		t.Errorf("reading: %v", err)
	}
	if _, err := r.svc.History(t.Context(), conv.ID, HistoryQuery{Turns: 1}); err != nil {
		t.Errorf("reading history: %v", err)
	}
	if view, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "parked", Types: []string{"design"}}); err != nil || view.Name != "parked" || view.ArchivedAt.IsZero() {
		t.Errorf("renaming: %+v, %v", view, err)
	}
	if err := r.svc.RemoveConversation(conv.ID); err != nil {
		t.Errorf("removing: %v", err)
	}
}

func TestAReactivatedConversationIsBackInItsPlaceAndTakesAPrompt(t *testing.T) {
	r := newRig(t)
	first := r.released("one")
	middle := r.released("two")
	last := r.released("three")
	want := []string{first.ID, middle.ID, last.ID}

	if err := r.svc.Archive(middle.ID); err != nil {
		t.Fatal(err)
	}
	// the active ones move around it meanwhile.
	if err := r.svc.MoveConversation(last.ID, Place{Before: first.ID}); err != nil {
		t.Fatal(err)
	}
	if err := r.svc.MoveConversation(last.ID, Place{After: middle.ID}); err != nil {
		t.Fatal(err)
	}
	if err := r.svc.Reactivate(middle.ID); err != nil {
		t.Fatal(err)
	}
	if got := r.order(); !slices.Equal(got, want) {
		t.Errorf("order = %v, want %v", got, want)
	}
	if !r.view(middle.ID).ArchivedAt.IsZero() {
		t.Fatal("still archived")
	}
	// re-activating an active conversation changes nothing.
	written := r.registryBytes()
	if err := r.svc.Reactivate(middle.ID); err != nil {
		t.Fatal(err)
	}
	if !bytes.Equal(r.registryBytes(), written) {
		t.Error("re-activating an active conversation wrote the registry")
	}

	if err := r.svc.Prompt(middle.ID, "again"); err != nil {
		t.Fatalf("a prompt to the re-activated conversation: %v", err)
	}
	rt := r.fake.Last()
	if rt.NativeID() != middle.NativeID {
		t.Errorf("resumed %q, want the conversation's own session %q", rt.NativeID(), middle.NativeID)
	}
}
