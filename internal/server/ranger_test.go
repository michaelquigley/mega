package server

import (
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/michaelquigley/mega/internal/ranger"
)

// fakeRanger answers each command with what it is set to, and gives url
// as the running Ranger's address.
type fakeRanger struct {
	status   ranger.Status
	err      error
	commands []string
	url      string
}

func (f *fakeRanger) Status() ranger.Status { return f.status }

func (f *fakeRanger) URL() string { return f.url }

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

// rangerSide is a Ranger serving one project's API and files as the test
// says, counting what reaches it.
type rangerSide struct {
	mu     sync.Mutex
	asked  []string
	bodies []string
	answer http.HandlerFunc
}

func (rs *rangerSide) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	body, _ := io.ReadAll(r.Body)
	rs.mu.Lock()
	rs.asked = append(rs.asked, r.Method+" "+r.URL.RequestURI())
	rs.bodies = append(rs.bodies, string(body))
	answer := rs.answer
	rs.mu.Unlock()
	answer(w, r)
}

func (rs *rangerSide) count() int {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	return len(rs.asked)
}

// a raw request to the fixture, with the answer's headers and bytes.
func (f *fixture) raw(t *testing.T, method, path, body string) (*http.Response, string) {
	t.Helper()
	req, err := http.NewRequest(method, f.url+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	if body != "" {
		req.Header.Set("Content-Type", "application/json")
	}
	resp, err := f.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	data, _ := io.ReadAll(resp.Body)
	return resp, string(data)
}

// rangerFixture is a mega with one project and a Ranger at rs.
func rangerFixture(t *testing.T, rs *rangerSide) (*fixture, *fakeRanger, string) {
	t.Helper()
	f, srv := build(t, nil)
	ts := httptest.NewServer(rs)
	t.Cleanup(ts.Close)
	fake := &fakeRanger{status: ranger.Status{State: ranger.StateRunning, Build: "v0.1.x"}, url: ts.URL}
	srv.SetRanger(fake)
	f.listen(t, srv)
	status, body := f.do(t, http.MethodPost, "/api/projects", createBody("alpha", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("register: %d %v", status, body)
	}
	return f, fake, body["id"].(string)
}

// a project's namespace carries Ranger's reads and changes for that project
// alone, with its query, body, status and type as they were; refuses any
// other project's, the index and the standalone page before Ranger hears of
// them; and never answers a refusal of its own with a 400, which Ranger's
// view takes as a v1 project.
func TestRangerNamespace(t *testing.T) {
	rs := &rangerSide{answer: func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case strings.HasSuffix(r.URL.Path, "/v2/project"):
			w.WriteHeader(http.StatusBadRequest)
			io.WriteString(w, `{"reason":"convention_mismatch"}`)
		case r.Method == http.MethodPost:
			w.WriteHeader(http.StatusConflict)
			io.WriteString(w, `{"reason":"item_conflict","message":"changed on disk"}`)
		default:
			io.WriteString(w, `{"lanes":[]}`)
		}
	}}
	f, fake, id := rangerFixture(t, rs)
	base := "/api/projects/" + id + "/ranger/"

	resp, body := f.raw(t, http.MethodGet, base+"api/v1/projects/"+id+"/v2/project", "")
	if resp.StatusCode != http.StatusBadRequest || body != `{"reason":"convention_mismatch"}` || resp.Header.Get("Content-Type") != "application/json" {
		t.Errorf("the convention read: %d %q %v", resp.StatusCode, body, resp.Header)
	}
	resp, body = f.raw(t, http.MethodGet, base+"api/v1/projects/"+id+"/search?q=lantern+swings&tag=beacon", "")
	if resp.StatusCode != http.StatusOK || body != `{"lanes":[]}` {
		t.Errorf("a search: %d %q", resp.StatusCode, body)
	}
	resp, body = f.raw(t, http.MethodPost, base+"api/v1/projects/"+id+"/items/a.md/state", `{"to":"horizon"}`)
	if resp.StatusCode != http.StatusConflict || body != `{"reason":"item_conflict","message":"changed on disk"}` {
		t.Errorf("a change Ranger refused: %d %q", resp.StatusCode, body)
	}
	rs.mu.Lock()
	want := []string{
		"GET /api/v1/projects/" + id + "/v2/project",
		"GET /api/v1/projects/" + id + "/search?q=lantern+swings&tag=beacon",
		"POST /api/v1/projects/" + id + "/items/a.md/state",
	}
	if !slices.Equal(rs.asked, want) || rs.bodies[2] != `{"to":"horizon"}` {
		t.Errorf("Ranger was asked %q with %q", rs.asked, rs.bodies)
	}
	rs.mu.Unlock()

	for _, tc := range []struct {
		method, path string
		status       int
		code         string
	}{
		{"GET", base + "api/v1/projects/other/board", http.StatusNotFound, "not_found"},
		{"POST", base + "api/v1/projects/other/items", http.StatusNotFound, "not_found"},
		{"GET", base + "roadmap/other/a.png", http.StatusNotFound, "not_found"},
		{"GET", base + "future/other/a/index.md", http.StatusNotFound, "not_found"},
		{"GET", base + "api/v1/projects", http.StatusNotFound, "not_found"},
		{"GET", base + "p/" + id, http.StatusNotFound, "not_found"},
		{"GET", base + "", http.StatusNotFound, "not_found"},
		{"GET", base + "api/v1/projects/" + id + "%2F..%2Fother/board", http.StatusNotFound, "not_found"},
		{"POST", base + "embed/manifest.json", http.StatusMethodNotAllowed, "invalid"},
		{"PUT", base + "future/" + id + "/a/index.md", http.StatusMethodNotAllowed, "invalid"},
		{"GET", "/api/projects/0000000000000000/ranger/api/v1/projects/0000000000000000/board", http.StatusNotFound, "not_found"},
	} {
		if status, body := f.do(t, tc.method, tc.path, "{}"); status != tc.status || body["code"] != tc.code {
			t.Errorf("%s %s: %d %v", tc.method, tc.path, status, body)
		}
	}
	if n := rs.count(); n != 3 {
		t.Errorf("Ranger was asked %d requests, want 3", n)
	}

	// a Ranger not running, and one not enabled, are told apart.
	fake.url, fake.status = "", ranger.Status{State: ranger.StateFailed, Reason: "Ranger exited"}
	if status, body := f.do(t, http.MethodGet, base+"api/v1/projects/"+id+"/v2/project", ""); status != http.StatusServiceUnavailable || body["code"] != "ranger_unavailable" || body["message"] != "Ranger is not running: Ranger exited" {
		t.Errorf("a failed Ranger: %d %v", status, body)
	}
	if n := rs.count(); n != 3 {
		t.Errorf("Ranger was asked %d requests, want 3", n)
	}
}

// with no Ranger enabled, a project's namespace says so.
func TestRangerNamespaceDisabled(t *testing.T) {
	f := start(t)
	_, body := f.do(t, http.MethodPost, "/api/projects", createBody("alpha", f.checkout))
	id := body["id"].(string)
	status, body := f.do(t, http.MethodGet, "/api/projects/"+id+"/ranger/api/v1/projects/"+id+"/v2/project", "")
	if status != http.StatusNotFound || body["code"] != "ranger_disabled" {
		t.Errorf("%d %v", status, body)
	}
}

// a checkout's files are answered by their extension: images in place, an
// SVG as an image that downloads when opened, Markdown as text, and HTML and
// anything else as a download, never sniffed and never a page. the bytes
// are as Ranger gave them.
func TestRangerFiles(t *testing.T) {
	content := map[string]string{
		"shot.png":    "\x89PNG\r\n\x1a\nnot really",
		"diagram.svg": `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`,
		"page.html":   "<html><script>alert(1)</script></html>",
		"notes.md":    "# notes\n",
		"data.bin":    "\x00\x01\x02",
		"Photo.JPEG":  "jpeg",
	}
	rs := &rangerSide{answer: func(w http.ResponseWriter, r *http.Request) {
		name := r.URL.Path[strings.LastIndex(r.URL.Path, "/")+1:]
		data, ok := content[name]
		if !ok {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		io.WriteString(w, data)
	}}
	f, _, id := rangerFixture(t, rs)
	for _, tc := range []struct {
		path, kind, disposition string
	}{
		{"roadmap/" + id + "/images/shot.png", "image/png", ""},
		{"future/" + id + "/an-item/Photo.JPEG", "image/jpeg", ""},
		{"future/" + id + "/an-item/diagram.svg", "image/svg+xml", `attachment; filename=diagram.svg`},
		{"future/" + id + "/an-item/page.html", "application/octet-stream", `attachment; filename=page.html`},
		{"future/" + id + "/an-item/data.bin", "application/octet-stream", `attachment; filename=data.bin`},
		{"future/" + id + "/an-item/notes.md", "text/plain; charset=utf-8", ""},
	} {
		resp, body := f.raw(t, http.MethodGet, "/api/projects/"+id+"/ranger/"+tc.path, "")
		name := tc.path[strings.LastIndex(tc.path, "/")+1:]
		h := resp.Header
		if resp.StatusCode != http.StatusOK || body != content[name] || h.Get("Content-Type") != tc.kind || h.Get("Content-Disposition") != tc.disposition ||
			h.Get("X-Content-Type-Options") != "nosniff" || h.Get("Content-Security-Policy") != "sandbox" {
			t.Errorf("%s: %d %q %v", tc.path, resp.StatusCode, body, h)
		}
	}
	resp, _ := f.raw(t, http.MethodGet, "/api/projects/"+id+"/ranger/future/"+id+"/an-item/missing.html", "")
	if resp.StatusCode != http.StatusNotFound || resp.Header.Get("Content-Type") != "text/plain; charset=utf-8" || resp.Header.Get("Content-Disposition") != "" {
		t.Errorf("a missing file: %d %v", resp.StatusCode, resp.Header)
	}
}

// a change Ranger may have made, whose answer is lost, is not known, and is
// never asked again. a Ranger that cannot be reached heard nothing.
func TestRangerLostAnswer(t *testing.T) {
	rs := &rangerSide{}
	rs.answer = func(w http.ResponseWriter, _ *http.Request) {
		conn, _, err := w.(http.Hijacker).Hijack()
		if err == nil {
			conn.Close()
		}
	}
	f, fake, id := rangerFixture(t, rs)
	move := "/api/projects/" + id + "/ranger/api/v1/projects/" + id + "/order/horizon"
	if status, body := f.do(t, http.MethodPut, move, `{"order":["a.md"]}`); status != http.StatusBadGateway || body["code"] != "outcome_unknown" {
		t.Errorf("a lost answer: %d %v", status, body)
	}
	if n := rs.count(); n != 1 {
		t.Errorf("Ranger was asked %d times, want once", n)
	}
	listener, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	fake.url = "http://" + listener.Addr().String()
	listener.Close()
	if status, body := f.do(t, http.MethodPut, move, `{"order":["a.md"]}`); status != http.StatusBadGateway || body["code"] != "ranger_unavailable" {
		t.Errorf("a Ranger not listening: %d %v", status, body)
	}
}

// the state read names each project's Ranger project where Ranger is
// enabled, and nowhere it is not, so the page can offer
// Ranger without asking it anything.
func TestRangerProjectOnTheState(t *testing.T) {
	projectsOf := func(f *fixture) []any {
		t.Helper()
		_, body := f.do(t, http.MethodGet, "/api/state", "")
		projects, _ := body["projects"].([]any)
		if len(projects) == 0 {
			t.Fatalf("no projects: %v", body)
		}
		return projects
	}

	f, _, id := rangerFixture(t, &rangerSide{})
	for _, p := range projectsOf(f) {
		if p := p.(map[string]any); p["id"] == id && p["ranger_project"] != id {
			t.Errorf("enabled: %v", p)
		}
	}

	off := start(t)
	off.do(t, http.MethodPost, "/api/projects", createBody("alpha", off.checkout))
	for _, p := range projectsOf(off) {
		if _, ok := p.(map[string]any)["ranger_project"]; ok {
			t.Errorf("disabled: %v", p)
		}
	}
}
