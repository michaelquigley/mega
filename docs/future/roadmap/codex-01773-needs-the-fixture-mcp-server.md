---
title: Codex 0.177.3 needs the fixture MCP server for its approval round trip
state: inbox
created: 2026-12-11
tags: [defect]
---

Codex 0.177.3 first passed eight of nine round trips on `45778ca`. `TestCodexMCPApproval` ended before any approval arrived, both in `make e2e` and alone on the same `HEAD`.

The fixture server listed `echo` when asked directly. In a fresh thread in `codex-rt1`, [the MCP status probe](../../../probes/codex/mcp-status.mjs) found no fixture server. Codex warned that it had disabled project configuration until the operator trusts the checkout. The server is defined in that checkout's `.codex/config.toml`.

## resolved, 2026-12-11

Michael trusted the fixture in Codex. On the same `HEAD`, `GOFLAGS='-run=^Test(Codex|EachProjectRunsInItsOwnEnvironment)' make e2e` passed all nine trips, including the approval and the environment check shared with Claude. The tested range now reaches 0.177.3. The guide and `internal/e2e/doc.go` name the trust prerequisite.
