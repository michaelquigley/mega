package claude

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"syscall"

	"github.com/michaelquigley/df/dd"
	"github.com/michaelquigley/df/dl"

	"github.com/michaelquigley/mega/internal/harness"
	"github.com/michaelquigley/mega/internal/model"
)

// DefaultManagedSettings is where claude code reads managed settings on linux.
const DefaultManagedSettings = "/etc/claude-code/managed-settings.json"

type claudeSettings struct {
	Permissions struct {
		DefaultMode string `dd:"defaultMode,+omitempty"`
	} `dd:",+omitempty"`
	Model       string `dd:"model,+omitempty"`
	EffortLevel string `dd:"effortLevel,+omitempty"`
}

// settingsLayer is one settings file claude merges. project marks the
// checkout's own files, from which claude does not honor every mode.
type settingsLayer struct {
	path    string
	project bool
}

// ignoredInProject are the defaultMode values claude 2.1.318 does not take
// from project or local settings, only from user or managed ones (observed;
// capability report, 2026-11-09).
var ignoredInProject = map[string]bool{"auto": true, "bypassPermissions": true}

// settingsMode returns the permissions.defaultMode the operator's claude
// settings name for a session in cwd, as claude 2.1.318 resolves it, or ""
// when none does. it reads, highest precedence first: managed settings; the
// local settings.local.json at the repository root (for a linked worktree,
// the main checkout's root; localSettingsDir), then the one in cwd; the
// shared .claude/settings.json in cwd (never the repository root's, which
// claude does not read for a session below it); then the user's settings.json
// ($CLAUDE_CONFIG_DIR, else ~/.claude, as env, the project's resolved
// environment, names them; with none, mega's home). auto and bypassPermissions
// named in a project or local file are skipped, as claude ignores them there.
// it only reads. a file that cannot be read is skipped with a warning.
func (h *Harness) settingsMode(cwd string, env []string) string {
	for _, layer := range h.settingsLayers(cwd, env) {
		settings := &claudeSettings{}
		if err := dd.BindJSONFile(settings, layer.path); err != nil {
			if !errors.Is(err, os.ErrNotExist) {
				dl.Warnf("reading claude settings '%s': %v", layer.path, err)
			}
			continue
		}
		mode := settings.Permissions.DefaultMode
		if mode == "" || (layer.project && ignoredInProject[mode]) {
			continue
		}
		return mode
	}
	return ""
}

// Settings says what the operator's claude settings name for a session in
// cwd: the first model, effortLevel and permissions.defaultMode, each from
// the first layer, in claude's precedence, that names it. per-model effort
// overrides (modelSettings) and environment variables are not read, so this
// is what the settings files say at the top level. a new conversation copies
// it once (service.copyFor), which checks each value against what mega
// offers. it only reads.
func (h *Harness) Settings(_ context.Context, place harness.Place) (model.TurnSettings, error) {
	var settings model.TurnSettings
	for _, layer := range h.settingsLayers(place.Cwd, place.Env) {
		file := &claudeSettings{}
		if err := dd.BindJSONFile(file, layer.path); err != nil {
			continue
		}
		if settings.Model == "" {
			settings.Model = file.Model
		}
		if settings.Effort == "" {
			settings.Effort = file.EffortLevel
		}
	}
	settings.Mode = h.settingsMode(place.Cwd, place.Env)
	return settings, nil
}

func (h *Harness) settingsLayers(cwd string, env []string) []settingsLayer {
	managed := h.cfg.ManagedSettings
	if managed == "" {
		managed = DefaultManagedSettings
	}
	layers := []settingsLayer{{path: managed}}
	home := launchHome(env)
	if dir := localSettingsDir(cwd, home); dir != cwd {
		layers = append(layers, settingsLayer{path: filepath.Join(dir, ".claude", "settings.local.json"), project: true})
	}
	layers = append(layers,
		settingsLayer{path: filepath.Join(cwd, ".claude", "settings.local.json"), project: true},
		settingsLayer{path: filepath.Join(cwd, ".claude", "settings.json"), project: true},
	)
	// the claude a launch starts reads its user settings where the project's
	// environment points it, so this does too.
	if dir, ok := lookup(env, "CLAUDE_CONFIG_DIR"); ok && dir != "" {
		return append(layers, settingsLayer{path: filepath.Join(dir, "settings.json")})
	}
	if home != "" {
		layers = append(layers, settingsLayer{path: filepath.Join(home, ".claude", "settings.json")})
	}
	return layers
}

// launchHome is the home directory of the claude a launch starts: HOME as
// env, the project's resolved environment, names it, else mega's own.
func launchHome(env []string) string {
	if home, ok := lookup(env, "HOME"); ok && home != "" {
		return home
	}
	home, _ := os.UserHomeDir()
	return home
}

// localSettingsDir is where claude keeps settings.local.json for a session in
// cwd: the root of the git repository, the nearest directory above cwd with a
// .git, a directory or a file. for a linked worktree it is the main checkout's
// root, which the worktree's .git file and its git directory's commondir
// name; for another .git file, a submodule's, it is that directory (claude
// 2.1.331, observed; capability report, 2026-11-29). it stays in cwd when cwd
// is outside a repository, a .git file names no git directory, a worktree's
// main repository is bare, the root is the home directory, or the root, its
// .git or its .claude is not owned by this user. home is the launched
// claude's home directory (launchHome), not necessarily mega's.
func localSettingsDir(cwd, home string) string {
	start, err := filepath.EvalSymlinks(cwd)
	if err != nil {
		return cwd
	}
	for dir := start; ; dir = filepath.Dir(dir) {
		gitInfo, err := os.Lstat(filepath.Join(dir, ".git"))
		if err == nil {
			root := dir
			if !gitInfo.IsDir() {
				var ok bool
				if root, ok = gitFileRoot(dir); !ok {
					return cwd
				}
			}
			if home != "" {
				if realHome, err := filepath.EvalSymlinks(home); err == nil && realHome == root {
					return cwd
				}
			}
			for _, entry := range []string{root, filepath.Join(root, ".git"), filepath.Join(root, ".claude")} {
				if !ownedByMe(entry) {
					return cwd
				}
			}
			if root == start {
				return cwd
			}
			return root
		}
		if dir == filepath.Dir(dir) {
			return cwd
		}
	}
}

// gitFileRoot is the root claude takes for a checkout whose .git is a file:
// the main checkout's root for a linked worktree, whose git directory has a
// commondir, and dir itself otherwise, as for a submodule. ok is false when
// the file names no git directory that exists, or the worktree's common
// directory is not a checkout's .git, as for a bare repository's.
func gitFileRoot(dir string) (string, bool) {
	data, err := os.ReadFile(filepath.Join(dir, ".git"))
	if err != nil {
		return "", false
	}
	gitDir, ok := strings.CutPrefix(strings.TrimSpace(string(data)), "gitdir:")
	gitDir = strings.TrimSpace(gitDir)
	if !ok || gitDir == "" {
		return "", false
	}
	gitDir = resolveFrom(dir, gitDir)
	if info, err := os.Stat(gitDir); err != nil || !info.IsDir() {
		return "", false
	}
	common, err := os.ReadFile(filepath.Join(gitDir, "commondir"))
	if errors.Is(err, os.ErrNotExist) {
		return dir, true
	}
	if err != nil {
		return "", false
	}
	commonDir, err := filepath.EvalSymlinks(resolveFrom(gitDir, strings.TrimSpace(string(common))))
	if err != nil || filepath.Base(commonDir) != ".git" {
		return "", false
	}
	if info, err := os.Stat(commonDir); err != nil || !info.IsDir() {
		return "", false
	}
	return filepath.Dir(commonDir), true
}

// resolveFrom is path read as git reads one in a file in dir: absolute, or
// relative to dir.
func resolveFrom(dir, path string) string {
	if filepath.IsAbs(path) {
		return filepath.Clean(path)
	}
	return filepath.Join(dir, path)
}

// ownedByMe reports whether path belongs to this user; a path that does not
// exist counts as owned.
func ownedByMe(path string) bool {
	info, err := os.Lstat(path)
	if err != nil {
		return errors.Is(err, os.ErrNotExist)
	}
	stat, ok := info.Sys().(*syscall.Stat_t)
	return !ok || int(stat.Uid) == os.Getuid()
}

// lookup reads a variable from an environment list.
func lookup(env []string, name string) (string, bool) {
	for _, kv := range env {
		if n, v, ok := strings.Cut(kv, "="); ok && n == name {
			return v, true
		}
	}
	return "", false
}

// Configuration is where the operator's claude code configuration is, in env
// (CLAUDE_CONFIG_DIR, else ~/.claude), and which of it a configuration
// snapshot copies: user settings, memory, keybindings, the skills, agents,
// commands and output styles the operator keeps, the plugin lists, and the
// global ~/.claude.json, which claude keeps in CLAUDE_CONFIG_DIR when that is
// set. never the credentials, history, projects (transcripts), sessions,
// caches or anything else claude keeps there. the skills claude syncs from
// the operator's account (skills/synced) are claude's to restore, and are
// left out (Michael, 2026-11-15).
func (h *Harness) Configuration(env []string) []harness.ConfigRoot {
	dir := filepath.Join(harness.Home(env), ".claude")
	globalDir := harness.Home(env)
	if custom, ok := harness.Lookup(env, "CLAUDE_CONFIG_DIR"); ok && custom != "" {
		dir, globalDir = custom, custom
	}
	return []harness.ConfigRoot{
		{
			Harness: model.HarnessClaude,
			Label:   "config",
			Dir:     dir,
			Include: []string{
				"settings.json", "CLAUDE.md", "keybindings.json",
				"skills/", "agents/", "commands/", "output-styles/",
				"plugins/installed_plugins.json", "plugins/known_marketplaces.json", "plugins/blocklist.json",
			},
			Exclude: []string{"skills/synced"},
		},
		{Harness: model.HarnessClaude, Label: "global", Dir: globalDir, Include: []string{".claude.json"}},
	}
}
