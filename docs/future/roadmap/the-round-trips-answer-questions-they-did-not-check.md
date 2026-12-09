---
title: the round trips answer questions they did not check
state: evaluating
created: 2026-12-08
tags: [defect]
---

Two of the harness round trips in `internal/e2e` answer "Blue" to whatever is pending, without first checking that it is the question the test asked or that "Blue" is among its choices.

Captured by the planning agent from a terminus finding, so that it has a home now that the card that held listed findings is closed.

## what was found

Raised as blocking under `permissions-never-weakened` on pass 4 of the page batch (`a7210dc91afa`), on 2026-12-08. The batch changed nothing in `internal/e2e`; the files are as `4db50a8` left them.

- **Codex,** `codex_test.go`: it checks that the first thing pending is a question with at least one part, then answers "Blue" under that part's title. It does not check that it is the colour question, or that "Blue" is offered.
- **pi,** `pi_test.go`, originally accepted a dialog with any title and answered "Blue". The model words the title, but its subject can be checked. The [pi probe](../../../probes/pi/rerun.sh) already looks for `[Cc]olou?r` before answering.
- **Claude,** `claude_test.go`, originally searched the payload for the expected question text. After pass `c4752309e6aa`, all three trips use `colorQuestion` to check the question and its offered labels before answering.

## what it comes to

No permission is weakened: these are answers to questions the tests ask themselves, on disposable fixtures, and no tool approval is involved. An unexpected question would be answered "Blue" and the trip would fail at its reply check, not pass. So the gap is a failure reported one step late and for the wrong reason.

## the fix, as the implementer named it

Before answering, assert what can be asserted: for Codex, the colour question and "Blue" among its choices; for pi, "Blue" among the choices. Then `make e2e` for those two harnesses, which costs model turns, and is why this was not worked in a batch that changed nothing an adapter does.

## the HTTP ruling, reversed on 2026-12-09

The HTTP change was first declined because the answer route has its own tests in `internal/server`. Michael reversed that ruling on pass `fb92c12446b9`. The `permissions-never-weakened` quality requires a test driving a real harness to answer through the same API a browser uses. That includes choosing an option. Claude and Codex now post their question answers through `s.post`, as pi already does.

## the plan, 2026-12-09

Planned with `the-background-badge-does-not-say-last-known`, as one handoff; that card says how the batch is run. The implementation and its checks are recorded in the [December 9 journal](../../journal/2026-12-09.md#the-background-badge-and-the-question-round-trips-implementation-agent).

### what changes

- **The choices.** Each trip checks for one question offering exactly “Red” and “Blue”, in either order. The labels come from `questions[0].options`.
- **The question text.** `TestClaudeRoundTrip` requires “Which color do you prefer?” exactly. `TestCodexRoundTrip` looks for “color” in the question. `TestPiRoundTrip` looks for “color” or “colour” in the dialog's title. Both substring checks ignore case.
- **Each failure says the question was not answered,** as the Claude trip's does, so a trip that stops here reads as a refusal to answer and not as a wrong reply.
- **Nothing an adapter does changes,** and no row of the map in `internal/e2e/map.go`.

### the run

- **All of `make e2e`, not the two trips alone.** Claude Code on this machine is 2.1.339 and the tested range ends at 2.1.337, so mega's start line already calls it newer than tested, and `AGENTS.md` says that is when the round trips are run. A run that admits 2.1.339 widens `harness.Tested` in this change and puts its summary line in the day's journal.
- **A round trip that fails on the new build is tried on `HEAD`.** The same failure there is the build's: capture a card and leave the range.
- **It costs model turns on all three harnesses.** Michael can cut it to the two changed trips, `go test -tags e2e -run 'TestCodexRoundTrip|TestPiRoundTrip'` with the fixtures set, which admits no build and leaves the range as it is.

### to bring back, not decide

- **If Codex's question arrives without choices,** or pi's select carries none, say so before weakening the check: the card's fix assumes both carry them.
