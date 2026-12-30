# Getting started with mega

On Linux amd64, [install a release](#install-a-release) or [build from source](#build-from-source). You need one coding agent you can already use from a terminal. You can add the others later.

## Set up an agent

Run the agent in your checkout first. Sign in and pick the model and settings you want. mega uses your existing installation, login and permissions. It never accepts a trust prompt or answers an approval for you.

- [Claude Code](https://code.claude.com/docs/en/setup) needs the native `claude` executable. Run `claude` in each checkout and review the trust prompt. Until you trust the checkout, Claude ignores the project's permission rules. You'll also need [Node 24 and npm](https://nodejs.org/en/download) for mega's Claude bridge.
- [Codex](https://github.com/openai/codex) needs its helper programs. Install the whole package with npm or use the release's `codex-package` archive. A lone `codex` binary won't work.
- [pi](https://pi.dev) uses the model and thinking level you set in pi, local or hosted. **By default pi runs tools without asking.** An extension can ask for permission. Run `pi` in the checkout to review trust before you rely on project extensions, settings or MCP servers.

## Install a release

Download `mega-<tag>-linux-amd64.tar.gz` from [Releases](https://github.com/michaelquigley/mega/releases). Starting with v0.1.4, the archive contains the binary tested on GitHub. You can run it without cloning the repo or installing Go.

```bash
tag=v0.1.4    # use the tag you downloaded
mkdir "mega-$tag"
tar -xzf "mega-$tag-linux-amd64.tar.gz" -C "mega-$tag"
install -D "mega-$tag/mega" ~/.local/bin/mega
export PATH="$HOME/.local/bin:$PATH"
mega version
```

Check that the version matches the tag. Keep the install directory on your `PATH` in your shell profile. The archive's `build.json` records the version, commit, git ref and target.

You can now [start mega](#start-mega). If you use [push](https://github.com/michaelquigley/push), you can also [install from a depot](mega.md#installing-from-a-push-depot).

## Build from source

Install git, make, [Go 1.27.4 or later](https://go.dev/doc/install) and [Node 24 with npm](https://nodejs.org/en/download). To build a particular release, check out its tag before running `make`.

```bash
git clone https://github.com/michaelquigley/mega.git
cd mega
make
bin=$(go env GOBIN)
export PATH="${bin:-$(go env GOPATH)/bin}:$PATH"
mega version
```

`make` installs the binary with `go install`. If `go env GOBIN` names a directory, put that directory on your `PATH`. Otherwise use `$(go env GOPATH)/bin`. The binary includes the web interface and the Claude bridge. You can move or remove the clone after building.

## Start mega

For Claude Code, run the first command below while mega is stopped. It installs the Claude Agent SDK under `~/.local/share/mega/claude/` (about 60 MB). Skip it for Codex and pi. If you use `--config` or `--data`, pass the same flags to both commands.

```sh
mega setup claude
mega
```

Open <http://127.0.0.1:6342>. The first page lists the agents mega found and says what’s missing if one can’t run.

**Keep the local port private.** mega listens only on loopback and has no login of its own. Anyone who can reach that port can drive your agents. For access from another machine, use an authenticated connection such as an SSH tunnel. For several machines, see [Central](#central).

## Your first conversation

1. Click **Register a project** beside Projects. Pick the checkout or enter its absolute path. If it has a [project environment](#project-environments), review it on the project page.
2. Choose **New conversation**, pick an agent and write your prompt. Type `@` to find a file in the checkout. Enter inserts the path. Ctrl+Enter sends the prompt.
3. Questions and approvals appear above the reply box. You can switch projects and come back to them through **Needs you**. If a Codex question arrived in a message and that turn has ended, type your answer in the reply box.

Already have a session you'd like to continue? Close the terminal session first, then choose **Adopt** on the project page. Pick the agent and check the preview before adopting. The conversation stays with that project even after the agent exits. See [how adoption works](mega.md#discovery-and-adoption).

## Moving between projects

The sidebar keeps conversations under their projects. Give related conversations the same working context to group them together. The filter matches project names, conversation names, types and working contexts. On central it matches machine names too.

Use the switcher above **Needs you** to make a workspace for a few projects. The workspace narrows the list of conversations that need you, too. The filter below that list only narrows the project tree.

Use **Search**, the magnifying glass at the foot of the sidebar, to find a project by part of its name or checkout path. On central you can use its machine's name too. It looks in the current workspace until you choose **All projects**. Back returns to your search.

Done with a project for now? Choose **Suspend project** at the foot of its page. Its idle agents stop and it leaves the sidebar. If an agent is still at work, mega names it and stops nothing. Find the project again in Search under **Suspended**, read its conversations there, and choose **Resume project** when you want to work in it. Each agent starts again with your next prompt.

You can take the checkout away while the project is suspended. First check for jobs an agent left running and for anything else writing there, since mega can't see them all. Put the whole checkout back at the same path before you resume. Mega checks that the directory is there, not that it is complete.

Collapse the sidebar to see one ring per starred project, or all projects if none in the sidebar is starred. Click a ring for that project's conversations. Click the count to open the next one waiting for you.

| Key | Action |
| --- | --- |
| Ctrl+/ | Open the next conversation in **Needs you**. |
| Ctrl+Shift+Space | Open Search, or return to its field. LibreWolf's default settings turn this into Ctrl+Space, so use the magnifying glass there. |
| Ctrl+' | Switch between the sidebar and the rail. |
| Ctrl+\` | Focus the project filter. Escape clears it. |
| Ctrl+\| | Open the workspace switcher. |
| Ctrl+Space | Focus the reply box. |
| Escape | Close the path list, then leave the reply box for the history. |
| Page Up / Page Down | Scroll the history from an empty reply box. |
| Ctrl+Enter | Send a draft. **With an empty reply box and no dialog open, this allows the oldest approval docked in the open conversation.** |

To bring another agent into a discussion, use **Copy with citation** on a message or code block and paste it into the other conversation. The quote names the project and conversation it came from. You can also copy a message or question as Markdown or plain text, or use the copy icon beside a path or URL to copy just the link.

## Ranger

If you keep a roadmap in your repository with [Ranger](https://github.com/michaelquigley/ranger), install a build with the embedded interface and put `ranger` on your shell's `PATH`. Add this to [mega's configuration](#configuration) on the machine with the checkout and restart mega.

```yaml
ranger:
  enabled: true
```

Click the binoculars next to a project or at the top of its ring's menu. This is the roadmap for the example in the [README](../../README.md).

![Ranger in mega showing nightjar’s roadmap. Two seconds of pre-roll is in Building with two of three tasks checked.](../images/ranger-board.png)

The roadmap is made of Markdown files in the checkout. You can leave an edit open while you answer an agent. Click the binoculars again to return to it. If Ranger doesn't start, open the version panel to see why. [Running Ranger](mega.md#ranger) covers the executable and restarts. [Ranger in the pane](mega.md#ranger-in-the-pane) covers navigation and reconnects.

## Updating or going back

Install the build you want over the old one. The running service keeps its old build until you restart it. Wait for your agents to finish, shut down mega, run `mega setup claude` again if you use Claude Code, then start mega. Setup skips npm when the SDK is current. If you maintain your own `claude.shim`, [update it yourself](mega.md#setting-up-claude).

Before going back, check the [changelog](../../CHANGELOG.md) for data compatibility and, if you use central, [check the protocol](mega.md#enrolling-a-machine). `mega version` reports the installed build. The version panel shows the running one.

## Configuration

You can run without a config file. The default location is `~/.config/mega/mega.yaml`. Use `mega --config FILE` to read a different file. For example, to name this machine, start the folder picker in your projects directory and let `@~/` search your screenshots, use the following settings.

```yaml
name: studio
projects_root: ~/Repos
path_search:
  directories:
    - ~/Screenshots
```

See [all settings and defaults](mega.md#running-it), including paths to the agents, the shell, timeouts, conversation types and snapshot limits.

### Project environments

Each project gets the environment of an interactive login shell in its checkout. Put the paths to your tools in your shell profile. A change you make only in the terminal that starts mega won't reach the agents.

For a checkout that needs an extra activation step, put it in `.mega/environment.yaml`. For example, a project using direnv with bash might use this file.

```yaml
activate: eval "$(direnv export bash)"
```

Review the command and anything it loads before approving it. It runs in your shell outside the agent's permission system. Work waits if the file changes or the activation changes a different set of variables. The project page lets you compare versions, ignore the file or use a different activation on this machine. See [how activation and approval work](mega.md#project-environments).

### Data and logs

By default `~/.local/share/mega/` holds the project registry, workspaces, conversation histories and Claude bridge. Project environment records contain variable names and fingerprints. The agents keep their own native sessions. A conversation shows the history you adopted and what mega witnessed. Work you do separately in a terminal won't appear automatically.

Treat that directory as private. The histories include your prompts, replies and tool calls. The `snapshots/` directory keeps copies of agent configuration when it changes at startup or an agent reports a new version. Snapshots exclude credential stores, transcripts and caches, but settings can contain secrets. `mega snapshots` lists them. `mega snapshots diff NAME` prints restore commands for you to review and run. [Snapshot contents and retention](mega.md#configuration-snapshots).

Without a terminal, mega logs to [`~/.local/state/mega/mega.log`](mega.md#the-log-file). `mega version` prints the actual paths.

## Desktop

`mega daemon` runs the same service with a tray icon. It turns gold when something needs you. Its menu opens the page and lets you shut down when idle. Launching it again opens the running instance.

```sh
mega desktop integrate    # install the launcher and icons
mega desktop remove       # remove them
```

The launcher runs `mega daemon` through your interactive shell. Run `integrate` again if you move the binary. It doesn't start at login. [Desktop launcher details](mega.md#the-desktop-launcher).

## Central

Run one mega on each machine and `mega central` on a host they can reach. Central has its own login, workspaces and stars. Each machine's own page still works independently.

Only enroll machines with a central you control. Anyone signed in there can drive their agents. [Installing central](mega.md#installing-central) walks through the certificate, password, systemd unit, HTTPS proxy, UDP port 6345 and enrollment.

## Troubleshooting

Start with `mega version` and the project's **Environment** section.

| Symptom | What to try |
| --- | --- |
| `mega: command not found` | Put the directory where you installed the binary on your `PATH`. For a source build, [check Go's install directory](#build-from-source). |
| A tool works in the terminal but mega can't find it | Check your login shell's `PATH`, including `node` for Claude Code. Restart mega after changing your profile. |
| Codex is a lone binary | Reinstall the whole package, including the helper programs. |
| A version is outside the tested range | `mega version` shows [the ranges for this build](mega.md#harness-versions-and-the-tested-ranges). Newer versions often appear between tests. An older version may lack required features. Update the agent if needed. |
| A checkout isn't trusted | Run `claude` or `pi` in that checkout to review its trust prompt. |
| The Claude bridge is missing or out of date | Stop mega, run `mega setup claude` with the same config and data directory, and restart. If a custom `shim.mjs` is missing, fix `claude.shim` or remove the override before setup. |
| The port is in use | Open the running mega or stop it. To change the port, use `mega --listen 127.0.0.1:8471`. |
| Another mega holds the data directory | Open the address in the message or stop that instance. A separate service needs both a different port and its own `--data` directory. |
| The project is waiting for approval | Review the [activation file](#project-environments) on the project page. |

## Platforms

Linux amd64 is the platform used for daily work and the release builds. The macOS arm64 build is experimental. Some tests fail there, and mega can't yet check for processes that outlive the agent. WSL2 is untested. Native Windows is unsupported.

See the [system reference](mega.md), [design](design.md), [glossary](glossary.md) and [harness observations](../research/harness-capabilities.md) for more detail. What's planned is on the [roadmap](../future/).
