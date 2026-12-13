---
title: "@ path searching in new conversation"
state: evaluating
created: 2026-12-12
---

when entering a prompt in the new conversation modal, it would be useful if the `@` path searching worked.

## Decision, 2026-12-12

One batch with [markdown links](markdown-links.md), in two passes. This is the first. Give the opening prompt the reply box's path search, including the directories named beyond the checkout. The project is already known when the dialog opens.

Use the harness selected at the time of the pick. Changing harnesses leaves what the operator has written alone. Keep the cursor in the prompt after a pick. Enter picks, Ctrl+Enter launches and Escape dismisses the list before it can close the dialog.

## Built, 2026-12-12

The opening prompt uses the reply box's search and list. The list moves with the prompt when the model choices arrive. Michael agreed that Ctrl+Enter should work only when Launch is enabled. The [dialog suite](../../../checks/dialogs.mjs) holds the model choices back until twenty paths are on screen, checks that Ctrl+Enter sends nothing while Launch waits and checks that the list stays clear of the prompt. It also launches with the list open and checks what reached the log.
