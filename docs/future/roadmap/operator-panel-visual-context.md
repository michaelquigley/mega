---
title: operator panel visual context
state: evaluating
created: 2026-12-10
---

what if we used a small progress bar or circle chart to show the used context on the operator panel, with a tooltip that shows the current text?

## Planned with `conversation-identity-on-operator-panel`, 2026-12-10

Draw a small, still ring in the context item’s place before the mode and model. Fill it clockwise with the reported percentage. Michael suggested red at “some amount, like 80%”. Start at 80% inclusive, using the palette’s existing red for the filled arc and the usual track for the space left. Below 80% the arc is muted. A new report below the threshold, including one after compaction, returns it to muted. The colour belongs to the meter alone. Needs You continues to follow the conversation’s attention state.

For a known window, use the percentage the harness report already supplies. Give the meter the existing short label, such as “context 41% of 200k”, as its accessible value. Its tooltip opens with that label and keeps today's full token counts, report time, stopped-runtime note and Claude compaction details as applicable. With a token count alone, keep today's text, such as “context 12k tokens”. With no report, leave the space free. A measured zero has an empty track.

The change is in the panel’s rendering. `ui/src/context.ts` already formats both strings. In `checks/conversation.mjs`, check the meter and its text equivalent wherever the suite reads the visible percentage today. Drive the fake from 79% to 80% and back down and check the fill on each report. Cover a measured zero, no report, and tokens without a window, alongside the existing update and release cases. The joint layout check and batch gates are on the identity card.
