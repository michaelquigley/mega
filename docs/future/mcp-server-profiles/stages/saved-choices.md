---
title: Remember the project preference and the conversation choice
status: built
terminus: not_clean 1473d033b537
accepted: 2026-12-28
---

# Stage 2

After [stage 1](runtime-additions.md), connect the configuration and service to the adapters. Finish the API on a standalone mega and through central. Read the [design](../design.md) and [shared plan](../plan.md).

## One configuration per environment service

In `internal/config/config.go` add optional `mcp` to `mega.yaml`, loaded and checked at startup. Use maps keyed by the names shown in the chooser. Keep server order within each profile and list profiles alphabetically. The operator supplies the paths. Here is one possible installation.

```yaml
mcp:
  servers:
    terminus:
      command: /opt/tools/bin/terminus
      args: [serve]
    mercurius:
      command: /opt/tools/bin/mercurius
    baab:
      command: /opt/baab/bin/baab
      args: [mcp]
      env_vars: [XDG_RUNTIME_DIR]
    hive:
      command: /opt/baab/bin/baab
      args: [hive, mcp, --build, /srv/music/build]
  profiles:
    Development: [terminus, mercurius]
    Studio: [terminus, mercurius, baab, hive]
  default: Development
```

Each command names one absolute executable. Keep args as separate strings and `env_vars` as names only. Use absolute paths for the build and any roots so the same definition can serve several checkouts. No shell, arbitrary harness options, literal environment maps or secret fields. Treat arguments as non-secret, since native command lines and diagnostics can show them.

Explain in the guide that `env_vars` requests forwarding from the project's resolved environment. Codex takes the names directly. For Claude and pi document what the [stage 1 check](runtime-additions.md#evidence-required) found about native inheritance. Each harness may also pass other variables under its normal rules. For baab the studio and the project need to agree on `XDG_RUNTIME_DIR` when set.

Give config errors at load with the offending field and index or name. Require distinct, trimmed, nonempty profile names without control characters. Reserve the No profile and Machine default labels. If `mcp.default` is set it must name a profile. With none the machine suggests No profile. Use case-sensitive lookups with exact spelling. Require portable server identifiers (letters, digits and single underscores, beginning with a letter), nonempty profile membership without repeats, known references, usable variable names and no NULs. Test missing configuration, shared servers, order, invalid entries and the example through dd. A saved name absent from a valid configuration is a different case. It must never prevent mega starting.

Pass the immutable catalog through `cmd/mega/startup.go` and `service.Options`. Keep one lookup for instantiating a selected profile and derive a public list of names and membership only. No server commands in the state object or public view types. No lookup or execution on central.

## Store two independent names

Add optional `mcp_profile` strings to `model.Project` and `model.Conversation` with explicit dd tags. The first is a dialog preference. The second is a launch request. On a project, missing and empty follow the machine default. On a conversation, missing and empty mean No profile, including old registry entries and adoption. Omit empty values when writing. No backfill, log change or versioned copy of the definition. Keep a removed name across unrelated registry writes. Older binaries cannot be relied on to preserve these new selections if the operator rolls the service back.

- Pass the launch choice in `service.LaunchChoice`. In `StartConversation` check the name before resolving the project or writing a conversation, and store it with the initial request. Omission means No profile for compatibility with older clients. Only the launch dialog preselects a project or machine default. It resolves the preference on opening and sends the concrete choice.
- Resolve the saved name in `prepareLaunchLocked` before marking the runtime running. This supplies `harness.Spec` for creation, Start and a prompt that starts a stopped session. A missing name on return is a conflict naming the profile and the remedy. Keep the existing failed launch path and clear busy. Send no prompt and start no runtime. A prompt to a running session goes straight to it. `Resume` after supervision loss stays an acknowledgment.
- Add a service operation for the conversation choice. Validate and write under the same lock as admission to Start. Require an unarchived conversation with no runtime and no unresolved loss of supervision. Check `idleCheckLocked`, recorded runtime state and live runtime, release and switching guards. Refuse while starting, running, stopping, archived, unsupervised or closed. Accept a valid name or an explicit empty choice, including when the old name is missing. Save only the name and publish confirmed state. Never start a runtime or copy a project default here.
- For the project preference use a separate operation or a pointer field on `ProjectChange` so rename and star cannot clear it. No conversation writes. Both operations should work while the checkout or harness needs repair.

## Offer the choices on both pages

In `internal/server` carry `mcp_profiles` as an ordered array of `{name, servers}` on the environment's state beside `types`. Send it even when empty so a current page can distinguish an old machine. Include optional `mcp_default` alongside the catalog in service state, on the wire and on the owning environment at central. Carry the optional `mcp_profile` on project and conversation views, including action answers. The existing `mcp` summary and live list remain runtime reports only.

| Request | Effect |
| --- | --- |
| `POST /api/projects/{id}/conversations` with optional `mcp_profile` | Launch with the requested name |
| `PUT /api/projects/{id}/mcp-profile` | Set the preference, return the project |
| `PUT /api/conversations/{id}/mcp-profile` | Set the stopped choice, return the conversation |

Each PUT takes `{"mcp_profile":"Studio"}` or `{"mcp_profile":""}`. Refuse a missing key, null, wrong type or unknown name as invalid. Clearing a project follows the machine again. Clearing a conversation selects No profile. Accept no executable data as a definition. Return 200 on successful PUT. Keep existing launch and lifecycle error codes.

Add the routes to the service patterns and `internal/central/routes.go` as actions with `asProject` and `asConversation` respectively. Leave `renameOnly` and the star boundary alone. Carry the catalog on each owning `environmentView` in `internal/central/state.go`. Preserve a missing catalog as absent through central. No global union. Keep owner qualification, generation guards, sign-in and the existing unknown-outcome rule. No automatic retry. These are optional state fields and new actions. Keep link protocol 1 and prove both upgrade orders.

## Prove it

- Test registry load, write and reload with old, empty, removed and selected names. Change the default and the preference while two conversations share a checkout, restart the service with a changed Studio and verify launcher inputs, including Start versus Prompt, exact IDs, adoption, archive/reactivation and lost supervision. Remove Studio and restart. Prove history still works and no prompt or Launch occurs on a refused start. Clear or change the selection and try again. Race a change with a held launch and release.
- Replace the stage 1 injection in the real round trips with actual service options and choices. Run `make e2e`, preserving its map and admission rules. Keep the simultaneous Studio and Development check. Restart the service with the edited definition between release and return.
- Exercise request validation and response shapes, including explicit clear. Check storage, state and action replies with a distinct sentinel in the configured arguments. Inspect fields introduced by this feature for accidental disclosure. Native transcripts, errors and tool inputs are still harness output. Verify cross-machine routing with like-named profiles of different membership and stale actions that send nothing.
- Update the guide for configuration, storage, API, adapters and compatibility, the built design for the choices now available, and the changelog for the operator. Follow the [shared gates](../plan.md#shared-setup-and-handoff).

## Progress

Built on 2026-12-28 and left uncommitted. The catalog, the two saved names, the API and central's part work as [mega.md](../../../current/mega.md) describes under "MCP profiles". No page offers a choice yet. The evidence is in the [journal](../../../journal/2026-12-28.md#stage-2-of-mcp-server-profiles-is-built).

- `make test` passes. The full `make e2e` passes on all three harnesses. `TestClaudeProfiles`, `TestCodexProfiles` and `TestPiProfiles` now use real service options and choices, with a service restart on an edited Studio between release and return.
- The link protocol stays 1. The `upgrade` suite passes in both orders from `b10725e`, with one new step for the profiles in central's state.
- Terminus `1473d033b537` was `not_clean`. Its two blocking findings repeat the two Michael vetoed in stage 1, under new names and with no new evidence. No other blocking finding was raised. After it came only one sentence in `mega.md`, one code comment and these records.
- For stage 3: the two new routes have no `browser` name in `internal/central/routes.go`, since no page calls them. `mcp_profiles` is absent for a machine too old to offer profiles and `[]` for one with none.
