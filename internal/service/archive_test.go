package service

import (
	"bytes"
	"os"
	"slices"
	"strings"
	"testing"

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
	for _, conv := range workspaceOf(r.t, r.svc).Conversations {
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
	if update := <-sub.Updates(); !update.WorkspaceChanged {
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

func TestAnArchiveIsRefusedWhileARuntimeOrARequestHoldsIt(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	refused := func(what, says string) {
		t.Helper()
		before := r.registryBytes()
		err := r.svc.Archive(conv.ID)
		wantCode(t, err, CodeConflict)
		if err == nil || !strings.Contains(err.Error(), says) {
			t.Errorf("%s: refusal = %v, want it to say %q", what, err, says)
		}
		if !bytes.Equal(r.registryBytes(), before) {
			t.Errorf("%s: the registry was written", what)
		}
		if !r.view(conv.ID).ArchivedAt.IsZero() {
			t.Errorf("%s: archived", what)
		}
	}

	refused("starting", "has a runtime")
	started(rt)
	refused("running", "has a runtime")

	id := rt.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	refused("a pending request", "pending request")
	rt.Settle(id, model.OutcomeAborted)

	rt.HoldOnClose()
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	refused("stopping", "has a runtime")
	rt.Exit(nil)
	waitFor(t, "the runtime to exit", rt.Exited)

	other := r.start("two")
	started(r.fake.Last())
	r.restart()
	conv = other
	refused("unsupervised", "resume it")
}

func TestAnArchivedConversationWithUnreadOutputLeavesNeedsYou(t *testing.T) {
	r := newRig(t)
	conv := r.released("one")
	if view := r.view(conv.ID); view.Attention != model.AttentionUnread {
		t.Fatalf("attention = %q, want unread", view.Attention)
	}
	if ws := workspaceOf(t, r.svc); !slices.Equal(ws.NeedsYou, []string{conv.ID}) {
		t.Fatalf("needs you = %v", ws.NeedsYou)
	}
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatalf("unread output stopped the archive: %v", err)
	}
	ws := workspaceOf(t, r.svc)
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
	if ws := workspaceOf(t, r.svc); !slices.Equal(ws.NeedsYou, []string{conv.ID}) {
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
	if _, err := r.svc.History(conv.ID, HistoryQuery{Turns: 1}); err != nil {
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
