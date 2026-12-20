---
title: queued operator messages
state: researching
created: 2026-11-19
tags: [feature, spike]
---

**Steer the active turn first.** Michael often steers an agent while it works. Send the message at the first opportunity. If the turn finishes before it can take the message, let the message start the next turn without a second press.

## A message that arrives late, settled 2026-12-20

Michael wants the behavior of the native interfaces. [Claude Code](https://code.claude.com/docs/en/interactive-mode#queue-messages-while-claude-works) can take a message after tool calls finish in the current turn. At turn end it sends any messages still waiting, in order.

The [Codex 0.177.3 terminal client](https://github.com/openai/codex/blob/rust-v0.177.3/codex-rs/tui/src/app_server_session/user_message_submission.rs#L203-L247) tries to steer the active turn. When the server explicitly says there is no active turn, the client [starts a turn](https://github.com/openai/codex/blob/rust-v0.177.3/codex-rs/tui/src/app_server_session/user_message_submission.rs#L322-L345) with the same message. The [app-server's `turn/steer`](https://developers.openai.com/codex/app-server/#steer-an-active-turn) alone cannot start one.

## Proposed interaction

Use the [reply box](../../../ui/src/components/InputPanel.tsx). Keep Send and Ctrl+Enter for sending a draft, including while a turn is running. Leave the empty-box approval shortcuts and Interrupt alone.

Try a [late correction](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/story/specs/steering-completion.story.ts#L10-L113). If the harness already accepted it for delivery, let the harness deliver it. If the turn ended and the message is known to be unsent, start the next turn with it. If central loses the acknowledgment, keep the draft with the [existing delivery warning](../../../ui/src/drafts.ts). Resending on uncertainty could deliver it twice.

## What to establish

- [Prompt](../../../internal/service/conversation.go) refuses a second prompt while a turn is running. The [Codex adapter](../../../internal/harness/codex/runtime.go) already uses `turn/steer` for an answer to a question in the turn that asked it. That leaves unsolicited input to investigate.
- Verify each adapter's behavior with unsolicited input during work and at turn end. In particular, check how the [Claude bridge](../../../shim/claude/shim.mjs) reports a message the SDK has taken for later delivery. Record versions and keep the probes under `probes/`.
- Check that the correction appears once in the turn that took it. Try the current turn accepting it, the turn finishing just before delivery, another turn already running, and central losing the acknowledgment. Keep replies to a particular approval or question bound to that request.

## A possible later use for a queue

Suppose an agent is doing an independent review. Michael might want to queue his own findings for comparison after the agent finishes, so they cannot influence the review. Wait for a need like that in daily use before designing a queue, including how to edit or remove a waiting message and what survives a stop or restart.
