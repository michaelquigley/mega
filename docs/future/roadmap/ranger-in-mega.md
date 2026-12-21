---
title: ranger in mega
state: researching
created: 2026-12-19
tags: [epic, spike]
---

Run the [integration spike](#what-to-try-first) and recommend how to embed Ranger in mega. Try a dynamically loaded JavaScript module first. Compare an iframe on the same trip. Stop with the evidence and a recommendation before building the integration.

## The aim

Open a project's roadmap from mega, wherever the checkout lives. Make Ranger's v1 board and v2 interface each feel like part of mega. Keep Ranger useful on its own, including its standalone server over many projects. Use this first integration to learn what it takes to bring another tool into mega.

Keep changes in both projects small and easy to revise. Reuse what each already does, take simple precautions and let experience with the integration tell us where more protection is worth the cost.

## Switching views, settled 2026-12-20

Michael leaves two browser tabs open today. He can switch to one, do something there and come back to the other exactly where he left it. Give him that same freedom inside one mega tab.

A single glyph opens Ranger for the project in mega's main pane. The navigator stays put. A conversation and Ranger take turns using the whole pane. Leave a split view out. Selecting the project name still opens its project page.

Keep both drafts and both places. Leave a reply half written while reading a card. Leave an item half edited while answering an agent. Return to the same conversation or the same item, with the edit, reading position and way back to the filtered list intact. Switching views should take no save or discard decision. Keep each project's place separate, including when two environments use the same project name.

The [navigation sketch](../../../work/mega-ranger.html) tries the glyph beside the project name in the tree and in the rail pop-out. Try Ranger's binoculars. The drawing is open. Ranger's columns already mean the Roadmap view, one of several places the glyph could take you.

## Ranger is optional, settled 2026-12-20

Mega must install, start and work without Ranger. Leave the integration off unless the operator enables it in mega's configuration. With it off, show no glyph and make no calls to Ranger. With it on, show the glyph for every project, including a checkout with no roadmap yet. Opening that project in Ranger should explain what is missing and leave the checkout alone.

Each environment enables Ranger in its own `mega.yaml`. Central takes that choice from each connected environment and needs neither a Ranger installation nor a switch in `central.yaml`. If fortyfive enables Ranger and twentytwo leaves it off, central offers Ranger on every fortyfive project and on none of twentytwo's, just as each machine does locally.

Install the Ranger binary on the enabled machine. Mega starts and stops one Ranger process for that environment and supplies its registered projects. Adding a project to mega should be enough. The standalone daemon and its project list stay independent.

## Restart Ranger after an update

Michael pushes a new Ranger build to fortyfive while an agent is working there. Once the binary is installed, he can restart just the Ranger that mega manages on fortyfive. All its projects pick up the new build. Central, both megas, their agents and any standalone Ranger keep running. Twentytwo can upgrade another day.

Try a **Ranger** row in the machine's [version dialog](../../../ui/src/components/About.tsx). From central, open **Environments → Version on fortyfive**. Locally, open **This mega**. Show the build reported by the running process beside **Restart Ranger**. Resolve the executable again on restart and refresh the row when the replacement answers. If it fails to start, show the reason and offer **Start Ranger**. Only a live, enabled environment can take the command. If the reply is lost, read the status again before offering another attempt.

Ranger ships its interface in the binary. A restart can reload the affected Ranger views and lose unsaved edits. Put “Save any Ranger edits on fortyfive before restarting” beside the button. Keep mega open and check that Curation resumes. Leave draft recovery and coordination across tabs out of the restart.

## One trip through central

Michael can work with agents on fortyfive and twentytwo in one tab. To see what comes next he still has to go to the machine running ranger. Suppose both machines have a project called `mega`. From the project on twentytwo, open Ranger, read a card and return to the conversation with the draft intact. The card, its links and its images must all come from that checkout. Changing projects belongs to mega in this view.

Try the same trip from the machine's local mega. A project without a roadmap, a missing ranger and an offline machine should be distinguishable. None should interfere with conversations.

## One place to work, two versions of ranger

Michael wants the move into ranger to feel like opening another part of mega. V2 is still taking shape around what the last year of work has taught him about items and their lifecycles. Ranger already chooses the interface from the project's convention (`ProjectRoute` in ranger's `ui/src/App.tsx`). Keep that choice in ranger. An operator should be able to move between a v1 and a v2 project in one workspace without choosing a version or migrating either project.

Try this division of responsibility.

- **Mega** keeps the navigator, workspace, project and machine identity in place. Give ranger the available space and the current palette, typography and spacing. The standalone ranger keeps its own application header and project selector.
- **Ranger** supplies the controls and interaction for the selected project. On v1, filter the board and open a card. On v2, go from the queue to a stage awaiting acceptance and back to the same list. Keep the richer item model, independent views and lifecycle in ranger as they evolve. Reading a conversation in mega leaves the stage awaiting acceptance.
- **At the boundary**, try both palettes and fold and expand the rail with an item open. Check where focus returns, which shortcuts work inside an editor, and what Back does. Try Ctrl+/ during an edit, answer an agent on the other machine and return to the edit. Change the file elsewhere in the meantime and check that Ranger still detects the conflict on save.

## Curation, settled 2026-12-20

Call the v2 view **Curation** in Ranger itself, both standalone and embedded. Keep the two sources Ranger already has, written requests on items and stages and built stages awaiting acceptance. Say what each entry asks of the operator.

An agent reports a stage built. Michael reads the return, tries the change for a few days and comes back to decide whether to accept it. Mega's **Needs you** can be empty that whole time. Ranger still has the stage.

## A square on the Ranger glyph

Try the workspace switcher's small red square at the upper right of the Ranger glyph wherever it appears. It means this project's v2 Curation list has at least one entry. Give the count in the tooltip and accessible name. A v1 board, a flag or uncommitted work alone gets no square.

Suppose an agent on fortyfive has a question and a project on twentytwo has two Curation entries. Mega shows one waiting conversation and a square on twentytwo's Ranger glyph. Answering the agent clears the conversation count. Opening Ranger returns to the same place, even halfway through an edit. Reading the list leaves the square in place. When Ranger reports the last entry gone, the square goes too. Leave Ctrl+/, the conversation segments of each ring and workspace counts alone.

The mark should work before the first visit to Ranger. At `5675cf5`, Ranger's v2 project has the list (`needs`). Try having Ranger supply a small, read-only summary through the owning environment. Check that a change made elsewhere reaches central while a conversation is open, without loading a whole board for every glyph. Keep last-known information distinguishable from a live report of zero.

Avoid polling Ranger's current project index for the marks. In `internal/server/projects.go`, `Index` loads each detected project and asks git for its status. The v1 load can even move a legacy `order.yaml`. Check that displaying the rail leaves those files untouched.

## Curation on the collapsed rail, settled 2026-12-20

When Ranger is enabled, **Show curation on project rings** is on by default. If a project already has a ring and its v2 Curation list has entries, show the same red square just outside the ring's upper right edge. Leave the lower right for a missing checkout. Pressing anywhere on the ring, including the square, opens the usual project pop-out.

Each named workspace can turn the indicator off in **Manage workspace** beside “Show activity outside this workspace”. Offer the checkbox only where Ranger is enabled. **All projects** uses the default.

In the [sketch](../../../work/mega-ranger.html), the same project belongs to `hq` and `focus`. Leave the square on in `hq` for planning and turn it off in `focus`. Only the ring and its label change. The Ranger glyph in either pop-out still shows the square and gives the count. Curation adds nothing to the workspace switcher's outside activity.

## A design system for application extensions

Bring ranger closer to mega's design language in ranger itself, so the standalone application benefits too. Both already use Source Serif 4. The [mega stylesheet](../../../ui/src/index.css) pairs it with Nordwand Mono for labels and offers two palettes. Ranger uses Source Code Pro, a different type scale and a light palette. Its layout expects the whole browser window.

Try the v1 board and a v2 item editor beside a mega project page. Match the type scale, spacing, controls and focus treatment. Switch palettes with the editor open. Can ranger use the same names for text, borders, selection and emphasis as mega while keeping its own way of marking uncommitted work?

If a small set of shared rules emerges, write it down for the next extension. Start with the CSS variables an extension can expect, how it fills the space mega gives it and how its controls behave. Keep the board, queue and stage interactions in ranger. The design system can take shape before we decide how to load an extension.

## What to try first

Can Ranger ship its own project view, fit into mega's main pane and upgrade independently with little work in either application? Use one browser check and change only how the view is loaded. The [sketch](../../../work/mega-ranger.html) shows the intended interaction. Use the actual applications for the comparison.

### Stage 1. Reach a real v2 item through central

Work from disposable copies of mega and Ranger. At planning time the commits are `3e269b0` and `5675cf5`. Ranger has concurrent edits to search, the shell and the API. The committed version has the search and editor this trial needs. Record the two revisions used. Build into scratch and leave both working applications and the operator's installs alone.

Borrow the signed-in central, two machines and fake conversations from [combined](../../../checks/combined.mjs). Give both machines a project called `shared`, this time in **different** scratch directories. Use the same v2 item slug on both with different text. A few tagged items with just `index.md` will exercise search without fetching plans or attachments. Make the results long enough to scroll.

Have the check start one loopback `ranger serve` per machine on its one fixture. Use a fixed mapping in the trial from each registered project to its server. Start with the project index, the v2 project and one item. Pass those reads and the built UI assets through [central's read routes](../../../internal/central/routes.go) and [existing link](../../../internal/central/forward.go). The browser sees only central. Prove which checkout answered from the item text. Cut one link, check that a fresh read there fails and the other still works, then reconnect.

### Stage 2. Compare the two views

Use the same project button and pane for both. Keep the view mounted while answering a conversation. A trial button is enough.

- **Module first.** Give Ranger a second Vite entry that mounts its existing `V2Shell` into an element with its own React root. Pass the project, base URL and palette. Leave the standalone entry intact. Look at `ui/src/api.ts`, `nav.ts` and `style.css` in Ranger. Its client assumes `/api/v1`, navigation writes browser history and the layout claims the viewport. Mega already uses the query and hash for [its own selection](../../../ui/src/selection.ts).
- **Iframe comparison.** Serve the same view as a single-project page without the standalone header or project selector. Find out how little communication it takes to follow the palette and reach [mega's Ctrl+/ handler](../../../ui/src/App.tsx) with focus inside Ranger.

Start each trial with the original Ranger builds and one fake request waiting on twentytwo.

1. On fortyfive, search by word and tag. Open the matching item. Press browser Back once and check the query, filter and list position. Reopen it and leave an edit half written.
2. With the cursor in that edit, press Ctrl+/. Answer the fake request on twentytwo, start a reply draft and return to Ranger. Switch back again. Check both drafts, cursor positions and where each view was scrolled. Record what Back does after the switch. Check focus, the tab title and both palettes with the rail open and folded.
3. Discard the trial edit. Replace only fortyfive's Ranger with a second build carrying a visible difference. Reopen its view in the same mega tab. Check the new UI appeared on fortyfive and the original still works on twentytwo. Check for stale styles or a shortcut firing twice. The check can restart Ranger itself.

### How to decide

Prefer the module if both work with comparable effort. Choose the iframe if it prevents a demonstrated problem or saves substantial ongoing work, counting its own shortcut and theme handling. If neither works simply, show the smallest failing example and bring the decision back. Avoid building a framework to make either pass.

Keep the browser check under `checks/ranger/` so ordinary mega checks still run without Ranger. Keep any build driver and trial changes needed to reproduce it under `probes/ranger/`. Report the rerun command, results for each approach, what each project would have to maintain, and the smallest first change to ship. Review before removing scratch.

Leave Ranger writes and attachments to a later trial. Editing without saving tests the switch. V2 exercises the navigation question. A v1 pass, process management, Curation summaries and the design system can follow the choice.

## What central trusts, settled 2026-12-20

For now, the operator trusts every enrolled environment. Central can load the [module](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules) shipped in fortyfive's installed Ranger into the signed-in page that also controls twentytwo. Keep repository content untrusted. A project supplies cards and attachments. The installed Ranger supplies the code.

Revisit this design before accepting code from a [sandboxed environment](sandboxed-ephemeral-environments.md) whose tooling the operator cannot trust. An ordinary [same-origin iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) shares that trust. Leave support for untrusted environments out of this integration.

## Through the environment

The [owning environment](../../current/mega.md#what-central-knows) resolves the selected project ID to its registered checkout. Ranger supplies the UI and handles convention detection, refresh and file operations. Central carries the interaction over the existing link. The browser needs no route to a workstation, and mega keeps no second roadmap.

- At `5675cf5`, Ranger's `cmd/ranger/serve.go` builds the same HTTP routes for one project and for the daemon. Try serving the interface and assets under a project URL supplied by mega. Check the project index, navigation under `/p/`, API calls under `/api/v1/` and attachments under `/roadmap/` and `/future/`.
- Give each embedded view access to just its own project. Try a v1 and a v2 checkout alongside a broken one, then repair it without restarting. Check that a slow checkout leaves the other usable.
- How do we confine the view to the selected checkout? Keep [central's routing](../../../internal/central/routes.go) explicit. The browser should never supply a host, port or checkout path. Work out how to serve repository attachments safely alongside a signed-in mega page.
- Which gestures are essential on the first pass? Try reading an item first, then moving one card. For writes keep ranger's file and order checks and [central's command rules](../../../internal/central/dispatch.go). Edit the card elsewhere before the move, then in a separate trial lose the reply after a successful move. A conflict needs a fresh read. An uncertain move must never be repeated automatically.

## What carries over

Identify what a second tool would need from mega to appear on a project, reach the right checkout, report availability and let the operator return to work. Keep the roadmap vocabulary in ranger. Wait for a second use before designing a general plugin API.

[Agent coordination](agents-roles-and-lifecycles-in-a-project.md), including linking stages to agents and handing work between conversations, still waits on zodiac, the constellation and ranger's work model.
