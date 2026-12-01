package server

import (
	"net/http"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// the workspace read carries the plan's limits on the harness, once one of
// its conversations has reported them: each window's id, name, length,
// figure (0 is a figure; a report with none leaves it absent), reset,
// status and when it arrived.
func TestLimitsOnTheWire(t *testing.T) {
	f := start(t)
	// the harnesses are absent until mega's start-up check has run.
	waitUntil(t, func() bool {
		_, workspace := f.do(t, http.MethodGet, "/api/workspace", "")
		return workspace["harnesses"] != nil
	})
	limits := func() []any {
		_, workspace := f.do(t, http.MethodGet, "/api/workspace", "")
		for _, h := range workspace["harnesses"].([]any) {
			if entry := h.(map[string]any); entry["name"] == "claude" {
				got, _ := entry["limits"].([]any)
				return got
			}
		}
		t.Fatal("no claude in the workspace read")
		return nil
	}
	if got := limits(); got != nil {
		t.Fatalf("before a report: %v", got)
	}
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	f.do(t, http.MethodPost, "/api/projects/"+project["id"].(string)+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "one"}))
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	reset := time.Date(2026, 12, 7, 14, 0, 0, 0, time.UTC)
	rt.Limits([]model.LimitWindow{
		{ID: "seven_day", Name: "Weekly", Minutes: 10080, Percent: 0, HasPercent: true, ResetsAt: reset, Status: "near the limit"},
		{ID: "z/primary", Name: "Overage"},
	})
	got := limits()
	if len(got) != 2 {
		t.Fatalf("limits = %v", got)
	}
	week, bare := got[0].(map[string]any), got[1].(map[string]any)
	if week["id"] != "seven_day" || week["name"] != "Weekly" || week["minutes"] != 10080.0 || week["percent"] != 0.0 || week["resets_at"] != "2026-12-07T14:00:00Z" || week["status"] != "near the limit" || week["at"] == nil {
		t.Errorf("a window = %v", week)
	}
	if _, ok := bare["percent"]; ok || bare["name"] != "Overage" || bare["minutes"] != nil || bare["resets_at"] != nil || bare["status"] != nil {
		t.Errorf("a window with no figure = %v", bare)
	}
}
