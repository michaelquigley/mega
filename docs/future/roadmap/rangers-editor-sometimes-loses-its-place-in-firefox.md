---
title: Ranger's editor sometimes loses its place in Firefox
state: horizon
created: 2026-12-22
tags: [defect]
---

In mega, edit a long v2 item in Ranger. Leave the cursor near the end and scroll up to read an earlier passage. Press Ctrl+/ to answer an agent, then return by the binoculars. The editor should still show the passage you were reading. In Firefox it sometimes jumps back to the cursor. The draft, cursor and keyboard focus survive.

The [pane check](../../../checks/ranger/pane.mjs) already exercises this switch. With Ranger `4a84d6f`, Playwright's Firefox returned the editor at `scrollTop` 1648 instead of 260 in one of four runs with the new heading and one of three on mega `6536349` before it. See the [original runs](../../journal/2026-12-21.md#the-project-heading-built). The pane already stays mounted with `content-visibility: hidden`.

Try the same switch in LibreWolf. Check whether the editor has already moved before leaving Ranger or moves as focus returns. Keep the distinction between the item's page scroll and the editor's own scroll.
