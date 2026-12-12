---
title: pop-outs hold the read
state: evaluating
created: 2026-12-12
tags: [defect]
---

A pop-out sits over the page, but the page went on reading the open conversation behind it. Output that arrived while one was open was acknowledged as read even where the pop-out covered it, and on a narrow window a pop-out can cover the newest output. The read was held only for a modal dialog (`dialogOpen` in `ui/src/modal.ts`), and a pop-out is no dialog. That was deliberate, so that the keys that wait on dialogs keep working while one is open. Terminus found it on the [rail switcher](conversation-switcher-on-the-rail.md) in review `21a9119fce2e`, against `bookkeeping-never-creates-attention`. It is one defect shared by every pop-out.

## Instances

- The plan limits and the keyboard shortcuts, in the side panel's footer and on the rail. Opened from the rail, they sit over the foot of the conversation column, where the newest output is.
- The tags, from the needs-you heading.
- A ring's conversations on the rail. It is the one opened most often. Its rows also switch conversations, which adds the race below.

## The race

A row in a ring's pop-out closes the pop-out and sets the hash in one press. The page hears the hash only on `hashchange`, after it has rendered with the pop-out closed. For that moment the conversation being left looked open, uncovered and following its newest output, and its read was posted. Its output was never seen. The heading's link, left to the browser, would do the same on its way to the project's page.

## Resolution, 2026-12-12

Michael ruled to hold the read while any pop-out is open, independently of the modal test, so the keys still work.

- **`popOutOpen` and `usePopOutOpen`** in `ui/src/modal.ts` test the page for an open `.pop-out-panel`, followed by the same observer as the dialogs. The read effect in `ui/src/App.tsx` holds while either says one is open, and it posts what it held when the last one closes, if the usual conditions still hold.
- **The read effect asks the address at the moment it posts.** It posts only while the hash still names the conversation, so a selection made in the same press is never preceded by a read of the conversation left. The heading's link sets the hash itself, in the press, as a row does.
- **`checks/switcher.mjs`** covers both outcomes, each first held while the pop-out is open. Closed with the conversation still open, the read is posted. Left for another conversation by a row, the one left stays unread.
- **Both were shown to bite.** With the address check removed, the conversation left was read, 13 of 13. With the hold removed, all three steps failed.

## Known limitation, 2026-12-12

A press outside a pop-out closes it when the button goes down, and anything that navigates does so on the click, when the button comes up. For that moment the page sees no pop-out and the address of the conversation still open. If output arrived behind the pop-out and that one press leaves for another conversation, such as the rail's needs-you count, the held read is posted first, and the conversation left loses its unread mark unseen. Terminus raised it as blocking in review `12e34b417cc7` (`outside-press-posts-held-read`). Michael vetoed it on the second-finding rule. The read hold and the address check stay, since they protect the main interaction. Closing an outside press on its click, other pointer handling and the guard on the rings that would need are not built. It will be revisited if it turns up in ordinary use.
