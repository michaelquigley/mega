package claude

import (
	"bytes"
	"errors"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
	shim "github.com/michaelquigley/mega/shim/claude"
)

const setupHint = "mega setup claude --data '/d'"

// managed is a harness over a managed bridge in dir, with node and claude
// code present.
func managed(t *testing.T, dir string) *Harness {
	t.Helper()
	return New(Config{Node: "node", Managed: dir, Setup: setupHint, Executable: truePath(t)})
}

// fakeNPM puts the committed fake npm first on the PATH, beside this
// machine's node. calls reads what it was asked, and fail names the file that
// makes it fail while it exists.
func fakeNPM(t *testing.T) (calls func() []string, fail string) {
	t.Helper()
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("node is not installed")
	}
	fake, err := filepath.Abs(filepath.Join("..", "..", "..", "shim", "claude", "fake", "npm"))
	if err != nil {
		t.Fatal(err)
	}
	bin := t.TempDir()
	if err := os.Symlink(fake, filepath.Join(bin, "npm")); err != nil {
		t.Fatal(err)
	}
	log := filepath.Join(bin, "calls")
	fail = filepath.Join(bin, "fail")
	t.Setenv("PATH", bin+":"+os.Getenv("PATH"))
	t.Setenv("MEGA_FAKE_NPM_LOG", log)
	t.Setenv("MEGA_FAKE_NPM_FAIL", fail)
	return func() []string {
		data, err := os.ReadFile(log)
		if err != nil {
			return nil
		}
		return strings.Split(strings.TrimSpace(string(data)), "\n")
	}, fail
}

// needsSetup checks that the harness is refused for its bridge alone, with
// why and the command that mends it.
func needsSetup(t *testing.T, h *Harness, why string) {
	t.Helper()
	var missing *harness.MissingError
	if err := h.Check(os.Environ()); !errors.As(err, &missing) || missing.Executable != "the claude shim" || !strings.Contains(missing.Reason, why) || !strings.Contains(missing.Reason, "run `"+setupHint+"`") {
		t.Errorf("want a refusal for setup saying %q, got %v", why, err)
	}
	if version, err := h.SDKVersion(); err == nil {
		t.Errorf("an install this build cannot use reports an sdk: %q", version)
	}
}

// setup installs the embedded lockfile's dependencies once, and again only
// for another lockfile or an install that lost its sdk.
func TestSetupInstallsWhenItMust(t *testing.T) {
	calls, _ := fakeNPM(t)
	dir := filepath.Join(t.TempDir(), "data", "claude")
	h := managed(t, dir)
	needsSetup(t, h, "are not installed in '"+dir+"'")
	setup := func(want bool) {
		t.Helper()
		if ran, err := Setup(t.Context(), dir, "node", io.Discard); err != nil || ran != want {
			t.Fatalf("setup: ran %v, %v; want ran %v", ran, err, want)
		}
		if err := h.Check(os.Environ()); err != nil {
			t.Errorf("after setup: %v", err)
		}
	}
	setup(true)
	setup(false)
	if got := calls(); len(got) != 1 || got[0] != dir+": ci --omit=optional --ignore-scripts --no-audit --no-fund" {
		t.Errorf("npm was asked %q", got)
	}
	for name, want := range map[string][]byte{"package.json": shim.Manifest, "package-lock.json": shim.Lock} {
		if got, err := os.ReadFile(filepath.Join(dir, name)); err != nil || !bytes.Equal(got, want) {
			t.Errorf("%s is not the embedded one: %v", name, err)
		}
	}
	if _, err := os.Stat(filepath.Join(dir, shimScript)); !errors.Is(err, os.ErrNotExist) {
		t.Errorf("setup or a check wrote the script: %v", err)
	}
	if version, err := h.SDKVersion(); err != nil || version != "0.0.0-fake" {
		t.Errorf("sdk %q, %v", version, err)
	}

	if err := os.WriteFile(filepath.Join(dir, installedFile), []byte("another lockfile's digest\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	needsSetup(t, h, "are not the ones this build of mega needs")
	setup(true)
	if err := os.Remove(filepath.Join(dir, sdkDir, "sdk.mjs")); err != nil {
		t.Fatal(err)
	}
	needsSetup(t, h, "are incomplete")
	setup(true)
	if got := calls(); len(got) != 3 {
		t.Errorf("npm ran %d times, want 3", len(got))
	}
}

// a setup that fails, in npm or in loading what it installed, counts nothing
// installed, and the next one mends it.
func TestAFailedSetupIsRetried(t *testing.T) {
	_, fail := fakeNPM(t)
	dir := filepath.Join(t.TempDir(), "claude")
	h := managed(t, dir)
	if _, err := Setup(t.Context(), dir, "node", io.Discard); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, installedFile), []byte("older\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(fail, nil, 0o600); err != nil {
		t.Fatal(err)
	}
	var out bytes.Buffer
	if _, err := Setup(t.Context(), dir, "node", &out); err == nil || !strings.Contains(err.Error(), "npm ci failed") || !strings.Contains(out.String(), "told to fail") {
		t.Errorf("npm failing: %v, having said %q", err, out.String())
	}
	needsSetup(t, h, "are not installed")
	if err := os.Remove(fail); err != nil {
		t.Fatal(err)
	}

	broken := filepath.Join(t.TempDir(), "node")
	if err := os.WriteFile(broken, []byte("#!/bin/sh\nexit 1\n"), 0o755); err != nil {
		t.Fatal(err)
	}
	if _, err := Setup(t.Context(), dir, broken, io.Discard); err == nil || !strings.Contains(err.Error(), "loading the installed Claude Agent SDK with node '"+broken+"'") {
		t.Errorf("an sdk that does not load: %v", err)
	}
	needsSetup(t, h, "are not installed")
	if ran, err := Setup(t.Context(), dir, "node", io.Discard); err != nil || !ran {
		t.Errorf("the retry: ran %v, %v", ran, err)
	}
	if err := h.Check(os.Environ()); err != nil {
		t.Errorf("after the retry: %v", err)
	}
}

// the managed bridge runs this build's own script, put beside its
// dependencies as it is used, through a data directory that is a link too.
// what reads claude's sessions needs no claude code; what runs it is refused
// without one.
func TestTheManagedBridgeRunsThisBuildsScript(t *testing.T) {
	fakeNPM(t)
	root := t.TempDir()
	if err := os.Mkdir(filepath.Join(root, "real"), 0o700); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink("real", filepath.Join(root, "data")); err != nil {
		t.Fatal(err)
	}
	dir := filepath.Join(root, "data", "claude")
	if _, err := Setup(t.Context(), dir, "node", io.Discard); err != nil {
		t.Fatal(err)
	}
	gone := filepath.Join(root, "no", "claude")
	h := New(Config{Node: "node", Managed: dir, Setup: setupHint, Executable: gone})
	place := harness.Place{Cwd: root, Env: os.Environ(), Find: os.Environ()}
	script := filepath.Join(dir, shimScript)
	for _, before := range []string{"none", "another build's", "this build's"} {
		if before == "another build's" {
			if err := os.WriteFile(script, []byte("process.exit(3)\n"), 0o600); err != nil {
				t.Fatal(err)
			}
		}
		sessions, err := h.Discover(t.Context(), place)
		if err != nil || len(sessions) != 1 || sessions[0].Preview != "hello from the store" {
			t.Fatalf("discovery with %s script there: %+v, %v", before, sessions, err)
		}
		if got, err := os.ReadFile(script); err != nil || !bytes.Equal(got, shim.Script) {
			t.Errorf("with %s script there, the script run is not this build's: %v", before, err)
		}
		id := sessions[0].NativeID
		if look, err := h.Look(t.Context(), place, id); err != nil || look.LastReply != "hello back" {
			t.Errorf("the preview: %+v, %v", look, err)
		}
		if history, err := h.History(t.Context(), place, id); err != nil || len(history.Events) != 2 {
			t.Errorf("the history: %+v, %v", history, err)
		}
	}
	var missing *harness.MissingError
	if _, err := h.Models(t.Context(), place); !errors.As(err, &missing) || missing.Executable != gone {
		t.Errorf("the model list with no claude code: %v", err)
	}
	if _, err := h.Launch(harness.Spec{Cwd: root, Env: place.Env, Find: place.Find}, &recordingSink{}); !errors.As(err, &missing) || missing.Executable != gone {
		t.Errorf("a launch with no claude code: %v", err)
	}
}

// the operator's own bridge directory wins over a managed install that is
// ready, even when it is broken: its script and dependencies are what is
// missing, and nothing is written there.
func TestTheOperatorsBridgeWinsEvenWhenBroken(t *testing.T) {
	fakeNPM(t)
	dir := filepath.Join(t.TempDir(), "claude")
	if _, err := Setup(t.Context(), dir, "node", io.Discard); err != nil {
		t.Fatal(err)
	}
	own := t.TempDir()
	h := managed(t, dir)
	h.cfg.Shim = own
	place := harness.Place{Cwd: t.TempDir(), Env: os.Environ(), Find: os.Environ()}
	refused := func(what string) {
		t.Helper()
		var missing *harness.MissingError
		if err := h.Check(os.Environ()); !errors.As(err, &missing) || !strings.Contains(missing.Reason, what) || strings.Contains(missing.Reason, "mega setup") {
			t.Errorf("want a refusal saying %q, got %v", what, err)
		}
		if _, err := h.Discover(t.Context(), place); !errors.As(err, &missing) {
			t.Errorf("discovery: %v", err)
		}
	}
	refused("shim.mjs")
	if entries, err := os.ReadDir(own); err != nil || len(entries) != 0 {
		t.Errorf("written through the override: %v, %v", entries, err)
	}
	if err := os.WriteFile(filepath.Join(own, shimScript), nil, 0o600); err != nil {
		t.Fatal(err)
	}
	refused("not installed in '" + own + "', which claude.shim names; install them with npm ci there")
	if version, err := h.SDKVersion(); err == nil {
		t.Errorf("the managed sdk is reported for the override: %q", version)
	}
}
