package ranger

import (
	"context"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/ranger/rangertest"
)

func TestMain(m *testing.M) {
	rangertest.Run()
	// dl sets itself up at first use, which the race detector sees from two
	// goroutines at once.
	dl.Init()
	os.Exit(m.Run())
}

// rig is a Manager over a fake Ranger found on a PATH of its own, first
// then second, with the fake's behaviour set per start.
type rig struct {
	m      *Manager
	first  string
	second string
	mu     sync.Mutex
	mode   string
}

func newRig(t *testing.T, opts Options) *rig {
	t.Helper()
	root := t.TempDir()
	r := &rig{first: filepath.Join(root, "first"), second: filepath.Join(root, "second"), mode: "serve"}
	rangertest.Install(t, r.second)
	if opts.Binary == "" {
		opts.Binary = "ranger"
	}
	opts.File = filepath.Join(root, "data", "ranger", "ranger.yaml")
	opts.Where = "in the test's config"
	opts.Find = func(context.Context) ([]string, error) { return r.find() }
	r.m = New(opts)
	t.Cleanup(r.m.Close)
	return r
}

func (r *rig) find() ([]string, error) {
	r.mu.Lock()
	defer r.mu.Unlock()
	env := []string{"PATH=" + r.first + ":" + r.second, rangertest.Env + "=" + r.mode}
	if home, ok := os.LookupEnv("HOME"); ok {
		env = append(env, "HOME="+home)
	}
	return env, nil
}

func (r *rig) behave(mode string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.mode = mode
}

func (r *rig) pid() int {
	r.m.mu.Lock()
	defer r.m.mu.Unlock()
	if r.m.proc == nil {
		return 0
	}
	return r.m.proc.cmd.Process.Pid
}

// config is what the running Ranger reads of its config now.
func (r *rig) config(t *testing.T) string {
	t.Helper()
	resp, err := http.Get(r.m.URL() + "/config")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(resp.Body)
	return string(body)
}

// gone is whether the process with pid has exited and been reaped.
func gone(pid int) bool {
	return syscall.Kill(pid, 0) != nil
}

func alive(pid int) bool { return !gone(pid) }

func wantState(t *testing.T, got Status, state string) {
	t.Helper()
	if got.State != state {
		t.Fatalf("state %q (%+v), want %q", got.State, got, state)
	}
}

var (
	alpha = Project{ID: "0a1b2c3d4e5f6a7b", Checkout: "/repos/alpha"}
	beta  = Project{ID: "8c9d0e1f2a3b4c5d", Checkout: "/repos/beta"}
)

// Ranger starts with the first project, takes a changed list without a
// restart, and stops with the last; its config names each project by id at
// its checkout, and nothing starts without a project.
func TestSyncFollowsTheProjects(t *testing.T) {
	r := newRig(t, Options{})
	wantState(t, r.m.Status(), StateIdle)
	r.m.Sync(nil)
	wantState(t, r.m.Status(), StateIdle)
	if r.pid() != 0 {
		t.Fatal("a Ranger started with no project")
	}
	if _, err := r.m.Start(); !errors.Is(err, ErrNoProjects) {
		t.Fatalf("start with no project: %v", err)
	}

	r.m.Sync([]Project{alpha})
	status := r.m.Status()
	wantState(t, status, StateRunning)
	if status.Build != "fake second" || status.Reason != "" {
		t.Errorf("status %+v", status)
	}
	if !strings.HasPrefix(r.m.URL(), "http://127.0.0.1:") {
		t.Errorf("url %q", r.m.URL())
	}
	first := r.pid()
	if got := r.config(t); !strings.Contains(got, "root: /repos/alpha") || !strings.Contains(got, "name: 0a1b2c3d4e5f6a7b") || strings.Contains(got, "beta") {
		t.Errorf("config with alpha:\n%s", got)
	}
	info, err := os.Stat(r.m.opts.File)
	if err != nil || info.Mode().Perm() != 0o600 {
		t.Errorf("config file: %v, %v", info, err)
	}

	r.m.Sync([]Project{alpha, beta})
	if r.pid() != first {
		t.Fatal("a changed project list restarted Ranger")
	}
	if got := r.config(t); !strings.Contains(got, "root: /repos/alpha") || !strings.Contains(got, "root: /repos/beta") || !strings.Contains(got, "name: 8c9d0e1f2a3b4c5d") {
		t.Errorf("config with both:\n%s", got)
	}
	r.m.Sync([]Project{beta})
	if got := r.config(t); strings.Contains(got, "alpha") {
		t.Errorf("config after alpha left:\n%s", got)
	}

	r.m.Sync(nil)
	wantState(t, r.m.Status(), StateIdle)
	if !gone(first) || r.m.URL() != "" {
		t.Fatal("Ranger kept running with no project")
	}
	r.m.Sync([]Project{alpha})
	wantState(t, r.m.Status(), StateRunning)
	if r.pid() == first || r.pid() == 0 {
		t.Fatal("the first project after the last did not start Ranger again")
	}
}

// a Ranger that fails to start says why and stays stopped through project
// changes, until the operator starts it.
func TestAFailedStartWaitsForTheOperator(t *testing.T) {
	r := newRig(t, Options{})
	r.behave("fail")
	r.m.Sync([]Project{alpha})
	status := r.m.Status()
	wantState(t, status, StateFailed)
	if !strings.Contains(status.Reason, "exited before announcing its address") || !strings.Contains(status.Reason, "error: the fake was told to fail") {
		t.Errorf("reason %q", status.Reason)
	}
	r.behave("serve")
	r.m.Sync([]Project{alpha, beta})
	wantState(t, r.m.Status(), StateFailed)
	if r.pid() != 0 {
		t.Fatal("a project change started a failed Ranger")
	}
	status, err := r.m.Start()
	if err != nil {
		t.Fatal(err)
	}
	wantState(t, status, StateRunning)
	if !strings.Contains(r.config(t), "/repos/beta") {
		t.Error("the operator's start missed a project added while Ranger was stopped")
	}
}

// a binary that is not on the operator's PATH is named, with where to set
// another.
func TestAMissingBinary(t *testing.T) {
	r := newRig(t, Options{Binary: "no-such-ranger"})
	r.m.Sync([]Project{alpha})
	status := r.m.Status()
	wantState(t, status, StateFailed)
	if !strings.Contains(status.Reason, "'no-such-ranger' was not found on the operator's PATH") || !strings.Contains(status.Reason, "ranger.binary in the test's config") {
		t.Errorf("reason %q", status.Reason)
	}
}

// a Ranger that exits while running is reported, is not started again by
// mega, and starts at the operator's word.
func TestAnUnexpectedExit(t *testing.T) {
	r := newRig(t, Options{})
	r.m.Sync([]Project{alpha})
	pid := r.pid()
	if err := syscall.Kill(pid, syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	deadline := time.Now().Add(5 * time.Second)
	for r.m.Status().State == StateRunning && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	status := r.m.Status()
	wantState(t, status, StateFailed)
	if status.Reason != "Ranger stopped unexpectedly (signal: killed); mega's log has what it said" {
		t.Errorf("reason %q", status.Reason)
	}
	if r.m.URL() != "" {
		t.Error("a stopped Ranger kept its address")
	}
	time.Sleep(100 * time.Millisecond)
	r.m.Sync([]Project{alpha, beta})
	if r.pid() != 0 {
		t.Fatal("mega restarted Ranger by itself")
	}
	status, err := r.m.Start()
	if err != nil {
		t.Fatal(err)
	}
	wantState(t, status, StateRunning)
}

// a restart finds the executable again, replaces only the managed process,
// and answers the replacement's build; Start leaves a running Ranger alone.
func TestRestartFindsTheExecutableAgain(t *testing.T) {
	r := newRig(t, Options{})
	r.m.Sync([]Project{alpha})
	old := r.pid()
	status, err := r.m.Start()
	if err != nil || r.pid() != old || status.Build != "fake second" {
		t.Fatalf("start while running: %+v, %v; pid %d, was %d", status, err, r.pid(), old)
	}
	// a new build installed ahead of the old one on the PATH.
	rangertest.Install(t, r.first)
	status, err = r.m.Restart()
	if err != nil {
		t.Fatal(err)
	}
	wantState(t, status, StateRunning)
	if status.Build != "fake first" {
		t.Errorf("build after restart %q", status.Build)
	}
	if !gone(old) || r.pid() == old {
		t.Error("the old Ranger outlived its restart")
	}
	r.behave("fail")
	status, err = r.m.Restart()
	if err != nil {
		t.Fatal(err)
	}
	wantState(t, status, StateFailed)
}

// a running Ranger's status says when that process was launched, which a
// second launch of the same build changes and one that is not running has
// none of. it is not in what goes on the wire.
func TestWhenItStarted(t *testing.T) {
	r := newRig(t, Options{})
	none := func(what, state string) {
		t.Helper()
		if s := r.m.Status(); s.State != state || !s.Started.IsZero() {
			t.Errorf("%s: %+v", what, s)
		}
	}
	none("before any project", StateIdle)
	before := time.Now()
	r.m.Sync([]Project{alpha})
	first := r.m.Status()
	wantState(t, first, StateRunning)
	if first.Started.Before(before) || first.Started.After(time.Now()) {
		t.Errorf("started %s", first.Started)
	}
	r.m.Sync([]Project{alpha, beta})
	if s := r.m.Status(); s != first {
		t.Errorf("another project: %+v, was %+v", s, first)
	}
	second, err := r.m.Restart()
	if err != nil {
		t.Fatal(err)
	}
	if second.Build != first.Build || !second.Started.After(first.Started) {
		t.Errorf("the same build again: %+v, was %+v", second, first)
	}
	if wire, err := dd.UnbindJSON(&second); err != nil || strings.Contains(strings.ToLower(string(wire)), "started") {
		t.Errorf("on the wire: %s, %v", wire, err)
	}
	if err := syscall.Kill(r.pid(), syscall.SIGKILL); err != nil {
		t.Fatal(err)
	}
	awaitState(t, r.m, StateFailed)
	none("killed", StateFailed)
	if _, err := r.m.Start(); err != nil {
		t.Fatal(err)
	}
	r.m.Sync(nil)
	none("with the last project gone", StateIdle)
	r.m.Sync([]Project{alpha})
	r.m.Close()
	none("closed", StateStopping)
}

// a Ranger that never announces, or announces something else, is stopped
// and reported.
func TestABadStart(t *testing.T) {
	for mode, want := range map[string]string{
		"silent":  "did not announce its address within 300ms, so it was stopped",
		"garbage": "announced what mega could not read",
	} {
		t.Run(mode, func(t *testing.T) {
			r := newRig(t, Options{StartTimeout: 300 * time.Millisecond})
			r.behave(mode)
			r.m.Sync([]Project{alpha})
			status := r.m.Status()
			wantState(t, status, StateFailed)
			if !strings.Contains(status.Reason, want) {
				t.Errorf("reason %q", status.Reason)
			}
			if r.pid() != 0 {
				t.Error("a bad start left a process")
			}
		})
	}
}

// Close stops Ranger, killing one that will not exit, and nothing starts it
// again.
func TestClose(t *testing.T) {
	r := newRig(t, Options{StopTimeout: 200 * time.Millisecond})
	r.behave("stubborn")
	r.m.Sync([]Project{alpha})
	pid := r.pid()
	wantState(t, r.m.Status(), StateRunning)
	r.m.Close()
	if !gone(pid) {
		t.Fatal("Close left Ranger running")
	}
	if _, err := r.m.Start(); !errors.Is(err, ErrClosed) {
		t.Errorf("start after close: %v", err)
	}
	if _, err := r.m.Restart(); !errors.Is(err, ErrClosed) {
		t.Errorf("restart after close: %v", err)
	}
	r.m.Sync([]Project{alpha, beta})
	if r.pid() != 0 {
		t.Error("a sync after close started Ranger")
	}
}

// awaitState waits for the status to reach state, and gives it.
func awaitState(t *testing.T, m *Manager, state string) Status {
	t.Helper()
	deadline := time.Now().Add(5 * time.Second)
	for m.Status().State != state {
		if time.Now().After(deadline) {
			t.Fatalf("state %+v, want %q", m.Status(), state)
		}
		time.Sleep(5 * time.Millisecond)
	}
	return m.Status()
}

// once mega asks Ranger to exit, it is shown stopping and never running:
// with the last project removed, until it is idle, and as mega stops, for
// good.
func TestAStopIsNotShownRunning(t *testing.T) {
	r := newRig(t, Options{StopTimeout: 500 * time.Millisecond})
	r.behave("stubborn")
	r.m.Sync([]Project{alpha})
	pid := r.pid()
	done := make(chan struct{})
	go func() {
		r.m.Sync(nil)
		close(done)
	}()
	status := awaitState(t, r.m, StateStopping)
	if !alive(pid) || status.Build != "" || r.m.URL() != "" {
		t.Errorf("while it stops: %+v, alive %v, url %q", status, alive(pid), r.m.URL())
	}
	<-done
	wantState(t, r.m.Status(), StateIdle)

	r.m.Sync([]Project{alpha})
	pid = r.pid()
	go r.m.Close()
	awaitState(t, r.m, StateStopping)
	if !alive(pid) {
		t.Error("shown stopping only once it had gone")
	}
	deadline := time.Now().Add(5 * time.Second)
	for alive(pid) && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	wantState(t, r.m.Status(), StateStopping)
}

// a Start or Restart that mega's stop overtakes answers ErrClosed, and leaves
// nothing starting or running.
func TestAStopOvertakesAStart(t *testing.T) {
	for _, command := range []string{"start", "restart"} {
		t.Run(command, func(t *testing.T) {
			r := newRig(t, Options{StartTimeout: time.Minute})
			r.behave("fail")
			r.m.Sync([]Project{alpha})
			wantState(t, r.m.Status(), StateFailed)
			r.behave("silent")
			answered := make(chan error, 1)
			go func() {
				var err error
				if command == "start" {
					_, err = r.m.Start()
				} else {
					_, err = r.m.Restart()
				}
				answered <- err
			}()
			awaitState(t, r.m, StateStarting)
			r.m.Close()
			select {
			case err := <-answered:
				if !errors.Is(err, ErrClosed) {
					t.Errorf("answered %v, want ErrClosed", err)
				}
			case <-time.After(10 * time.Second):
				t.Fatal("the command did not answer")
			}
			if state := r.m.Status().State; state == StateStarting || state == StateRunning || r.pid() != 0 {
				t.Errorf("after the stop: %q, pid %d", state, r.pid())
			}
		})
	}
}

// TestAStopOvertakesARestart is mega's stop beginning while a Restart waits
// for the old Ranger to go: the Restart launches no replacement.
func TestAStopOvertakesARestart(t *testing.T) {
	r := newRig(t, Options{StopTimeout: time.Second})
	r.behave("stubborn")
	r.m.Sync([]Project{alpha})
	wantState(t, r.m.Status(), StateRunning)
	// found first on the PATH from here on, an executable that cannot be
	// launched: an attempt is a failure, with its reason, in the status.
	if err := os.MkdirAll(r.first, 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(r.first, "ranger"), []byte("not a program\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	r.behave("serve")
	answered := make(chan error, 1)
	go func() {
		_, err := r.m.Restart()
		answered <- err
	}()
	awaitState(t, r.m, StateStopping)
	go r.m.Close()
	for closed := false; !closed; {
		r.m.mu.Lock()
		closed = r.m.closed
		r.m.mu.Unlock()
		time.Sleep(time.Millisecond)
	}
	select {
	case err := <-answered:
		if !errors.Is(err, ErrClosed) {
			t.Errorf("answered %v, want ErrClosed", err)
		}
	case <-time.After(10 * time.Second):
		t.Fatal("the restart did not answer")
	}
	if status := r.m.Status(); status.State != StateStopping || r.pid() != 0 {
		t.Errorf("after the stop, launching nothing: %+v, pid %d", status, r.pid())
	}
}
