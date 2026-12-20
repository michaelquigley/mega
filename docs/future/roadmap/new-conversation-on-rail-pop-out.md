---
title: new conversation on rail pop-out
state: researching
created: 2026-12-17
---

Start a conversation from a project's pop-out without leaving the rail to visit the project page.

## The destination, settled 2026-12-19

Use just the New conversation glyph. The pop-out already identifies the project and its environment. Open the usual launch dialog for that exact project without asking where to start.

Suppose both fortyfive and twentytwo have a project named `mega`. While reading a conversation on fortyfive, open the ring for `mega` on twentytwo. The glyph there should offer twentytwo's harnesses and that project's contexts. If twentytwo is offline, the same rule as on its project page applies. Never fall back to fortyfive.

## Proposed placement and behavior

Put the [project page's glyph](../../../ui/src/components/ProjectDetail.tsx) beside Close in the [pop-out header](../../../ui/src/components/Rail.tsx), even with no active conversations. Keep the project name a link. Use “New conversation” for the tooltip and accessible name.

Close the pop-out and open the [launch dialog](../../../ui/src/components/LaunchDialog.tsx). Show the destination as a label. Keep the rail folded. Cancel leaves the original conversation and draft in place. A successful launch opens the new conversation.
