---
title: conversation switcher on the rail
state: evaluating
created: 2026-12-12
tags: [enhancement]
---

Press a project's activity ring on the collapsed rail, then press a conversation to open it. Keep the panel collapsed and the current conversation in place until the second press. Michael wants the shortest path to the other conversations in a project. He rarely has more than four or five active at once. Start with the whole active list in its familiar order. Leave New conversation and other management actions on the project page. Revisit recency if the lists grow hard to scan.

## Proposed interaction

Open a small pop-out beside the ring, including when it shows only the idle dot. Make the project name in the heading a link to the page the ring opens today. With no active conversations, keep that link and say “No active conversations”.

Show the project's conversations as in the unfolded, unfiltered [side tree](group-the-side-panel-by-working-context.md). Include those at rest, even though they have no ring segment. Leave archived conversations on the project page. Start with the unheaded rows, then the working context groups with their Guide. A shared conversation appears under every context it holds and opens the same conversation from either row.

Keep the compact rows, attention marks, type glyphs, names, elapsed time and background labels. Highlight the current conversation. Let a long list scroll within the window.

**Last instructed, 2026-12-12.** Michael wants the [left-off arrow](last-pointer-within-contexts.md) in the pop-out too. The first build took the tree-only rule to exclude the switcher. The switcher shows the same groups as the tree, so each group keeps its arrow when the panel collapses. The project page stays as it was.

Choosing a row closes the pop-out and opens the conversation as usual. Press another ring to switch projects in one click. The same ring, Escape, the close button or a press outside dismisses it. Escape returns focus to the ring. Hover does nothing. Leave the rail's stars, tags and Needs you count alone.

## Build and check

One UI batch. In `Rail.tsx`, use the active conversations already behind each ring, `contextGroups` for grouping and `select` for navigation. Adapt `PopOut.tsx` to take the existing ring button and a linked heading. Keep the ring's accessible name, last-known state and missing checkout warning. No new service call or stored preference.

Replace the direct ring-to-page expectations in `checks/rail.mjs` and `checks/side.mjs`. Start in a conversation with a draft. Check that inspecting another project and dismissing leaves the selection and draft intact. Switch directly to an idle conversation hidden by the expanded panel's filter. Check both rows of a shared conversation, the project link, keyboard use, switching rings, an empty project and a long list on a short screen. Show a typical five-conversation project in both palettes.

Update the current design and guide, checks guide and changelog in the build. Run `make test`, `make checks` and the batch Terminus review.

## Built, 2026-12-12

Built as one UI batch, left uncommitted. Nothing in the service, registry, logs or adapters changed, and nothing is stored in the browser. Michael approved the pop-out in both palettes and ruled on three visual decisions.

- **Heading.** The project's name as the tree writes it: text colour, 600, the body size, cut short when long. Not the muted capitals of the other pop-outs, which would make Alpha and alpha one name.
- **Placement.** The heading sits level with the ring, the list hanging below it, clamped to the window's foot. This is PopOut's new `beside` placement. The footer's pop-outs keep `right`, level with their item's foot.
- **Open ring.** The ring whose pop-out is open has the selection's fill.
- **Pieces.** `PopOut` takes an item `face`, here the ring with its missing-checkout glyph and the ring's own title and accessible name, and a `heading` in place of its title. Its close control lowercases only the title's first letter. `Rail.tsx` holds which ring is open, groups with `contextGroups`, opens with `select`, and reuses the tree's row keys (`rows.ts`). The tree's row body is now `RowFace` in `Sidebar.tsx`, shared by both.
- **Focus.** A row for another conversation opens it with the cursor in its reply box, as any opening does. The current conversation's row only closes the pop-out, with the focus back on the ring. Michael kept this and had the guide say so.
- **The read.** Terminus found that output arriving behind the pop-out was marked read. That was a defect shared by every pop-out, and a row's switch could also read the conversation being left before the page heard the new address. Michael ruled to hold the read while any pop-out is open, and the defect and its resolution are on [pop-outs hold the read](pop-outs-hold-the-read.md). The heading's link sets the hash in the press, as a row does.
- **Checks.** A new suite, `checks/switcher.mjs`, covers what the card asked for. The rail and side suites now reach the project's page through the heading. The side suite's footer-order step now reads the footer alone, since the rings are pop-outs too.
- **Gates.** `make test` passed. `make checks` passed all 13 suites: switcher has 37 steps, and rail passed 74 of 74 twice when rerun on its own after a timing flake. There were three Terminus passes. The advisories, the read hold and the veto are in the [journal](../../journal/2026-12-12.md).
