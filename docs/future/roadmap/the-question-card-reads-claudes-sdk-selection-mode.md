---
title: the question card reads Claude's SDK selection mode
state: evaluating
created: 2026-12-09
tags: [defect]
---

In `internal/harness/claude/runtime.go`, the Claude adapter passes the SDK's entire `input["questions"]` array into the request payload. In `ui/src/components/RequestCard.tsx`, `QuestionForm` reads the SDK's `multiSelect` field to choose the controls and build the answer. Codex constructs mega's question and option objects in `internal/harness/codex/mapping.go`. Pi constructs them for its select and confirm dialogs in `internal/harness/pi/runtime.go`.

An operator would meet this selection-mode fault only if the SDK renamed `multiSelect` and mega took that SDK version. A question asking for several selections would show radio buttons, and choosing another answer would replace the first. The shim pins `@anthropic-ai/claude-agent-sdk` to `0.3.318` in `shim/claude/package.json`.

## What the question card reads

| Field in the SDK array | How the card uses it |
| --- | --- |
| `questions[].question` | Shows the question in the legend, groups its inputs, and keys both the local selections and the submitted answer by this text. Every question needs an answer before the card enables Answer. |
| `questions[].header` | Shows the optional tag before the question text in the legend. |
| `questions[].multiSelect` | True gives each option a checkbox and toggles its label in the selection. False or absent gives it a radio button and replaces the selection with that label. For each question the card appends any typed answer to the picked labels and joins the values with a comma and a space. |
| `questions[].options` | Renders the offered options in array order. An absent list supplies no option controls. |
| `questions[].options[].label` | Shows the option text, keys its control, and uses that same label as the value selected and sent. |
| `questions[].options[].description` | Shows the optional explanation beside the label. |

The card's copy controls also use these fields. `ui/src/question.ts` formats the question text, header and options in order, includes each option's description, and adds “Choose one or more.” for multiple selection.

## Proposed fix

Translate the SDK fields in the Claude adapter into mega's question shape, including an explicit selection mode owned by mega. Have the card and its copy controls read that shape. Keep the displayed questions, option order, single- and multiple-choice behaviour, and submitted answer values.

Terminus raised this under `protocol-confined-to-adapters` on passes `2e44100f4682` and `b98dec5781cd`. The badge and round-trip batch changed neither the Claude adapter nor the question card. Michael ruled to capture it as a separate unranked inbox defect.

## the plan, 2026-12-09

Planned with `the-release-dialog-shows-stale-background-jobs-as-running`, as one handoff; that card says how the batch is run. Nothing is built.

### the proposed fix above is not what is built

It renames `multiSelect` to a field of mega's own. A question's payload is recorded in the event log, and the history row's copy control reads `multiSelect` from it (`QuestionCopy` in `ui/src/components/Copy.tsx`, through `questionText` in `ui/src/question.ts`). So a rename changes what old logs hold, which owes a conversion or a stated rule, to guard against a rename the pinned SDK has not made. Michael, asked whether this was over-hardening, chose the small form.

### what changes

- **The Claude adapter builds the question's shape itself,** field by field, where it passed the SDK's `questions` array through whole (`request` in `internal/harness/claude/runtime.go`). It copies the six fields the page reads, each under the name it has today: `question`, `header`, `multiSelect`, and `options` with `label` and `description`. A field left out by the SDK is left out.
- **That shape is then mega's own,** as the Codex adapter's comment already calls it, "the same plain shape as any question request". All three adapters build it, and the SDK's field names are known only in the Claude adapter. The adapter's comment and the guide's sentence on a question's payload say so.
- **Nothing the SDK adds beyond those six is passed on or recorded.** A question recorded by an older build may hold more, which nothing reads; the guide says so in a sentence, since it is a change to what a log holds.

### what does not change

The page, its types and its copy controls. The names of the fields. What old logs hold, and how a recorded question reads. How an answer is keyed and sent.

### how it is shown

- **In the Claude adapter's tests:** a question with every field; one with `multiSelect` true, false and left out; one carrying a field mega does not know, which is not passed on; and what the adapter does with a `questions` that is not a list, which is the same as today.
- **In the suites that already answer a question against the fake shim,** unchanged and passing.
- **`make e2e`,** since an adapter changed. The ranges are current, so the run admits nothing new. Michael can cut it to Claude's ten round trips, with Codex's and pi's named as untouched.

### to bring back, not decide

- **If building the shape would change what the operator sees for any well-formed question,** say so before building it.
- **If a pass still raises the page's use of `multiSelect`,** stop and bring it. The answer then is a clause in the canon, that this shape is mega's own, and not a rename.

## as built, 2026-12-09

The plan above is built. `questions` and `pick` in `internal/harness/claude/runtime.go` copy the six fields where the SDK sent them, and nothing else.

- **Accepted by Michael:** a `questions` that is not a list arrives as null. An absent `questions` was recorded as null before, and still is; a string or an object, which the SDK's schema does not allow, used to reach the page as itself. An item in the list that is not an object is dropped. No well-formed question reads differently.
- **The adapter's test compares the request as `dd` records it,** at Terminus pass `76601cc48aec`'s finding. That comparison showed that an absent `questions` built as an empty Go list is recorded as `[]`, not null, so the adapter gives no list at all.
