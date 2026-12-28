---
stages:
  - runtime-additions
  - saved-choices
  - choose-and-return
mercurius: ready_to_build s_ckbJwDJwwoIj
---

# MCP server profiles

Build the [design](design.md) in three stages. The dependency is whether an added server comes and goes on the **same native session**. Test that before committing the choice to the registry or offering it on a page.

1. [Runtime additions](stages/runtime-additions.md) takes a list of stdio definitions through the three real adapters, including release and return. No launch control yet.
2. [Saved choices](stages/saved-choices.md) resolves a name on the owning machine. Wire configuration, registry and service through the HTTP interface and central together. The API can now run the two conversations on the [card](index.md).
3. [Choose and return](stages/choose-and-return.md) puts the choice in New conversation, Project settings and the conversation's More menu on both pages.

## Shared setup and handoff

Follow [AGENTS.md](../../../AGENTS.md). Work on private scratch data, HOME and XDG directories where appropriate, disposable repositories and newly created sessions. Use the existing approved fixtures and logins for `make e2e`. Never set trust or loosen approvals. Use loopback and scratch ports for service checks. Keep the starting revision available to pair with the new build for upgrade checks.

Run `make test` in every stage. Run the indicated additional gates and the project's Terminus working-tree review per batch. Resolve in-scope findings under the project rules. Record progress, verdict and run ID in that stage, evidence and any new version observations in the journal. Update the built design and guide as behavior lands. Keep the operator changelog under Unreleased. Keep diagnostics through review, clean up the batch's scratch, leave the work uncommitted and return the item directory and stage number to Michael. He accepts stages and directs lane changes.
