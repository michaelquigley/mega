---
title: mega installs without its checkout
state: researching
created: 2026-11-30
tags: [story, spike]
---

Install or update mega with a binary from `push` or GitHub Releases. The machine running it needs no checkout of mega, even for Claude conversations.

## What remains after `v0.1.3`

[`make push`](../../../README.md#platforms) can deliver the binary now. Central can use it alone. A workstation running Claude Code still needs the matching bridge and its dependencies. The binary looks for `shim/claude` under the checkout it was built in unless `claude.shim` points elsewhere. Another machine may have no such path. Codex and pi do not need the bridge.

## Claude setup, settled 2026-12-19

Ship mega's bridge script and its npm manifest and lockfile inside the binary. Write out the matching script under mega's data directory at first use. A change to the script alone travels with the binary.

On a workstation using Claude, run `mega setup claude` once. It checks Node and npm, installs the locked dependencies including the Agent SDK under mega's data directory and says what is missing if setup fails. Repeat setup only when the dependencies change. The service never runs npm on its own. If setup is missing or out of date, explain how to fix it when starting Claude. Central, Codex and pi work without this step.

## GitHub Releases

Michael wants to offer binaries on GitHub too. Start with Linux amd64, which [CI](../../../.github/workflows/ci.yml) already builds and checks. The proposed first release attaches that tested binary to the matching GitHub release, with installation and update instructions. Keep `make push` for private distribution.

## Try it without a checkout

On a clean workstation, install the release build and check that `mega version` matches the tag. Start Claude after setup. Replace the binary with a build that changes only the bridge script and check that the next conversation uses the new script without another setup. Then change a pinned dependency and check that mega directs the operator to setup before launching Claude again. Try the same installation path with a binary delivered by `push`.

## Deferred

Keep Claude Code installed separately as today. Bundling the Agent SDK or its optional platform package would require checking redistribution terms first. Replacing the bridge altogether waits for a Go SDK or a stable control protocol, as the seam census in `docs/current/design.md` records. Prebuilt binaries for macOS wait on [platform support](mega-on-macos-and-windows.md).
