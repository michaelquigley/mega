---
title: adoption does not sort claude's bookkeeping
state: horizon
created: 2026-11-30
tags: [story]
---

When mega reads a Claude session's own history, it sorts the records Claude wrote for itself out of what was said: the reply Claude writes after an interrupt, a replayed message, a local command and its output. The question for this card is whether mega should stop sorting them into kinds.

One of three places where mega reconstructs something a harness knows and does not tell it, named on 2026-11-30. See `mega-stops-mirroring-claudes-settings` for how they came up. Each is a product decision, and not polish.

## what mega reconstructs

Claude's transcript marks some of its bookkeeping with a flag and some with nothing but its text. The Claude adapter maps what it recognises to native events with labels of its own: `user/meta`, `user/replay`, `user/local-command` and `assistant/synthetic`. pi's adapter has one, `user/recorded by pi`. What it does not recognise is imported as a prompt or a reply.

## why it cannot be exact

There is no list of what Claude may write into a transcript, and the wording is Claude's to change. On 2026-11-30 the version driver, with an honest check, found one more: `[Request interrupted by user for tool use]`, a user record with no flag, which adoption shows as something the operator typed. The card "Claude's interruption record is adopted as a prompt" (a card closed on 2026-12-08) holds that one, and its fix was a fourth pattern, `user/interrupted`, built that day.

And on the same day, seen and not fixed: when a background job finishes, Claude writes a user record holding a `<task-notification>`, with an origin and no flag, which adoption would show as a prompt. The capability report has it.

## what it has cost

Each label is something a test is tempted to read. The batch for pass 7 raised four findings of that kind, in a round trip, a browser check, the version driver and a second round trip, each fixed or carded by having the test check prompts and replies and no label.

## directions, not designs

- **Fewer kinds.** Adopted history keeps one distinction, between what mega can show was a prompt it sent or a reply, and everything else from the session's own record, shown as that.
- **No sorting.** A transcript's user and assistant records are shown as the transcript has them, marked as the session's own history.

Either changes what an adopted conversation looks like, and what counts as a prompt for the last-instructed pointer and for paging. Neither is sized.
