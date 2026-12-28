---
title: Add stdio servers at native launch and resume
status: built
terminus: not_clean ddaf9da882e2
accepted: 2026-12-28
---

# Stage 1

Read the [design](../design.md) and [plan](../plan.md). Prove the change at the harness boundary before building the chooser. This stage makes no registry or HTTP change.

## What we have tried

On December 28, in a disposable checkout with isolated config and no turn, these paths worked.

- Codex CLI 0.179.0, [the RPC probe](../../../../probes/codex/probe.mjs), empty turns file, `--start-json` with `config.mcp_servers` and `--linger-ms 1600`. Both an ordinary and an added fixture reached `ready`. The card's `-p` failure is beside the point here.
- Claude Code 2.1.354 with SDK 0.3.318, [the status probe](../../../../probes/claude/mcp-status.mjs) with `--mcp`. Both the user fixture and the dynamic fixture connected.
- pi 1.11.0, [the extension probe](../../../../probes/pi/mcp-profile.mjs) under `--mode rpc`. pi listed the registered fixture's echo tool without a model call. The probe's polling is for evidence only.

These were fresh native processes. They did not test mega, making a tool call, persisting a turn or returning to that session.

Reusing a name gave different results. With a user entry and a dynamic entry named `fixture` pointing at the same script with different arguments, Claude reported one dynamic fixture with the supplied arguments. Codex replaced a broken argument vector with the supplied one and started that server. A second entry disabled in its scratch config stayed off when given a command and arguments. pi accepted the registration of `mega_fixture` but with a disabled entry by that name in its user `mcp.json`, the echo tool never appeared during the four-second hold. Its extension API gives the file entry precedence. None of these checks exercised a saved tool approval.

## Pass additions only to Launch

In `internal/harness/harness.go` give `Spec` a list of stdio servers. Each has a name, an absolute executable, arguments and environment variable names. Use the resolved project environment and cwd as today. Forward variables by name where necessary. Leave an empty launch, `Place`, discovery, history and settings reads alone. Keep native permission and trust settings and use the names verbatim.

- **Codex**. In `internal/harness/codex/{codex,protocol}.go` supply `config.mcp_servers` on `thread/start` and `thread/resume`. Pass `command`, `args` and `env_vars`. Check that dd preserves the server names.
- **Claude**. In `internal/harness/claude/claude.go` and `shim/claude/shim.mjs` give the SDK query `options.mcpServers` on creation and resume. Use a `run-profile` verb carrying the list as JSON, sharing the existing run code and session checks. Keep `strictMcpConfig` unset, setting sources unchanged and `canUseTool` intact. Update the fake too. The managed bridge already installs this build's script. Developers using `claude.shim` must keep it current. An old script rejects the verb through the usual shim failure path. No new startup handshake.
- **pi**. In `internal/harness/pi` pass one embedded JavaScript extension by absolute `--extension` path for this RPC child. Put it and its JSON data together in a private per-child directory under mega's data directory, supplied through `pi.Config` in `cmd/mega/startup.go`. Read the data beside the module and call `pi.registerMcpServer` for each entry. Keep the directory through reload and remove it on failure or exit. Keep pi's home, session file and extension discovery as today.

pi can answer `get_state` even when an extension fails to load. Have the extension leave a marker after registration in that fresh directory. Check it after the initial state reply using the existing failure path before a prompt. Verify the ordering on real pi. This confirms submission. Leave connection failures and notices to each harness.

## Evidence required

Check the launch inputs and the plain invocation in the existing adapter and shim tests. Include the missing pi marker and cleanup. Do not log the definitions or copy mega's environment.

Run one two-conversation exercise per harness in `internal/e2e`. Use the existing service and fixture setup. Until stage 2 a test helper can supply the list at `Harness.Launch`. Use one disposable echo fixture under two names. Its startup and call log in scratch and its reply should identify the name and a label from its arguments. Keep the fixture source in the tree.

At every launch and return check each session's tools against its native tool plus the selected list. Match each requested server's startup record to the current label, including B on both returns after the edit. Distinguish the two pi inventories by session ID and child PID.

1. Open Development and Studio together on the same checkout. Both get the first server. Only Studio gets the second. Verify both sets while both are running and call the Studio-only tool. Check a native project tool stays available too. Use Codex's project fixture and a temporary native echo entry for Claude and pi, restored on cleanup. Use the existing live reports for Claude and Codex. For pi use the fixture records and the [probe's](../../../../probes/pi/mcp-profile.mjs) `getAllTools()` check in the test fixture.
2. Release both. Change the shared server's label from A to B. Swap the profiles and check both native IDs and memberships. Start the former Development session idle. Check the connection before sending its turn, then call the newly gained Studio-only tool. Return to the other session by prompt and require a reply from B. Match each call to its turn by a distinct input. Claude's idle `ready` has no ID, so verify its turn in the original session's history. For baab list `XDG_RUNTIME_DIR` in `env_vars`. Give the service and project different scratch paths and check the fixture receives the project's resolved path.
3. Release both and return to one with No profile. Through the first turn check neither addition starts or appears, the native tool remains and native MCP settings are unchanged. Clean up the fixtures.

Reuse [Claude's approval check](../../../../internal/e2e/claude_test.go) with a temporary project `ask` rule for the Studio-only tool, and [Codex's](../../../../internal/e2e/codex_test.go) with one-call Allow. Require the expected request, verify the exact tool and input and check that the call waits for the answer. Leave unexpected requests unanswered. Keep pi's normal behavior.

Update `internal/e2e/map.go` and the fixture instructions. Run `make e2e` under the project rules and record the summary. Require this exercise on all three before stage 2. If a harness cannot change the additions on the original session, bring back the evidence. Leave native configuration alone.

## Progress

Built on 2026-12-28 and left uncommitted. `harness.Spec.Servers` reaches all three adapters on launch and return, and all three kept the same native session while its additions were swapped, edited and cleared. How it works is in [mega.md](../../../current/mega.md). The evidence and the reasons for both vetoes are in the [journal](../../../journal/2026-12-28.md#stage-1-of-mcp-server-profiles-is-built).

- `TestClaudeProfiles`, `TestCodexProfiles` and `TestPiProfiles` pass. So do `make test` and the `conversation`, `side` and `firstrun` browser suites.
- The one full `make e2e` ended in failure: Codex's `TestCodexRoundTrip` timed out on an account rate limit. It passed on its own in a fresh window. Claude Code 2.1.357 and pi 1.11.0 passed every round trip.
- Terminus `f46f0a7be02f` was `not_clean` with four blocking findings. Three are fixed, and Michael vetoed `pi-detached-mcp-survivors`. Terminus `ddaf9da882e2`, on the result, was `not_clean` with one, `claude-native-tool-name-in-e2e`, which he also vetoed. No blocking finding is open, and the verdict stays `not_clean`. After it came only a correction to the Tests section of `mega.md`, the pi probe and these records.
- pi 1.11.0 exits when an extension fails to load, where this stage expected it could still answer `get_state`. The marker check may be redundant on that build. It stays as built, by decision on 2026-12-28.
