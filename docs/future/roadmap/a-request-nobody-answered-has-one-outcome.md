---
title: a request nobody answered has one outcome
state: horizon
created: 2026-11-30
tags: [story]
---

A request can end in six ways in mega's record: answered, unconfirmed, and four that all mean nobody answered it: aborted, expired, unanswered and lost. The question for this card is whether the four need telling apart, and with it whether mega should relay a pi dialog at all.

One of three places where mega reconstructs something a harness knows and does not tell it, named on 2026-11-30. See `mega-stops-mirroring-claudes-settings` for how they came up. Each is a product decision, and not polish.

## what mega reconstructs

Claude and Codex signal how a request ended. pi does not: a dialog with a time limit ends silently in pi, and the adapter infers it from a timer of its own. So for pi the choice among the four outcomes is the adapter's inference, made from whichever of a deadline, an abort, an exit and a late answer it sees first.

## why it cannot be exact

Two of those can fall within the same moment, and an inference can always be made one step finer. The batch for pass 7 drew six findings on this one question, in a row, each exposed by the fix before it. The canon's `pending-requests-distinct-from-history` now says the question is not a finding.

## what weighs against the machinery

Michael, 2026-11-30: "i don't think i've ever seen a pi dialog in real world use." pi raises no dialog itself; only an extension can. His pi has none that does, and every pi dialog mega has handled came from the test fixture. About 60 lines of the pi adapter are about dialogs and about 27 about deadlines and timers, and two of pi's seven round trips are about a dialog.

One more place the record is off, found on 2026-11-30 while "answering a question moves the last instructed pointer" (a card closed on 2026-12-08) was built: Dismiss on a pi dialog is recorded with the outcome `answered`, and its row in the history reads "Question: answered". It was left as it is, and a dismissal moves the last-instructed marker as an answer does.

## directions, not designs

- **One outcome for not answered.** The record says a request was not answered, and a note says why where mega knows. The pairs a reviewer can test against each other go.
- **Mega does not relay a pi dialog.** It cancels one at once and says so. Pending pi requests, deadlines, Dismiss and both dialog round trips go. The cost is that pi with a gating extension cannot be used through mega, since every gated command would be refused.

The second is the larger, and it is a statement about what mega supports. Neither is sized.
