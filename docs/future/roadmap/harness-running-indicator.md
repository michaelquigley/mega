---
title: harness running indicator
state: evaluating
created: 2026-11-30
tags: [enhancement]
---

on the side panel, it would be useful if i could see which conversations have running harnesses and which do not, at a glance.

## Side-panel batch, 2026-12-01

Michael chose the existing leading dot. When a conversation would show the gray idle dot and its workspace state is `running`, give the dot a distinct, quiet colour. Its title and accessible name say “Harness running, idle”. With the runtime stopped, the dot is gray. Read the state and attention already on the conversation.

Use the same rule for a project's idle dot when at least one of its conversations has a running harness. Apply it in the shared `AttentionMark` and `ProjectMark`, so the project page, folded project row and rail agree. Keep the existing precedence for requests, lost supervision, errors, unread output, a turn in progress and the background-work arc. On disconnect the mark keeps the existing last-known treatment.

In the side suite, show an idle live harness and a stopped one together, then release the live one and watch both its dot and its project's dot go gray. Check the project dot while folded, the last-known title on disconnect, and that a higher-priority mark still wins. The shared batch gates are on `reorder-conversations-in-side-panel`.
