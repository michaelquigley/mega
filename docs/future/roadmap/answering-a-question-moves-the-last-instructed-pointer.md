---
title: answering a question moves the last instructed pointer
state: evaluating
created: 2026-11-19
tags: [enhancement]
---

when an agent asks a question, answering the question should move the last instructed pointer.

## notes from the planning agent, 2026-11-19

- **This changes a rule Michael set on 2026-11-17** for the marker of the agent last instructed: "i would count a prompt of any kind, and nothing else." The service's test for it is `instructs` in `internal/service/live.go`: a user event mega sent. An answer to a request is not one today.
- **Which answers.** An answer to a question is the case named. To settle: whether Allow or Deny on a permission counts too, or only an answer that says something.
- **One case moves by itself.** After "a codex question is a message", a Codex question asked in a message is answered in the reply box, which is a prompt and already counts.
- **Size.** Small, and on one surface. It can ride between two pieces of `simplify-the-core`.

## the plan, 2026-11-30

Built with `copy-question-blocks` as one batch, the first after `v0.1.0`. This section and that card's are the batch's whole plan; there is no work order.

Michael, 2026-11-30: "when i paste the design agent's answer into the 'type your own' answer block, i'd like to have the last instructed pointer follow (also if i answer any question in a question block)." And on approvals: "i think only a question. approvals haven't felt problematic in real use."

### what changes

- **Answering a question instructs the conversation.** The marker of the agent last instructed moves when a question is answered, by a choice or by an answer of one's own, as it does for a prompt.
- **One test says what instructs:** `instructs` in `internal/service/live.go`. Beside a prompt mega sent, it is true for a `request_resolved` line whose request is a question and whose outcome is `answered`. It is read where the marker is rebuilt from a log and where a line is recorded.
- **The time is the answer's,** the time of that line.

This changes the rule Michael set on 2026-11-17, "i would count a prompt of any kind, and nothing else."

### what does not move it

An approval, allowed or denied. A question that ended any other way: aborted, expired, never answered, lost, or sent and never confirmed.

A pi dialog dismissed does move it. Michael, 2026-11-30, when the build found a dismissal recorded as `answered`, the same line as an answer: "a dismissal counts. No change to what the log holds, and no new outcome. Dismissing a pi dialog moves the marker as an answer does, because it is recorded as one." How a dismissal is recorded, and its row reading "answered", are older than this batch and are not changed by it.

### what does not change

What the log records: the line was already written, with the request's kind and its outcome. So an older log is read the same way, and nothing is owed for `v0.1.0`. A Codex question asked in a message is answered in the reply box, which is a prompt and already counts.

### how it is shown

- answering a question, by a choice and by an answer of one's own, moves the marker to that conversation, and the marker is the same after a restart;
- allowing an approval and denying one each leave it where it was;
- the side panel's marker follows, in the `side` suite.

### how the batch is run

- **A finding is worked only if it is in code this batch changes.** Anything else is listed at handoff for the next pass, with no question to Michael.
- **Before a fix: could an operator hit this, and would he notice?** If not, it is listed, not fixed.
- **A second finding in the same function stops the fixing** and comes to Michael as a question about the rule, with no fix proposed.
- **The gates:** `make test`, all of `make checks` on the final code, and terminus on the working tree. `make e2e` is not needed, since no adapter changes. Run them from a disposable copy of the tree, so the Makefile's reinstall of the shim leaves Michael's running mega alone.
- **Documents:** what instructs, in `docs/current/mega.md` and the glossary, and the copy controls where the guide describes a question's card. The changelog gets one entry for each, a sentence or two for someone running mega.
- **Size.** `internal/service` was 5,967 non-test lines when `a-runtimes-exit-starts-the-next-turn-afresh` was built. The report gives the figure afterwards.

## as built

Built on 2026-11-30, with `copy-question-blocks`. `internal/service` went from 5,967 non-test lines to 5,980. `instructs` is the one test, and the service applies it to every line it writes and when it opens a log, so the separate step where a prompt is sent is gone. A dismissed pi dialog moves the marker, as ruled above. The first terminus review raised one finding in the batch's own test, which pressed Allow on an approval only to show the marker stays put. The Allow case was removed and Deny kept, so that an approval leaves the marker is shown for Deny alone. The second review was `clean`.
