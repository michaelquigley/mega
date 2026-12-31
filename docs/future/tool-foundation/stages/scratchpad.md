---
title: Build a standalone scratchpad and write down the protocol
---

# Stage 2

Work in the new sibling repository `mega-sdk`. Start with [the scratchpad](../design.md#what-a-tool-author-supplies) in `examples/scratchpad/`. A single executable serves a page and accepts `scratchpad add "Listen to the count-in"`. Give it a private store and a loopback listener. Add a note from the CLI, edit it in the browser and find it after a restart with no mega running.

Use the same note operations in standalone and hosted mode. Keep helpers with the example. Once it works, identify any Go or TypeScript code another author could use unchanged. A separate library can wait until it earns its place.

## Host the same example twice

Give the example a small local test host. Start one child with `serve --mega <host-file>` and a fresh store. Read its announcement. Mount its entry on a test page for one project and again for the environment. Supply the two scopes, a project label lookup backed by test data, local requests, visibility and navigation.

Use [stage 3](hosting.md) for the real proxy, Central routing, size limits, link failures and restarts. Use [stage 4](tool-views.md) for mega's history, workspace and reconnect behavior.

## Write down the exchange

Write `docs/protocol/` alongside the example. Include version 1 messages and request and response examples an author can implement without a shared library or a mega checkout.

- **Launch.** Specify the private JSON host file (protocol version, run ID and data directory), one-line announcement, installed assets, build, glyph, scopes and shutdown. Use stderr for diagnostics. Read the run ID once. Shut down on stdin EOF. Take exclusive ownership before opening the store or announcing readiness. The example can follow [mega's registry lock](../../../../internal/registry/lock.go).
- **Scope.** Follow the [records-only contract](../design.md#what-version-1-can-do). Store the local project ID from the route. Treat note text, including paths and URLs, as data. The environment view works with zero projects.
- **Routes.** Show [both hops](../design.md#carry-a-request) for read-only installed assets under `embed/` and JSON under `api/`. Check Host and Origin in both modes. Hosted operations require exactly one matching `Mega-Tool-Run`. Standalone uses its own namespace and refuses both that header and mega's public routes.
- **Browser.** Specify `embed/index.js` and `mount(element, options)` with scope, project ID where applicable, theme, prefix, scoped requests, navigation, visibility and an unmount function. Give builds distinct entry URLs and imported assets content-based names. Reserve `mega_run` for the host. Only the visible mount may push or replace its suffix and state through the [host's navigation interface](../design.md#mount-and-return).
- **Labels.** The mount option `projectLabel(localID)` returns the project's display label on this machine or `null` for an unknown ID. Look it up when showing or refreshing notes. Keep the ID on each attributed note. The scratchpad supplies “Unassigned” for no ID and “Removed project” with the retained ID for a missing registration.
- **Writes.** Document the 1 MiB action request limit at both hosts and Central's 16 MiB action answer limit. Define the host's `Mega-Tool-Result` header with `tool` for complete tool answers including errors, `refused` for definite host refusal and `unknown` for uncertain writes. After possible submission, a lost or unreadable answer or missing or invalid marker means `outcome_unknown`. Never retry a write automatically.
- **CLI.** Follow the [destination rule](../design.md#the-agents-way-in). Use the key `scratchpad` by default and allow an explicit key. Send directly to loopback without proxies or redirects. Leave automatic selection for [stage 5](agent-commands.md).

## Try it

Use two projects named Recorder with different IDs and no checkouts. Add a note with optional `conversation_id` in the JSON under one project's route. Show it once in that project and once in the environment. Refuse reads and edits of that ID from the other project. Check that the label beside Save identifies the same Recorder in both views and distinguishes it from the other one. A new environment note says “Unassigned” before Save. Edits preserve attribution. Change the test lookup to rename the project, then remove its ID and reuse the name under a new ID. The note follows the rename and stays with the removed ID.

Hide a mount and return to its draft. Check polling pauses. Open the same note in both views. Save a change in the project, then try saving the older edit in the environment. Check that the scratchpad explains the conflict and keeps the text. Give it a sample uncertain result and check that it keeps the draft and tells the operator to check the notes before saving again.

Test the example's own boundaries directly. A second process cannot open the same store. A CLI add receiving a redirect sends nothing to its target. A hosted add sent to a standalone listener leaves its store untouched. Hand off the build, protocol and directions to reproduce the checks. Leave pinning for stage 4.
