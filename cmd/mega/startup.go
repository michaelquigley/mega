package main

import (
	"context"
	"crypto/x509"
	"errors"
	"fmt"
	"maps"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/enrollment"
	"github.com/michaelquigley/mega/internal/environ"
	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/claude"
	"github.com/michaelquigley/mega/internal/harness/codex"
	"github.com/michaelquigley/mega/internal/harness/pi"
	"github.com/michaelquigley/mega/internal/ranger"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/server"
	"github.com/michaelquigley/mega/internal/service"
	"github.com/michaelquigley/mega/internal/snapshot"
)

// probeTimeout bounds asking whatever holds the port what it is.
const probeTimeout = time.Second

// instance is a started mega: its bound listener, its hold on the data
// directory, the service, and the guarded HTTP server not yet serving. serve
// and the daemon share it, and differ only in who serves and how they end.
type instance struct {
	cfg      *config.Config
	listener net.Listener
	lock     *registry.Lock
	svc      *service.Service
	server   *http.Server
	url      string
	// central is this mega's connection to the central application it is
	// enrolled at. with no enrollment it dials nothing.
	central *enrollment.Connector
	// ranger is the Ranger this mega runs over its projects, nil where it is
	// not enabled, and rangerDone ends its following of the projects.
	ranger     *ranger.Manager
	rangerDone chan struct{}
	rangerOnce sync.Once
}

// start brings mega up to the point of serving: the port, the lock, the
// registry and the service. it binds before touching the data directory, so
// a second instance on the same port fails without writing anything the
// running one owns, then holds the directory, so one on another port cannot
// become a second writer. either refusal names the mega already running
// where it can.
func start(cfg *config.Config) (*instance, error) {
	// every harness and every command an agent runs inherits this PATH, so it
	// is worth seeing when a tool cannot be found.
	// mega's own PATH, not what its agents get: each project resolves its own.
	dl.Infof("mega's own PATH at start-up: '%s'", os.Getenv("PATH"))
	listener, err := net.Listen("tcp", cfg.Listen)
	if err != nil {
		return nil, bindError(cfg.Listen, err)
	}
	url := "http://" + listener.Addr().String()

	lock, err := registry.AcquireLock(cfg.LockPath())
	if err != nil {
		listener.Close()
		var held *registry.LockedError
		if errors.As(err, &held) {
			if held.Holder != "" {
				refusal := fmt.Errorf("another mega is running on the data directory '%s', at '%s'; open it there, or stop it before starting this one", held.Dir, held.Holder)
				// the record is only a claim; the holder is named as running
				// only if it answers as mega.
				if isMega(strings.TrimPrefix(held.Holder, "http://")) {
					return nil, &runningError{URL: held.Holder, err: refusal}
				}
				return nil, refusal
			}
			return nil, fmt.Errorf("another mega is running on the data directory '%s'; stop it before starting this one", held.Dir)
		}
		return nil, err
	}
	if err := lock.Record(url); err != nil {
		dl.Warnf("recording this instance in '%s': %v", cfg.LockPath(), err)
	}

	reg, err := registry.Load(cfg.RegistryPath())
	if err != nil {
		lock.Release()
		listener.Close()
		return nil, fmt.Errorf("loading registry: %w", err)
	}
	resolver, err := environmentResolver(cfg.Environment)
	if err != nil {
		lock.Release()
		listener.Close()
		return nil, err
	}
	claudeHarness := newClaude(cfg)
	svc, err := service.New(reg, service.Options{
		IsUntrusted:  untrustedChecker(),
		EventLogPath: cfg.EventLogPath,
		Resolver:     resolver,
		Harnesses: []harness.Harness{
			claudeHarness,
			codex.New(codex.Config{Binary: cfg.Codex.Binary, Where: cfg.Where()}),
			pi.New(pi.Config{Binary: cfg.Pi.Binary, Where: cfg.Where(), Servers: cfg.PiServersPath()}),
		},
		Snapshots:    snapshotStore(cfg),
		SearchDirs:   cfg.PathSearch.Directories,
		ProjectsRoot: cfg.ProjectsRoot,
		Types:        cfg.Types,
		MCPProfiles:  mcpProfiles(cfg.MCP),
		MCPDefault:   cfg.MCP.Default,
		Exit:         exitAtFailedWrite,
	})
	if err != nil {
		lock.Release()
		listener.Close()
		return nil, fmt.Errorf("starting service: %w", err)
	}
	dl.Debugf("claude: node='%s' shim='%s' executable='%s' (with no shim, the bridge in '%s')", cfg.Claude.Node, cfg.Claude.Shim, cfg.Claude.Executable, cfg.ClaudePath())
	dl.Debugf("codex: binary='%s'", cfg.Codex.Binary)
	dl.Infof("project environments resolve through '%s', within %s", resolver.Shell, resolver.Timeout)
	srv := server.New(svc, about(cfg, claudeHarness))
	rangerManager := newRanger(cfg, resolver)
	rangerDone := make(chan struct{})
	if rangerManager != nil {
		srv.SetRanger(rangerManager)
		// Ranger starts in the background once the projects are read, so
		// mega serves without waiting for it, and works whatever comes of it.
		go followProjects(svc, rangerManager, rangerDone)
	}
	connector := enrollment.NewConnector(cfg.EnrollmentPath(), srv.LinkHandler(), centralRoots)
	if _, err := connector.Reload(); err != nil {
		// the work here needs no central, so mega starts without it.
		dl.Errorf("not connecting to central: %v", err)
	}
	return &instance{
		cfg:        cfg,
		listener:   listener,
		lock:       lock,
		svc:        svc,
		server:     &http.Server{Handler: srv.Handler(connector.Reload), ReadHeaderTimeout: 10 * time.Second},
		url:        url,
		central:    connector,
		ranger:     rangerManager,
		rangerDone: rangerDone,
	}, nil
}

// centralRoots are what central's certificate is verified against, nil for
// the system's. a test sets its own.
var centralRoots *x509.CertPool

// stop is the orderly stop a signal, a shutdown from a page, or the tray's
// Quit with every agent idle all run. central gets no new connection from
// its start: only the one there is can carry the stop's last word. every
// runtime is released and waited for, within service.ReleaseTimeout: each
// that exits is recorded with no runtime, and any still running stays
// recorded running, to come back unsupervised; and subscriptions are closed.
// from that close, within service.ShutdownTimeout, the connection to central
// is left open for central to end once it has heard it all. the caller
// drains the local server by the same deadline, alongside, and then waits
// for drained. a page asking keeps its answer.
func (i *instance) stop() (deadline context.Context, drained func()) {
	i.central.StopRedial()
	// Ranger stops alongside, and is waited for with the rest.
	rangerStopped := make(chan struct{})
	go func() {
		defer close(rangerStopped)
		i.stopRanger()
	}()
	release, cancel := context.WithTimeout(context.Background(), service.ReleaseTimeout)
	i.svc.Shutdown(release)
	cancel()
	i.svc.Close()
	deadline, cancel = context.WithTimeout(context.Background(), service.ShutdownTimeout)
	done := make(chan struct{})
	go func() {
		defer close(done)
		i.central.Finish(deadline)
	}()
	return deadline, func() {
		<-done
		<-rangerStopped
		cancel()
	}
}

// stopRanger stops the Ranger this mega runs, if any, and its following of
// the projects. it is safe to call again.
func (i *instance) stopRanger() {
	if i.ranger == nil {
		return
	}
	i.rangerOnce.Do(func() { close(i.rangerDone) })
	i.ranger.Close()
}

// exitAtFailedWrite ends mega at the first write to the record that fails,
// the way a crash would leave things: no runtime is released, no page is
// told, and the next start settles what this one left. the reason is in
// mega's log.
func exitAtFailedWrite(reason error) {
	dl.Errorf("a write to the record failed, so mega exits now without stopping its runtimes: %v", reason)
	os.Exit(1)
}

// release lets the data directory go once nothing more will be written, and
// no connection to central will be made again.
func (i *instance) release() {
	i.stopRanger()
	i.central.Close()
	if err := i.lock.Release(); err != nil {
		dl.Warnf("releasing the data directory: %v", err)
	}
}

// bindError explains a refused bind. a port already taken is asked what it
// is: another mega answers its state read, and is named with its
// address; anything else is only said to hold the port.
func bindError(addr string, err error) error {
	if !errors.Is(err, syscall.EADDRINUSE) {
		return fmt.Errorf("binding '%s': %w", addr, err)
	}
	if isMega(addr) {
		return &runningError{
			URL: "http://" + addr,
			err: fmt.Errorf("another mega is already running at 'http://%s'; open it there, or stop it (Quit in its tray, or Ctrl+C where it runs) before starting this one", addr),
		}
	}
	return fmt.Errorf("'%s' is already in use by another program; stop it, or set listen in the config", addr)
}

// runningError is a start refused because another mega, which answered as
// mega, already runs on the port or the data directory. serve reports it;
// the daemon hands over to it instead, opening its page.
type runningError struct {
	URL string
	err error
}

func (e *runningError) Error() string { return e.err.Error() }

// isMega reports whether what listens on addr answers as mega does: its
// state read, with the shutdown gate. a mega from before the state read was
// named answers its workspace read instead, so a route this build's read
// does not find is asked again at the older one.
func isMega(addr string) bool {
	client := &http.Client{Timeout: probeTimeout}
	answered, found := probeMega(client, "http://"+addr+"/api/state")
	if !found {
		answered, _ = probeMega(client, "http://"+addr+"/api/workspace")
	}
	return answered
}

// probeMega asks url for mega's read: whether it answered as mega, and
// whether the route was there at all (anything but a 404).
func probeMega(client *http.Client, url string) (answered, found bool) {
	resp, err := client.Get(url)
	if err != nil {
		return false, true
	}
	defer resp.Body.Close()
	if resp.StatusCode == http.StatusNotFound {
		return false, false
	}
	if resp.StatusCode != http.StatusOK {
		return false, true
	}
	probe := &megaProbe{}
	return dd.BindJSONReader(probe, resp.Body) == nil && probe.Shutdown != nil, true
}

// megaProbe is the part of mega's state read that tells it apart: the
// shutdown gate, present on every read.
type megaProbe struct {
	Shutdown *megaProbeGate
}

type megaProbeGate struct {
	Armed bool
}

// untrustedChecker binds the project trust notice to the operator's claude
// config. the notice is informational, so a config that cannot be read shows
// no notice rather than a false one.
func untrustedChecker() service.UntrustedChecker {
	claudeConfig, err := claude.DefaultConfigPath()
	if err != nil {
		dl.Warnf("trust notices disabled: %v", err)
		return func(string) bool { return false }
	}
	return func(checkout string) bool {
		trusted, err := claude.CheckoutTrusted(claudeConfig, checkout)
		if err != nil {
			dl.Warnf("reading trust state for '%s': %v", checkout, err)
			return false
		}
		return !trusted
	}
}

// environmentResolver resolves each project's environment through the
// operator's shell from a base scrubbed of mega's own environment, so a mega
// started from an activated terminal resolves as one started from the
// launcher does. the config may name another shell or timeout.
func environmentResolver(cfg config.Environment) (*environ.Resolver, error) {
	resolver := service.DefaultResolver(os.Environ())
	if cfg.Shell != "" {
		if !filepath.IsAbs(cfg.Shell) {
			return nil, fmt.Errorf("environment.shell is '%s'; it must be an absolute path", cfg.Shell)
		}
		resolver.Shell = cfg.Shell
	}
	if cfg.Timeout != "" {
		timeout, err := time.ParseDuration(cfg.Timeout)
		if err != nil || timeout <= 0 {
			return nil, fmt.Errorf("environment.timeout is '%s'; it must be a positive duration such as '10s'", cfg.Timeout)
		}
		resolver.Timeout = timeout
	}
	return resolver, nil
}

// mcpProfiles is the config's MCP profiles by name, each with its servers as
// a launch passes them.
func mcpProfiles(cfg config.MCP) []service.MCPProfile {
	var profiles []service.MCPProfile
	for _, name := range slices.Sorted(maps.Keys(cfg.Profiles)) {
		profile := service.MCPProfile{Name: name}
		for _, id := range cfg.Profiles[name] {
			server := cfg.Servers[id]
			profile.Servers = append(profile.Servers, harness.StdioServer{Name: id, Command: server.Command, Args: server.Args, EnvVars: server.EnvVars})
		}
		profiles = append(profiles, profile)
	}
	return profiles
}

// snapshotStore is the configuration snapshot store under the data
// directory, or nil when the config keeps none (snapshots.keep: 0).
func snapshotStore(cfg *config.Config) *snapshot.Store {
	if cfg.Snapshots.Keep == 0 {
		return nil
	}
	return snapshot.NewStore(snapshot.Options{Dir: cfg.SnapshotsPath(), Keep: cfg.Snapshots.Keep, KeepAtVersion: cfg.Snapshots.KeepAtVersion})
}
