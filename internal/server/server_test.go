package server

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/gorilla/websocket"

	"github.com/michaelquigley/mega/internal/environ"
	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/registry"
	"github.com/michaelquigley/mega/internal/service"
)

// mcpSentinel is in all the config says of an MCP server but its name, which
// is all a page may be told.
const mcpSentinel = "sentinel_7c1f"

// fixture is a real service over a disposable registry and a fake harness.
// client and dialer reach it at url, over loopback TCP or over a link
// (startLinked).
type fixture struct {
	url      string
	client   *http.Client
	dialer   *websocket.Dialer
	svc      *service.Service
	fake     *harnesstest.Harness
	regPath  string
	checkout string
}

func start(t *testing.T) *fixture {
	t.Helper()
	return startWith(t, defaultHeartbeat)
}

func startWith(t *testing.T, heartbeat time.Duration) *fixture {
	t.Helper()
	f, srv := build(t, nil)
	srv.heartbeat = heartbeat
	f.listen(t, srv)
	return f
}

// listen serves the complete surface on loopback TCP, as mega does.
func (f *fixture) listen(t *testing.T, srv *Server) {
	t.Helper()
	ts := httptest.NewServer(srv.Handler(func() (string, error) { return "", nil }))
	t.Cleanup(func() {
		f.svc.Close()
		ts.Close()
	})
	f.url, f.client, f.dialer = ts.URL, http.DefaultClient, websocket.DefaultDialer
}

// build makes the service and its server, not yet reachable.
func build(t *testing.T, onScan func(string, int64)) (*fixture, *Server) {
	t.Helper()
	regPath := filepath.Join(t.TempDir(), "registry.yaml")
	reg, err := registry.Load(regPath)
	if err != nil {
		t.Fatal(err)
	}
	logs := filepath.Join(filepath.Dir(regPath), "conversations")
	fake := harnesstest.New(model.HarnessClaude)
	svc, err := service.New(reg, service.Options{
		IsUntrusted:  func(checkout string) bool { return strings.HasSuffix(checkout, "untrusted") },
		EventLogPath: func(id string) string { return filepath.Join(logs, id, "events.jsonl") },
		Harnesses:    []harness.Harness{fake},
		Types:        []string{"design", "review"},
		MCPProfiles: []service.MCPProfile{
			{Name: "Development", Servers: []harness.StdioServer{{Name: "terminus", Command: "/opt/" + mcpSentinel, Args: []string{mcpSentinel}}}},
			{Name: "Studio", Servers: []harness.StdioServer{{Name: "terminus", Command: "/opt/" + mcpSentinel}, {Name: "baab", Command: "/opt/baab", Args: []string{mcpSentinel}, EnvVars: []string{"VAR_" + mcpSentinel}}}},
		},
		MCPDefault: "Development",
		// bash from a base with a temporary HOME: no start-up file of the
		// operator's is read.
		Resolver: noProfile(service.DefaultResolver([]string{"HOME=" + t.TempDir(), "SHELL=/bin/bash"})),
		OnScan:   onScan,
		Exit:     func(reason error) { panic(reason) }, // no write fails here
	})
	if err != nil {
		t.Fatal(err)
	}
	return &fixture{svc: svc, fake: fake, regPath: regPath, checkout: t.TempDir()}, New(svc, testAbout)
}

func (f *fixture) do(t *testing.T, method, path, body string) (int, map[string]any) {
	t.Helper()
	req, err := http.NewRequest(method, f.url+path, strings.NewReader(body))
	if err != nil {
		t.Fatal(err)
	}
	resp, err := f.client.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer resp.Body.Close()
	out := map[string]any{}
	// test-only inspection of emitted bytes.
	if err := json.NewDecoder(resp.Body).Decode(&out); err != nil && !errors.Is(err, io.EOF) {
		t.Fatalf("%s %s: decoding: %v", method, path, err)
	}
	return resp.StatusCode, out
}

func createBody(name, checkout string) string {
	data, _ := json.Marshal(map[string]string{"name": name, "checkout": checkout})
	return string(data)
}

func TestWorkspaceStartsEmptyWithArrays(t *testing.T) {
	f := start(t)
	status, body := f.do(t, http.MethodGet, "/api/state", "")
	if status != http.StatusOK {
		t.Fatalf("status = %d", status)
	}
	for _, key := range []string{"projects", "conversations"} {
		list, ok := body[key].([]any)
		if !ok || len(list) != 0 {
			t.Errorf("%s = %#v, want an empty array", key, body[key])
		}
	}
}

func TestProjectLifecycle(t *testing.T) {
	f := start(t)
	status, created := f.do(t, http.MethodPost, "/api/projects", createBody("fixture", f.checkout))
	if status != http.StatusCreated {
		t.Fatalf("create status = %d, body %v", status, created)
	}
	id, _ := created["id"].(string)
	if id == "" || created["name"] != "fixture" || created["checkout"] != f.checkout || created["untrusted"] != false {
		t.Fatalf("created = %v", created)
	}

	status, updated := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"name":"renamed"}`)
	if status != http.StatusOK || updated["name"] != "renamed" {
		t.Fatalf("update: %d %v", status, updated)
	}

	_, state := f.do(t, http.MethodGet, "/api/state", "")
	projects := state["projects"].([]any)
	if len(projects) != 1 || projects[0].(map[string]any)["name"] != "renamed" {
		t.Fatalf("state = %v", state)
	}

	status, _ = f.do(t, http.MethodDelete, "/api/projects/"+id, "")
	if status != http.StatusNoContent {
		t.Fatalf("delete status = %d", status)
	}
	if _, err := os.Stat(f.checkout); err != nil {
		t.Errorf("checkout was touched: %v", err)
	}
	_, state = f.do(t, http.MethodGet, "/api/state", "")
	if len(state["projects"].([]any)) != 0 {
		t.Fatalf("state after delete = %v", state)
	}
}

func TestTrustNoticeReachesTheWire(t *testing.T) {
	f := start(t)
	dir := filepath.Join(t.TempDir(), "untrusted")
	if err := os.Mkdir(dir, 0o755); err != nil {
		t.Fatal(err)
	}
	_, created := f.do(t, http.MethodPost, "/api/projects", createBody("x", dir))
	if created["untrusted"] != true {
		t.Errorf("created = %v", created)
	}
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	if state["projects"].([]any)[0].(map[string]any)["untrusted"] != true {
		t.Errorf("state = %v", state)
	}
	body, err := os.ReadFile(f.regPath)
	if err != nil {
		t.Fatal(err)
	}
	if strings.Contains(string(body), "untrusted:") {
		t.Errorf("notice was persisted:\n%s", body)
	}
}

func TestErrorStatuses(t *testing.T) {
	f := start(t)
	if status, _ := f.do(t, http.MethodPost, "/api/projects", createBody("a", f.checkout)); status != http.StatusCreated {
		t.Fatalf("seed status = %d", status)
	}
	for _, tc := range []struct {
		name, method, path, body string
		status                   int
		code                     string
	}{
		{"malformed body", http.MethodPost, "/api/projects", "{nope", http.StatusBadRequest, "invalid"},
		{"bad checkout", http.MethodPost, "/api/projects", createBody("b", "/definitely/absent"), http.StatusBadRequest, "invalid"},
		{"duplicate", http.MethodPost, "/api/projects", createBody("b", f.checkout), http.StatusConflict, "conflict"},
		{"rename absent", http.MethodPatch, "/api/projects/absent", `{"name":"x"}`, http.StatusNotFound, "not_found"},
		{"rename empty", http.MethodPatch, "/api/projects/absent", `{"name":" "}`, http.StatusBadRequest, "invalid"},
		{"delete absent", http.MethodDelete, "/api/projects/absent", "", http.StatusNotFound, "not_found"},
	} {
		status, body := f.do(t, tc.method, tc.path, tc.body)
		if status != tc.status || body["code"] != tc.code || body["message"] == "" {
			t.Errorf("%s: %d %v", tc.name, status, body)
		}
	}
}

func TestOversizedBodyIsRejected(t *testing.T) {
	f := start(t)
	huge := `{"name":"` + strings.Repeat("x", maxRequestBody+1) + `"}`
	status, body := f.do(t, http.MethodPost, "/api/projects", huge)
	if status != http.StatusRequestEntityTooLarge {
		t.Errorf("status = %d, body %v", status, body)
	}
}

func TestUnavailableCarriesItsMessage(t *testing.T) {
	// the service refuses work this way while it shuts down, and the operator
	// needs the reason.
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/projects", nil)
	writeError(rec, req, &service.Error{Code: service.CodeUnavailable, Message: "the service is shutting down"})
	if rec.Code != http.StatusServiceUnavailable || !strings.Contains(rec.Body.String(), `"the service is shutting down"`) {
		t.Errorf("%d %s", rec.Code, rec.Body.String())
	}
}

// once the service has closed, in the moment before the HTTP server stops,
// a read is refused as unavailable, not answered from what was let go.
func TestReadsAfterCloseAreUnavailable(t *testing.T) {
	f := start(t)
	f.svc.Close()
	for _, path := range []string{"/api/state", "/api/version"} {
		if status, body := f.do(t, http.MethodGet, path, ""); status != http.StatusServiceUnavailable || body["code"] != service.CodeUnavailable {
			t.Errorf("%s after close: %d %v", path, status, body)
		}
	}
}

func TestServerSideFaultHidesDetail(t *testing.T) {
	// an error that carries no code is an internal fault rather than a caller
	// error, and its detail stays in the log.
	rec := httptest.NewRecorder()
	req := httptest.NewRequest(http.MethodPost, "/api/projects", nil)
	writeError(rec, req, errors.New("reading '/home/someone/secret': permission denied"))
	if rec.Code != http.StatusInternalServerError || !strings.Contains(rec.Body.String(), `"internal error"`) || strings.Contains(rec.Body.String(), "secret") {
		t.Errorf("%d %s", rec.Code, rec.Body.String())
	}
}

func TestGuard(t *testing.T) {
	f := start(t)
	for _, tc := range []struct {
		name, host, origin string
		status             int
	}{
		{"same origin", "", "SAME", http.StatusOK},
		{"no origin", "", "", http.StatusOK},
		{"localhost host", "localhost:8470", "", http.StatusOK},
		{"ipv6 loopback host", "[::1]:8470", "", http.StatusOK},
		{"rebound host", "evil.example:8470", "", http.StatusForbidden},
		{"cross-site origin", "", "http://evil.example", http.StatusForbidden},
		{"other local port", "", "http://127.0.0.1:1", http.StatusForbidden},
		{"null origin", "", "null", http.StatusForbidden},
	} {
		req, err := http.NewRequest(http.MethodGet, f.url+"/api/state", nil)
		if err != nil {
			t.Fatal(err)
		}
		if tc.host != "" {
			req.Host = tc.host
		}
		switch tc.origin {
		case "":
		case "SAME":
			req.Header.Set("Origin", f.url)
		default:
			req.Header.Set("Origin", tc.origin)
		}
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		resp.Body.Close()
		if resp.StatusCode != tc.status {
			t.Errorf("%s: status = %d, want %d", tc.name, resp.StatusCode, tc.status)
		}
	}
}

func dialStream(t *testing.T, f *fixture) *websocket.Conn {
	t.Helper()
	url := "ws" + strings.TrimPrefix(f.url, "http") + "/api/stream"
	header := http.Header{"Origin": {f.url}}
	conn, resp, err := f.dialer.Dial(url, header)
	if err != nil {
		status := 0
		if resp != nil {
			status = resp.StatusCode
		}
		t.Fatalf("dial: %v (status %d)", err, status)
	}
	t.Cleanup(func() { conn.Close() })
	conn.SetReadDeadline(time.Now().Add(5 * time.Second))
	return conn
}

func TestStreamRejectsCrossSite(t *testing.T) {
	f := start(t)
	url := "ws" + strings.TrimPrefix(f.url, "http") + "/api/stream"
	header := http.Header{"Origin": {"http://evil.example"}}
	conn, resp, err := websocket.DefaultDialer.Dial(url, header)
	if err == nil {
		conn.Close()
		t.Fatal("cross-site stream connected")
	}
	if resp == nil || resp.StatusCode != http.StatusForbidden {
		t.Errorf("resp = %+v", resp)
	}
}

func TestStreamFansOutToEveryBrowser(t *testing.T) {
	f := start(t)
	first := dialStream(t, f)
	second := dialStream(t, f)

	if status, body := f.do(t, http.MethodPost, "/api/projects", createBody("a", f.checkout)); status != http.StatusCreated {
		t.Fatalf("create: %d %v", status, body)
	}
	for name, conn := range map[string]*websocket.Conn{"first": first, "second": second} {
		var frame map[string]any
		if err := conn.ReadJSON(&frame); err != nil {
			t.Fatalf("%s: %v", name, err)
		}
		if frame["state_changed"] != true {
			t.Errorf("%s: frame = %v", name, frame)
		}
		if _, present := frame["event"]; present {
			t.Errorf("%s: empty fields leaked: %v", name, frame)
		}
	}
}

func TestStreamHeartbeats(t *testing.T) {
	f := startWith(t, 20*time.Millisecond)
	conn := dialStream(t, f)
	// a state change may come first, such as the start-up check of the
	// harnesses finishing; the heartbeat follows.
	for range 10 {
		var frame map[string]any
		if err := conn.ReadJSON(&frame); err != nil {
			t.Fatal(err)
		}
		if _, ok := frame["heartbeat"]; ok {
			return
		}
		if frame["state_changed"] != true {
			t.Fatalf("frame = %v", frame)
		}
	}
	t.Error("no heartbeat")
}

func TestStreamEndsOnServiceClose(t *testing.T) {
	f := start(t)
	conn := dialStream(t, f)
	f.svc.Close()
	_, _, err := conn.ReadMessage()
	if !websocket.IsCloseError(err, websocket.CloseGoingAway) {
		t.Errorf("err = %v", err)
	}
}

func TestSinglePageFallbackAndAPIBoundary(t *testing.T) {
	f := start(t)
	resp, err := http.Get(f.url + "/")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK || !strings.HasPrefix(resp.Header.Get("Content-Type"), "text/html") {
		t.Errorf("index: %d %q", resp.StatusCode, resp.Header.Get("Content-Type"))
	}
	resp, err = http.Get(f.url + "/api/absent")
	if err != nil {
		t.Fatal(err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusNotFound {
		t.Errorf("unknown api path: %d", resp.StatusCode)
	}
}

// PATCH takes starred beside name; either alone leaves the other as it was.
func TestProjectStarOnTheWire(t *testing.T) {
	f := start(t)
	_, created := f.do(t, http.MethodPost, "/api/projects", createBody("fixture", f.checkout))
	id := created["id"].(string)
	if created["starred"] != false {
		t.Fatalf("a new project: starred %v", created["starred"])
	}
	status, starred := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"starred":true}`)
	if status != http.StatusOK || starred["starred"] != true || starred["name"] != "fixture" {
		t.Fatalf("star: %d %v", status, starred)
	}
	status, renamed := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"name":"renamed"}`)
	if status != http.StatusOK || renamed["starred"] != true || renamed["name"] != "renamed" {
		t.Fatalf("rename kept the star: %d %v", status, renamed)
	}
	_, state := f.do(t, http.MethodGet, "/api/state", "")
	if project := state["projects"].([]any)[0].(map[string]any); project["starred"] != true {
		t.Errorf("state = %v", project)
	}
	if status, body := f.do(t, http.MethodPatch, "/api/projects/"+id, `{}`); status != http.StatusBadRequest {
		t.Errorf("an empty change: %d %v", status, body)
	}
	if status, body := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"starred":"yes"}`); status != http.StatusBadRequest {
		t.Errorf("a star that is not a boolean: %d %v", status, body)
	}
	status, unstarred := f.do(t, http.MethodPatch, "/api/projects/"+id, `{"starred":false,"name":"again"}`)
	if status != http.StatusOK || unstarred["starred"] != false || unstarred["name"] != "again" {
		t.Errorf("both at once: %d %v", status, unstarred)
	}
}

// the path search answers names relative to the checkout, at most twenty,
// and a 404 for a project it does not know.
func TestPathSearchEndpoint(t *testing.T) {
	f := start(t)
	git := exec.Command("git", "init", "-q")
	git.Dir = f.checkout
	if out, err := git.CombinedOutput(); err != nil {
		t.Fatalf("git init: %v\n%s", err, out)
	}
	for i := range 25 {
		if err := os.WriteFile(filepath.Join(f.checkout, fmt.Sprintf("note-%02d.md", i)), nil, 0o644); err != nil {
			t.Fatal(err)
		}
	}
	if err := os.MkdirAll(filepath.Join(f.checkout, "docs"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(f.checkout, "docs", "Guide.md"), nil, 0o644); err != nil {
		t.Fatal(err)
	}
	_, created := f.do(t, http.MethodPost, "/api/projects", createBody("fixture", f.checkout))
	id, _ := created["id"].(string)

	status, body := f.do(t, http.MethodGet, "/api/projects/"+id+"/paths?q=md", "")
	paths, _ := body["paths"].([]any)
	if status != http.StatusOK || len(paths) != 20 {
		t.Fatalf("q=md: %d, %d paths: %v", status, len(paths), body)
	}
	status, body = f.do(t, http.MethodGet, "/api/projects/"+id+"/paths?q=guide", "")
	if paths, _ := body["paths"].([]any); status != http.StatusOK || len(paths) != 1 || paths[0] != "docs/Guide.md" {
		t.Fatalf("q=guide: %d %v", status, body)
	}
	status, body = f.do(t, http.MethodGet, "/api/projects/"+id+"/paths?q=zzz", "")
	if paths, ok := body["paths"].([]any); status != http.StatusOK || !ok || len(paths) != 0 {
		t.Fatalf("q=zzz: %d %v, want an empty array", status, body)
	}
	if status, body := f.do(t, http.MethodGet, "/api/projects/nope/paths?q=md", ""); status != http.StatusNotFound {
		t.Fatalf("unknown project: %d %v", status, body)
	}
}

// noProfile skips the profile scripts in a test resolver: these tests are not
// about them, and reading the system's on every resolution is slow.
func noProfile(r *environ.Resolver) *environ.Resolver {
	r.SkipProfile = true
	return r
}
