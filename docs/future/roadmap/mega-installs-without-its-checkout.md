---
title: mega installs without its checkout
state: evaluating
created: 2026-11-30
tags: [story, spike]
---

Install or update mega with a binary from `push` or GitHub Releases. The machine running it needs no checkout of mega, even for Claude conversations.

## From CI to the machines, settled 2026-12-22

Let each machine choose one depot entry for the path where it runs `mega`. Follow successful builds of `main` and version tags with `mega-ci`, the stable release marked Latest on GitHub with `mega-release`, or Michael's own `make push` builds with `mega`. All three install a file called `mega`. A reusable command in `push`, scheduled once by `push-hq`, brings the GitHub builds into the depot. Today's clients can [switch by name](../../../probes/install/README.md#two-depot-names-one-executable-name).

Push can replace the binary while mega runs. When idle, stop the environment, run `mega setup claude` if the managed bridge needs new dependencies, then start it again. An explicit `claude.shim` stays under the operator's care and skips setup.

The [design](../installing-mega.md) and [work order](../installing-mega-work-order.md) cover the binary, the GitHub archive and the feed. Each repository can build its part separately.

## What remains after `v0.1.3`

[`make push`](../../../README.md#platforms) can deliver the binary now, and since stage 1 of the work order a workstation needs nothing else of mega's, Claude Code included. Stage 2 has GitHub [keep a tested archive](../../current/mega.md#what-ci-builds) and draft each release with it. The feed into the depot is stage 3, in push, and its schedule stage 4, in push-hq.

## Claude setup, revised 2026-12-22

[Built](../../current/mega.md#setting-up-claude) the same day, as decided here. Ship mega's bridge script and its npm manifest and lockfile inside the binary. Write out the matching script under mega's data directory at first use. A change to the script alone travels with the binary.

Keep one set of locked dependencies per data directory. Run `mega setup claude` before the first start with the managed bridge. Setup requires that environment to be stopped. It installs the Agent SDK and its dependencies in place. It is safe to run on every update and skips npm when the install is current. If setup fails or is missing, Claude gives the remedy. Central, Codex and pi work without this step. The service never runs npm.

## GitHub Releases

Built 2026-12-22 for Linux amd64, as [What CI builds](../../current/mega.md#what-ci-builds) describes. The first tag after `v0.1.3` is its first real run. Keep `make push` for private distribution.

## Try it without a checkout

On a clean workstation, install the release build and check that `mega version` matches the tag. Start Claude after setup. Replace the binary with a build that changes only the bridge script and check that the next conversation after restart uses the new script without another setup. Then change a pinned dependency. Check that setup refuses while the environment runs, succeeds after shutdown and lets Claude launch on restart. Try the same installation path with a binary delivered by `push`.

## Deferred

Keep Claude Code installed separately as today. Bundling the Agent SDK or its optional platform package would require checking redistribution terms first. Replacing the bridge altogether waits for a Go SDK or a stable control protocol, as the seam census in `docs/current/design.md` records. Prebuilt binaries for macOS wait on [platform support](mega-on-macos-and-windows.md).
