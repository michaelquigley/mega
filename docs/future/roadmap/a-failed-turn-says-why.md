---
title: a failed turn says why
state: researching
created: 2026-12-17
tags: [defect]
log:
  - stamp: 2026-12-17
    note: found on twentytwo — docs/journal/2026-12-17.md, "Two failures on twentytwo"
---

When a turn fails, the page prints `Turn ended: error` and nothing else. Print the reason the harness gave on that line, for Claude, Codex and pi, and for a prompt the harness refused.

## why

It happened twice in one Codex conversation on `twentytwo`, on December 16 and 17. OpenAI's safety filter had stopped the turn. Its message said the content "was flagged for possible cybersecurity risk", and to rephrase, or to apply for access if the work is authorized security work. Mega had that message in the log both times. The page showed only `Turn ended: error`, so Michael took it for a fault in mega.

## where the reason is today

The page never prints a `turn_end`'s `text` (`ui/src/components/EventList.tsx`, the `turn_end` case). What `text` holds depends on who wrote the event:

| Written by | `text` holds | The reason is in |
| --- | --- | --- |
| pi adapter | the reason | `text` |
| the service, for a refused prompt | the reason | `text` |
| Codex adapter | Codex's status, `failed` | `raw`, at `turn.error.message` |
| Claude adapter | the result's subtype, such as `error_during_execution` | `raw`, in the `errors` list |

A Claude API failure is different. It arrives with subtype `success` and `is_error` set, and the reason is in `result`. The one on `fortyfive` (December 8, an expired login) had already been shown as Claude's reply just above the line.

## direction

- **The adapters say it.** On a failed turn, `text` is the reason in words, as pi and the service already have it. The Codex and Claude adapters fill it from the fields above. The page never reads `raw` for it.
- **The page prints it** after the status, whole, as the runtime error line does.
- **Only on a failed turn.** An interrupted Claude turn also carries `error_during_execution`, and that is not a reason to show.

## Settled 2026-12-19

- **Turns already logged.** Leave the logs as they are. Show a reason already in `text`, including those from pi and refused prompts. Omit bare status words such as `failed`, `success` and `error_during_execution`. An old row with only a status still reads `Turn ended: error`.
- **A Claude API failure.** Show the reason from `result` even when it repeats the reply immediately above. The failure line should make sense on its own.

## done when

- The `conversation` suite shows the reason for a failed turn on the fake Claude and the fake Codex, and for a refused prompt. Each step fails on the tree before the change.
- Adapter tests cover Codex's `turn.error`, Claude's `errors`, and a Claude API failure.
- Check an old failure with only a status, a Claude failure that repeats the reply, and an interrupted turn that carries an error subtype.
- A failed turn that gives no reason still reads `Turn ended: error`.
