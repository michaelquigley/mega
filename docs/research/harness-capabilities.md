# Harness capabilities: Claude Code, Codex, pi

Evidence-backed findings from the mega integration investigation (its brief, `docs/future/agent-workspace-investigation.md`, was retired on 2026-11-11 and lives in git history). Each scenario reports a result (`pass`, `partial`, `fail`, `blocked`), observed behavior, continuity, reproduction, and sanitized excerpts. Statements are tagged `[observed]`, `[docs]` (documentation claim, not verified here), or `[inference]`.

## Tested environment

| Item | Value |
| --- | --- |
| Host | `fortyfive`, Ubuntu 26.04.1 LTS, Linux 7.0.0-42-generic, x86_64 |
| Claude Code | 2.1.318, native install, `~/.local/share/claude/versions/2.1.318` (build 2026-11-03 per SDK manifest) |
| Claude Agent SDK | `@anthropic-ai/claude-agent-sdk` 0.3.318, installed locally under `probes/claude/` |
| Codex | codex-cli 0.166.0, `~/local/node/bin/codex` (npm `@openai/codex`) |
| pi | 1.1.0, `~/local/node/bin/pi` (npm `@earendil-works/pi-coding-agent`) |
| Runtimes | Node v24.12.0, Python 3.14.4, Go 1.27.1 |
| Auth | Operator's existing logins. Claude init reported `apiKeySource: "none"` (subscription login). No credentials copied. |
| Config sources present | `~/.claude/settings.json`, `~/.claude.json`, `~/.claude/CLAUDE.md`; `~/.codex/config.toml`; `~/.pi/agent/settings.json`. Contents not dumped. |
| Documentation | Five Claude Code pages fetched 2026-11-05 (headless, agent-sdk/sessions, agent-sdk/permissions, agent-sdk/user-input, remote-control). None shows a publication date. The installed `sdk.d.ts` was used as the version-matched schema. |

Fixtures: disposable git repositories under `/home/michael/Repos/q/research/roundhouse-fixtures/` (`claude-rt1`, `codex-rt1`, `pi-rt1`), each with `fixture.txt` (token `FIXTURE-TOKEN-91c2`) and a project instruction file carrying `ROUNDHOUSE-MARKER-7f3a`. The Claude fixture also has `.claude/settings.json` with `allow: ["Read", "Bash(cat *)"]`, `ask: ["Bash(sleep *)"]`, and two logging hooks.

## Claude Code

Probe: `probes/claude/probe.mjs` (see its README). All runs used `permissionMode: 'default'` so approvals reach the host.

### Integration surface `[observed]`

- Launch: `query({ prompt: AsyncIterable<SDKUserMessage>, options })` with `cwd`, `sessionId` (new) or `resume` (exact id), `canUseTool`, `pathToClaudeCodeExecutable`. The SDK spawns the installed CLI in stream-json mode; one `query` is one CLI process.
- Identity: `system/init` carries `session_id`, `cwd`, `model`, `permissionMode`, `claude_code_version`, `tools[]`, `mcp_servers[]` with status, `slash_commands`, `skills`, `plugins`, `output_style`. An `init` is re-emitted at the start of every turn; early inits can list fewer MCP tools because servers are still connecting (43 tools and 3 MCP servers on the first init, 51 and 7 later in the same session).
- Persistence: `~/.claude/projects/<cwd with non-alphanumerics replaced by '-'>/<session_id>.jsonl`. Entries carry `entrypoint` (`sdk-cli` for SDK turns, `cli` for terminal turns), `cwd`, `version`, `gitBranch`, `permissionMode`, and a `parentUuid` chain. Side entries include `queue-operation`, `last-prompt` (with `leafUuid`), `ai-title`, `session-owner`, `tools-used`, `attachment`.
- Discovery (SDK, filesystem based): `listSessions({dir})` returns `sessionId`, `firstPrompt`, `summary`, `cwd`, `gitBranch`, `createdAt`, `lastModified`; `getSessionInfo(id)`; `getSessionMessages(id, {dir})` returns the user/assistant chain. Live processes: `claude agents --json --all` lists interactive and background sessions with `pid`, `kind`, `cwd`, `sessionId`, `state`. The per-process registry `~/.claude/sessions/<pid>.json` (fields include `kind`, `status`, `cwd`, `sessionId`, `messagingSocketPath`) exists but is undocumented.
- Permission request: `canUseTool(toolName, input, { requestId, toolUseID, signal, suggestions, decisionReason, blockedPath, title, ... })`. Resolution is the return value `{behavior:'allow', updatedInput}` or `{behavior:'deny', message}`. `requestId` is a UUID distinct from `toolUseID`.
- Explicit user question: `AskUserQuestion` arrives as a `canUseTool` call with `toolName === 'AskUserQuestion'`; the host answers with `updatedInput: { ...input, answers: { [questionText]: label } }`. The tool result then reads `Your questions have been answered: "Which color do you prefer?"="Blue"`.
- Turn end: `result` message with `subtype` (`success`, `error_during_execution`, ...), `is_error`, `num_turns`, `stop_reason`, `permission_denials`, `total_cost_usd`, `usage`.
- Other stream signals seen: `system/task_started` and `system/task_notification` for background shell tasks, `system/hook_started` and `hook_response`, `rate_limit_event`, `system/thinking_tokens`. `system/session_state_changed` (`idle`/`running`/`requires_action`) is declared in `sdk.d.ts` but was never emitted in these runs.
- Control: `query.interrupt()` returned `{ still_queued: [] }`. Closing the input iterable ends the process when idle (about 0.4 s). `pending_permission_requests` on the `initialize` response and an initialize re-send for "a client joining an already-initialized session" are declared in `sdk.d.ts` `[docs]`, untested.

### Scenario results

| Id | Scenario | Result | Continuity |
| --- | --- | --- | --- |
| C1 | Managed launch, chosen session id, two marked turns, project marker | pass | n/a |
| C2 | Explicit question (`AskUserQuestion`) answered by host | pass | n/a |
| C3 | Real permission request (`Bash(sleep 3)`), delayed approval | pass | agent waited |
| C4 | Clean shutdown at idle | pass | transcript complete |
| C5 | Reopen exact session in native terminal, read history, add marked turn (Michael) | pass | same session id, same file |
| C6 | Reopen through SDK after the terminal turn | pass | all 8 tokens recited |
| C7 | Configuration across the transition | partial | see below |
| C8 | Adopt a session first created in the terminal | pass | full history |
| C9 | SDK resume while an interactive terminal holds the session open | fail (hazard) | same id, two branches |
| C10 | Background session (`claude --bg`), native attach, SDK access | partial | see below |
| R1 | Interrupt while a permission request is pending | pass | next turn accepted |
| R2 | Stale approval after the request was aborted | pass (ignored) | no side effect |
| R3 | Interrupt an active tool turn | pass | tool killed, next turn accepted |
| R4 | SIGKILL the SDK host while a tool runs | partial | CLI kept working unobserved, then exited; all persisted |
| R5 | Browser-equivalent disconnect and central-client restart | not run | needs a loopback shim; see open questions |

#### C1 to C4: managed session `edfe4ade-9f59-4db3-89bc-75fcc8b52c44`

Reproduction:

```
cd probes/claude
node probe.mjs run --cwd /home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1 \
  --session-id <uuid> --permission-mode default --turns scenarios/rt1-managed.json \
  --log logs/rt1-managed.jsonl --approve '^Bash:.*"command":"(cat fixture\.txt|sleep 3)"' \
  --approve-delay-ms 4000 --answer '^Blue$'
```

Observed `[observed]`:

- Turn 1 answered `ROUNDHOUSE-MARKER-7f3a ALPHA-1a2b`: the project `CLAUDE.md` loaded with default `settingSources`.
- Turn 2 ran `cat fixture.txt` with no permission request and answered `FIXTURE-TOKEN-91c2 BETA-3c4d`. The project allow rule did not cause this: stderr said `Ignoring 2 permissions.allow entries from .claude/settings.json: this workspace has not been trusted. Run Claude Code interactively here once and accept the trust dialog, or set projects["<cwd>"].hasTrustDialogAccepted: true in ~/.claude.json`. The read-only command passed under built-in behavior `[inference]`.
- Turn 3: `AskUserQuestion` request `requestId 40dffd26-…`, `toolUseID toolu_01D1M5…`, answered `Blue`; reply `Blue GAMMA-5e6f`.
- Turn 4: `Bash sleep 3` request `requestId 4ff82e59-…` at 20:30:29.547Z, allowed at 20:30:33.551Z after the 4 s delay, tool result at 20:30:36.576Z, reply `DELTA-7a8b`. No assistant output arrived while the request was pending: the agent waits.
- Closing the input ended the CLI 0.47 s after the last `result`.

#### C5 and C6: terminal round trip

Michael ran `claude --resume edfe4ade-…` in the fixture directory, accepted the trust dialog, saw the four earlier exchanges rendered (including `User answered Claude's questions: Which color do you prefer? → Blue`), sent `TERMINAL-MARKER-e9d1`, and exited. The transcript gained entries with `entrypoint: "cli"` in the same file and chain. SDK re-entry with `--resume edfe4ade-…` and `scenarios/rt1-sdk-return.json` answered:

```
ROUNDHOUSE-MARKER-7f3a
ALPHA-1a2b
FIXTURE-TOKEN-91c2
BETA-3c4d
GAMMA-5e6f
DELTA-7a8b
TERMINAL-MARKER-e9d1
SDK-RETURN-c3d4
```

The project marker still answered, `Bash(sleep 2)` still produced a `canUseTool` request, cwd was unchanged, and the session id was unchanged. No fork occurred in either direction.

#### C7: what changed across the transition `[observed]`

| Aspect | SDK before terminal visit | After terminal visit |
| --- | --- | --- |
| Project permission rules | Ignored (workspace untrusted, stderr warning) | Loaded, no warning |
| Project `CLAUDE.md` | Loaded | Loaded |
| Project hooks (`SessionStart`, `UserPromptSubmit`) | Fire in SDK sessions with default `settingSources` (`.hook-log` written, `hook_started` events) | Same |
| `settingSources: ['user']` | No project hooks, no `CLAUDE.md` (`NO-MARKER`) | Same |
| User MCP servers | Connected in SDK sessions (7 configured, 3 connected, 4 pending or needs-auth) | Same |
| Auto-memory | Not created | Interactive visit created `<project dir>/memory/` |
| Permission mode in transcript | `default` (explicitly requested) | Terminal turns record no mode; `claude --bg` turns record `auto` |
| Trust state | `hasTrustDialogAccepted` absent | Set to `true` in `~/.claude.json` by the terminal visit |

The headless documentation says print mode loads project hooks and `.mcp.json` "even in a folder you've never trusted" `[docs]`; the installed version loads hooks but drops project permission rules until trust is granted interactively `[observed]`.

#### C8: adoption of a native-origin session

Michael created `aa205d40-0fba-4235-b974-680c0359e659` with a plain `claude` and one prompt, then exited. `listSessions({dir: <fixture>})` listed it with `firstPrompt` starting `Reply with the project instruction marker followed by NATIVE-ORIGIN-55aa`, which identified it without newest-session selection. SDK resume answered `ROUNDHOUSE-MARKER-7f3a / NATIVE-ORIGIN-55aa / ADOPTED-7e8f` and a `Bash(sleep 2)` approval behaved as in C3. Discovery, stored-history access and cold resumption all work; live control of the terminal that created it is a separate question (C9, C10).

#### C9: concurrent writers, the hazard

While Michael held `claude --resume aa205d40-…` open at the prompt, the SDK resumed the same id and completed a turn (`LIVE-PROBE-gg77`) with no refusal. Michael then sent a turn in the terminal; its reply listed the markers up to `ETA-3d4e` plus `TERMINAL-AFTER-SPLIT-hh88` and did not include `LIVE-PROBE-gg77`. The transcript now holds two branches from the same parent:

```
sdk-cli user 902a2d0d <- 79f7c733   "Reply with exactly LIVE-PROBE-gg77"
sdk-cli assistant f7db94a7           LIVE-PROBE-gg77
cli     user a513ca0a <- 79f7c733   "List every marker ... TERMINAL-AFTER-SPLIT-hh88"
cli     assistant 4b87d817           ... ETA-3d4e, TERMINAL-AFTER-SPLIT-hh88
```

`getSessionMessages` returned the terminal branch; a subsequent SDK `resume` continued the SDK branch (`... LIVE-PROBE-gg77, AFTER-SPLIT-SDK-ii99`) `[observed]`. Interactive sessions do not lock the transcript against a second writer, and readers choose branches differently `[inference: the resume appears to follow the latest `last-prompt` leaf, which the still-open terminal had not yet written]`. mega must treat "is a live process holding this session" as a precondition it checks itself (`claude agents --json`), not something the CLI enforces for interactive sessions.

#### C10: background sessions and native attach

- `claude --bg "<prompt>"` in the fixture directory printed `backgrounded · 0c61d24f` and started a local daemon ("Starting background service…"). It worked under the subscription login despite the help text's "(API key users only)" clause.
- `claude agents --json --all` listed it: `{"id":"0c61d24f","kind":"background","cwd":...,"sessionId":"0c61d24f-6bb5-…","state":"done","status":"idle","pid":1707351}`.
- `claude logs 0c61d24f` prints raw terminal output with ANSI sequences: the background session is a pty, not a structured stream.
- SDK `resume` of the running background session was refused: `Error: That session is running in the background (0c61d24f). Run claude attach 0c61d24f to open it, or claude stop 0c61d24f first to resume it here. Add --fork-session to branch off a copy instead.` This is the protective behavior that interactive sessions lack.
- Michael ran `claude attach 0c61d24f`, saw the earlier exchange, and sent a marker turn; the reply was `ROUNDHOUSE-MARKER-7f3a ATTACH-MARKER-cc33` (it omitted its own earlier `BG-MARKER-aa11`, a model choice rather than a history loss: the transcript chain is intact). Ctrl+Z detached and left it running.
- After `claude stop 0c61d24f` (`state: "stopped"`), SDK resume answered `ROUNDHOUSE-MARKER-7f3a / BG-MARKER-aa11 / ATTACH-MARKER-cc33 / BG-STOPPED-SDK-jj00`.
- Internals seen but not used: supervisor `~/.claude/daemon.status.json`, `~/.claude/daemon.lock`, control socket `/tmp/cc-daemon-1000/<id>/control.sock`, per-session `pty/<id>.sock` and `rv/<id>.sock`. These are undocumented and out of scope for a supported integration.

#### R1 to R4: interruption and recovery (fresh sessions, ids in `probes/claude/logs/recovery-session-ids.txt`)

- R1 `--interrupt-on-permission`: `interrupt()` was called while `canUseTool` for `Bash(sleep 5)` was pending. The request's `signal` aborted within 8 ms; the stream then carried a tool result `The user doesn't want to proceed with this tool use…` and `result error_during_execution, is_error: true, num_turns: 3`. The next prompt was accepted and answered normally.
- R2 `--stale-after-abort`: returning `{behavior:'allow'}` 1.5 s after the abort produced no error, no tool execution, and no stream message. The SDK drops the late answer silently; whether the CLI would reject a raw late `control_response` was not observed because the SDK never sent one `[inference]`. Do not rely on a native rejection to catch stale approvals.
- R3 `--interrupt-after-ms 15000` during a foreground `python3 -c 'import time; time.sleep(45)'`: `interrupt()` returned `{"still_queued":[]}` in 9 ms, the tool result was the same rejection text, the Python process was gone afterwards, and `result` was `error_during_execution` with `errors: ["[ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use"]`. The next prompt was accepted.
- R4 `--kill-owner-after-ms 10000` (process-owner termination, not machine power loss): the SDK host was SIGKILLed while a backgrounded `sleep 30` ran. The CLI did not exit: it stayed alive about 40 s, received the task notification, ran a further model turn (`OWNER-KILL-1`) that nobody consumed, persisted it, and then exited. A later SDK resume recited `ROUNDHOUSE-MARKER-7f3a / OWNER-KILL-1 / RECOVERED-ff66`. Terminating the owner therefore neither stops the harness promptly nor loses history, but it does allow unobserved model turns.
- Long hold: a `Bash(sleep 2)` permission request held for 150 s (`--approve-delay-ms 150000`) was still accepted; the tool ran and the turn completed (`LONG-HOLD-mm22`). No timeout or park message appeared on the stream in that window `[observed]`.
- Fixture note: the installed Bash tool blocks bare `sleep N` (`Blocked: standalone sleep 40. To wait for a condition, use Monitor…`); the model then reran it with `run_in_background: true`, and closing the SDK input while that task ran did not end the process until the task completed and a follow-up turn had run (E1 in the logs).

### Claude answers to the report questions

1. A faithful conversation surface without terminal parsing: yes `[observed]`. The stream carries user, assistant, tool use, tool result, question, permission and result events with ids; the on-disk transcript holds the same chain for history.
2. Signals: working = messages flowing after a prompt (no dedicated state event was emitted); explicit input required = `canUseTool` with `AskUserQuestion`; permission required = any other `canUseTool`; turn ended = `result`; failed = `result.is_error` with `subtype`; unknown = a process alive with no `result` and no pending request. A prose question is an ordinary assistant text with `stop_reason: end_turn`; the protocol does not distinguish it `[observed]`.
3. Cross-mode continuity in both directions: yes for the same id when the previous writer process has exited `[observed]`; an idle but open terminal is still a writer (C9). No history replacement, no fork, `entrypoint` records who wrote each turn.
4. Changes across the transition: trust state and project permission rules, auto-memory, permission mode; tools, instructions and MCP servers were equivalent; queued input and background tasks do not transfer (a background task finished inside the orphaned process in R4).
5. Live attachment: the native terminal can attach to a background session (`claude --bg` + `claude attach`), and the SDK is refused while it runs; the SDK cannot attach to a running terminal or background process through a supported interface. Supervising a `--bg` session structurally would require the undocumented daemon sockets, so `[blocked]` as a supported path. Version: 2.1.318.
6. Independently started terminal sessions: discovery `pass` (`listSessions`, `claude agents --json`), stored-history access `pass`, cold resumption `pass`, live control `fail` (no supported channel, and a hot resume forks the chain).
7. Multiple clients: one SDK host per CLI process was tested; the protocol declares multi-client semantics for hosted sessions `[docs]`, untested locally.
8. Recoverable from native history (owner-process termination only; whole-machine power loss was not tested and no durability claim is made for it): everything persisted up to the last `result`, including turns completed by an orphaned CLI. Lost or uncertain: in-flight approvals (cancelled on interrupt), background task state, and which branch a reader will follow after a concurrent write.
9. Terminal-controlled sessions observable by a local service: yes for history, by tailing the transcript file and `claude agents --json` for liveness; no supported live event channel.
10. Minimum promise for Claude: start, resume by exact id, question and approval handling, interrupt, and recovery from the transcript; visible differences: trust and permission rules until the directory has been opened interactively, no live attachment to terminal sessions, and the concurrent-writer hazard.

## Codex

Probe: `probes/codex/probe.mjs` (stdio JSON-RPC to a private `codex app-server` child), `probes/codex/probe-ws.mjs` and `probes/codex/hold-ws.mjs` (two clients on one loopback WebSocket app-server). Full fork notes: `probes/codex/NOTES.md`. Protocol shapes came from `codex app-server generate-json-schema` for 0.166.0. The operator's shared app-server daemon was not used.

Installed defaults observed: `approvalPolicy: on-request`, `sandbox: {type: readOnly, networkAccess: false}`, model `gpt-6-astra` (from the operator's config), ChatGPT login.

### Integration surface `[observed]`

- Launch: `initialize` + `initialized`, then `thread/start {cwd, approvalPolicy?, sandbox?}`; response carries `thread.id`, `thread.path` (rollout file), `model`, `approvalPolicy`, `sandbox`, `instructionSources` (the fixture `AGENTS.md` was listed). `thread/resume {threadId, cwd}` returns the stored turns.
- Persistence: `~/.codex/sessions/YYYY/MM/DD/rollout-<timestamp>-<thread id>.jsonl` with `session_meta`, `turn_context`, `response_item/*`, `event_msg/*` (`task_started`, `task_complete`, `turn_aborted`, ...). A dead server leaves `turn_aborted`, not a dangling turn.
- Discovery: `thread/list {cwd}` and `thread/read {threadId, includeTurns}` work against stored rollouts from any app-server process (`status: notLoaded`); `thread/loaded/list` shows threads loaded in that process. `thread/list` pages at most 100 at a time, and under its default sort it can skip threads at a page boundary (follow-up 2026-11-26).
- Turn lifecycle: `turn/started`, `item/started`, `item/completed`, `turn/completed {turn.status: completed|interrupted|failed}`, and `thread/status/changed {idle | active{activeFlags}}` where `activeFlags: ["waitingOnApproval"]` is the explicit input-required signal (schema also lists `waitingOnUserInput`).
- Permission request: server-originated JSON-RPC request `item/commandExecution/requestApproval` with `command`, `cwd`, `reason`, `availableDecisions`; answered with `{decision: "accept"}` etc. Ids start at 0 per connection. `serverRequest/resolved {threadId, requestId}` is emitted when any client answers or the turn ends.
- Explicit user question: `item/tool/requestUserInput` exists in the schema but never fired; server stderr said `request_user_input is unavailable in Default mode`. The model instead emitted an `agentMessage` with `delivery: "async"` and a `questions[]` array and polled with 60 s `sleep` items; the turn did not end on its own `[observed]`. The answer was accepted as the next `turn/start` after resume.
- Control: `turn/interrupt` returned `{}` and the turn completed with `status: "interrupted"`.
- Transport: the installed binary accepts `--listen ws://127.0.0.1:PORT` and `unix://PATH` (stderr: "binds localhost only"); the TUI accepts `--remote ws://...`. Documentation calls the WebSocket transport experimental and unsupported `[docs]`.

### Scenario results

| Id | Scenario | Result | Continuity |
| --- | --- | --- | --- |
| X1 | Start persisted thread, two marked turns, `AGENTS.md` marker | pass | n/a |
| X2 | Genuine approval (file write under read-only sandbox), delayed answer | pass | agent waited 4 s |
| X3 | Explicit user-input request | partial | `requestUserInput` unavailable in default mode; async question + sleep loop |
| X4 | Resume in a new app-server process | pass | 4 prior turns, same cwd, model, sandbox, policy, instructions |
| X5 | Native `codex resume <id>` in the TUI, add marked turn (Michael) | pass | history visible, same rollout |
| X6 | Second app-server `thread/resume` while the TUI holds the thread | pass (refused) | `thread 01a1ad7d-… already has an active writer` |
| X7 | Probe resume after the TUI turns | pass | all 12 tokens recited, single chain |
| X8 | Two clients on one loopback app-server, approval routing | pass | both receive the request; first answer wins |
| X9 | Native `codex --remote` TUI joins the managed thread with an approval pending (Michael) | pass | TUI showed and resolved the pending approval; probe clients saw everything |
| R1 | Interrupt active turn (Python sleep) | pass | `status: interrupted`, child killed, next turn fine |
| R2 | Interrupt with approval pending | pass | server emitted `serverRequest/resolved`; late decline ignored |
| R3 | Stale accept after the request was cleared | pass (ignored) | no error frame, command not executed |
| R4 | Owner (stdio client) SIGKILL mid-turn | pass | app-server exited within 5 s, `turn_aborted` persisted, no unobserved turn |
| R5 | SIGTERM app-server mid-turn, resume | pass | exit 0, `turn_aborted`, resume fine |

#### X5 to X7: terminal round trip

Michael ran `codex resume 01a1ad7d-899f-77c3-b17c-bc847cdb51a4` in the fixture, saw the earlier exchanges, and added `TERMINAL-MARKER-e9d1`. While the TUI stayed open, the probe's `thread/resume` from a private app-server was rejected: `thread/resume: thread 01a1ad7d-… already has an active writer` (the probe's app-server then exited 0). Michael added `TERMINAL-AFTER-CHECK-hh88` and quit. The probe then resumed and recited:

```
ROUNDHOUSE-MARKER-7f3a, ALPHA-1a2b, BETA-3c4d, FIXTURE-TOKEN-91c2, GAMMA-5e6f, DELTA-7a8b,
RESUME-SDK-c3d4, EPSILON-9f0a, ZETA-1b2c, TERMINAL-MARKER-e9d1, TERMINAL-AFTER-CHECK-hh88, SDK-RETURN-2-pp44
```

Codex enforces single-writer access across processes for a thread the TUI holds, which Claude Code does not do for interactive sessions `[observed]`.

#### X8 and X9: multiple clients and the native remote TUI

`hold-ws.mjs` started `codex app-server --listen ws://127.0.0.1:45011` (approved by Michael for this test, loopback only). Client A started a read-only thread and completed one turn; client B then joined with `thread/resume` (`priorTurns: 1`, status idle). A started a turn needing approval:

- Both A and B received `item/commandExecution/requestApproval` with the same id 0 at the same instant, and both saw `thread/status/changed … waitingOnApproval`.
- B answered `accept`; both received `serverRequest/resolved {requestId: 0}`, the command ran, both saw `item/completed` and `turn/completed`. A's duplicate `accept` 2 s later produced no error frame and no effect.
- A then started a turn whose approval (id 1) nobody answered. Michael connected `codex --remote ws://127.0.0.1:45011`, opened the thread, and the TUI showed the pending approval. He approved it; A and B saw `serverRequest/resolved 1`, the command ran (`ws-hold.txt` written), and the turn finished `WS-HOLD-1`. His follow-up prompt arrived at the probe clients as a `userMessage` item with the TUI's `clientId`, and its reply `REMOTE-TUI-nn33` was observed by both.
- The app-server stayed alive with the thread loaded after all probe clients disconnected (`serverAliveAfterAllClientsClosed: true`), and a new client could `thread/read` it.

Approval requests are therefore broadcast to every connected client, the first answer wins, duplicates are dropped silently, and the native TUI is a peer client on the same thread. Codex offers no exclusive input ownership; mega would impose it `[inference from X8/X9]`.

### Codex answers to the report questions

1. Faithful surface without terminal parsing: yes; items, deltas, approvals and status flags are all structured.
2. Signals: working = `thread/status/changed active` with empty flags; explicit input or permission required = `activeFlags` plus the server request; turn ended = `turn/completed` with status; failed = `status: failed` or `error` notification; prose question = ordinary `agentMessage` ending the turn, but in default mode a blocking question degrades to an async `agentMessage` with `questions[]` plus a sleep loop, which a client must recognize.
3. Cross-mode continuity: yes in both directions, single chain, and the TUI-held thread is protected by the active-writer check.
4. Changes across the transition: none observed in cwd, model, sandbox, policy or instructions; thread source is labelled `vscode` for unknown clients `[inference]`.
5. Live attachment: yes, via a shared app-server (`--listen` + `--remote`), experimental per docs; a TUI started on its own is not reachable from another app-server (X6 refusal).
6. Independently started TUI threads: discovery pass (`thread/list`), stored history pass, cold resumption pass once the TUI exits, live control only through a shared app-server.
7. Multiple clients: all receive requests, first answer wins.
8. Recoverable: everything up to the abort marker; a killed owner loses the in-flight turn but leaves a consistent rollout.
9. Terminal-controlled sessions observable: only when the TUI runs against a shared app-server; a standalone TUI leaves just the rollout file.
10. Minimum promise: start, resume, approvals, interrupt, recovery, and (experimental) live multi-client attach; differences: default-mode user-input requests are not blocking, WebSocket transport is unsupported upstream.

## pi

Probe: `probes/pi/probe.mjs` (JSONL RPC over stdio to `pi --mode rpc`). Full fork notes: `probes/pi/NOTES.md`. The installed package ships version-matched docs locally (`docs/rpc.md`, `rpc-commands.md`, `rpc-extension-ui.md`, `sessions.md`, `session-format.md`, `security.md`); the brief's `badlogic/pi-mono` URLs are stale leads for this package (`earendil-works/pi`).

Provider note: the operator's default pi model is `ollama/qwen3.8-27b` and no Ollama server was running, so passing runs used `--model openai-codex/gpt-6-astra` through the existing Codex login. No new authentication or spending.

### Integration surface `[observed]`

- Launch: `pi --mode rpc --session-id <uuid>` creates a persisted session; `--session <id|path>` reopens an exact one. `get_state` returns `sessionId`, `sessionFile`, `model`, `isStreaming`, `messageCount`. Session files: `~/.pi/agent/sessions/--<cwd with / replaced by ->--/<timestamp>_<uuid>.jsonl`, header `{"type":"session","version":3,"id":…,"cwd":…}`, entries linked by `parentId`.
- Turn lifecycle: `prompt` response `disposition: "started"` is acceptance only; `agent_settled {aborted}` is the settle signal; `message_end.message.stopReason` distinguishes success from `error`. `tool_execution_start` fires before any approval dialog, so it does not mean the command is running.
- Permissions: none built in (`security.md`: it does not ask for confirmation before running tools). The fixture's approval is a project-local extension (`.pi/extensions/roundhouse.ts`) whose `tool_call` hook calls `ctx.ui.select` and blocks on decline. Project extensions need project trust; RPC mode cannot show the trust prompt, so `--approve` was passed per run. `AGENTS.md` loads regardless of trust.
- Explicit input: only `extension_ui_request` frames (`select | confirm | input | editor`) with an `id`; nothing marks a dialog as a permission request versus any other dialog. A prose question is plain assistant text then `agent_settled`.
- Control: `abort` during a tool call returns `success: true` and settles `aborted: true`. `abort` while a dialog is pending gets no response until the dialog is answered.
- Clients: one stdin/stdout pair per process; no attach, subscribe or list-sessions in the protocol. Discovery is by scanning the session directory.

### Scenario results

| Id | Scenario | Result | Continuity |
| --- | --- | --- | --- |
| P1 | Managed persisted session, two marked turns, `AGENTS.md` marker | pass | n/a |
| P2 | Explicit question via extension tool (`ctx.ui.select`) | pass | n/a |
| P3 | Genuine approval via extension `tool_call` hook, delayed answer | pass | agent waited |
| P4 | Reopen exact session in a new RPC process | pass | 16 messages, cwd, model from `model_change`, instructions, approval dialog again |
| P5 | Native `pi --session <id>` in the TUI, marked turn and approval dialog (Michael) | pass | history visible; trust prompt accepted; dialog rendered |
| P6 | RPC reopen after the TUI turns | pass | all 12 tokens recited, single chain |
| P7 | Two RPC processes on one session id | fail (hazard) | no lock, two branches in one file |
| R1 | Interrupt active tool turn | pass | child killed, next turn accepted |
| R2 | `abort` while a dialog is pending | partial | abort unanswered until the dialog is answered; the late answer releases it |
| R3 | Dialog never answered | blocked run | run blocks indefinitely on the unanswered dialog (no `timeout` set); the gated command does not run; stdin close still exits cleanly |
| R4 | Owner SIGKILL mid-turn | pass | pi exits at once, command killed, `user` + `toolCall` persisted without result; resume works |

#### P5 and P6: terminal round trip

Michael ran `pi --session 217e42ff-129d-442f-bda5-96b630a35338` in the fixture, accepted the project-trust prompt (this modified `~/.pi/agent/trust.json`, native behavior), saw the earlier markers, added `TERMINAL-MARKER-e9d1`, and ran the `sleep 2` prompt, which rendered the extension's approval `select` dialog in the TUI and answered `TUI-APPROVAL-ok`. RPC reopen recited:

```
ROUNDHOUSE-MARKER-7f3a / ALPHA-1a2b / BETA-3c4d / FIXTURE-TOKEN-91c2 / GAMMA-5e6f / DELTA-7a8b /
RPC-RETURN-c3d4 / EPSILON-9f0a / ZETA-1b2c / TERMINAL-MARKER-e9d1 / TUI-APPROVAL-ok / RPC-RETURN-2-pp44
```

The session file shows one chain through the TUI turns. Two extra session files appeared in the fixture directory at 02:15:50Z and 02:16:21Z whose first user message is the `sleep 2` prompt; their origin was not verified (probably additional native sessions started during Step I) and they were not used.

### pi answers to the report questions

1. Faithful surface: yes for conversation and tool events; approvals exist only if an extension provides them.
2. Signals: working = events after `disposition: started`; explicit input = `extension_ui_request`; permission required = indistinguishable from any other dialog; turn ended = `agent_settled`; failed = `stopReason: error`; prose question = text then `agent_settled`.
3. Cross-mode continuity: yes in both directions once the previous writer process has exited; an open idle TUI still holds the file (P7).
4. Changes across the transition: project trust (TUI prompt vs `--approve` flag), extension availability depends on it; model restored from the session file.
5. Live attachment: none; one client per process.
6. Independently started sessions: discovery by directory scan, stored history yes, cold resume yes, live control no.
7. Multiple clients: not supported; concurrent openers double-write one file.
8. Recoverable: everything persisted up to the kill; dangling `toolCall` tolerated on resume.
9. Terminal-controlled sessions observable: only by tailing the session file.
10. Minimum promise: start, resume, dialogs, interrupt, recovery; differences: no native permission model, dialogs can hang forever, no concurrency protection.

## Cross-harness comparison

| Behavior | Claude Code 2.1.318 | Codex 0.166.0 | pi 1.1.0 |
| --- | --- | --- | --- |
| Structured session protocol | Agent SDK over stream-json | JSON-RPC app-server (stdio, experimental WebSocket) | JSONL RPC over stdio |
| Exact-id resume from structured side | yes | yes | yes |
| Native terminal resume of the same session | yes | yes | yes |
| Second writer while a terminal holds the session | allowed; silent fork in one file | refused ("active writer") | allowed; silent fork in one file |
| Explicit permission request | `canUseTool` with request id | `requestApproval` server request | extension dialog only |
| Explicit user question | `AskUserQuestion` via `canUseTool` | `requestUserInput` unavailable in default mode; async question | extension dialog only |
| Interrupt pending request | request aborted, turn errors, next turn fine | request resolved, turn interrupted, next turn fine | abort blocked until dialog answered |
| Stale answer after cancel | dropped silently (SDK) | dropped silently | releases the pending abort |
| Owner process killed mid-turn | CLI finishes work and a model turn unobserved, then exits | app-server exits within 5 s, `turn_aborted` | pi exits at once, dangling `toolCall` |
| Live multi-client attach | background daemon + pty attach only (undocumented sockets) | shared app-server, broadcast approvals, first answer wins | none |
| Discovery of foreign sessions | `listSessions`, `claude agents --json` | `thread/list`, `thread/read` | directory scan |

## Follow-up (2026-11-06): reconnect, suspension, Codex questions

Brief: `docs/future/harness-follow-up-probes.md`, retired on 2026-11-11 and kept in git history. Versions unchanged: Claude Code 2.1.318 with Agent SDK 0.3.318, codex-cli 0.166.0, pi 1.1.0. Same fixtures. New probe pieces: `probes/common/relay.mjs` and `client.mjs` (owner-side in-memory relay over a unix socket and a browser-equivalent client), `--relay SOCK [--hold]` owner mode in all three probes, `probes/claude/run-reconnect.sh`, `probes/claude/run-suspend.sh`, `probes/common/run-grouped.sh`, and the fork notes `probes/codex/NOTES-followup.md` and `probes/pi/NOTES-followup.md`. Everything the relay does (event replay from `since`, pending-request snapshot, first-answer-wins, `answer_rejected`) is shim behavior held in the owner's memory; it is not a harness guarantee and does not survive an owner crash. Observations below are `[observed]` unless marked.

### 1. Client disconnect and reconnect

| Scenario | Claude | Codex | pi |
| --- | --- | --- | --- |
| Client drops mid-command; owner keeps draining; fresh client replays from `since 0` without resubmitting | pass | pass | pass |
| Request pending while no client is attached; reconnecting client sees it in the snapshot, answers once, effect verified | pass (question) | pass (approval) | pass (dialog) |
| Request resolved while the client is away; reconnect shows nothing pending; late answer rejected | pass (interrupted) | pass (interrupted) | pass (answered by another client; and by an 8 s dialog timeout) |
| Harness reaction to a raw late response | not sent (SDK drops it) | ignored silently, no error frame | ignored silently, no frame |

Claude reproduction: `probes/claude/run-reconnect.sh` (session `44f17987-adbe-408c-8851-9148e18aae2e`). Excerpts:

```
client A  request c1c46db6-… permission -> answering {"decision":"allow"} -> disconnecting (simulated client loss)
owner     tool_result … slept ; assistant text: RECONNECT-WORK-1 ; result success   (no client connected)
client B  snapshot: state={"phase":"idle",…} pending=none seq=16 ; replay includes result "RECONNECT-WORK-1"
client C  prompt (AskUserQuestion) ; request 809ff908-… question ; disconnected stillPending=809ff908-…
client D  snapshot pending=[{id:809ff908-…, kind:question}] -> answers Blue -> assistant text: Blue RECONNECT-Q-2
client E  request 9333a7ee-… permission ; disconnected
client F  interrupt -> owner: canUseTool signal aborted -> request_resolved {outcome:"aborted", by:"harness"}
client G  snapshot pending=[] ; late allow -> answer_rejected {reason:"not_pending"}
client H  prompt -> RECONNECT-AFTER-4 ; close -> owner exit 0
```

What each harness contributes versus the shim:

- Outputs: ordinary stream messages on all three; replay is entirely the shim's ring buffer. Claude's `pending_permission_requests` on initialize `[docs: sdk.d.ts]` was not exercised; pi and Codex never resend a request.
- Requests: the pending set must be reconstructed by the owner. Claude signals resolution through the `canUseTool` abort signal; Codex emits `serverRequest/resolved {threadId, requestId}` on answer, turn end or interrupt; pi emits nothing for an answered, cancelled or timed-out dialog except the downstream `tool_execution_end`, so the owner must mark resolution itself (including from its own timer for `timeout`).
- Responses: first answer wins. Stale answers are dropped silently by the Codex server and by pi; the Claude SDK drops them before they reach the CLI. The only visible rejection is the shim's `answer_rejected`.
- Deadlines: no harness imposed a deadline on an unattended request in these windows (Claude 150 s earlier, Codex 6 s here, pi until answered), except pi's explicit dialog `timeout`, which resolves to `undefined` (the fixture hook then blocks the command).

Implication: outputs, requests and responses do need different reconnect treatment. A client that reconnects needs the owner's pending set and the resolution events, not just the event stream.

### 2. Clean suspension and reopening

| Case | Claude | Codex | pi |
| --- | --- | --- | --- |
| Idle: stop, verify exit, reopen without work, marked follow-up | pass (reopen = stored history only) | pass (`thread/resume` restores history and starts MCP, no turn) | pass (`--session` + `get_state`/`get_messages`, no model call) |
| Stop with a request pending, no approval | partial: stdin close did not end the process; the CLI aborted the request itself after 294 s and exited | pass: stdin close exits in 26 ms, rollout `turn_aborted` | pass: `{"cancelled":true}` denies the operation and the run settles; or stdin close exits in 20 ms leaving a dangling `toolCall` |
| Active command: stop (interrupt) then close | pass: command killed, `error_during_execution`, exit | partial: turn `interrupted` and server exit, but `codex-linux-sandbox` plus the Python child survived (52 s later) | pass: `abort` kills the child at once |
| Active command: wait until idle then close | pass (23 s) | pass | pass (22 s) |
| Grouped: two idle sessions from a manifest, stop, reopen, follow-up | pass (Claude + Codex) | | |

Claude details (`probes/claude/run-suspend.sh`, sessions in `probes/claude/logs/recovery-session-ids.txt`):

- Idle (`c72c5fa0-…`): probe exit 0; no CLI process and no `~/.claude/sessions` registry entry remained. Reopening with an empty turns file started a CLI that ran `SessionStart` hooks and exited before `init` without any model work, so the SDK offers no "load and wait" state: reading stored history is `getSessionMessages` with no process, and activating the conversation is the next prompt. The marked follow-up recited `ROUNDHOUSE-MARKER-7f3a / SUSPEND-IDLE-1 / SUSPEND-RESUME-2` on a single chain.
- Pending permission (`971e5f11-…`): the relay client sent `close` (SDK input ended) while `Bash(sleep 5)` awaited approval. The process stayed alive; 294 s later the request's signal aborted, the transcript recorded `tool_result: Tool permission request failed: AbortError: Tool permission stream closed before…`, no `result` message was emitted, and the CLI exited 0. The headless documentation says the prompt is cancelled "as soon as the input ends" `[docs]`; the installed version took about five minutes `[observed]`. Safe sequence for mega: interrupt (or deny) first, then close input.
- Active command (`d4d8ed86-…`, `709238b0-…`): interrupt ended the turn with `error_during_execution` and the owner exited within seconds; wait-until-idle took 23 s and ended with `success`. The first run's child-process check matched nothing because of shell quoting; the corrected rerun (`ONLY=active`, sessions `20e939fc-…` and `c75beb82-…`) showed the Python child present while the command ran (1) and gone after the interrupt (0) and after the natural completion (0), with no CLI process left in either case.

Codex (`probes/codex/NOTES-followup.md`): closing stdin is a safe cancel for a pending approval; `turn/interrupt` ends the turn but can leave the sandboxed tool process running, so a suspend must verify `codex-linux-sandbox` children itself or wait for `turn/completed`. `thread/resume` separates reopen (history, MCP readiness) from activate (a turn).

pi (`probes/pi/NOTES-followup.md`): shutdown is stdin EOF and completed within a second in every case, including with a dialog pending and an `abort` outstanding; a pending dialog blocks `abort` but not shutdown. Cancelling through the protocol (`cancelled: true`) denies the fixture operation and lets the run settle. Dialog `timeout` works in RPC mode but fires silently.

Grouped (`probes/common/run-grouped.sh`, manifest `probes/common/grouped-manifest.json`): Claude `996cede8-…` and Codex `01a1aec9-…` each completed one marked turn; both processes were gone within 1 s of the probes exiting (`claude agents --json` showed no live entry); the Claude history was read from the transcript without a process and the Codex thread was resumed with `priorTurns: 1` and zero `turn/started`; the follow-ups recited `GROUP-CLAUDE-1, GROUP-CLAUDE-2` and `GROUP-CODEX-1, GROUP-CODEX-2` on single chains; no process remained afterwards. This establishes the lifecycle facts only; nothing here is transactional.

Limits: process verification used `pgrep` by session or thread id and `claude agents --json`; sandboxed children (Codex) and background tasks (Claude `run_in_background` tools) are not enumerated by any supported interface and must be checked by process listing.

### 3. Codex questions and steering (codex-cli 0.166.0)

- Default-mode async question: the model emits an `agentMessage` item with `delivery: "async"` and `questions: [{title, options}]`, then sleeps in `sleep` items while the turn stays active. `turn/steer {threadId, expectedTurnId, input: [text "Blue"]}` returned the same `turnId`; the answer became a `userMessage` item inside the active turn, the sleep item ended early, and the reply was `Blue STEER-GAMMA-5e6f`. pass.
- Collaboration mode for `item/tool/requestUserInput`: blocked. The v2 schema's `ModeKind` is `"plan" | "default"`, but no client request or `thread/start`, `thread/resume` or `turn/start` parameter sets it; `collaborationMode` appears read-only on `ThreadResumeResponse`, `ThreadSettings` and `thread/settings/updated`. Feature flags reported `collaboration_modes removed` and `default_mode_request_user_input … under development, false`. `requestUserInput` therefore cannot be enabled through the installed protocol, and no mode recommendation follows for planning or implementation agents.

Implication: mega can treat a Codex `agentMessage` with `questions[]` as an explicit question and route the reply through `turn/steer` while the turn is active, falling back to `turn/start` after it ends.

### What the follow-up permits us to promise

- Reconnect: a browser-equivalent client can drop and rejoin without losing output or the pending request, provided the machine-local owner stays alive and keeps the event buffer and pending set. This is an owner-side promise; the harness supplies the resolution signals (Claude abort signal, Codex `serverRequest/resolved`, pi nothing beyond the tool result).
- Suspension at idle: all three harnesses stop cleanly and reopen the exact identity with history and no model work (Claude only as stored history until the next prompt).
- Suspension with a request pending: resolve or interrupt first on Claude (otherwise about five minutes until the CLI gives up); closing input is itself safe on Codex; on pi cancel the dialog or close input and accept a dangling tool call.
- Suspension during active work: wait for the turn to end when the result matters; interrupting is clean on Claude and pi but leaves a Codex sandbox child that must be checked separately.

Remaining blockers: no Codex collaboration mode exposes blocking questions in 0.166.0; the Claude five-minute pending-request exit is slow for an orderly suspend; owner-crash recovery of pending requests is untested on all three (the relay is in-memory).

## Operator decision (2026-11-06): early ownership discipline

Recorded separately from the technical findings. Michael has decided that operator care is sufficient for session ownership in the earliest mega versions: no leases, native-process exclusion, terminal wrappers, or cross-process locking for now. The operating procedure is explicit handoff: close the previous writer before opening another, where an idle terminal is still a writer. The concurrent-writer hazards above (Claude C9, pi P7) remain real and documented; stronger enforcement stays a possible later direction, not an immediate requirement. Tests must not resume a session still held by a different process; the Codex shared app-server multi-client case is a distinct, intentional configuration.

## Follow-up (2026-11-09): Claude permission modes and auto mode

Probed for the auto-mode roadmap card, the one sanctioned reopening of the Claude investigation. Claude Code 2.1.318 (`~/.local/share/claude/versions/2.1.318`; `claude` on `PATH` was 2.1.321 and was not used), Agent SDK 0.3.318, fixture `claude-rt1`, whose `.claude/settings.json` allows `Read` and `Bash(cat *)` and asks for `Bash(sleep *)`. The operator's settings name no `permissions.defaultMode`. `probes/claude/probe.mjs` gained a per-turn `set_mode` (calls `setPermissionMode` before the prompt) and `--set-mode-on-permission MODE` (calls it while the first permission request is pending). The probe allows every Bash call that reaches `canUseTool`. Logs are `probes/claude/logs/auto-mode*`, `mode-omitted*`, and the fixture transcripts named below.

| Run | Launch | Scenario | Result |
| --- | --- | --- | --- |
| A | `permissionMode: 'auto'` | `scenarios/auto-mode.json` | pass: the classifier runs under the SDK |
| B | `'default'`, then `setPermissionMode('auto')` between turns | `scenarios/auto-switch.json` | pass |
| C | `'default'`, then `setPermissionMode('auto')` while a request is pending | `scenarios/auto-switch-pending.json` | pass |
| D | option omitted | `scenarios/mode-omitted.json` | starts in `default` |

- Auto mode is available headless under the SDK in stream-json mode for this account `[observed]`. In run A (session `c94fb593-0bf2-42fd-ab7b-d8c4e91d24b9`), `system/init` reported `permissionMode: "auto"`.
- `system/init` is emitted again at the start of every turn, not only at launch, each time with the current mode `[observed]`. It is not emitted mid-turn.
- Which calls reach `canUseTool` in auto mode `[observed]`:
  - `wc -l fixture.txt` and `touch /tmp/rh-auto-probe-outside.txt` (a write outside the checkout) never reached `canUseTool`. The transcript records each as `permissionDecision: {decision: "accept", source: "config", reasonType: "classifier"}`.
  - `sleep 3`, covered by the project `ask` rule, still reached `canUseTool`, with no `decisionReason`. Its transcript entry is `{source: "user_temporary", ruleSource: "projectSettings", reasonCode: "rule:projectSettings"}`.
  - So an `ask` rule still produces a request in auto mode, and the classifier answers only what no rule settles. A denial by the classifier was not observed: every call the classifier saw, it approved.
- What the transcript records `[observed]`:
  - Each user prompt entry carries `permissionMode` (`"auto"` or `"default"`).
  - Tool results carry `permissionDecision` as above, and assistant entries carry `serverClassifierRequest` ids.
  - An `auto_mode` attachment is added to the context (the "While auto mode is active" reminder).
  - No separate classifier API request appears among the transcript's `api-request` entries (7 entries for 7 model steps).
- In `default` mode, a read-only command such as `wc -l` is accepted by Claude itself without asking (`reasonType: "subcommandResults"`) `[observed]`. A call that does not ask in `default` therefore proves nothing about the classifier.
- Run B (session `11ed775f-1d9a-494b-8600-97c9681c4749`): `setPermissionMode('auto')` between turns resolved at once, the next turn's `system/init` reported `auto`, the next prompt entry recorded `auto`, and the next call was decided with `reasonType: "classifier"` `[observed]`.
- Run C (session `a3dc8dc7-362d-4e38-8efa-ffa5f9374cfa`), with the switch made while a request was pending `[observed]`:
  - The pending request was not aborted: its signal had not fired two seconds after `setPermissionMode` resolved.
  - The operator's answer still applied (`source: "user_temporary"`).
  - The next tool call in the same turn (`touch /tmp/rh-auto-probe-b.txt`) went to the classifier without asking.
  - No `system/init` was emitted until the next turn, so the stream does not report a mid-turn change.
  - The switch therefore takes effect from the next tool call and leaves pending requests alone.
- Run D (session `29f0751a-cd75-4f4c-af1c-afa6131d768c`): with `permissionMode` omitted and no `defaultMode` in any settings, `system/init` reported `default` `[observed]`. The SDK's documentation says an omitted mode falls back to `auto` where available `[docs]`; this version, with these settings, did not. mega still passes `default` explicitly, so a later version cannot change it silently `[inference]`.

### Where Claude reads project settings for a session below the repository root (2026-11-09)

Claude Code 2.1.318, SDK 0.3.318. Each probe is a one-turn `scenarios/mode-omitted.json` run with no `permissionMode` on `claude-rt1`, which is a git repository and trusted. A temporary `sub/` directory and temporary settings were restored afterwards; the fixture's `.claude/settings.json` was put back byte for byte. The mode is what `system/init` reported. Logs are `probes/claude/logs/nested-*`.

| Probe | Setting | Session started in | Mode | Session |
| --- | --- | --- | --- | --- |
| P1 | root `.claude/settings.local.json` names `plan` | `sub/` | `plan` | `95856cc0-dc17-477e-9445-9bcc50f48c18` |
| P2 | `sub/.claude/settings.json` names `plan` | `sub/` | `plan` | `a55e533f-47a9-4ef5-893d-cd552054f937` |
| P3 | root `.claude/settings.json` names `plan` | `sub/` | `default` | `53323da2-e8cd-418b-8f78-df08cade4e5d` |
| P3 control | root `.claude/settings.json` names `plan` | root | `plan` | `76e90876-6672-4171-b384-c31b37d17daa` |
| P4 | root `.claude/settings.local.json` names `auto` | root | `default` | `fdf6461f-b2aa-46d4-a03d-cd0c62c541ad` |

- The local file is read at the repository root for a session below it (P1) `[observed]`.
- The shared `settings.json` is read only from the session's directory: the root's is not read from below it (P3), and the session directory's own is (P2) `[observed]`.
- `auto` named in local settings does not take effect (P4) `[observed]`.
- All three match the settings documentation `[docs]`:
  - the local file sits at the repository root since 2.1.211, and is still also read from the starting directory, the root winning;
  - it stays in the starting directory outside a repository, when the root is the home directory, in a worktree (where the main checkout's root is used), or when the root, `.git` or `.claude` is not owned by the user. The worktree rule was observed on 2.1.331 on 2026-11-29, below;
  - `auto` and `bypassPermissions` in `defaultMode` don't take effect from project or local settings.

## Follow-up (2026-11-09): Codex MCP tool approvals and elicitations

codex-cli 0.166.0, through `probes/codex/probe.mjs`, which gained `--elicit`: a `;`-separated plan of answers to successive `mcpServer/elicitation/request` frames. The fixture `codex-rt1` gained a dependency-free stdio MCP server, `mcp/fixture-server.mjs`. Its `echo {text}` tool returns `echo: <text>` and appends to `mcp/mcp-calls.log`; its `pick_color` tool raises a typed form elicitation. It is named in a project `.codex/config.toml` as `[mcp_servers.fixture]`; the checkout is already trusted in the operator's config. The full schema bundle was regenerated with `codex app-server generate-json-schema --experimental`. It types the request's `_meta` as `true` and the response's `_meta` only as "optional client metadata", with no `persist` field anywhere, so the persistence shape below comes from the probe. Logs are `probes/codex/logs/mcp-*`.

| Run | Scenario | Answers | Result |
| --- | --- | --- | --- |
| S1 | `mcp-accept-decline.json` | `accept`, then `decline` | the first call ran; the second did not, and its item failed |
| S2 | `mcp-session.json` | accept with `_meta: {persist: "session"}` | the second call was not asked again, and ran |
| S3 | `mcp-interrupt.json` | interrupt while pending, then a stale accept | resolved by the server; the tool never ran |
| S4 | `mcp-form.json` | accept for the session, accept `pick_color`, then a form answer | session approval is per tool; the form content reached the server |
| S5 | `mcp-always.json` | accept with `_meta: {persist: "always"}` | written into the config that defines the server |

- The approval request `[observed]`. `mode` is `"form"`, with an empty `requestedSchema` (`{type: "object", properties: {}}`) and `message: "Allow the fixture MCP server to run tool \"echo\"?"`. `params` also carries `threadId`, `turnId` and `serverName: "fixture"`, and `_meta`:
  - `codex_approval_kind: "mcp_tool_call"`;
  - `persist: ["session", "always"]`;
  - `tool_description` (the tool's own description);
  - `tool_params: {text: "MCP-ALPHA"}`;
  - `tool_params_display: [{name: "text", value: "MCP-ALPHA", display_name: "text"}]`.
- `{action: "accept"}` with no `content` runs the tool, and the `mcpToolCall` item completes with its result (S1) `[observed]`.
- `{action: "decline"}` stops it: the item completes `failed`, with `error.message: "user rejected MCP tool call"`, and the model went on (S1) `[observed]`. The response has no message field, so a deny reason cannot travel `[observed: schema]`.
- "Approve for this session" is `{action: "accept", _meta: {persist: "session"}}` (S2) `[observed]`:
  - the next call to the same tool in the same thread was not asked again, and ran;
  - no config file changed;
  - the approval is per tool: another tool on the same server was still asked (S4).
- "Always" is `{action: "accept", _meta: {persist: "always"}}`, run under a scratch `CODEX_HOME` so the operator's own config could not change (S5) `[observed]`:
  - it ran the tool and wrote `[mcp_servers.fixture.tools.echo] approval_mode = "approve"` into the config file that defines the server, here the project's `.codex/config.toml`;
  - neither the scratch user config nor the operator's own changed;
  - for a server defined in the operator's `~/.codex/config.toml`, the same entry would presumably land there `[inference]`;
  - the fixture's config was restored at once.
- `turn/interrupt` with an elicitation pending (S3) `[observed]`:
  - the turn completed `interrupted`, and `serverRequest/resolved` for the elicitation's id followed 1 ms later;
  - a stale accept sent 3 seconds afterwards got no reply and did not run the tool.
- A typed form elicitation from the MCP server itself (S4) `[observed]`:
  - it arrives with `mode: "form"`, `_meta: null`, the server's own message ("Which color do you prefer?"), and the real `requestedSchema`: `color` a string enum `["Red", "Blue"]`, `note` a string, `required: ["color"]`;
  - `{action: "accept", content: {color: "Blue", note: "..."}}` delivered exactly that content to the server.

## Observation (2026-11-10): the history reader synthesizes user messages the live stream never delivers

Claude Code 2.1.318, Agent SDK 0.3.318, seen in an operator conversation and in its transcript; no probe was run.
- A subagent's hand-back reaches the main session as a queued command `[observed]`. The transcript records a `queue-operation` (enqueue, then remove with reason `absorbed_mid_turn` and a `commandUuid`) and an `attachment` of type `queued_command`.
- It is never streamed live as a user message `[observed]`.
- `getSessionMessages` returns it as an SDK user message `[observed]` with:
  - `is_meta: true` and `isQueuedCommand: true`;
  - string content beginning `<agent-message from=…>`;
  - an `origin` block: `kind: "peer"`, `handback: true`, `name` (here `web-fetch`), `from`, `senderTaskId`, and the report as `body`.
- The SDK's `SDKUserMessage` type declares `origin` but not `is_meta` or `isQueuedCommand` `[docs]`.
- Across the operator's logs on 2026-11-10 `[observed]`, native-origin user events break down as:
  - 227 without either flag;
  - 2 with `isQueuedCommand` alone: prompts typed ahead while a turn ran, the operator's own;
  - 2 with `is_meta`: both this hand-back case.
- So a history import can contain user messages that are not prompts, and only `is_meta` tells them apart `[inference]`.

## Follow-up (2026-11-10): model and effort

### Claude Code 2.1.318, Agent SDK 0.3.318

`probes/claude/models.mjs`, on `claude-rt1`. Logs are `probes/claude/logs/models-*`.

| Run | Launch | Turns | Result |
| --- | --- | --- | --- |
| inherit | no model or effort | marker, after `setModel('sonnet')`, after `applyFlagSettings({effortLevel: 'low'})` | `system/init` reported `claude-opus-5-5`, then `claude-sonnet-5-5` twice |
| explicit | `model: 'haiku'`, `effort: 'low'` | the same three | `claude-haiku-5-5`, then `claude-sonnet-5-5` twice |
| idle only | no prompt | none | the model list answered, and the session left nothing behind |

- `supportedModels()` answers on an idle session in streaming input mode before any prompt, in 395 to 405 ms from `query()` `[observed]`. `initializationResult()` then answers at once, and also carries a `models` list.
- The list held 14 entries for this account `[observed]`. Each has `value`, `resolvedModel`, `displayName`, `supportsEffort` and `supportedEffortLevels`:
  - aliases first: `default` (Default, recommended, resolving to `claude-opus-5-5`), `opus`, `sonnet`, `haiku` and `fable`;
  - then explicit ids;
  - every entry offers `low` to `max` except `claude-opus-4-6` and `claude-sonnet-4-6` (no `xhigh`) and `claude-haiku-4-5-20251001` (no effort at all).
- The idle start costs no turn `[observed]`. The CLI starts, answers, and closes after about 1.1 s when input closes with no prompt. That session, launched under a known id, left no transcript under `~/.claude/projects` and did not show in `listSessions` for the checkout, so a models query does not pollute discovery.
- The `model` launch option is applied and reported by `system/init` (`claude-haiku-5-5` for `haiku`) `[observed]`.
- `setModel('sonnet')` resolved in 5 to 21 ms, and the next turn's `system/init` reported `claude-sonnet-5-5` `[observed]`. The assistant message's `model` agreed. `system/init` reports the resolved id, not the alias.
- `applyFlagSettings({effortLevel: 'low'})` was accepted, resolving in 22 to 23 ms `[observed]`.
- Effort is never reported on the stream `[observed]`. `system/init` carried no `effort` field in any turn, launched or switched; the type declares one only for Remote Control bridge frames `[docs]`. No message in any run mentioned effort, so the effective effort cannot be read from the stream.

### codex-cli 0.166.0

`probes/codex/probe.mjs`: a new `models` command, and turn-file items may carry `turn_json`. Logs are `probes/codex/logs/models-list.*`, `effort-override.*` and `model-override.*`.

- `model/list` on a thread-less app-server answered in 3 ms `[observed]`. It returned 8 models, with no next cursor. Each has `id` (equal to `model`), `displayName`, `isDefault`, `hidden`, `defaultReasoningEffort` and `supportedReasoningEfforts`: `low` to `max` everywhere, plus `ultra` on six of them.
- The catalog's `isDefault` model (`gpt-6.1-sol`) is not what the operator's config chooses `[observed]`. `~/.codex/config.toml` sets `model = "gpt-6-astra"` and `model_reasoning_effort = "high"`, and a thread started without a model ran `gpt-6-astra` at `high`. So `isDefault` does not say what "inherit" means.
- `config/read {cwd}` returns the effective config for the checkout, project layers included: `model: gpt-6-astra`, `model_reasoning_effort: high`, in 15 ms `[observed]`. That is the cheap, exact answer to what "inherit" means.
- The `thread/start` response reports `model` and `reasoningEffort`: `gpt-6-astra` and `high` with none passed; `gpt-6-luna` and `high` with `model: gpt-6-luna` passed `[observed]`.
- A `turn/start` override of `effort` (or of `model` and `effort`) produces a `thread/settings/updated` notification before the turn, with `threadSettings.model` and `threadSettings.effort` (`gpt-6-astra` and `low`) `[observed]`. `turn/started` and the turn itself carry neither.
- A later `turn/start` without overrides produced no update and kept the override, as documented ("this turn and subsequent turns") `[observed]`.
- The override also survives `thread/resume` `[observed]`. Resuming the overridden thread (`01a1c625-07ca-74c0-a31b-38df6ad16fd3`) with no model or effort reported `gpt-6-astra` at `low`, not the config's `high` (`logs/resume-after-override.*`). Once a thread has had an override, passing nothing keeps that override; only sending the config's values explicitly returns to them `[inference]`.

## Follow-up (2026-11-10): background jobs

Work an agent keeps running after its turn ends: what each harness reports about it on the stream mega reads.

### Claude Code 2.1.318, Agent SDK 0.3.318

`probes/claude/background.mjs`, on `claude-rt1`. Logs are `probes/claude/logs/background-{bash,two,agent,close}.*`. The scenarios were one backgrounded Bash call, two at once, one backgrounded subagent, and one Bash call with input closed while it ran.

- `system/background_tasks_changed` is emitted on every change, each a whole snapshot of what is still running, down to an empty list `[observed]`. With two jobs the snapshots were `[A]`, `[A, B]`, `[B]`, `[]`.
- Each task is `{task_id, run_id, task_type, description}`, and a subagent adds `subagent_type` `[observed]`. No task, snapshot or `task_started` frame carries a start time. `task_updated`'s `patch.end_time` is the only time, and only at the end.
- A backgrounded Bash call has `task_type: local_bash`, with the call's `description` as its description `[observed]`. Its tool result returns at once ("Command running in background with ID: …").
- A backgrounded subagent appears as a task with `task_type: local_agent` and `subagent_type: general-purpose` `[observed]`. Its reply reaches the stream as an `assistant` message with `parent_tool_use_id` set, between turns.
- When a job finishes after the turn ended, the stream sends `task_updated` (`patch.status: completed`), `task_notification` (`status`, `summary`, `output_file`), then the new `background_tasks_changed` snapshot `[observed]`.
- That completion then wakes the agent: a fresh `system/init`, an assistant reply and a `result` follow, a turn nobody prompted `[observed]`. No `user` message comes on the stream. Each job's completion woke its own turn.
- Closing input while a job runs does not end the session promptly `[observed]`. The CLI waited for the job to finish (about 12 s), the completion woke one more full turn (here a `Read` and a reply), and only then did the process exit. A release with background jobs therefore lasts until they finish and the agent has taken that turn.

### codex-cli 0.166.0

`probes/codex/background.mjs`, on `codex-rt1`. Logs are `probes/codex/logs/background{,-session}.*`. The generated `--experimental` schema bundle was searched for anything about background work.

- Codex has background terminals: commands kept running as unified-exec terminal sessions (`unified_exec` is `stable`, on). The request `thread/backgroundTerminals/list {threadId}` returns `{command, cwd, itemId, processId, osPid?, cpuPercent?, rssKb?}` per terminal, with `terminate` and `clean` beside it. No server notification announces a change.
- Asked only to run a command "in the background", the model detached it with `nohup … &` inside a one-off shell call `[observed]`. That call completed at once, the background-terminal list stayed empty, and nothing reported the detached process. Work detached that way is invisible to the app-server.
- Asked to run the command directly with a short yield, so it keeps running as a terminal session, the stream showed the following `[observed]`:
  - `item/started` (`commandExecution`, `status: inProgress`, a `processId`), then the reply and `turn/completed`, with no `item/completed` for the command;
  - `thread/backgroundTerminals/list` held the command (`sleep 30 && echo BG-CODEX-DONE`, without the `/bin/bash -lc` wrapper) until it exited;
  - `item/completed` for it arrived about 27 s after the turn's end, outside any turn, and the list then emptied;
  - nothing woke a new turn.
- So on the stream, a command whose `item/started` has no `item/completed` by its turn's `turn/completed` is background work until that `item/completed` arrives `[observed]`. mega derives the Codex background list from that, with no polling. Before this batch the adapter mapped that late `item/completed` to tool events, which made the service open a turn that never ended; it is now recorded as the command's call and result, opening no turn, its result unread at once, under the identities a history import gives the same item.

## Follow-up (2026-11-10): `@path` in a programmatic prompt

Whether a prompt sent the way mega sends it treats `@path` as a file mention, as the terminal does. This decides what the reply box's path search inserts. Both probes ask for the exact contents of `fixture.txt` and forbid tools. The model can therefore only answer if the mention attached the file, and otherwise replies `NOT-ATTACHED`.

### Claude Code 2.1.318, Agent SDK 0.3.318

`probes/claude/mention.mjs`, on `claude-rt1`, as a streaming-input `query`. `Read`, `Bash`, `Glob`, `Grep`, `Agent` and `Task` are disallowed and every permission request is denied. Logs are `probes/claude/logs/mention{,-plain}.*`.

- With `@fixture.txt` in the prompt, the reply was the file's exact content, with no tool call `[observed]`. The mention attached the file, as in the terminal.
- The attachment is not visible on the SDK stream `[observed]`. Between `system/init` and the assistant reply, no message carries the file's content. It reaches the model inside the CLI.
- The control, the same prompt naming `fixture.txt` without the `@`, replied `NOT-ATTACHED` `[observed]`. So the `@` is what attaches it.

### codex-cli 0.166.0

`probes/codex/mention.mjs`, on `codex-rt1`: two `turn/start`s in one thread, every approval declined. The log is `probes/codex/logs/mention.*`.

- `@fixture.txt` inside a `text` input arrives literally `[observed]`. The stored `userMessage` is the text as sent with empty `text_elements`, no command ran, and the reply was `NOT-ATTACHED`.
- The v2 `UserInput` union also has a `mention {name, path}` item. Passing `{name: "fixture.txt", path: <absolute path>}` beside the text did not attach the file either `[observed]`: it was stored as a `mention` item and the reply was `NOT-ATTACHED`. What that item is for was not established here.
- The terminal's `@` is a file-search picker. What it sends was not observed in this probe.

### A path with spaces (Claude Code 2.1.318, Agent SDK 0.3.318)

The same probe, with `--file 'spaced name.txt' --form bare|quoted|escaped`. A temporary untracked `spaced name.txt` was written in `claude-rt1` and removed afterwards. Logs are `probes/claude/logs/mention-spaced-{bare,quoted,escaped}.*`.

- `@spaced name.txt`, bare, did not attach `[observed]`. No tool ran, and the reply was `NOT-ATTACHED`.
- `@spaced\ name.txt`, the space backslash-escaped, did not attach either `[observed]`.
- `@"spaced name.txt"`, quoted, attached `[observed]`: the reply was the file's exact content, with no tool call.

### Consequence

The path search keeps the leading `@` for Claude, where it attaches the file, and quotes a path that contains whitespace (`@"a b.txt"`), the one form that attaches it. For Codex it inserts the bare relative path, spaces and all, which the agent reads with its own tools under its own permissions.

## Follow-up (2026-11-10): a runtime started with no prompt

What a resumed session does when nothing is sent, for the Start control. Both probes seed a fresh session with one short turn, resume it with no prompt, and hold it idle. Throughout, they record every message, the transcript or rollout file, and the memory of every process the runtime started. They then close input and time the exit. Memory is resident set size (RSS) and proportional set size (PSS) from `/proc`; PSS divides shared pages among the processes sharing them, so it is the fairer cost per runtime.

### Claude Code 2.1.318, Agent SDK 0.3.318

`probes/claude/idle-resume.mjs`, on `claude-rt1`. Logs are `probes/claude/logs/idle-resume{,-prompt,-hook-none,-hook-plan}.*`. The first run held for 300 s with a stdio MCP server passed for that query only (the `codex-rt1` fixture server). A second run resumed the same session for 30 s, switched the mode while idle, and then sent one prompt. Two short runs registered an SDK `SessionStart` callback.

- A resumed session with streaming input and no prompt holds idle for the whole hold `[observed]`. Nothing arrives on the stream except the checkout's own `SessionStart:resume` hook frames (`hook_started`, `hook_response`), each carrying the session id.
- No `system/init` arrives until a turn starts `[observed]`. The first prompt's turn brings it, with the same `session_id`, the model and the mode.
- The SDK still answers without a turn `[observed]`:
  - `initializationResult()` in about 0.5 s, with `claude_code_version`;
  - `getContextUsage({detail: 'summary'})` in about 60 ms, with the session's `model` (`claude-opus-5-5`);
  - `mcpServerStatus()`.

  Neither the initialize reply nor anything else reports the permission mode. An SDK `SessionStart` callback registered in `options.hooks` was not called on resume.
- MCP servers connect with no turn `[observed]`. The passed fixture server was `connected` with its two tools within about 3 s. The operator's user-scope servers connected too, and the claude.ai connectors went from `pending` to `connected` or `needs-auth`. They stayed connected at the end of the hold.
- An idle `setPermissionMode('acceptEdits')` is confirmed in about 5 ms, and a `system/status` frame with `permissionMode: acceptEdits` follows `[observed]`. The next turn's `system/init` reports `acceptEdits`.
- An idle resume writes nothing to the transcript `[observed]`. The size and line count were unchanged through the hold; only the mtime moved, by under a second, at the resume.
- Closing input on a never-prompted resumed session ends it promptly `[observed]`: the stream ended and every process was gone within about 0.3 to 0.5 s, with no message after the close. On exit the CLI appended two bookkeeping lines to the transcript, `mode` and `cost-state`, and no message. With a prompt answered first, the close behaved the same.
- Idle memory, sampled at 5, 30, 60, 120 and 300 s `[observed]`:
  - the CLI: about 220 to 235 MB RSS, 145 to 180 MB PSS, drifting down over the hold;
  - the probe's own Node process, a stand-in for the shim: about 81 MB RSS, 47 to 53 MB PSS;
  - each MCP server is its own process: here `lore` about 10 MB PSS, `terminus` about 8 MB, the Node fixture server 14 to 20 MB.

  One prompt took the CLI to about 248 MB RSS, 172 MB PSS.

### codex-cli 0.166.0

`probes/codex/idle-resume.mjs`, on `codex-rt1`. Logs are `probes/codex/logs/idle-resume.*`. One app-server seeded the thread and exited. A second app-server sent `thread/resume` and no `turn/start`, and held for 300 s.

- `thread/resume` answered in about 0.6 s with the model, effort, approval policy and CLI version, and the thread `idle` with its one prior turn `[observed]`. This agrees with X4 and the earlier idle row.
- MCP startup is reported with no turn: `mcpServer/startupStatus/updated` for each configured server within about 0.6 s `[observed]`. `thread/status/changed` (idle), `thread/tokenUsage/updated`, `thread/goal/cleared` and `account/updated` follow. Nothing more arrived during the hold.
- An idle resume writes nothing to the rollout `[observed]`: size and mtime unchanged through the hold and after the exit.
- Closing stdin ends the app-server at once: exit code 0 in about 20 ms, every child gone with it `[observed]`.
- Idle memory, sampled at 5, 30, 60, 120 and 300 s `[observed]`:
  - the app-server: about 235 to 290 MB RSS, 165 to 215 MB PSS, peaking near a minute;
  - its MCP servers and plugins, each its own process: 5 to 28 MB PSS apiece (`lore`, `codebase-memory-mcp`, `terminus`, the Node fixture server, a computer-use plugin's Node and its REPL), about 70 MB together here.

### What this permits

An idle runtime can be held for either harness. It is started by exact id, costs no turn, and writes no message. Its MCP servers connect, and it takes a mode, model or effort change at once. Each idle runtime costs about 200 to 250 MB PSS with its MCP servers, depending on how many servers the operator configures. A handful is reasonable on `fortyfive`; twenty would be several gigabytes, which is why Start is a gesture per conversation and nothing starts on its own. Claude reports no permission mode until a turn, so mega shows the launch mode as requested until Claude's first report (Michael's choice, 2026-11-10).

## Follow-up (2026-11-11): a moved checkout and its Claude session store

Whether a Claude session resumes by exact id from a checkout's new path once the session store directory is moved to the name that path maps to. This rehearses the cutover, which moves this project's checkout and its store together. Claude Code 2.1.318, Agent SDK 0.3.318.

`probes/claude/moved-store.mjs`; the logs are `probes/claude/logs/moved-store.*`. The `claude-rt1` fixture was copied to a scratch path. Its store directory (`~/.claude/projects/` plus the fixture path with every non-alphanumeric character turned into `-`) was copied, read-only on the original, under a staging name. The copy was then renamed to the name the scratch path maps to. Session `9313f4e0-…`, from the idle-resume probe, had two replies, `SEEDED` and `RESUMED`, and every line recorded the old `cwd`. The probe's own store and checkout copies were deleted afterwards. The fixture's store was unchanged, and its transcript hashed the same before and after.

- From the new path, `listSessions` lists the session, and `getSessionMessages` returns its four messages with both replies `[observed]`.
- A resume by exact id from the new path, with streaming input and tools disallowed, reported `system/init` with the same `session_id` and the new `cwd` `[observed]`. Asked for its earlier replies, it answered `SEEDED, RESUMED, MOVED`. The history was intact through the model, not only on disk.
- The transcript grew in the moved store: 45 lines before, 65 after. The new lines record the new `cwd`, and no other store directory was created `[observed]`. The old lines keep the old `cwd`; nothing rewrote them, and nothing needed to.

So moving the store directory to the new path's name, with the service stopped and no terminal open, carries the sessions across. mega's import (`getSessionMessages` with the checkout as `dir`) and its resume by id (`--resume` in the new `cwd`) both work from the new path.

## Follow-up (2026-11-12): the environment a harness's commands run in

Whether a launch environment reaches the commands each harness runs, and how a project's environment is best resolved. This is for running each project in its own shell environment. Claude Code 2.1.322 on `PATH` and 2.1.318, mega's pinned executable; codex-cli 0.166.0; GNU bash 5.3.9; `devprj` from the tools repository.

The fixtures `claude-rt1` and `codex-rt1` each gained a scratch `.devprj` and `envprobe.sh`. The probe prints a marker variable, `GOPATH`, the first two `PATH` entries, whether a `devprj` environment is active, and where `$GOPATH/bin` sits on `PATH`, never the whole environment. `claude-rt1` gained `.claude/settings.local.json` allowing `Bash(./envprobe.sh)` and nothing else; `codex-rt1`'s configuration was not changed. Each run set `MEGA_MARKER`, a scratch `GOPATH`, and `PATH` with that Go path's bin first.

### Claude Code 2.1.322 and 2.1.318

- A command run with the Bash tool sees the launch environment: the marker, the Go path, and the Go path's bin as the first `PATH` entry `[observed]`, under `claude -p` with `haiku`, on both versions. The shell snapshot Claude sources for each command does not reorder `PATH` ahead of the launch's entries in these runs.
- A session resumed by exact id with a different environment sees the new one: a second marker and a second Go path, the bin again first `[observed]`. A runtime keeps the environment it was started with, and the next start takes whatever it is given.
- mega runs Claude through Agent SDK 0.3.318 with no `env` option, so the CLI gets the shim's own process environment, which is what mega starts the shim with `[inferred]` (SDK default).

### Claude Code 2.1.354 (2026-12-21)

In two runs of [the environment round trip](../../internal/e2e/environment_test.go) on `2f06923`, Claude's Bash tool saw the project's own `GOPATH` and its bin second on `PATH`, immediately after `~/.claude/rm-guard/<id>` `[observed]`. The same check saw the bin first on 2.1.346 earlier today. Both builds ran through Agent SDK 0.3.318. Codex 0.179.0 saw its own project's bin fifth in both runs.

### codex-cli 0.166.0

- A command sees the launch environment: the marker and the Go path pass through `[observed]`, with the default shell environment policy (the fixture sets none).
- The order of `PATH` is not kept. Codex runs each command as `/bin/bash -lc`, a login shell, inside `codex-linux-sandbox` `[observed]`. The first entry is the npm wrapper's vendored `codex-path` directory. `~/.profile` then prepends `~/bin` and `~/.local/bin` when they exist, so the Go path's bin arrived fifth `[observed]`.
- So the project's own bin is on `PATH` and the Go path is the project's. A tool the project builds can be shadowed by one of the same name in those earlier directories. `make` and `go install` use `GOPATH` and are unaffected.
- A thread resumed with a different environment (`codex exec resume`) sees the new marker and Go path `[observed]`.

### Resolving a project's environment

- An interactive bash started from a scrubbed base (`HOME`, `USER`, `LOGNAME`, `SHELL`, `LANG` and a system `PATH`) in the checkout took 0.02 to 0.03 s, and the same with `devprj` evaluated (three runs each). It prints "cannot set terminal process group" and "no job control" to stderr with no terminal; both are harmless.
- `devprj` prints "activated devprj environment: …" to stdout. A resolver must take the environment on its own channel, not from the shell's stdout.
- From a base where a `devprj` environment is already active (`_DEVPRJ_NAME` set), `devprj` prints an error to stderr and the evaluation exits 0. Nothing changes, so the refusal cannot be seen in the exit status `[observed]`.
- Deactivating first (`noprj`, then `devprj`) works, but only with the `_DEVPRJ_OLD_*` values the earlier activation exported. Resolving from a scrubbed base never carries `_DEVPRJ_*`, so the refusal cannot arise. That is the better choice, and it is also what makes a mega started from an activated terminal behave like one started from the launcher.

No harness rebuilds its environment so that the launch environment fails to reach its commands. Codex reorders `PATH` through its login shell, which mega does not control and does not change.

## Follow-up (2026-11-12): MCP server status

What each harness says of a conversation's MCP servers, and when, for the `mcp-tool-visibility` card. The probes are `probes/claude/mcp-status.mjs` and `probes/codex/mcp-status.mjs`, and their logs are under each probe's `logs/` (`mcp-status-*`). Each run starts a fresh session or an ephemeral thread, sends at most one short prompt, and never logs in, reconnects, enables or disables a server. Untrusted runs used a scratch `CLAUDE_CONFIG_DIR` or `CODEX_HOME` with an empty or probe-only configuration, so the operator's configuration was never written. `~/.claude.json`'s entry for `claude-rt1` and `~/.codex/config.toml`'s mtime were checked unchanged after the runs. The operator's own servers are counted, not named.

### Claude Code 2.1.318, Agent SDK 0.3.318

The runs:
- A fresh idle session in `claude-rt1`, which is trusted, with the `codex-rt1` fixture server passed for the query only.
- The same with a temporary `.mcp.json` in `claude-rt1` naming that server, removed afterwards.
- An untrusted scratch checkout with that `.mcp.json`, under an empty scratch config directory.

The findings:

- **`mcpServerStatus()` carries each server's tools, but not their descriptions** `[observed]`.
  - A connected server lists its tools as `{name, annotations}`. No `description` arrives, though the SDK type declares one and the fixture server sends one for each tool.
  - Other fields: `name`, `status`, `serverInfo` (`{name, version}`) and `config`, which can carry a URL. Also `transport`, `scope`, `source`, an `error` when failed, and `sessionProxied` on claude.ai connectors.
  - A server that is `pending`, `needs-auth` or `failed` has no `tools` field.
  - `system/init` lists only `{name, status, source}` per server, with the tool names flat in `tools` as `mcp__<server>__<tool>`.
- **An idle session reports from its first moment** `[observed]`.
  - The first `mcpServerStatus()`, asked about 8 ms after the query began, was answered after about 400 ms.
  - In that first answer, one user server and the passed fixture were `pending`, and two user servers were already `connected`.
  - The fixture was `connected` with its two tools by 0.5 s. The claude.ai connectors were not listed at all until about 1 s. They then appeared as `pending`, `connected` or `needs-auth`, so the list grew from 4 servers to 8.
  - Later calls answered in 0 to 4 ms. An idle session with no login at all, in a scratch config directory, reported the same way.
- **Nothing on the stream announces a change** `[observed]`. During the hold, the only messages were the checkout's own hook frames.
  - A server added with `setMcpServers` sent nothing. That server, one whose command does not exist, showed `failed` at once with an `error` and scope `dynamic`. The error text was the CLI's own internal message, not the operating system's.
  - The fixture server's process, killed with SIGKILL, stayed `connected` in `mcpServerStatus()` for the following 6 s. It was still `connected` in the next turn's `system/init`.
  - `system/init` at each turn start is the only report that comes without asking. It lists every server with its status.
- **Project servers load without trust** `[observed]`. A `.mcp.json` server appeared, scope `project`, and connected with its tools in both checkouts:
  - the trusted one, whose `enabledMcpjsonServers` is empty;
  - the untrusted scratch one, whose config recorded no entry for the checkout at all.

  An SDK session neither asks to approve a project server nor waits for trust. This agrees with the headless documentation quoted under C7, and the trusted entry was unchanged afterwards.
- **Statuses:** `connected`, `pending`, `failed`, `needs-auth` and `disabled`. Signing in is done inside an interactive `claude`, with `/mcp`.

### codex-cli 0.166.0

The runs:
- One app-server in `codex-rt1`, whose project `.codex/config.toml` defines the fixture server and which is trusted in the operator's config. It asked `mcpServerStatus/list` with no thread, then started an ephemeral thread there and listed again over 4 s.
- A second ephemeral thread in an untrusted scratch checkout whose own `.codex/config.toml` defines two servers.
- The fixture server's process was then killed.
- A second run under a scratch `CODEX_HOME` defined the fixture and a broken server at user level.

The findings:

- **The list carries tools with descriptions** `[observed]`.
  - Each server has `name`, `authStatus` (`unsupported`, `notLoggedIn`, `bearerToken`, `oAuth`, `unknown`), `runtimeStatus`, `tools` as an object keyed by name, `toolsError`, and more. Its other fields are `serverInfo`, `serverCapabilities`, `resources`, `resourceTemplates`, `httpOrigin`, `pluginId` and `toolListMeta`.
  - Each tool has `name`, `title`, `description`, `inputSchema`, `outputSchema`, `annotations` and `_meta`.
  - The order of the tools changes from one call to the next.
- **With no thread loaded, the list is the user-level servers, discovered for the asking** `[observed]`.
  - The list had their tools but `runtimeStatus: null`, even while a thread was loaded on the same app-server.
  - The project's own server was absent, though the app-server ran in that checkout.
  - With the operator's six servers a list took about 2.4 s; with the scratch home's two, about 40 ms.
- **The list is per thread** `[observed]`.
  - With the `codex-rt1` thread's id, it gave seven servers with `runtimeStatus` `connected`, including the project's fixture.
  - With the untrusted thread's id, it gave six: neither of that checkout's servers appeared.

  So project servers load only once the checkout is trusted, as the approval follow-up found. A list with a thread took 1 to 5 s with the operator's servers.
- **`mcpServer/startupStatus/updated` reports startup, per server and per thread** `[observed]`.
  - Its params are `{name, status, error, failureReason, threadId}`. The status is `starting`, then `ready` or `failed`.
  - It arrives as the thread starts. The operator's servers went from `starting` to `ready` within about 1 s, and the fixture within 25 ms.
  - The broken server's `failed` carried `error: "MCP client for \`broken\` failed to start: MCP startup failed: No such file or directory (os error 2)"`. The list's `toolsError` said `"MCP startup failed: No such file or directory (os error 2)"`, with `runtimeStatus: failed`.
- **A server that dies is not announced** `[observed]`. After the fixture's process was killed, no notification came, but the next list said `runtimeStatus: failed`, within 0.2 s, with its tools still listed.
- **`runtimeStatus`** is `notStarted`, `starting`, `connected`, `authenticationRequired`, `failed`, `cancelled` or `disabled`, or null `[schema]`. `failureReason: reauthenticationRequired` marks a startup that needs signing in again `[schema]`. Neither sign-in case was observed: no fixture server asks for it. Signing in is done with `codex mcp login <name>` in a terminal.
- **Resolving a server needs no login**: an ephemeral `thread/start` under a scratch `CODEX_HOME` with no login worked `[observed]`.

### What this permits

Both harnesses can report a conversation's servers as plain data: name, status, error, and tools. Codex also gives each tool a description; Claude 2.1.318 does not.
- **Claude.** There is no change notification, so the adapter asks `mcpServerStatus()` as the runtime starts. It asks again while any server is pending, until none is, and again whenever a turn's `system/init` reports different statuses.
- **Codex.** The adapter lists with its thread's id once the thread is loaded, and again after each burst of `mcpServer/startupStatus/updated`.
- **What neither shows.** Neither notices a server that dies quietly: Claude does not notice at all, and Codex only when asked. A list asked again at each turn start costs little and catches the Codex case.

## Follow-up (2026-11-14): harness versions other than the pinned ones

What mega, as built on 2026-11-14, does with a Claude Code and a Codex other than 2.1.318 and 0.166.0, for the harness version work.

**How it was run.** Each build ran through a scratch mega: its own port, scratch data and XDG directories, and a scratch config file naming the build. The fixture was `claude-rt1` or `codex-rt1`. A scratch driver made the e2e round trips' calls over the HTTP API, logged in as the operator with his real configuration. The scripts and every run's output are under `/tmp/mega-harness-spike/`; the journal of 2026-11-14 is the running log.
- **The configuration was backed up first,** to `~/Sandbox/harness-config-backup-2026-11-14/`, with the 2.1.318 build. No credential, transcript or session store was copied.
- **Why not the e2e tests themselves.** They cannot switch Claude's updater off: a project's environment starts from `environ.Base`, which passes a fixed list of names, so a variable in the test's own environment never reaches Claude. Each Claude project instead had a local override activation setting `DISABLE_AUTOUPDATER=1` (and, from 2.1.322 on, `DISABLE_UPDATES=1`).
- **The fetched Codex builds ran in a scratch `CODEX_HOME`,** shared by all of them. It held copies of the operator's configuration files and a symbolic link to his `auth.json`, never copied or read. Nothing ran Codex until the project's resolved environment was seen to set `CODEX_HOME`.
- **Proof that nothing installed changed.** Before and after every run, the spike recorded Claude's `versions/` listing and where `claude` points, and the real `~/.codex` by name, size and time. None changed.

### Claude Code 2.1.325, 2.1.322, 2.1.321, 2.1.319 and 2.1.318, Agent SDK 0.3.318

The builds already installed by the operator's own updater, newest first, with 2.1.318 as the control, all through the shim's pinned SDK.

- **Every build passed every step** `[observed]`. The steps were:
  - the model list: 14 models, at the build's version;
  - a launch and a marker turn;
  - an approval for Bash `sleep 3`, from the fixture's `ask` rule;
  - an interrupt with an approval pending, ending the turn `interrupted` and the request `aborted`;
  - a live switch to plan and back, each confirmed;
  - MCP status, with the same counts at every build;
  - a release, a start without a prompt and two exact-id resumes, all on the same session.

  No turn's record reported a difference between what was asked and what ran.
- **Nothing notices the mismatch** `[observed]`. Neither the SDK nor the shim said anything about a Claude Code newer than the SDK's own 2.1.318. The only warning in mega's log, at every build including 2.1.318, was the model list taking about 1.3 s.
- **How a build reports its version** `[observed]`:
  - `--version` prints "2.1.325 (Claude Code)" in about 10 ms;
  - the model list carries the version without a session;
  - a launch's started facts carry it, from `system/init` or from the idle launch's `ready`.

  The SDK's documentation ties feature availability to "the SDK release with the same patch number or later". It states no range for an SDK driving a newer Claude Code `[docs]`.
- **`claude.executable: claude`, the bare name, works** `[observed]`. mega's check found `claude` on the shell's `PATH` as the link itself, `~/.local/bin/claude`. The SDK ran the link, so the session was the link's target at launch, 2.1.325, and all steps passed. With the bare name, each launch takes the build the updater last linked, and a running runtime keeps the build it started with.
- **The updater's retention, by its documentation** `[docs]`: "Besides the version the launcher points to and any version a session on the same machine is running, it keeps the two newest versions and deletes the rest". When it deletes is not documented. `DISABLE_AUTOUPDATER` "only stops the background check"; `DISABLE_UPDATES` blocks every update path. Neither is said to stop the cleanup.
- **Retention as observed** `[observed]`. The five builds were all still installed after a cleanup at 17:24Z on 2026-11-14, though no running process used 2.1.319 or 2.1.321. So the documented rule was not borne out at that cleanup, unless sessions were running them then. 2.1.318 was in use by the operator's own mega's twelve processes. By the documented rule, a versioned `claude.executable` naming an old build survives only while a session runs it.
- **Builds read each other's sessions** `[observed]`.
  - **Already in real use:** two fixture sessions from 2026-11-09 interleave entries from 2.1.318 with 2.1.319 or 2.1.321, from terminal handoffs, and 2.1.318 answered after the newer build had written.
  - **On purpose:** one session created by 2.1.325 was resumed in turn by 2.1.318, 2.1.325, 2.1.322, 2.1.321, 2.1.319 and 2.1.325. Each resume kept the same session, recalled every earlier build's words, and imported nothing. Each line of the session file carries its writer's `version`.
- **`migrationVersion` in `~/.claude.json` is lowered by the older builds** `[observed]`.
  - **2.1.318 and 2.1.319 set it to 14** at their start.
  - **2.1.321, 2.1.322 and 2.1.325 set it to 15,** or leave it at 15.
  - **So the migration numbered 15 arrived with 2.1.320 or 2.1.321.** Each start of an older build lowers the number, and the next start of a newer one runs migration 15 again.
  - **In daily use:** the operator's mega has run 2.1.318 beside his terminal's newer builds all week, so the number has been moving daily. Nothing observed broke, and what migration 15 does was not looked into.
- **What else changed in the shared configuration** `[observed]`.
  - In `~/.claude.json`, only the feature-flag and model-option caches. Nothing in the fixture's own entry, in `settings.json` or in the plugin files.
  - Claude made backups of `~/.claude.json` in `~/.claude/backups/`, one per start during the cross-build resumes, five in all. They are whole copies, with the account identifiers and prompt text the file holds. About 25 minutes after the last run, at 22:40 local, the folder was empty again. Nothing in the spike touched it, and no spike process was running Claude then, so Claude removes them itself.
- **Unrelated to versions, seen at every build** `[observed]`. After an interrupt and a release, the next exact-id resume imports one native assistant message, "No response requested.". It is Claude's own transcript entry for the interrupted turn.

### codex-cli 0.169.0, 0.167.2 and 0.163.0, and 0.166.0

Fetched from OpenAI's GitHub releases into scratch. The control is the operator's own npm 0.166.0, run first and last.

- **A lone binary is not a working Codex at 0.169.0** `[observed]`.
  - **The lone binary** (`codex-x86_64-unknown-linux-musl.tar.gz`) listed models and answered a turn. But its shell tool failed inside the turn: the model replied "Couldn't run the command: the execution tool's host executable was not found", and the turn ended `success`. Nothing at the protocol level said so.
  - **The package** (`codex-package-x86_64-unknown-linux-musl.tar.gz`) is laid out exactly as npm's `vendor/<target>/`:
    - `bin/codex` and `bin/codex-code-mode-host`, and from 0.167.2 `bin/codex-exec-server`;
    - `codex-path/rg`;
    - `codex-resources/`, with `bwrap` and a voice host;
    - a manifest, `codex-package.json`, at `layoutVersion` 1, naming `entrypoint`, `execServer` (from 0.167.2), `resourcesDir` and `pathDir`.

    It does not name `codex-code-mode-host`.
- **From its package, every build passed every step** `[observed]`. That is 0.169.0, 0.167.2 and 0.163.0, and 0.166.0 before and after them. The steps were:
  - the model list: 8 models, at the build's version;
  - a launch and a marker turn;
  - the shell approval for exactly the expected command, written after Allow;
  - an interrupt with an approval pending, aborted with nothing written;
  - the MCP approval for the fixture's `echo`, not run before Allow and run after;
  - MCP status;
  - a release, a start without a prompt (`thread/resume`) and two exact-id resumes that remembered the whole thread;
  - discovery (`thread/list`) and adoption with history (`thread/read`) from a second mega.

  No turn's record reported a difference.
- **How a build reports its version** `[observed]`: `--version` prints "codex-cli 0.169.0" in about 10 ms. The app-server's `initialize` user agent carries it, as the adapter already reads.
- **What the builds did to the store they share** `[observed]`.
  - **No database was migrated or renamed** by any build, older or newer: `state_5` at 62, `thread_history_1` at 8, the rest at 2.
  - **The copied configuration files were not rewritten:** `config.toml`, the second config, `version.json` and the migration markers stayed byte for byte. Only `models_cache.json`, a cache, was rewritten at every run.
  - **0.163.0 read** the threads and databases newer builds had written, and 0.166.0 read everything at the end.
- **A `CODEX_HOME` under `/tmp`** makes Codex print "Refusing to create helper binaries under temporary dir" and proceed without its `PATH` aliases `[observed]`. No round trip here used them.

### What this permits

- **A tested range.** Claude Code 2.1.318 to 2.1.325 with Agent SDK 0.3.318, and codex-cli 0.163.0 to 0.169.0 as a whole package, each with every call mega makes `[observed]`. Nothing outside those was run.
- **What breaks outside it, as seen:**
  - **Claude:** none of the installed builds broke. The failure in daily use is a versioned `claude.executable` whose build has been pruned.
  - **Codex:** a lone binary without its helper programs breaks the shell tool silently.
- **How early mega can know.** Both harnesses report their version in about 10 ms with `--version`, cheap enough for the start-up check and for every launch. Both also report it at launch, as they do today.
- **Sharing the store across versions.** Neither harness's store is left unreadable by a nearby older build. Claude's `migrationVersion` moving down and back is the one rewrite seen.

## Follow-up (2026-11-15): Claude's bookkeeping after an interrupted turn

For the fix of 2026-11-15 to what an interrupted turn imports: how Claude Code marks the "No response requested." it writes after an interrupted turn, so mega can map it by a mark rather than by its sentence.

**How it was read.** The fixture `claude-rt1`'s own sessions, written during the version spike, were read two ways: the transcript files under `~/.claude/projects/`, and through the shim's `messages` command, which is the SDK's history reader and what an import reads. Across every local transcript, only the flags of messages written by no model were tallied, never their text beyond Claude's own fixed sentences.

**The mark** `[observed]`, at Claude Code 2.1.318, 2.1.319, 2.1.321, 2.1.322 and 2.1.325, Agent SDK 0.3.318:
- **What it is.** An `assistant` message whose `message.model` is `<synthetic>`, with `stop_reason` `stop_sequence`, an empty `stop_sequence`, and zero usage. Its one text block is "No response requested.".
- **Where it sits.** It follows the user message "[Request interrupted by user for tool use]" and the rejected tool result for the interrupted call. It is in the transcript only; the live stream never delivers it.
- **When it is written** (2.1.325, observed by the e2e round trip on 2026-11-15). It is written when the next prompt reaches a run that resumed the session, just before that prompt. Nothing else wrote it:
  - a prompt in the same run that was interrupted;
  - five idle seconds before the release;
  - a live switch to plan and back;
  - a resume with no prompt.

  So an import meets it only after a later resumed turn, as the spike's exact-id resume did.
- **The transcript's top-level flags.** `isApiErrorMessage: false`, and no `error`.
- **Through the history reader** the `message` comes whole, `model` included, but the top-level `isApiErrorMessage` and `error` are dropped.

**The other message written by no model** `[observed]`: an API error, such as "Login reached its time limit · Please run /login", at 2.1.318 and 2.1.319.
- **How it is marked.** It has the same `message` fields, `model` `<synthetic>` included. At the top level it has `isApiErrorMessage: true` and `error: "authentication_failed"`, and the live stream delivers it with `error`.
- **Through the history reader** the two are told apart only by their text.

**The 7 interrupted turns in the fixture's sessions,** one per spike run, each wrote exactly one such message. Across every local transcript, 9 were found, and 2 API errors.

**What this permits.** Through the SDK alone, the two kinds cannot be told apart on import. Reading the transcript's own `isApiErrorMessage` by uuid can. A `<synthetic>` message the transcript marks `isApiErrorMessage: false` is Claude's bookkeeping, not speech, and can be mapped as a native event. An API error stays a reply, live or read back. The shim's `messages` read it back this way on a real run of 2.1.325 on 2026-11-15.

## Follow-up (2026-11-15): the versions probe, run against the installed builds

`probes/versions/` was run once each against what is installed, through a scratch mega on the disposable fixtures, with the operator's own logins and nothing installed or changed.

**Claude Code 2.1.325** `[observed]`, the bare name `claude`, which resolves to `~/.local/bin/claude` and from there to `versions/2.1.325`. Agent SDK 0.3.318, run with `DISABLE_AUTOUPDATER=1 DISABLE_UPDATES=1`. All 50 steps passed in 29 s:
- **Before the first turn:** mega's start-up check found it tested. The model list had 14 models at 2.1.325, in 1.0 s, and a new conversation copied `opus` at `xhigh` in `default`.
- **The turns:**
  - the marker turn, on `claude-opus-5-5`;
  - an approval for `sleep 3`, asserted and then allowed;
  - an interrupt with a second approval pending, which ended the turn `interrupted` and the request `aborted`;
  - plan and back, each confirmed.
- **MCP status:** 7 servers, 4 connected and 3 needing sign-in.
- **Release and resumes:** a start without a prompt on the same session, reporting 2.1.325 and importing nothing; then a prompt, a release, and an exact-id resume that recalled every marker.
- **The one import** was Claude's "No response requested.", now a native event, "assistant/synthetic", not a reply (the follow-up above).
- **The rest:** no turn's line differed, across 5 turns, and the installed builds and the `claude` link were unchanged. The versions folder now holds 2.1.321, 2.1.322 and 2.1.325; 2.1.318 and 2.1.319 were pruned after the spike.

**codex-cli 0.166.0** `[observed]`, the `codex` on `PATH`: npm's `codex.js`, whose platform package has `codex-package.json`, `bin/codex` and `bin/codex-code-mode-host` and names no exec server. It ran in a scratch `CODEX_HOME` holding copies of the configuration and a link to `auth.json`. All 59 steps passed, and the 9 steps of a second mega's discovery and adoption:
- **Before the first turn:**
  - the helper check passed and the start-up check found the build tested;
  - the guard saw the override set `CODEX_HOME`;
  - the model list had 8 models in 5.3 s, and a new conversation copied `gpt-6-astra` at `high`.
- **The turns:**
  - the marker turn;
  - a write outside the checkout, asserted, written only after Allow;
  - an interrupted second write that wrote nothing;
  - the MCP approval for `fixture/echo`, not run before Allow and run after.
- **MCP status:** 6 servers connected.
- **Release and resumes:** a start without a prompt imported nothing, and the exact-id resume imported nothing.
- **Turn lines:** none differed, across 6 turns.
- **Discovery and adoption:** the second mega listed the thread and adopted it, importing 16 messages.
- **The real `~/.codex`** was unchanged.
- **One probe fix.** Under a scratch `CODEX_HOME` in a temporary directory, `codex --version` first prints a warning that it will not create its PATH aliases. The runner now takes the `codex-cli` line.

## Follow-up (2026-11-16): pi 1.5.2

For the pi adapter: everything in the pi section above was observed at pi 1.1.0, and the installed pi is now 1.5.2 (`@earendil-works/pi-coding-agent`, `~/local/node/bin/pi`). The probes were rerun against it, and the open points answered from the documents 1.5.2 ships (`docs/` beside the package) and, where they are silent, its `dist/` source. `[observed]` is a run on this machine on 2026-11-16, `[docs]` the shipped documents, `[source]` the shipped code.

**How it was run.** `probes/pi/rerun.sh` reran P1 to P4, R1 to R4 and P7 in the fixture `pi-rt1`.
- **The model** was Michael's own default, as pi's settings name it: `qwen3.8-27b` from the custom provider `ollama`, an OpenAI-compatible server on his host `eleven`. No `--model` was passed.
- **The fixture's trust.** No `--approve` was passed. The fixture is in `~/.pi/agent/trust.json` from Michael's terminal visit at 1.1.0 (P5), and pi honoured that saved decision in RPC mode: the fixture's extension loaded and raised its dialogs `[observed]`.
- **Two more probes,** `probes/pi/inspect.mjs` (state, models, thinking levels, commands and MCP, with no model turn) and `probes/pi/close-with-dialog.mjs`, are committed beside it.
- **Nothing written.** No setting, trust decision or credential was written. `auth.json` and `models-store.json` were never opened. `models.json` was read with its key values left out, and `trust.json` by its paths only.

**What held, unchanged from 1.1.0** `[observed]`:
- **P1 to P4.** The marker, a `cat`, the `ask_user` select and the extension's approval select for `sleep 3`, answered after 4 s, all passed. The session reopened by exact id recited all seven markers, and its approval fired again.
- **Turn signals.** The `prompt` response with `disposition: "started"` is acceptance only, `agent_settled {aborted}` ends the turn, `message_end.message.stopReason` is `stop`, `toolUse` or `aborted`, and `tool_execution_start` still comes before the extension's dialog.
- **R1, an abort during a running command:** settled `aborted: true` at once, the command was killed, and the next turn answered. The `abort` response now arrives just after `agent_settled`.
- **R2, an abort while a dialog is pending:** unanswered for 31 s, until the dialog was answered. The late answer released it, the turn settled `aborted: true`, the gated command did not run (`tool_execution_end isError`), and the next turn answered. The source shows why: a pending dialog resolves on `abort` only if the extension passed a `signal`, which the fixture's does not `[source]`.
- **R3, a dialog never answered:** the run blocked.
- **R4, the owner SIGKILLed with the approval pending:** a resume by exact id answered with the markers.
- **P7, two processes on one session id:** no lock and no error. Both appended to one file, which branches at A's second prompt. pi 1.5.2 still locks only `auth.json`, `settings.json`, `trust.json`, `models-store.json` and MCP OAuth, never a session file `[source]`.
- **The local model** answered every marker exactly, usually within two seconds a turn.
- **R1 and R4 rerun without the gate, the same day.** The rerun's first R1 and R4 allowed the fixture's gate, since their commands say `time.sleep`, so that the abort and the owner kill could be reached. They now run `timeout 45 tail -f /dev/null` and `timeout 30 tail -f /dev/null` (`scenarios/*-ungated.json`), which the gate does not ask about, and the probe answers only dialogs a scenario names with `--expect`. Both results held with no dialog: the abort settled `aborted: true` and the next turn answered, and the resume after the owner kill recited the markers `[observed]`.

**What changed** `[observed]`:
- **A pending dialog now holds pi open when its input closes.** At 1.1.0, closing stdin with a dialog pending exited within about 40 ms (R3). At 1.5.2 (`close-with-dialog.mjs`), with the fixture's approval select pending and never answered:
  - closing stdin left pi running for 30 s;
  - a first SIGTERM left it running for 30 s more;
  - a second SIGTERM ended it at once, exit 143.

  An `abort` sent first made no difference. In R3, where the probe sent a single SIGTERM, pi exited 8 minutes 20 seconds later. The changelog's 1.5.1 entry explains it: "Once a shutdown has started, a stdin EOF or a single signal no longer interrupts it; a second signal still exits at once" `[docs]`. So with a dialog pending, nothing but an answer, a cancel or a second signal ends the run.
- **MCP.** pi 1.5.2 has MCP built in. It starts the servers in `~/.pi/agent/mcp.json` (and in a trusted project's `.pi/mcp.json`) when a session starts, unless `--no-mcp` `[docs]`. Michael's three, grimoire, mercurius and terminus, all connected, as `codemode` tools. pi reports their state only as free text: the `/mcp` command, sent as a prompt over RPC, is handled without a turn and answered by a `notify` dialog reading "grimoire: connected, 11 tools (codemode)…". There is no structured MCP status in the protocol `[observed]`. MCP tools appear in events as `mcp__<server>__<tool>` `[docs]`. Unlike 1.1.0, no MCP warning arrived at start-up.
- **A `system` message entry** is written to the session file before each user message `[observed]`. An import skips it.
- **A missing working directory** now makes `--session` exit with an error outside the terminal (1.5.2 changelog) `[docs]`.
- **`--session <id>` may prompt.** It looks in the project first, then matches a prefix, then searches every project; a match in another project prompts `[y/N]` on stdin before RPC starts, which would swallow a client's first frame `[source]`. A client passes the session file's path instead.

**The card's open points**:
- **Models.** `get_available_models` lists the models whose provider has credentials, each `{provider, id, reasoning, …}`, here 8 `openai-codex` models and `ollama/qwen3.8-27b` `[observed]`. A model is `provider` plus `id`. It is set with `--model provider/id`, or `set_model {provider, modelId}` over RPC, which appends a `model_change` entry and does not write the settings `[source]`. It is reported in `get_state.model` and on each assistant message's `provider` and `model`; no event announces a change `[docs]`.
- **The copy.** A new session takes `defaultProvider` and `defaultModel` from `settings.json` (`ollama`, `qwen3.8-27b`) `[observed]`. Those are what a conversation copies.
- **Thinking levels.** The levels are `off, minimal, low, medium, high, xhigh, max`, and depend on the model: `get_available_thinking_levels` answered `["off"]` for `qwen3.8-27b`, which has no reasoning. Michael's `defaultThinkingLevel: "medium"` is therefore clamped, and `get_state.thinkingLevel` reads `off` `[observed]`. A level is set with `--thinking`, or `set_thinking_level` over RPC, which clamps silently and still answers success, and is reported in `get_state` and the `thinking_level_changed` event `[docs]` `[source]`. So the concrete request for this model is `off`, as pi reports it, not the setting.
- **`@path`.** RPC does not attach a file. `@file` is a CLI-argument feature, refused in RPC mode, and `@path` in a prompt's text reaches the model as text `[docs]` `[source]`. The harness table marks pi as not attaching mentions, as Codex is.
- **The version.** `pi --version` prints the bare version, `1.5.2` `[observed]`. RPC carries none: no start-up frame, and nothing in `get_state` `[docs]`.
- **Which chain is the conversation.** No entry marks the current leaf. pi takes the last entry in the file and walks `parentId` back to the root `[source]`, so an import follows the same rule. A file two writers branched (P7) reopens on whichever wrote last.
- **Finding pi.** The `pi` on `PATH` is npm's link to `dist/bundle/cli.js`, whose first line is `#!/usr/bin/env node`; it needs Node 22.19 or later `[docs]`. The adapter runs it through `harness.Program`, as it does Codex's `codex.js`. `PI_CODING_AGENT_DIR` moves `~/.pi/agent`, and `PI_CODING_AGENT_SESSION_DIR` the sessions `[docs]`.
- **Sessions.** Format version 3 is unchanged. The files are in `~/.pi/agent/sessions/--<cwd, / replaced by ->--/<time>_<id>.jsonl` `[observed]`, and a file is written only once the first prompt arrives. The protocol still lists no sessions, so discovery is a directory scan `[docs]`.
- **Trust.** `trust.json` maps directories to `true` or `false`. A saved decision is honoured in RPC; with none, `defaultProjectTrust: "ask"` means untrusted, without a prompt and without writing `[docs]`. An untrusted project loses its extensions, settings, MCP file, skills, prompts and themes; `AGENTS.md` still loads. RPC reports no trust state. mega can read `trust.json` to say so, without writing it.

**pi's configuration, for a snapshot's include list** (`~/.pi/agent`, or `PI_CODING_AGENT_DIR`) `[docs]`:
- **Configuration:** `settings.json`, `models.json`, `mcp.json`, `keybindings.json`, `AGENTS.md`, `AGENTS.override.md`, `CLAUDE.md`, `SYSTEM.md`, `APPEND_SYSTEM.md`, and the `extensions/`, `skills/`, `prompts/` and `themes/` folders. `models.json` and `mcp.json` may hold secrets, an API key or a server's `env`: Michael's `models.json` names an API key for his provider.
- **Credentials:** `auth.json`, and `mcp-auth.json` (MCP OAuth tokens).
- **Trust state:** `trust.json`.
- **Caches, logs and installed packages:** `models-store.json`, `mcp-cache.json` and `mcp-onboarding.json` (undocumented, likely a third-party MCP adapter's), `mcp.log`, `pi-debug.log`, `npm/`, `bin/`, `tools/`, `tmp/`.
- **Session data:** `sessions/`.
- **Not pi's:** `~/.pi/context-mode/`.

## Follow-up (2026-11-16): a path outside the checkout

What each harness does with a file named outside its checkout, in the forms the reply box's path search could insert for a directory the operator names, such as `~/Sandbox`. It also records what each asks before reading there. The file was `note.txt` in a scratch folder beside the fixtures, `roundhouse-fixtures/outside-spike/`, with a second named `spaced note.txt`. Each held a unique token, and the folder was removed afterwards. The path was written as `~/Repos/q/research/roundhouse-fixtures/outside-spike/…` (the `~` form) or `/home/michael/Repos/q/research/roundhouse-fixtures/outside-spike/…` (absolute).

### Claude Code 2.1.325, Agent SDK 0.3.318

`probes/claude/mention.mjs`, with its new `--path` and `--mention`, on `claude-rt1`. As in the 2026-11-10 follow-up, `Read`, `Bash`, `Glob`, `Grep`, `Agent` and `Task` were disallowed and every permission request was denied and recorded. Logs are `probes/claude/logs/outside-*`.

- **`@~/…/note.txt` and `@/…/note.txt` both attached** `[observed]`. The reply was the token with no tool call, as for a path inside the checkout.
- **Quoted, both attached too:** `@"~/…"` and `@"/…"`.
- **A name with spaces attaches only quoted** `[observed]`. `@"~/…/spaced note.txt"` and `@"/…/spaced note.txt"` attached; the bare `@~/…/spaced note.txt` and the backslash-escaped absolute form replied `NOT-ATTACHED`, as inside the checkout.
- **The control,** the absolute path with no `@`, replied `NOT-ATTACHED` `[observed]`.
- **What Claude asks.** An `@` mention attached the outside file with no permission request, from `claude-rt1` and from a fresh checkout with no project settings alike (`outside-mention-fresh`): naming the file is the operator's own act. Its own `Read` of the same file, with `--allow-read` and a prompt asking it to use the tool:
  - **from `claude-rt1`,** it ran with no request, since the fixture's project settings allow `Read` (`outside-read-{abs,tilde}`);
  - **from a fresh checkout,** it asked `Read` for the file's absolute path, and the denial ended it `NOT-READ` (`outside-read-fresh`), so a read outside the checkout asks under the operator's settings unless a rule allows it.

### codex-cli 0.166.0

`probes/codex/outside.mjs`, new, on `codex-rt1`: one thread with four turns, each asking for a file's exact contents, every approval declined and recorded. The thread started with approval policy `on-request` and a `workspaceWrite` sandbox. The log is `probes/codex/logs/outside.jsonl`.

- **`~/…/note.txt` and the absolute path were both read** `[observed]`. In both, the agent ran `cat` on the absolute path, so it expanded the `~` itself.
- **The spaced name, in either form,** was read with the absolute path single-quoted by the agent `[observed]`.
- **What Codex asks:** nothing. No approval was requested for any of the four reads `[observed]`: the workspace-write sandbox reads anywhere, and `cat` needed no approval under `on-request`.

### pi 1.5.2, `ollama/qwen3.8-27b`

`probes/pi/probe.mjs`, with the new `scenarios/outside.json` (the four prompts), on `pi-rt1` in a new session. The log is `probes/pi/logs/v1.5.2/outside.jsonl`.

- **Every form was read** `[observed]`. In each turn the agent called pi's `read` tool with the path exactly as the prompt wrote it, `~` or absolute, spaces and all, and replied with the token.
- **pi expands `~` itself:** its `read`, `edit` and the other file tools resolve a path through `resolveToCwd`, which expands `~`, keeps an absolute path, and strips a leading `@` `[source]` (`dist/core/tools/path-utils.js`).
- **What pi asks:** nothing `[observed]`. No dialog was raised: pi has no permission model, and the fixture's extension asks only before a `bash` command containing `sleep`.

### Consequence

The path search inserts, for a path under a directory the operator named:
- **for Claude,** `@~/…`, as the list shows it, quoted when it holds whitespace (`@"~/Sandbox/a b.png"`), which Claude's own CLI attaches, outside the checkout as inside it;
- **for Codex and pi,** the bare absolute path. Both agents handled `~` here, but in Codex it is the model that expands it, so an absolute path does not depend on the model quoting `~` correctly in a shell. pi's tools would take either.

Mega changes nothing about what a harness asks. A Claude mention attaches without asking, as the operator's own naming of the file. A read by the agent's own tools asks, or not, as the harness and the operator's settings say.

## Observation (2026-11-18): a model switch echoes a user message outside any turn

Claude Code 2.1.327, Agent SDK 0.3.318, seen in an operator conversation through mega; no probe was run.
- After an idle runtime's model was switched (the shim's `set_model`, to `fable`), the live stream delivered one top-level user message and nothing more `[observed]`:
  - `isReplay: true`, a `uuid`, a `timestamp`, `parent_tool_use_id: null`;
  - string content `<local-command-stdout>Set model to `fable (claude-fable-5-2)`</local-command-stdout>`.
- No `system/init`, assistant message or `result` followed it; the CLI stayed idle `[observed]`. An interrupt sent afterwards produced no frame `[observed]`.
- The session's transcript holds no such message, so a history import never meets it `[observed]`.
- The SDK types it as `SDKUserMessageReplay`, a user message with `isReplay: true` `[docs: sdk.d.ts]`.
- The CLI writes the flag into its stream-json; the SDK's query path passes it through and never sets it `[source]`. The 2.1.327 binary builds this message with a fresh `uuid` and a `timestamp`, which is the shape seen.
- The CLI also echoes each prompt back with `isReplay` and the prompt's own `uuid`, but only when the `replayUserMessages` option is set `[source]`. The shim does not set it, so any `isReplay` message on its stream is Claude's own echo, never a prompt `[inference]`. Turning that option on would bring every prompt back marked this way.
- Which version began sending it is not known. The model follow-up (2026-11-10, Claude Code 2.1.318) does not mention it, and its logs are not in the repository to check.

## Follow-up (2026-11-19): a model switch on an idle runtime, probed

The probe in `probes/versions/` and the e2e round trips gained an idle model switch. A runtime is started with no prompt, its model is switched while no turn is open, and then a prompt runs. Each run was against the disposable fixtures on `fortyfive`.

### Claude Code 2.1.322, 2.1.325 and 2.1.326, Agent SDK 0.3.318

- **The echo is not new in 2.1.327.** Each of the three builds answered the switch (`claude-opus-5-5` to `sonnet`, at `low`) with one top-level user message on the live stream `[observed]`:
  - `isReplay: true`;
  - content `<local-command-stdout>Set model to `sonnet (claude-sonnet-5-5)`</local-command-stdout>`;
  - nothing after it.
  
  2.1.322 is the oldest build installed. The tested range has held builds that send it since at least 2.1.322, and no round trip switched the model of an idle runtime until now.
- **Mapped as pull request 3 does,** it is a native event, `user/replay`. The conversation stayed idle for five seconds: no turn, no attention of a running one. The next prompt's turn asked for `sonnet` and ran on `claude-sonnet-5-5` `[observed]`.
- **Without that rule, on 2.1.326,** the e2e round trip records the echo as a `user` event. The conversation shows `running` with a turn open, and the next prompt is refused with "a turn is in progress" `[observed]`. That is the bug pull request 3 reported, on the build Michael had installed.
- **The transcript, on 2.1.326,** holds three records for the switch `[observed]`:
  - a `<local-command-caveat>` message marked `isMeta`;
  - the command, `<command-name>/model</command-name> <command-message>model</command-message> <command-args>sonnet</command-args>`, under its own `uuid`, never sent live;
  - the output, `<local-command-stdout>…`, under the live echo's `uuid` but without `isReplay`.
  
  The 2026-11-18 observation of 2.1.327 says its transcript held no such message. Whether 2.1.327 differs here, or that look missed it, is not known `[inference]`.
- **The resume.** An exact-id resume after the switch imported the command record as a `user` event, shown as a prompt from outside mega, on 2.1.325 and 2.1.326 `[observed]`. The output record shares the echo's `uuid`, so it was already held and was not imported.
  - **Prompts and records differ in their fields** `[observed]`, on 2.1.322, 2.1.325 and 2.1.326 alike. Every prompt in the transcript carries `promptSource` (`"sdk"` for mega's), `turnOrigin`, `turnPosition` and `permissionMode`. The caveat, the command record and its output carry none of them.
  - **The SDK's reader drops those fields** from what it gives back, `promptSource` among them, so history cannot tell a prompt from a record by them `[source: sdk.mjs, Agent SDK 0.3.318]`. It marks the records itself first. A caveat, then the command record and its output, with no `promptSource`, are given back with `isCompletedLocalCommand: true` `[source]`. The `/model` record imported on 2.1.326 carried it `[observed]`.
  - **mega now maps** a top-level user message marked `isCompletedLocalCommand` to a native event, `user/local-command`, keeping its `uuid`. The mark alone decides it: an unmarked prompt stays a prompt whatever its text.
  - With that rule, all three builds passed every step of the probe, 58 each.
- **Tested range.** Claude Code 2.1.326 was added: 2.1.318 to 2.1.326.

### codex-cli 0.166.0

- **An idle switch is stored for the next prompt** (`next_prompt`). The adapter sends the model with the next `turn/start`, and nothing reaches the stream at the switch `[observed]`.
- **The next turn asked for and ran on the new model,** `gpt-6-astra` to `gpt-6-luna` at `low` `[observed]`.
- **The probe:** 67 steps, all passed; the real `~/.codex` unchanged. 0.166.0 was already in the range.

### pi 1.5.2

- **pi applies an idle switch at once** (RPC `set_model`, then `set_thinking_level`). The adapter reports the model it reads back with `get_state` `[observed]`.
- **No message reaches the stream,** and no turn opens `[observed]`.
- **The next turn ran on the new model,** `ollama/qwen3.8-27b` to `openai-codex/gpt-6-luna` at `low` `[observed]`. Since the default model is the operator's local one, the round trip switches to a hosted one.
- **This is an e2e round trip, not a probe run:** pi has no versions probe.

## Follow-up (2026-11-26): listing a whole checkout

Mega's discovery used to cut Codex and pi at the 50 newest sessions in a checkout. Before the cut was removed, this follow-up checked whether each harness can list a whole checkout. Nothing was written to a harness's store. The Codex fixture checkout `codex-rt1` and the Claude fixture checkout `claude-rt1` were read in place. Only ids, times and counts were recorded, never a prompt.

### Claude Code, Agent SDK 0.3.318

- **`listSessions({ dir })` with no `limit` returned every session** `[observed]`. The shim's `list` gave 436 rows for `claude-rt1`, in 661 ms, and the checkout's folder in `~/.claude/projects` holds 436 session files, the same ids.
- **The SDK's types give `limit` and `offset` as optional, with no default** `[docs]`. The bundle itself was not read.

### codex-cli 0.166.0

`probes/codex/probe.mjs pages --cwd DIR --limit N [--sort-key K] [--direction asc|desc]` follows `thread/list`'s `nextCursor` to the end. It names any thread the paged read missed against the same list read in pages of 100. Rerun it when Codex is upgraded.

- **`thread/list` pages.** A page smaller than the checkout comes back with a `nextCursor`, and following it reaches the end, where `nextCursor` is null `[observed]`.
- **A page holds at most 100 threads,** whatever `limit` asks for. A `limit` of 1000 returned 100 and a cursor `[observed]`. So no single call lists a checkout past 100.
- **The whole list.** `codex-rt1` lists 344 threads, which matches the interactive rollouts on disk for it, 342 `vscode` and 2 `cli`. One `exec` rollout is left out by `thread/list`'s default `sourceKinds`, the interactive ones `[observed]`. In pages of 50 or 100 the list took 1.0 to 1.3 s after `initialize`.
- **Under `created_at`, the default, the cursor skips threads that share a second** `[observed]`. When a page ends partway through threads created in the same second, the next page starts after that second, and the rest of them are never listed.
  - The fixture has one such group of five.
  - Newest first, pages of 1, 2 and 3 listed 340, 341 and 340 of the 344. Every missing thread was from that group.
  - Ascending order, pages of 2, listed 340 and skipped the same way.
  - Pages of 50 and 100 missed nothing only because no page boundary fell inside the group.
  - The cursor's text is a whole-second time, such as `2026-11-25T21:05:37Z`.
  - The schema says `backwardsCursor`, the cursor for reversing direction, is anchored so that same-second threads are not skipped. It promises nothing of the kind for `nextCursor` `[docs]`.
- **Under `updated_at`, nothing was missed** `[observed]`. Pages of 1, 2 and 3 each listed 344 of the 344, across the fixture's one tie of two threads updated in the same second, with a page boundary inside it. The cursor's text carries milliseconds, such as `2026-11-26T02:05:44.478Z`, which is probably why. No thread id appears in either cursor. **This is observed, not promised by Codex.** Two threads updated in the same millisecond could still be split, and one tie of two is all the fixture had.
- **What mega does with it.** Discovery pages by `updated_at`, 100 a page, to the end, and drops a thread id it has already listed. A thread updated while the list is read can move between pages and be missed once, and reopening the dialog reads the list again. Only discovery's one-minute deadline bounds the read.

### pi 1.5.2

- **Discovery is a scan of the checkout's session folder,** since the protocol lists no sessions `[docs]`. Every file in it was already read before the cut, so removing the cut reads nothing more. One pi checkout on this machine held 183 session files on 2026-11-26, as counted by the planning agent.

## Observation (2026-11-27): pi 1.6.1 sets its process title

Seen in the `make e2e` run for the card `the-tested-ranges-reach-the-builds-in-use`, on pi 1.6.1, against `pi-rt1`.

- **pi 1.6.1 sets its process title to `pi`, which replaces its arguments in `/proc`** `[observed]`. `/proc/<pid>/cmdline` for a pi started as `node …/cli.js --mode rpc --session-id <id>` reads `pi`, padded with spaces, with no session id, mode or path. pi 1.5.2 kept its arguments there. The release round trip's check, that no process names the session once pi is released, rested on that, and passes without proving anything on 1.6.1. The R4 round trip as first written looked for pi by its session id and found no process. The process's `comm` reads `pi` too.
- **What it changes for mega: nothing in the product.** mega's own check for what a runtime left running, `harness.GroupSurvivors`, reads each process's group from `/proc/<pid>/stat`, which the title does not touch. Nothing in mega finds a harness by its command line.
- **What it changed in the round trips.** A round trip finds the pi its own service started as the one process whose parent is the test's own process and whose working directory is the fixture (`piChildren` in `internal/e2e`). The release round trip's check that pi has ended is made the same way.

## Observation (2026-11-29): where Claude reads settings.local.json in a linked worktree and a submodule

Claude Code 2.1.331, Agent SDK 0.3.318, through `probes/claude/run-worktree.sh`, which makes a detached worktree of `claude-rt1` under `/tmp`, and a scratch superproject holding a clone of `claude-rt1` as a submodule. Each probe is a one-turn `scenarios/mode-omitted.json` run with no `permissionMode`, as P1 to P4 were, and the mode is what `system/init` reported. Every temporary settings file, the worktree, the superproject and the scratch directory were removed afterwards, and the fixture's status and worktree list were as before. Every turn succeeded with no tool request, so nothing was approved. Logs are `probes/claude/logs/worktree-*`. The table is the script's second run; its first ran W1 to W5 with the same modes.

| Probe | Setting | Session started in | Mode | Session |
| --- | --- | --- | --- | --- |
| W1 | main checkout's `.claude/settings.local.json` names `plan` | worktree root | `plan` | `0a63542d-5ebd-4902-bf2d-1db3117e7894` |
| W2 | the worktree's own `.claude/settings.local.json` names `plan` | worktree root | `plan` | `920005b2-4be9-4704-8e0b-3176cfc98307` |
| W3 | main names `plan`, the worktree's own names `acceptEdits` | worktree root | `plan` | `97857e1d-643b-4de2-9f11-ea1b7a79baf8` |
| W4 | main checkout's `.claude/settings.local.json` names `plan` | worktree `sub/` | `plan` | `8a8e0c44-2cb9-4a29-8469-5cac18b18125` |
| W5 | the worktree root's `.claude/settings.local.json` names `plan` | worktree `sub/` | `default` | `9ef7c65d-2ca3-4bd9-8db8-ca96640378b0` |
| W6 | the submodule root's `.claude/settings.local.json` names `plan` | submodule `inner/` | `plan` | `6e04069b-8427-4628-9ff8-a2457ace7a9d` |
| W7 | the superproject root's `.claude/settings.local.json` names `plan` | submodule root | `default` | `a971e459-bf98-407f-872c-dbd086330fe9` |

- **In a linked worktree the local file is read at the main checkout's root,** from the worktree's root and from below it (W1, W4) `[observed]`. What Claude does matches its documentation `[docs]`.
- **The starting directory's own local file is still read, and the main checkout's wins over it** (W2, W3) `[observed]`, as the repository root's wins in an ordinary checkout.
- **The worktree's own root is not read from below it** (W5) `[observed]`: in a worktree, the root the rule names is the main checkout's alone.
- **A submodule's `.git` is a file too, and its own root is the root** (W6) `[observed]`: its local file is read from below it. The superproject's is not read from the submodule (W7) `[observed]`. The documentation does not mention submodules.
- **The worktree's path had no trust entry** in the operator's Claude config, and its local files were read all the same. The SDK runs no trust dialog.
- **Not observed:** a worktree of a bare repository, a `.git` file naming no git directory, and a checkout made with `--separate-git-dir`. mega keeps the local file in the checkout for the first two, and treats the third as a submodule, since its git directory has no `commondir`.
- **The home exception is from the documentation alone** `[docs]`: a root that is the home directory keeps the local file in the starting directory. It was not probed, and is not to be. Making a fixture's root the home directory means moving `HOME`, and moving `HOME` moves Claude's login with it. mega compares the root with the home of the Claude it launches, the project environment's `HOME`, else its own, since that is the home Claude itself would see.

## Observation (2026-11-30): the record Claude writes when a turn is interrupted

Claude Code 2.1.331, Agent SDK 0.3.318, through `probes/claude/run-interrupts.sh`, which runs three fresh sessions in `claude-rt1` with `--permission-mode default`. Each interrupts its first turn with the SDK's `interrupt()` and then sends a second prompt in the same run. From each session's transcript the script reads only the user records that are neither a tool result nor a prompt it sent: their flags, the shape of their message and their text. It then counts each such text in the live stream (the probe's log) and in the history reader (`getSessionMessages`, which an import reads). Logs are `probes/claude/logs/interrupt-*`, of the last run. The script was run three times, and every interrupt that landed left the same record. The table is the third run. In the first, the running case asked for a standalone `sleep 40`, which never ran in the foreground (below), so nothing was interrupted. In the second, it ran a 40-second Python sleep in the foreground, from a scenario since replaced by the existing `int-active2.json`, a 45-second one.

| Case | Scenario | Text | Live stream | History reader |
| --- | --- | --- | --- | --- |
| A Bash approval pending, never answered | `int-permission.json`, `--interrupt-on-permission` | `[Request interrupted by user for tool use]` | 1 | 1 |
| A Bash command allowed and running | `int-active2.json`, interrupted at 15 s | `[Request interrupted by user for tool use]` | 1 | 1 |
| No tool use, the reply being written | `int-text.json`, interrupted at 8 s | `[Request interrupted by user]` | 1 | 1 |

- **Two wordings, each fixed text** `[observed]`. The text names no tool and no count. With a tool in play, approval pending or command running, it is the longer one; with none, the shorter.
- **The record's shape** `[observed]`. A `user` message with no `isMeta`, no `origin`, no `isReplay` and no other flag. Its `message` has only `role` and `content`, and `content` is an array of one `text` block holding the text. Only the text tells it apart. A prompt, typed or sent through the SDK as mega sends it, is stored with `content` a string.
- **The live stream delivers it** `[observed]`, unlike "No response requested.". It comes after the interrupted call's tool result, where there is one, and before the turn's `result` (`error_during_execution`), with `parent_tool_use_id` null and the same `uuid` the transcript holds.
- **The history reader gives it back** `[observed]`, as a user message with the same content.
- **A standalone `sleep 40` is refused** by 2.1.331 `[observed]`. The tool result says to wait another way, and the model runs it again in the background, so the turn ends before any interrupt. `int-active.json` no longer interrupts a running command; `int-active2.json` runs a Python sleep in the foreground instead.
- **Seen on the way, not this observation's subject** `[observed]`: the backgrounded sleep's completion came back as a user record whose content is a `<task-notification>` string, with an `origin` of kind `task-notification` and no `isMeta`. The history reader gives it back with that `origin`.

## Observation (2026-11-30): context use and plan limits

What Claude and Codex report about a session's context use and the plan's limits, for the spike on the roadmap card `usage`. Names and shapes came from the protocols' types first: the Agent SDK's `sdk.d.ts` and `codex app-server generate-ts --experimental`. Then one probe for each ran against its disposable fixture, in a new session: `probes/claude/usage.mjs` and `probes/codex/usage.mjs`. Each prints a summary of shapes only, through `probes/common/shape.mjs`, plus relations computed from the figures and reported as true or false. The logs hold every frame whole and are git-ignored (`probes/*/logs/usage-2026-11-30*`). No utilization, token count, cost or account detail from the operator's login is recorded here. The windows a login has are named, since which limits exist is what was asked. Older probe logs in both `logs/` folders, recorded from 2026-11-05 on, were counted for how often each push arrives. That cost no turns.

### Claude Code 2.1.331, Agent SDK 0.3.318

`probes/claude/usage.mjs` on `claude-rt1`, with `--permission-mode default` and every tool denied. It starts a new session and asks two questions with no prompt, after 5 s idle. It sends one prompt asking for a long reply and asks again as soon as the reply streams. It asks once more 3 s after the turn's `result`. The questions are `getContextUsage({detail: 'summary'})` and the experimental `usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({skipBehaviors: true})`. **Two model turns:** the first run's summary got two relations wrong, so the probe was corrected and run once more. The figures here are from the second run, and the first agreed on every shape.

**Context use: `getContextUsage`.**
- **It answers in every state** `[observed]`. It took 50 ms with no turn ever run, 24 ms while the reply streamed, before the `result`, and 29 ms after the turn.
- **No turn is spent** `[observed]`. The `summary` detail answers from the last response's usage and local estimates (types). The `full` detail calls the token-count API for each category and was not asked.
- **Shape** `[observed]`:
  - `totalTokens`, `maxTokens`, `rawMaxTokens`, `percentage`, `model`, `autoCompactThreshold`, `isAutoCompactEnabled`, `autocompactSource` and `apiUsage` (the last response's `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens`);
  - `categories[]` of `{id, name, tokens, color, kind}`. Here they were `system_prompt`, `system_tools`, `mcp_instructions`, `memory_files`, `skills` and `messages` (`used`), `mcp_tools_deferred` and `system_tools_deferred` (`deferred`), `autocompact_buffer` (`buffer`) and `free_space` (`free`);
  - per-item lists: `memoryFiles`, `mcpTools`, `mcpInstructions`, `skills`, `agents`, `slashCommands`, `messageBreakdown` and `gridRows`;
  - two fields the types do not declare, `autocompactSource` and `coldResumeQuota`.
- **How it stands against the window** `[observed]`:
  - `percentage` is an integer, `round(100 × totalTokens / maxTokens)`, in all three answers.
  - `maxTokens` equals `rawMaxTokens`, and equals the `contextWindow` the turn's `result` gives for the model.
  - `autoCompactThreshold` is below `maxTokens`.
  - The categories other than `deferred` sum to `maxTokens`, and the `used` ones to `totalTokens`.
- **It moves within a turn** `[observed]`. The total in the answer during the turn differed from the total before the prompt and from the total after the turn. It grew over the turn.
- **Each assistant message carries `message.usage`** `[observed]`: input, cache read, cache creation, output, `service_tier`, `inference_geo` and `speed`. After the turn, the last message's input with its cache reads and writes was within 5% of the context answer's `totalTokens`. That holds with or without its output added. This turn had one model response. In the older logs every assistant message carried `usage`, in 104 turns with up to two tool calls. So the stream pushes a context figure with each model response, and the question can be asked at any moment between.
- **The turn's `result`** `[observed]`: `usage` (the main loop's tokens for the turn, with `iterations[]`), `modelUsage` keyed by model (tokens, `costUSD`, `contextWindow` and `maxOutputTokens`, plus undeclared `canonicalModel`, `provider` and `costBasis`) and `total_cost_usd`. `modelUsage` named two models for this turn, the session's and a smaller one Claude called by itself. The types call the cost an estimate and running across the query.

**Plan limits: the experimental usage call.**
- **It answers with no turn** `[observed]`, in 284 ms before any prompt, 9 ms during the turn and 158 ms after. Its figures differed from one read to the next, so it is not a value fixed at start. The types say it may change or be removed in any release, and that its name will change when it is stable.
- **Shape** `[observed]`:
  - `session` (cost and tokens for the session, by model), `subscription_type`, `rate_limits_available`, `rate_limits` and `behaviors` (null when skipped).
  - `rate_limits` has a key for each window the server knows: `five_hour`, `seven_day`, `seven_day_opus`, `seven_day_sonnet`, `seven_day_oauth_apps` and others. About thirty more keys are undeclared codenames, `pace`, `indicator`, `message_limit` and `usage_scopes`. A filled window is `{utilization, resets_at, limit_dollars, used_dollars, remaining_dollars, locked_reason}`, utilization 0 to 100 (types), `resets_at` ISO 8601.
  - `limits[]` is the server's own rows, `{kind, group, percent, severity, resets_at, scope, is_active}`. The types say a client should show them verbatim and classify on `kind`. Here they were `weekly_all` and `weekly_scoped`, both in group `weekly`, the scoped one with a model's display name. `weekly_all`'s `percent` equals `seven_day.utilization`.
  - There are also `extra_usage`, `spend`, `seven_day_breakdown`, `weekly_scoped_shares`, `model_scoped` and two more fields.
- **Which limits this login has** `[observed]`: one seven-day window for everything, and one for a single model. `five_hour` is null, as is every other named window.

**Plan limits: `rate_limit_event`.**
- **It is pushed near a turn's end** `[observed]`. One arrived 28 ms before the `result`, after the turn's last assistant message, and none came while idle. In the older logs a turn brought none, one or two, whether or not it ran tools. The types say it is "emitted when rate limit info changes". It is not a per-turn report.
- **Shape** `[observed]`: `rate_limit_info` with `status`, `resetsAt`, `rateLimitType`, `overageStatus`, `overageDisabledReason`, `isUsingOverage`, and `unifiedWindows`, which the types do not declare. The declared top-level `utilization` was absent. `unifiedWindows` holds `{utilization, resetsAt, status}` for each window by name.
  - **Utilization is a fraction of 1 there,** where the usage call gives 0 to 100 for the same window.
  - **`resetsAt` is in epoch seconds,** the same moment as the call's `resets_at`.
- **`rateLimitType` was only ever `seven_day`** `[observed]`, here and in every older log since 2026-11-05.

**What mega does with these today** (from the code). The idle launch's `ready` asks `getContextUsage` and keeps only the model. Every `rate_limit_event` and every `result` already reach the conversation's log whole, in `raw`: the first as a `native` event and the second as `turn_end`. So does each assistant message's `usage`. Nothing reads them.

### codex-cli 0.172.0

`probes/codex/usage.mjs` on `codex-rt1`, on a private `codex app-server` over stdio with `experimentalApi`. Every server request is declined. It asks `account/rateLimits/read` before any thread exists. It starts a new thread and waits 5 s, then sends one prompt asking for a long reply and no commands. It asks again when the first message delta arrives, and 3 s after `turn/completed`, with `account/usage/read` for the thread beside it. That app-server is then closed, and a second one sends `thread/resume` and no turn, for 5 s. **One model turn.**

**Plan limits: `account/rateLimits/read`.**
- **It is a read that needs no thread and no turn** `[observed]`. It answered in 546 ms before any thread existed, in 405 ms during the turn and in 369 ms after it. The figures are account-wide.
- **Shape** `[observed]`:
  - `ordinaryUsageAllowed`, `accountId` and `rateLimitUpsell`;
  - `rateLimits`, the single-bucket view the types call backward-compatible;
  - `rateLimitsByLimitId`, keyed by limit id. The only key here was `codex`;
  - `rateLimitResetCredits` (`availableCount`, `credits[]`).
- **Each snapshot** `[observed]`:
  - `limitId`, `limitName`, `normalModelSlug`;
  - `primary` and `secondary` windows, each `{usedPercent, windowDurationMins, resetsAt}`. `usedPercent` was an integer, and `resetsAt` is epoch seconds;
  - `credits` (`hasCredits`, `unlimited`, `balance`), `individualLimit`, `spendControlReached`, `planType` and `rateLimitReachedType`.
- **Which limits this login has** `[observed]`: one window, `primary`, of seven days (`windowDurationMins` 10080), under the limit id `codex`. `secondary` is null. The types allow two windows a snapshot and several limit ids.
- **`account/usage/read` for the thread** `[observed]` answered in 220 ms with every field null: `summary` (lifetime and streak counts), `dailyUsageBuckets` and `threadUsage`. It is about credits and activity, not a plan's windows, and is no use here.

**Plan limits: `account/rateLimits/updated`.**
- **It is pushed with each model response** `[observed]`. In this turn it came once, 22 ms before `turn/completed`, beside `thread/tokenUsage/updated`. In the older logs, always paired, a turn with one command brought two of each and a turn with two commands three to six. A turn with no command brought none to three, none where it was interrupted before any response finished.
- **Its snapshot has the read's shape** `[observed]`, and after the turn its windows matched the read's. The types call it sparse: a client merges it into the last read, and a null in it clears nothing.

**Context use: `thread/tokenUsage/updated`.**
- **It is pushed with each model response** `[observed]`, as above. In this turn it came once, at the response's end. No request answers it.
- **Shape** `[observed]`: `{threadId, turnId, tokenUsage}`.
  - `tokenUsage` has `total` and `last`, each `{totalTokens, inputTokens, cachedInputTokens, cacheWriteInputTokens, outputTokens, reasoningOutputTokens}`, and `modelContextWindow`.
  - `last.totalTokens` is `inputTokens + outputTokens`, below `modelContextWindow`. `total` runs across the thread and is at least `last`.
- **A resume with no turn pushes it at once** `[observed]`, at the same moment as the idle `thread/status/changed`. Its figures were exactly those last pushed before the first app-server closed, so a thread's context can be had by resuming it.
- **No figure comes with `thread/start` or `turn/started`** `[observed]`. A new thread has none until its first response.

**What mega does with these today** (from the code). The adapter drops both pushes as transport chatter (`internal/harness/codex/runtime.go`), and asks no `account/` method.

### What this permits

- **Context use, for both harnesses, whenever a runtime is up.** Claude can be asked at any moment, idle or mid-turn, and pushes the figure with each model response. Codex pushes it with each response and on resume. The window is in the same answer or push in both, so a percentage needs nothing else.
- **Context use with no runtime** is not offered by either. The last pushed figure, with when it came, is the honest stand-in.
- **Codex's plan limits can be read at any time,** with no thread, through a short-lived app-server as discovery runs, and are pushed with each response.
- **Claude's plan limits need a running query.** They rest on a call the SDK marks experimental and on a field its event carries that its types do not declare. An idle launch that is never prompted leaves no transcript and is not listed (2026-11-10, above), so the shim could ask them as its `models` verb asks the model list. That route was not run.
- **A five-hour window is offered by neither on this login.** Both answers name windows by kind or length, so what is shown would follow what the harness sends.

## Observation (2026-11-30): pi's context use

What pi reports about a session's context use, for the roadmap card `usage`, after Michael brought pi's context use into it ("for pi... i care about context usage, but not plan usage"). Names and shapes came from pi's own files first: `docs/rpc-commands.md` and `ContextUsage` and `SessionStats` in the package's type files. Then one probe ran against `pi-rt1` in a new session, `probes/pi/usage.mjs`, which prints a summary of shapes only through `probes/common/shape.mjs`, with relations computed from the figures and reported as true or false. The log holds every frame whole and is git-ignored (`probes/pi/logs/usage-2026-11-30*`). No token count from the operator's session is recorded here.

### pi 1.6.1

`probes/pi/usage.mjs --local eleven` on `pi-rt1`, with no `--model` and no `--approve`. It reads `get_state` first and sends no prompt unless the model pi runs comes from a provider `--local` names: it ran on pi's own default, the operator's local model, `eleven/qwen3.8-27b`. It asks `get_session_stats` before any prompt, sends one prompt for a one-word reply and no tools, and asks again at the reply's first text delta, at `agent_settled` and 3 s after. A second pi then resumes the session with `--session` and sends no prompt, and asks once `get_state` has answered. **One model turn, on the local model.** No dialog was raised.

- **The call is a read that runs no turn, idle or mid-turn** `[observed]`. It answered in 1 ms before any prompt, 3 ms as the reply streamed, 2 ms at `agent_settled`, 12 ms after, and 3 ms on the resumed process with no prompt.
- **Shape** `[observed]`: `sessionFile`, `sessionId`, `userMessages`, `assistantMessages`, `toolCalls`, `toolResults`, `totalMessages`, `tokens` (`input`, `output`, `cacheRead`, `cacheWrite`, `total`), `cost` and `contextUsage`, as the documentation gives them. `contextUsage` is `{tokens, contextWindow, percent}`, all numbers in every answer here.
- **The local model gives a figure** `[observed]`. `contextUsage` was present in all five answers, `tokens` and `percent` never null, and the window the same in each.
- **`percent` is the unrounded share of the whole window** `[observed]`. It equals `100 × tokens / contextWindow` in every answer, and is a fraction wherever the ratio is one. It was an integer only before any prompt.
- **A new session holds 0 tokens** `[observed]` until its first turn. The documentation says `contextUsage` is omitted with no model or window, and that `tokens` and `percent` are null right after a compaction until the next response (types: "Estimated context tokens, or null if unknown"). Neither was seen.
- **It follows the turn** `[observed]`. The figure at `agent_settled` was above the one before the prompt, the same 3 s later, and the same again on the resumed process with no prompt. So a resume can show the figure the session left off with, at no turn.
- **Nothing pushes `contextUsage`** `[observed]`. Each `message_update` and the assistant's `message_end` carry the response's own `usage`: `input`, `output`, `cacheRead`, `cacheWrite`, `reasoning` (from the reply on), `totalTokens` and a `cost` block. None names the window, so only the read gives a share of it.
- **Compaction** is not in the answer: `contextUsage` names no threshold and no setting.

**What mega did with it before this observation** (from the code): nothing. The pi adapter asked `get_state` at a start and never `get_session_stats`.

## Recommendations

- Early versions rely on Michael's operator-care decision: close the previous writer before resuming a session elsewhere. Claude interactive sessions and pi do not refuse a second writer. mega should track its own managed processes, but its registry does not prove that an independently launched native process is absent. Stronger exclusion remains deferred, not an implementation requirement.
- Treat "switch to terminal" as a release: stop the managed process, let the terminal resume by exact id, and re-adopt only after that terminal process has exited. Idle is not closed. Only Codex (shared app-server) and Claude background sessions support true live attach, and only Codex exposes it structurally.
- Explicit signals to surface: Claude `canUseTool` (question vs other tool); Codex `activeFlags`, server requests, and async `agentMessage` items carrying `questions[]`; pi `extension_ui_request` (generic dialogs, not necessarily permissions). The follow-up demonstrated answering Codex's async question with `turn/steer` while its turn remained active. Ordinary prose questions remain unread activity unless separately classified.
- Reconnect requires owner-side output replay and a current pending-request set, including resolution handling. The follow-up demonstrated these with an in-memory relay while the owner stayed alive; it did not establish owner-crash or power-loss durability.
- Idle suspension and exact-session reopening without new model work passed on all three. Claude can expose stored history without a running harness until the next prompt. For pending requests, use the harness-specific cancellation sequence described in the follow-up.
- Do not equate an interrupted turn or server exit with all tool execution having stopped: the Codex follow-up observed a surviving sandboxed child. Waiting for natural completion and interrupting have different implications; report remaining or uncertain execution rather than asserting complete suspension.
- Expect unobserved work after an owner crash on Claude; reconcile from the transcript on restart rather than assuming the last seen message is the last message.
- Keep fixtures free of bare `sleep`; Claude blocks it as a standalone command.

## Remaining uncertainties and deferred investigations

The follow-up resolved the earlier browser-disconnect, pi dialog-timeout, and Codex steering questions. These are no longer pending experiments. It also found no supported way to enable blocking `requestUserInput` through the installed Codex protocol; revisit that limitation when the protocol changes, rather than assuming an untested mode option exists.

Remaining uncertainties:

1. Owner-crash recovery of pending requests and whole-machine power-loss durability. The reconnect relay was in-memory; client reconnect while the owner survives does not answer either question.
2. Complete cleanup of interrupted execution, especially the surviving Codex sandbox child. The observations establish the hazard, not a general process-containment solution.
3. Claude supported multi-client attachment and branch selection after concurrent writes. Neither is needed for the initial cold-handoff path with operator care. Do not depend on undocumented daemon sockets or repeat concurrent-writer experiments as ordinary operation.
4. Codex shared-daemon behavior for a normal TUI without `--remote`. The tested shared app-server plus remote TUI path works; behavior of the operator's existing daemon was not established.

These are boundaries and possible later investigations, not a request for another broad probe round.

## Handoff

What works: exact-id round trips between structured and native terminal modes on all three harnesses, with history intact and no fork when the previous writer process has exited (an idle terminal is still a writer); owner-backed client reconnect with missed-output replay and a current pending-request snapshot; idle suspension and reopening without new model work; Codex async-question answers through `turn/steer`. Native-history recovery after the specific owner/harness termination tests also worked, with the differing outcomes documented above.

What requires care: Claude and pi can silently branch a transcript when independently opened by concurrent writers. Early versions rely on operator handoff discipline. Claude needs interruption or denial before promptly shutting down a pending permission request. Pi has no built-in permission model; its extension dialogs can block abort, but protocol cancellation, explicit dialog timeouts, and stdin shutdown were exercised. Codex interruption can leave a sandboxed child alive even after the server exits.

What remains unavailable or unproven: supported Claude SDK attachment to a running native session; Codex blocking user-input mode through the installed protocol; durable pending-request recovery after an owner crash; whole-machine power-loss recovery; general cleanup of all child/background execution. See Remaining uncertainties for the narrower deferred investigations.

Terminal steps completed by Michael: Claude resume and native-origin session, Claude attach to a background session, the Claude split test, Codex TUI resume and remote TUI, pi TUI resume with the approval dialog. Fixtures remain under `/home/michael/Repos/q/research/roundhouse-fixtures/`; test sessions remain in each harness's session store and can be purged (`claude purge <path>` exists for Claude). Everything is uncommitted.
