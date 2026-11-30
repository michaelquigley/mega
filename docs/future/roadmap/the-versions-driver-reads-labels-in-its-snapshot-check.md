---
title: the versions driver reads labels in its snapshot check
state: evaluating
created: 2026-11-29
tags: [defect]
---

The Claude version driver's adoption-snapshot check (`probes/versions/driver.mjs`, about lines 150 to 156) decides that Claude's synthetic interruption and its local `/model` command stay out of speech by looking for two of mega's own native labels, `assistant/synthetic` and `user/local-command`, and for Claude's markup (`<local-command-`, `<command-name>/model</command-name>`, `No response requested.`, `Set model to`) being absent from the snapshot's messages. Absence proves nothing if a label is renamed or Claude's markup changes: the check would pass with the thing it guards against on screen.

The round trip's version of this check was cut on 2026-11-27, after terminus's `claude-transcript-shape-in-e2e` (blocking, `protocol-confined-to-adapters`): the snapshot's prompts are exactly those the test sent, and the known reply is present. The driver should match it.

Michael's ruling, 2026-11-29, during the batch for pass 7: change the driver the next time it is run, since a changed step should be run. Found by kind while working that batch's item 4, which removed the driver's other reading of a label, `user/replay` in its idle-switch summary.

## as built

Closed on 2026-11-30 by the batch for pass 7 on `harden-requests-stops-and-restarts`, whose section "the batch for pass 7, as built" says how.
