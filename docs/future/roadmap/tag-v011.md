---
title: tag v0.1.1
state: evaluating
created: 2026-12-02
tags: [story]
---

Mega gets its second version, `v0.1.1`: a tag on the source once the batch of small fixes planned on `a-build-with-uncommitted-changes-says-the-tags-version` is committed. It is what the first tag was, with no binary; `mega-installs-without-its-checkout` still holds that.

Michael, 2026-12-02: "after these two defect batches, i think we're probably going to want to cut `v0.1.1`." Captured by the planning agent as the plan for the tag. That batch was committed on 2026-12-02 as `748c03a`, and this card is the whole plan for the tag; there is no work order.

## what the tag carries

Everything under `## Unreleased` in `CHANGELOG.md` when it is cut: context use and plan limits, the side panel's reorder, live dot, palette toggle, connection glyph, limit bars and shortcut reference, copying a question, the turn boundary at a runtime's exit, and what the batch before the tag fixes.

## what changes

1. **The changelog.** `## Unreleased` becomes `## v0.1.1` with an empty `## Unreleased` above it. Read it first as someone running mega would. The first tag's section had to be rewritten on the day; the rule for an entry's size has been in `AGENTS.md` since, so this should need little.
2. **The README's picture.** `docs/images/workspace.png` still shows the word "Live" and the `Ctrl+/` hint, and was listed as stale on 2026-11-30 and 2026-12-01. `make readme-image` remakes it.
3. **Documents,** wherever the README or the guide name `v0.1.0` as the release.

## what is checked before it

- **The stamp.** With `a-build-with-uncommitted-changes-says-the-tags-version` built, a clean checkout at the tag says `v0.1.1` and a tree with changes does not.
- **What the registry and a log hold.** From `v0.1.0` a change to either owes a conversion or a stated rule. Nothing since the tag is known to owe one: the conversation order was already the registry's, and context use and plan limits are held in memory. Read `git diff v0.1.0` over `internal/registry`, `internal/events` and `internal/model` and say so, or say what is owed.
- **The gates:** `make test`, all of `make checks`, and terminus on the working tree. `make e2e` if anything changed since the batch before the tag ran it, or a harness build is newer than tested.

## how it is run

- **Michael tags.** After he commits: `git tag v0.1.1`, and the push that carries it. Agents do not tag.
- **A finding is worked only if it is in code this card changes.** Anything else is listed for the next pass on `harden-requests-stops-and-restarts`.

## settled, 2026-12-02

- **The look on `strange-streaming-in-claude` does not go in first.** Michael: "we can defer the strange streaming issue... that rarely happens." That card is at rest in horizon.
- **The stamp is in.** A clean build at `748c03a` says `v0.1.1-dev.20261202.748c03a2`, with no `+dirty`.
- **The round trips ran on the batch's final tree** that day and admitted claude 2.1.331, codex 0.172.0 and pi 1.6.1 with no skips. Only documents change for the tag, so `make e2e` is needed again only if a harness build has moved.

## still open

Whether Michael's other machines take the tag as their next build. It is his, and nothing here waits on it.
