package service

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/model"
)

func (r *rig) suspended() bool {
	r.t.Helper()
	for _, p := range stateOf(r.t, r.svc).Projects {
		if p.ID == r.project.ID {
			return p.Suspended
		}
	}
	r.t.Fatal("the project is not registered")
	return false
}

func (r *rig) suspend() {
	r.t.Helper()
	if err := r.svc.SuspendProject(r.project.ID); err != nil {
		r.t.Fatal(err)
	}
}

// suspending suspends in the background, for a test that holds the release.
func (r *rig) suspending() <-chan error {
	done := make(chan error, 1)
	go func() { done <- r.svc.SuspendProject(r.project.ID) }()
	return done
}

// refusedSuspend asserts a suspension is refused saying each of says, with the
// project active, nothing written and none of the runtimes asked to stop.
func (r *rig) refusedSuspend(what string, rts []*harnesstest.Runtime, says ...string) {
	r.t.Helper()
	before := r.registryBytes()
	fences := make([]int, len(rts))
	for i, rt := range rts {
		fences[i] = rt.Fences()
	}
	err := r.svc.SuspendProject(r.project.ID)
	wantCode(r.t, err, CodeConflict)
	for _, s := range says {
		if err == nil || !strings.Contains(err.Error(), s) {
			r.t.Errorf("%s: refusal = %v, want it to say %q", what, err, s)
		}
	}
	if r.suspended() || !bytes.Equal(r.registryBytes(), before) {
		r.t.Errorf("%s: the registry was written", what)
	}
	for i, rt := range rts {
		if rt.Closed() || rt.Fences() != fences[i] {
			r.t.Errorf("%s: runtime %d was stopped", what, i)
		}
	}
}

func soonDone(t *testing.T, what string, done <-chan error) error {
	t.Helper()
	select {
	case err := <-done:
		return err
	case <-time.After(5 * time.Second):
		t.Fatalf("timed out waiting for %s", what)
		return nil
	}
}

func shortSuspend(t *testing.T, d time.Duration) {
	t.Helper()
	was := suspendExit
	suspendExit = d
	t.Cleanup(func() { suspendExit = was })
}

// marks gives the project an activation that adds a line to a file outside
// the checkout each time it runs, and approves it. runs counts them.
func (r *rig) marks() (runs func() int) {
	r.t.Helper()
	marker := filepath.Join(r.t.TempDir(), "activated")
	writeEnvFile(r.t, r.project.Checkout, "echo ran >> "+marker+"\nexport MEGA_MARKER=one")
	r.approve(r.project.ID)
	return func() int {
		body, _ := os.ReadFile(marker)
		return bytes.Count(body, []byte("\n"))
	}
}

// the whole trip: two idle runtimes released together, the checkout gone for a
// while, and the project back with everything it had.
func TestASuspendedProjectComesBackAsItWas(t *testing.T) {
	r := newRig(t)
	runs := r.marks()
	read, first := r.idle("read while away")
	unread, second := r.idle("left unread")
	archived := r.released("archived")
	if err := r.svc.Archive(archived.ID); err != nil {
		t.Fatal(err)
	}
	music, err := r.svc.CreateWorkspace("Music")
	if err != nil {
		t.Fatal(err)
	}
	if _, err := r.svc.JoinWorkspace(music.ID, r.project.ID); err != nil {
		t.Fatal(err)
	}
	if _, err := r.svc.StarInWorkspace(music.ID, r.project.ID, true); err != nil {
		t.Fatal(err)
	}
	if _, err := r.svc.UpdateProject(r.project.ID, star(true)); err != nil {
		t.Fatal(err)
	}
	digest := stateOf(t, r.svc).Projects[0].EnvApproved.Digest

	first.HoldOnClose()
	second.HoldOnClose()
	done := r.suspending()
	waitFor(t, "both to be released before either exits", func() bool { return first.Closed() && second.Closed() })
	first.Exit(nil)
	if r.suspended() {
		t.Error("suspended with a runtime still to exit")
	}
	// an ordinary failure status on an idle release is a stop.
	second.Exit(errors.New("exit status 1"))
	if err := soonDone(t, "the suspension", done); err != nil {
		t.Fatal(err)
	}
	if !strings.Contains(string(r.registryBytes()), "suspended: true") {
		t.Errorf("the registry does not hold it:\n%s", r.registryBytes())
	}
	ran, launched := runs(), len(r.fake.Runtimes())

	// away: across a restart, asking for nothing, and still readable.
	away := r.project.Checkout + "-away"
	if err := os.Rename(r.project.Checkout, away); err != nil {
		t.Fatal(err)
	}
	r.restart()
	if !r.suspended() {
		t.Fatal("the suspension did not survive a restart")
	}
	if err := r.svc.SuspendProject(r.project.ID); err != nil {
		t.Errorf("suspending it again: %v", err)
	}
	if got := stateOf(t, r.svc).NeedsYou; len(got) != 0 {
		t.Errorf("a suspended project asks for attention: %v", got)
	}
	before := r.view(unread.ID)
	if before.Attention != model.AttentionIdle || !before.AttentionAt.IsZero() || before.LastSeq == 0 || before.ReadSeq == before.LastSeq {
		t.Errorf("an unread conversation of a suspended project: %+v", before)
	}
	if len(r.events(read.ID)) == 0 {
		t.Error("its history cannot be read")
	}
	if err := r.svc.Read(read.ID, r.view(read.ID).LastSeq); err != nil {
		t.Fatal(err)
	}

	// back only when asked, and only with a directory there.
	wantCode(t, r.svc.ResumeProject(r.project.ID), CodeCheckoutMissing)
	if err := os.WriteFile(r.project.Checkout, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	err = r.svc.ResumeProject(r.project.ID)
	wantCode(t, err, CodeCheckoutMissing)
	if err == nil || !strings.Contains(err.Error(), r.project.Checkout) || !strings.Contains(err.Error(), CheckoutNotDirectory) {
		t.Errorf("the refusal does not name the path and why: %v", err)
	}
	if err := os.Remove(r.project.Checkout); err != nil {
		t.Fatal(err)
	}
	if err := os.Rename(away, r.project.Checkout); err != nil {
		t.Fatal(err)
	}
	if !r.suspended() {
		t.Error("finding the checkout resumed the project")
	}
	// the file came back different.
	writeEnvFile(t, r.project.Checkout, "export MEGA_MARKER=two")
	if err := r.svc.ResumeProject(r.project.ID); err != nil {
		t.Fatal(err)
	}
	if err := r.svc.ResumeProject(r.project.ID); err != nil {
		t.Errorf("resuming it again: %v", err)
	}
	if strings.Contains(string(r.registryBytes()), "suspended") {
		t.Errorf("an active project writes the field:\n%s", r.registryBytes())
	}
	r.restart()
	state := stateOf(t, r.svc)
	if r.suspended() || !slices.Equal(state.NeedsYou, []string{unread.ID}) {
		t.Errorf("back with needs you %v, want only '%s'", state.NeedsYou, unread.ID)
	}
	if r.view(archived.ID).ArchivedAt.IsZero() {
		t.Error("the archived conversation came back active")
	}
	if w := state.Workspaces[0]; len(w.Members) != 1 || w.Members[0].ProjectID != r.project.ID || !w.Members[0].Starred || !state.Projects[0].Starred {
		t.Errorf("its places changed: %+v, %+v", w, state.Projects[0])
	}
	if got := state.Projects[0].EnvApproved.Digest; got != digest {
		t.Errorf("the approval changed to %s", got)
	}
	if runs() != ran || len(r.fake.Runtimes()) != launched {
		t.Errorf("%d activations and %d launches before anything was asked", runs()-ran, len(r.fake.Runtimes())-launched)
	}

	// work goes on under the ordinary rules, in the session it was in.
	wantCode(t, r.svc.Start(read.ID), CodeEnvironmentChanged)
	r.approve(r.project.ID)
	if err := r.svc.Start(read.ID); err != nil {
		t.Fatal(err)
	}
	if got := r.fake.Last().Spec.NativeID; got != read.NativeID || got == "" {
		t.Errorf("came back to session %q, want %q", got, read.NativeID)
	}
}

func TestARegistryFromBeforeSuspensionReadsAsActive(t *testing.T) {
	r := newRig(t)
	if strings.Contains(string(r.registryBytes()), "suspended") {
		t.Fatalf("an active project writes the field:\n%s", r.registryBytes())
	}
	r.restart()
	if r.suspended() {
		t.Error("read as suspended")
	}
}

// a background job blocks between turns too, and nothing is suspended when it
// ends but by asking again.
func TestABackgroundJobIsNamedAndNothingIsStopped(t *testing.T) {
	r := newRig(t)
	_, one := r.idle("one")
	_, two := r.idle("two")
	render, three := r.idle("the render")
	rts := []*harnesstest.Runtime{one, two, three}
	three.Background(jobs("ffmpeg -i take.mov"))
	r.refusedSuspend("a job between turns", rts, "'the render'", "ffmpeg -i take.mov")

	if err := r.svc.Prompt(render.ID, "how is it going?"); err != nil {
		t.Fatalf("the agent cannot be asked: %v", err)
	}
	three.Background(nil)
	r.refusedSuspend("the turn after it", rts, "'the render'", "turn in flight")
	finishTurn(three, "a-later", "done")
	time.Sleep(20 * time.Millisecond)
	if r.suspended() || one.Closed() {
		t.Fatal("suspended by itself once the job ended")
	}
	r.suspend()
	if !one.Exited() || !two.Exited() || !three.Exited() {
		t.Error("suspended with a runtime running")
	}
}

func TestSuspendIsRefusedBeforeAnythingIsReleased(t *testing.T) {
	r := newRig(t)
	_, idle := r.idle("idle")
	conv := r.start("busy")
	busy := r.fake.Last()
	rts := []*harnesstest.Runtime{idle, busy}
	r.refusedSuspend("starting", rts, "'busy'", "starting")
	started(busy)
	r.refusedSuspend("a turn", rts, "'busy'", "turn in flight")
	id := busy.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	r.refusedSuspend("a request", rts, "'busy'", "pending request")
	busy.Settle(id, model.OutcomeAborted)
	finishTurn(busy, "a-1", "done")

	busy.HoldStarts()
	if err := r.svc.Prompt(conv.ID, "again"); err != nil {
		t.Fatal(err)
	}
	r.refusedSuspend("a prompt whose turn has not started", rts, "'busy'", "turn in flight")
	busy.StartTurn()
	finishTurn(busy, "a-2", "done")

	inside, release := make(chan struct{}), make(chan struct{})
	busy.OnMode(func() { close(inside); <-release })
	switched := make(chan error, 1)
	go func() {
		_, err := r.svc.SetPermissionMode(conv.ID, "plan")
		switched <- err
	}()
	<-inside
	r.refusedSuspend("a mode change", rts, "'busy'", "change under way")
	close(release)
	if err := soonDone(t, "the mode change", switched); err != nil {
		t.Fatal(err)
	}

	busy.HoldOnClose()
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	waitFor(t, "its input to close", busy.Closed)
	r.refusedSuspend("stopping", rts[:1], "'busy'", "stopping")
	busy.Exit(nil)

	r.restart()
	r.refusedSuspend("unsupervised", nil, "'idle'", "lost supervision")

	wantCode(t, r.svc.SuspendProject("absent"), CodeNotFound)
	wantCode(t, r.svc.ResumeProject("absent"), CodeNotFound)
	r.svc.Shutdown(context.Background())
	wantCode(t, r.svc.SuspendProject(r.project.ID), CodeUnavailable)
	wantCode(t, r.svc.ResumeProject(r.project.ID), CodeUnavailable)
}

// what a project's conversations do not show yet holds a suspension off, and
// a removal, until it is over: a launch before its conversation exists, an
// adoption, and a helper.
func TestWorkBeingPreparedHoldsOffASuspension(t *testing.T) {
	for name, tc := range map[string]struct {
		hold func(r *rig, fn func())
		work func(r *rig) error
		left int // conversations once it is over
	}{
		"a launch": {
			hold: func(r *rig, fn func()) { r.fake.OnModels(fn) },
			work: func(r *rig) error { _, err := r.startIn(r.project.ID, "go"); return err },
			left: 2,
		},
		"an adoption": {
			hold: func(r *rig, fn func()) { r.fake.OnHistory(fn) },
			work: func(r *rig) error {
				_, err := r.svc.Adopt(r.project.ID, model.HarnessClaude, "terminal", "")
				return err
			},
			left: 2,
		},
		"a model list": {
			hold: func(r *rig, fn func()) { r.fake.OnModels(fn) },
			work: func(r *rig) error { _, err := r.svc.Models(r.project.ID, model.HarnessClaude); return err },
			left: 1,
		},
	} {
		t.Run(name, func(t *testing.T) {
			r := newRig(t)
			_, idle := r.idle("idle")
			// a list not read yet, so a launch and the helper both read it.
			waitFor(t, "the first start's list", func() bool { _, ok := r.svc.catalogs.get(model.HarnessClaude); return ok })
			r.svc.catalogs = catalogs{}
			r.fake.SetSessions([]harness.Session{{NativeID: "terminal", Preview: "terminal"}})
			inside, release := make(chan struct{}), make(chan struct{})
			held := false
			tc.hold(r, func() {
				if !held {
					held = true
					close(inside)
					<-release
				}
			})
			done := make(chan error, 1)
			go func() { done <- tc.work(r) }()
			<-inside
			r.refusedSuspend(name, []*harnesstest.Runtime{idle}, "at work in its checkout", "try again")
			close(release)
			if err := soonDone(t, name, done); err != nil {
				t.Fatal(err)
			}
			if got := len(stateOf(t, r.svc).Conversations); got != tc.left {
				t.Errorf("%d conversations after it, want %d", got, tc.left)
			}
			if name == "a launch" {
				started(r.fake.Last())
				finishTurn(r.fake.Last(), "a-go", "done")
			}
			r.suspend()
		})
	}
}

// refusesWork asserts that nothing that would work in the project's checkout
// is let through, and that none of it had any effect.
func (r *rig) refusesWork(when string, stopped ConversationView, activations func() int) {
	r.t.Helper()
	p := r.project.ID
	before, ran, places, launched := r.registryBytes(), activations(), len(r.fake.Places()), len(r.fake.Runtimes())
	digest := r.envState(p).File.Digest
	for what, work := range map[string]func() error{
		"new conversation": func() error { _, err := r.startIn(p, "go"); return err },
		"adopt":            func() error { _, err := r.svc.Adopt(p, model.HarnessClaude, "terminal", ""); return err },
		"prompt":           func() error { return r.svc.Prompt(stopped.ID, "go") },
		"start":            func() error { return r.svc.Start(stopped.ID) },
		"discover":         func() error { _, err := r.svc.DiscoverHeld(p, model.HarnessClaude); return err },
		"look":             func() error { _, err := r.svc.Look(p, model.HarnessClaude, "terminal"); return err },
		"models":           func() error { _, err := r.svc.Models(p, model.HarnessClaude); return err },
		"paths":            func() error { _, err := r.svc.Paths(p, ""); return err },
		"outside paths":    func() error { _, _, err := r.svc.OutsidePaths(p, "~/"); return err },
		"approve":          func() error { _, err := r.svc.ApproveEnvironment(p, digest); return err },
		"resolve":          func() error { _, err := r.svc.ResolveEnvironment(p, false); return err },
		"approved version": func() error { _, err := r.svc.ApprovedVersion(p); return err },
		"ranger":           func() error { _, err := r.svc.UseProject(p); return err },
	} {
		err := work()
		if ErrorCode(err) != CodeConflict || !strings.Contains(err.Error(), "suspended") {
			r.t.Errorf("%s, %s: %v", when, what, err)
		}
	}
	if !bytes.Equal(r.registryBytes(), before) || activations() != ran || len(r.fake.Places()) != places || len(r.fake.Runtimes()) != launched {
		r.t.Errorf("%s: refused work had an effect: %d activations, %d helper runs, %d launches", when, activations()-ran, len(r.fake.Places())-places, len(r.fake.Runtimes())-launched)
	}
}

func TestNoWorkIsTakenDuringOrAfterASuspension(t *testing.T) {
	r := newRig(t)
	runs := r.marks()
	r.svc.outside.dirs = []string{t.TempDir()}
	r.fake.SetSessions([]harness.Session{{NativeID: "terminal", Preview: "terminal"}})
	stopped := r.released("stopped")
	idle, rt := r.idle("idle")
	other, err := r.svc.RegisterProject("other", t.TempDir(), "")
	if err != nil {
		t.Fatal(err)
	}

	rt.HoldOnClose()
	done := r.suspending()
	waitFor(t, "the release", rt.Closed)
	r.refusesWork("while it is released", stopped, runs)
	wantCode(t, r.svc.SuspendProject(r.project.ID), CodeConflict)
	wantCode(t, r.svc.ResumeProject(r.project.ID), CodeConflict)
	wantCode(t, r.svc.RemoveProject(r.project.ID), CodeConflict)
	if _, err := r.startIn(other.ID, "elsewhere"); err != nil {
		t.Errorf("another project was held up: %v", err)
	}
	rt.Exit(nil)
	if err := soonDone(t, "the suspension", done); err != nil {
		t.Fatal(err)
	}
	r.refusesWork("suspended", stopped, runs)

	// what runs nothing goes on as ever.
	if _, err := r.svc.RenameProject(r.project.ID, "put away"); err != nil {
		t.Error(err)
	}
	if _, err := r.svc.SetEnvironmentOverride(r.project.ID, &model.EnvOverride{Ignore: true}); err != nil {
		t.Error(err)
	}
	if _, err := r.svc.SetModel(idle.ID, harnesstest.DefaultModel, "high"); err != nil {
		t.Error(err)
	}
	if err := r.svc.Archive(idle.ID); err != nil {
		t.Error(err)
	}
	if !r.suspended() {
		t.Error("something else resumed it")
	}
	if err := r.svc.RemoveProject(r.project.ID); err != nil {
		t.Errorf("removing a suspended project: %v", err)
	}
}

// a release that did not go cleanly leaves the project active, says whose it
// was and why, and leaves what stopped stopped.
func TestASuspensionIsRefusedForWhatItsReleasesLeft(t *testing.T) {
	unchecked := fmt.Errorf("%w: listing processes: no /proc", harness.ErrUnchecked)
	for name, tc := range map[string]struct {
		during func(*harnesstest.Runtime)
		exit   error
		says   []string // nil suspends
	}{
		"a failure status alone":        {exit: errors.New("exit status 1")},
		"processes left running":        {exit: fmt.Errorf("%w: pids [4242]", harness.ErrLeftRunning), says: []string{"4242"}},
		"a scan that could not be made": {exit: errors.Join(nil, unchecked), says: []string{"could not be checked"}},
		"that and a failure status":     {exit: errors.Join(errors.New("exit status 1"), unchecked), says: []string{"could not be checked"}},
		"a turn begun meanwhile":        {during: (*harnesstest.Runtime).StartTurn, says: []string{"a turn was in flight"}},
		"a job reported meanwhile": {
			during: func(rt *harnesstest.Runtime) { rt.Background(jobs("ffmpeg -i take.mov")) },
			says:   []string{"background work was running", "ffmpeg -i take.mov"},
		},
		"a job reported and finished": {
			during: func(rt *harnesstest.Runtime) { rt.Background(jobs("ls")); rt.Background(nil) },
		},
	} {
		t.Run(name, func(t *testing.T) {
			r := newRig(t)
			clean, one := r.idle("clean")
			left, two := r.idle("the render")
			two.HoldOnClose()
			done := r.suspending()
			waitFor(t, "the release", func() bool { return one.Exited() && two.Closed() })
			if tc.during != nil {
				tc.during(two)
			}
			two.Exit(tc.exit)
			err := soonDone(t, "the suspension", done)
			if tc.says == nil {
				if err != nil || !r.suspended() {
					t.Fatalf("not suspended: %v", err)
				}
				return
			}
			wantCode(t, err, CodeConflict)
			for _, s := range append(tc.says, "'the render'") {
				if err == nil || !strings.Contains(err.Error(), s) {
					t.Errorf("refusal = %v, want it to say %q", err, s)
				}
			}
			if err != nil && strings.Contains(err.Error(), "'clean'") {
				t.Errorf("the refusal blames the one that stopped cleanly: %v", err)
			}
			if r.suspended() || r.view(clean.ID).State != model.RuntimeNone || r.view(left.ID).State != model.RuntimeNone || len(r.fake.Runtimes()) != 2 {
				t.Error("the project is suspended, or a runtime came back")
			}
			// the project takes work again, and another try judges only what it
			// releases itself.
			if err := r.svc.Start(clean.ID); err != nil {
				t.Fatal(err)
			}
			started(r.fake.Last())
			r.suspend()
		})
	}
}

// one that stalls in its fence is given up on at the deadline, and its late
// exit suspends nothing.
func TestAStalledReleaseIsNamedAndNothingFollowsIt(t *testing.T) {
	shortSuspend(t, 50*time.Millisecond)
	r := newRig(t)
	_, rt := r.idle("stalled")
	stall := make(chan struct{})
	rt.OnStopping(func() { <-stall })
	err := soonDone(t, "the refusal", r.suspending())
	wantCode(t, err, CodeConflict)
	if err == nil || !strings.Contains(err.Error(), "'stalled'") || !strings.Contains(err.Error(), "has not exited yet") {
		t.Errorf("refusal = %v", err)
	}
	r.refusedSuspend("still stopping", nil, "'stalled'", "stopping")
	close(stall)
	waitFor(t, "the runtime to exit", rt.Exited)
	time.Sleep(20 * time.Millisecond)
	if r.suspended() {
		t.Fatal("suspended after it was refused")
	}
	r.suspend()
}

func TestAShutdownDuringASuspensionLeavesTheProjectActive(t *testing.T) {
	r := newRig(t)
	_, rt := r.idle("one")
	rt.HoldOnClose()
	done := r.suspending()
	waitFor(t, "the release", rt.Closed)
	stopped := make(chan struct{})
	go func() { r.svc.Shutdown(context.Background()); close(stopped) }()
	waitFor(t, "the shutdown to begin", func() bool { r.svc.mu.Lock(); defer r.svc.mu.Unlock(); return r.svc.closed })
	rt.Exit(nil)
	wantCode(t, soonDone(t, "the suspension", done), CodeUnavailable)
	<-stopped
	r.restart()
	if r.suspended() {
		t.Error("suspended by a service that was stopping")
	}
}

// a start leaves a list of models being read in the checkout after it has
// returned, which holds a suspension off as any helper does.
func TestTheListReadAfterAStartHoldsOffASuspension(t *testing.T) {
	r := newRig(t)
	conv := r.released("one")
	r.restart() // nothing listed yet, and the conversation has its effort
	inside, release := make(chan struct{}), make(chan struct{})
	r.fake.OnModels(func() { close(inside); <-release })
	if err := r.svc.Start(conv.ID); err != nil {
		t.Fatal(err)
	}
	rt := r.fake.Last()
	started(rt)
	<-inside
	r.refusedSuspend("the list", []*harnesstest.Runtime{rt}, "at work in its checkout")
	close(release)
	waitFor(t, "the list", func() bool { r.svc.mu.Lock(); defer r.svc.mu.Unlock(); return len(r.svc.uses) == 0 })
	r.suspend()
	if !rt.Exited() {
		t.Error("suspended with its runtime running")
	}
}

// a quick return looks at the checkout again: nothing read before the
// suspension answers for it.
func TestAQuickReturnReadsTheCheckoutAfresh(t *testing.T) {
	r := newRig(t)
	runs := r.marks()
	if _, err := r.svc.Paths(r.project.ID, "late"); err != nil {
		t.Fatal(err)
	}
	ran := runs()
	r.suspend()
	if err := os.WriteFile(filepath.Join(r.project.Checkout, "late.mov"), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	if err := r.svc.ResumeProject(r.project.ID); err != nil {
		t.Fatal(err)
	}
	if st := r.envState(r.project.ID); st.Resolved != nil || st.Refusal != nil || runs() != ran {
		t.Errorf("after resuming: %+v, %d activations", st, runs()-ran)
	}
	paths, err := r.svc.Paths(r.project.ID, "late")
	if err != nil || !slices.Equal(paths, []string{"late.mov"}) || runs() != ran+1 {
		t.Errorf("paths = %v, %v, after %d activations", paths, err, runs()-ran)
	}
}

// a record a suspended project should not have is not hidden: a runtime mega
// lost is still unsupervised, and still acknowledged in the usual way.
func TestSuspensionHidesNoUncertainRuntime(t *testing.T) {
	r := newRig(t)
	conv, _ := r.idle("one")
	r.svc.mu.Lock()
	_, err := r.svc.changeProjectLocked(r.project.ID, func(p *model.Project) { p.Suspended = true })
	r.svc.mu.Unlock()
	if err != nil {
		t.Fatal(err)
	}
	r.restart()
	if view := r.view(conv.ID); view.State != model.RuntimeUnsupervised || view.Attention != model.AttentionIdle {
		t.Errorf("state %q, attention %q", view.State, view.Attention)
	}
	if err := r.svc.Resume(conv.ID); err != nil {
		t.Error(err)
	}
	if !r.suspended() {
		t.Error("acknowledging the loss resumed the project")
	}
}
