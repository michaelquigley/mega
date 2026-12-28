---
title: Choose a profile and come back to it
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
- Run `upgrade` with `MEGA_UPGRADE_FROM` set to the prior build in both orders. Check a new central with an older machine offers only the existing launch. An older central with a new machine still launches without additions, even with a machine default and saved project preference. A previously profiled conversation still starts with its saved profile on the new machine. Verify these behaviors with assertions, extending the existing suite where needed.

Run ready suites on one build. Finish the operator guide with the Studio example, how to move an operator's servers out of native configuration by hand, free names, native approval history and the consequences for terminal launches. Cover settings, release and recovery, pi's limits and mixed-build behavior. Update the built design and changelog and follow the [shared handoff](../plan.md#shared-setup-and-handoff).
