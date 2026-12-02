---
title: shown environment values can outlive their resolution
state: evaluating
created: 2026-11-25
tags: [defect]
---

Show values on a project's environment section keeps the changed variables' values in the page's memory, and the section draws them under whatever resolution the service reports now (`EnvironmentSection.tsx`, `values` beside `env.resolved`). They are never checked against it. Say Show values ran under activation A and the operator then saves override B. The section hides the table while B is not resolved. Once Resolve resolves B, A's table comes back beneath B's time, fingerprint and names, and the page shows an older result as part of the current one. Draw the values only while their source, fingerprint and names match the resolution the service reports, or drop them when it changes.

Raised by terminus `b355b84ff561` on "reading the workspace starts nothing" as blocking (`single-authority`). The table dates from `6903c64` (2026-11-12). Before that card, the background resolution brought B's result back without Resolve, so the card did not make this reachable.

## the batch before v0.1.1, 2026-12-02

One of five small fixes built as one handoff. The batch's rule and gates are on `a-build-with-uncommitted-changes-says-the-tags-version`. Read against the tree on this date: `values` in `EnvironmentSection.tsx` is still drawn under whatever `env.resolved` says now.

- **The table belongs to the resolution it was read with.** The values come back with that resolution's time and fingerprint (`Resolved` in `ui/src/api.ts`). When the resolution the service reports is another one, the page drops the values and the control reads "Show the values" again.
- **How it is shown:** one step in the `environment` suite that follows the card's own case: show values, save an override, resolve it, and no table is drawn until Show values is pressed again.
