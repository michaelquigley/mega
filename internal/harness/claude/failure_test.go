package claude

import (
	"bytes"
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/model"
)

// a failed turn's end says why in its text, in claude's words: an error
// subtype's errors list, or an api failure's result, which claude reports
// with subtype success and is_error set. a failure that gives no reason has
// no text, where a turn that did not fail keeps its subtype. an interrupted
// turn keeps its subtype too: what its result lists are claude's diagnostics
// (2.1.318, capability report: "[ede_diagnostic] result_type=user ...").
func TestAFailedTurnSaysWhy(t *testing.T) {
	cases := []struct {
		name, result string
		interrupt    bool
		status, text string
	}{
		{"errors", `{"type":"result","subtype":"error_during_execution","is_error":true,"errors":["the tool runner stopped","  ",42,"and said so twice"]}`, false, model.TurnError, "the tool runner stopped\nand said so twice"},
		{"api failure", `{"type":"result","subtype":"success","is_error":true,"result":"Failed to authenticate. API Error: 401 OAuth token has expired. Please run /login"}`, false, model.TurnError, "Failed to authenticate. API Error: 401 OAuth token has expired. Please run /login"},
		{"no reason", `{"type":"result","subtype":"error_max_turns","is_error":true,"errors":[]}`, false, model.TurnError, ""},
		{"api failure, no text", `{"type":"result","subtype":"success","is_error":true,"result":""}`, false, model.TurnError, ""},
		{"success", `{"type":"result","subtype":"success","is_error":false,"result":"all done"}`, false, model.TurnSuccess, "success"},
		{"interrupted", `{"type":"result","subtype":"error_during_execution","is_error":true,"errors":["[ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use"]}`, true, model.TurnInterrupted, "error_during_execution"},
	}
	for _, c := range cases {
		r, sink, _ := testRuntime()
		r.started = true
		if c.interrupt {
			if err := r.Interrupt(); err != nil {
				t.Fatal(err)
			}
		}
		r.handle([]byte(`{"type":"event","msg":` + c.result + `}`))
		if len(sink.events) != 1 {
			t.Fatalf("%s: %d events", c.name, len(sink.events))
		}
		ev := sink.events[0]
		if ev.Kind != model.EventTurnEnd || ev.Status != c.status || ev.Text != c.text || ev.Raw == nil {
			t.Errorf("%s: %s %s %q (raw kept: %v), want %s %q", c.name, ev.Kind, ev.Status, ev.Text, ev.Raw != nil, c.status, c.text)
		}
	}
}

// claude's notice of a tool call it denied by itself, shaped as agent sdk
// 0.3.318's SDKPermissionDeniedMessage declares it: its message is the
// rejection text, a string, where a user or assistant message holds content.
const permissionDenied = `{"type":"system","subtype":"permission_denied","tool_name":"Bash","tool_use_id":"toolu_01DeniedCall","decision_reason_type":"classifier","decision_reason":"The command deletes files outside the working directory.","message":"Permission to use Bash has been denied because Claude Code is running in auto mode.","uuid":"c0ffee00-0000-4000-8000-0000000000d1","session_id":"s"}`

// the notice is read, and recorded as claude's other system messages are: a
// native event under its type, with the whole notice, its reason and its
// rejection text included, in Raw, and nothing else.
func TestAnAutomaticDenialIsANativeEvent(t *testing.T) {
	var logged bytes.Buffer
	dl.Init(dl.DefaultOptions().SetOutput(&logged))
	defer dl.Init()
	r, sink, _ := testRuntime()
	r.nativeID, r.started = "s", true
	r.handle([]byte(`{"type":"event","msg":` + permissionDenied + `}`))
	if len(sink.events) != 1 {
		t.Fatalf("events = %+v", sink.events)
	}
	ev := sink.events[0]
	if ev.Kind != model.EventNative || ev.Text != "system/permission_denied" || ev.NativeID != "c0ffee00-0000-4000-8000-0000000000d1" || ev.Origin != model.OriginManaged {
		t.Errorf("event = %s %q %q %q", ev.Kind, ev.Text, ev.NativeID, ev.Origin)
	}
	var whole map[string]any
	if err := json.Unmarshal([]byte(permissionDenied), &whole); err != nil {
		t.Fatal(err)
	}
	if !reflect.DeepEqual(ev.Raw, whole) {
		t.Errorf("raw = %v, want the whole notice", ev.Raw)
	}
	if strings.Contains(logged.String(), "reading sdk message") {
		t.Errorf("the notice was read with a warning: %s", logged.String())
	}
	if len(sink.requests) != 0 || len(sink.turnStarts) != 0 {
		t.Errorf("the notice raised %d requests and started %d turns", len(sink.requests), len(sink.turnStarts))
	}
}

// a message the adapter cannot read is kept, whole, as a native event, and
// the warning is still logged. it is checked against the session as any
// other message is: one naming another session is reported once, as the
// session the runtime is on, and never relayed.
func TestAnUnreadableMessageIsKeptAndChecked(t *testing.T) {
	var logged bytes.Buffer
	dl.Init(dl.DefaultOptions().SetOutput(&logged))
	defer dl.Init()
	const unreadable = `{"type":"system","subtype":"something_new","message":42,"uuid":"c0ffee00-0000-4000-8000-0000000000u1","session_id":"s"}`
	r, sink, _ := testRuntime()
	r.nativeID, r.started = "s", true
	r.handle([]byte(`{"type":"event","msg":` + unreadable + `}`))
	if len(sink.events) != 1 {
		t.Fatalf("events = %+v", sink.events)
	}
	ev := sink.events[0]
	if ev.Kind != model.EventNative || ev.Text != "system/something_new" || ev.NativeID != "c0ffee00-0000-4000-8000-0000000000u1" || ev.Origin != model.OriginManaged || ev.Raw.(map[string]any)["message"] != float64(42) {
		t.Errorf("event = %s %q %q %q raw %v", ev.Kind, ev.Text, ev.NativeID, ev.Origin, ev.Raw)
	}
	if !strings.Contains(logged.String(), "reading sdk message") {
		t.Errorf("no warning was logged: %q", logged.String())
	}

	other := strings.Replace(unreadable, `"session_id":"s"`, `"session_id":"another"`, 1)
	r, sink, _ = testRuntime()
	r.nativeID, r.started = "s", true
	r.handle([]byte(`{"type":"event","msg":` + other + `}`))
	r.handle([]byte(`{"type":"event","msg":` + other + `}`))
	if len(sink.events) != 1 || sink.events[0].Kind != model.EventRuntime || sink.events[0].Facts == nil || sink.events[0].Facts.Session != "another" {
		t.Errorf("another session's unreadable message: events = %+v", sink.events)
	}
}
