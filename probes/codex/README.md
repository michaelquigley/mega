# Codex app-server probe

Minimal, dependency-free Node scripts that drive the installed `codex app-server` (codex-cli 0.166.0) over stdio JSON-RPC for the Roundhouse harness investigation.

## Requirements

- Node 24 (tested with v24.12.0) and `codex` on `PATH` (tested: `/home/michael/local/node/bin/codex`, codex-cli 0.166.0).
- The operator's existing Codex login. Nothing here changes `~/.codex/config.toml` or auth.
- Does not use or touch the shared app-server daemon (`codex app-server daemon ...`, `codex agents`).

## Files

- `probe.mjs`: spawns its own `codex app-server` child over stdio, runs scripted turns, answers approval and user-input server requests by policy, logs every frame to JSONL.
- `probe-ws.mjs`: two-client test against one `codex app-server --listen ws://127.0.0.1:PORT`. Written, not run: the session's permission classifier denied starting a loopback listener. Run only with the operator's approval.
- `scenarios/*.json`: turn lists used by the recorded runs.
- `logs/`: gitignored. Each run writes `<name>.jsonl` (all frames), `<name>.stderr.txt` (probe narration), `<name>.summary.json`.

## Usage

```
cd probes/codex
node probe.mjs run --cwd <fixture-dir> --turns scenarios/rt1-managed.json \
  --log logs/rt1-managed.jsonl --approve 'approval-probe' --approve-delay-ms 4000 --answer '^Blue$'
node probe.mjs run --cwd <fixture-dir> --resume <thread-id> --turns scenarios/rt1-resume.json --log logs/x.jsonl --approve 'approval-probe'
node probe.mjs list --cwd <fixture-dir>
node probe.mjs pages --cwd <fixture-dir> --limit 2 [--sort-key updated_at] [--direction asc]
node probe.mjs read --thread <thread-id>
```

`pages` follows `thread/list`'s `nextCursor` to the end and names any thread it missed against the same list read in pages of 100, with the creation times around it. It prints ids and times only, and writes no log, since `thread/list`'s replies carry each thread's first prompt. Rerun it when Codex is upgraded: on 0.166.0, pages under the default `created_at` skip threads created in the same second as a page's last one, and `updated_at`, which mega's discovery uses, missed none (capability report, follow-up 2026-11-26).

Flags: `--approve REGEX` (accept matching command approvals, else decline), `--approve-delay-ms N`, `--answer REGEX` (option label for `item/tool/requestUserInput`), `--interrupt-after-ms N [--interrupt-turn I]`, `--interrupt-on-approval`, `--stale-after-interrupt`, `--kill-owner-after-ms N`, `--kill-server-after-ms N`, `--approval-policy`, `--sandbox`, `--timeout-ms`.

## Tracing a mega e2e run

For the npm install, copy the wrapper into its own scratch package layout. Link the installed package’s dependencies so mega’s helper check still uses the real package.

```sh
trace=$(mktemp -d /tmp/mega-codex-trace.XXXXXX)
installed=$(readlink -f "$(command -v codex)")
mkdir -p "$trace"/{bin,tmp,state,config,data}
ln -s "$(dirname "$(dirname "$installed")")/node_modules" "$trace/node_modules"
ln -s "$installed" "$trace/bin/codex"
cp probes/codex/trace-app-server.mjs "$trace/bin/codex-trace.js"
MEGA_E2E_CODEX="$trace/bin/codex-trace.js" \
MEGA_E2E_CODEX_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/codex-rt1 \
TMPDIR="$trace/tmp" XDG_STATE_HOME="$trace/state" \
XDG_CONFIG_HOME="$trace/config" XDG_DATA_HOME="$trace/data" \
  go test -tags e2e -count=1 -v -timeout 30m ./internal/e2e/ -run '^TestCodexModelSwitchWhileIdle$'
```

The wrapper forwards the protocol bytes unchanged. It writes the time, direction, request id, method, and reply outcome to `bin/app-server-trace.jsonl`. Match the opening request to its reply by id, then look for the completion notification and compare with the test result. The trace excludes all parameters and reply bodies.

## Protocol source

Shapes were taken from the installed binary, not from memory:

```
codex app-server generate-json-schema --out <dir>
codex app-server generate-ts --out <dir>
```

## Follow-up flags (reconnect and suspension)

- `--relay SOCK [--hold]`: owner mode. Every server frame is published to relay clients; approval and `requestUserInput` server requests wait for a relay client's answer (`{"decision":"accept"|"decline"}` or `{"answers":{...}}`); a `serverRequest/resolved` from the server marks the request resolved for clients; relay prompts become `turn/start`; `--hold` keeps the owner alive after the turns file until a client sends `close`. Use a short socket path such as `/run/user/1000/rh-codex.sock` (long scratchpad paths fail with `EINVAL`). Client: `node ../common/client.mjs`.
- `--stale-after-harness-resolve`: in relay mode, send a raw late JSON-RPC accept 2 s after the server itself resolved a pending request, to record the server's reaction.
- `--close-on-approval`: close stdin while an approval is pending and record whether the app-server exits.
- `--steer-answer TEXT [--steer-delay-ms N]`: when an `agentMessage` item carries `questions[]` (default-mode async question), send TEXT into the active turn with `turn/steer`.
- `--start-json JSON`, `--turn-json JSON`: extra params merged into `thread/start`/`thread/resume` and `turn/start`.
- `--config k=v[,k=v]`: passed to `codex app-server -c`.
- `scenarios/none.json` (`[]`) resumes a thread without starting a turn.

See `NOTES.md` for the first investigation and `NOTES-followup.md` for the reconnect, suspension and steering results.

## MCP elicitations (2026-11-09)

- `--elicit PLAN`: answers successive `mcpServer/elicitation/request` frames from a `;`-separated plan: `accept`, `decline`, `accept-meta:<json>` (accept with that `_meta`), `form:<json>` (accept with that `content`), or `interrupt` (interrupt the turn, wait, record whether `serverRequest/resolved` followed, then send a stale accept). Every elicitation frame is logged whole.
- The `codex-rt1` fixture's MCP server is `mcp/fixture-server.mjs`, named in the fixture's `.codex/config.toml`. Its `echo` tool logs each call to `mcp/mcp-calls.log`; its `pick_color` tool raises a typed form elicitation.
- Scenarios: `mcp-accept-decline.json`, `mcp-session.json`, `mcp-form.json`, `mcp-interrupt.json`, `mcp-always.json`. Run `mcp-always` only under a scratch `CODEX_HOME`, and restore the fixture's `.codex/config.toml` afterwards: "always" writes an approval into the config that defines the server.

## Model and effort (2026-11-10)

- `node probe.mjs models --cwd DIR [--include-hidden]` runs `model/list` and `config/read {cwd}` on a thread-less app-server and prints the catalog with the checkout's effective `model` and `model_reasoning_effort`.
- A turns-file item may carry `"turn_json"`, merged into that turn's `turn/start` only. The scenarios are `effort-override.json` and `model-override.json`, the latter with `--start-json '{"model":"gpt-6-luna"}'`.

## Background terminals (2026-11-10)

`node background.mjs --cwd DIR --log logs/x.jsonl [--poll-seconds 50] [--session]` runs one turn that asks for a command that outlives it. It then polls `thread/backgroundTerminals/list` every two seconds after `turn/completed`, recording every frame. Without `--session` the model is left to background the command its own way (it detached it with `nohup`). With `--session` it is asked to run it directly with a short yield, so it stays a unified-exec terminal session. Approvals are accepted only for the exact command.

## `@path` mentions (2026-11-10)

`node mention.mjs --cwd DIR --log logs/x.jsonl` runs two turns in one thread, each asking for the exact contents of `fixture.txt` with commands forbidden and every approval declined. The first names it as `@fixture.txt` in the text. The second passes it as a `{type: "mention", name, path}` input item. It records the stored `userMessage`, any command, and whether the reply carries the content.

## A path outside the checkout (2026-11-16)

`node outside.mjs --cwd DIR --file /abs/dir/file [--spaced "/abs/dir/a b"] --log logs/x.jsonl` runs one turn per form in one thread, each asking for a file's exact contents: the path with `~` for the home directory, then absolute, and the same for `--spaced`. Every approval is declined and recorded. It records the thread's approval policy and sandbox, each command run with its status, the approvals asked, and whether the reply carries the content.

## Idle resume (2026-11-10)

`node idle-resume.mjs --cwd DIR --log logs/x.jsonl [--hold SECONDS] [--thread ID]` seeds a fresh thread with one short turn on its own app-server, unless `--thread` names one. A second app-server then resumes the thread with `thread/resume` and sends no `turn/start` for `--hold` seconds (120 by default). It records every frame, the rollout file's size and mtime, and the memory of the app-server and everything below it, then closes stdin and times the exit.

## MCP status (2026-11-12)

`node mcp-status.mjs --cwd DIR --log logs/x.jsonl [--other DIR] [--kill]` starts one app-server in `--cwd`. It asks `mcpServerStatus/list` with no thread loaded, then starts an ephemeral thread there (no rollout) and lists with that thread's id at 0 to 4 s. It records every `mcpServer/startupStatus/updated` notification and when it came. It never logs in to, refreshes, enables or disables a server, and writes no configuration.
- `--other` starts a second ephemeral thread in another checkout, to compare the lists.
- `--kill` kills the fixture server's process, found below the probe, and lists again.

The summary names the servers called `fixture`, `project` and `broken`, and counts the operator's own by status. Run it with `CODEX_HOME` set to a scratch directory to try a configuration without writing the operator's.

## Context use and plan limits (2026-11-30)

`node usage.mjs --cwd DIR --log logs/x.jsonl [--idle SECONDS]` runs on a private app-server and declines every server request. It asks `account/rateLimits/read` before any thread exists, starts a new thread, and waits `--idle` seconds (5 by default). It then sends one prompt for a long reply with no commands, and reads the limits again when the first message delta arrives and after `turn/completed`, with `account/usage/read` for the thread. A second app-server then resumes the thread and sends no turn, for `--idle` seconds. It costs one model turn. It records every `thread/tokenUsage/updated` and `account/rateLimits/updated` and when each came. The log holds every frame whole, figures included. The summary on stdout holds shapes only (`../common/shape.mjs`), the windows named by their length, a timeline, and relations computed from the figures. `node usage.mjs --summarize logs/x.jsonl` prints the summary again from a log, with no app-server. Logs are `logs/usage-*`.

## Approval requests (2026-12-15, codex-cli 0.177.3)

From the repository root, `python3 probes/codex/approvals.py DATA` reads a mega data directory offline and prints counts only. Requires Python 3.11+ and PyYAML. Use a private copy or a directory the operator has asked to survey. `--before 2026-12-15T11:14:00-05:00` was the cutoff for the [December survey](../../docs/journal/2026-12-15.md). Removing a conversation also removes it from a later survey. A request joins the turn ending at the next `turn_end`. An answered request need not have been allowed.

For the two app-server probes, set `MEGA_E2E_CODEX_FIXTURE` to the disposable Codex checkout and `scratch` to a new private directory under `/tmp`. Use the installed login. The direct assessments and model turns use the account. Keep the frame logs private and remove scratch after inspecting them.

```sh
export XDG_STATE_HOME="$scratch/state" XDG_CONFIG_HOME="$scratch/config" XDG_DATA_HOME="$scratch/data"
node probes/codex/reviewer.mjs
for hints in defaults read; do
  node probes/codex/probe.mjs run --cwd "$MEGA_E2E_CODEX_FIXTURE" \
    --start-json '{"ephemeral":true}' --turns probes/codex/scenarios/mcp-hints.json \
    --config "mcp_servers.hints.command=\"node\",mcp_servers.hints.args=[\"$PWD/probes/codex/hints.mjs\"],mcp_servers.hints.env.HINTS=\"$hints\"" \
    --log "$scratch/$hints.jsonl" --timeout-ms 90000
done
```

`reviewer.mjs` asks `thread/guardianReview` for four assessments, each on a new ephemeral thread with a synthetic instruction. The proposed commands are data. No actor turn or actual permission request runs. This tests judgment on examples, leaving live routing untested.

The second probe takes two turns on separate ephemeral threads. Each gets the same constant lookup tool through a process-local MCP definition. Only the four annotations change. The driver declines every MCP elicitation. Compare the reviewer, sandbox and policy in each start, the approval requests and the completed `mcpToolCall` for `hints/lookup`. No request alone proves nothing unless the tool ran and returned its marker.
