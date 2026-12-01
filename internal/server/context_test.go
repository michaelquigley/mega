package server

import (
	"net/http"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// the figures here are made up.

// the workspace read carries a conversation's context use once its runtime
// has reported one, with when it arrived, and still after the runtime exits.
// a window the harness did not name, and claude's compaction, are absent
// where they were not reported.
func TestContextOnTheWire(t *testing.T) {
	f := start(t)
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	_, conv := f.do(t, http.MethodPost, "/api/projects/"+project["id"].(string)+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "one"}))
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	if got := f.conversation(t, id); got["context"] != nil {
		t.Fatalf("before a report, context = %v", got["context"])
	}

	rt.Context(model.ContextUse{Tokens: 41000, Window: 200000, Percent: 21, CompactAt: 167000, AutoCompact: true})
	got, _ := f.conversation(t, id)["context"].(map[string]any)
	if got["tokens"] != 41000.0 || got["window"] != 200000.0 || got["percent"] != 21.0 || got["compact_at"] != 167000.0 || got["auto_compact"] != true {
		t.Fatalf("context = %v", got)
	}
	if at, err := time.Parse(time.RFC3339Nano, got["at"].(string)); err != nil || at.IsZero() {
		t.Errorf("at = %v (%v)", got["at"], err)
	}

	rt.Context(model.ContextUse{Tokens: 9000})
	got, _ = f.conversation(t, id)["context"].(map[string]any)
	if got["tokens"] != 9000.0 || got["percent"] != 0.0 || got["window"] != nil || got["compact_at"] != nil || got["auto_compact"] != nil {
		t.Errorf("with no window = %v", got)
	}

	rt.Exit(nil)
	waitUntil(t, func() bool { return f.conversation(t, id)["state"] == model.RuntimeNone })
	if got, _ := f.conversation(t, id)["context"].(map[string]any); got["tokens"] != 9000.0 {
		t.Errorf("after the exit, context = %v", got)
	}
}
