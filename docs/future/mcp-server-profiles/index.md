---
title: mcp server profiles
state: evaluating
since: 2026-12-28
created: 2026-12-27
tags: [feature]
---

Let me choose a named set of MCP servers when I start a conversation in mega. I want to be able to pick the same profile in Codex, Claude Code or pi. Remember the choice when the conversation resumes.

Try two conversations in the same checkout. One is working on the code. The other needs the baab studio and Hive tools to try a musical idea. Can I release both and come back to each with the tools I chose, without changing my everyday harness settings?

## Scope

Define all the servers I want mega to manage once in each machine's `mega.yaml`. Choose a default profile there and optionally a preferred one for a project. I can override it at launch and change it while the conversation is stopped. Keep the name with the conversation and use the current definition on its next start.

The harness still loads its native configuration. Keep the names of servers I manage in mega free there. Leave [MCP profiles in the terminal](../mcp-profiles-in-the-terminal/index.md) until I miss them in practice.

Keep model, effort and the agent's opening instructions independent. Leave room to choose an account separately later. Multiple subscriptions and [plan limits across accounts and environments](../plan-limits-across-accounts-and-environments/index.md) can wait.

## Design and plan

The [design](design.md) distinguishes the requested additions from the tools each harness reports. [Approval for project MCP servers and hooks](../project-mcp-servers-and-hooks-run-without-approval/index.md) stays separate. The [plan](plan.md) starts with the real adapters.

Check launch and resume through mega's actual adapters. In Codex CLI 0.179.0, `codex -p <name> app-server` refused the profile flag even though `codex -p <name> mcp list` accepted it. In pi, changing the agent directory can also change where it finds credentials and sessions.
