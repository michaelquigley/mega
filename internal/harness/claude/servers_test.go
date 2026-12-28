package claude

import (
	"os"
	"slices"
	"testing"

	"github.com/michaelquigley/mega/internal/harness"
)

// a launch with added servers uses the shim's run-profile verb, on creation
// and on resume, and carries them as the sdk takes them; one with none is the
// plain run.
func TestAddedServersGoToTheShimOnCreationAndResume(t *testing.T) {
	servers := []harness.StdioServer{
		{Name: "baab_Studio-2", Command: "/opt/baab", Args: []string{"--name", "a b"}, EnvVars: []string{"XDG_RUNTIME_DIR"}},
		{Name: "hive", Command: "/opt/hive"},
	}
	want := `{"mcpServers":{"baab_Studio-2":{"args":["--name","a b"],"command":"/opt/baab","type":"stdio"},"hive":{"args":[],"command":"/opt/hive","type":"stdio"}}}`
	h, cwd := settingsHarness(t)
	for _, nativeID := range []string{"", "s-1"} {
		spec := harness.Spec{Env: os.Environ(), Find: os.Environ(), Cwd: cwd, NativeID: nativeID}
		if args := launchArgsFor(t, h, spec); !slices.Contains(args, "run") || slices.Contains(args, "--mcp-servers") {
			t.Errorf("plain launch args = %q", args)
		}
		spec.Servers = servers
		args := launchArgsFor(t, h, spec)
		i := slices.Index(args, "--mcp-servers")
		if !slices.Contains(args, "run-profile") || i < 0 || i+1 >= len(args) || args[i+1] != want {
			t.Errorf("args = %q, want run-profile with %s", args, want)
		}
	}
}
