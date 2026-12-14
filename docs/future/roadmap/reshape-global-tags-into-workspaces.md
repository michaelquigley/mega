---
title: reshape global "tags" into "workspaces"
state: evaluating
created: 2026-12-12
---

what we started doing with project-level tags and the global filter... that needs to be re-shaped into a "workspaces" concept.

we need a workspace as the structure above a project. projects can be admitted to one or more workspaces. selecting a workspace filters the side panel just like a tag today... "needs you" and everything else on the side panel is filtered to just the selected workspace(s).

## How Michael works, 2026-12-13

“i already know i work in separate logical workspaces... i just want mega to map that model. also, when giving demos or showing other people... i don't necessarily want them to see my entire constellation.”

[Try the sketch](../../../work/mega-workspaces.html) in a browser. It opens on music's management page. Star archive, switch to hq and look at archive there. Try the layers button on the collapsed rail. Middle-click demo. The sample projects and any edits live only in the page. A new tab gets the original sample data. The sketch covers workspace controls, with the rest of mega abbreviated.

## Decisions

- **One workspace per tab.** A project can belong to several workspaces. Pick one workspace at a time. Two tabs can work in different ones. One selection settles which star changes and which preference governs attention.
- **All projects** is permanent. It contains every registered project automatically and has its own stars. A fresh tab starts here unless its address names a workspace. Anyone who never creates a workspace keeps today's arrangement.
- **Named workspaces** can be empty. Register a project in music and it belongs to music and All projects. Register in All projects and it starts there alone. The same checkout is still registered only once.
- **A star belongs to the membership.** A project can be starred in music and unstarred in hq. The rail shows the selected workspace's starred projects, or all its projects when none there are starred. Every conversation and its reading position belong to the same project whichever way you reach it.
- **Management.** Put the selector on its own line above Needs you. Give it its own pop-out on the rail. Reach one management page from the selector, with the name, the preference for attention elsewhere and all registered projects with membership and stars. Also manage memberships in Project settings.
- **Removal.** Taking a project out of music removes its star there. Deleting music removes its memberships, stars and settings. Both leave projects, conversations and native sessions alone. Reserve “workspace” for this grouping. Call today's destructive “Remove from workspace” action “Remove from mega” and keep its confirmation.
- **Existing tags go away silently.** Michael has barely used them. Create no workspaces from them. Keep today's stars in All projects.
- **Keep it small.** If concealing something would take substantial restructuring, bring the case and its cost to Michael first.

## Switching and showing the work

Within a tab, each workspace remembers its own last conversation and project folds. Switching reopens the destination's last conversation if it is still active there. Otherwise leave the main pane clear. Nothing carries over from the workspace being left, even when the two share a project. Keep reply drafts with their conversations and one filter per tab. A conversation kept off screen stays unread.

**Show activity outside this workspace** starts on. Needs you, Ctrl+/ and the rail's count always work within the selected workspace. Preserve the service's order. With the option on, a small square on the switcher signals that something waits elsewhere. The switcher's tooltip gives the outside count. The browser tab's count and gold mark cover all projects. With the option off, hide the square and outside count and let the tab reflect this workspace alone. The open list still marks every workspace that needs you. The tray follows the whole instance either way.

During a demo Michael wants unrelated projects out of sight. The other workspace names can show in the selector. Management deliberately lists all registered projects, and registration browses folders. A shared project brings all its conversations with it. A workspace controls what the page shows. Anyone with access to mega can switch workspaces.

Shutdown still waits for every project. While shutdown is armed, the banner, footer and rail tooltip give the overall status. Show names and links only for conversations in this workspace and summarize the others by count. Outside work can still prevent shutdown even when the outside activity preference is off.

## Opening a workspace in a new tab

Michael would use a bookmark or open a workspace straight from the selector for a spur-of-the-moment demo. Keep this if it stays small. Each choice is a link. An ordinary click switches in place. A middle click opens just that workspace in a new tab, with no project or conversation selected. A rename keeps the bookmark working.

Resolve the requested workspace before showing any projects. For a missing or deleted workspace, show “Workspace unavailable” and the selector. Never show All projects as a fallback for a broken demo bookmark. Michael rarely uses Back in mega. Back and Forward can follow the saved address, even if it returns to another workspace.

## Placement to try

The sketch uses the existing type, palette and column width with a Material layers glyph. Show the workspace name and a chevron in the expanded panel. Keep the name in the rail button's tooltip. Keep Ctrl+| and open the same list beside the rail without expanding it. Put All projects first, named workspaces alphabetically after it, a check by the current one, then Manage workspace and New workspace.

Create by name and open the new workspace's management page. Keep the projects in name order there, so checking one or starring it never moves the next target. Show the checkout to distinguish projects with the same name. Offer a star only alongside a member. Changes save individually. All projects has fixed membership and only its stars are editable. Ask before deleting a named workspace. The deleting tab returns to All projects after confirmation. Other tabs on it get the unavailable view.

## Implementation plan

Michael accepted this plan on 2026-12-13. Build one feature in two stages and keep both in the same release. The sketch gives the starting placement for Michael to try.

This card is the plan, with Terminus at each stage. The existing registry holds the extra list, the browser chooses from one complete read, and there is no conversion or new service to coordinate. Revisit a separate spec, work order and Mercurius review when [several environments](central-application.md) need to agree on who owns the memberships.

### Stage 1. Store the groups and their memberships

- In `internal/model` give a named workspace an ID from `registry.NewID()` at creation, a trimmed name, a boolean for showing outside activity and a list of members. A member holds a project ID and a star. Require distinct nonempty names ignoring case and reserve All projects. Store the list of named workspaces on `registry.Document`. Clone the list and each member list in `Document.clone`. Keep `Project.Starred` for All projects. Derive its membership from the registered projects. No stored duplicate of All projects or reverse list on each project.
- Use the existing service lock, `s.update` and confirmed change announcement. Change one member at a time. Adding an existing member preserves its star. Removing an absent member is harmless. A star change on a missing membership must never add it back. Verify the workspace and project in the write. Reject a registration into a vanished workspace without registering the checkout. Add the project and membership in one write. On removal from mega drop its memberships in the same write that removes the project. Deleting a workspace never calls `RemoveProject`.
- Add `workspaces` to the complete state read in `internal/server/projects.go`. Each entry carries `id`, `name`, `show_outside` and `members` with `project_id` and `starred`. Return empty lists as arrays. Keep the service's attention, shutdown and stream instance-wide. The service never stores a tab's current workspace.
- Add `POST /api/workspaces` with a name, and `PATCH` and `DELETE` on `/api/workspaces/{id}` for settings and removal. On `/api/workspaces/{id}/projects/{projectID}` use `PUT` to join, `DELETE` to leave and `PATCH` with `starred` to change a star. The existing project patch still handles the All projects star and the project name. Registration takes an optional `workspace_id`. Keep the service's existing typed refusals and HTTP mapping.
- Add the new fields and commands alongside the current UI until stage 2 replaces it. Test registry copy isolation, restart with an empty and a populated workspace, independent stars, two editors changing different memberships, stale star after removal, failed registration, removal in both directions and the state read and change notification. Preserve checkout uniqueness and existing removal refusals.

### Stage 2. Switch the page and retire tags

- **One selection.** In `ui/src/selection.ts` read `/?workspace=<id>` alongside the existing `#/p/<id>` and `#/c/<id>` fragments. The root already serves the page. Use the URL as the tab's workspace choice. Handle a plain switch in the page without a reload, update the address and selection together, and let modified clicks follow the link. Read the address on history traversal too. Keep folds and filters out of it.
- **One view.** Derive the selected projects with their effective stars, their conversation IDs, the ordered local waiting IDs and the outside count from the confirmed state and the address. Use this in `App.tsx` for selection, reads, Ctrl+/ and tab indicators, and feed both panel forms from it. A missing workspace, an empty one and the first load have distinct displays. Never briefly render all projects while resolving a named workspace. Keep the full list for management, shutdown accounting, registration and deciding whether a project has actually been removed.
- **Navigation and reads.** The main column currently follows the hash independently of the navigator. Check membership before opening a conversation or acknowledging output, including on reload and when another browser removes a membership. Keep the existing checks for visibility, overlays, the current address and the latest output. Close a pop-out for a project that leaves the view. Reuse the reply box's existing per-conversation draft handling.
- **Controls.** Replace `tags.ts` and `components/Tags.tsx` with the shared view and switcher. Use `PopOut` down on the panel and beside on the rail. Reuse `treeGroups`, the conversation filter inside the workspace and the project page's star with the right target. In `prefs.ts` write explicit fold choices per project to session storage. Ignore the old browser-wide fold keys. Keep width, collapse and palette preferences as they are. Replace tag chips in `ProjectDetail` with named workspace checkboxes. Submit the active workspace from `RegisterProjectDialog`. Render management in the main column, using confirmed changes and visible errors as Project settings does.
- **Retirement.** Remove project tags from the model, clone, service update, API and UI. Stop reading pressed tags. Keep registry version 1. The existing non-strict YAML read ignores the old `tags` key and the next normal write omits it. Prove this with a registry containing tags, stars and conversations. No startup rewrite, conversion, prompt or log change. Document that an older build writing this registry loses named workspaces it does not understand.
- **Vocabulary.** Use “this mega” or “instance” for the whole and “state” for the complete read. Cover live UI text, errors, shortcuts, code, tests, active guides, glossary and README. Keep historical records intact. Update `docs/current/design.md` with built behavior as it lands. Give operators the new feature and the data rule in Unreleased, including any API break.

### Stage 2 upgrade

Michael accepts a manual reload of open tabs on this upgrade. Replace `GET /api/workspace` with `GET /api/state` and `workspace_changed` with `state_changed`. Retire the old route and stream signal together. Update the tray, browser, check helpers, intercepts and version probes. Keep the build header on the new read. Lead Unreleased with the API break and tell operators to reload open tabs after restarting mega. The previous page needs a successful read to show its usual reload notice and can no longer get one.

The launcher can meet an older mega still running. In `cmd/mega/startup.go`, have `isMega` probe the new route first and try the old route when the new one is missing. Keep the check for a shutdown gate. Test both versions and an unrelated listener. An older launcher will no longer recognize a newer service.

### How to show it works

- Start with the [side, rail, switcher, project, shutdown and first-run suites](../../../checks/README.md). Replace retired tag steps with workspace cases. Use a project shared by music and hq, starred only in music, plus one exclusive to each. Check the no-stars rail fallback, blank workspace, registration, project settings, management, deletion and a second browser following changes. Check the narrow panel, both palettes, keyboard and rail pop-outs.
- Leave a draft in hq. Open demo in another tab, reload it and check the original draft. Switch the original tab to demo too. Check first paint as well as settled state, each workspace reopening its own conversation, an excluded conversation leaving the pane, and new output there remaining unread. Try the bookmark after a rename and after deletion. Give an outside project the only pending request. Check both option settings, Ctrl+/, rail, tab title and mark, and shutdown waiting on that project.
- Each stage gets `make test`, `make checks` on a disposable build and Terminus review under the repository's finding rules. Compile the tagged e2e package if renaming its service calls. No harness behavior changes. The sketch check in `checks/design/workspaces.mjs` exercises only the sketch.

## Built

**Stage 1, 2026-12-13.** Storage, membership, workspace stars and the service commands are built as planned above. The page is unchanged. The [journal](../../journal/2026-12-13.md) has the details and the Terminus record.

**Stage 2, 2026-12-13.** The interface, the retirement of tags, the vocabulary and the API transition are built as planned above, with the look Michael approved from screenshots. Folds are kept per tab and no longer forget a removed project's choice, since a stale ID in a tab's storage harms nothing. The same journal has the details.

**Follow-up, 2026-12-14.** Folds are kept by workspace within the tab, and a conversation carried over a switch leaves the destination's tree alone, as ruled below. The [journal](../../journal/2026-12-14.md) has the details.

**Follow-up, 2026-12-14, pop-out menus.** The shared row margins, the switcher's two glyphs and its squares for the workspaces that need the operator are built as ruled below. The same journal has the details.

**Follow-up, 2026-12-14, outside activity on the switcher.** The square at the layers glyph, with the outside count in the switcher's title and accessible name, replaces the muted line and the rail's “+N” as ruled below. The same journal has the details.

**Follow-up, 2026-12-14, last conversation per workspace.** Each workspace reopens its last conversation in the tab, replacing carry-over, as ruled below. The same journal has the details.

## Follow-up, 2026-12-14. Project folds within a tab

Trying stage 2, Michael found that expanding a project in one workspace expanded it everywhere it appeared. He wants to come back to each tree as he left it. Within a tab, remember project folds separately for each workspace, including `all projects`. A reload keeps those choices. A fresh tab starts with the defaults from each workspace's stars.

Opening a conversation from Needs you, Ctrl+/ or a link still reveals its project in that workspace without saving a fold choice. Switching workspaces leaves the destination tree alone. If atlas is folded in hq, it stays folded even when hq reopens maps. The same applies when switching from the rail and then expanding the panel.

In `ui/src/prefs.ts` use the workspace ID and project ID together for both the explicit choices in `sessionStorage` and the temporary expansions in memory. `SidePanel` already has `view.id`. It stays mounted when the rail replaces `Sidebar`, so it can distinguish a new selection from a conversation reopened by the switcher. Leave the filter, panel width and panel collapse alone. No service change.

In `checks/workspaces.mjs`, fold atlas in music and unfold it in hq, the reverse of its star defaults. Check both on return and after reload with no conversation selected. Check that `all projects` and a fresh tab are independent. Exercise the maps switch above from both the panel and rail, and check that following a link still reveals atlas only where opened.

## Follow-up, 2026-12-14. Pop-out menus and workspace attention

[Try the switcher](../../../work/mega-workspaces.html#switcher). In music, the check and the square can appear together. Switch to demo, which hides outside activity, and open the list again. The squares still show where to go.

- **Row margins.** Leave 10px between either end of a highlighted row and the inside edge of the menu, as in the rail's ring pop-out. Share the `padding-inline` rule in `ui/src/index.css` across the ring, the workspace list on the panel and rail, the reply bar's More menu and the `@` path picker. Keep the scroll bar at the edge. The gap between the pop-out and its button stays as it is. Plan limits and Keyboard shortcuts have no selectable rows.
- **One row of actions.** Under the divider, centre the settings and plus glyphs side by side. Use `IconButton` for the tooltips and accessible names “Manage workspace” and “New workspace”. Manage still acts on the current workspace and is absent when that workspace is unavailable.
- **Which workspaces need me?** Put one waiting square to the left of each name whose Needs you list has anything in it. Use the existing square and waiting colour, with “Needs you” as the accessible description. Leave its space empty on quiet rows so names line up. Keep the current check on the right and the order unchanged. No counts, project names or conversation titles in the menu.
- **Only while open.** Opening the switcher explicitly asks about all workspaces, even with “Show activity outside this workspace” off. Closing it leaves the usual outside indicators governed by that option. Keep the marks current while open and follow the panel's last-known treatment when stale.

Use the complete state already in the browser. In `ui/src/workspaces.ts` map `state.needs_you` to the set of projects that need attention. This includes both pending requests and unread output. A named workspace qualifies if any member is in that set. A shared project can light up several rows. Mark `all projects` whenever anything waits, including a project in no named workspace. Pass the result to `WorkspaceSwitcher` without broadening the conversations shown in the panel. No new read or service change.

In `checks/workspaces.mjs` check both placements and palettes, aligned names and marks, the current check, and both glyphs' titles, accessible names and actions. Replace the old assertion on the two visible labels. With outside activity off, open the menu and check that a shared project's unread output marks both workspaces and `all projects`. Clear it from another tab and watch the marks update without closing the menu. Check a pending request in a project with no named workspace, and that the closed switcher gives nothing away. Measure both sides of the row highlights in the affected suites, including a scrolling list.

## Follow-up, 2026-12-14. Outside activity on the switcher

Michael chose **Square only** in the [sketch](../../../work/mega-workspaces.html). On the panel and the rail, place a 7px square with 1px corners in the menu's waiting colour at the upper right of the layers glyph. Replace “2 more elsewhere” under Needs you and “+2” on the rail. Keep the exact outside count in the switcher's tooltip and accessible label alongside its name and shortcut. The rail's count and its tooltip describe local activity alone. The Preview bar belongs only to the sketch.

In `WorkspaceSwitcher` use `view.outside > 0` for the square and count. A shared project visible here counts as local even if several rows in the open menu are marked. In `all projects`, with outside activity off, or when nothing waits elsewhere, omit both the square and the outside count. Follow the existing last-known treatment when stale. Remove the redundant `outside` prop through `App`, `SidePanel`, `Sidebar` and `Rail` and the old count styles. Update the option's help text. Leave the open list, tab, tray, Ctrl+/ and service alone.

In `checks/workspaces.mjs` replace the old count assertions. Check the switcher on the panel and rail with only outside work waiting, with the option off and back on from another tab, and with only a shared project waiting. Verify the count in the tooltip and accessible label, and that the open list still shows where to go with the option off. Use the existing light and dark screenshots.

## Follow-up, 2026-12-14. Last conversation per workspace

Michael retired carry-over entirely. Open maps in music and switch to hq for the first time. The pane is clear even though both have atlas. Open legend in hq. Switching back to music reopens maps and returning to hq reopens legend. A project page never travels between workspaces either.

Remember one conversation ID per workspace in the tab's `sessionStorage`, including `all projects`, keyed as for folds. Record the conversation actually shown. A hidden address, Project settings and Manage workspace leave the last conversation alone. A reload keeps the record. A fresh tab starts with none.

Only an ordinary choice in the switcher uses that record. In `App.tsx` replace `kept` with a lookup against the destination view and the state already in the page. If the conversation is gone, archived or outside the workspace, select nothing. Set the workspace and selection together in the address. Links, reload, Back and Forward follow the address as before. A middle click still opens just the workspace. Keep the usual draft and read behaviour when a conversation reopens. No service change.

Replace the same-conversation test in `SidePanel` with the distinction between a switch restoring a conversation and the operator opening one. A restore leaves folds and tree scrolling alone, including after expanding the rail. A direct link still reveals its project.

In `checks/workspaces.mjs` replace the carry-over expectations on the panel, rail and Back. Exercise maps and legend above with atlas folded, a draft, a visit to settings, a reload, `all projects` and a conversation that leaves the workspace. Separate two cases for verse. In a fresh tab, a link to verse in hq shows nothing and switching to music opens nothing, leaving verse unread. In a tab that last opened verse in music, returning to music reopens it and the usual read rules apply.

## Deferred and why

Multiple simultaneous selections would require rules for conflicting stars and attention settings. Saved layouts and separate histories would add state to manage for little gain today. Workspace names can be visible during demos, so omit a presentation mode. Cross-environment membership belongs with the [central application](central-application.md) when a tab can reach more than one environment.
