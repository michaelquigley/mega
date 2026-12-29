package server

import (
	"io"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/mega/internal/model"
)

// a project says whether it is active or suspended, and the two commands
// change it once they are done: 202 with nothing in it, or a refusal that
// says what to do.
func TestSuspendAndResumeOnTheWire(t *testing.T) {
	f := start(t)
	_, body := f.do(t, http.MethodPost, "/api/projects", createBody("alpha", f.checkout))
	if body["suspension"] != "active" {
		t.Errorf("registered as %v", body["suspension"])
	}
	id := body["id"].(string)
	suspension := func() any {
		t.Helper()
		_, body := f.do(t, http.MethodGet, "/api/state", "")
		return body["projects"].([]any)[0].(map[string]any)["suspension"]
	}
	ask := func(command string, status int, code any) string {
		t.Helper()
		got, body := f.do(t, http.MethodPost, "/api/projects/"+id+"/"+command, "")
		if got != status || body["code"] != code || (code == nil && len(body) != 0) {
			t.Errorf("%s: %d %v, want %d %v", command, got, body, status, code)
		}
		message, _ := body["message"].(string)
		return message
	}

	_, body = f.do(t, http.MethodPost, "/api/projects/"+id+"/conversations", `{"harness":"claude","prompt":"the render"}`)
	conversation := body["id"].(string)
	rt := f.fake.Last()
	rt.Emit(&model.Event{Kind: model.EventRuntime, Status: model.StatusStarted, Facts: &model.RuntimeFacts{Session: rt.NativeID()}})
	if says := ask("suspend", http.StatusConflict, "conflict"); !strings.Contains(says, "'the render' has a turn in flight") {
		t.Errorf("the refusal says %q", says)
	}
	rt.Emit(&model.Event{Kind: model.EventTurnEnd, Status: model.TurnSuccess})
	ask("suspend", http.StatusAccepted, nil)
	if !rt.Exited() || suspension() != "suspended" {
		t.Errorf("answered with the project %v", suspension())
	}
	ask("suspend", http.StatusAccepted, nil)
	if status, body := f.do(t, http.MethodPost, "/api/conversations/"+conversation+"/prompt", `{"text":"go"}`); status != http.StatusConflict || body["code"] != "conflict" {
		t.Errorf("a prompt to it: %d %v", status, body)
	}
	// an edit is not a way to resume one, or to suspend one.
	if status, body := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"name":"beta","suspended":false,"suspension":"active"}`); status != http.StatusOK || body["name"] != "beta" || body["suspension"] != "suspended" {
		t.Errorf("a rename: %d %v", status, body)
	}

	if err := os.Rename(f.checkout, f.checkout+"-away"); err != nil {
		t.Fatal(err)
	}
	if says := ask("resume", http.StatusConflict, "checkout_missing"); !strings.Contains(says, f.checkout) {
		t.Errorf("the refusal says %q", says)
	}
	if err := os.Rename(f.checkout+"-away", f.checkout); err != nil {
		t.Fatal(err)
	}
	ask("resume", http.StatusAccepted, nil)
	if suspension() != "active" || len(f.fake.Runtimes()) != 1 {
		t.Errorf("after resuming: %v, with %d launches", suspension(), len(f.fake.Runtimes()))
	}
	id = "0000000000000000"
	ask("suspend", http.StatusNotFound, "not_found")
	ask("resume", http.StatusNotFound, "not_found")
}

// what is passed to a project's Ranger holds a suspension off until its answer
// is whole, and nothing is passed once the project is suspended, from a page
// opened before it included.
func TestASuspensionAndAProjectsRanger(t *testing.T) {
	half, release := make(chan struct{}), make(chan struct{})
	rs := &rangerSide{answer: func(w http.ResponseWriter, _ *http.Request) {
		io.WriteString(w, `{"half":`)
		w.(http.Flusher).Flush()
		half <- struct{}{}
		<-release
		io.WriteString(w, `1}`)
	}}
	f, _, id := rangerFixture(t, rs)
	board := "/api/projects/" + id + "/ranger/api/v1/projects/" + id + "/v2/order/place"
	suspend := "/api/projects/" + id + "/suspend"
	for _, method := range []string{http.MethodPost, http.MethodGet} {
		done := make(chan string, 1)
		go func() {
			_, body := f.raw(t, method, board, "")
			done <- body
		}()
		<-half
		if status, body := f.do(t, http.MethodPost, suspend, ""); status != http.StatusConflict || body["code"] != "conflict" {
			t.Errorf("suspending during a %s: %d %v", method, status, body)
		}
		release <- struct{}{}
		if body := <-done; body != `{"half":1}` {
			t.Errorf("the %s was answered %q", method, body)
		}
	}
	// the answer reaches the page a moment before the request is over here.
	deadline := time.Now().Add(2 * time.Second)
	for {
		status, body := f.do(t, http.MethodPost, suspend, "")
		if status == http.StatusAccepted {
			break
		}
		if time.Now().After(deadline) {
			t.Fatalf("suspending after both: %d %v", status, body)
		}
		time.Sleep(5 * time.Millisecond)
	}
	for _, method := range []string{http.MethodPost, http.MethodGet} {
		if status, body := f.do(t, method, board, ""); status != http.StatusConflict || body["code"] != "conflict" {
			t.Errorf("a %s of a suspended project's Ranger: %d %v", method, status, body)
		}
	}
	if n := rs.count(); n != 2 {
		t.Errorf("Ranger was asked %d requests, want 2", n)
	}
}
