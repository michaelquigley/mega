package service

import (
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// promptAt is the time of the newest prompt mega recorded for a
// conversation.
func (r *rig) promptAt(id string) time.Time {
	r.t.Helper()
	var at time.Time
	for _, ev := range r.events(id) {
		if ev.Kind == model.EventUser && ev.Origin == model.OriginManaged {
			at = ev.At
		}
	}
	return at
}

// a conversation was last instructed when mega last sent it a prompt: the
// launch's opening prompt, then every prompt after. an answer to an approval,
// a start, a mode change, a prompt a harness reports itself and an imported
// prompt leave it as it was. it survives a restart, read back from the log.
// an answered question instructs too (TestAnsweringAQuestionInstructs).
func TestInstructedIsTheLastPromptSent(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	startedIn(rt, "default")
	opened := r.promptAt(conv.ID)
	if got := r.view(conv.ID).InstructedAt; opened.IsZero() || !got.Equal(opened) {
		t.Fatalf("after the launch: %v, the prompt at %v", got, opened)
	}
	finishTurn(rt, "a-1", "done")

	// an answer to an approval, a mode change, and a prompt the harness
	// reports itself: none instructs.
	time.Sleep(5 * time.Millisecond)
	id := rt.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	waitFor(t, "the request pending", func() bool { return len(r.view(conv.ID).Pending) == 1 })
	// denied: what the answer is does not matter here, and nothing is
	// approved that is not itself under test.
	if err := r.svc.Answer(conv.ID, id, harness.Answer{Decision: harness.DecisionDeny, Message: "the test only answers"}); err != nil {
		t.Fatal(err)
	}
	r.switchTo(conv.ID, "acceptEdits")
	rt.Emit(&model.Event{Kind: model.EventUser, Text: "a prompt the harness reported", NativeID: "h-1", Raw: map[string]any{"type": "user"}})
	if got := r.view(conv.ID).InstructedAt; !got.Equal(opened) {
		t.Errorf("an answer, a mode change or a harness's own prompt moved it: %v, was %v", got, opened)
	}

	// a prompt moves it.
	finishTurn(rt, "a-1b", "answered")
	time.Sleep(5 * time.Millisecond)
	if err := r.svc.Prompt(conv.ID, "two"); err != nil {
		t.Fatal(err)
	}
	second := r.promptAt(conv.ID)
	if got := r.view(conv.ID).InstructedAt; !second.After(opened) || !got.Equal(second) {
		t.Fatalf("after a second prompt: %v, the prompt at %v", got, second)
	}

	// a release and a start with no prompt: neither instructs.
	finishTurn(rt, "a-2", "done")
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "the runtime to exit", rt.Exited)
	if err := r.svc.Start(conv.ID); err != nil {
		t.Fatal(err)
	}
	startedIn(r.fake.Last(), "default")
	waitFor(t, "the start", func() bool { return r.view(conv.ID).State == model.RuntimeRunning })
	if got := r.view(conv.ID).InstructedAt; !got.Equal(second) {
		t.Errorf("releasing or starting moved it: %v, was %v", got, second)
	}

	// a restart reads it back from the log, past the harness's own prompt
	// kept in its timeline.
	r.restart()
	if got := r.view(conv.ID).InstructedAt; !got.Equal(second) {
		t.Errorf("after a restart: %v, want %v", got, second)
	}
	// a conversation never prompted through mega has none.
	adopted, err := r.svc.Adopt(r.project.ID, model.HarnessClaude, "terminal-9", "")
	if err == nil && !r.view(adopted.ID).InstructedAt.IsZero() {
		t.Errorf("an adopted conversation: %v", r.view(adopted.ID).InstructedAt)
	}
}

// resolvedAt is the time of the line that recorded a request's resolution.
func (r *rig) resolvedAt(id, requestID string) time.Time {
	r.t.Helper()
	for _, ev := range r.events(id) {
		if ev.Kind == model.EventRequestResolved && ev.Req != nil && ev.Req.ID == requestID {
			return ev.At
		}
	}
	r.t.Fatalf("no resolution recorded for '%s'", requestID)
	return time.Time{}
}

// a question answered instructs the conversation as a prompt does: by a
// choice or by an answer of one's own, the marker moves to the time of the
// line that recorded it, and a restart reads it back from the log. a pi
// dialog dismissed moves it too, since it is recorded as answered
// (Michael's ruling, 2026-11-30). an approval leaves it, and so does a
// question that ended any other way: aborted, expired, sent and never
// confirmed, or lost when the service stopped with it pending.
func TestAnsweringAQuestionInstructs(t *testing.T) {
	r := newRig(t)
	conv := r.start("one")
	rt := r.fake.Last()
	startedIn(rt, "default")
	marker := r.promptAt(conv.ID)
	instructed := func() time.Time { return r.view(conv.ID).InstructedAt }
	question := map[string]any{"questions": []any{map[string]any{"question": "Which?", "options": []any{map[string]any{"label": "A"}, map[string]any{"label": "B"}}}}}
	ask := func(kind string) string {
		t.Helper()
		time.Sleep(5 * time.Millisecond)
		// a question offers Dismiss, as a pi dialog does.
		payload := map[string]any{"tool": "Bash"}
		if kind == model.RequestQuestion {
			payload = map[string]any{"questions": question["questions"], "dismiss": true}
		}
		id := rt.Ask(kind, payload)
		waitFor(t, "the request pending", func() bool { return len(r.view(conv.ID).Pending) == 1 })
		return id
	}
	unmoved := func(how string) {
		t.Helper()
		if got := instructed(); !got.Equal(marker) {
			t.Errorf("%s moved it: %v, was %v", how, got, marker)
		}
	}

	// by a choice, and by an answer of one's own.
	for _, answer := range []string{"A", "an answer of my own"} {
		id := ask(model.RequestQuestion)
		if err := r.svc.Answer(conv.ID, id, harness.Answer{Answers: map[string]string{"Which?": answer}}); err != nil {
			t.Fatal(err)
		}
		at := r.resolvedAt(conv.ID, id)
		if got := instructed(); !at.After(marker) || !got.Equal(at) {
			t.Fatalf("answered %q: %v, the answer at %v, before it %v", answer, got, at, marker)
		}
		marker = at
	}

	// a pi dialog dismissed, recorded as answered.
	id := ask(model.RequestQuestion)
	if err := r.svc.Answer(conv.ID, id, harness.Answer{Decision: harness.DecisionDismiss}); err != nil {
		t.Fatal(err)
	}
	if at := r.resolvedAt(conv.ID, id); !at.After(marker) || !instructed().Equal(at) {
		t.Fatalf("dismissed: %v, the dismissal at %v, before it %v", instructed(), at, marker)
	}
	marker = instructed()

	// an approval, denied. instructs reads the request's kind, so an
	// allowed one goes the same way; nothing is approved here, since no
	// approval is under test.
	id = ask(model.RequestPermission)
	if err := r.svc.Answer(conv.ID, id, harness.Answer{Decision: harness.DecisionDeny, Message: "the test only answers"}); err != nil {
		t.Fatal(err)
	}
	unmoved("an approval denied")

	// a question the harness settled: aborted, and expired.
	for _, outcome := range []string{model.OutcomeAborted, model.OutcomeExpired} {
		id := ask(model.RequestQuestion)
		rt.Settle(id, outcome)
		waitFor(t, "the request settled", func() bool { return len(r.view(conv.ID).Pending) == 0 })
		unmoved("a question " + outcome)
	}

	// an answer sent and never confirmed, as a codex steer can be.
	rt.SettleAnswers(model.OutcomeUnconfirmed, harness.ErrUnconfirmed)
	id = ask(model.RequestQuestion)
	if err := r.svc.Answer(conv.ID, id, harness.Answer{Answers: map[string]string{"Which?": "A"}}); err == nil {
		t.Fatal("an unconfirmed answer reported no error")
	}
	unmoved("an unconfirmed answer")

	// lost: pending when the service stopped. the restart reads the marker
	// back from the log, at the last answer.
	ask(model.RequestQuestion)
	r.restart()
	if got := instructed(); !got.Equal(marker) {
		t.Errorf("after a restart: %v, want %v", got, marker)
	}
	lost := false
	for _, ev := range r.events(conv.ID) {
		lost = lost || (ev.Kind == model.EventRequestResolved && ev.Req != nil && ev.Req.Outcome == model.OutcomeLost)
	}
	if !lost {
		t.Fatal("no question was recorded lost")
	}
}
