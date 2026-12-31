---
stages:
  - tool-context
  - scratchpad
  - hosting
  - tool-views
  - agent-commands
mercurius: ready_to_build s_UD50EyNUwDH6
---

# Tool foundation

Can an agent leave a note for the right project from anywhere on its machine? Can Michael find it again from Central after forgetting which project it was? Read the [card](index.md) and [design](design.md). The plan tests the uncertain part first and keeps the same example through the last trip.

1. [Stage 1](stages/tool-context.md) tries a command on launch and resume under Claude Code, Codex and pi. A disposable receiver stands in for mega and the scratchpad.
2. [Stage 2](stages/scratchpad.md) builds the standalone scratchpad and writes the protocol in `mega-sdk`. A small local host exercises startup and both mounts.
3. [Stage 3](stages/hosting.md) gives the owning mega the process and routes. Test limits, routing and failures on the real transport. Try the example through both mega and Central with an explicit destination.
4. [Stage 4](stages/tool-views.md) adds Quiet and the Tools palette. Use mega's existing browser state for project labels and conversation return. Install a second build of the example with a new operation. Keep both mega binaries unchanged.
5. [Stage 5](stages/agent-commands.md) supplies real launch context if stage 1 supports it. Use one exercise for the ongoing harness checks and the scratchpad trial, including a second conversation in the same project.

An inconclusive or blocked command leaves stages 2 through 4 useful. Keep the explicit destination and bring the result back to Michael before choosing how agents should reach tools. Never solve a failed trial by changing a harness's permissions.

## Boundaries

Apply the [version 1 limit](design.md#what-version-1-can-do) to both callers and both scopes. Only the tool's own records can change through its API. There is no checkout access, file route, command execution or publishing. A tool request never holds a checkout open.

Mega preserves the conversation and keeps a tool mounted across ordinary switches. It reports write results and never replays a change. The tool owns its drafts, conflicts and any recovery after unmount. Use the [scratchpad](stages/scratchpad.md) to try that division of responsibility.

The first `mega-sdk` handoff is the written protocol and working example. Leave Go and TypeScript helpers inside the example until there is a clear use for a library. Exchange a built executable for integration checks. Neither repository needs the other's checkout to build or run its ordinary tests.

Leave Ranger's configuration, addresses, executable and project lifecycle working throughout. Try it alongside the example. Settle backend project discovery and checkout access when planning Ranger's migration. Leave the zrok broker, a Central-wide view and moving Environments into a tool for [later](design.md#deferred-and-why).

## Review

The simplified plan returned `ready_to_build` in round 1 of `s_UD50EyNUwDH6`, with no vetoes. It uses browser project labels, one harness exercise and mega's existing conversation return. Two optional ideas for stage 4 remain. Try a new installation key after building the hosts. Give projects with identical local IDs on different machines distinct names and check the label beside Save.

The first review (`s_aVojuNtcdecW`, round 13) returned `needs_changes`. Neda vetoed `missed-ready-transition` because tracking an unseen replacement would discard an accessible draft sooner under that design. Michael then chose to leave recovery after unmount to the tool, keep the SDK test host small and let reusable libraries emerge from the example.

Both rounds of the follow-up (`s_TgU9qCC7c5kh`) returned `needs_changes`. We clarified how a view keeps its place across workspaces, where a note will be saved and how the scratchpad handles conflicts and a lost answer. Pinning now exercises a new route with both hosts unchanged.

The full plan reached `ready_to_build` in round 2 of `s_r1Ete6TjjfsE`. Round 1 returned `needs_changes` because pinning an already pinned note could hide a routing mistake. Stage 4 now requires the wrong project to refuse an unpinned note before the owning project pins it. The label rule also covers different removed projects. No vetoes in either follow-up. The stage 2 author can illustrate opening a bookmarked note when writing the protocol.

## At each handoff

Follow [AGENTS.md](../../../AGENTS.md) here and the receiving project's instructions for work there. Use disposable checkouts and sessions, private data and XDG directories, and free loopback ports other than 6342 and 8470. Run real harness turns by hand. Keep only synthetic examples and the evidence needed to reproduce the result.

For mega implementation batches run `make test`, the stage's checks and Terminus. Follow the [browser instructions](../../../checks/README.md) before changing a surface. Use one build and a private `CHECKS_DIR` for the ready suites. Keep the built design, guide and changelog current as behavior lands. Record the builds, results, skips and remaining questions in the journal and the stage's progress. Format Markdown, check Ranger and the diff, clean up scratch after review and leave the changes uncommitted. Return one stage at a time for review.
