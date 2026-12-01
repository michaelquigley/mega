---
title: keyboard shortcut pop-open
state: evaluating
created: 2026-11-19
tags: [enhancement]
---

can we include a small pop-open on the side panel for keyboard shortcuts? this could also eliminate the `Ctrl+/` at the top of the side panel.

## notes from the planning agent, 2026-11-19

- **The shortcuts there are to list today:** Ctrl+Enter and Ctrl+Shift+Enter to allow, Ctrl+Space for the reply box, Ctrl+/ for the next conversation waiting, Ctrl+' for the side panel.
- **A look-and-feel item,** so it goes straight into a batch. The side suite in `checks/` covers the panel it changes.
- **It sits well with `darklight-mode-toggle`,** which asks for another small control on the same panel.

## Side-panel batch

Put a “Keyboard shortcuts” item beside Plan limits in the footer and on the rail. Use the same `PopOut` component. Move the visible `Ctrl+/` hint out of the “Needs you” heading and into the pop-out. This is a reference to the keys mega already handles.

Group the entries by where the keys work. For navigation, show `Ctrl+/` for the next waiting conversation, `Ctrl+'` for the side panel and `Ctrl+Space` to focus the reply box. For writing, show `Ctrl+Enter` to send from the reply box or submit from the opening prompt and Escape to leave the reply box for history when its suggestions are closed. Give approvals their own entries. With an empty reply box, `Ctrl+Enter` can allow the oldest docked approval and `Ctrl+Shift+Enter` can allow for the session where offered. Check the wording against the handlers in `InputPanel.tsx` so the focus conditions are clear. Ordinary field and menu keys can stay with their controls.

Build this with `live-indicator` and `progress-bars-for-plan-usage` as one UI handoff. Extend the existing side suite to open the shortcut reference from the footer and rail, read the entries and close it with Escape. Keep the check that actually uses `Ctrl+/` after its hint moves. Check the new footer item fits at 200px and inspect the pop-outs in both palettes. Update the as-built and checks guides and the changelog. Run `make test`, the full `make checks` on the final code from a disposable copy, and Terminus on the batch. Judge findings by what an operator would encounter in use.
