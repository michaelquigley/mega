---
title: shutdown confirmation needs to match the request
state: inbox
created: 2026-12-11
tags: [defect]
---

During an ordinary shutdown, the asking page can say “Shutting down” in the banner while the disabled Send and Start controls say mega was already shut down. In `ui/src/App.tsx`, a connected stream is enough for the controls to use the completed wording while the page is still waiting for `shutdown_finished`.

The same shutdown state can outlive its stream. If the page loses contact after asking and reconnects before its first workspace read lands, `onFrame` can count a shutdown on the replacement service as confirmation of the earlier request. The banner and footer can then say that this page shut down the service.

Use confirmation for the page's own request when reporting completion. Check the disabled controls during an accepted shutdown before confirmation, and the banner and status glyph when a replacement service shuts down before the asking page catches up.

Terminus found these during the footer batch in `8c6cd594d709` and `531e7d547407`. The existing shutdown state and control reasons are outside that batch.
