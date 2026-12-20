package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/model"
)

func jsonBody(v any) string {
	data, _ := json.Marshal(v)
	return string(data)
}

// startConversation registers the fixture checkout and launches a conversation
// through the API, returning its id and the fake runtime behind it.
func (f *fixture) startConversation(t *testing.T) (string, *harnesstest.Runtime) {
	t.Helper()
	status, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("create project: %d %v", status, project)
	}
	return f.launch(t, project["id"].(string), "Reply with ALPHA")
}

// launch starts a conversation in a project through the API.
func (f *fixture) launch(t *testing.T, projectID, prompt string) (string, *harnesstest.Runtime) {
	t.Helper()
	path := fmt.Sprintf("/api/projects/%s/conversations", projectID)
	status, conv := f.do(t, http.MethodPost, path, jsonBody(map[string]string{"harness": "claude", "prompt": prompt}))
	if status != http.StatusCreated {
		t.Fatalf("start conversation: %d %v", status, conv)
	}
	// starting until the runtime reports the session it holds.
	if conv["state"] != "starting" || conv["turn_active"] != true || conv["name"] != prompt {
		t.Errorf("conversation = %v", conv)
	}
	return conv["id"].(string), f.fake.Last()
}

func (f *fixture) events(t *testing.T, id string, since int) []map[string]any {
	t.Helper()
	status, body := f.do(t, http.MethodGet, fmt.Sprintf("/api/conversations/%s/events?since=%d&native=1", id, since), "")
	if status != http.StatusOK {
		t.Fatalf("events: %d %v", status, body)
	}
	var out []map[string]any
	for _, ev := range body["events"].([]any) {
		out = append(out, ev.(map[string]any))
	}
	return out
}

func (f *fixture) conversation(t *testing.T, id string) map[string]any {
	t.Helper()
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	for _, conv := range state["conversations"].([]any) {
		if c := conv.(map[string]any); c["id"] == id {
			return c
		}
	}
	t.Fatalf("no conversation %s", id)
	return nil
}

func pendingIDs(conv map[string]any) []string {
	var ids []string
	for _, req := range conv["pending"].([]any) {
		ids = append(ids, req.(map[string]any)["id"].(string))
	}
	return ids
}

// a browser that drops and reconnects while the service and runtime live
// replays what it missed from its last seq, sees exactly the requests still
// pending, sees a resolved one only as history, and resubmits nothing.
func TestBrowserReconnectReplaysAndShowsCurrentPendingSet(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	first := dialStream(t, f)
	lastSeen := len(f.events(t, id, 0))
	first.Close()

	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "working", NativeID: "a-1"})
	stillPending := rt.Ask(model.RequestQuestion, map[string]any{"questions": []any{map[string]any{"question": "Which?"}}})
	resolved := rt.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/answer", jsonBody(map[string]string{"request_id": resolved, "decision": "deny"})); status != http.StatusAccepted {
		t.Fatalf("answer: %d %v", status, body)
	}

	dialStream(t, f)
	missed := f.events(t, id, lastSeen)
	var got []string
	for _, ev := range missed {
		got = append(got, ev["kind"].(string))
	}
	if !slices.Equal(got, []string{"assistant", "request", "request", "request_resolved"}) {
		t.Errorf("replayed kinds = %v", got)
	}
	if ids := pendingIDs(f.conversation(t, id)); !slices.Equal(ids, []string{stillPending}) {
		t.Errorf("pending = %v, want only %s", ids, stillPending)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/answer", jsonBody(map[string]string{"request_id": resolved, "decision": "deny"})); status != http.StatusConflict || body["code"] != "not_pending" {
		t.Errorf("late answer: %d %v", status, body)
	}
	if len(rt.Prompts()) != 1 || len(rt.Deliveries()) != 1 {
		t.Errorf("resubmitted: %d prompts, %d deliveries", len(rt.Prompts()), len(rt.Deliveries()))
	}
}

func TestStreamCarriesEventsAndDeltas(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	conn := dialStream(t, f)
	rt.Delta("AL")
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "ALPHA", NativeID: "a-1"})
	var sawDelta, sawEvent bool
	for !(sawDelta && sawEvent) {
		var frame map[string]any
		if err := conn.ReadJSON(&frame); err != nil {
			t.Fatal(err)
		}
		if frame["conversation_id"] != nil && frame["conversation_id"] != id {
			t.Fatalf("frame for another conversation: %v", frame)
		}
		if frame["delta"] == "AL" {
			sawDelta = true
		}
		if ev, ok := frame["event"].(map[string]any); ok && ev["text"] == "ALPHA" {
			sawEvent = true
		}
	}
}

func TestConversationCommandStatuses(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	base := "/api/conversations/" + id
	cases := []struct {
		name, method, path, body string
		status                   int
		code                     string
	}{
		{"prompt mid-turn", http.MethodPost, base + "/prompt", `{"text":"two"}`, http.StatusConflict, "conflict"},
		{"empty prompt", http.MethodPost, base + "/prompt", `{"text":"  "}`, http.StatusBadRequest, "invalid"},
		{"unknown request", http.MethodPost, base + "/answer", `{"request_id":"nope","decision":"deny"}`, http.StatusConflict, "not_pending"},
		{"bad since", http.MethodGet, base + "/events?since=-1", "", http.StatusBadRequest, "invalid"},
		{"no turns", http.MethodGet, base + "/events?turns=0", "", http.StatusBadRequest, "invalid"},
		{"bad before", http.MethodGet, base + "/events?before=x", "", http.StatusBadRequest, "invalid"},
		{"since with turns", http.MethodGet, base + "/events?since=3&turns=2", "", http.StatusBadRequest, "invalid"},
		{"bad native", http.MethodGet, base + "/events?native=yes", "", http.StatusBadRequest, "invalid"},
		{"unknown conversation", http.MethodPost, "/api/conversations/nope/interrupt", "", http.StatusNotFound, "not_found"},
		{"resume while running", http.MethodPost, base + "/resume", "", http.StatusConflict, "conflict"},
		{"rename without name", http.MethodPatch, base, `{"name":""}`, http.StatusBadRequest, "invalid"},
	}
	for _, c := range cases {
		status, body := f.do(t, c.method, c.path, c.body)
		if status != c.status || body["code"] != c.code {
			t.Errorf("%s: %d %v", c.name, status, body)
		}
	}

	if status, body := f.do(t, http.MethodPatch, base, `{"name":"planning"}`); status != http.StatusOK || body["name"] != "planning" {
		t.Errorf("rename: %d %v", status, body)
	}
	if status, _ := f.do(t, http.MethodPost, base+"/interrupt", ""); status != http.StatusAccepted || rt.Interrupts() != 1 {
		t.Errorf("interrupt: %d, interrupts %d", status, rt.Interrupts())
	}
	if status, _ := f.do(t, http.MethodPost, base+"/release", ""); status != http.StatusAccepted {
		t.Errorf("release: %d", status)
	}
}

func TestDiscoverAndAdopt(t *testing.T) {
	f := start(t)
	status, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("create project: %d %v", status, project)
	}
	f.fake.SetSessions([]harness.Session{{NativeID: "terminal-1", Preview: "From the terminal", UpdatedAt: time.Unix(1794000000, 0).UTC()}})
	f.fake.SetHistory("terminal-1", []*model.Event{{Kind: model.EventUser, Text: "From the terminal", NativeID: "t-1", Raw: map[string]any{"attachment": "metadata"}}})
	base := fmt.Sprintf("/api/projects/%s", project["id"])

	status, body := f.do(t, http.MethodGet, base+"/discover?harness=claude", "")
	sessions, _ := body["sessions"].([]any)
	if status != http.StatusOK || len(sessions) != 1 || sessions[0].(map[string]any)["native_id"] != "terminal-1" || sessions[0].(map[string]any)["preview"] != "From the terminal" {
		t.Fatalf("discover: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodGet, base+"/discover?harness=pi", ""); status != http.StatusBadRequest {
		t.Errorf("unknown harness: %d %v", status, body)
	}

	status, conv := f.do(t, http.MethodPost, base+"/adopt", jsonBody(map[string]string{"harness": "claude", "native_id": "terminal-1"}))
	if status != http.StatusCreated || conv["native_id"] != "terminal-1" || conv["state"] != "none" || conv["name"] != "From the terminal" {
		t.Fatalf("adopt: %d %v", status, conv)
	}
	if status, body := f.do(t, http.MethodPost, base+"/adopt", jsonBody(map[string]string{"harness": "claude", "native_id": "terminal-1"})); status != http.StatusBadRequest {
		t.Errorf("second adoption: %d %v", status, body)
	}
	if evs := f.events(t, conv["id"].(string), 0); len(evs) != 1 || evs[0]["origin"] != "native" {
		t.Errorf("events = %v", evs)
	}
	// there is no transcript route: an adoption's snapshot is the one way a
	// session's own history comes into mega.
	resp, err := http.Get(f.url + fmt.Sprintf("/api/conversations/%s/native-transcript", conv["id"]))
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("native transcript: %d", resp.StatusCode)
	}
}

func TestAttentionAndReadOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "done", NativeID: "a-1"})
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	if conv := f.conversation(t, id); conv["attention"] != "unread" {
		t.Errorf("attention = %v", conv["attention"])
	}
	if needs, _ := state["needs_you"].([]any); len(needs) != 1 || needs[0] != id {
		t.Errorf("needs_you = %v", state["needs_you"])
	}
	last := f.conversation(t, id)["last_seq"]
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/read", jsonBody(map[string]any{"seq": last})); status != http.StatusAccepted {
		t.Fatalf("read: %d %v", status, body)
	}
	_, state = f.do(t, http.MethodGet, "/api/state", "")
	if conv := f.conversation(t, id); conv["attention"] != "idle" || conv["read_seq"] != last {
		t.Errorf("after read: %v", conv)
	}
	if needs, _ := state["needs_you"].([]any); needs == nil || len(needs) != 0 {
		t.Errorf("needs_you after read = %v", state["needs_you"])
	}
	if status, _ := f.do(t, http.MethodPost, "/api/conversations/"+id+"/read", `{"seq":-1}`); status != http.StatusBadRequest {
		t.Errorf("negative read: %d", status)
	}
}

func TestRemoveConversationOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	path := "/api/conversations/" + id
	if status, body := f.do(t, http.MethodDelete, path, ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("remove with a runtime: %d %v", status, body)
	}
	if status, _ := f.do(t, http.MethodPost, path+"/release", ""); status != http.StatusAccepted {
		t.Fatalf("release: %d", status)
	}
	deadline := time.Now().Add(2 * time.Second)
	for f.conversation(t, id)["state"] != "none" {
		if time.Now().After(deadline) {
			t.Fatal("the runtime never stopped")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if status, body := f.do(t, http.MethodDelete, path, ""); status != http.StatusNoContent {
		t.Fatalf("remove: %d %v", status, body)
	}
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	if convs, _ := state["conversations"].([]any); len(convs) != 0 {
		t.Errorf("conversations after removal = %v", convs)
	}
	if projects, _ := state["projects"].([]any); len(projects) != 1 {
		t.Errorf("projects after removal = %v", projects)
	}
	if status, body := f.do(t, http.MethodDelete, path, ""); status != http.StatusNotFound || body["code"] != "not_found" {
		t.Errorf("second removal: %d %v", status, body)
	}
}

func TestPermissionModeOnTheWire(t *testing.T) {
	f := start(t)
	status, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	if _, ok := project["inherited_permission_mode"]; status != http.StatusCreated || ok {
		t.Fatalf("create project: %d %v", status, project)
	}
	path := fmt.Sprintf("/api/projects/%s/conversations", project["id"])
	if status, body := f.do(t, http.MethodPost, path, jsonBody(map[string]string{"harness": "claude", "prompt": "one", "permission_mode": "bypassPermissions"})); status != http.StatusBadRequest {
		t.Errorf("bypass at launch: %d %v", status, body)
	}
	status, conv := f.do(t, http.MethodPost, path, jsonBody(map[string]string{"harness": "claude", "prompt": "one", "permission_mode": "plan"}))
	if status != http.StatusCreated || conv["permission_mode_choice"] != "plan" || f.fake.Last().Spec.PermissionMode != "plan" {
		t.Fatalf("launch in plan: %d %v", status, conv)
	}
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID(), PermissionMode: "plan"}})

	modePath := "/api/conversations/" + id + "/permission-mode"
	if status, body := f.do(t, http.MethodPost, modePath, `{"mode":"dontAsk"}`); status != http.StatusBadRequest || body["code"] != "invalid" {
		t.Errorf("dontAsk: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, modePath, `{"mode":"auto"}`); status != http.StatusOK || body["outcome"] != "confirmed" {
		t.Fatalf("switch: %d %v", status, body)
	}
	got := f.conversation(t, id)
	if got["permission_mode"] != "auto" || got["permission_mode_choice"] != "auto" {
		t.Errorf("after the switch: %v", got)
	}
	if _, ok := got["permission_mode_inherited"]; ok {
		t.Errorf("after the switch: %v", got)
	}
}

func TestModelAndEffortOnTheWire(t *testing.T) {
	f := start(t)
	f.fake.SetCatalog(harness.Catalog{Version: "2.1.318", Models: []harness.ModelOption{
		{ID: "default", Resolved: "claude-opus-5-5", DisplayName: "Default", IsDefault: true, Efforts: []string{"low", "high"}},
		{ID: "haiku", Resolved: "claude-haiku-4-5"},
	}})
	f.fake.SetSettings(model.TurnSettings{Model: "haiku", Mode: "auto"})
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	pid := project["id"].(string)

	status, list := f.do(t, http.MethodGet, "/api/projects/"+pid+"/models?harness=claude", "")
	if status != http.StatusOK || list["version"] != "2.1.318" {
		t.Fatalf("models: %d %v", status, list)
	}
	models, _ := list["models"].([]any)
	if len(models) != 2 {
		t.Fatalf("models = %v", list["models"])
	}
	first, second := models[0].(map[string]any), models[1].(map[string]any)
	if first["id"] != "default" || first["resolved"] != "claude-opus-5-5" || first["is_default"] != true || fmt.Sprint(first["efforts"]) != "[low high]" {
		t.Errorf("first = %v", first)
	}
	if efforts, ok := second["efforts"].([]any); !ok || len(efforts) != 0 {
		t.Errorf("a model with no effort levels lists %v", second["efforts"])
	}
	if copied, _ := list["copy"].(map[string]any); copied["model"] != "haiku" || copied["mode"] != "auto" || copied["need_effort"] != nil {
		t.Errorf("copy = %v", list["copy"])
	}
	if _, ok := list["inherited"]; ok {
		t.Errorf("the list still says what inherit means: %v", list["inherited"])
	}
	if status, body := f.do(t, http.MethodGet, "/api/projects/"+pid+"/models?harness=pi", ""); status != http.StatusBadRequest {
		t.Errorf("an unknown harness: %d %v", status, body)
	}

	path := "/api/projects/" + pid + "/conversations"
	if status, body := f.do(t, http.MethodPost, path, jsonBody(map[string]string{"harness": "claude", "prompt": "one", "model": "haiku", "effort": "high"})); status != http.StatusBadRequest {
		t.Errorf("an effort the model lacks: %d %v", status, body)
	}
	status, conv := f.do(t, http.MethodPost, path, jsonBody(map[string]string{"harness": "claude", "prompt": "one", "model": "default", "effort": "low"}))
	if status != http.StatusCreated || conv["model_choice"] != "default" || conv["effort_choice"] != "low" {
		t.Fatalf("launch: %d %v", status, conv)
	}
	if spec := f.fake.Last().Spec; spec.Model != "default" || spec.Effort != "low" {
		t.Errorf("spec = %+v", spec)
	}
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID(), Model: "claude-opus-5-5"}})

	modelPath := "/api/conversations/" + id + "/model"
	if status, body := f.do(t, http.MethodPost, modelPath, `{"model":"default","effort":"high"}`); status != http.StatusOK || body["outcome"] != "confirmed" {
		t.Fatalf("change: %d %v", status, body)
	}
	got := f.conversation(t, id)
	if got["model"] != "claude-opus-5-5" || got["effort_choice"] != "high" {
		t.Errorf("after the change: %v", got)
	}
	for _, gone := range []string{"model_next", "effort_next", "model_next_inherit", "effort_next_inherit", "permission_mode_requested"} {
		if _, ok := got[gone]; ok {
			t.Errorf("%s is still on the wire: %v", gone, got[gone])
		}
	}

	// the turn in flight says what it asked for and ran with; a finished
	// turn carries both on its turn_end. the mode was copied from the
	// settings, and claude's effort is the one sent.
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "done", NativeID: "a-1"})
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/prompt", `{"text":"two"}`); status != http.StatusAccepted {
		t.Fatalf("prompt: %d %v", status, body)
	}
	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "working", NativeID: "a-2"})
	got = f.conversation(t, id)
	asked, _ := got["turn_asked"].(map[string]any)
	ran, _ := got["turn_ran"].(map[string]any)
	if asked["model"] != "default" || asked["effort"] != "high" || asked["mode"] != "auto" || ran["model"] != "claude-opus-5-5" || ran["effort"] != "high" {
		t.Errorf("in flight: asked %v, ran %v", asked, ran)
	}
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	var turn map[string]any
	for _, ev := range f.events(t, id, 0) {
		if ev["kind"] == model.EventTurnEnd {
			turn, _ = ev["turn"].(map[string]any)
		}
	}
	if turn == nil || turn["asked"].(map[string]any)["model"] != "default" || turn["ran"].(map[string]any)["model"] != "claude-opus-5-5" || turn["differs"] != nil {
		t.Errorf("turn_end turn = %v", turn)
	}
	if got := f.conversation(t, id); got["turn_asked"] != nil || got["turn_ran"] != nil {
		t.Errorf("after the turn: %v %v", got["turn_asked"], got["turn_ran"])
	}
}

func TestTurnStartedAtOnTheWire(t *testing.T) {
	f := start(t)
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	_, conv := f.do(t, http.MethodPost, "/api/projects/"+project["id"].(string)+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "one"}))
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	got := f.conversation(t, id)
	at, _ := got["turn_started_at"].(string)
	if parsed, err := time.Parse(time.RFC3339Nano, at); err != nil || time.Since(parsed) > time.Minute {
		t.Errorf("during the turn: turn_started_at %v (%v)", got["turn_started_at"], err)
	}
	// a pending request carries the time it was recorded, after the turn's start.
	rt.Ask(model.RequestPermission, map[string]any{"tool": "Bash"})
	got = f.conversation(t, id)
	pending, _ := got["pending"].([]any)
	if len(pending) != 1 {
		t.Fatalf("pending = %v", got["pending"])
	}
	raisedRaw, _ := pending[0].(map[string]any)["at"].(string)
	raised, err := time.Parse(time.RFC3339Nano, raisedRaw)
	started, _ := time.Parse(time.RFC3339Nano, at)
	if err != nil || raised.Before(started) {
		t.Errorf("pending at %q (%v), turn started %q", raisedRaw, err, at)
	}
	rt.Settle(pending[0].(map[string]any)["id"].(string), model.OutcomeAborted)
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	if got := f.conversation(t, id); got["turn_started_at"] != nil {
		t.Errorf("after the turn: turn_started_at %v", got["turn_started_at"])
	}
}

func TestBackgroundOnTheWire(t *testing.T) {
	f := start(t)
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	_, conv := f.do(t, http.MethodPost, "/api/projects/"+project["id"].(string)+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "one"}))
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	if got := f.conversation(t, id); got["background"] != nil {
		t.Fatalf("no jobs, yet background = %v", got["background"])
	}
	started := time.Now().UTC().Truncate(time.Second)
	rt.Background([]model.BackgroundJob{{ID: "b1", Description: "npm test", Kind: "local_bash", StartedAt: started}})
	got := f.conversation(t, id)
	list, _ := got["background"].([]any)
	if len(list) != 1 {
		t.Fatalf("background = %v", got["background"])
	}
	job := list[0].(map[string]any)
	at, err := time.Parse(time.RFC3339Nano, job["started_at"].(string))
	if job["id"] != "b1" || job["description"] != "npm test" || job["kind"] != "local_bash" || err != nil || !at.Equal(started) {
		t.Errorf("job = %v (%v)", job, err)
	}
	rt.Background(nil)
	if got := f.conversation(t, id); got["background"] != nil {
		t.Errorf("after the list emptied: %v", got["background"])
	}
}

// start answers 202 and launches idle on the conversation's session; a second
// start, and one for an unknown conversation, are refused. the requested mode
// reaches the wire.
func TestStartOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	path := "/api/conversations/" + id
	if status, _ := f.do(t, http.MethodPost, path+"/release", ""); status != http.StatusAccepted {
		t.Fatalf("release: %d", status)
	}
	deadline := time.Now().Add(2 * time.Second)
	for f.conversation(t, id)["state"] != "none" {
		if time.Now().After(deadline) {
			t.Fatal("the runtime never stopped")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if status, body := f.do(t, http.MethodPost, path+"/start", ""); status != http.StatusAccepted {
		t.Fatalf("start: %d %v", status, body)
	}
	next := f.fake.Last()
	if next == rt || !next.Spec.Idle || next.Spec.NativeID != rt.NativeID() || len(next.Prompts()) != 0 {
		t.Fatalf("launched %+v with %d prompts", next.Spec, len(next.Prompts()))
	}
	next.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID(), PermissionMode: "default"}})
	conv := f.conversation(t, id)
	if conv["state"] != "running" || conv["turn_active"] != false || conv["permission_mode"] != "default" {
		t.Errorf("after start: %v", conv)
	}
	if status, body := f.do(t, http.MethodPost, path+"/start", ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("second start: %d %v", status, body)
	}
	if status, _ := f.do(t, http.MethodPost, "/api/conversations/nope/start", ""); status != http.StatusNotFound {
		t.Errorf("unknown conversation: %d", status)
	}
}

// a read-only sandbox the runtime reported is on the conversation while that
// runtime is supervised: it goes with a release, the next start reports its
// own, and one that says nothing shows nothing.
func TestAReadOnlySandboxOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	path := "/api/conversations/" + id
	shown := func() any { return f.conversation(t, id)["sandbox_read_only"] }
	if got := shown(); got != nil {
		t.Errorf("before the runtime reports: %v", got)
	}
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID(), PermissionMode: "its own words", SandboxReadOnly: true}})
	if got := f.conversation(t, id); got["sandbox_read_only"] != true || got["permission_mode"] != "its own words" {
		t.Errorf("running read-only: %v", got)
	}
	// a later report of the model keeps it.
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusModelChanged, Facts: &model.RuntimeFacts{Model: "another"}})
	if got := shown(); got != true {
		t.Errorf("after a model report: %v", got)
	}
	if status, _ := f.do(t, http.MethodPost, path+"/release", ""); status != http.StatusAccepted {
		t.Fatalf("release: %d", status)
	}
	deadline := time.Now().Add(2 * time.Second)
	for f.conversation(t, id)["state"] != "none" {
		if time.Now().After(deadline) {
			t.Fatal("the runtime never stopped")
		}
		time.Sleep(5 * time.Millisecond)
	}
	if got := shown(); got != nil {
		t.Errorf("released: %v", got)
	}
	if status, body := f.do(t, http.MethodPost, path+"/start", ""); status != http.StatusAccepted {
		t.Fatalf("start: %d %v", status, body)
	}
	next := f.fake.Last()
	next.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID(), PermissionMode: "its own words"}})
	if got := f.conversation(t, id); got["state"] != "running" || got["sandbox_read_only"] != nil {
		t.Errorf("started again with another sandbox: %v", got)
	}
}

// the gate's endpoints: arm, cancel and shut down, with their refusal codes,
// the gate on the state read, and the loopback guard in front.
func TestShutdownGateOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})

	if status, body := f.do(t, http.MethodPost, "/api/shutdown", ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("shut down unarmed: %d %v", status, body)
	}
	foreign, err := http.NewRequest(http.MethodPost, f.url+"/api/shutdown/arm", nil)
	if err != nil {
		t.Fatal(err)
	}
	foreign.Header.Set("Origin", "http://evil.example")
	if resp, err := http.DefaultClient.Do(foreign); err != nil || resp.StatusCode != http.StatusForbidden {
		t.Fatalf("a foreign origin arming: %v %v", resp.StatusCode, err)
	}
	if status, _ := f.do(t, http.MethodPost, "/api/shutdown/arm", ""); status != http.StatusAccepted {
		t.Fatalf("arm: %d", status)
	}
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	gate, _ := state["shutdown"].(map[string]any)
	blockers, _ := gate["blockers"].([]any)
	if gate["armed"] != true || gate["idle"] != false || gate["armed_at"] == nil || len(blockers) != 1 {
		t.Fatalf("gate = %v", gate)
	}
	if b := blockers[0].(map[string]any); b["conversation_id"] != id || b["title"] != f.conversation(t, id)["title"] || b["title"] == "" || b["turn"] != true || b["requests"] != float64(0) {
		t.Errorf("blocker = %v", b)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/prompt", jsonBody(map[string]string{"text": "more"})); status != http.StatusConflict || body["code"] != "shutdown_pending" {
		t.Errorf("prompt while armed: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/shutdown", ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("shut down while a turn runs: %d %v", status, body)
	}
	if status, _ := f.do(t, http.MethodPost, "/api/shutdown/cancel", ""); status != http.StatusAccepted {
		t.Fatalf("cancel: %d", status)
	}
	_, state = f.do(t, http.MethodGet, "/api/state", "")
	if gate := state["shutdown"].(map[string]any); gate["armed"] != false {
		t.Errorf("cancelled gate = %v", gate)
	}

	rt.Emit(&model.Event{Kind: model.EventAssistant, Text: "done", NativeID: "a-1"})
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	if status, _ := f.do(t, http.MethodPost, "/api/shutdown/arm", ""); status != http.StatusAccepted {
		t.Fatalf("arm again: %d", status)
	}
	_, state = f.do(t, http.MethodGet, "/api/state", "")
	if gate := state["shutdown"].(map[string]any); gate["idle"] != true {
		t.Fatalf("gate at idle = %v", gate)
	}
	if status, body := f.do(t, http.MethodPost, "/api/shutdown", ""); status != http.StatusAccepted {
		t.Fatalf("shut down: %d %v", status, body)
	}
	select {
	case <-f.svc.ShutdownRequested():
	case <-time.After(time.Second):
		t.Fatal("the shutdown was not requested")
	}
	if status, body := f.do(t, http.MethodPost, "/api/shutdown/cancel", ""); status != http.StatusServiceUnavailable || body["code"] != "unavailable" {
		t.Errorf("cancel after the shutdown was accepted: %d %v", status, body)
	}
}

// a missing checkout on the wire: checkout_missing on the project with the
// reason, absent once the checkout is back, and the refusal's code.
func TestMissingCheckoutOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	project := func() map[string]any {
		t.Helper()
		_, state := f.do(t, http.MethodGet, "/api/state", "")
		return state["projects"].([]any)[0].(map[string]any)
	}
	if p := project(); p["checkout_missing"] != nil {
		t.Fatalf("present checkout: %v", p)
	}
	moved := f.checkout + ".moved"
	if err := os.Rename(f.checkout, moved); err != nil {
		t.Fatal(err)
	}
	if p := project(); p["checkout_missing"] != "does not exist" {
		t.Fatalf("moved away: %v", p)
	}
	status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/prompt", jsonBody(map[string]string{"text": "more"}))
	if status != http.StatusConflict || body["code"] != "checkout_missing" || !strings.Contains(body["message"].(string), f.checkout) {
		t.Errorf("prompt: %d %v", status, body)
	}
	pid := project()["id"].(string)
	if status, body := f.do(t, http.MethodGet, "/api/projects/"+pid+"/paths?q=", ""); status != http.StatusOK || len(body["paths"].([]any)) != 0 {
		t.Errorf("paths: %d %v", status, body)
	}
	if err := os.Rename(moved, f.checkout); err != nil {
		t.Fatal(err)
	}
	if p := project(); p["checkout_missing"] != nil {
		t.Errorf("moved back: %v", p)
	}
}

// the preflight on the wire: mega's PATH always, and a harness that cannot
// run named with its executable; its refusal's code.
func TestPreflightOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	env := func() map[string]any {
		t.Helper()
		_, state := f.do(t, http.MethodGet, "/api/state", "")
		return state["projects"].([]any)[0].(map[string]any)["environment"].(map[string]any)
	}
	if e := env(); len(e["missing"].([]any)) != 0 || e["resolved"] == nil {
		t.Fatalf("all found: %v", e)
	}
	f.fake.SetMissing(&harness.MissingError{Harness: model.HarnessClaude, Executable: "node", Reason: "'node' was not found on the project's PATH"})
	missing := env()["missing"].([]any)
	if len(missing) != 1 {
		t.Fatalf("missing = %v", missing)
	}
	if m := missing[0].(map[string]any); m["harness"] != "claude" || m["executable"] != "node" || m["reason"] != "'claude' cannot run: 'node' was not found on the project's PATH" {
		t.Errorf("missing node: %v", m)
	}
	status, body := f.do(t, http.MethodPost, "/api/conversations/"+id+"/prompt", jsonBody(map[string]string{"text": "more"}))
	if status != http.StatusConflict || body["code"] != "executable_missing" || !strings.Contains(body["message"].(string), "node") {
		t.Errorf("prompt: %d %v", status, body)
	}
}

// instructed_at is when the operator last sent the conversation a prompt
// through mega, on every read of it, and stays after the turn ends.
func TestInstructedAtOnTheWire(t *testing.T) {
	f := start(t)
	_, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	_, conv := f.do(t, http.MethodPost, "/api/projects/"+project["id"].(string)+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "one"}))
	id := conv["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	got := f.conversation(t, id)
	at, _ := got["instructed_at"].(string)
	if parsed, err := time.Parse(time.RFC3339Nano, at); err != nil || time.Since(parsed) > time.Minute {
		t.Fatalf("after the launch: instructed_at %v (%v)", got["instructed_at"], err)
	}
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	if got := f.conversation(t, id); got["instructed_at"] != at || got["turn_active"] == true {
		t.Errorf("after the turn: instructed_at %v, was %v; turn active %v", got["instructed_at"], at, got["turn_active"])
	}
}

// a move answers 204, and the state read lists the conversations in the
// new order; a cross-project move, an unknown sibling and a body naming no
// sibling are refused with their codes.
func TestMoveOnTheWire(t *testing.T) {
	f := start(t)
	first, _ := f.startConversation(t)
	ws := func() []string {
		_, body := f.do(t, http.MethodGet, "/api/state", "")
		var ids []string
		for _, c := range body["conversations"].([]any) {
			ids = append(ids, c.(map[string]any)["id"].(string))
		}
		return ids
	}
	projectID := f.conversation(t, first)["project_id"].(string)
	status, conv := f.do(t, http.MethodPost, "/api/projects/"+projectID+"/conversations", jsonBody(map[string]string{"harness": "claude", "prompt": "second"}))
	if status != http.StatusCreated {
		t.Fatalf("second conversation: %d %v", status, conv)
	}
	second := conv["id"].(string)
	if got := strings.Join(ws(), " "); got != first+" "+second {
		t.Fatalf("before the move: %s", got)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+second+"/move", jsonBody(map[string]string{"before": first})); status != http.StatusNoContent {
		t.Fatalf("move: %d %v", status, body)
	}
	if got := strings.Join(ws(), " "); got != second+" "+first {
		t.Errorf("after the move: %s", got)
	}

	status, other := f.do(t, http.MethodPost, "/api/projects", createBody("other", t.TempDir()))
	if status != http.StatusCreated {
		t.Fatalf("other project: %d %v", status, other)
	}
	status, conv = f.do(t, http.MethodPost, fmt.Sprintf("/api/projects/%s/conversations", other["id"]), jsonBody(map[string]string{"harness": "claude", "prompt": "elsewhere"}))
	if status != http.StatusCreated {
		t.Fatalf("other conversation: %d %v", status, conv)
	}
	elsewhere := conv["id"].(string)
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+elsewhere+"/move", jsonBody(map[string]string{"after": first})); status != http.StatusBadRequest || body["code"] != "invalid" {
		t.Errorf("a cross-project move: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+first+"/move", jsonBody(map[string]string{"after": "nope"})); status != http.StatusNotFound || body["code"] != "not_found" {
		t.Errorf("an unknown sibling: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+first+"/move", `{}`); status != http.StatusBadRequest || body["code"] != "invalid" {
		t.Errorf("no sibling named: %d %v", status, body)
	}
	if got := strings.Join(ws(), " "); got != second+" "+first+" "+elsewhere {
		t.Errorf("after the refusals: %s", got)
	}
}

func TestArchiveOnTheWire(t *testing.T) {
	f := start(t)
	id, rt := f.startConversation(t)
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	path := "/api/conversations/" + id
	if status, body := f.do(t, http.MethodPost, path+"/archive", ""); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("archive with a turn in flight: %d %v", status, body)
	}
	if _, ok := f.conversation(t, id)["archived_at"]; ok {
		t.Error("archived_at on an active conversation")
	}
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})

	// idle, its runtime is released and the conversation archived in the
	// one request, answered once the runtime has exited.
	if status, body := f.do(t, http.MethodPost, path+"/archive", ""); status != http.StatusNoContent {
		t.Fatalf("archive: %d %v", status, body)
	}
	archived := f.conversation(t, id)
	at, _ := archived["archived_at"].(string)
	if _, err := time.Parse(time.RFC3339Nano, at); err != nil {
		t.Errorf("archived_at = %q: %v", at, err)
	}
	if archived["state"] != "none" || !rt.Exited() {
		t.Errorf("state %v, runtime exited %v", archived["state"], rt.Exited())
	}
	for _, refused := range []struct{ path, body string }{
		{"/prompt", `{"text":"again"}`},
		{"/start", ""},
		{"/resume", ""},
		{"/permission-mode", `{"mode":"plan"}`},
		{"/model", `{"model":"m"}`},
	} {
		if status, body := f.do(t, http.MethodPost, path+refused.path, refused.body); status != http.StatusConflict || body["code"] != "conflict" {
			t.Errorf("%s while archived: %d %v", refused.path, status, body)
		}
	}

	if status, body := f.do(t, http.MethodPost, path+"/reactivate", ""); status != http.StatusNoContent {
		t.Fatalf("reactivate: %d %v", status, body)
	}
	if _, ok := f.conversation(t, id)["archived_at"]; ok {
		t.Error("archived_at after re-activating")
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/nope/archive", ""); status != http.StatusNotFound || body["code"] != "not_found" {
		t.Errorf("archive an unknown conversation: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/conversations/nope/reactivate", ""); status != http.StatusNotFound || body["code"] != "not_found" {
		t.Errorf("reactivate an unknown conversation: %d %v", status, body)
	}
}

// a launch, the change route and the state read carry a conversation's
// types and working contexts, and the state read the config's types.
func TestTypesAndWorkingContextsOnTheWire(t *testing.T) {
	f := start(t)
	status, project := f.do(t, http.MethodPost, "/api/projects", createBody("p", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("create project: %d %v", status, project)
	}
	path := fmt.Sprintf("/api/projects/%s/conversations", project["id"])
	status, conv := f.do(t, http.MethodPost, path, `{"harness":"claude","prompt":"Reply with ALPHA","types":["implementation"],"working_contexts":["search","archive"]}`)
	if status != http.StatusCreated || conv["name"] != "" || conv["title"] != "search" || fmt.Sprint(conv["types"]) != "[implementation]" || fmt.Sprint(conv["working_contexts"]) != "[search archive]" {
		t.Fatalf("launch: %d %v", status, conv)
	}
	id := conv["id"].(string)
	if c := f.conversation(t, id); c["name"] != "" || c["title"] != "search" || fmt.Sprint(c["types"]) != "[implementation]" || fmt.Sprint(c["working_contexts"]) != "[search archive]" {
		t.Errorf("the state read: %v", c)
	}
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	if fmt.Sprint(state["types"]) != "[design review]" {
		t.Errorf("the config's types: %v", state["types"])
	}

	status, body := f.do(t, http.MethodPatch, "/api/conversations/"+id, `{"name":"search","types":["design","planning"],"working_contexts":["filter"]}`)
	if status != http.StatusOK || body["name"] != "search" || body["title"] != "filter · search" || fmt.Sprint(body["types"]) != "[design planning]" || fmt.Sprint(body["working_contexts"]) != "[filter]" {
		t.Errorf("change: %d %v", status, body)
	}
	// the name is given whole too: left out, it is emptied, and the
	// conversation is called by its first working context.
	status, body = f.do(t, http.MethodPatch, "/api/conversations/"+id, `{"types":["design"],"working_contexts":["filter"]}`)
	if status != http.StatusOK || body["name"] != "" || body["title"] != "filter" {
		t.Errorf("the name emptied: %d %v", status, body)
	}
	// with nothing left to be called by, the change is refused.
	status, body = f.do(t, http.MethodPatch, "/api/conversations/"+id, `{"name":" "}`)
	if status != http.StatusBadRequest || body["code"] != "invalid" {
		t.Errorf("nothing left: %d %v", status, body)
	}
	if c := f.conversation(t, id); c["title"] != "filter" {
		t.Errorf("after the refusal: %v", c)
	}
	// each list is given whole: one left out is emptied, and reads as [].
	status, body = f.do(t, http.MethodPatch, "/api/conversations/"+id, `{"name":"search"}`)
	types, typesOK := body["types"].([]any)
	contexts, contextsOK := body["working_contexts"].([]any)
	if status != http.StatusOK || !typesOK || len(types) != 0 || !contextsOK || len(contexts) != 0 {
		t.Errorf("emptied: %d %v", status, body)
	}
}

// a shutdown names the gate it was confirmed under by its armed_at, and is
// refused for any other. this machine's own page may leave it out; central,
// over the link, may not.
func TestAShutdownNamesItsGate(t *testing.T) {
	for _, over := range []string{"local", "link"} {
		t.Run(over, func(t *testing.T) {
			var f *fixture
			if over == "link" {
				f = startLinked(t, nil).fixture
			} else {
				f = start(t)
			}
			armedAt := func() string {
				_, state := f.do(t, http.MethodGet, "/api/state", "")
				at, _ := state["shutdown"].(map[string]any)["armed_at"].(string)
				return at
			}
			named := func(at string) string {
				data, err := dd.UnbindJSON(&struct{ ArmedAt string }{at})
				if err != nil {
					t.Fatal(err)
				}
				return string(data)
			}
			if status, _ := f.do(t, http.MethodPost, "/api/shutdown/arm", ""); status != http.StatusAccepted {
				t.Fatalf("arm: %d", status)
			}
			confirmed := armedAt()
			if status, _ := f.do(t, http.MethodPost, "/api/shutdown/cancel", ""); status != http.StatusAccepted {
				t.Fatalf("cancel: %d", status)
			}
			if status, _ := f.do(t, http.MethodPost, "/api/shutdown/arm", ""); status != http.StatusAccepted {
				t.Fatalf("arm again: %d", status)
			}
			now := armedAt()
			if now == "" || now == confirmed {
				t.Fatalf("armed at %q, then %q", confirmed, now)
			}
			refusals := []struct {
				body, code string
				status     int
			}{
				{named(confirmed), "conflict", http.StatusConflict},
				{named("yesterday"), "invalid", http.StatusBadRequest},
			}
			if over == "link" {
				refusals = append(refusals, struct {
					body, code string
					status     int
				}{"", "invalid", http.StatusBadRequest}, struct {
					body, code string
					status     int
				}{"{}", "invalid", http.StatusBadRequest})
			}
			for _, refused := range refusals {
				if status, body := f.do(t, http.MethodPost, "/api/shutdown", refused.body); status != refused.status || body["code"] != refused.code {
					t.Errorf("shut down with %q: %d %v", refused.body, status, body)
				}
			}
			select {
			case <-f.svc.ShutdownRequested():
				t.Fatal("a refused shutdown was requested")
			default:
			}
			if got := armedAt(); got != now {
				t.Errorf("the gate after the refusals is armed at %q, want %q", got, now)
			}
			body := named(now)
			if over == "local" {
				body = "" // as this machine's page and its scripts ask
			}
			if status, answer := f.do(t, http.MethodPost, "/api/shutdown", body); status != http.StatusAccepted {
				t.Fatalf("shut down: %d %v", status, answer)
			}
			select {
			case <-f.svc.ShutdownRequested():
			case <-time.After(time.Second):
				t.Fatal("the shutdown was not requested")
			}
		})
	}
}
