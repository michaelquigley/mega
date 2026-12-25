// Package ranger runs the one Ranger an enabled environment has: a child
// 'ranger serve' over the environment's registered projects, from a config
// file mega writes for it under its data directory. it keeps the process's
// address to itself and says what is running, or why nothing is. it never
// restarts Ranger on its own: a Ranger that fails to start, or exits when
// mega did not stop it, stays stopped until the operator starts it again.
package ranger

import (
	"bufio"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/harness"
)

// the states a managed Ranger is in.
const (
	// StateIdle is an enabled Ranger with no project to serve: it starts
	// when the first project is registered.
	StateIdle = "idle"
	// StateStarting is a Ranger launched and not yet announced.
	StateStarting = "starting"
	// StateRunning is a Ranger that announced its address and build.
	StateRunning = "running"
	// StateStopping is a Ranger mega has asked to exit: one being replaced or
	// stopped with the last project, until the next state, and the one mega
	// stops as it stops, for good.
	StateStopping = "stopping"
	// StateFailed is a Ranger that could not start, or exited when mega did
	// not stop it. Reason says why. the operator starts it again.
	StateFailed = "failed"
)

// Status is what the managed Ranger is now: its state, the build the running
// process announced, and why one is not running. never its address. Started is
// when the running process was launched, on mega's own clock, and stays in
// this program.
type Status struct {
	State   string
	Build   string    `dd:",+omitempty"`
	Reason  string    `dd:",+omitempty"`
	Started time.Time `dd:"-"`
}

// Project is one project Ranger serves: mega's stable local id, which is its
// name in Ranger, and its checkout, the root.
type Project struct {
	ID       string
	Checkout string
}

// default bounds on a start and a stop.
const (
	// StartTimeout is how long a launched Ranger has to announce itself.
	StartTimeout = 15 * time.Second
	// StopTimeout is how long Ranger has to exit once asked, after which it
	// is killed. its own shutdown waits up to five seconds for requests.
	StopTimeout = 7 * time.Second
)

// Options are a Manager's settings.
type Options struct {
	// Binary is the configured executable, a bare name looked up on the
	// operator's PATH or a path.
	Binary string
	// File is where the generated Ranger config is written.
	File string
	// Find resolves the operator's environment, independently of any
	// project's activation, for each start. nil, or a failed resolution,
	// uses mega's own.
	Find func(ctx context.Context) ([]string, error)
	// Where says where ranger.binary is set, for a message.
	Where string
	// StartTimeout and StopTimeout replace the defaults when set.
	StartTimeout time.Duration
	StopTimeout  time.Duration
}

// Manager runs one Ranger for its environment. its methods are safe to call
// from several goroutines.
type Manager struct {
	opts Options
	// op serializes what starts and stops the process; mu guards what is
	// read of it, so a status read never waits for a start.
	op       sync.Mutex
	mu       sync.Mutex
	projects []Project
	synced   bool
	written  string
	proc     *process
	status   Status
	closed   bool
	closing  chan struct{}
}

// process is one launched Ranger.
type process struct {
	cmd  *exec.Cmd
	url  string
	done chan struct{}
	// stopping says mega asked it to exit, so its exit is no failure.
	stopping bool
	// err is how it exited, set before done closes.
	err error
	// said holds stderr's last lines, for a reason.
	said *tail
}

// New returns a Manager that has started nothing. it starts Ranger at the
// first Sync that names a project.
func New(opts Options) *Manager {
	if opts.StartTimeout == 0 {
		opts.StartTimeout = StartTimeout
	}
	if opts.StopTimeout == 0 {
		opts.StopTimeout = StopTimeout
	}
	return &Manager{opts: opts, status: Status{State: StateIdle}, closing: make(chan struct{})}
}

// Status is the managed Ranger as it stands.
func (m *Manager) Status() Status {
	m.mu.Lock()
	defer m.mu.Unlock()
	return m.status
}

// URL is the running Ranger's address, local to this mega, or empty.
func (m *Manager) URL() string {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.status.State != StateRunning || m.proc == nil {
		return ""
	}
	return m.proc.url
}

// errors a command is refused with.
var (
	// ErrNoProjects is a start with nothing to serve.
	ErrNoProjects = errors.New("there is no registered project for Ranger to serve; it starts when one is registered")
	// ErrClosed is a start once mega is stopping.
	ErrClosed = errors.New("mega is stopping, and starts no Ranger")
)

// Sync takes the registered projects. it rewrites Ranger's config when they
// changed, which a running Ranger reads on its next request, starts Ranger
// when the first project arrives, and stops it when the last one goes. a
// Ranger that failed is left stopped. the first Sync is mega's start-up.
func (m *Manager) Sync(projects []Project) {
	m.op.Lock()
	defer m.op.Unlock()
	m.mu.Lock()
	if m.closed {
		m.mu.Unlock()
		return
	}
	m.projects = append([]Project(nil), projects...)
	m.synced = true
	idle := m.status.State == StateIdle
	m.mu.Unlock()
	if len(projects) == 0 {
		if m.stopLocked() {
			dl.Infof("ranger: stopped, since no project is registered")
		}
		m.set(Status{State: StateIdle})
		return
	}
	if err := m.write(); err != nil {
		dl.Errorf("ranger: writing its config: %v", err)
	}
	if idle {
		m.startLocked()
	}
}

// Start starts Ranger if it is not running or starting, and answers how it
// stands. it is safe to ask again: a Ranger already running is left alone.
func (m *Manager) Start() (Status, error) {
	m.op.Lock()
	defer m.op.Unlock()
	if err := m.startable(); err != nil {
		return Status{}, err
	}
	m.mu.Lock()
	running := m.proc != nil
	m.mu.Unlock()
	if !running {
		m.startLocked()
	}
	return m.answer()
}

// Restart replaces the managed Ranger: it stops the one running, if any,
// resolves the executable again and starts it, and answers how the
// replacement stands.
func (m *Manager) Restart() (Status, error) {
	m.op.Lock()
	defer m.op.Unlock()
	if err := m.startable(); err != nil {
		return Status{}, err
	}
	if m.stopLocked() {
		dl.Infof("ranger: stopped, to restart it")
	}
	m.startLocked()
	return m.answer()
}

// answer is how Ranger stands after a command, or ErrClosed for one that mega's
// stop overtook: whatever it started is stopped, or about to be.
func (m *Manager) answer() (Status, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return Status{}, ErrClosed
	}
	return m.status, nil
}

// startable refuses a command once mega is stopping or with no project.
func (m *Manager) startable() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		return ErrClosed
	}
	if len(m.projects) == 0 {
		return ErrNoProjects
	}
	return nil
}

// Close stops Ranger for good, as mega stops. nothing starts it again.
func (m *Manager) Close() {
	m.mu.Lock()
	if !m.closed {
		m.closed = true
		close(m.closing)
	}
	m.mu.Unlock()
	m.op.Lock()
	defer m.op.Unlock()
	if m.stopLocked() {
		dl.Infof("ranger: stopped, as mega stops")
	}
}

func (m *Manager) set(status Status) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.status = status
}

// failed records a Ranger that is not running, and why.
func (m *Manager) failed(reason string) {
	dl.Errorf("ranger: %s", reason)
	m.set(Status{State: StateFailed, Reason: reason})
}

// config is Ranger's config file, in the daemon's format.
type config struct {
	Projects []configProject
}

type configProject struct {
	Root string
	Name string
}

// write writes Ranger's config from the projects, when it differs from what
// was last written. callers hold op.
func (m *Manager) write() error {
	m.mu.Lock()
	cfg := &config{}
	for _, p := range m.projects {
		cfg.Projects = append(cfg.Projects, configProject{Root: p.Checkout, Name: p.ID})
	}
	m.mu.Unlock()
	body, err := dd.UnbindYAML(cfg)
	if err != nil {
		return err
	}
	text := "# written by mega for the Ranger it runs; mega rewrites it as projects change.\n" + string(body)
	if text == m.written {
		return nil
	}
	if err := durable.Replace(m.opts.File, []byte(text)); err != nil {
		return err
	}
	m.written = text
	return nil
}

// startLocked launches Ranger and waits for its announcement, or its exit,
// or the start timeout. how it went is the status. callers hold op.
func (m *Manager) startLocked() {
	m.set(Status{State: StateStarting})
	if err := m.write(); err != nil {
		m.failed(fmt.Sprintf("its config could not be written to '%s': %v", m.opts.File, err))
		return
	}
	env := m.environment()
	path, err := harness.LookPath(m.opts.Binary, env)
	if err != nil {
		m.failed(fmt.Sprintf("'%s' was not found on the operator's PATH; install Ranger, or set ranger.binary %s", m.opts.Binary, m.opts.Where))
		return
	}
	cmd := exec.Command(path, "serve", "--config", m.opts.File, "--port", "0", "--announce-json")
	cmd.Env = env
	cmd.Dir = filepath.Dir(m.opts.File)
	// a group of its own, so a Ctrl+C at mega's terminal reaches mega, which
	// stops Ranger in order.
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		m.failed(fmt.Sprintf("'%s' could not be started: %v", path, err))
		return
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		m.failed(fmt.Sprintf("'%s' could not be started: %v", path, err))
		return
	}
	if !m.launchable() {
		return
	}
	if err := cmd.Start(); err != nil {
		m.failed(fmt.Sprintf("'%s' could not be started: %v", path, err))
		return
	}
	started := time.Now()
	p := &process{cmd: cmd, done: make(chan struct{}), said: &tail{}}
	m.mu.Lock()
	m.proc = p
	m.mu.Unlock()

	announced := make(chan announced, 1)
	var reading sync.WaitGroup
	reading.Add(2)
	go func() {
		defer reading.Done()
		readAnnouncement(stdout, announced)
	}()
	go func() {
		defer reading.Done()
		relay(stderr, p.said)
	}()
	go func() {
		// the pipes are read to their end before Wait closes them, and the
		// exit is accounted for before anyone waiting on done hears of it.
		reading.Wait()
		p.err = cmd.Wait()
		m.exited(p)
		close(p.done)
	}()

	timer := time.NewTimer(m.opts.StartTimeout)
	defer timer.Stop()
	select {
	case a, ok := <-announced:
		if !ok {
			// stdout closed with no line, and the exit says why.
			<-p.done
			return
		}
		if a.err != nil {
			m.stopLocked()
			m.failed(fmt.Sprintf("'%s' announced what mega could not read (%v); is it a Ranger that supports --announce-json?", path, a.err))
			return
		}
		// an announcement that mega's stop overtook is never shown running.
		m.mu.Lock()
		closed := m.closed
		current := m.proc == p && !closed
		if current {
			p.url = a.URL
			m.status = Status{State: StateRunning, Build: a.Build, Started: started}
		}
		count := len(m.projects)
		m.mu.Unlock()
		if closed {
			m.stopLocked()
			return
		}
		if current {
			dl.Infof("ranger: '%s' running, build '%s', serving %d projects at '%s'", path, a.Build, count, a.URL)
		}
	case <-p.done:
	case <-timer.C:
		m.stopLocked()
		m.failed(fmt.Sprintf("'%s' did not announce its address within %s, so it was stopped", path, m.opts.StartTimeout))
	case <-m.closing:
		m.stopLocked()
	}
}

// launchable is whether a launch may go ahead: none does once mega's stop
// has begun, and the status then says it is stopping.
func (m *Manager) launchable() bool {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.closed {
		m.status = Status{State: StateStopping}
		return false
	}
	return true
}

// exited follows a process's exit. one mega stopped is no news. any other
// is a failure: before its announcement, a Ranger that could not start,
// whose last word on stderr says why, and after it, one that stopped
// unexpectedly, whose last word is whatever it logged last, perhaps its
// address, so it is left in mega's log.
func (m *Manager) exited(p *process) {
	m.mu.Lock()
	unexpected := m.proc == p && !p.stopping
	reason := ""
	if unexpected {
		if m.status.State == StateRunning {
			reason = fmt.Sprintf("Ranger stopped unexpectedly (%s); mega's log has what it said", exitOf(p.err))
		} else {
			reason = fmt.Sprintf("Ranger exited before announcing its address (%s)%s", exitOf(p.err), p.said.reason())
		}
		// the process and the status change together, so a start that
		// follows finds both and is never overwritten by this exit.
		m.proc = nil
		m.status = Status{State: StateFailed, Reason: reason}
	}
	m.mu.Unlock()
	if unexpected {
		dl.Errorf("ranger: %s", reason)
	}
}

// stopLocked asks the running Ranger to exit, kills it after the stop
// timeout, and waits for it. it reports whether there was one. callers hold
// op.
func (m *Manager) stopLocked() bool {
	m.mu.Lock()
	p := m.proc
	m.proc = nil
	if p != nil {
		// from here it is not shown running: its exit is no failure, and
		// the status says it is stopping.
		p.stopping = true
		m.status = Status{State: StateStopping}
	}
	m.mu.Unlock()
	if p == nil {
		return false
	}
	pid := p.cmd.Process.Pid
	_ = syscall.Kill(-pid, syscall.SIGTERM)
	select {
	case <-p.done:
	case <-time.After(m.opts.StopTimeout):
		dl.Warnf("ranger: did not exit within %s of being asked, so it was killed", m.opts.StopTimeout)
		_ = syscall.Kill(-pid, syscall.SIGKILL)
		<-p.done
	}
	return true
}

// environment is the operator's environment for a start, or mega's own
// where it cannot be resolved.
func (m *Manager) environment() []string {
	if m.opts.Find != nil {
		env, err := m.opts.Find(context.Background())
		if err == nil && env != nil {
			return env
		}
		dl.Warnf("ranger: the operator's environment could not be resolved, so Ranger is looked for and run in mega's own: %v", err)
	}
	return os.Environ()
}

// announcement is the line 'ranger serve --announce-json' writes once bound.
type announcement struct {
	URL   string
	Build string
}

// announced is the announcement as read, or why it could not be.
type announced struct {
	announcement
	err error
}

// readAnnouncement reads stdout's first line as the announcement, then
// drains the rest, which Ranger keeps empty. a stdout closed before a line
// closes announced.
func readAnnouncement(stdout io.Reader, out chan<- announced) {
	reader := bufio.NewReader(stdout)
	line, err := reader.ReadString('\n')
	if err != nil {
		close(out)
		_, _ = io.Copy(io.Discard, reader)
		return
	}
	a := announced{}
	if bindErr := dd.BindJSON(&a.announcement, []byte(line)); bindErr != nil {
		a.err = bindErr
	} else if !strings.HasPrefix(a.URL, "http://127.0.0.1:") || a.Build == "" {
		a.err = fmt.Errorf("want a loopback url and a build, got %q", strings.TrimSpace(line))
	}
	out <- a
	_, _ = io.Copy(io.Discard, reader)
}

// relay passes Ranger's stderr to mega's log, a line at a time, keeping the
// last lines for a reason.
func relay(stderr io.Reader, said *tail) {
	scanner := bufio.NewScanner(stderr)
	scanner.Buffer(make([]byte, 0, 4096), 64*1024)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		said.add(line)
		dl.Infof("ranger: says: %s", line)
	}
	_, _ = io.Copy(io.Discard, stderr)
}

// tail keeps the last line a process wrote to stderr.
type tail struct {
	mu   sync.Mutex
	last string
}

func (t *tail) add(line string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.last = line
}

// reason is the last line, as the end of a sentence, or nothing.
func (t *tail) reason() string {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.last == "" {
		return ""
	}
	last := t.last
	if len(last) > 300 {
		last = last[:300] + "…"
	}
	return ": " + last
}

// exitOf says how a process ended.
func exitOf(err error) string {
	if err == nil {
		return "exit status 0"
	}
	return err.Error()
}
