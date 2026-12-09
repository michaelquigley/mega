---
title: the question card reads Claude's SDK selection mode
state: inbox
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
