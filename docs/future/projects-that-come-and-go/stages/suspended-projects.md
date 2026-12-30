---
title: Put a project away and return through Search
status: built
terminus: not_clean 46f4e0fc0788
accepted: 2026-12-30
---

# Stage 3

Complete the [design](../design.md) on the standalone and central pages, using [Search](project-search.md) and the [two commands](service-suspension.md#wire-and-compatibility). Follow the [shared plan](../plan.md).

## The page stays open

Add the optional suspension field to `ui/src/types.ts` and the two command calls to `api.ts`. Use the project owner's view at the time of the gesture. Fill in central's route table browser names. With no field, list the project as active and offer neither command. Keep the legacy meanings of conversation Resume and Ranger Resume.

In `ProjectDetail.tsx` give an active project **Suspend project** and a suspended one **Resume project**. Keep the page selected. Say that suspension releases idle agents across workspaces on this machine. Make each a deliberate single action separate from removal. Show progress while waiting. Hold both on a stale page, unreachable owner or pending stop. Suppress duplicate presses, show the machine's refusal on the project and never retry on a lost response. Render only confirmed state. Success should not depend on the checkout being missing for Suspend or the last report showing it present for Resume.

Mark a suspended project plainly, with its registered path and machine. Explain that the operator can read history and should put the checkout back before resuming. Include a short reminder such as “Check earlier stop warnings, detached jobs and other writers before removing the checkout.” Suppress the missing checkout alarm, trust and environment notices, activation controls, New conversation, Adopt and Ranger here. Keep project administration, including the removal warning, accessible. Offer the ordinary missing checkout notice again on an active project. A duplicate registration still refers to the existing project. Point the operator to Search if the folder is already registered.

Close the Environment disclosure whenever `ProjectDetail` sees suspension or its existing `stale` flag. Keep the comparison off while either holds. Preserve unsaved override text in the mounted section. Check that the draft is there on reopening. Leave it closed when a live, active report returns. Extend the [changed-file check](project-search.md#try-it) with Environment open before suspension. Change the file while away. Let one tab see suspension and the other lose contact and return directly to active. Check that neither asks for `environment/approved` until the operator opens Environment again. Git runs without activation, so the activation marker alone would miss it.

## One membership, two uses

- In `workspaces.ts` and `App.tsx` keep all members available for Search, administration, direct addresses, project pages and history. Derive the active subset for the side panel and rail before filtering, grouping, picking rings or choosing the no-star fallback. Keep the projects' existing order and workspace-specific stars. Don't change the service's shutdown gate, Environments history or limit reports.
- Mark suspended entries in Manage workspace. Never auto-restore a conversation from a suspended project via the workspace switcher. Preserve the tab's ordinary folds, filter and reply drafts. Neither suspension nor a search entry counts as a conversation read. Keep the existing visible, caught-up reading rule on actual visits.
- In a workspace containing only suspended projects, distinguish “No active projects” from first run and from no memberships. Offer a link to Search with Suspended selected. Keep registration and the workspace switcher in reach. No extra navigator section.
- Finish Search with **All**, **Active** and **Suspended**, independent of workspace scope. Start with All, mark suspended results, preserve the selection through edits, scope changes and the trip to a result and back. Always derive rows from current reports. An old result cannot act as a resume button. A last-known row must say so and offer no live actions.

## Other ways in

Use the same project state on a selected conversation, even in another tab. Keep its history and the link to its project, replacing the input and runtime controls with a suspended notice. Preserve archived status separately. Keep drafts and delivery outcomes in the existing tab store.

Once this view sees suspension, keep it in history mode for this visit. When the project becomes active, offer **Open conversation** to return to normal controls or let the operator select it anew. Keep archived conversations archived. Skip `EventList`'s `useModels` in history mode and display the recorded model ID where needed. Keep `Controls` and the reply box's path lookup inactive until the operator returns. Do not re-run checkout helpers just because Resume landed elsewhere.

Use the existing stale-dialog pattern for Launch and Adopt. Once a dialog sees suspension, keep the entered text available to copy and require a fresh opening to act, even after Resume. Hold the submit path including Ctrl+Enter, model and path lookups, discovery and session previews. Cancel pending effects and ignore late answers. Service refusals still matter in the interval before a page hears the change.

Where Ranger is available, say beside Suspend project, “Save Ranger edits first. Suspending closes this project's Ranger panes and discards unsaved edits.” No extra confirmation or draft check. Leave the pane intact on refusal.

In `App.tsx`, exclude a confirmed suspended project from both `rangerShown` and the list of panes kept mounted. This unmounts even a hidden editor and ends polling. Skip a late mount if `RangerPane` has already been disposed. For a Ranger address of a suspended member, including a bookmark, use `replaceSelection` to show that project's page in this workspace. Leave other views alone. Resume alone never mounts Ranger. Use the ordinary Ranger link to open it again. Keep today's behavior on a simple view switch or a connection loss.

## Try the whole trip

Extend `checks/search.mjs` and the existing surface suites. Use two tabs and the fake harnesses. Keep screenshots of the project, search and suspended conversation in both palettes, including at narrow width with the panel folded.

1. Register an ordinary non-git directory. Leave one idle conversation, an archived one and one with a request. Show the named refusal and no release. Settle the request, leave output unread and a draft in another tab, suspend, and check the runtime exits and the retained page. Leave the second tab scrolled up to an earlier passage and check the passage stays in view when suspension and resumption arrive. Verify no active marks in tree, rail, Needs you, shortcut, tab count, workspace switcher or outside counts. Try keyboard send and a launch dialog left open. No fake receives work.
2. Move the directory away, restart, find the project with a blank Suspended search and by name. Open history and an old link. Check the failed Resume, restore the directory, verify it stays suspended and resume explicitly. With a dialog or history left in a second tab, check an approved fixture activation marker before any further gesture. No new activation or helper request should have occurred. Return deliberately and send once to the original session. Show the correct unread, archive, draft, membership and star behavior, including a workspace with no active project and a suspended project carrying its only star. Give Music and All projects different remembered conversations. The switcher skips a suspended one and still restores an unrelated active one. Try a project whose checkout never leaves.
3. At central take the two-studio trip in the [card](../index.md#cases-to-try). Suspend locally and see it at central, resume through central and see it locally. Try a disconnected owner, a lost answer and a mixed-build pair. Check the other machine's receipts stay empty. Use the existing `upgrade` suite with the revision recorded in stage 2 to check the absence of controls against an older machine and the owning machine's enforcement under an older central.
4. In `checks/ranger/pane.mjs` leave a Ranger edit unsaved. Try a blocked Suspend in another tab and check the draft survives. Then suspend successfully. Check the warning before the press, the pane gone afterwards, the project address and the unchanged file. Cover a hidden pane and a Ranger bookmark too. Resume in the other tab and observe no Ranger reads or writes through a poll interval. Reopen Ranger explicitly and see the saved file. Keep the ordinary switch and reconnect draft checks.

Run `search project environment workspaces tree rail switcher panel dialogs conversation combined commands ranger upgrade` and the [shared gates](../plan.md#at-each-handoff). Update the shortcut and guide, including the path check, the limits of process checks and the two meanings of a missing checkout. Keep the deferred work in the design deferred.

## Progress

Built on 2026-12-29 in `13f2102`. The [guide](../../../current/mega.md#suspended-projects) describes the page as built. The [final design review](../../../journal/2026-12-29.md#stage-3-design-review-on-the-final-build) records both upgrade checks and why the central veto stands.

- Both commands work from the project's page, standalone and through central. A press is remembered for the tab, so leaving the page while agents are stopping does not offer it again.
- A tab that was out of contact for the whole suspension never sees it, and its open conversation carries on as after any lost connection.
- The 14 suites, `ranger/pane.mjs` with the installed Ranger and `make test` pass on one build. The upgrade check passes in both orders from `18d8993`. The search and environment suites also pass in Firefox. No adapter changed, so there was no `make e2e`, and no real harness has been suspended yet.
- The `tree` suite had a race in one step, on `63ce662` too. The step now waits for the page.
- After the [design review](../../../journal/2026-12-29.md#stage-3-design-review), the progress, refusal and confirmed suspension come into view in the tab that pressed, and other tabs keep their place. The review's [long page check](../../../../checks/design/suspend-project.mjs) passes, and `project` covers the same trip with a reader in a second tab. Both also pass in Firefox, and the 14 suites, `ranger/pane.mjs` and `make test` passed again.
- A conversation left open as history now says when its agent is waiting for an answer.
- Terminus `a150ff3c97b9` and `c67c7f5f00a5`, before the design review, were both `clean`. Luca vetoed `open-dialog-misses-suspension-outside-workspace` as too rare, and answered `suspension-can-shift-reading-position` in the guide alone.
- After it, `424e9f7cb991` and `aedb928e9ace` were `not_clean`, and their two blockers are fixed. `46f4e0fc0788`, on the final build, is `not_clean` with one blocker, `central-read-failure-outlives-visit`, in code this stage did not change. Luca vetoed it for this stage, and again the dialog advisory.
