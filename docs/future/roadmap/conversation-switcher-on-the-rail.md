---
title: conversation switcher on the rail
state: building
created: 2026-12-12
tags: [enhancement]
---

Press a project's activity ring on the collapsed rail, then press a conversation to open it. Keep the panel collapsed and the current conversation in place until the second press. Michael wants the shortest path to the other conversations in a project. He rarely has more than four or five active at once. Start with the whole active list in its familiar order. Leave New conversation and other management actions on the project page. Revisit recency if the lists grow hard to scan.

## Proposed interaction

Open a small pop-out beside the ring, including when it shows only the idle dot. Make the project name in the heading a link to the page the ring opens today. With no active conversations, keep that link and say “No active conversations”.

Show the project's conversations as in the unfolded, unfiltered [side tree](group-the-side-panel-by-working-context.md). Include those at rest, even though they have no ring segment. Leave archived conversations on the project page. Start with the unheaded rows, then the working context groups with their Guide. A shared conversation appears under every context it holds and opens the same conversation from either row.

Keep the compact rows, attention marks, type glyphs, names, elapsed time and background labels. Highlight the current conversation. Keep the [left-off arrow](last-pointer-within-contexts.md) in the side tree alone under the existing ruling. Let a long list scroll within the window.

Choosing a row closes the pop-out and opens the conversation as usual. Press another ring to switch projects in one click. The same ring, Escape, the close button or a press outside dismisses it. Escape returns focus to the ring. Hover does nothing. Leave the rail's stars, tags and Needs you count alone.

## Build and check

One UI batch. In `Rail.tsx`, use the active conversations already behind each ring, `contextGroups` for grouping and `select` for navigation. Adapt `PopOut.tsx` to take the existing ring button and a linked heading. Keep the ring's accessible name, last-known state and missing checkout warning. No new service call or stored preference.

Replace the direct ring-to-page expectations in `checks/rail.mjs` and `checks/side.mjs`. Start in a conversation with a draft. Check that inspecting another project and dismissing leaves the selection and draft intact. Switch directly to an idle conversation hidden by the expanded panel's filter. Check both rows of a shared conversation, the project link, keyboard use, switching rings, an empty project and a long list on a short screen. Show a typical five-conversation project in both palettes.

Update the current design and guide, checks guide and changelog in the build. Run `make test`, `make checks` and the batch Terminus review.
