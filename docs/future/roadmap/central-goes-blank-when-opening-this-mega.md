---
title: central goes blank when opening this mega
state: evaluating
created: 2026-12-20
tags: [defect, enhancement]
---

Michael pressed the information glyph on central's rail and the whole page went blank. Back could not recover it. Opening “This mega” should show central's own build and leave the open conversation and draft intact.

Michael also wants a version button on each row of Environments so he can see which build of mega is running on each connected machine.

## Cause

The rail glyph and the expanded [footer's version button](../../../ui/src/components/SideFooter.tsx) both open the same dialog through local state. Opening it adds no browser history entry.

[Central](../../../internal/central/server.go) returns its own build on `GET /api/version`. Only the [standalone service](../../../internal/server/about.go) adds `tested`, harness status and configuration snapshots. Central's [state](../../../internal/central/state.go) carries harnesses on each machine. The [page type](../../../ui/src/types.ts) assumes `tested` is always present. With no local harness status, [AboutPanel](../../../ui/src/components/About.tsx) reads `about.tested[h.value]` and throws during render.

## Central and standalone

On central show its build details, log destination and “This page” status. Omit the Claude Agent SDK, harness rows and configuration snapshots. Keep the full standalone panel. Make the page type reflect the two responses.

## Version on each environment

Put the same information glyph beside Plan limits in each [environment row](../../../ui/src/components/Environments.tsx). Give it a tooltip and accessible name such as “Version on twentytwo”. Enable it while that machine is live. Read its version on opening through the existing [`GET /api/environments/{id}/version` route](../../../internal/central/routes.go). No polling or workstation update is needed.

Name the selected environment in the dialog and show its mega version and build details first. Reuse the standalone panel's machine details, including the harness versions. Omit “This page” here because central serves the browser interface. Keep the result tied to the selected machine. If the read fails or the machine disconnects, say so in the dialog and keep Close available.

## Check

In [combined](../../../checks/combined.mjs), open the dialog from the rail and the expanded footer with a conversation and draft open. Check central's version and log, the absence of workstation rows, and that closing returns to the same usable page with the draft intact. Keep the [standalone checks](../../../checks/side.mjs) passing.

Open Version on each of two live machines. Verify the request and displayed details belong to the selected machine even when both run the same build. Take one offline and check that the other's button still works. The [central API check](../../../checks/central.mjs) already covers the separate version routes.
