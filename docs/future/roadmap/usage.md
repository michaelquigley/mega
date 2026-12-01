---
title: usage
state: evaluating
created: 2026-11-27
tags: [feature, spike]
---

it would be super helpful if mega could provide:

- the usage against the plan limits for claude and codex.
- the context usage in each session.

## the spike, 2026-11-30

Michael, 2026-11-30: "the goal is to have visibility into the context usage in a session, and to also have a way to know where we are with our plan limits for both claude and codex subscriptions."

This section is the plan for a spike, and for nothing built into mega. It finds out what each harness reports, and ends with a proposal for Michael to rule on. There is no work order.

### what is already known, from reading and not from a run

- **Claude, context use.** The bridge already asks for `getContextUsage` when a session starts with no prompt, and keeps only the model from it (`shim/claude/shim.mjs`). The SDK's types name a response with a total, a maximum and a percentage, by category.
- **Claude, plan limits.** The stream sends `rate_limit_event`, which the capability report lists as seen and says nothing more about. The SDK's types name a utilization, a time it resets, a type of limit, and several fields about overage.
- **Claude, a turn's cost.** Each turn's `result` carries `total_cost_usd` and `usage`.
- **Codex, tokens.** `thread/tokenUsage/updated` arrives, and the adapter drops it as transport chatter (`internal/harness/codex/runtime.go`).
- **Codex, plan limits.** The notes name `account/rateLimits/updated`. Whether there is a read that answers without a turn is not known.
- **pi is out of this.** Michael, 2026-11-30: "we don't need to worry about this for pi. pi is mostly used with local models, and when it's not it's used with subscriptions that claude and codex cover."

### what the spike finds out

For Claude and for Codex, on the installed build:

- **Context use:** what call or message gives it, what fields it holds, whether it can be had with no turn and in the middle of one, and how it stands against the model's window.
- **Plan limits, for Claude and Codex:** what gives them, which limits there are, such as a five-hour and a weekly one, what fields each holds, whether they can be read with no turn, and how often they arrive.
- **How fresh each is:** pushed as it changes, sent with each turn, or only on asking.

### how it is run

- **It starts from the protocols' own types:** the Agent SDK's type files, and Codex's generated protocol types. Names and shapes come from there first.
- **Then one observation for each of the two,** against the disposable fixtures, through a probe under `probes/` that stays in the repository. Say how many model turns each cost.
- **Record shapes, not figures.** Field names, types, and which limits exist. No utilization, token count, cost or account detail from Michael's login goes into the report, the probe's committed files or the journal. The probes' logs stay git-ignored.
- **Record what was seen** in `docs/research/harness-capabilities.md`, as a dated entry with each build's version.
- **Nothing is built into the service, the adapters or the page.** No global configuration is changed and no harness is upgraded.

### what it ends with

A proposal, brought to Michael and not built:

- what mega can show for Claude and for Codex, and what it cannot;
- where each would live: context use belongs to a conversation, and a plan limit to a harness across all of them;
- whether any of it is recorded or only shown. A new line in the log owes a conversion or a stated rule since `v0.1.0`, so the proposal says which it asks for and why;
- what stays honest when a figure is stale: the last report, and when it was made.

## what the spike found, 2026-11-30

The observation is in `docs/research/harness-capabilities.md`, "Observation (2026-11-30): context use and plan limits", with the probes `probes/claude/usage.mjs` and `probes/codex/usage.mjs`. Claude Code 2.1.331 with Agent SDK 0.3.318 cost two model turns, because a first run's summary got two relations wrong and was run again. codex-cli 0.172.0 cost one. Older probe logs, counted for how often each push arrives, cost none.

- **Claude, context use.** `getContextUsage({detail: 'summary'})` answers with no turn, idle or mid-turn, in under 50 ms. It gives `totalTokens`, `maxTokens` (the model's window) and `percentage`, an integer that is the rounded ratio, with categories and `autoCompactThreshold`. Each assistant message also carries `usage`, which agrees with it to within 5%. So the stream pushes a figure with every model response, and the answer can be asked at any moment.
- **Claude, plan limits.** Two sources, neither quite settled.
  - **The SDK's experimental usage call** answers with no turn in under 300 ms. It gives every window the server knows by name, `{utilization 0-100, resets_at}`, and the server's own rows, `limits[]`, which the types say a client should show as sent. Its name says not to rely on it yet.
  - **`rate_limit_event`** is pushed only when the information changes, none to two times in a turn, near its end. The windows are in `unifiedWindows`, which the types do not declare, with utilization as a fraction of 1.
- **Codex, context use.** `thread/tokenUsage/updated` is pushed with each model response, with `last.totalTokens` and `modelContextWindow`. A resume with no turn pushes it at once, with the last figure. Nothing answers it on request.
- **Codex, plan limits.** `account/rateLimits/read` answers with no thread and no turn in about half a second. It gives `primary` and `secondary` windows `{usedPercent, windowDurationMins, resetsAt}` per limit id. `account/rateLimits/updated` is pushed with each model response, beside the token usage.
- **Which windows exist.** On Michael's logins both harnesses report only a weekly window, and Claude one more, weekly, for a single model. Neither reports a five-hour window now. Both name their windows, so whatever is shown follows what they send.
- **What mega does today.** Claude's `rate_limit_event`, each `result` (with its cost and per-model usage) and each assistant message's `usage` already reach every Claude conversation's log whole, in `raw`. Nothing reads them. The idle launch asks `getContextUsage` and keeps only the model. The Codex adapter drops both pushes.

## the proposal, 2026-11-30

For Michael to rule on. Nothing is built.

**What mega can show.**
- **Context use, on every Claude and Codex conversation with a runtime up:** how much of the model's window is in use, as a percentage of the window and its size, such as "context 41% of 200k". Claude's is its own `percentage` and `maxTokens`. The shim asks at the idle launch's `ready` and after each assistant message and each `result`. Codex's is `last.totalTokens` over `modelContextWindow`, from each push and from the one a resume brings.
- **Plan limits, for Claude and for Codex:** each window the harness reports, with how much is used and when it resets.
  - **Codex** is read with `account/rateLimits/read` on a short-lived app-server, as discovery runs one, so it needs no conversation. Pushes from any running Codex runtime are merged in between reads.
  - **Claude** is read with the experimental call, through a new shim verb that starts an idle session and never prompts it, as `models` does. That leaves no transcript and needs no conversation. While a Claude runtime runs, the shim asks the same call after each `result`.

**What it cannot show.**
- **A five-hour window,** while neither harness reports one for these logins.
- **Context use with no runtime.** Neither harness answers it then. The page shows the last figure with its time, or "not known" when there is none since mega started. Start, which costs no turn, brings it.
- **Claude's plan limits once the experimental call changes or goes.** The SDK is pinned in the shim, so that happens only when mega moves the pin, and the round trip below catches it. A failed read says so, and nothing guesses a figure.
- **Left out on purpose:** cost, plan names, credits, extra usage and spend. None was asked for, and the last four are account detail.

**Where each lives.**
- **Context use belongs to a conversation:** one item on the header's fact line, beside the runtime state. Its title says when the figure came and whether it came during a turn.
- **A plan limit belongs to a harness across all its conversations:** a field on the workspace read's `harnesses` entry. It shows as one compact line per harness at the foot of the side panel, such as "Claude weekly 41% · Codex weekly 12%". Each line's title gives the reset time and when the figure was read. The version panel, which already lists the harnesses, shows each window in full. None of it is attention: it raises nothing, and nothing goes on the rail.

**Recorded, or only shown.** I propose shown only. The figures are kept in the service's memory, per conversation and per harness, and served in the workspace read. Nothing new is written to a log or to the registry, so no conversion and no rule is owed under `v0.1.0`'s rule. After a restart, a plan limit is read again on demand, and a conversation's context comes with its next start. The adapters report through a new call on the sink, not as events, so the Codex pushes stay out of the log as they are today. Claude's `raw` lines keep holding what they already hold, and nothing reads them.
- **The other way,** if Michael wants a conversation's context known with no runtime after a restart: a `context` field on `turn_end`. The rule stated with it would be that a `turn_end` without one, from any earlier build, has no figure and shows "not known". Nothing is converted.

**What stays honest when a figure is stale.**
- **Every figure carries when it was reported and where from:** a read, a push, or the last response of a turn.
- **A plan window whose reset time has passed** shows "reset at 14:00, not read since" in place of its old percentage.
- **A conversation's context from a stopped runtime** shows "at the last turn, 14:02".
- **Refreshing.** Plan limits are read when the page asks: as the panel opens, from a refresh control, and after a turn ends. They are never read on a timer, since each Claude read starts a process.

**Questions for Michael.**
1. Claude's plan limits from the experimental call, read on demand (proposed), or only from `rate_limit_event`'s undeclared `unifiedWindows`, which arrives only when the figure changes, during a running conversation's turn?
2. Shown only (proposed), or context recorded on `turn_end` with its rule?
3. Context as a share of the whole window (proposed, and Claude's own figure), or as a share of what is left before Claude compacts?
4. Plan limits at the side panel's foot and in the version panel (proposed), or somewhere else?

**If it is built,** each adapter's change to what mega asks of its harness gets a round trip and its row in the map in `internal/e2e`. The round trips: Claude's context answer and usage read, and Codex's token push and limit read.

## the build plan, 2026-11-30

This section is the implementer's whole plan for building it; there is no work order. It replaces the proposal above where they differ.

Michael, on where things go: "obviously the context usage belongs on each conversation." And: "i kind of wonder if the plan limits should be an item on the side panel. we're going to be starting to build lots of 'pop-out' and other types of conditional ui on the side panel... and the plan limits should probably be there?"

On where the limits come from: "if the plan limits are arriving continually through the conversation, i was thinking the side panel ui would just collect them globally from whichever conversations they arrive?" And of the shape below: "that sounds ideal."

### the rule

Mega shows what Claude and Codex report as conversations run, and when each report arrived. Nothing is read on a timer, nothing is started to read a figure, and nothing is recorded.

So three things in the proposal are out: the SDK's experimental usage call, a shim command that starts a session to read limits, and a refresh control.

### step 1: context use, on each conversation

- **Codex** pushes `thread/tokenUsage/updated` with each model response, and again when a thread is resumed. The adapter passes on the tokens in use and the model's window, where it now drops the update.
- **Claude.** The bridge asks `getContextUsage` for its summary at an idle start today. It asks again at each turn's end, on the conversation's own session, and passes on the total, the window, Claude's own percentage, and where Claude says it will compact and whether that is on. The turn's end is relayed first. The ask never holds it back, and an ask that fails or runs long is dropped.
- **One new callback on `harness.Sink`** carries it as plain fields. The service keeps the last report for each conversation in memory, with when it arrived, as it keeps a runtime's MCP servers.
- **The workspace read carries it on the conversation,** and the header shows one item, such as "context 41% of 200k". Its tooltip says when the figure was reported and, for Claude, where it will compact.
- **The figure is the share of the whole window,** for both.
- **A runtime that stops keeps its last figure,** with its time, while mega runs. After mega restarts a conversation shows none until its runtime reports again.

### step 2: plan limits, on the side panel

- **Codex** pushes `account/rateLimits/updated` with each model response. It is sparse: it is merged into what is held, and a null in it clears nothing.
- **Claude** pushes `rate_limit_event` near a turn's end when the figure has changed, so a turn brings none, one or two. On 2.1.331 the windows are in `unifiedWindows`, which the SDK's types do not declare, as a fraction of 1. The adapter takes them where they are there. Where they are not, it passes the limit's status and the time it resets, with no figure.
- **A second callback on `harness.Sink`** carries the windows as plain fields: a name, how full, when it resets and its status.
- **The service keeps, for each harness, the last report of each window,** from whichever conversation brought it, with when it arrived. It is in memory, and the workspace read carries it on the harness.
- **The side panel has an item at its foot that opens a pop-out,** with a section for each harness: each window, how full it is, when it resets, and when the figure arrived. A harness with no report since mega started says so. A window whose reset time has passed says "reset at …, not reported since", and not its old figure.
- **The pop-out is a small piece of its own,** so the next items on the side panel can use it.
- **Nothing here raises attention.**

### what does not change

What a log holds. Claude's events already reach the log as native lines, and nothing new is written, so nothing is owed for `v0.1.0`. pi, which reports neither. Attention. How a turn ends.

### how it is shown

- **The adapters' mapping, from made-up figures:** a test for each report, the sparse merge, Claude's event with and without its windows, and the fraction made a percentage.
- **The service:** two conversations of one harness each bring a report, and the newest of each window is held.
- **The fakes send both reports,** so the checks can show the header's item, the pop-out, a harness with no report yet, and a window past its reset time.
- **The round trips, with no model turn added:** context use arrives after a turn for Claude and for Codex, and Codex's limits arrive with a response. Claude's limits have no round trip, since a turn may bring none, and the row in `internal/e2e`'s map says so.

### how it is run

- **In two steps, each handed off to Michael** and committed before the next, so he can use the first while the second is built.
- **No figure from Michael's logins** goes into a test, a fixture, a check or the report. Made-up figures only.
- **A finding is worked only if it is in code this card changes.** Anything else is listed at handoff, with no question to Michael.
- **Before a fix: could an operator hit this, and would he notice?** If not, it is listed, not fixed.
- **A second finding in the same function stops the fixing** and comes to Michael as a question about the rule, with no fix proposed.
- **The gates, for each step:** `make test`, all of `make checks` on the final code, `make e2e` with the versions and every skip named, since both adapters change, and terminus on the working tree. Run them from a disposable copy of the tree, so the Makefile's reinstall of the shim leaves Michael's running mega alone.
- **Documents:** the header and the side panel in `docs/current/mega.md`, its HTTP reference for the two new fields, the glossary if it gains a term, and the changelog, one entry a step, a sentence or two for someone running mega.
- **Size.** `internal/service` was 5,980 non-test lines when the batch before this was built. The report gives the figure after each step, and what the adapters, the bridge and the page gained.

## step 1 as built, 2026-11-30

Context use is built. `internal/service` went from 5,980 non-test lines to 6,008. The Claude adapter gained 22 lines, the Codex adapter 25, the bridge 38, the page 70, and the new type in `internal/model` is 34. Checked at handoff: `go vet` passes with and without the `e2e` tag, `go test ./... -count=1` passes, and nothing writes the figure to a log or the registry.

- **The item is at the end of the header's first line,** such as "Claude Code · v2.1.331 · context 41% of 200k".
- **Codex can leave the window blank.** The header then shows the tokens alone, such as "context 12k tokens".
- **The bridge asks after the turn's end has been passed on, and at an idle start.** An ask that fails, takes more than five seconds, or answers after the runtime has exited is dropped.
- **A stopped runtime keeps its figure,** and the tooltip adds that the runtime has stopped since. Start brings a figure with no turn.
- **The `panel` suite compared the header's first line exactly** in two places, and now leaves the new item out of that comparison.

`make test`, all of `make checks`, 661 steps, and `make e2e` passed, with no round trip skipped and no range changed. Terminus on the working tree was `clean` twice with no findings.

Listed at handoff, none of them this card's: the README's picture was not remade and would now show the item; a comment in `internal/harness/harnesstest/fake.go` sits above the wrong function; and Codex left an empty `/tmp/.git` during the round trips again, which the two cards on that hold.

## a correction to step 1, 2026-11-30

The item was built into the conversation's header, as the spike proposed and the plan repeated. Michael restarted on it and could not find the figure. The header is at the top of the conversation and scrolls out of view with its history, so in a long conversation, read from the bottom, it is never on screen. Michael, once he had scrolled up to it: "that's the most useless possible location for that information."

It moves to the control bar, which is always in view, beside the model, the effort and the mode, with the same label and tooltip. The header's facts line goes back to the harness and its version. Nothing in the service, the adapters or the bridge changes. It is handed off on its own, before step 2.

The header's own comment in `ConversationView.tsx` says what belongs where: identity that is rarely consulted in the header, and what the operator acts on or needs to notice on the control bar. The plan did not read it.

### as built

Built on 2026-11-30 and handed off on its own. The item is the first thing on the right of the control bar, before the mode, the model and the effort, in the muted tone, with the same label and tooltip. The header's facts line is the harness and its version again. Only `ConversationView.tsx`, `InputPanel.tsx` and one style changed. A step in the `conversation` suite scrolls the history to its top and checks the item is still on screen. `make test` and all of `make checks`, 662 steps, passed.

Terminus on the working tree, `ecda487e3edf`, was `not_clean` on one finding in code this correction did not touch: `conversation-copy-check-answers-question`, in the check written for `copy-question-blocks`. It answers the fake's question with a choice to get an answered row to copy from. It is with Michael, as a question about the rule.

## pi's context use, 2026-11-30

pi was taken out of the spike whole on 2026-11-30, on the planning agent's reading of "we don't need to worry about this for pi". That was too wide. Michael, 2026-11-30: "for pi... i care about context usage, but not plan usage." And he pointed out that pi shows the figure in its own terminal.

So pi's plan limits stay out, and pi's context use comes in, as a step of its own after the correction to step 1. The build plan's line that pi "reports neither" no longer holds for context use.

### what is known, from pi's type files and not from a run

pi 1.6.1's RPC has a call for a session's statistics, `get_session_stats`. Its answer has an optional `contextUsage`: the tokens in the session, which the types call an estimate and which can be null, the model's window, and a percentage, which can be null.

Not known: whether it answers at a turn's end in the mode mega drives pi in, and what it gives on Michael's local model.

### what changes

- **It starts by observing,** through the pi probe, on pi's own default model: whether the call answers after a turn and at a start with no prompt, and the shape of what it gives. Shapes only, as in the spike. If it gives no figure on the local model, the work stops and says so.
- **The pi adapter asks at each turn's end,** after the turn's end has been passed on, and once when a runtime comes up, so a resumed conversation shows a figure with no turn. It passes the tokens, the window and the percentage on through the callback step 1 added. An answer with no tokens reports nothing. An ask that fails or runs long is dropped, and never holds a turn's end back.
- **Nothing in the service or on the page changes.** The item on the control bar shows for any harness that reports.

### how it is shown

- a mapping test from made-up figures, with and without tokens;
- an assertion on a pi round trip there already is, with no model turn added, and pi's row for the callback in `internal/e2e`'s map names it where it now gives a reason;
- the fake pi sends a report, so a check shows the item on a pi conversation.

It is run as the card's other steps are: the same three rules for a finding, the same gates with `make e2e`, since the pi adapter changes, and no figure from Michael's sessions in a test, a fixture or the report.

### as built, 2026-12-01

pi reports context use on the conversation's control bar at an idle start and after a turn. A resumed session shows its figure before the next prompt. Each ask holds one lock from fetching the figure through reporting it, so an older answer cannot overwrite a newer one.

The ordering test passed five times under the race detector at handoff. The implementer's final gates passed, including all 662 browser steps and all 26 harness round trips. Terminus `e6b2d31f4022` was clean with no findings. Step 2 follows Michael's commit of this step.

## step 2 as built, 2026-12-01

“Plan limits” opens from the foot of the side panel or from the rail. It shows the Claude and Codex windows reported by conversations since mega started. Each adapter supplies the window's readable name, its length when known, and any status. The page orders the windows by length and shows when each figure arrived. Once a window passes its reset time, its row gives that time until a fresh report arrives.

The adapter change resolves the finding about the page interpreting Claude's identifiers. The mapping, merge, service and wire tests passed again at handoff. The implementer's final gates passed, including 676 browser steps and all 26 harness round trips. Terminus `5165fe508627` was clean with no findings.
