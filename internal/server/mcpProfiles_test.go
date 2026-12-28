package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/model"
)

// the profiles on offer, a project's preference and a conversation's choice
// go by name, and nothing of what a server runs is in any answer or in what
// mega stores.
func TestMCPProfilesOnTheWire(t *testing.T) {
	f := start(t)
	said := []any{}
	ask := func(method, path, body string, want int) map[string]any {
		t.Helper()
		status, got := f.do(t, method, path, body)
		if status != want {
			t.Fatalf("%s %s %s: %d %v", method, path, body, status, got)
		}
		said = append(said, got)
		return got
	}
	state := ask("GET", "/api/state", "", http.StatusOK)
	if got := fmt.Sprint(state["mcp_profiles"]); got != "[map[name:Development servers:[terminus]] map[name:Studio servers:[terminus baab]]]" || state["mcp_default"] != "Development" {
		t.Errorf("on offer: %s, default %v", got, state["mcp_default"])
	}
	project := "/api/projects/" + ask("POST", "/api/projects", createBody("p", f.checkout), http.StatusCreated)["id"].(string)
	launched := ask("POST", project+"/conversations", `{"harness":"claude","prompt":"hello","mcp_profile":"Studio"}`, http.StatusCreated)
	if launched["mcp_profile"] != "Studio" {
		t.Errorf("launched: %v", launched)
	}
	rt := f.fake.Last()
	if len(rt.Spec.Servers) != 2 || rt.Spec.Servers[1].Args[0] != mcpSentinel {
		t.Errorf("the launch was given %+v", rt.Spec.Servers)
	}
	conversation := "/api/conversations/" + launched["id"].(string)
	// a runtime holds the choice, and a client that names no profile asks
	// for none, whatever is suggested.
	if got := ask("PUT", conversation+"/mcp-profile", `{"mcp_profile":""}`, http.StatusConflict); got["code"] != "conflict" {
		t.Errorf("while it runs: %v", got)
	}
	if got := ask("POST", project+"/conversations", `{"harness":"claude","prompt":"hello"}`, http.StatusCreated); got["mcp_profile"] != nil || len(f.fake.Last().Spec.Servers) != 0 {
		t.Errorf("an older launch: %v", got)
	}
	ask("POST", conversation+"/release", "", http.StatusAccepted)
	waitUntil(t, func() bool { return f.conversation(t, launched["id"].(string))["state"] == model.RuntimeNone })

	for _, at := range []string{project, conversation} {
		for _, bad := range []string{`{}`, `{"mcp_profile":null}`, `{"mcp_profile":7}`, `{"mcp_profile":["Studio"]}`, `{"mcp_profile":{"command":"/bin/true"}}`, `{"mcp_profile":"studio"}`, `nope`} {
			if got := ask("PUT", at+"/mcp-profile", bad, http.StatusBadRequest); got["code"] != "invalid" {
				t.Errorf("%s with %s: %v", at, bad, got)
			}
		}
		if got := ask("PUT", at+"/mcp-profile", `{"mcp_profile":"Development"}`, http.StatusOK); got["mcp_profile"] != "Development" {
			t.Errorf("%s chosen: %v", at, got)
		}
	}
	ask("PATCH", project, `{"name":"renamed","starred":true}`, http.StatusOK)
	state = ask("GET", "/api/state", "", http.StatusOK)
	if p := state["projects"].([]any)[0].(map[string]any); p["mcp_profile"] != "Development" || p["name"] != "renamed" {
		t.Errorf("the project after a rename: %v", p)
	}
	if c := f.conversation(t, launched["id"].(string)); c["mcp_profile"] != "Development" {
		t.Errorf("the conversation: %v", c)
	}
	for _, at := range []string{project, conversation} {
		if got := ask("PUT", at+"/mcp-profile", `{"mcp_profile":""}`, http.StatusOK); got["id"] == nil || got["mcp_profile"] != nil {
			t.Errorf("%s cleared: %v", at, got)
		}
	}
	ask("PUT", "/api/projects/nope/mcp-profile", `{"mcp_profile":""}`, http.StatusNotFound)
	ask("PUT", "/api/conversations/nope/mcp-profile", `{"mcp_profile":""}`, http.StatusNotFound)
	said = append(said, ask("GET", conversation+"/events?native=1", "", http.StatusOK))

	all, err := json.Marshal(said)
	if err != nil {
		t.Fatal(err)
	}
	stored, err := os.ReadFile(f.regPath)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(all), mcpSentinel) || strings.Contains(string(stored), mcpSentinel) {
		t.Error("what a server runs was sent or stored")
	}
}
