package main

import (
	"bufio"
	"context"
	"crypto/tls"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/michaelquigley/df/dl"
	"github.com/spf13/cobra"

	"github.com/michaelquigley/mega/internal/central"
	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/registry"
)

var centralCmd = &cobra.Command{
	Use:   "central",
	Short: "Run the central application, one page over several machines",
	Args:  cobra.NoArgs,
	RunE:  runCentral,
}

var centralPasswordCmd = &cobra.Command{
	Use:   "password",
	Short: "Set the username and password for central's page",
	Long: `Set up the login for central's page, or change it. Stop central first.

Every browser that is signed in is signed out.`,
	Args: cobra.NoArgs,
	RunE: runCentralPassword,
}

func init() {
	// the root's flags again, with central's own defaults in their help.
	flags := centralCmd.PersistentFlags()
	flags.StringVar(&configPath, "config", "", "Config file path (default $XDG_CONFIG_HOME/mega/central.yaml)")
	flags.StringVar(&dataPath, "data", "", "Data directory (default $XDG_DATA_HOME/mega/central)")
	flags.StringVar(&listenAddr, "listen", "", "Address to serve the HTTPS proxy on, loopback only (default 127.0.0.1:6345)")
	centralCmd.AddCommand(centralPasswordCmd)
	rootCmd.AddCommand(centralCmd)
}

func runCentral(_ *cobra.Command, _ []string) error {
	cfg, err := config.LoadCentral(configPath, dataPath, listenAddr)
	if err != nil {
		return fmt.Errorf("loading config: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return err
	}
	inst, err := startCentral(cfg)
	if err != nil {
		return err
	}
	defer inst.release()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	shutdownDone := make(chan struct{})
	go func() {
		defer close(shutdownDone)
		<-ctx.Done()
		dl.Infof("shutting down")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
		defer cancel()
		if err := inst.server.Shutdown(shutdownCtx); err != nil {
			dl.Errorf("server shutdown: %v", err)
		}
	}()

	dl.Infof("central is listening on 'http://%s', for browsers at '%s'", inst.listener.Addr(), cfg.Origin)
	if err := inst.server.Serve(inst.listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		return fmt.Errorf("serving: %w", err)
	}
	<-shutdownDone
	return nil
}

// centralInstance is a started central: its bound listener, its hold on the
// data directory, and the HTTP server not yet serving.
type centralInstance struct {
	listener net.Listener
	lock     *registry.Lock
	server   *http.Server
}

// startCentral brings central up to the point of serving. it starts no
// environment service and looks for no harness or project.
func startCentral(cfg *config.Central) (*centralInstance, error) {
	// the certificate is for the environments' listener, which opens once
	// environments can enroll; a pair that cannot be used is said now.
	if _, err := tls.LoadX509KeyPair(cfg.Quic.Certificate, cfg.Quic.Key); err != nil {
		return nil, fmt.Errorf("loading quic.certificate and quic.key, named in '%s': %w", cfg.File, err)
	}
	listener, err := net.Listen("tcp", cfg.Listen)
	if err != nil {
		if errors.Is(err, syscall.EADDRINUSE) {
			return nil, fmt.Errorf("'%s' is already in use; stop what holds it, or set listen in '%s'", cfg.Listen, cfg.File)
		}
		return nil, fmt.Errorf("binding '%s': %w", cfg.Listen, err)
	}
	lock, store, err := openCentral(cfg)
	if err != nil {
		listener.Close()
		return nil, err
	}
	inst := &centralInstance{listener: listener, lock: lock}
	if err := lock.Record("http://" + listener.Addr().String()); err != nil {
		dl.Warnf("recording this central in '%s': %v", cfg.LockPath(), err)
	}
	if store.Account() == nil {
		inst.release()
		listener.Close()
		return nil, errors.New("central has no login yet; run 'mega central password' on this machine, with the same --config and --data, to set one up")
	}
	srv, err := central.New(store, central.Options{Origin: cfg.Origin, Exit: exitCentral})
	if err != nil {
		inst.release()
		listener.Close()
		return nil, err
	}
	inst.server = &http.Server{Handler: srv.Handler(), ReadHeaderTimeout: 10 * time.Second}
	return inst, nil
}

// release lets the data directory go once nothing more will be written.
func (i *centralInstance) release() {
	if err := i.lock.Release(); err != nil {
		dl.Warnf("releasing the data directory: %v", err)
	}
}

// exitCentral ends central at the first write to its record that fails. the
// next start reads what the record holds.
func exitCentral(reason error) {
	dl.Errorf("a write to central's record failed, so central exits now: %v", reason)
	os.Exit(1)
}

// openCentral takes the hold on central's data directory and reads what it
// keeps. one process at a time has either.
func openCentral(cfg *config.Central) (*registry.Lock, *central.Store, error) {
	lock, err := registry.AcquireLock(cfg.LockPath())
	if err != nil {
		var held *registry.LockedError
		if errors.As(err, &held) {
			return nil, nil, fmt.Errorf("central is already running on the data directory '%s'; stop it first", held.Dir)
		}
		return nil, nil, err
	}
	store, err := central.Open(cfg.RecordPath())
	if err != nil {
		lock.Release()
		return nil, nil, err
	}
	return lock, store, nil
}

// runCentralPassword sets central's login up or changes it, from the
// machine central runs on. it holds the data directory, so central must be
// stopped: a running one would not see the change.
func runCentralPassword(_ *cobra.Command, _ []string) error {
	cfg, err := config.LoadCentral(configPath, dataPath, "")
	if err != nil {
		return fmt.Errorf("loading config: %w", err)
	}
	lock, store, err := openCentral(cfg)
	if err != nil {
		return err
	}
	defer lock.Release()

	in := bufio.NewReader(os.Stdin)
	current := ""
	label := "username: "
	if account := store.Account(); account != nil {
		current = account.Username
		label = fmt.Sprintf("username [%s]: ", current)
	}
	username, err := ask(in, label)
	if err != nil {
		return err
	}
	if username == "" {
		username = current
	}
	password, err := askUnseen(in, "password: ")
	if err != nil {
		return err
	}
	again, err := askUnseen(in, "password again: ")
	if err != nil {
		return err
	}
	if password != again {
		return errors.New("the two passwords differ; nothing was changed")
	}
	if err := store.SetAccount(username, password); err != nil {
		return err
	}
	fmt.Println("the login is set, and every browser is signed out; start central with 'mega central'")
	return nil
}
