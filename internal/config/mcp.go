package config

import (
	"fmt"
	"maps"
	"path/filepath"
	"regexp"
	"slices"
	"strings"
	"unicode"
)

// MCP is the stdio MCP servers mega can add to a conversation, by the name
// each harness is given, and the profiles that group them, by the name the
// chooser shows. Default is the profile the machine suggests for a new
// conversation; empty suggests none.
type MCP struct {
	Servers  map[string]MCPServer
	Profiles map[string][]string
	Default  string
}

// MCPServer is one server: an absolute executable, its arguments, and the
// names of the variables it needs from the project's environment.
type MCPServer struct {
	Command string
	Args    []string
	EnvVars []string `dd:"env_vars"`
}

// what the chooser says for no choice, so no profile may be called it.
var reservedProfiles = []string{"No profile", "Machine default"}

var (
	// harnesses build a tool's name from the server's with double
	// underscores between, so one never holds two together or ends in one.
	mcpServerName = regexp.MustCompile(`^[A-Za-z][A-Za-z0-9]*(_[A-Za-z0-9]+)*$`)
	envVarName    = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]*$`)
)

// validate names the first field that cannot be used, in the order of the
// names, so the same config always gives the same message.
func (m *MCP) validate() error {
	for _, name := range slices.Sorted(maps.Keys(m.Servers)) {
		at := "mcp.servers." + name
		if !mcpServerName.MatchString(name) {
			return fmt.Errorf("mcp.servers: '%s' is not a server name; use letters, digits and single underscores between them, beginning with a letter", name)
		}
		server := m.Servers[name]
		if !filepath.IsAbs(server.Command) || strings.ContainsRune(server.Command, 0) {
			return fmt.Errorf("%s.command: '%s' is not an absolute path to an executable", at, server.Command)
		}
		for i, arg := range server.Args {
			if strings.ContainsRune(arg, 0) {
				return fmt.Errorf("%s.args[%d]: it holds a NUL", at, i)
			}
		}
		for i, v := range server.EnvVars {
			if !envVarName.MatchString(v) {
				return fmt.Errorf("%s.env_vars[%d]: it is not a variable's name; give the name alone, never a value", at, i)
			}
		}
	}
	for _, name := range slices.Sorted(maps.Keys(m.Profiles)) {
		if name == "" || name != strings.TrimSpace(name) || strings.ContainsFunc(name, unicode.IsControl) {
			return fmt.Errorf("mcp.profiles: %q is not a profile name; give it text, with no space around it and no control character", name)
		}
		if slices.ContainsFunc(reservedProfiles, func(r string) bool { return strings.EqualFold(r, name) }) {
			return fmt.Errorf("mcp.profiles: '%s' is what mega calls having no choice; give the profile another name", name)
		}
		servers := m.Profiles[name]
		if len(servers) == 0 {
			return fmt.Errorf("mcp.profiles.%s: it names no server", name)
		}
		for i, server := range servers {
			if _, ok := m.Servers[server]; !ok {
				return fmt.Errorf("mcp.profiles.%s[%d]: there is no server '%s' in mcp.servers", name, i, server)
			}
			if slices.Contains(servers[:i], server) {
				return fmt.Errorf("mcp.profiles.%s[%d]: server '%s' is named twice", name, i, server)
			}
		}
	}
	if _, ok := m.Profiles[m.Default]; m.Default != "" && !ok {
		return fmt.Errorf("mcp.default: there is no profile '%s' in mcp.profiles", m.Default)
	}
	return nil
}
