package main

import (
	"bytes"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/registry"
)

// setup takes the data directory the config names, leaves one a mega holds
// alone, and installs there once. mega starts without it, and says of Claude
// alone what to run.
func TestSetupClaudeBetweenTwoStarts(t *testing.T) {
	if _, err := exec.LookPath("node"); err != nil {
		t.Skip("node is not installed")
	}
	fake, err := filepath.Abs(filepath.Join("..", "..", "shim", "claude", "fake", "npm"))
	if err != nil {
		t.Fatal(err)
	}
	native, err := exec.LookPath("true")
	if err != nil {
		t.Fatal(err)
	}
	bin := t.TempDir()
	for name, target := range map[string]string{"npm": fake, "claude": native} {
		if err := os.Symlink(target, filepath.Join(bin, name)); err != nil {
			t.Fatal(err)
		}
	}
	calls := filepath.Join(bin, "calls")
	t.Setenv("PATH", bin+":"+os.Getenv("PATH"))
	t.Setenv("HOME", t.TempDir())
	t.Setenv("MEGA_FAKE_NPM_LOG", calls)
	t.Setenv("MEGA_FAKE_NPM_FAIL", filepath.Join(bin, "fail"))
	npmCalls := func() int {
		body, _ := os.ReadFile(calls)
		return strings.Count(string(body), "\n")
	}

	data := filepath.Join(t.TempDir(), "named in the config")
	file := filepath.Join(t.TempDir(), "mega.yaml")
	configure := func(body string) {
		t.Helper()
		if err := os.WriteFile(file, []byte(fmt.Sprintf("data: %s\n%s", data, body)), 0o600); err != nil {
			t.Fatal(err)
		}
	}
	configure(fmt.Sprintf("listen: %s\ncodex:\n  binary: /nonexistent\npi:\n  binary: /nonexistent\n", freePort(t)))
	saved := configPath
	configPath = file
	t.Cleanup(func() { configPath = saved })
	command := fmt.Sprintf("mega setup claude --config '%s' --data '%s'", file, data)
	setup := func() (string, error) {
		var out bytes.Buffer
		err := runSetupClaude(t.Context(), &out)
		return out.String(), err
	}
	// running starts a mega, and gives what it says of Claude and its sdk.
	running := func(during func()) (check error, sdk string) {
		t.Helper()
		cfg, err := config.Load(configPath, "", "")
		if err != nil {
			t.Fatal(err)
		}
		inst, err := start(cfg)
		if err != nil {
			t.Fatal(err)
		}
		defer inst.release()
		defer func() {
			_, drained := inst.stop()
			drained()
			inst.listener.Close() // nothing served on it here
		}()
		during()

		// the start-up shell briefly inherits the listener and the lock.
		// wait for it to return before stopping and reusing both at once.
		sub := inst.svc.Subscribe()
		defer sub.Close()
		deadline := time.After(5 * time.Second)
		for {
			found, err := inst.svc.Harnesses()
			if err != nil {
				t.Fatal(err)
			}
			if found != nil {
				break
			}
			select {
			case <-sub.Updates():
			case <-deadline:
				t.Fatal("waiting for the start-up shell")
			}
		}

		h := newClaude(cfg)
		return h.Check(os.Environ()), about(cfg, h).ClaudeSDK
	}

	check, sdk := running(func() {
		if _, err := setup(); err == nil || !strings.Contains(err.Error(), "a mega is running on the data directory '"+data+"'; stop it, then run `"+command+"` again") {
			t.Errorf("setup beside a running mega: %v", err)
		}
	})
	if check == nil || !strings.Contains(check.Error(), "run `"+command+"`") || !strings.HasPrefix(sdk, "unknown: ") {
		t.Errorf("before setup: %v, sdk %q", check, sdk)
	}
	if npmCalls() != 0 {
		t.Error("npm ran beside a running mega")
	}

	if out, err := setup(); err != nil || !strings.Contains(out, "data directory: "+data+"\n") || !strings.Contains(out, "0.0.0-fake is installed") {
		t.Errorf("setup: %q, %v", out, err)
	}
	if out, err := setup(); err != nil || !strings.Contains(out, "nothing to do") || npmCalls() != 1 {
		t.Errorf("setup again: %q, %v, npm ran %d times", out, err, npmCalls())
	}
	if holder := registry.Holder(filepath.Join(data, "lock")); holder != "" {
		t.Errorf("the lock file still names the mega that stopped: %q", holder)
	}
	if check, sdk = running(func() {}); check != nil || sdk != "0.0.0-fake" {
		t.Errorf("after setup: %v, sdk %q", check, sdk)
	}

	// the operator's own bridge is left to them.
	own := t.TempDir()
	configure("claude:\n  shim: " + own + "\n")
	if _, err := setup(); err == nil || !strings.Contains(err.Error(), "claude.shim is set to '"+own+"'") || !strings.Contains(err.Error(), "remove claude.shim") {
		t.Errorf("setup with claude.shim set: %v", err)
	}
	if entries, err := os.ReadDir(own); err != nil || len(entries) != 0 || npmCalls() != 1 {
		t.Errorf("setup touched the override: %v, %v", entries, err)
	}
}
