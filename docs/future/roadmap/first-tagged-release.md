---
title: first tagged release
state: evaluating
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

## as built

Built on 2026-11-30, ready for Michael to commit and tag. Checked at handoff: `go vet` and `go test ./... -count=1` pass, and the changelog has an empty `## Unreleased` above `## v0.1.0`.

- **The `Makefile` works the version out with git,** as `push`'s `ci/version.sh` does, since CI's `ldflags.sh` cannot be run from a checkout. A `v*` tag on `HEAD` is the version. Otherwise it is the patch after the latest tag, as `-dev.DATE.SHORT`. The commit is stamped beside it. Outside a git checkout nothing is stamped.
- **Tried in scratch clones:** an untagged tree says `v0.0.0-dev.20261130.c01a2190`, as `version.sh` gives for the same tree; a clone tagged `v0.1.0` says `v0.1.0`, and `/api/version` reports `developer: false`; one commit later it says `v0.1.1-dev.…`.
- **The README gained a sentence** that a release is a tag on the source. The glossary needed nothing.
- **`make checks` and `make e2e` build with `go build`,** so they stay developer builds, which `checks/side.mjs` expects.

`make test` and all of `make checks`, 620 steps, passed. Terminus was `clean`, with one advisory: that the new changelog entry sits under `## v0.1.0` before the tag exists. That is where this card puts it, and the commit that holds it is the one tagged.

One thing is left for after the tag, as `a-build-with-uncommitted-changes-says-the-tags-version`.

**The changelog was rewritten before the tag, at Michael's word.** This card had the 124 entries under Unreleased move to `v0.1.0` as they stood. Michael, on reading the result: "the CHANGELOG.md is a total mess... this reads more like a `docs/journal/` index than a changelog... we should ... massively cut this down before we commit and tag." It was 12,912 words, with a median entry of 77, where the house rule asks for entries written for a user of the project. A first release also has no earlier one for a `CHANGE:` or a `FIX:` to refer to. The section is now a short narrative and fifteen `FEATURE:` entries, 577 words, saying what mega does at the tag. The entries it replaced are in git, in `CHANGELOG.md` as of `c01a219` and before, and the journal covers the same ground day by day.
