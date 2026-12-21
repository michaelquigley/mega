package main

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/config"
	"github.com/michaelquigley/mega/internal/ranger/rangertest"
)

func TestMain(m *testing.M) {
	rangertest.Run()
	os.Exit(m.Run())
}

// rangerOf is the Ranger on a mega's version read, or nil.
func rangerOf(t *testing.T, url string) map[string]any {
	t.Helper()
	resp, err := http.Get(url + "/api/version")
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	body := map[string]any{}
	if err := json.NewDecoder(resp.Body).Decode(&body); err != nil {
		t.Fatal(err)
	}
	r, _ := body["ranger"].(map[string]any)
	return r
}

// awaitRanger waits for the version read to say Ranger is in state.
func awaitRanger(t *testing.T, url, state string) map[string]any {
	t.Helper()
	deadline := time.Now().Add(15 * time.Second)
	for {
		r := rangerOf(t, url)
		if r != nil && r["state"] == state {
			return r
		}
		if time.Now().After(deadline) {
			t.Fatalf("ranger is %v, want %s", r, state)
		}
		time.Sleep(20 * time.Millisecond)
	}
}

// an enabled mega starts Ranger with its first project, and at start-up
// when it has one; stops it with its last; writes its config under the
// data directory; and stops it as mega stops. a mega that has not enabled
// it says nothing of a Ranger.
func TestManagedRanger(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("SHELL", "/bin/sh")
	data := t.TempDir()
	binary := rangertest.Install(t, filepath.Join(t.TempDir(), "installed"))
	enabled := func() *config.Config {
		path := filepath.Join(t.TempDir(), "mega.yaml")
		body := fmt.Sprintf("listen: %s\ndata: %s\nclaude:\n  shim: /nonexistent\ncodex:\n  binary: /nonexistent\nranger:\n  enabled: true\n  binary: %s\n", freePort(t), data, binary)
		if err := os.WriteFile(path, []byte(body), 0o644); err != nil {
			t.Fatal(err)
		}
		cfg, err := config.Load(path, "", "")
		if err != nil {
			t.Fatal(err)
		}
		return cfg
	}
	serve := func(cfg *config.Config) (*instance, string) {
		inst, err := start(cfg)
		if err != nil {
			t.Fatal(err)
		}
		go inst.server.Serve(inst.listener)
		return inst, inst.url
	}
	end := func(inst *instance) {
		_, drained := inst.stop()
		drained()
		inst.server.Close()
		inst.release()
	}

	inst, url := serve(enabled())
	awaitRanger(t, url, "idle")
	checkout := t.TempDir()
	resp, err := http.Post(url+"/api/projects", "application/json", strings.NewReader(fmt.Sprintf(`{"name":"alpha","checkout":%q}`, checkout)))
	if err != nil || resp.StatusCode != http.StatusCreated && resp.StatusCode != http.StatusOK {
		t.Fatalf("register: %v %v", resp, err)
	}
	project := map[string]any{}
	json.NewDecoder(resp.Body).Decode(&project)
	resp.Body.Close()
	running := awaitRanger(t, url, "running")
	if running["build"] != "fake installed" {
		t.Errorf("ranger %v", running)
	}
	generated, err := os.ReadFile(filepath.Join(data, "ranger", "ranger.yaml"))
	if err != nil || !strings.Contains(string(generated), "root: "+checkout) || !strings.Contains(string(generated), fmt.Sprintf("name: %s", project["id"])) {
		t.Errorf("generated config %q, %v", generated, err)
	}
	rangerURL := inst.ranger.URL()
	end(inst)
	if _, err := http.Get(rangerURL + "/config"); err == nil {
		t.Error("Ranger outlived mega's orderly stop")
	}

	// the project is registered, so the next start starts Ranger.
	inst, url = serve(enabled())
	awaitRanger(t, url, "running")
	req, _ := http.NewRequest(http.MethodDelete, fmt.Sprintf("%s/api/projects/%s", url, project["id"]), nil)
	resp, err = http.DefaultClient.Do(req)
	if err != nil || resp.StatusCode/100 != 2 {
		t.Fatalf("remove: %v %v", resp, err)
	}
	resp.Body.Close()
	awaitRanger(t, url, "idle")
	end(inst)

	inst, url = serve(scratchConfig(t, freePort(t), data))
	if r := rangerOf(t, url); r != nil {
		t.Errorf("a mega with Ranger off reports one: %v", r)
	}
	end(inst)
}
