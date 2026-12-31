---
title: Reach a project in one press and a machine from Tools
---

# Stage 4

Use the [Quiet sketch](../../../../work/mega-tool-strip.html) for placement and the [design](../design.md#where-the-operator-goes) for behavior. The sketch's combined zrok page has given way to choosing a machine. Start a `checks/tools.mjs` suite with a fake tool before changing the UI. Use [stage 3](hosting.md)'s reports for all choices, without querying each installed tool.

## Getting there and back

- In `ui/src/App.tsx` put one shallow header above the conversation, project page and project tools. Keep the project link, machine at Central, conversation and tool glyphs in place as the pane scrolls. Show the current view with an underline. Leave the recipient on the reply control. Use named, keyboard-accessible controls. Give the folded rail's project pop-out the same glyphs in the same order. Keep Ranger's existing shortcuts, addresses and pane. Offer it in the strip using today's project availability.
- Remember the last conversation actually visited per qualified project in this tab. Fall back to that project's conversation list if it is gone or there was none. For the first trial use the project page in the expanded tree and leave the [right-click question](../design.md#open-questions) open.
- Extend the Ranger check in [`latest.ts`](../../../../ui/src/latest.ts) so `park` saves the reading position on entry to either tool scope. Reuse `unpark`, the existing read marker logic and the [conversation draft](../../../../ui/src/drafts.ts) on return.
- Add Tools beside Search in `SideFooter`, reachable from rail and panel. Offer environment views even with no projects. Standalone goes directly from tool to view. Central groups by key and labels each machine choice with that machine's own tool name and glyph before selection. Load its own build. Label the whole environment and preserve the tab's workspace. Show last-known state on disconnect. Keep management available in `About` alongside Ranger, including Start for a failed key that never announced a view.

## Keep each view's place

Extend [selection.ts](../../../../ui/src/selection.ts) with separate project and environment addresses. Key each pane and its last place in the tab by machine, installation key, scope and project when applicable. As with `openRanger`, a strip, rail or palette choice pairs the current workspace with the view's last place across workspaces, or its root on first visit.

Bind [`projectLabel(localID)`](scratchpad.md#write-down-the-exchange) to that machine. Read the latest `state.projects` before [workspace filtering](../../../../ui/src/workspaces.ts). At Central match the owner and [qualified ID](../../../../internal/central/ids.go). Include suspended projects. Distinguish duplicate names on that machine with the local ID. Return only the label or `null`. Use the same lookup on subsequent renders without remounting the tool.

Implement [stage 2](scratchpad.md)'s navigation interface in mega. On Back or Forward restore the entry's workspace and deliver its suffix and state, even for an unchanged hash as Search does. Only the visible mount can update the address. A missing project, workspace or tool never selects a different destination.

Follow [RangerPane](../../../../ui/src/components/RangerPane.tsx) and `api.ts`. Load the scoped entry for this build. Keep a stable mount across ordinary switches, notify the tool when visibility changes and restore focus when shown. The tool owns its edits. A late import or result belongs only to the mount that requested it.

Bind the entry and scoped requests to the opened run with `mega_run`. Keep it out of bookmarks. Add Central's token and original generation only to actions for that destination. Keep the pane through a link break. Resume adopts the current generation for the same run and sends nothing.

Use the [write result header](scratchpad.md#write-down-the-exchange) to distinguish tool answers from host refusals. Report `outcome_unknown` on a lost answer after possible submission. Leave the message and draft to the tool. Never replay a write.

Warn at Restart and Suspend to save edits first. Send the ID shown at Start or Restart confirmation as `mega_run`. A live report confirming a stop or replacement ends only that installation's mounts. A confirmed suspension or removal closes only that project's panes. Leave panes intact on a refusal.

## Prove an independent release

Run the [design trips](../design.md#trying-the-design) in standalone mega and at Central. Use Central for the two-machine and reconnect checks. Cover first use, only one scope offered, two simultaneous mounts, keyboard, narrow width, both palettes, empty and named workspaces, a second conversation asking for attention, a stale bookmark and a refused suspension. Exercise the project glyphs from the folded rail and Tools from both footers.

Start with a scrolled conversation and a half-written reply. Open its project scratchpad and then the same machine's scratchpad from Tools. Let the covered conversation stream new output. Go Back twice. Check each heading, workspace, recipient, draft, reading position and read marker. The output below the reading position should still be unread.

Start editing an attributed note in the whole-environment view. Switch to a workspace without its project and choose that machine's scratchpad again from Tools. Check that the new workspace stays selected and the same pane still shows the unfinished edit and the right project label. Go Back to the original entry and save. Verify the original project and conversation remain attached. Only that project and the environment should show the edit. Add a note in the environment. Suspend the original project and check that its label remains. Remove it and distinguish the retained note from the unassigned one.

Visit notes A and B. Start an edit on B and switch to a conversation. Have the hidden tool try to replace the entry. Check that the conversation and history stay intact. The strip returns to B with the edit still there. Check Back and Forward across notes and across entries with the same fragment and different state.

Save a new note through Central. Cut the machine link after the tool commits but before its answer comes back. Reconnect to the same run. Verify a stale Save cannot reach the tool, then Resume. The same editor should still show the text and explain that the note may have been saved. Check the notes and count one write in total.

Restart one tool with the same build. Check that only its panes are replaced and a stale action from another tab cannot affect the new run.

In the fake-tool trial give both machines the same local project ID and tool key. Save from Central and check both stores. A routing error would reach a valid project on the wrong machine.

Use a separate manual `checks/tools/scratchpad.mjs` for the real example. Record the mega and Central builds. Install the original example on just one of two machines with identically named projects. On that machine use the two projects from the [design trips](../design.md#trying-the-design). Check the explicit CLI write in both views and leave a second note in the other project. Keep both projects registered. Install the original on the other machine, then add pinning in `mega-sdk` and replace only the first tool. Keep both hosts fixed.

With the navigator on the second machine's project, pick the first machine's environment view from Tools. Keep both panes open. Check the heading and that the upgraded entry imports its pinning module from the selected machine. Use this relative import of a content-named module as the SDK's asset-loading example.

Pin the CLI note from the environment using the new `POST api/notes/{id}/pin` route. Request a pin on the other, still unpinned note through the first project's route. Require a refusal and no change in either project. Pin that same note from its own project and verify both pins in the store with text and attribution intact. Only the upgraded machine should show the control, receive the requests and store changes.

Update the [suite inventory](../../../../checks/README.md). Run `tools ranger conversation project rail switcher side panel combined workspaces search environment dialogs upgrade` with the [stage 3](hosting.md) upgrade baseline, plus the real Ranger pane check and the [shared checks](../plan.md#at-each-handoff). Leave Michael a short sequence for trying the return to a half-written reply.
