---
title: Choose a profile and come back to it
status: built
terminus: not_clean 711df6bdfa9d
accepted: 2026-12-28
---

# Stage 3

Use the [stage 2 API](saved-choices.md#offer-the-choices-on-both-pages) for the [design](../design.md) on the standalone and central pages. Start by extending the [browser checks](../../../../checks/README.md) on those surfaces.

## One field, three uses

Add the optional fields to `ui/src/types.ts`, calls in `api.ts` and the owning catalog in `owners.ts`. Use one labeled native selector with **No profile** first and profiles alphabetically. In project settings use **Machine default** as the first option instead, showing what it resolves to. Under it show the additions by name, for example “Requests terminus, mercurius, baab and hive. The harness can also load its own servers.” Never infer connection or tool availability from membership. A saved name missing from the list reads “Studio (unavailable)” and waits for the operator to choose. Leave the field out if there is neither an offer nor a saved name.

- **New conversation**. In `App.tsx` and `components/LaunchDialog.tsx` take the project's preference once when opening, falling back only for an unset preference to the owner's `mcp_default` and then to No profile. Put the field after model and effort. Keep it across harness changes and model list replies. Send the selection with the launch. An unavailable selection blocks both the button and keyboard submission. Retain focus behavior, the draft and the stale-view guard. A later preference change in another tab is for the next dialog.
- **Project settings**. In `ProjectDetail.tsx` offer “MCP profile for new conversations”. Use an explicit save or clear, separate from rename, membership and star. Show confirmed state and errors. Preserve the view the edit started in. Leave every existing conversation alone.
- **More**. Keep the Claude and Codex MCP entry and live counts in `InputPanel.tsx`. Put the choice above the existing report in `Mcp.tsx`. Keep the status legend clear about which part is read-only. On pi offer “MCP profile” when profiles exist or a saved name needs repair. Render just the request and pi's limitation, with no live request, count or trouble mark. Preserve the permission warning. A running choice names the request with a hint to release first. Only `state === 'none'` on an active conversation permits editing. Save changes only the next launch, including No profile. If a runtime starts or the owner becomes stale while editing, prevent the stale save. Keep archive and supervision guards.
- A missing conversation profile must be discoverable before pressing Start or sending a prompt. Name it and point to More. Keep the draft and history available. Ensure every start gesture respects the hold, including More and keyboard send. Keep the server's refusal visible if the service sees the problem first.

Use the existing owner, dialog and command helpers. Never retry after an unknown outcome. Preserve the old launch body when there is no profile. An older machine with no `mcp_profiles` offers no profile controls. If a machine changes while a dialog is open, never silently clear or redirect a choice. Preserve the existing build and generation checks.

## Try it

- Run `dialogs`, `project`, `conversation`, `panel`, `side` and `switcher`. Cover the empty setup, machine default, explicit project preference, clearing back to the default, a No profile launch under that default, a one-off change from the rail, switching among all three harnesses, a slow model reply, keyboard launching, and two simultaneous conversations. Check the opening prompt still has focus, and long names fit at 360px in both palettes. Keep screenshots through review.
- Show the separate request and report with a connecting or failed server, an unrelated native one and a missing requested server. Test pi with and without profiles. Exercise release, change, Start and return by prompt. Verify a save alone sends nothing to a harness. Check missing preference, missing saved profile with an empty catalog, repair, unsupervised and archived states.
- Run `combined` and `commands` with two machines whose Studio profiles have different members. Check membership and command destination for each, both project and rail launches, stale dialogs, explicit clear and state after reconnect. Keep `checks/README.md` current.
- Run `upgrade` in both orders with `MEGA_UPGRADE_FROM` pointing to a binary built from `b10725e` (stage 1). This is the last build before the profile API. Stage 2 (`611eae0`) already reports `mcp_profiles`. Check a new central with an older machine offers only the existing launch. An older central with a new machine still launches without additions, even with a machine default and saved project preference. A previously profiled conversation still starts with its saved profile on the new machine. Verify these behaviors with assertions, extending the existing suite where needed.

Run ready suites on one build. Finish the operator guide with the Studio example, how to move an operator's servers out of native configuration by hand, free names, native approval history and the consequences for terminal launches. Cover settings, release and recovery, pi's limits and mixed-build behavior. Update the built design and changelog and follow the [shared handoff](../plan.md#shared-setup-and-handoff).

## Progress

Built on 2026-12-28 and left uncommitted. The three places to choose, the held start for a lost profile and the operator guide are in [mega.md](../../../current/mega.md#mcp-profiles). The evidence is in the [journal](../../../journal/2026-12-28.md#stage-3-of-mcp-server-profiles-is-built).

- **One departure from the text above.** On a stopped Claude or Codex conversation, where profiles are offered, the More item reads "MCP profile: Studio" and the dialog holds the choice alone. "MCP servers: not running" and an empty report stood between releasing and choosing. A running conversation keeps its counts and report.
- `make test` passes. The new `profiles` suite passes, 64 steps, and `combined`, `commands` and `upgrade` have new steps that pass. The full browser run passed apart from one step of `tree`, which this stage does not touch and which passed on three reruns.
- `upgrade` passes in both orders from `b10725e`, protocol 1.
- No adapter changed, so `make e2e` was not run again. Choosing in the pages has been tried against the fakes, not the real harnesses.
- Terminus `62326cf799d8` was `not_clean` with one blocking finding, `mcp-report-stays-live-after-runtime-replacement`. A tab that misses a release and a restart keeps the server list it had when the profile name and counts are the same. The code already did this before the stage. Work paused for Michael's decision on the second finding in this component.

## Reconnect fix requested on 2026-12-28

Michael asked for a small fix to the open MCP dialog. In `Mcp.tsx`, use the existing `PageStale` signal to drop the detailed `ServerReport` while the page or its machine is out of reach. Keep the dialog, profile choice and last-known notice in place. When the page catches up, read the report afresh. Keep the existing profile key and save guards. Leave runtime identity, polling and detection of replacements without a visible disconnect out of scope.

Add a browser check that keeps the dialog open across a disconnect. Have Studio replace one server with another while the tab is away. Keep the profile name and status counts the same. Verify the old server disappears and the new report appears without reopening the dialog. Run `profiles` and `conversation` on one build, `make test` and a fresh Terminus working-tree review. Record the result here and in the journal.

### Result

Done on 2026-12-28. While the page or its machine is out of reach, the dialog drops the list, keeps the profile and its last-known notice, and says "The servers are read again once the connection is back." It reads the list afresh when the page has caught up.

- The new check in `profiles` trades `baab` for `harp` in Studio while the tab is away, with the counts the same. On the code before the fix the dialog still listed `baab`. With it, `profiles` (67 steps) and `conversation` (270 steps) pass on one build, and `make test` passes. The other suites were not run again.
- Terminus `711df6bdfa9d` was `not_clean`. The finding this fixes was not raised again. Its one blocking finding is new, `mcp-report-misses-equal-count-status-changes`: with the page connected, one server failing as another recovers leaves the counts the same, so an open dialog keeps the old badges. The code already did this before the stage. Michael vetoed it on 2026-12-28 as over-hardening: opening the dialog again reads the list, both changes have to fall within one update, and the suggested fix adds a revision to the service's summary, which Michael's decision rules out.
