---
title: live indicator
state: evaluating
created: 2026-12-01
tags: [enhancement]
---

instead of the text `Live` in the side panel... let's switch this to a glyph, instead.

## Side-panel batch

Show a small, steady connection glyph in the expanded footer where it now reads “Live”. Use the bundled icon set and give the glyph the accessible name “Live” and a title that explains the connection to mega. Keep any existing wait detail in the tooltip. Use a shape distinct from the round marks on project and conversation rows, which describe harnesses.

Only the healthy connection gets the glyph. Catching up, retrying, a newer interface, and shutdown still explain themselves in words. The collapsed rail already has its connection indicator.

In the browser suites, update the assertions that currently look for the visible word “Live”, including the checks that wait for Live to go away. Show the healthy glyph after a confirmed workspace read and the existing text when catching up.
