---
title: Claude 2.1.354 puts rm-guard first on PATH
state: researching
created: 2026-12-21
tags: [defect]
---

On `2f06923`, `TestEachProjectRunsInItsOwnEnvironment` failed in `make e2e` and again on a fresh copy of the same commit with `GOFLAGS='-run=^TestEachProjectRunsInItsOwnEnvironment$' make e2e`. The shared failure kept both Claude Code 2.1.354 and Codex 0.179.0 out of their tested ranges.

Both commands saw their own project's `GOPATH`. [Claude's Bash tool](../../research/harness-capabilities.md#claude-code-21354-2026-12-21) saw the project's bin second after `~/.claude/rm-guard/<id>`. The test expected it first. Codex's bin was fifth as before.

## Michael's ruling, 2026-12-21

Accept Claude's bin first or immediately after that one guard. Reject any other prefix. Keep every isolation check and Codex's assertions. Leave the launch environment and Claude's guard alone. Rerun both suites before widening either range.

## Resolved, 2026-12-21

The [revised check](../../../internal/e2e/environment_test.go) saw the same positions and passed. [Both suites](../../journal/2026-12-21.md#harness-admission-design-and-planning) passed in full, admitting both builds.
