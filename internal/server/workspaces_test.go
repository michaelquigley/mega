package server

import (
	"encoding/json"
	"fmt"
	"net/http"
	"testing"

	"github.com/michaelquigley/df/dd"
)

// registerBody is a registration's body, encoded from the request type as the
// server reads it. the key and value of workspace_id are checked on the bytes
// themselves, so a change to the field's name on the wire fails here.
func registerBody(t *testing.T, name, checkout, workspaceID string) string {
	t.Helper()
	data, err := dd.UnbindJSON(&createProjectRequest{Name: name, Checkout: checkout, WorkspaceID: workspaceID})
	if err != nil {
		t.Fatal(err)
	}
	// test-only inspection of emitted bytes.
	sent := map[string]any{}
	if err := json.Unmarshal(data, &sent); err != nil || sent["workspace_id"] != workspaceID {
		t.Fatalf("the registration body does not carry workspace_id %q: %s (%v)", workspaceID, data, err)
	}
	return string(data)
}

func memberList(t *testing.T, w map[string]any) string {
	t.Helper()
	list, ok := w["members"].([]any)
	if !ok {
		t.Fatalf("members is not a list: %#v", w["members"])
	}
	out := ""
	for _, m := range list {
		member := m.(map[string]any)
		out += fmt.Sprintf("[%v %v]", member["project_id"], member["starred"])
	}
	return out
}

// the state read carries the named workspaces, [] for none and members as a
// list even when empty; registration takes workspace_id, and the commands
// answer with the workspace as written.
func TestWorkspacesOnTheWire(t *testing.T) {
	f := start(t)
	_, empty := f.do(t, http.MethodGet, "/api/workspace", "")
	if list, ok := empty["workspaces"].([]any); !ok || len(list) != 0 {
		t.Fatalf("no workspaces: %#v", empty["workspaces"])
	}

	status, music := f.do(t, http.MethodPost, "/api/workspaces", `{"name":" music "}`)
	if status != http.StatusCreated || music["name"] != "music" || music["show_outside"] != true || memberList(t, music) != "" {
		t.Fatalf("create: %d %v", status, music)
	}
	id := music["id"].(string)
	if status, body := f.do(t, http.MethodPost, "/api/workspaces", `{"name":"Music"}`); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("a second music: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/workspaces", `{"name":"all projects"}`); status != http.StatusConflict {
		t.Errorf("all projects: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/workspaces", `{"name":""}`); status != http.StatusBadRequest {
		t.Errorf("no name: %d %v", status, body)
	}

	status, project := f.do(t, http.MethodPost, "/api/projects", registerBody(t, "p", f.checkout, id))
	if status != http.StatusCreated {
		t.Fatalf("register into music: %d %v", status, project)
	}
	pid := project["id"].(string)
	member := "/api/workspaces/" + id + "/projects/" + pid
	status, starred := f.do(t, http.MethodPatch, member, `{"starred":true}`)
	if status != http.StatusOK || memberList(t, starred) != "["+pid+" true]" {
		t.Fatalf("star: %d %v", status, starred)
	}
	if status, body := f.do(t, http.MethodPatch, member, `{}`); status != http.StatusBadRequest {
		t.Errorf("a star change without starred: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPut, member, ""); status != http.StatusOK || memberList(t, body) != "["+pid+" true]" {
		t.Errorf("joining again: %d %v", status, body)
	}
	status, renamed := f.do(t, http.MethodPatch, "/api/workspaces/"+id, `{"name":"songs","show_outside":false}`)
	if status != http.StatusOK || renamed["name"] != "songs" || renamed["show_outside"] != false {
		t.Errorf("rename and quiet: %d %v", status, renamed)
	}
	if status, body := f.do(t, http.MethodPatch, "/api/workspaces/"+id, `{}`); status != http.StatusBadRequest {
		t.Errorf("an empty change: %d %v", status, body)
	}

	_, read := f.do(t, http.MethodGet, "/api/workspace", "")
	list := read["workspaces"].([]any)
	if len(list) != 1 {
		t.Fatalf("read: %v", read["workspaces"])
	}
	if w := list[0].(map[string]any); w["id"] != id || w["name"] != "songs" || w["show_outside"] != false || memberList(t, w) != "["+pid+" true]" {
		t.Errorf("read: %v", w)
	}
	if read["projects"].([]any)[0].(map[string]any)["starred"] != false {
		t.Error("a star in a workspace reached the project's own")
	}

	if status, body := f.do(t, http.MethodDelete, member, ""); status != http.StatusOK || memberList(t, body) != "" {
		t.Errorf("leave: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPatch, member, `{"starred":true}`); status != http.StatusNotFound {
		t.Errorf("a star after leaving: %d %v", status, body)
	}
	if status, _ := f.do(t, http.MethodDelete, "/api/workspaces/"+id, ""); status != http.StatusNoContent {
		t.Errorf("delete: %d", status)
	}
	if status, body := f.do(t, http.MethodPut, member, ""); status != http.StatusNotFound || body["code"] != "not_found" {
		t.Errorf("join a deleted workspace: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPost, "/api/projects", registerBody(t, "q", t.TempDir(), id)); status != http.StatusNotFound {
		t.Errorf("register into a deleted workspace: %d %v", status, body)
	}
	_, read = f.do(t, http.MethodGet, "/api/workspace", "")
	if len(read["projects"].([]any)) != 1 || len(read["workspaces"].([]any)) != 0 {
		t.Errorf("after the deletion: %v", read)
	}
}

// a workspace command is announced on the stream as any change to the
// arrangement.
func TestWorkspaceChangesReachTheStream(t *testing.T) {
	f := start(t)
	conn := dialStream(t, f)
	if status, body := f.do(t, http.MethodPost, "/api/workspaces", `{"name":"music"}`); status != http.StatusCreated {
		t.Fatalf("create: %d %v", status, body)
	}
	var frame map[string]any
	if err := conn.ReadJSON(&frame); err != nil {
		t.Fatal(err)
	}
	if frame["workspace_changed"] != true {
		t.Errorf("frame = %v", frame)
	}
}
