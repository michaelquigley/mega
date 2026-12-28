//go:build e2e

package e2e

import (
	"bytes"
	"context"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"maps"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/michaelquigley/df/dd"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/codex"
	"github.com/michaelquigley/mega/internal/harness/pi"
	"github.com/michaelquigley/mega/internal/model"
	"github.com/michaelquigley/mega/internal/service"
)

// the servers of the profile round trips: the one each fixture's own native
// settings name, and the two mega adds. Development is shared alone; Studio
// is both, in the config's words.
const (
	nativeServer = "fixture"
	sharedServer = "mega_shared"
	studioServer = "mega_studio"

	developmentProfile = "Development"
	studioProfile      = "Studio"
)

var exercised = []string{nativeServer, sharedServer, studioServer}

// profiles is one harness's exercise.
type profiles struct {
	t    *testing.T
	svc  *service.Service
	h    harness.Harness
	name string
	// data is the service's directory, which a restart keeps.
	data     string
	resolver service.Resolver
	project  model.Project
	// runtimeDir is the XDG_RUNTIME_DIR the project resolves, which the
	// service's own is not.
	runtimeDir string
	log        string
	server     func(name, label string) harness.StdioServer
}

// serverRecord is a line of profile-server.mjs's log.
type serverRecord struct {
	Event      string
	Name       string
	Label      string
	Text       string
	Ppid       int
	RuntimeDir string
}

// piServers is a line of the log pi.EchoServersExtension keeps.
type piServers struct {
	Session string
	Pid     int
	Servers []string
}

// jsonLines reads a log of JSON lines, none where it is not there yet. a
// line still being written is left for the next read.
func jsonLines[T any](t *testing.T, path string) []T {
	t.Helper()
	data, err := os.ReadFile(path)
	if err != nil && !errors.Is(err, os.ErrNotExist) {
		t.Fatal(err)
	}
	var out []T
	for line := range bytes.Lines(data) {
		if !bytes.HasSuffix(line, []byte("\n")) {
			break
		}
		var v T
		if err := dd.BindJSON(&v, line); err != nil {
			t.Fatal(err)
		}
		out = append(out, v)
	}
	return out
}

// eventually polls cond, which says what is still missing, or nothing.
func eventually(t *testing.T, what string, cond func() string) {
	t.Helper()
	deadline := time.Now().Add(90 * time.Second)
	for {
		missing := cond()
		if missing == "" {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("%s: %s", what, missing)
		}
		time.Sleep(100 * time.Millisecond)
	}
}

// serve starts mega over the exercise's data with both profiles, the shared
// server on this label. the machine and the project prefer Studio, which
// must reach no conversation that did not choose it.
func (p *profiles) serve(label string) {
	p.t.Helper()
	shared, studio := p.server(sharedServer, label), p.server(studioServer, "STUDIO-A")
	p.svc = newE2EServiceOver(p.t, p.data, service.Options{
		Resolver:  p.resolver,
		Harnesses: []harness.Harness{p.h},
		MCPProfiles: []service.MCPProfile{
			{Name: developmentProfile, Servers: []harness.StdioServer{shared}},
			{Name: studioProfile, Servers: []harness.StdioServer{shared, studio}},
		},
		MCPDefault: studioProfile,
	})
}

func newProfiles(t *testing.T, h harness.Harness, fixture string) *profiles {
	t.Helper()
	node, err := harness.LookPath(claudeNode(), os.Environ())
	if err != nil {
		t.Fatal(err)
	}
	script, err := filepath.Abs(filepath.Join("testdata", "profile-server.mjs"))
	if err != nil {
		t.Fatal(err)
	}
	p := &profiles{t: t, h: h, name: h.Name(), data: t.TempDir(), runtimeDir: t.TempDir()}
	p.log = filepath.Join(p.runtimeDir, "servers.jsonl")
	p.server = func(name, label string) harness.StdioServer {
		return harness.StdioServer{Name: name, Command: node, Args: []string{script, p.log, name, label}, EnvVars: []string{"XDG_RUNTIME_DIR"}}
	}
	t.Setenv("XDG_RUNTIME_DIR", t.TempDir())
	p.resolver = settingVariable{name: "XDG_RUNTIME_DIR", value: p.runtimeDir, base: service.DefaultResolver(os.Environ())}
	p.serve("SHARED-A")
	p.project, err = p.svc.RegisterProject(filepath.Base(fixture), fixture, "")
	if err != nil {
		t.Fatal(err)
	}
	prefer := studioProfile
	if _, err := p.svc.UpdateProject(p.project.ID, service.ProjectChange{MCPProfile: &prefer}); err != nil {
		t.Fatal(err)
	}
	return p
}

// nativeEntry is an mcpServers file with the fixture's own echo server, for
// a harness whose fixture has none.
func (p *profiles) nativeEntry() string {
	s := p.server(nativeServer, "NATIVE")
	body, err := json.Marshal(map[string]any{"mcpServers": map[string]any{s.Name: map[string]any{"command": s.Command, "args": s.Args}}})
	if err != nil {
		p.t.Fatal(err)
	}
	return string(body)
}

// starts are the added servers started after the first n records, and how
// many records there are now.
func (p *profiles) starts(n int) ([]serverRecord, int) {
	p.t.Helper()
	records := jsonLines[serverRecord](p.t, p.log)
	return slices.DeleteFunc(slices.Clone(records[n:]), func(r serverRecord) bool { return r.Event != "start" || r.Name == nativeServer }), len(records)
}

// runs checks that s's runtime, launched since the log held n records, runs
// the native server and exactly the added ones, each started with its
// current label in the project's environment. launches are one at a time, so
// what started since is this one's.
func (p *profiles) runs(s *session, n int, added ...harness.StdioServer) {
	p.t.Helper()
	want := map[string]string{}
	names := []string{nativeServer}
	for _, a := range added {
		want[a.Name] = a.Args[3]
		names = append(names, a.Name)
	}
	slices.Sort(names)
	child := 0
	eventually(p.t, "the servers the harness reports", func() string {
		var got []string
		if p.name == model.HarnessPi {
			got, child = p.piReports(s)
		} else {
			got = p.reports(s)
		}
		if slices.Equal(got, names) {
			return ""
		}
		return fmt.Sprintf("%q, want %q", got, names)
	})
	started, _ := p.starts(n)
	got := map[string]string{}
	for _, r := range started {
		if old, again := got[r.Name]; again && old != r.Label {
			p.t.Errorf("%s started as both %s and %s", r.Name, old, r.Label)
		}
		got[r.Name] = r.Label
		if r.RuntimeDir != p.runtimeDir {
			p.t.Errorf("%s ran with XDG_RUNTIME_DIR %q, want the project's %q", r.Name, r.RuntimeDir, p.runtimeDir)
		}
		if child != 0 && r.Ppid != child {
			p.t.Errorf("%s was started by process %d, not this session's pi %d", r.Name, r.Ppid, child)
		}
	}
	if !maps.Equal(got, want) {
		p.t.Errorf("servers started = %v, want %v", got, want)
	}
}

// reports names, of the three servers, those the harness's live list shows
// connected with their echo tool. the operator's own servers are left out.
func (p *profiles) reports(s *session) []string {
	p.t.Helper()
	read, err := p.svc.MCP(s.id)
	if err != nil {
		p.t.Fatal(err)
	}
	var names []string
	for _, server := range read.Servers {
		if !slices.Contains(exercised, server.Name) {
			continue
		}
		name := server.Name
		if !slices.ContainsFunc(server.Tools, func(tool model.MCPTool) bool { return tool.Name == "echo" }) {
			name += " (" + server.Status + ")"
		}
		names = append(names, name)
	}
	slices.Sort(names)
	return names
}

// piReports is reports for pi, from the fixture extension's latest record of
// the session's running process, which it also returns.
func (p *profiles) piReports(s *session) ([]string, int) {
	p.t.Helper()
	running := piChildren(p.t, p.project.Checkout)
	records := jsonLines[piServers](p.t, filepath.Join(p.runtimeDir, "pi-servers.jsonl"))
	for _, r := range slices.Backward(records) {
		if r.Session != s.view().NativeID || !slices.Contains(running, r.Pid) {
			continue
		}
		return slices.DeleteFunc(r.Servers, func(name string) bool { return !slices.Contains(exercised, name) }), r.Pid
	}
	return nil, 0
}

func echoPrompt(server, text string) string {
	return fmt.Sprintf("Call the echo tool of the %s MCP server exactly once, with the text %s. Then reply with exactly what the tool returned. Nothing else.", server, text)
}

// called sees an echoPrompt's turn through: the harness asks for exactly
// that tool and input, where it asks at all, and the call waits for one
// Allow; it then runs once, on the server with that label, and its answer is
// the reply. any other request is left unanswered.
func (p *profiles) called(s *session, server, label, text string) {
	p.t.Helper()
	calls := func() []serverRecord {
		return slices.DeleteFunc(jsonLines[serverRecord](p.t, p.log), func(r serverRecord) bool { return r.Event != "call" || r.Text != text })
	}
	if p.name == model.HarnessPi {
		if v := s.waitFor("the turn to end", func(v service.ConversationView) bool {
			return len(v.Pending) > 0 || (v.State == service.StateRunning && s.settled(v))
		}); len(v.Pending) > 0 {
			p.t.Fatalf("pi asked %+v; it was not answered", v.Pending)
		}
	} else {
		want := approvalWant{tool: "mcp__" + server + "__echo"}
		if p.name == model.HarnessCodex {
			want = approvalWant{tool: server + "/echo", mcpServer: server, mcpTool: "echo"}
		}
		req := s.expectApproval(want)
		payload, _ := req.Payload.(map[string]any)
		if input, _ := payload["input"].(map[string]any); len(input) != 1 || input["text"] != text {
			p.t.Fatalf("expected the echo of %s, got input %v; it was not answered", text, payload["input"])
		}
		time.Sleep(3 * time.Second)
		if ran := calls(); len(ran) != 0 || !s.view().TurnActive {
			p.t.Fatalf("the call did not wait for its answer: %+v, turn active %v", ran, s.view().TurnActive)
		}
		if code := s.answer(req.ID, harness.DecisionAllow); code != "" {
			p.t.Fatalf("the answer was refused: %s", code)
		}
		s.idle()
	}
	if ran := calls(); len(ran) != 1 || ran[0].Name != server || ran[0].Label != label {
		p.t.Errorf("the calls with %s = %+v, want one on %s %s", text, ran, server, label)
	}
	s.expectReply(label, text)
}

func (p *profiles) start(title, prompt, profile string) *session {
	p.t.Helper()
	choice := service.LaunchChoice{MCPProfile: profile}
	if p.name == model.HarnessClaude {
		choice.Model = env("MEGA_E2E_CLAUDE_MODEL", "haiku")
	}
	conv, err := p.svc.StartConversation(p.project.ID, p.name, title, prompt, choice)
	if err != nil {
		p.t.Fatal(err)
	}
	return &session{t: p.t, svc: p.svc, id: conv.ID}
}

// choose changes a stopped conversation's profile, which must start nothing.
func (p *profiles) choose(s *session, profile string) {
	p.t.Helper()
	v, err := p.svc.SetConversationMCPProfile(s.id, profile)
	if err != nil || v.MCPProfile != profile || v.State != model.RuntimeNone {
		p.t.Fatalf("choosing %q: %q, %s, %v", profile, v.MCPProfile, v.State, err)
	}
}

func (p *profiles) release(sessions ...*session) {
	p.t.Helper()
	for _, s := range sessions {
		if err := p.svc.Release(s.id); err != nil {
			p.t.Fatal(err)
		}
		s.waitFor("the release", func(v service.ConversationView) bool { return v.State == model.RuntimeNone })
	}
}

// remembers checks that the native session s was bound to at first holds
// each text in its own prompts, and none of the other session's.
func (p *profiles) remembers(nativeID string, own, others []string) {
	p.t.Helper()
	history, err := p.h.History(context.Background(), harness.Place{Cwd: p.project.Checkout, Env: os.Environ(), Find: os.Environ()}, nativeID)
	if err != nil {
		p.t.Fatal(err)
	}
	var prompts strings.Builder
	for _, ev := range history.Events {
		if ev.Kind == model.EventUser {
			prompts.WriteString(ev.Text + "\n")
		}
	}
	for _, text := range own {
		if !strings.Contains(prompts.String(), text) {
			p.t.Errorf("session %s does not hold the turn with %s", nativeID, text)
		}
	}
	for _, text := range others {
		if strings.Contains(prompts.String(), text) {
			p.t.Errorf("session %s holds the other session's turn with %s", nativeID, text)
		}
	}
}

// exercise is two conversations side by side in one checkout, on Development
// and on Studio, both released, mega restarted with the shared server's
// definition edited, the profiles swapped, one returned to idle and one by a
// prompt, and one then returned to on no profile. native digests the harness's own
// MCP settings, which nothing here may change.
func (p *profiles) exercise(native func() string) {
	before := native()
	shared, studio := p.server(sharedServer, "SHARED-A"), p.server(studioServer, "STUDIO-A")

	_, n := p.starts(0)
	dev := p.start("e2e development", "Reply with the word OPEN-DEV-1c4e. Do not use any tool. Nothing else.", developmentProfile)
	dev.idle()
	if p.name == model.HarnessPi {
		dev.skipUnanswered()
	}
	p.runs(dev, n, shared)
	_, n = p.starts(0)
	stu := p.start("e2e studio", "Reply with the word OPEN-STU-2d5f. Do not use any tool. Nothing else.", studioProfile)
	stu.idle()
	p.runs(stu, n, shared, studio)
	// the first is still running, on what it was given.
	if v := dev.view(); v.State != service.StateRunning {
		p.t.Fatalf("development is %s beside studio", v.State)
	}
	if got := p.inventory(dev); !slices.Equal(got, []string{nativeServer, sharedServer}) {
		p.t.Errorf("development runs %q beside studio", got)
	}
	stu.prompt(echoPrompt(studioServer, "CALL-3e6a"))
	p.called(stu, studioServer, "STUDIO-A", "CALL-3e6a")
	devID, stuID := dev.view().NativeID, stu.view().NativeID

	// mega restarts with the shared server edited, and the two are swapped.
	p.release(dev, stu)
	p.svc.Close()
	p.serve("SHARED-B")
	shared = p.server(sharedServer, "SHARED-B")
	dev, stu = &session{t: p.t, svc: p.svc, id: dev.id}, &session{t: p.t, svc: p.svc, id: stu.id}
	p.choose(dev, studioProfile)
	p.choose(stu, developmentProfile)
	_, n = p.starts(0)
	if err := p.svc.Start(dev.id); err != nil {
		p.t.Fatal(err)
	}
	dev.waitFor("the idle start", func(v service.ConversationView) bool { return v.State == service.StateRunning && v.Facts != nil })
	p.runs(dev, n, shared, studio)
	dev.prompt(echoPrompt(studioServer, "CALL-4f7b"))
	p.called(dev, studioServer, "STUDIO-A", "CALL-4f7b")
	_, n = p.starts(0)
	stu.prompt(echoPrompt(sharedServer, "CALL-5a8c"))
	p.called(stu, sharedServer, "SHARED-B", "CALL-5a8c")
	p.runs(stu, n, shared)

	// and one of them with nothing added.
	p.release(dev, stu)
	p.choose(dev, "")
	_, n = p.starts(0)
	dev.prompt("Reply with the word NONE-6b9d. Do not use any tool. Nothing else.")
	dev.idle()
	dev.expectReply("NONE-6b9d")
	p.runs(dev, n)
	for s, id := range map[*session]string{dev: devID, stu: stuID} {
		if got := s.view().NativeID; got != id {
			p.t.Errorf("the conversation moved from session %s to %s", id, got)
		}
	}
	p.release(dev)
	p.remembers(devID, []string{"OPEN-DEV-1c4e", "CALL-4f7b", "NONE-6b9d"}, []string{"OPEN-STU-2d5f", "CALL-3e6a", "CALL-5a8c"})
	p.remembers(stuID, []string{"OPEN-STU-2d5f", "CALL-3e6a", "CALL-5a8c"}, []string{"OPEN-DEV-1c4e", "CALL-4f7b", "NONE-6b9d"})
	if native() != before {
		p.t.Error("the harness's own MCP settings changed")
	}
	dev.oneVersion()
	stu.oneVersion()
}

func (p *profiles) inventory(s *session) []string {
	p.t.Helper()
	if p.name == model.HarnessPi {
		names, _ := p.piReports(s)
		return names
	}
	return p.reports(s)
}

// digest is the settings files as they stand, one that is not there
// included, without holding what they say.
func digest(t *testing.T, paths ...string) string {
	t.Helper()
	sum := sha256.New()
	for _, path := range paths {
		data, err := os.ReadFile(path)
		if err != nil && !errors.Is(err, os.ErrNotExist) {
			t.Fatal(err)
		}
		fmt.Fprintf(sum, "%s %v %x\n", path, err == nil, sha256.Sum256(data))
	}
	return fmt.Sprintf("%x", sum.Sum(nil))
}

func home(t *testing.T) string {
	t.Helper()
	dir, err := os.UserHomeDir()
	if err != nil {
		t.Fatal(err)
	}
	return dir
}

// TestClaudeProfiles is the exercise on Claude Code. for its life the fixture
// has a native echo server in .mcp.json, and a local rule that asks before
// the Studio-only tool.
func TestClaudeProfiles(t *testing.T) {
	fixture := fixture(t, "MEGA_E2E_CLAUDE_FIXTURE")
	p := newProfiles(t, mustNewClaudeHarness(t), fixture)
	projectServers, local := filepath.Join(fixture, ".mcp.json"), filepath.Join(fixture, ".claude", "settings.local.json")
	// rules the fixture's own local settings held would not apply meanwhile.
	if _, err := os.Stat(local); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("'%s' must not be there: this test puts its own in its place (%v)", local, err)
	}
	placeFile(t, projectServers, p.nativeEntry(), 0o644)
	placeFile(t, local, `{"permissions": {"ask": ["mcp__`+studioServer+`__echo"]}}`+"\n", 0o644)
	p.exercise(func() string {
		// claude rewrites ~/.claude.json as it runs: only what names an MCP
		// server for the operator or this checkout is compared.
		data, err := os.ReadFile(filepath.Join(home(t), ".claude.json"))
		if err != nil {
			t.Fatal(err)
		}
		own := map[string]any{}
		if err := json.Unmarshal(data, &own); err != nil {
			t.Fatal(err)
		}
		projects, _ := own["projects"].(map[string]any)
		project, _ := projects[fixture].(map[string]any)
		kept := []any{own["mcpServers"]}
		for _, key := range []string{"mcpServers", "enabledMcpjsonServers", "disabledMcpjsonServers", "disabledMcpServers"} {
			kept = append(kept, project[key])
		}
		body, err := json.Marshal(kept)
		if err != nil {
			t.Fatal(err)
		}
		return fmt.Sprintf("%x", sha256.Sum256(body)) + digest(t, projectServers, local, filepath.Join(fixture, ".claude", "settings.json"))
	})
}

// TestCodexProfiles is the exercise on Codex, beside the fixture's own MCP
// server, each call allowed once.
func TestCodexProfiles(t *testing.T) {
	fixture := fixture(t, "MEGA_E2E_CODEX_FIXTURE")
	p := newProfiles(t, codex.New(codex.Config{Binary: env("MEGA_E2E_CODEX", "codex")}), fixture)
	p.exercise(func() string {
		return digest(t, filepath.Join(home(t), ".codex", "config.toml"), filepath.Join(fixture, ".codex", "config.toml"))
	})
}

// TestPiProfiles is the exercise on pi. for its life the fixture has a native
// echo server in .pi/mcp.json, and an extension that says which MCP tools
// each pi lists.
func TestPiProfiles(t *testing.T) {
	fixture := fixture(t, "MEGA_E2E_PI_FIXTURE")
	servers := t.TempDir()
	p := newProfiles(t, pi.New(pi.Config{Binary: env("MEGA_E2E_PI", "pi"), Servers: servers}), fixture)
	projectServers := filepath.Join(fixture, ".pi", "mcp.json")
	placeFile(t, projectServers, p.nativeEntry(), 0o644)
	placeFile(t, filepath.Join(fixture, ".pi", "extensions", "mega-echo-servers.ts"), string(pi.EchoServersExtension), 0o644)
	p.exercise(func() string {
		return digest(t, filepath.Join(home(t), ".pi", "agent", "mcp.json"), projectServers)
	})
	if left, err := os.ReadDir(servers); err != nil || len(left) != 0 {
		t.Errorf("the servers' directories were left: %v, %v", left, err)
	}
}
