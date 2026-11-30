---
title: a runtime's exit starts the next turn afresh
state: evaluating
created: 2026-11-30
tags: [defect]
---

A turn that a runtime's exit cut short is joined to the next turn. The line at the end of the second shows its outcome with its time counted from the first prompt, the first prompt has no outcome of its own, and "Show earlier" pages the two as one. A runtime's exit is to be a boundary, as an `unsupervised` line is: the next observed turn starts afresh after it.

The card is the whole plan; there is no work order. It is the one finding of the full-tree pass of 2026-11-30, and the only thing known to stand between the tree and `clean`.

## why

A conversation is in the middle of a turn when its runtime exits, by a Release or by itself. The log records the stop and no end for the turn, since the harness reported none. The service treats the turn as over in memory. Hours later a prompt resumes the session and that turn ends. Only an `unsupervised` line starts the next observed turn afresh, so the page and the paging treat everything from the first prompt as one turn.

Michael ruled on 2026-11-24, on `release-only-stops-a-runtime`, to leave it and add nothing: the gap flag had separated that one case and was being removed. On 2026-11-30 the canon was read against the design, and he chose to treat it as a defect and not to write it into the canon as intended: "ok. let's card it." Terminus pass 8, `b4f6dd84867d`, then returned this and nothing else, as `runtime-exit-turn-boundary`, blocking under `honest-runtime-state`.

## what changes

- **A runtime line that says the runtime is gone is a boundary** for paging and for the page: `stopped` and `error`, beside `unsupervised`. Every `error` line the service records is one of an exit, a launch that failed, or a runtime refused for holding the wrong session, and after each of them no runtime is up. So the rule reads the line's status and none of its text.
- **Recovery keeps the narrow meaning.** `lostSinceStart` in `internal/service/recovery.go` asks whether an `unsupervised` line was already written since the last start, so that a second restart adds no second line. It does not widen.
- **No turn end is made up.** The turn that was cut short stays as the log has it, with no outcome. Piece 4 ruled that a turn is what the harness says it is.

Where the rule lives today: `Event.HistoryBoundary` in `internal/model/event.go`, read by the paging index in `internal/events/index.go` and by recovery; and `historyBoundary` in `ui/src/components/EventList.tsx`, read where a turn's line is opened and where its time is counted.

## what does not change

What the log records: no line is added and none changes, so an older log reads the same way and nothing is owed for `v0.1.0`. A turn that ended before its runtime stopped, which is the ordinary release, shows as it does now. What an `unsupervised` line does. Everything else.

## how it is shown

- a release in the middle of a turn and then a prompt: two turns on the page, the second timed from its own prompt, the first with no outcome, and "Show earlier" paging them apart;
- the same for a runtime that exits by itself in the middle of a turn;
- a release after a turn has ended, then a prompt, pages and shows as it did;
- a restart after a lost runtime still writes one `unsupervised` line, and a second restart adds none.

## how it is run

- **It starts by checking the claim about `error` lines** against every place the service records one. If an `error` line can be recorded while the runtime stays up, the work stops and asks.
- **A finding is worked only if it is in code this card changes.** Anything else is listed at handoff for the next pass, with no question to Michael.
- **Before a fix: could an operator hit this, and would he notice?** If not, it is listed, not fixed.
- **A second finding in the same function stops the fixing** and comes to Michael as a question about the rule, with no fix proposed.
- **The gates:** `make test`, all of `make checks` on the final code, and terminus on the working tree. `make e2e` is not needed, since no adapter changes. Run them from a disposable copy of the tree, so the Makefile's reinstall of the shim leaves Michael's running mega alone.
- **Documents:** the passage on turns and paging in `docs/current/mega.md`, and a changelog entry, a sentence or two for someone running mega.
- **Size.** `internal/service` was 5,966 non-test lines at `v0.1.0`. Counted to change: one predicate in the model, a line each in the paging index and in recovery, and one function on the page, with their tests and a check step. The report gives the figures afterwards.

## as built

Built on 2026-11-30. `internal/service` is 5,967 non-test lines against 5,966, the one line a comment in recovery. Checked at handoff: `go vet` passes with and without the `e2e` tag, and `go test ./... -count=1` passes.

- **The claim about `error` lines held.** Every one the service records is in `internal/service/live.go`: a failed launch, the three cases of an exit, and the wrong-session refusal. The refusal's line is written as the stop begins, and from then nothing the runtime says reaches the log. No adapter emits a runtime `error`.
- **`HistoryBoundary` is true for `stopped`, `error` and `unsupervised`.** The paging index needed only its comments changed.
- **Recovery asks for an `unsupervised` line itself,** and an existing restart test fails if it reads the wider rule.
- **The page needed more than the plan's "one function".** Widening its predicate alone put an ordinary release's "Runtime stopping" line in a turn block of its own. The page now splits a turn as the paging index does, only when the turn holds a prompt, a reply, an action or a request, with the stop lines going to the next turn. That is about 35 lines in `EventList.tsx`.
- **The fake shim gained two verbs,** `die` and `deaf`, since the fake ended every turn it interrupted and no release could cut one short.
- **Shown:** an index test for each status, a service test for a release and for an exit, each failing on the old rule first, and 15 steps in `checks/conversation.mjs`. Against the old page the turn after a cut one said "took 1h 0m".

`make test` and all of `make checks`, 635 steps, passed. `make e2e` was not run, since no adapter changed. Terminus on the working tree was `clean` twice, the second time, `92b71cefdfc2`, with no findings.
