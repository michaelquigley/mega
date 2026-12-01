---
title: reorder conversations in side panel
state: evaluating
created: 2026-12-01
tags: [enhancement]
---

it would be nice to be able to drag-to-reorder the conversations in the side panel.

## Side-panel batch, 2026-12-01

Build this with `harness-running-indicator` and `darklight-mode-toggle` as one handoff. Michael's ruling on a drag within a project was “dragging should reorder the project everywhere.” The side panel is where the operator makes the move. The project page and every browser looking at this mega see the result.

- Use the registry's existing conversation list. An older registry already gives each project its starting order. A move changes that sequence in one registry update. New and adopted conversations continue to append.
- Send the conversation being moved and its position relative to a sibling. Have the service apply the move to its current list. A drag from an older view must preserve conversations added in the meantime. Check both identities and their project before writing. Keep the relative order of all other conversations.
- A drop keeps the current selection. A click still opens the row. Show where the drop will land, and follow the existing workspace mutation path so other pages see the confirmed order. A refused move leaves the confirmed order visible. The “Needs you” list and its keyboard shortcut keep their existing order.
- In `checks/side.mjs`, drag a row past a sibling and show the order in the tree, on the project page and in a second browser. Check the selection and another project's rows. Cover persistence across restart and refusal of a cross-project move in the service tests.

For the batch, extend the existing side suite for all three cards, including the two idle-dot colours in both palettes. Run `make test`, all of `make checks` on the final tree, and Terminus against the mega rubric. Use a disposable copy for the gates as in the usage batch. Update the as-built guide, HTTP reference, checks guide and changelog with what lands. Bring one handoff for Michael to try and commit.
