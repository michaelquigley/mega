package main

import (
	"context"
	"errors"
	"fmt"
	"io"
	"os/signal"
	"syscall"

	"github.com/michaelquigley/df/dl"
	"github.com/spf13/cobra"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/harness/claude"
	"github.com/michaelquigley/mega/internal/registry"
)

var setupCmd = &cobra.Command{
	Use:   "setup",
	Short: "Install what a harness needs from mega",
	Args:  cobra.NoArgs,
}

var setupClaudeCmd = &cobra.Command{
	Use:   "claude",
	Short: "Install the dependencies of mega's Claude bridge",
	Long: `Install the dependencies of mega's Claude bridge, with npm.

Stop mega first, and give this command the --config and --data that mega runs
with. It needs Node 24 and its npm. Run it before the first Claude Code
conversation and after any update of mega: it does nothing when the
dependencies are current. If it fails, run it again.`,
	Args: cobra.NoArgs,
	RunE: func(cmd *cobra.Command, _ []string) error {
		return runSetupClaude(cmd.Context(), cmd.OutOrStdout())
	},
}

func init() {
	setupCmd.AddCommand(setupClaudeCmd)
	rootCmd.AddCommand(setupCmd)
}

// newClaude is the claude harness the config describes, for the service and
// 'mega version' alike.
func newClaude(cfg *config.Config) *claude.Harness {
	return claude.New(claude.Config{
		Node:       cfg.Claude.Node,
		Shim:       cfg.Claude.Shim,
		Managed:    cfg.ClaudePath(),
		Setup:      setupCommand(cfg),
		Executable: cfg.Claude.Executable,
		Where:      cfg.Where(),
		FileRead:   cfg.FileRead,
	})
}

// setupCommand is 'mega setup claude' for this config's data directory, as
// the operator types it. the directory is always named: the shell it is
// typed in may have another default than this mega does.
func setupCommand(cfg *config.Config) string {
	command := "mega setup claude"
	if configPath != "" {
		command += " --config " + shellQuote("", cfg.File)
	}
	return command + " --data " + shellQuote("", cfg.Data)
}

// runSetupClaude installs the managed bridge's dependencies while no mega
// runs on the data directory, holding it throughout as a running one does.
func runSetupClaude(ctx context.Context, out io.Writer) error {
	cfg, err := config.Load(configPath, dataPath, listenAddr)
	if err != nil {
		return fmt.Errorf("loading config: %w", err)
	}
	fmt.Fprintf(out, "data directory: %s\n", cfg.Data)
	if cfg.Claude.Shim != "" {
		return fmt.Errorf("claude.shim is set to '%s' %s, so mega runs the bridge there and setup changes nothing; run npm ci in that directory to install its dependencies, or remove claude.shim and run setup again to use the bridge mega manages", cfg.Claude.Shim, cfg.Where())
	}
	lock, err := registry.AcquireLock(cfg.LockPath())
	var held *registry.LockedError
	if errors.As(err, &held) {
		return fmt.Errorf("a mega is running on the data directory '%s'; stop it, then run `%s` again", cfg.Data, setupCommand(cfg))
	}
	if err != nil {
		return err
	}
	defer lock.Release()
	// the address in the lock file is the last mega's, and a mega started
	// meanwhile would send the operator there.
	if err := lock.Record(""); err != nil {
		dl.Warnf("clearing the last instance from '%s': %v", cfg.LockPath(), err)
	}

	ctx, stop := signal.NotifyContext(ctx, syscall.SIGINT, syscall.SIGTERM)
	defer stop()
	ran, err := claude.Setup(ctx, cfg.ClaudePath(), cfg.Claude.Node, out)
	if err != nil {
		return fmt.Errorf("%w; once that is fixed, run `%s` again", err, setupCommand(cfg))
	}
	version, err := newClaude(cfg).SDKVersion()
	if err != nil {
		return err
	}
	if !ran {
		fmt.Fprintf(out, "Claude Agent SDK %s is already installed; nothing to do\n", version)
		return nil
	}
	fmt.Fprintf(out, "Claude Agent SDK %s is installed; start mega to use it\n", version)
	return nil
}
