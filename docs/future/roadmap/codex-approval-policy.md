---
title: codex approval policy
state: researching
created: 2026-11-12
tags: [feature, spike]
---

Reduce the time Codex spends waiting for Michael without giving it wider access. On 2026-12-15 Michael chose three steps. The old proposal to copy a sandbox and approval policy into every conversation and override both at launch is set aside. Codex decides what needs approval. Mega never answers for the operator.

The [survey and fixture results](../../journal/2026-12-15.md) explain the order. Of 976 turns, 262 stopped for permission. Just 39 turns accounted for 333 of the 730 requests. An answer in the log can be Allow or Deny. We have no basis for treating a frequent request as one Michael always grants.

## 1. Say when Codex is running read-only

The two busiest turns stopped 28 and 22 times. Codex was read-only for both. Say so where the operator works, even before the first prompt on a conversation opened with Start.

Michael settled the first batch on 2026-12-15. Put one glyph on the operator panel's control bar, where his attention goes while working in a conversation. It stays in view as the history scrolls.

The proposed glyph is a crossed-out pencil (`edit_off`) in the notice colour, just after the action buttons where the environment mark also appears. It has no action. The tooltip and accessible name share one sentence.

> Codex is running read-only. Editing this checkout may need your approval.

Show it only when Codex reports a read-only sandbox for the current runtime. The operator handles any change in Codex. Read-only alone cannot tell us why the sandbox was chosen. Leave the header, Session details, the controls and the other sandbox modes alone.

- **Source.** The Codex adapter already receives `sandbox.type` on start and resume. Pass the read-only fact through the runtime facts and the conversation read. Keep the existing `permissionSummary` text intact. The page never parses it or reads trust settings. The page's last-known rule covers the glyph. Release or loss of supervision clears it. No registry change. Older logs need no rewrite.
- **Proof.** Start read-only without a prompt. Check the glyph, its tooltip and accessible name on the control bar. Check that it fits alongside the environment mark on wide and narrow screens. Release, then start the same conversation with workspace-write and check that the glyph stays gone. Cover missing and unfamiliar sandbox values, stale state and loss of supervision. Keep the check that no sandbox, policy or configuration override goes out. Update the current design, guide and changelog in that batch. Run the ordinary gates, the conversation suite, harness round trips and Terminus.

**Built, 2026-12-15,** as settled. The fact is `sandbox_read_only`, described with [the Codex adapter](../../current/mega.md#the-codex-adapter). The glyph sits on the notice tone, as the environment mark does. The [journal](../../journal/2026-12-15.md) has the checks.

## 2. Investigate who reviews a request

Codex can route eligible requests to the operator or to its own [Auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review). The reviewer can authorize an action outside the sandbox. Keeping the sandbox unchanged does not guarantee the same risk. The four direct assessments on 0.177.3 were promising. They exercised no live approvals.

Before offering a choice, compare the two routes on fresh disposable threads with the same policy and sandbox. Show which actions actually run, which reach the operator, what a denial tells the agent and what survives a release and resume. Use a harmless fixture marker and a control where the operator has expressly withheld permission. Check a change between turns, a pending request, an existing MCP session grant, an unsupported build and a managed refusal. Never retry a denial automatically. A review result is evidence about a decision, not proof that a tool ran.

Bring those results back to Michael before a build. The proposal is to follow Codex unless the operator explicitly chooses a reviewer for that conversation. Show what Codex reports and distinguish it from any requested change. Settle the lifetime of the choice, its record and the canon's `permissions-never-weakened` rule then. No classifier in mega, no blanket command rules and no inference of consent from old answers.

## 3. Investigate recurring MCP requests separately

Of 211 MCP requests, 203 were the first for that tool in that runtime. Extending the existing session button buys little. Keep the button where Codex offers it. Mega never sends “Always” or writes the operator's settings.

Start with the 59 grimoire requests for `read_note` and `read_notes`. Lore advertises even its read-only tools as potentially destructive. Changing the annotations on a fixed, local lookup changed Codex's decision in the fixture. A read can disclose private material. Decide with Michael whether those reads may proceed without a prompt before proposing a change in Lore. Verify with synthetic notes and a separate tool that must still ask. Leave `search_notes` separate. Its one request looks similar, but search can send the query to an embedding service.

Terminus's `collect_review` (33 requests) is the next candidate. Mercurius's `collect_round` (22) can record a lost runner as a failed round. Keep it with starting reviews, recording notes, closing sessions and other actions with effects. The [native per-tool settings](https://learn.chatgpt.com/docs/config-file/config-reference) are an operator option. No server-wide grant or permission store in mega.
