---
title: unread output after returning from Ranger in Firefox
state: inbox
created: 2026-12-29
tags: [defect]
---

Leave a conversation at its newest output, open Ranger, let another reply arrive and go Back. In Playwright's Firefox the conversation sometimes stays unread even with the newest reply on screen. Does it happen in LibreWolf too?

The [pane check](../../../checks/ranger/pane.mjs) compares `read_seq` with the last event after Back. [Luca saw this](../../journal/2026-12-29.md#a-project-can-be-put-away-from-the-page) on `63ce662` and during the work on suspended projects. Check the reading position and the acknowledgment separately. [Ranger's editor losing its place](../rangers-editor-sometimes-loses-its-place-in-firefox/index.md) concerns the trip in the other direction.

On central, trace the first `POST` to the conversation's `/read` for the new sequence. If it failed, returning through the project page can leave the output unread under [central's existing rule](../../journal/2026-12-29.md#stage-3-design-review-on-the-final-build). If no request went out for that sequence, look at what held the first one back.
