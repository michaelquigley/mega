---
title: a runtime's exit starts the next turn afresh
state: researching
created: 2026-11-30
tags: [defect]
---

A turn that a runtime's exit cut short is joined to the next turn. The line at the end of the second shows its outcome with its time counted from the first prompt, the first prompt has no outcome of its own, and "Show earlier" pages the two as one.

Michael ruled on 2026-11-24, on `release-only-stops-a-runtime`, to leave it and add nothing: the gap flag had separated that one case and was being removed. On 2026-11-30 the canon was read against the design, and he chose to treat it as a defect and not to write it into the canon as intended: "ok. let's card it." It is for after the first tag.

## what happens

A conversation is in the middle of a turn when its runtime exits, by a Release or by itself. The log records the stop and no end for the turn, since the harness reported none. The service treats the turn as over in memory. Hours later a prompt resumes the session and that turn ends. Only an `unsupervised` line starts the next observed turn afresh, so the page and the paging treat everything from the first prompt as one turn.

Terminus raises it as `release-merges-unfinished-turn-with-next-turn`, blocking, under `honest-runtime-state`. It will go on raising it until this is built.

## where the rule lives

- **The service:** `Event.HistoryBoundary` in `internal/model/event.go`, read by the paging index in `internal/events/index.go` and by `internal/service/recovery.go`.
- **The page:** `historyBoundary` in `ui/src/components/EventList.tsx`, read where a turn's line is opened and where its time is counted.

## the direction

A runtime's exit is a boundary as an `unsupervised` line is: the next observed turn starts afresh after it. That is a change to those two predicates and adds no state. No turn end is made up for the turn that was cut short. It stays as the log has it, with no outcome.

Not sized. To settle before it is built:

- **Which lines are an exit.** `stopped` is one. `error` is recorded for an exit and also for a launch that was refused with no runtime up.
- **`recovery.go` must keep the narrower meaning.** `lostSinceStart` reads the boundary to ask whether an `unsupervised` line was already written since the last start, so that a second restart adds no second line. A wider boundary would be wrong there. So this is not one predicate widened in place: the two meanings come apart, which is one reason the size is not known.
- **The note on `a-turn-is-inferred-from-a-message`** names another way, an exit recording the turn's end as it clears it. That would be mega writing a turn end the harness did not report, which the piece ruled against.
