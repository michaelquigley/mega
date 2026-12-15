---
title: strange streaming in claude
state: horizon
created: 2026-11-28
tags: [defect, spike]
---

i've noticed several times now that when claude starts streaming text, the output in the ui seems to start from some strange starting point... or it otherwise starts showing inaccurate text. when the agent is done, the text snaps into the correct shape.

update 20261215: i figured out when this happens... if i switch to a conversation in the middle of it streaming, the results start streaming in the middle. once the message is complete, the entirety is displayed.

## the look, 2026-12-02

Michael, 2026-12-02: yes to a look now. This section is the plan for it; there is no work order. Find out what he is seeing, show it in a check that fails, and fix it if the fix is small. The journal of 2026-11-30 said a look was starting, and nothing records one.

### how the text gets to the page

- **The Claude adapter** passes on each `text_delta` of a top-level partial message as it arrives (`delta` in `internal/harness/claude/mapping.go`). Thinking and a subagent's text are dropped.
- **The service** publishes it on the stream as `{conversation_id, delta}`. It is never stored and never replayed.
- **The page** keeps one string for the open conversation and adds each delta to it (`ui/src/App.tsx`, the `frame.delta` branch). `mergeEvents` in `ui/src/log.ts` empties the string when an `assistant` or `turn_end` event is merged.

### leads, from reading and not from a run

1. **A read that lands during a reply empties the text so far.** `mergeEvents` empties the string when any event in the batch it merges is an `assistant` or a `turn_end`, whether or not the page already held that event. The opening read, a reconnect's read and switching native events on all go through it, and nearly every read holds an older reply. The reply then goes on from the middle, and is right when it lands.
2. **A conversation opened during a reply starts from that moment.** Deltas are kept only for the open conversation and nothing replays them, so opening one, or coming back to one, while its reply arrives shows the reply from there. The guide says a streaming reply is shown "from its first character", which the page cannot keep for one it opened late.
3. **One string holds the whole turn's text until a reply lands.** If Claude's partial messages bring the next text before the event that ends the last, the two run together. Whether they can is not known.
4. **Why Claude.** None of the first three is Claude's alone. Either he mostly watches Claude, or there is a cause in the bridge or the adapter that this list does not have. `central-application` notes that the one-route trial saw the start of a streaming reply cleared while a read was slow.

### what the look does

- **Reproduce each lead with the fakes,** in the `conversation` suite, as a step that fails on today's tree: a read landing during a dripped reply, a conversation opened during one, and one come back to. `reconnectable(page)` in `checks/lib/mega.mjs` already drops and holds a page's stream and reads.
- **Watch real Claude turns,** in a disposable fixture: a reply, a reply after a tool call, and a reply after thinking. Log the order of the stream's frames, deltas against events, with lengths and kinds only. No transcript text goes into the report.
- **Ask Michael which it is,** if more than one reproduces: whether he sees it while watching a conversation or on arriving at one, and whether Codex and pi do it.

### what may be fixed in the same handoff

A fix that stays in the page: `mergeEvents` emptying the string only for a reply the page did not already hold, and whatever a step above shows beside it. Each with its failing step first.

### what comes back as a question

Anything that needs the service to hold a reply in flight, so that a page opening late can be given its start. That changes the rule that streaming text is never kept, and it is a design decision. So is saying on the page that a reply was joined part-way.

### how it is run

- **A finding is worked only if it is in code this card changes,** and only if an operator could hit it. A second finding in the same function stops the fixing and comes to Michael.
- **The gates:** `make test`, all of `make checks` on the final tree from a disposable copy, and terminus on the working tree. `make e2e` only if the adapter or the bridge changes.
- **The browser.** The suites run Chromium and Michael's is LibreWolf. If nothing reproduces in Chromium, say so before concluding anything.
- **Documents:** the guide's sentence on the streaming reply, the checks guide, and a `FIX` in the changelog if what he saw is fixed.

## deferred, 2026-12-02

Michael, the same day, asked whether the look should go in before `v0.1.1`: "we can defer the strange streaming issue... that rarely happens... when i noticed it, i just threw a card on the board."

So nothing is handed off, and the card rests in horizon. The plan above stands for when it is picked up, and the two leads in it are still unrun.
