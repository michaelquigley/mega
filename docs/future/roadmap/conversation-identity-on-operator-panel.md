---
title: conversation identity on operator panel
state: evaluating
created: 2026-12-10
---

when running with the side panel collapsed, there's no convenient way (from the bottom of the conversation) to see which conversation we've switched to... we have a good bit of open space on the control row of the operator panel... we might consider putting the conversation identity there.

## Planned with `operator-panel-visual-context`, 2026-12-10

At the foot of a long conversation, switch to another and glance just below the reply box before sending. The proposed row reads left to right as the harness and send controls, the identity of the recipient, then the context meter and settings. Show the identity with the side panel open or folded so the eye learns one place for it.

Use the existing type glyphs, a quiet project name, then the conversation title as the header says it. Two projects can call their work the same thing, and a design and an implementation conversation can share a working context in one project. Use the project's name, the shared `Types` component and `conversation.title` from the workspace read. The service already supplies the title and handles older conversations. The title gets the spare width. If it runs long, shorten it with an ellipsis and make the full identity available. Let the row wrap at narrow widths so the recipient and the send controls stay visible.

### How to try the pair

In `checks/panel.mjs`, fold the side panel, switch between two long conversations at the bottom and check that the visible identity belongs to the reply box's new recipient. Include a shared working context, a long title and a narrow pane. In `checks/conversation.mjs`, adapt the existing context checks as described on the companion card. Show the row in both palettes with the side panel open and folded. Once the look is settled, update the operator guide and changelog, run `make test` and `make checks`, and take the pair through one terminus review to clean.
