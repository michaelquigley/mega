---
title: dark/light mode toggle
state: evaluating
created: 2026-11-18
tags: [enhancement]
---

could we have a small toggle on the side panel to toggle dark/light mode?

## Side-panel batch, 2026-12-01

Add a small button to the expanded panel's footer that switches the page between its two existing palettes. Start with the operating system's preference. Once the operator switches, remember that choice in this browser alongside the panel preferences. The control's title and accessible name say which palette it will switch to. Native controls should follow the selected palette too.

In the side suite, start a fresh browser in each system palette, switch and reload, and check that the chosen palette holds. At the panel's 200px minimum width the toggle and its neighbouring controls must remain reachable. The shared batch gates are on `reorder-conversations-in-side-panel`.
