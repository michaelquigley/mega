---
stages:
  - project-search
  - service-suspension
  - suspended-projects
mercurius: ready_to_build s_z21bmA09hOR4
---

# Projects that come and go

Build the way back before putting anything away. Read the [story](index.md) and [design](design.md) together.

1. [Project search](stages/project-search.md) finds and opens registered projects on both pages. Try the workspace boundary and the trip back in a real browser. No service change.
2. [Service suspension](stages/service-suspension.md) gives the owning machine the decision, protects it across restarts and exposes the two commands locally and through central. Exercise suspension on disposable projects through the API. The stage 1 page still treats every registration as active.
3. [Suspended projects](stages/suspended-projects.md) adds the gestures, separates what belongs in the navigator from what Search can find, and keeps history readable. This is the first stage to use suspension in daily work.

## Shared decisions

Use the project ID everywhere, qualified by machine at central. Two names or paths that look the same on two machines always lead to two results. Keep the current state report as the source for Search. The workspace stays a choice of view, so its membership includes projects the navigator leaves out. The owning machine stores suspension once. No index, copy of history, new workspace, flo configuration, harness protocol or change to the ownership of native sessions.

The stage boundary matters for upgrades. Use the last build **before stage 2** for both directions of the upgrade check, including in stage 3. Record that revision in stage 2. Build the matching UI and Go binary from a disposable copy. Keep link protocol 1 and all existing upgrade assertions.

## At each handoff

Follow [AGENTS.md](../../../AGENTS.md) and the [browser instructions](../../../checks/README.md). Use disposable sessions, checkouts, scratch data and XDG directories. Keep loopback runs off the operator's ports. Extend or add the indicated suites before changing the UI. Run the ready suites together on one build with a private `CHECKS_DIR`. Update their inventory. Use the existing fake harnesses and ordinary directories for the media example. No real flo work is needed.

Run `make test`, the stage's additional checks and Terminus on the implementation batch. Follow the project rules on round trips if the work reaches an adapter. Keep the built design, guide and changelog current with what has landed. Record evidence and durable gotchas in the journal, progress and the actual Terminus verdict and run ID in the assigned stage. Format edited Markdown, check Ranger and the diff, clean up the batch's scratch after review and leave changes uncommitted. Return one stage at a time for design review and Michael's acceptance.
