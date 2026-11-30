---
title: Claude's interruption record is adopted as a prompt
state: evaluating
created: 2026-11-30
tags: [defect]
---

Adopting a Claude session in which a turn was interrupted shows Claude's own interruption record as one of the operator's prompts. The Claude adapter is to recognise that record on import and pass it through as native bookkeeping, as it does a synthetic reply, and the round trip and the version driver are to check that an adopted snapshot's prompts are exactly the ones that were sent.

One of the two things before the first tag, with `first-tagged-release`. The card is the whole plan; there is no work order. What was seen is at the end, as it was captured.

## why now

Interrupting Claude in the middle of a tool call is ordinary in a terminal, so adopted sessions are likely to show these rows today, as words the operator never typed. It is a fault an operator can see. The version driver reports it as its one failing step, 64 of 65, and terminus raises the round trip that misses it as blocking.

This card adds a pattern to the adapter's sorting of a transcript. Whether that sorting should exist at all is the card `adoption-does-not-sort-claudes-bookkeeping`, on the horizon. This one fixes the visible fault in the way the adapter already works, and changes nothing else about it.

## it starts by observing

- **The wordings.** `probes/claude` has scenarios that interrupt a turn with a permission pending and with a tool running (`int-permission.json`, `int-active.json`). Run what is needed to see the record Claude writes for each, and for an interrupt with no tool use, where the text is expected to be `[Request interrupted by user]`. Read the record's shape and its text, and nothing else of the transcript.
- **The live stream.** Whether the stream ever delivers the record to the shim, or whether only the transcript holds it, as with "No response requested.".
- **Record both** in `docs/research/harness-capabilities.md`, with the build's version and the Agent SDK's.

If a wording varies with something in it, a tool's name or a count, or if there are more than a handful, the work stops and asks.

## what changes

- **The mapping.** In `internal/harness/claude/mapping.go`, a user record whose whole content is one of the observed texts becomes a native event, beside the synthetic reply. The match is on the whole content, exactly. If the stream delivers the record, the live path maps it the same way.
- **The round trip.** `TestClaudeInterruptedTurnStaysOutOfSpeechOnAdoption` checks that the snapshot's prompts are exactly the ones it sent and that the known replies are in speech. It reads no text of Claude's. Its row in `internal/e2e/map.go` says what it now checks.
- **The driver** is not changed. Its step passes once the mapping is in.

## what is accepted

A prompt the operator typed that is exactly one of those texts would be passed through as bookkeeping when its session is adopted. Nothing guards against that.

## what does not change

How any other record is sorted. The labels there are. What a live conversation shows, unless the stream turns out to deliver the record. Everything else.

## how it is shown

- a mapping test for each observed text, failing first, and one for a prompt that only contains the text among other words, which stays a prompt;
- the round trip, which fails on the interruption record before the mapping and passes after;
- the version driver, run once on the installed build: 65 of 65.

## how it is run

- **A finding is worked only if it is in code this card changes.** Anything else is listed at handoff for the next pass, with no question to Michael.
- **Before a fix: could an operator hit this, and would he notice?** If not, it is listed, not fixed.
- **A second finding in the same function stops the fixing** and comes to Michael as a question about the rule, with no fix proposed.
- **The gates:** `make test`, all of `make checks` on the final code, `make e2e`, since the Claude adapter changes, with the versions and every skip named, the driver's one run, and terminus on the working tree. Run them from a disposable copy of the tree, so the Makefile's reinstall of the shim leaves Michael's running mega alone.
- **Documents:** the capability report, the adoption passage in `docs/current/mega.md` if it lists what is sorted out of speech, and the changelog.
- **Size.** `internal/service` was 5,966 non-test lines when the batch for pass 7 was built, and this card is not expected to change it. The report says what the adapter gained.

## as built

Built on 2026-11-30. `internal/service` is unchanged at 5,966 non-test lines, and the Claude adapter went from 2,150 lines to 2,183. Checked at handoff: `go vet` passes with and without the `e2e` tag, `go test ./... -count=1` passes, and nothing outside the adapter reads either text or the new label.

- **Two wordings, both fixed text,** on Claude Code 2.1.331 with Agent SDK 0.3.318: `[Request interrupted by user for tool use]` when a tool was in play and `[Request interrupted by user]` when none was. `probes/claude/run-interrupts.sh` is the rerunnable script that showed them.
- **The live stream does deliver the record,** before the turn's result. It already showed live as an unnamed native event, so a live conversation only gains a name for it, `user/interrupted`.
- **The accepted risk is smaller than the plan said.** The record's content is a list holding one text block, and a prompt, typed or sent by mega, is stored as a plain string. So a typed prompt that is exactly one of the texts stays a prompt.
- **The round trip checks that the adopted snapshot's prompts are exactly the three it sent,** in order, and that the known replies are in speech. On the old mapping it fails with four prompts. It no longer checks that nothing extra is in speech, and its name still says speech.
- **The version driver passes 65 of 65,** unchanged.
- **A gotcha for the probes:** 2.1.331 refuses a plain `sleep 40` and runs it in the background, so `int-active.json` no longer interrupts a running command. `int-active2.json` does.

`make test`, all of `make checks`, 620 steps, and `make e2e` passed, with all three builds admitted again. The last terminus review, `2926ce1f0044`, was `not_clean` on findings listed for the next pass on `harden-requests-stops-and-restarts`.

Seen along the way: when a background job finishes, Claude writes a user record holding a `<task-notification>`, which adoption would show as a prompt. It is noted on `adoption-does-not-sort-claudes-bookkeeping`.

## what was seen, as captured

Adopting a Claude session in which a turn was interrupted with an approval pending shows Claude's own interruption record as one of the operator's prompts.

**What was seen,** on Claude Code 2.1.331 with Agent SDK 0.3.318, in one run of the version driver (`probes/versions/claude.sh`) on 2026-11-30, during the batch for pass 7 on `harden-requests-stops-and-restarts`. The driver interrupts a turn while a Bash approval is pending, never answering it, and later removes the conversation and adopts its session.

- Claude writes a user message whose text is `[Request interrupted by user for tool use]` into its transcript after the interrupted tool use.
- It carries no `isMeta`, no `origin` and no other flag. Its message has only `role` and `content`, an array holding that text. Only the text tells it apart.
- Adoption maps it as an operator prompt: a `user` event of native origin, between the two prompts around it. In that run it was the fourth of seven prompts, where the driver had sent six.
- The driver's adoption check now asks that the snapshot's prompts be exactly those it sent, as the round trip's check does since 2026-11-27. It fails on this, and reports 64 of 65 steps passed. Michael's ruling, 2026-11-30: the driver keeps the honest check and reports the failure until this card is built.

**What is not yet known.**

- Whether the live stream ever delivers this record, or whether, like "No response requested.", only the transcript holds it.
- What other wordings it has. For an interrupt with no tool use, Claude writes a different text, `[Request interrupted by user]`. That wording was not seen in this run, and there may be others.

**Why the round trips do not catch it.** `TestClaudeInterruptedTurnStaysOutOfSpeechOnAdoption` interrupts a turn with an approval pending and adopts the session afterwards, but it checks only the assistant speech: that the known replies are there and that "No response requested." is not. It never looks at the snapshot's prompts. The idle-switch round trip does check that the prompts are exactly those sent, but its session has no interrupt. That round trip also matches Claude's "No response requested." text itself, the kind of check `protocol-confined-to-adapters` asks to keep inside the adapter.

Telling the record apart means the Claude adapter recognising Claude's own text on import, as it already maps a synthetic reply to the native event `assistant/synthetic`. Observing it first, as the unknowns above ask, comes before choosing the mapping.

**The round trip's rewrite is part of this card,** by Michael's ruling of 2026-11-30 on terminus's `claude-interruption-round-trip-interprets-native-marker` (blocking, `protocol-confined-to-adapters`). `TestClaudeInterruptedTurnStaysOutOfSpeechOnAdoption` decides that the synthetic interruption stayed out of speech by matching Claude's phrase "No response requested." in mega's normalized messages. When this card is built, that round trip checks as the idle-switch round trip and the version driver do: the snapshot's prompts are exactly the ones it sent, and the known replies are in speech. It would fail today on the interruption record, so the check and the mapping land together, and `make e2e` stays green until then.
