---
title: the side panel's header and footer stay in place
state: evaluating
created: 2026-12-02
tags: [enhancement]
---

In the expanded side panel, the "Needs you" list at the top and the footer at the bottom stay where they are, and the projects scroll between them.

Michael, 2026-12-02: "i think there are also tweaks to be made to the sidebar ui... the footer and the header (needs you) should be placed absolutely and the projects should scroll between them." Captured by the planning agent.

## what is there today

The whole panel is one scrolling column (`nav.sidebar` in `ui/src/index.css`): the needs-you section, the projects, then the footer. With a long tree the footer is below the fold, which the side suite had to step around on 2026-12-01 by scrolling it into view, and the needs-you list scrolls away with the projects.

## to settle

- **How tall the needs-you list may grow.** Kept in place, a long list would leave the projects no room. It wants a limit, past which it scrolls by itself or says how many more are waiting.
- **What else belongs in the part that stays.** A filter or search box, from `conversation-metadata`, would live there.
- **The rail** is the collapsed panel and has its own layout; whether it changes too.

## kin

`conversation-metadata`, whose filter and search this makes room for. A look-and-feel item, so it can go straight into a batch on the side panel, with the side suite extended for it.

## how tall the needs-you list grows, ruled 2026-12-02

Michael, offered a share of the panel, a fixed number of rows or no limit: "a share of the panel with a count and a separate scrolling region sounds right."

- **The needs-you list grows to a share of the panel's height,** about a third, and past that scrolls within itself, apart from the projects.
- **Its heading stays in view and carries a count,** such as "Needs you (9)", so a list longer than its region says so.
- **The projects scroll in the region between it and the footer,** which stays at the foot.

The first thing "to settle" above is settled by this. The other two stand: what else belongs in the part that stays, which `conversation-metadata`'s filter will answer, and whether the rail changes.

## the plan, 2026-12-02

The first of three handoffs that follow `v0.1.1`; archive and then types with a filter come after, from `conversation-metadata`. This section is the whole plan; there is no work order.

### what changes

- **The panel itself no longer scrolls.** `nav.sidebar` becomes a column of three parts: the needs-you list at the top, the projects in the middle, and the armed gate and the footer at the foot. Only the middle takes what room is left.
- **The needs-you list** grows with what it holds to about a third of the panel's height, and past that its rows scroll within it. Its heading stays in view, and reads "Needs you (9)" when something waits and "Needs you" when nothing does.
- **The projects' heading, with its Register control, stays in view** at the head of the middle part, and the project groups scroll beneath it. The filter planned for a later handoff will sit there.
- **The footer is always in view,** whatever the tree's length, with the armed gate above it as now.
- **`Ctrl+/` and a selection keep their row in view:** a needs-you row that is selected or moved to is scrolled into view within its own region, and so is a selected conversation within the projects.

### what does not change

What either list holds, or its order. The footer's contents and its two rows. Dragging a conversation to reorder it, with the line following a scroll under a held row. The rail, which keeps its own layout. Anything in the service.

### to bring back, not decide

How the panel reads in a short window. At 420px tall, which the side suite already uses, say how many project rows are in view with several conversations waiting. If the projects are left too little, say so with a screenshot; the share is a starting position.

### how it is shown

In `checks/side.mjs`, extending what is there:

- with a tree long enough to scroll, the footer and the needs-you heading are in view without scrolling, and the projects scroll between them;
- with more waiting than fit, the needs-you region is no taller than its share, scrolls within itself, and its heading carries the count; with nothing waiting it carries none;
- `Ctrl+/` to a row out of view brings it into view;
- the existing drag steps pass, wheeling the region that now scrolls;
- at 200px wide every footer control is still in reach;
- screenshots in both palettes.

The step that scrolls the footer into view before reading it, added on 2026-12-01 because the footer was below the fold, can read it where it stands.

### how it is run

- **The smallest change that does it.** This is layout: styles, a count, and keeping a row in view. If it wants more than that, stop and say so.
- **The gates:** `make test`, all of `make checks` on the final tree from a disposable copy, and terminus on the working tree. No adapter changes, so no `make e2e`.
- **Bring each terminus finding to Michael, one at a time,** with the fix proposed. One outside the lines this changes is listed, not worked, and so is one no operator would meet.
- **Documents:** the guide's side panel section, the checks guide, a `CHANGE` in the changelog, and the README's picture only if it now shows differently.
- **One handoff,** for Michael to try and commit, with the scratch removed. Placement changes he asks for after trying it are built and reviewed again without a new plan.
