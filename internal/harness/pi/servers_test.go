package pi

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
)

var added = []harness.StdioServer{
	{Name: "baab_Studio-2", Command: "/opt/baab", Args: []string{"--name", "a b", "--quote=\"'"}, EnvVars: []string{"XDG_RUNTIME_DIR"}},
	{Name: "hive", Command: "/opt/hive"},
}

// held is what the servers directory holds, by path below it.
func held(t *testing.T, dir string) []string {
	t.Helper()
	paths, err := filepath.Glob(filepath.Join(dir, "*", "*"))
	if err != nil {
		t.Fatal(err)
	}
	return paths
}

// the servers reach pi through mega's own extension, under the names given,
// from a private directory that goes when pi exits. the next launch of the
// same session gets only what it is passed.
func TestAddedServersLastAsLongAsThePiTheyWereGivenTo(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "data", "pi")
	h := New(Config{Binary: fake(t), Servers: dir})
	p := place(t)
	s := newSink()
	rt, err := h.Launch(harness.Spec{Cwd: p.Cwd, Env: p.Env, Find: p.Find, Servers: added}, s)
	if err != nil {
		t.Fatal(err)
	}
	prompt(t, rt, s, "servers", 1)
	want := `{"baab_Studio-2":{"command":"/opt/baab","args":["--name","a b","--quote=\"'"]},"hive":{"command":"/opt/hive","args":[]}}`
	if got := s.replies(); len(got) != 1 || got[0] != want {
		t.Errorf("pi was given %v, want %s", got, want)
	}
	files := held(t, dir)
	if len(files) != 3 {
		t.Errorf("a running pi's directory holds %v", files)
	}
	for _, f := range files {
		if info, err := os.Stat(filepath.Dir(f)); err != nil || info.Mode().Perm() != 0o700 {
			t.Errorf("'%s' is not private: %v, %v", filepath.Dir(f), info, err)
		}
	}
	_ = rt.Close()
	<-s.done
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Errorf("pi's exit left %v", left)
	}

	again, s2 := launch(t, h, p, rt.NativeID())
	prompt(t, again, s2, "servers", 1)
	if got := s2.replies(); len(got) != 1 || got[0] != "{}" {
		t.Errorf("the plain launch gave pi %v", got)
	}
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Errorf("the plain launch wrote %v", left)
	}
}

// a pi that starts without the servers it was given is stopped, and none
// starts where there is nowhere to give them, before anything is reported
// started.
func TestALaunchFailsWhenPiDoesNotTakeTheServers(t *testing.T) {
	dir := t.TempDir()
	p := place(t)
	for name, c := range map[string]struct {
		env, dir, want string
	}{
		"ignored":      {"FAKE_PI_IGNORES_EXTENSIONS=1", dir, "without the MCP servers"},
		"no directory": {"", "", "no directory"},
	} {
		s := newSink()
		_, err := New(Config{Binary: fake(t), Servers: c.dir}).Launch(harness.Spec{Cwd: p.Cwd, Env: append(p.Env, c.env), Find: p.Find, Servers: added}, s)
		if err == nil || !strings.Contains(err.Error(), c.want) {
			t.Errorf("%s: launch said %v", name, err)
		}
		if len(s.events) != 0 {
			t.Errorf("%s: reported %+v", name, s.events)
		}
	}
	if left, _ := os.ReadDir(dir); len(left) != 0 {
		t.Errorf("a failed launch left %v", left)
	}
}
