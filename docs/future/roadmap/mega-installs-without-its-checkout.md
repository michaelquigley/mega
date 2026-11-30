---
title: mega installs without its checkout
state: researching
created: 2026-11-30
tags: [story, spike]
---

A mega binary that someone can install and run without the checkout it was built in, and that `push` can deliver to Michael's own hosts.

Split from `first-tagged-release` on 2026-11-30, when Michael chose to tag the source as `v0.1.0` and defer this: "i think we just tag the source for now and defer the binary and claude shim work." What follows was on that card.

## why

Michael, 2026-11-11: "the other development host... we need to get `mega` deployed there. `mega` is deployed on twentytwo currently by just building out of the repo on that host. we want to get this working as a `push`-delivered artifact."

- Mega runs on three of his machines, each built by hand from a checkout, each at whatever commit was pulled last.
- External operators are building it from source, and one has sent a pull request.

## what it takes

- **A release `push` can deliver.** CI already builds a stamped linux/amd64 binary and checks its stamp; it publishes nothing.
- **The binary finding the Claude bridge by itself.** Today the binary is stamped with the path of the checkout it was built in and runs `shim/claude` from there, with the pinned Agent SDK installed beside it. A binary built on GitHub carries a path that existed only on the build machine: Codex and pi conversations would work, and every Claude conversation would fail to start. This is what has kept every build source-only.

## the bridge, folded in from "claude shim distribution"

That card was written on 2026-11-11 and joined this one on 2026-11-18, since neither can finish without the other.

- **Embed the bridge's script in the binary** and write it into the data directory at first use, so the script always matches the binary.
- **A `setup` command** that installs the pinned Agent SDK into the data directory with npm, checks Node, and says exactly what is missing. The service refuses Claude launches with the same message until it has been run, and never installs anything by itself.
- **Already done:** the versions mega was tested with, and the ones it finds, show in `mega version`, the version panel and the first page.

## spike

What the Agent SDK's licence allows for redistribution, which decides between installing on the operator's machine and bundling. Whether the SDK's optional platform package, which bundles a Claude binary, can stand in for a separate install. One question from the old card is answered: a Claude Code newer than the pinned SDK works, across the tested range.

## not in this card

Replacing the bridge altogether, which waits for a Go SDK or a stable control protocol, as the spec's seam census records. Prebuilt binaries for macOS, which wait on `mega-on-macos-and-windows`.

## spike

What the Agent SDK's licence allows for redistribution, which decides between installing on the operator's machine and bundling. Its package names its own licence file, not an open one. Whether the SDK's optional platform package, which bundles a Claude binary, can stand in for a separate install. One question from the old card is answered: a Claude Code newer than the pinned SDK works, across the tested range.

## not in this card

Replacing the bridge altogether, which waits for a Go SDK or a stable control protocol, as the spec's seam census records. Prebuilt binaries for macOS, which wait on `mega-on-macos-and-windows`.
