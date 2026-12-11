---
title: the footer on the collapsed rail
state: evaluating
created: 2026-12-11
tags: [enhancement]
---

Michael wants the expanded panel's footer to stay recognizable when the panel folds. The rail already has plan limits, shortcuts, About and a connection dot. The palette and shutdown controls are in the expanded footer, and the rail puts its expand control at the top.

**Where this stands, 2026-12-11.** Built in the working tree. The light and dark views show the agreed order in both layouts. The ordinary gate and the full browser rerun passed. Terminus returned `not_clean` on two findings in the existing shutdown handling, recorded on [shutdown confirmation needs to match the request](shutdown-confirmation-needs-to-match-the-request.md).

## Agreed layout

Read the panel's button row from left to right and the rail's centered column from top to bottom. The order is palette, plan limits, keyboard shortcuts, shut down when every agent is idle, then expand. Use the same glyphs and actions, turning the panel toggle's double chevron to the right. Shutdown follows the expanded panel's availability rules.

Below the buttons comes the connection and host. Use the panel's link glyph when live and expose the full state and the configured mega name on hover and to screen readers. The bottom item is the existing info glyph. Its tooltip gives the version and a press opens About.

Pin the footer at the bottom. The project rings scroll above it when there are more than fit.

## Connection status in both footers

Use the same 16px Material glyph and accessible state name in both footers. The tooltip names the exact state and carries the available host and wait details, including retry information. Keep the hostname visible in the expanded footer. Michael approved these glyphs after seeing them in both palettes on 2026-12-11.

| State | Material glyph | Tone |
| --- | --- | --- |
| Connecting | outlined `hourglass_empty` | Muted |
| Live | outlined `link` | Muted |
| Catching up | outlined `sync` | Muted |
| Reconnecting | outlined `link_off` | Error |
| Unreachable, retrying | outlined `link_off` | Error |
| Read failed, retrying | outlined `sync_problem` | Error |
| A newer mega is running and the page needs reloading | filled `refresh` | Amber |
| Shut down from here, retrying | filled `power_settings_new` | Muted |
| Shutdown asked, contact lost, retrying | outlined `link_off` | Error |

The three crossed-link states share a shape because each means the page is out of contact. Their tooltips and accessible names distinguish them. The power glyph means the page heard mega confirm shutdown.

## Browser check

Compare the expanded and collapsed footers in the existing side and rail suites. Exercise the controls with the panel folded, including the right-opening pop-outs. Check the status glyph, accessible name and tooltip in both footers through first load, live, reconnect, catch-up, an unreachable service, a failed read, a newer build, confirmed shutdown and contact lost after requesting shutdown. Check the host and version labels and that scrolling a long list of rings leaves the footer in reach.
