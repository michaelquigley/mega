package server

import (
	"net/http"
	"testing"

	"github.com/michaelquigley/mega/internal/ranger"
)

// fakeRanger answers each command with what it is set to.
type fakeRanger struct {
	status   ranger.Status
	err      error
	commands []string
}

func (f *fakeRanger) Status() ranger.Status { return f.status }

func (f *fakeRanger) Start() (ranger.Status, error) {
	f.commands = append(f.commands, "start")
	return f.status, f.err
}

func (f *fakeRanger) Restart() (ranger.Status, error) {
	f.commands = append(f.commands, "restart")
	return f.status, f.err
}

// a mega with no Ranger says nothing of one on its version read and refuses
// a command to start one.
func TestNoRanger(t *testing.T) {
	f := start(t)
	_, body := f.do(t, http.MethodGet, "/api/version", "")
	if _, ok := body["ranger"]; ok {
		t.Errorf("version names a Ranger: %v", body["ranger"])
	}
	for _, path := range []string{"/api/ranger/start", "/api/ranger/restart"} {
		status, body := f.do(t, http.MethodPost, path, "")
		if status != http.StatusNotFound || body["code"] != "not_found" {
			t.Errorf("%s: %d %v", path, status, body)
		}
	}
}

// a mega with a Ranger reports it on its version read, and answers each
// command with how Ranger stands after it: a failed start is an answer, and
// a Ranger with nothing to serve or a mega stopping is a refusal.
func TestRangerCommands(t *testing.T) {
	f, srv := build(t, nil)
	fake := &fakeRanger{status: ranger.Status{State: ranger.StateRunning, Build: "v0.1.x [developer build]"}}
	srv.SetRanger(fake)
	f.listen(t, srv)

	_, body := f.do(t, http.MethodGet, "/api/version", "")
	if got, _ := body["ranger"].(map[string]any); got["state"] != "running" || got["build"] != "v0.1.x [developer build]" || got["reason"] != nil {
		t.Errorf("ranger on the version read: %v", body["ranger"])
	}
	status, body := f.do(t, http.MethodPost, "/api/ranger/restart", "")
	if status != http.StatusOK || body["state"] != "running" || body["build"] != "v0.1.x [developer build]" {
		t.Errorf("restart: %d %v", status, body)
	}
	fake.status = ranger.Status{State: ranger.StateFailed, Reason: "'ranger' was not found"}
	status, body = f.do(t, http.MethodPost, "/api/ranger/start", "")
	if status != http.StatusOK || body["state"] != "failed" || body["reason"] != "'ranger' was not found" || body["build"] != nil {
		t.Errorf("a failed start: %d %v", status, body)
	}
	fake.err = ranger.ErrNoProjects
	if status, body = f.do(t, http.MethodPost, "/api/ranger/start", ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("no projects: %d %v", status, body)
	}
	fake.err = ranger.ErrClosed
	if status, body = f.do(t, http.MethodPost, "/api/ranger/restart", ""); status != http.StatusServiceUnavailable || body["code"] != "unavailable" {
		t.Errorf("stopping: %d %v", status, body)
	}
	if got := len(fake.commands); got != 4 {
		t.Errorf("commands %v", fake.commands)
	}
}
