---
title: first tagged release
state: building
tags: [story]
created: 2026-11-11
---

Mega gets its first version, `v0.1.0`: a tag on the source as it stands when the simplification is done. A binary that can be installed without its checkout is deferred, as `mega-installs-without-its-checkout`.

Michael, 2026-11-30: "the first tag will be `v0.1.0`. i think we just tag the source for now and defer the binary and claude shim work." This card is the plan for the tag; there is no work order. It follows `claudes-interruption-record-is-adopted-as-a-prompt`, and it closes `simplify-the-core`.

## why a tag on the source

Until 2026-11-30 this card held three things: the tag, a binary that finds the Claude bridge by itself, and a release `push` can deliver. The last two are distribution, with a question about the Agent SDK's licence that nobody has looked at. The tag is the mark that the simplification is finished and that new features start from a named point. Operators go on building from source, as they do now, and nothing is published at a tag: CI builds a stamped binary on a `v*` tag, checks its stamp, and publishes nothing.

## what changes

1. **The changelog.** Everything under `## Unreleased` in `CHANGELOG.md` becomes `## v0.1.0`, as it stands, with an empty `## Unreleased` above it. An entry is not rewritten for the release.
2. **A build from the checkout says its version.** `make build` stamps only where the bridge is, so every local build calls itself a developer build, tagged or not. CI stamps a version with `push`'s `ci/ldflags.sh`. The `Makefile` stamps the version and the hash the same way, so a build from the tagged checkout says `v0.1.0`, and one from a later commit says what it is. It starts by reading how CI stamps. If it takes more than the `Makefile`, the work stops and asks.
3. **Documents.** Wherever the README, `docs/current/mega.md` or the glossary say there is no release or that every build is a developer build.

Michael may strike item 2. Without it the tag is visible in the changelog and in git, and not in `mega version` or the version panel.

## what lapses at the tag

- **Ruling 2 of `docs/future/simplify-the-core-inventory.md`,** that a log written by an older build is read as the current build reads it. From `v0.1.0`, a change to what the registry or a log holds owes a conversion or a stated rule. That is a standing cost for the features that follow.
- **The paragraph that states it in the canon,** at the end of the `boundary` section of `honest-runtime-state` and `bookkeeping-never-creates-attention`. It is item 9 of `docs/future/canon-alignment.md`. The planning agent removes it at Michael's word when he tags.

## what does not change

How the binary finds the Claude bridge. What CI does on a tag. The harness ranges, which `make e2e` admitted on the tree being tagged.

## how it is run

- **The gates:** `make test`, all of `make checks`, and terminus on the working tree. `make e2e` only if an adapter changed since it last admitted the three builds.
- **A finding is worked only if it is in code this card changes.** Anything else is listed at handoff for the next pass.
- **Michael tags.** After he commits: `git tag v0.1.0`, and the push that carries it. Agents do not tag.
- **After the tag,** the planning agent closes `simplify-the-core`, removes the canon's paragraph, and brings `AGENTS.md`'s "Current assignment" to him as proposed wording.

## not in this card

A binary that runs without its checkout, the `setup` command, a release `push` can deliver, and prebuilt binaries for macOS.

## from the review of 2026-11-23, as first noted

Two things lapse at the first tagged release, and come out with it:

- **Ruling 2 of `docs/future/simplify-the-core-inventory.md`,** that a log written by an older build is read as the current build reads it. From the first release, an older format is owed a conversion or a rule.
- **The paragraph that states it in the canon,** at the end of the `boundary` section of `honest-runtime-state` and `bookkeeping-never-creates-attention` in terminus-canon. Michael, 2026-11-23: "we'll clean it up once we're past that part of the journey."
