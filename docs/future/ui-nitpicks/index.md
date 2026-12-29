---
title: ui nitpicks
state: evaluating
since: 2026-12-29
created: 2026-12-24
tags:
  - enhancement
subsystem:
  - ui
---

Work through the existing UI one surface at a time. Look at the explanatory text and the buttons together. Keep the typography, palette and layout. The metrics on Environments could use more vertical space.

- [x] the extraneous descriptive text in the version display ("This mega is writing to it.", "The machine’s hostname; set name in the config file to call it something else.").

- [x] the environments page: "Connected to central" (not needed), "Sign out" (should be a glyph), "Add an environment" (should be a glyph).

- [x] Give Central a power glyph labelled “Shut down Central” and ask for confirmation. Central exits cleanly. The agents keep working on their own machines, so there is no need to wait for idle. Leave restarting to the service manager.

- [x] any version metadata that shows a built date, should present that as a duration for how long ago that was.

- [x] the metrics on the environments page are too compressed vertically, overall, which adds to the "vertically compressed" feeling. the whole thing needs to breathe a bit more vertically.

- [x] Prefer a familiar glyph with a tooltip and an accessible name. Where a button already has a glyph and a word, try dropping the word. Keep the words on consequential confirmations and where they distinguish choices, as on approvals.

- [x] Cut inline help that explains the obvious. Keep information that changes what the operator would do next. For instance, drop “Running the interface this mega serves.” Speak up when the page is out of date. Keep the reminder to save Ranger edits before restarting.

## Picking up a new build on Central

Michael updated the service on `apps` on December 29. The [example unit](../../current/mega.md#installing-central) now follows the development hosts. With `Restart=always` and `RestartSec=10`, systemd starts the installed binary ten seconds after Central exits.

The [restart probe](../../../probes/central/restart.mjs) passed on 2026-12-29 under a scratch systemd unit with those two lines. The tab stayed signed in, both machines were live again 23.6 seconds after the press and the version display showed the newly installed build.

## In evaluation

Built and reviewed on 2026-12-29. These are the [choices](../../journal/2026-12-29.md#ui-nitpicks-is-built) worth trying in daily use.

- Add an environment stays at the foot of the page. It is a glyph once a machine is there, and has its word on an empty page. New conversation does the same on a project with no conversations.
- Adopt keeps its word on the project's page, so it stands beside a bare New conversation glyph.
- Remove from mega and Delete workspace keep their words.

Terminus `cd433bebe3ad` is `not_clean` with one blocking finding, `build-age-ticks-while-last-known`. Anya vetoed it and the design review upheld the veto. A build keeps aging even when the machine that last reported it is offline.
