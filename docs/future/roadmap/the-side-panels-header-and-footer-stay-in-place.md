---
title: the side panel's header and footer stay in place
state: researching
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
