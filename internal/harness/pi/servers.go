package pi

import (
	_ "embed"
	"errors"
	"os"
	"path/filepath"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/harness"
)

// pi takes MCP servers for one process only from an extension
// (pi.registerMcpServer, pi 1.11.0), so mega gives it one: serversExtension
// and the servers it registers, in a private directory of that process's.
const (
	extensionFile = "servers.mjs"
	serversFile   = "servers.json"
	// registeredFile is what the extension leaves once pi has taken every
	// server. it says nothing of whether one connects.
	registeredFile = "registered"
)

//go:embed servers.mjs
var serversExtension []byte

// piServer is a server as the extension reads it. pi gives a server its own
// whole environment, the project's, so no variable is named.
type piServer struct {
	Name    string   `dd:"name"`
	Command string   `dd:"command"`
	Args    []string `dd:"args"`
}

// writeServers makes a process's directory under parent, which only the
// operator can read, and returns it.
func writeServers(parent string, servers []harness.StdioServer) (string, error) {
	if parent == "" {
		return "", errors.New("pi has no directory to be given its MCP servers in")
	}
	list := &struct {
		Servers []*piServer `dd:"servers"`
	}{}
	for _, s := range servers {
		list.Servers = append(list.Servers, &piServer{Name: s.Name, Command: s.Command, Args: s.Args})
	}
	body, err := dd.UnbindJSON(list)
	if err != nil {
		return "", err
	}
	if err := os.MkdirAll(parent, 0o700); err != nil {
		return "", err
	}
	dir, err := os.MkdirTemp(parent, "servers-")
	if err != nil {
		return "", err
	}
	for name, content := range map[string][]byte{extensionFile: serversExtension, serversFile: body} {
		if err := os.WriteFile(filepath.Join(dir, name), content, 0o600); err != nil {
			removeServers(dir)
			return "", err
		}
	}
	return dir, nil
}

// checkRegistered is why pi did not take the servers in dir, or nil. pi
// loads its extensions before it answers anything (pi 1.11.0), so it is
// asked once pi has answered.
func checkRegistered(dir string) error {
	if _, err := os.Stat(filepath.Join(dir, registeredFile)); err != nil {
		return errors.New("pi started without the MCP servers mega gave it")
	}
	return nil
}

func removeServers(dir string) {
	if err := os.RemoveAll(dir); err != nil {
		dl.Warnf("removing '%s': %v", dir, err)
	}
}
