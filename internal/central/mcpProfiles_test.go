package central

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/service"
)

func profileOf(name string, servers ...string) service.MCPProfile {
	p := service.MCPProfile{Name: name}
	for _, s := range servers {
		p.Servers = append(p.Servers, harness.StdioServer{Name: s, Command: "/opt/sentinel-7c1f"})
	}
	return p
}

// two machines each have a Studio, of different servers. central shows each
// its own and sends a choice to the owner alone, a view gone stale sends
// nothing, and a machine that says nothing of profiles is told from one that
// has none.
func TestProfilesAreTheirMachines(t *testing.T) {
	h := newHub(t, testStore(t))
	checkout := t.TempDir()
	one := newStationOffering(t, checkout, []service.MCPProfile{profileOf("Studio", "baab")})
	two := newStationOffering(t, checkout, []service.MCPProfile{profileOf("Studio", "hive", "terminus")})
	none := newStation(t, checkout)
	one.join(h, "fortyfive", one.api)
	two.join(h, "twentytwo", two.api)
	none.join(h, "thirty", none.api)
	// as a mega built before profiles reports.
	older := &feed{t: t, next: http.NotFoundHandler(), state: gives(strings.Replace(reporting(saying{"c0", "idle", ""}), `"mcp_profiles"`, `"never_read"`, 1))}
	h.joinServing("eleven", older)
	c := h.until("all live", func(c combined) bool {
		for _, e := range c.Environments {
			if !e.Live {
				return false
			}
		}
		return true
	})

	shown := func() (environments map[string]map[string]any, projects map[string]any, raw string) {
		t.Helper()
		a := h.ask(h.browser, "GET", "/api/state", "", nil)
		var state struct{ Environments, Projects []map[string]any }
		if err := json.Unmarshal([]byte(a.raw), &state); err != nil {
			t.Fatal(err)
		}
		environments, projects = map[string]map[string]any{}, map[string]any{}
		for _, e := range state.Environments {
			environments[e["name"].(string)] = e
		}
		for _, p := range state.Projects {
			projects[p["id"].(string)] = p["mcp_profile"]
		}
		return environments, projects, a.raw
	}
	environments, _, raw := shown()
	for name, want := range map[string]string{
		"fortyfive": "[map[name:Studio servers:[baab]]] Studio",
		"twentytwo": "[map[name:Studio servers:[hive terminus]]] Studio",
		"thirty":    "[] <nil>",
		"eleven":    "<nil> <nil>",
	} {
		if got := fmt.Sprint(environments[name]["mcp_profiles"], " ", environments[name]["mcp_default"]); got != want {
			t.Errorf("'%s' offers %s, want %s", name, got, want)
		}
	}
	if strings.Contains(raw, "sentinel") {
		t.Error("central was told what a server runs")
	}

	i := 0
	for c.Environments[i].ID != one.id {
		i++
	}
	view := viewOf(c, i)
	atProject, atConversation := "/api/projects/"+one.id+"."+project, "/api/conversations/"+one.id+"."+talking
	one.reset()
	two.reset()
	for _, tc := range []struct{ method, path, body, id string }{
		{"PUT", atProject + "/mcp-profile", `{"mcp_profile":"Studio"}`, one.id + "." + project},
		{"PUT", atConversation + "/mcp-profile", `{"mcp_profile":"Studio"}`, one.id + "." + talking},
	} {
		if a := h.act(tc.method, tc.path, tc.body, "another-run.1"); a.status != http.StatusConflict || a.body.Code != codeStale {
			t.Errorf("a stale %s: %d %s", tc.path, a.status, a.raw)
		}
		if got := one.commands(); len(got) != 0 {
			t.Fatalf("a stale view reached the machine as %v", got)
		}
		a := h.act(tc.method, tc.path, tc.body, view)
		answered := map[string]any{}
		if err := json.Unmarshal([]byte(a.raw), &answered); err != nil || a.status != http.StatusOK || answered["id"] != tc.id || answered["mcp_profile"] != "Studio" {
			t.Errorf("%s: %d %s", tc.path, a.status, a.raw)
		}
		one.reset()
	}
	if err := one.svc.Start(talking); err != nil {
		t.Fatal(err)
	}
	if got := one.fake.Last().Spec.Servers; len(got) != 1 || got[0].Name != "baab" {
		t.Errorf("the owner launched with %+v", got)
	}
	a := h.act("POST", atProject+"/conversations", `{"harness":"claude","prompt":"hello","mcp_profile":"Studio"}`, view)
	if a.status != http.StatusCreated || !strings.Contains(a.raw, `"mcp_profile": "Studio"`) || len(one.fake.Last().Spec.Servers) != 1 {
		t.Errorf("a launch through central: %d %s", a.status, a.raw)
	}
	h.until("the choice in the state", func(combined) bool {
		_, projects, _ := shown()
		return projects[one.id+"."+project] == "Studio" && projects[two.id+"."+project] == nil
	})
	if a := h.act("PUT", atProject+"/mcp-profile", `{"mcp_profile":""}`, view); a.status != http.StatusOK || strings.Contains(a.raw, "mcp_profile") {
		t.Errorf("clearing: %d %s", a.status, a.raw)
	}
	if got := two.commands(); len(got) != 0 {
		t.Errorf("the other machine was asked %v", got)
	}
}
