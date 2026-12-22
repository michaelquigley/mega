package claude

import (
	"bytes"
	"context"
	"crypto/sha256"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/durable"
	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
	shim "github.com/michaelquigley/mega/shim/claude"
)

const (
	shimScript = "shim.mjs"
	// installedFile, beside the dependencies mega manages, holds lockDigest as
	// it was when they were last installed whole.
	installedFile = "installed"
)

// sdkDir is where npm puts the agent sdk under a bridge directory.
var sdkDir = filepath.Join("node_modules", "@anthropic-ai", "claude-agent-sdk")

// lockDigest names the dependencies this build's bridge needs. a change to
// the script alone leaves it as it was, and the install valid.
var lockDigest = fmt.Sprintf("%x", sha256.Sum256(shim.Lock))

// checkInstall is why the dependencies in dir, the managed bridge's
// directory, are not the ones this build needs, or nil. it only reads, and
// little enough for every state read.
func checkInstall(dir string) error {
	digest, err := os.ReadFile(filepath.Join(dir, installedFile))
	if errors.Is(err, os.ErrNotExist) {
		return fmt.Errorf("the Claude bridge's dependencies are not installed in '%s'", dir)
	}
	if err != nil {
		return fmt.Errorf("the Claude bridge's dependencies could not be checked: %w", err)
	}
	if strings.TrimSpace(string(digest)) != lockDigest {
		return fmt.Errorf("the Claude bridge's dependencies in '%s' are not the ones this build of mega needs", dir)
	}
	for _, file := range []string{"package.json", "sdk.mjs"} {
		if _, err := os.Stat(filepath.Join(dir, sdkDir, file)); err != nil {
			return fmt.Errorf("the Claude bridge's dependencies in '%s' are incomplete: %w", dir, err)
		}
	}
	return nil
}

// Setup installs the managed bridge's locked dependencies in dir, with the
// npm on mega's own PATH, and loads the sdk with node (claude.node) before it
// counts them installed. an install this build can use already is left alone,
// and ran is false. a failure leaves none counted, for the next run to
// replace. it writes no script: the adapter does, as it runs one. callers
// hold the data directory, so no mega runs from dir meanwhile.
func Setup(ctx context.Context, dir, node string, out io.Writer) (ran bool, err error) {
	if checkInstall(dir) == nil {
		return false, nil
	}
	run, err := harness.Program(node, os.Environ())
	var missing *harness.MissingError
	if errors.As(err, &missing) {
		return false, fmt.Errorf("%s; install Node 24, or set claude.node to where it is", strings.ReplaceAll(missing.Reason, "the project's PATH", "your PATH"))
	}
	if err != nil {
		return false, err
	}
	npm, err := exec.LookPath("npm")
	if err != nil {
		return false, fmt.Errorf("npm, which comes with Node 24, was not found on your PATH: %w", err)
	}
	if err := os.Remove(filepath.Join(dir, installedFile)); err != nil && !errors.Is(err, os.ErrNotExist) {
		return false, err
	}
	for name, body := range map[string][]byte{"package.json": shim.Manifest, "package-lock.json": shim.Lock} {
		if err := durable.Replace(filepath.Join(dir, name), body); err != nil {
			return false, fmt.Errorf("writing '%s': %w", name, err)
		}
	}
	step := func(argv ...string) error {
		cmd := exec.CommandContext(ctx, argv[0], argv[1:]...)
		cmd.Dir, cmd.Stdout, cmd.Stderr = dir, out, out
		return cmd.Run()
	}
	// the optional packages are claude code builds, and mega runs the
	// operator's own.
	if err := step(npm, "ci", "--omit=optional", "--ignore-scripts", "--no-audit", "--no-fund"); err != nil {
		return true, fmt.Errorf("installing the Claude bridge's dependencies, npm ci failed: %w", err)
	}
	if err := step(append(run, "--input-type=module", "--eval", "await import('@anthropic-ai/claude-agent-sdk')")...); err != nil {
		return true, fmt.Errorf("loading the installed Claude Agent SDK with node '%s' failed: %w", node, err)
	}
	if err := durable.Replace(filepath.Join(dir, installedFile), []byte(lockDigest+"\n")); err != nil {
		return true, fmt.Errorf("recording the install: %w", err)
	}
	return true, checkInstall(dir)
}

// dir is the directory the bridge runs in: the operator's own, which wins
// even when it is broken, or the one mega manages.
func (h *Harness) dir() string {
	if h.cfg.Shim != "" {
		return h.cfg.Shim
	}
	return h.cfg.Managed
}

// checkBridge reports whether the bridge has what it runs with: its script
// and dependencies in the operator's own directory, or its dependencies in
// the managed one, whose script mega supplies as it runs it.
func (h *Harness) checkBridge() error {
	// the launch dialog takes "; install " as a reason that says what to do.
	missing := func(reason string) error {
		return &harness.MissingError{Harness: model.HarnessClaude, Executable: "the claude shim", Reason: reason}
	}
	if h.cfg.Shim == "" {
		if err := checkInstall(h.cfg.Managed); err != nil {
			return missing(fmt.Sprintf("%v; install them: stop the mega that uses it, run `%s`, then start it again", err, h.cfg.Setup))
		}
		return nil
	}
	if _, err := os.Stat(filepath.Join(h.cfg.Shim, shimScript)); err != nil {
		return missing(fmt.Sprintf("claude shim: %v", err))
	}
	if _, err := os.Stat(filepath.Join(h.cfg.Shim, sdkDir)); err != nil {
		return missing(fmt.Sprintf("claude shim dependencies are not installed in '%s', which claude.shim names; install them with npm ci there", h.cfg.Shim))
	}
	return nil
}

// prepareBridge is the directory to run the bridge in and its script there.
// in the managed one it first puts this build's script beside the
// dependencies, when another build's or none is there.
func (h *Harness) prepareBridge() (dir, script string, err error) {
	if err := h.checkBridge(); err != nil {
		return "", "", err
	}
	if h.cfg.Shim != "" {
		return h.cfg.Shim, filepath.Join(h.cfg.Shim, shimScript), nil
	}
	// the script does nothing when the path it is run by goes through a link:
	// it runs only as node's main module, which node names by its real path.
	dir, err = filepath.EvalSymlinks(h.cfg.Managed)
	if err != nil {
		return "", "", err
	}
	script = filepath.Join(dir, shimScript)
	if body, err := os.ReadFile(script); err == nil && bytes.Equal(body, shim.Script) {
		return dir, script, nil
	}
	if err := durable.Replace(script, shim.Script); err != nil {
		return "", "", fmt.Errorf("writing the Claude bridge's script: %w", err)
	}
	return dir, script, nil
}

// SDKVersion is the version of the Agent SDK installed beside the bridge, as
// that package's own package.json gives it. a managed install this build
// cannot use has none.
func (h *Harness) SDKVersion() (string, error) {
	if h.cfg.Shim == "" {
		if err := checkInstall(h.cfg.Managed); err != nil {
			return "", err
		}
	}
	pkg := &struct{ Version string }{}
	if err := dd.BindJSONFile(pkg, filepath.Join(h.dir(), sdkDir, "package.json")); err != nil {
		return "", fmt.Errorf("reading the claude agent sdk's version in '%s': %w", h.dir(), err)
	}
	if pkg.Version == "" {
		return "", fmt.Errorf("the claude agent sdk in '%s' names no version", h.dir())
	}
	return pkg.Version, nil
}
