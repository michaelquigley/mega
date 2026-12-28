package codex

import (
	"encoding/json"
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
)

// the added servers go in thread/start's and thread/resume's config, under
// the names given and with nothing else; a launch with none sends no config.
func TestAddedServersAreTheOnlyConfigSent(t *testing.T) {
	servers := []harness.StdioServer{
		{Name: "baab_Studio-2", Command: "/opt/baab", Args: []string{"--name", "a b"}, EnvVars: []string{"XDG_RUNTIME_DIR"}},
		{Name: "hive", Command: "/opt/hive"},
	}
	want := map[string]any{"mcp_servers": map[string]any{
		"baab_Studio-2": map[string]any{"command": "/opt/baab", "args": []any{"--name", "a b"}, "env_vars": []any{"XDG_RUNTIME_DIR"}},
		"hive":          map[string]any{"command": "/opt/hive", "args": []any{}, "env_vars": []any{}},
	}}
	for nativeID, method := range map[string]string{"": "thread/start", "t-1": "thread/resume"} {
		for _, added := range [][]harness.StdioServer{servers, nil} {
			h := fakeHarness(t, "start")
			frames := filepath.Join(t.TempDir(), "frames")
			t.Setenv(fakeFrames, frames)
			rt, err := h.Launch(harness.Spec{Env: os.Environ(), Find: os.Environ(), Cwd: t.TempDir(), NativeID: nativeID, Servers: added}, &recordingSink{})
			if err != nil {
				t.Fatal(err)
			}
			_ = rt.Close()
			data, err := os.ReadFile(frames)
			if err != nil {
				t.Fatal(err)
			}
			sent := false
			for _, line := range strings.Split(strings.TrimSpace(string(data)), "\n") {
				frame := &struct {
					Method string
					Params map[string]any
				}{}
				if err := json.Unmarshal([]byte(line), frame); err != nil {
					t.Fatal(err)
				}
				if frame.Method != method {
					continue
				}
				sent = true
				config, has := frame.Params["config"]
				if added == nil && has {
					t.Errorf("a plain %s sent config %v", method, config)
				}
				if added != nil && !reflect.DeepEqual(config, any(want)) {
					t.Errorf("%s sent config %v, want %v", method, config, want)
				}
			}
			if !sent {
				t.Errorf("no %s was sent", method)
			}
		}
	}
}
