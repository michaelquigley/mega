package config

import (
	"os"
	"path/filepath"
	"reflect"
	"strings"
	"testing"
)

const mcpExample = `mcp:
  servers:
    terminus:
      command: /opt/tools/bin/terminus
      args: [serve]
    mercurius:
      command: /opt/tools/bin/mercurius
    baab:
      command: /opt/baab/bin/baab
      args: [mcp]
      env_vars: [XDG_RUNTIME_DIR]
    hive:
      command: /opt/baab/bin/baab
      args: [hive, mcp, --build, /srv/music/build]
  profiles:
    Development: [terminus, mercurius]
    Studio: [terminus, mercurius, baab, hive]
  default: Development
`

func loadYAML(t *testing.T, body string) (*Config, error) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "mega.yaml")
	if err := os.WriteFile(path, []byte(body), 0o600); err != nil {
		t.Fatal(err)
	}
	return Load(path, "", "")
}

// the guide's example loads as written, each profile's servers in the order
// given; a config with no mcp has none.
func TestMCP(t *testing.T) {
	isolate(t)
	cfg, err := loadYAML(t, "listen: 127.0.0.1:18470\n")
	if err != nil || !reflect.DeepEqual(cfg.MCP, MCP{}) {
		t.Fatalf("with none: %+v, %v", cfg.MCP, err)
	}
	cfg, err = loadYAML(t, mcpExample)
	if err != nil {
		t.Fatal(err)
	}
	want := MCP{
		Servers: map[string]MCPServer{
			"terminus":  {Command: "/opt/tools/bin/terminus", Args: []string{"serve"}},
			"mercurius": {Command: "/opt/tools/bin/mercurius"},
			"baab":      {Command: "/opt/baab/bin/baab", Args: []string{"mcp"}, EnvVars: []string{"XDG_RUNTIME_DIR"}},
			"hive":      {Command: "/opt/baab/bin/baab", Args: []string{"hive", "mcp", "--build", "/srv/music/build"}},
		},
		Profiles: map[string][]string{
			"Development": {"terminus", "mercurius"},
			"Studio":      {"terminus", "mercurius", "baab", "hive"},
		},
		Default: "Development",
	}
	if !reflect.DeepEqual(cfg.MCP, want) {
		t.Errorf("the example = %+v", cfg.MCP)
	}
}

// what cannot be used is refused at load, naming where it is.
func TestMCPRefusals(t *testing.T) {
	isolate(t)
	server := func(name, fields string) string {
		return "mcp:\n  servers:\n    " + name + ": {" + fields + "}\n"
	}
	profiles := func(rest string) string {
		return server("baab", "command: /b") + "    hive: {command: /h}\n  profiles:\n    " + rest + "\n"
	}
	for _, tc := range []struct{ body, says string }{
		{server("baab", ""), "mcp.servers.baab.command: '' is not an absolute path"},
		{server("baab", "command: bin/baab"), "mcp.servers.baab.command: 'bin/baab'"},
		{server("baab", "command: ~/bin/baab"), "mcp.servers.baab.command: '~/bin/baab'"},
		{server("baab", `command: "/b\0"`), "mcp.servers.baab.command"},
		{server("baab", `command: /b, args: [mcp, "a\0"]`), "mcp.servers.baab.args[1]"},
		{server("baab", "command: /b, args: mcp"), "Args"},
		{server("baab", "command: /b, env_vars: [HOME, XDG_RUNTIME_DIR=/run]"), "mcp.servers.baab.env_vars[1]"},
		{server("baab", `command: /b, env_vars: [""]`), "mcp.servers.baab.env_vars[0]"},
		{server("2baab", "command: /b"), "'2baab' is not a server name"},
		{server("baab-studio", "command: /b"), "'baab-studio' is not a server name"},
		{server("baab__studio", "command: /b"), "'baab__studio' is not a server name"},
		{server("baab_", "command: /b"), "'baab_' is not a server name"},
		{profiles("Studio: []"), "mcp.profiles.Studio: it names no server"},
		{profiles("Studio: [baab, Hive]"), "mcp.profiles.Studio[1]: there is no server 'Hive'"},
		{profiles("Studio: [baab, hive, baab]"), "mcp.profiles.Studio[2]: server 'baab' is named twice"},
		{profiles("' Studio': [baab]"), `" Studio" is not a profile name`},
		{profiles("'': [baab]"), `"" is not a profile name`},
		{profiles(`"Stu\tdio": [baab]`), `"Stu\tdio" is not a profile name`},
		{profiles("No profile: [baab]"), "'No profile' is what mega calls"},
		{profiles("machine default: [baab]"), "'machine default' is what mega calls"},
		{profiles("Studio: [baab]\n    Studio: [hive]"), "already defined"},
		{profiles("Studio: [baab]\n  default: studio"), "mcp.default: there is no profile 'studio'"},
	} {
		if _, err := loadYAML(t, tc.body); err == nil || !strings.Contains(err.Error(), tc.says) {
			t.Errorf("%s: %v, want one saying %q", tc.body, err, tc.says)
		}
	}
	if _, err := loadYAML(t, profiles("Studio: [hive_studio]")+"    \n"); err == nil {
		t.Error("an unknown server was accepted")
	}
	if cfg, err := loadYAML(t, server("hive_studio2", "command: /h")); err != nil || cfg.MCP.Default != "" {
		t.Errorf("a server in no profile, and no default: %v", err)
	}
}
