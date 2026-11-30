# Harness versions probe

A harness build enters mega's tested range when `make e2e` admits it: every round trip that `internal/e2e`'s map names for its harness passed on it, and none was skipped. `make e2e` runs only the installed build. This probe runs one that is not installed, safely. Use it for a range's lower end, an older build, or as a control when a round trip fails on a new build: the range's newest admitted build, run through the same calls. The tested range is `harness.Tested` in `internal/harness/versions.go`. pi has no runner here; its scenarios are `probes/pi`.

Each run starts a scratch mega built from this checkout. The build under test is named in the scratch config, and the run makes the e2e round trips' calls (`internal/e2e`) over mega's HTTP API. The e2e tests cannot do this themselves: a project's environment never takes mega's own, so they cannot switch Claude Code's updater off or point Codex at a scratch `CODEX_HOME`. Here the fixture project's local override does both.

The probe runs real harness sessions on Michael's own login, as the builds run in his terminal, against the disposable fixtures only. A Claude Code run costs six model turns, and a Codex run seven.

## What it needs

- **Claude Code.** A native build, such as `~/.local/share/claude/versions/2.1.330`, or the bare name `claude`. The shim's pinned Agent SDK comes from `make shim`.
- **Codex.** A whole install: npm's, or the release's `codex-package-<target>.tar.gz` unpacked with its `bin/codex`. The lone `codex-<target>.tar.gz` holds only `codex`, without the helper programs. Mega refuses it, and a shell command in a turn fails without them.
- **The fixtures**, named as for `make e2e` (see `internal/e2e/doc.go`):
  - `MEGA_E2E_CLAUDE_FIXTURE`; Michael's is `/home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1`.
  - `MEGA_E2E_CODEX_FIXTURE`; Michael's is `/home/michael/Repos/q/research/roundhouse-fixtures/codex-rt1`.
- **A build of the UI** from `make`, which mega embeds, and `node`, `go` and `curl`.
- **A scratch port.** Port 6342, the default, and 8470, the default before 2026-11-18, are refused, and so is a port something already answers on.

## Running it

```sh
export MEGA_E2E_CLAUDE_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1
export MEGA_E2E_CODEX_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/codex-rt1

probes/versions/claude.sh ~/.local/share/claude/versions/2.1.330 18501
probes/versions/codex.sh /path/to/codex-0.170.0-package/bin/codex 18520 --discover
```

`claude.sh` runs `driver.mjs` and `codex.sh` runs `codex-driver.mjs`; `lib.mjs` and `lib.sh` hold what they share. `--setup-only` stops either run after the environment guard, before anything runs the harness.

`--discover` is for Codex only. After the run, it starts a second scratch mega on fresh data and the same scratch `CODEX_HOME`. That mega discovers the run's thread and adopts it, importing its history.

## What a run does

**Both runners** turn configuration snapshots off in the scratch config (`snapshots.keep: 0`), since the scratch mega runs on Michael's own `HOME`. They build mega into the scratch root, `$MEGA_PROBE_DIR` (by default `${TMPDIR:-/tmp}/mega-versions-probe`). Each run gets its own directory there. Mega runs with scratch data and XDG directories, but with Michael's own `HOME` and login.

**Before and after each run,** the runners record what a run could change and stop with exit 2 if it changed:
- **For Claude Code:** the builds in `~/.local/share/claude/versions/`, by name, size and time, and where `claude` on `PATH` points.
- **For Codex:** the real `~/.codex` at the top level, by name, size and time. A name that comes or goes, or a changed configuration file, stops the run. Other changes are reported, since Michael's own Codex processes write logs and caches there as they run.

**`driver.mjs` (Claude Code)** gives the fixture the override `export DISABLE_AUTOUPDATER=1 DISABLE_UPDATES=1` and resolves the project from it, as the project page's Resolve does, since nothing resolves a project in the background. It then makes these calls:
- the model list, with its count, version and time;
- a launch and the marker turn;
- an approval for Bash `sleep 3`, asserted to be exactly that before Allow;
- an interrupt with a second such approval pending, which is never answered: the turn ends `interrupted` and the request `aborted`;
- a live switch to plan and back, each confirmed;
- MCP status, by counts only;
- a release, then a start without a prompt, which reports the build's version and imports nothing;
- a prompt in the resumed session;
- a model switch while idle, to another listed model, `sonnet` where it can, which Claude confirms at once. Over five idle seconds no message or turn may be recorded, and the conversation must not be running. The native events the switch recorded go in the summary's `idle_switch.natives` as mega recorded them, with nothing read into their labels. The next prompt's turn must ask for the new model and run on it;
- a release and an exact-id resume by a prompt that must remember the conversation, with zero events imported;
- a release, and every turn's `differs`;
- the conversation removed and its session discovered and adopted again; the adoption’s snapshot must include the known assistant reply, and its prompts must be exactly the six the driver sent, in order. Nothing of mega's labels or Claude's markup is read, as in the round trip (2026-11-27).

**`codex-driver.mjs` (Codex)** gives the fixture the override `export CODEX_HOME=<scratch home>`.
- **The guard.** It launches nothing, not even the model list, until two things hold. The project's resolution, from the override and made after the override was set, must change `CODEX_HOME`. A live resolution must then set `CODEX_HOME` to the scratch home. That one value is the only one read.
- **The calls** are Claude Code's, with these differences:
  - the approval is for a write outside the checkout;
  - the interrupted approval is for a second write, and must leave nothing written;
  - an MCP approval for the fixture's `fixture/echo` is added: the tool must not run before Allow and must run after;
  - there is no mode switch;
  - the idle model switch, `gpt-6-luna` where it can, is stored for the next prompt (`next_prompt`), whose turn must run on it.

**The scratch `CODEX_HOME`** is `<scratch root>/codex-home`, made on the first Codex run and shared by every later one, so each build reads what the others wrote. It holds copies of `~/.codex/config.toml`, any other `*.toml`, `AGENTS.md`, `rules/` and `skills/`. It also holds a symbolic link to `~/.codex/auth.json`, which is never copied or read. Codex warns about the location under `/tmp`, saying "Refusing to create helper binaries under temporary dir"; none of the calls needs them.

**The approvals.** Each driver answers only the approvals it has asserted, and only with Allow. A request that is not the one expected stops the run unanswered. So does a turn that ends without raising one, which is how a Codex without its helpers shows.

## Reading the result

Each step prints `ok` or `FAIL`, and a run ends with a JSON summary, which is also written to `summary.json` in its directory. The summary has:
- the version each start reported;
- the model list;
- mega's own start-up check of the build, with its standing against `harness.Tested`;
- the steps passed and the steps that failed;
- every event imported from native history;
- for Claude, the adopted conversation, the snapshot’s count of messages and prompts, whether the known reply is there, and whether the prompts are exactly those sent;
- the turns and any that differed.

A build has passed the probe when every step passed and the state checks found nothing changed.

Claude Code can write “No response requested.” after the interrupted turn and record the local `/model` command in its native transcript. The exact-id resume must import zero events, just as a start without a prompt does. The adoption’s snapshot must show the known assistant reply `DELTA-7a8b` as speech, and hold as prompts only those the driver sent, so neither bookkeeping record can pass for a prompt.

Each run directory holds `driver.out`, `summary.json`, `version.txt`, `state-before.txt` and `state-after.txt`. It also holds mega's own output in `mega.out` and its log in `xdg/state/mega/mega.log`; a warning about versions would show there. A Codex run's `adopt/` holds the second mega's run.

## Where it fits

1. **An installed build** is admitted by `make e2e`, never by this probe. `AGENTS.md` has the routine.
2. **A lower end.** Run the probe against the older build. If every step passes, lower `harness.Tested` in the same change, and put the probe's summary in the day's journal.
3. **A control.** A round trip that fails on a new build is tried on `HEAD` first. Where the range's newest admitted build is still on disk, the probe can also run it through the same calls. If it passes there, the failure is the new build's. Nothing is installed or downgraded for a control.
4. **An observation.** When a run contradicts something the capability report records, record the new observation there with the build's version and the date.

## Cleaning up

The scratch root is not removed by the runners. Remove the link to the real Codex login first, by itself, then the rest:

```sh
rm "${MEGA_PROBE_DIR:-${TMPDIR:-/tmp}/mega-versions-probe}/codex-home/auth.json"
rm -rf "${MEGA_PROBE_DIR:-${TMPDIR:-/tmp}/mega-versions-probe}"
```
