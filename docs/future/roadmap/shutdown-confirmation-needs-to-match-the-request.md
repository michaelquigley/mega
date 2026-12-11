---
title: shutdown confirmation needs to match the request
state: evaluating
created: 2026-12-11
tags: [defect]
---

During an ordinary shutdown, the asking page can say “Shutting down” in the banner while the disabled Send and Start controls say mega was already shut down. In `ui/src/App.tsx`, a connected stream is enough for the controls to use the completed wording while the page is still waiting for `shutdown_finished`.

The same shutdown state can outlive its stream. If the page loses contact after asking and reconnects before its first workspace read lands, `onFrame` can count a shutdown on the replacement service as confirmation of the earlier request. The banner and footer can then say that this page shut down the service.

Use confirmation for the page's own request when reporting completion. Check the disabled controls during an accepted shutdown before confirmation, and the banner and status glyph when a replacement service shuts down before the asking page catches up.

Terminus found these during the footer batch in `8c6cd594d709` and `531e7d547407`. The existing shutdown state and control reasons are outside that batch.

## Implementation plan, 2026-12-11

One UI change. The HTTP success says the service accepted this page's request. The final stream frame says the service on that stream finished shutting down. The page can report its own shutdown as completed once it has both for the same attempt.

- In `ui/src/App.tsx`, remember which stream was open when the operator pressed **Shut down**. Start observing before sending the POST. A matching final frame can arrive before the HTTP response, so accepting the response must preserve a confirmation already heard. A refusal discards the attempt. Losing the original stream ends its opportunity to confirm. A later socket cannot confirm that attempt, and a confirmation already heard survives disconnect. A current workspace showing the gate gone or freshly armed clears the old attempt as today. A late HTTP response must not put a cleared attempt back.
- Reuse the existing gate identity and stream lifecycle. The `connection` counter in `App.tsx` also advances when a history read returns `unavailable`, while the original socket can still deliver its final frame. Track the actual stream lifetime when attributing confirmation.
- Derive the disabled-control reason from the same evidence as the banner. While the accepted shutdown is underway, say so. If contact was lost before confirmation, say the outcome is unknown. While reading a replacement workspace, say the page is checking. Use completed wording only when the page can attribute confirmation to its request. Send, Start and the project actions already consume the shared reason. Keep the footer glyph meanings on the footer card.

### Browser proof

Extend `checks/shutdown.mjs` on its disposable service. Use a stopped conversation with a native session so both Send and Start are present. Control delivery through the suite's page routes and stream helper so the assertions do not depend on catching a short delay by chance.

1. Separate acceptance from completion. While accepted and still connected, inspect the banner and both disabled controls. Then deliver the original service's confirmation and close the stream. The asking page shows confirmed shutdown and the power glyph. Also exercise the reverse delivery order, with the HTTP success held until the final frame has arrived.
2. Extend the suite's existing lost-confirmation case. Drop the original final frame. Restart the scratch service, hold the asking page's workspace read, then shut the replacement service down from elsewhere. Let its final frame through and observe it arriving. After disconnect the asking page must still show contact lost and the crossed link in both footer layouts. Release the read and restart to prove recovery.

Update the shutdown paragraph in the current guide, the checks guide, changelog and journal in the implementation batch. Run the ordinary and browser gates and a batch-scoped Terminus review. The plan needs no new service API or stored fields.
