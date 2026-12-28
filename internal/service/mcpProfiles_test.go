package service

import (
	"os"
	"reflect"
	"slices"
	"strings"
	"sync"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/harness/harnesstest"
	"github.com/michaelquigley/mega/internal/model"
)

// studioRoot is an argument only the config may show.
const studioRoot = "/srv/music/sentinel-7c1f"

func terminus(arg string) harness.StdioServer {
	return harness.StdioServer{Name: "terminus", Command: "/opt/terminus", Args: []string{arg}}
}

func development() MCPProfile {
	return MCPProfile{Name: "Development", Servers: []harness.StdioServer{terminus("serve")}}
}

func studio(arg string) MCPProfile {
	return MCPProfile{Name: "Studio", Servers: []harness.StdioServer{
		terminus("serve"),
		{Name: "baab", Command: "/opt/baab", Args: []string{arg}, EnvVars: []string{"XDG_RUNTIME_DIR"}},
	}}
}

// offering restarts r's service with these profiles.
func (r *rig) offering(preferred string, profiles ...MCPProfile) {
	r.t.Helper()
	r.svc.Close()
	r.svc = newServiceOffering(r.t, r.path, allTrusted, profiles, preferred, r.fake)
}

// profiled starts a conversation on a profile, lets it reply, and leaves its
// runtime idle.
func (r *rig) profiled(prompt, profile string) (ConversationView, *harnesstest.Runtime) {
	r.t.Helper()
	conv, err := r.svc.StartConversation(r.project.ID, model.HarnessClaude, "", prompt, LaunchChoice{MCPProfile: profile})
	if err != nil {
		r.t.Fatal(err)
	}
	rt := r.fake.Last()
	started(rt)
	finishTurn(rt, "a-"+prompt, "done")
	return r.view(conv.ID), rt
}

func (r *rig) letGo(id string, rt *harnesstest.Runtime) {
	r.t.Helper()
	if err := r.svc.Release(id); err != nil {
		r.t.Fatal(err)
	}
	waitFor(r.t, "the runtime to exit", func() bool { return rt.Exited() && r.view(id).State == model.RuntimeNone })
}

func (r *rig) asks(rt *harnesstest.Runtime, what, session string, servers []harness.StdioServer) {
	r.t.Helper()
	if rt.Spec.NativeID != session || !reflect.DeepEqual(rt.Spec.Servers, servers) {
		r.t.Errorf("%s launched session '%s' with %+v, want '%s' with %+v", what, rt.Spec.NativeID, rt.Spec.Servers, session, servers)
	}
}

// two conversations side by side keep the profile each was launched with
// through a release and a restart, by a start and by a prompt, whatever the
// project or the machine now prefers, and get its definition as it is now.
// the registry holds the name and nothing else of it.
func TestAConversationKeepsItsProfile(t *testing.T) {
	r := newRig(t)
	r.offering("Development", development(), studio(studioRoot))
	dev, devRT := r.profiled("dev", "Development")
	stu, stuRT := r.profiled("stu", "Studio")
	bare, bareRT := r.profiled("bare", "")
	r.asks(devRT, "development", "", development().Servers)
	r.asks(stuRT, "studio", "", studio(studioRoot).Servers)
	r.asks(bareRT, "no profile, under a default,", "", nil)
	if dev.MCPProfile != "Development" || stu.MCPProfile != "Studio" || bare.MCPProfile != "" {
		t.Errorf("profiles = %q, %q, %q", dev.MCPProfile, stu.MCPProfile, bare.MCPProfile)
	}

	prefer := "Studio"
	if p, err := r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &prefer}); err != nil || p.MCPProfile != "Studio" {
		t.Fatalf("the preference: %+v, %v", p, err)
	}
	if r.view(dev.ID).MCPProfile != "Development" || r.view(bare.ID).MCPProfile != "" {
		t.Error("a project's preference moved a conversation")
	}
	r.letGo(dev.ID, devRT)
	r.letGo(stu.ID, stuRT)
	r.letGo(bare.ID, bareRT)
	if body := string(r.registryBytes()); strings.Contains(body, studioRoot) || strings.Contains(body, "baab") || strings.Count(body, "mcp_profile:") != 3 {
		t.Errorf("the registry holds more than the names chosen:\n%s", body)
	}

	r.offering("Studio", development(), studio("edited"))
	if err := r.svc.Start(dev.ID); err != nil {
		t.Fatal(err)
	}
	r.asks(r.fake.Last(), "development, started", dev.NativeID, development().Servers)
	if err := r.svc.Prompt(stu.ID, "again"); err != nil {
		t.Fatal(err)
	}
	r.asks(r.fake.Last(), "studio, prompted", stu.NativeID, studio("edited").Servers)
	if err := r.svc.Prompt(bare.ID, "again"); err != nil {
		t.Fatal(err)
	}
	r.asks(r.fake.Last(), "no profile, prompted", bare.NativeID, nil)

	state := stateOf(t, r.svc)
	if want := []MCPOffer{{"Development", []string{"terminus"}}, {"Studio", []string{"terminus", "baab"}}}; !reflect.DeepEqual(state.MCPProfiles, want) || state.MCPDefault != "Studio" {
		t.Errorf("on offer: %+v, default %q", state.MCPProfiles, state.MCPDefault)
	}
}

// a profile the config no longer holds stops no reading and no start-up. a
// start or a prompt that would launch is refused, launches nothing and sends
// nothing, until another is chosen, none is, or it is put back. the name is
// kept by every write between.
func TestAMissingProfileHoldsTheLaunch(t *testing.T) {
	r := newRig(t)
	r.offering("", development(), studio("a"))
	prefer := "Studio"
	if _, err := r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &prefer}); err != nil {
		t.Fatal(err)
	}
	conv, rt := r.profiled("one", "Studio")
	r.letGo(conv.ID, rt)
	r.offering("", development())
	launches := len(r.fake.Runtimes())
	for what, launch := range map[string]func() error{
		"start":  func() error { return r.svc.Start(conv.ID) },
		"prompt": func() error { return r.svc.Prompt(conv.ID, "SENT-NOTHING") },
	} {
		err := launch()
		wantCode(t, err, CodeConflict)
		if err == nil || !strings.Contains(err.Error(), "'Studio'") || !strings.Contains(err.Error(), "restart mega") {
			t.Errorf("%s: %v", what, err)
		}
		if v := r.view(conv.ID); v.State != model.RuntimeNone || v.MCPProfile != "Studio" {
			t.Errorf("after a refused %s: %q on %q", what, v.State, v.MCPProfile)
		}
	}
	if len(r.fake.Runtimes()) != launches {
		t.Error("a refused start launched a runtime")
	}
	evs := r.events(conv.ID)
	if len(evs) == 0 || slices.ContainsFunc(evs, func(ev *model.Event) bool { return ev.Text == "SENT-NOTHING" }) {
		t.Errorf("the history after the refusals: %v", kinds(evs))
	}

	name := "renamed"
	if p, err := r.svc.UpdateProject(r.project.ID, ProjectChange{Name: &name}); err != nil || p.MCPProfile != "Studio" {
		t.Errorf("a rename: %+v, %v", p, err)
	}
	if v, err := r.svc.UpdateConversation(conv.ID, Naming{Name: "renamed"}); err != nil || v.MCPProfile != "Studio" {
		t.Errorf("a conversation's rename: %+v, %v", v, err)
	}
	if err := r.svc.Archive(conv.ID); err != nil {
		t.Fatal(err)
	}
	_, err := r.svc.SetConversationMCPProfile(conv.ID, "")
	wantCode(t, err, CodeConflict)
	if err := r.svc.Reactivate(conv.ID); err != nil {
		t.Fatal(err)
	}
	// put back, it goes as before.
	r.offering("", development(), studio("b"))
	if err := r.svc.Start(conv.ID); err != nil {
		t.Fatal(err)
	}
	r.asks(r.fake.Last(), "restored", conv.NativeID, studio("b").Servers)
	rt = r.fake.Last()
	started(rt)
	r.letGo(conv.ID, rt)

	// or another is chosen, or none.
	r.offering("", development())
	for _, choice := range []struct {
		name    string
		servers []harness.StdioServer
	}{{"Development", development().Servers}, {"", nil}} {
		before := len(r.fake.Runtimes())
		v, err := r.svc.SetConversationMCPProfile(conv.ID, choice.name)
		if err != nil || v.MCPProfile != choice.name || v.State != model.RuntimeNone || len(r.fake.Runtimes()) != before {
			t.Fatalf("choosing %q: %+v, %v", choice.name, v, err)
		}
		if err := r.svc.Prompt(conv.ID, "go"); err != nil {
			t.Fatal(err)
		}
		rt = r.fake.Last()
		r.asks(rt, "chosen", conv.NativeID, choice.servers)
		started(rt)
		finishTurn(rt, "a-go-"+choice.name, "done")
		r.letGo(conv.ID, rt)
	}
	clear := ""
	if p, err := r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &clear}); err != nil || p.MCPProfile != "" {
		t.Errorf("following the machine again: %+v, %v", p, err)
	}
	if body := string(r.registryBytes()); strings.Contains(body, "mcp_profile") {
		t.Errorf("no choice is written:\n%s", body)
	}
}

// a name not on offer is refused before anything is recorded, and a choice
// needs no checkout. an adopted session asks for no profile.
func TestChoosingAProfile(t *testing.T) {
	r := newRig(t)
	r.offering("Studio", studio("a"))
	_, err := r.svc.StartConversation("absent", model.HarnessClaude, "", "hello", LaunchChoice{MCPProfile: "studio"})
	wantCode(t, err, CodeInvalid)
	unknown := "studio"
	_, err = r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &unknown})
	wantCode(t, err, CodeInvalid)
	if s := stateOf(t, r.svc); len(s.Conversations) != 0 || s.Projects[0].MCPProfile != "" {
		t.Errorf("a refused name was recorded: %+v", s)
	}
	conv, rt := r.profiled("one", "")
	r.letGo(conv.ID, rt)
	_, err = r.svc.SetConversationMCPProfile(conv.ID, "studio")
	wantCode(t, err, CodeInvalid)
	_, err = r.svc.SetConversationMCPProfile("absent", "Studio")
	wantCode(t, err, CodeNotFound)

	if err := os.RemoveAll(r.project.Checkout); err != nil {
		t.Fatal(err)
	}
	r.fake.SetMissing(&harness.MissingError{Harness: model.HarnessClaude})
	sub := r.svc.Subscribe()
	defer sub.Close()
	if v, err := r.svc.SetConversationMCPProfile(conv.ID, "Studio"); err != nil || v.MCPProfile != "Studio" {
		t.Errorf("with no checkout or harness: %+v, %v", v, err)
	}
	expectChanged(t, sub)
	name := "Studio"
	if _, err := r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &name}); err != nil {
		t.Errorf("the project's: %v", err)
	}
}

func TestAnAdoptedSessionAsksForNoProfile(t *testing.T) {
	r := newRig(t)
	r.offering("Studio", studio("a"))
	name := "Studio"
	if _, err := r.svc.UpdateProject(r.project.ID, ProjectChange{MCPProfile: &name}); err != nil {
		t.Fatal(err)
	}
	r.fake.SetSessions([]harness.Session{{NativeID: "terminal", Preview: "from the terminal"}})
	r.fake.SetHistory("terminal", []*model.Event{{Kind: model.EventUser, Text: "from the terminal", NativeID: "t-1"}})
	conv, err := r.adoptTerminal()
	if err != nil || conv.MCPProfile != "" {
		t.Fatalf("adopted on %q: %v", conv.MCPProfile, err)
	}
	if err := r.svc.Start(conv.ID); err != nil {
		t.Fatal(err)
	}
	r.asks(r.fake.Last(), "adopted", "terminal", nil)
}

// the choice is a stopped conversation's: refused while a runtime starts,
// runs or stops, after supervision is lost, and once the service has closed.
func TestAProfileChangesOnlyWhileStopped(t *testing.T) {
	r := newRig(t)
	r.offering("", development(), studio("a"))
	refused := func(id, when, says string) {
		t.Helper()
		_, err := r.svc.SetConversationMCPProfile(id, "Studio")
		wantCode(t, err, CodeConflict)
		if err == nil || !strings.Contains(err.Error(), says) {
			t.Errorf("%s: %v", when, err)
		}
		if got := r.view(id).MCPProfile; got != "Development" {
			t.Errorf("%s: the profile became %q", when, got)
		}
	}
	conv, rt := r.profiled("one", "Development")
	refused(conv.ID, "running", "release it")
	rt.HoldOnClose()
	if err := r.svc.Release(conv.ID); err != nil {
		t.Fatal(err)
	}
	refused(conv.ID, "stopping", "stopping")
	rt.Exit(nil)
	waitFor(t, "the exit", func() bool { return r.view(conv.ID).State == model.RuntimeNone })

	launching, goOn := make(chan struct{}), make(chan struct{})
	r.fake.OnLaunch(func() { close(launching); <-goOn })
	done := make(chan error, 1)
	go func() { done <- r.svc.Start(conv.ID) }()
	<-launching
	refused(conv.ID, "starting", "starting")
	close(goOn)
	if err := <-done; err != nil {
		t.Fatal(err)
	}
	r.fake.OnLaunch(nil)
	r.asks(r.fake.Last(), "the held start", conv.NativeID, development().Servers)

	r.offering("", development(), studio("a"))
	refused(conv.ID, "unsupervised", "resume the conversation first")
	// resuming acknowledges the uncertainty, and starts nothing.
	launches := len(r.fake.Runtimes())
	if err := r.svc.Resume(conv.ID); err != nil || len(r.fake.Runtimes()) != launches {
		t.Fatalf("resume: %v", err)
	}
	if v, err := r.svc.SetConversationMCPProfile(conv.ID, "Studio"); err != nil || v.MCPProfile != "Studio" {
		t.Errorf("after resuming: %+v, %v", v, err)
	}
	r.svc.Close()
	_, err := r.svc.SetConversationMCPProfile(conv.ID, "")
	wantCode(t, err, CodeUnavailable)
}

// a change and a start at once: whichever is first, the runtime gets what
// the conversation is left holding.
func TestAChangeRacingAStart(t *testing.T) {
	r := newRig(t)
	r.offering("", development(), studio("a"))
	conv, rt := r.profiled("one", "Development")
	r.letGo(conv.ID, rt)
	want := map[string][]harness.StdioServer{"Development": development().Servers, "Studio": studio("a").Servers}
	for i := range 20 {
		next := []string{"Studio", "Development"}[i%2]
		var both sync.WaitGroup
		both.Go(func() { _, _ = r.svc.SetConversationMCPProfile(conv.ID, next) })
		var err error
		both.Go(func() { err = r.svc.Start(conv.ID) })
		both.Wait()
		if err != nil {
			t.Fatal(err)
		}
		rt := r.fake.Last()
		r.asks(rt, "the start", conv.NativeID, want[r.view(conv.ID).MCPProfile])
		started(rt)
		r.letGo(conv.ID, rt)
	}
}
