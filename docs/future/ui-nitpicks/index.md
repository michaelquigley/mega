---
title: ui nitpicks
state: pending
since: 2026-12-24
created: 2026-12-24
tags:
  - enhancement
subsystem:
  - ui
---

a number of user interface nits to be picked:

- [ ] the extraneous descriptive text in the version display ("This mega is writing to it.", "The machine’s hostname; set name in the config file to call it something else.").

- [ ] the environments page: "Connected to central" (not needed), "Sign out" (should be a glyph), "Add an environment" (should be a glyph).

- [ ] since central runs from a systemd service, we could probably include a shutdown button in central and it would also pick up the latest build.

- [ ] any version metadata that shows a built date, should present that as a duration for how long ago that was.

- [ ] the metrics on the environments page are too compressed vertically, overall, which adds to the "vertically compressed" feeling. the whole thing needs to breathe a bit more vertically.

- [ ] we should use glyphs rather than text buttons wherever we can.

- [ ] am not a fan of the in-line help style descriptions that are littered throughout the ui. we should do a sweep for those and eliminate any that do not really merit their being there.