---
title: copy question blocks
state: evaluating
created: 2026-11-25
tags: [enhancement]
---

it would be super helpful if questions presented by an agent could be copied as formatted text or as markdown.

## the plan, 2026-11-30

Built with `answering-a-question-moves-the-last-instructed-pointer` as one batch, the first after `v0.1.0`. This section and that card's are the batch's whole plan; there is no work order.

Michael, 2026-11-30: "i'll often have an implementer pose a multiple choice question as a question block... i'd like to be able to copy that as markdown (or optionally as plain text) to give it to a design agent."

### what changes

- **A question has the two copy controls a message block has:** "Copy as markdown" and "Copy as plain text" (`ui/src/components/Copy.tsx`).
- **In two places:** on the question's card while it is pending (`RequestCard.tsx`), and on its row in the history afterwards (`EventList.tsx`).
- **For every kind of question block:** a question with choices, a pi dialog, and a form an MCP server asks for.
- **What is copied is the question as asked:** for each question its header where it has one, its text, and its choices with their descriptions. A question that takes several choices says so. A form gives each field's label, its description and its choices.
- **As markdown,** the choices are a list, each label in bold with its description after it. **As plain text,** the same lines with no markup.

### what is not copied

The answer, however the question ended. A request's id. Anything the card does not show.

### what does not change

An approval card and its row, which get no copy control. The controls on a message block. How a question is answered.

### how it is shown

- a pending question with choices copies as markdown and as plain text, each checked against what the card shows, in the `requests` suite;
- the same question's row in the history copies the same text after it is answered, in the `conversation` suite;
- an approval card has no copy control.

## as built

Built on 2026-11-30, with `answering-a-question-moves-the-last-instructed-pointer`. Every kind of question has the two controls, on its card at the top right on hover and after the words on its row in the history. A question with choices copies as its header and text, a blank line, then one line a choice, the label in bold with its description after a dash. One that takes several choices adds "Choose one or more." A form gives its message, then each field's label, description and choices. The answer and the request's id are never in the copy. The building of the text is in `ui/src/question.ts`. `make test` and all of `make checks`, 651 steps, passed, and terminus on the working tree was `clean` on its second pass.
