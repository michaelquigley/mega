---
title: plan limits pace
state: researching
created: 2026-12-17
tags: [enhancement]
---

How much of the week have I used, and how much of the week has gone by? Show the gap in either direction and how long I have until the next reset.

## Which time to use, 2026-12-17

Michael chose to compare the last usage figure with time elapsed **now**. Keep the report time visible.

Take a five-hour window from 10 AM to 3 PM. At noon the harness reports 60% used. No more reports come in.

| Clock | Time elapsed | Compared with now | Compared at the report | Time left |
| --- | ---: | --- | --- | --- |
| Noon | 40% | 20 points over pace | 20 points over pace | 3h |
| 1 PM | 60% | On pace | 20 points over pace | 2h |
| 2 PM | 80% | 20 points under pace | 20 points over pace | 1h |

The 1 PM reading means the window has caught up with the usage we know about. Another conversation on the same account could have spent more since noon. At 3 PM the old figure goes away as it does today.

## The panel, settled 2026-12-19

Show pace wherever Plan limits opens today. On a single machine that is at the foot of the side panel or rail. On central it is under each machine in Environments. Keep the existing clock, including the pause when showing the last known state.

The [sketch](../../../work/mega-plan-limits.html) puts the two panels side by side. Move the clock through the afternoon. The fill stays at the last reported share. A thin mark crosses the bar as time passes. Where the fill extends beyond the mark, usage is over pace. Where it falls short, usage is under pace.

Add one line under the bar. At noon it reads “40% elapsed · 20 points over pace” with “3h left” at the right. The difference is the share used minus the elapsed share in whole percentage points, so the numbers on the page agree. At zero say “on pace”. Keep the exact reset and report times below. The words carry the comparison even without the drawing. Keep the harness's own status separate.

## What the page knows

The [state read](../../../ui/src/types.ts) already carries the window length in minutes when known, the next reset, the share used and when mega received the report. Neither harness gives mega the previous reset in the [reports it reads](../../research/harness-capabilities.md#observation-2026-11-30-context-use-and-plan-limits). [Codex](../../../internal/harness/codex/runtime.go) supplies a length when available. The [Claude adapter](../../../internal/harness/claude/runtime.go) knows the lengths of the five-hour and seven-day families. Pi reports no limits.

Subtract that duration from the reset to infer the start. Two hours into five is 40%, even across a clock change. The first report mega saw could have arrived anywhere in the window. Keep the inferred start out of the panel as a claim about when a reset occurred.

## Seam census

- Keep the calculation on the page with the [existing line](../../../ui/src/limits.ts). Adapters already supply the facts. The page needs no harness names or new reads. Use the same clock that retires a figure at reset, including when a last-known view stands still.
- A future reset alone gives a countdown. Omit the comparison when the length or figure is absent or the inferred window has yet to start. Without a reset, keep today's line. After reset, wait for a report before showing another window.

## Deferred and why

No history of resets, predictions or alerts. An even rate is a reference for deciding what to do next. A burst of work can be deliberate, and the last figure alone says nothing about what comes next.

[One view of a plan across environments](plan-limits-across-accounts-and-environments.md) needs a way to tell which account each machine is using. Pace can ship independently.
