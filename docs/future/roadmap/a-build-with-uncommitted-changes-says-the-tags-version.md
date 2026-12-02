---
title: a build with uncommitted changes says the tag's version
state: evaluating
created: 2026-11-30
tags: [defect]
---

A build from a checkout whose `HEAD` is a `v*` tag says that version, whatever is uncommitted in the tree. So a trial build of work in progress, made while `HEAD` is still `v0.1.0`, calls itself `v0.1.0` in `mega version` and the version panel.

Found at the handoff of `first-tagged-release` on 2026-11-30 and left for after the tag. The `Makefile`'s stamp follows `push`'s `ci/version.sh`, which has no such case because CI never builds a tree with changes in it. Michael's checkout often has them: an implementer leaves work in the tree, and he builds it to try before he commits.

It matters for a short time each release. Once there is a commit after the tag, a build says the patch after it, as `-dev.DATE.SHORT`, whatever the tree holds. That is also not the whole truth for a tree with changes, since the hash names the last commit, but it does not claim to be a release.

The direction: a tree with uncommitted changes never takes the tag's version. It is stamped as a build past the latest tag, and says that it has changes in it. To check when it is built: that a build leaves no tracked file changed, so that a second `make` at a tag still says the tag.

## the batch before v0.1.1, 2026-12-02

Michael, 2026-12-02: "let's start with those two batches", and "after these two defect batches, i think we're probably going to want to cut `v0.1.1`." Then, the same day, on how far to take them: "we're going to need to balance fixing reasonable defects against being careful not to over-harden the code. it's most important that we remain nimble and as simple as possible... we should fix what's reasonable."

So the two batches first planned are one small one, of five cards: this card, `shown-environment-values-can-outlive-their-resolution`, `the-failed-model-list-sentence-overstates-the-refusal`, `a-checks-suite-empties-its-scratch-before-it-knows-its-port-is-free` and `the-codex-round-trips-leave-an-empty-tmpgit-behind`. The cards are the whole plan; there is no work order. Two cards first planned were left out as corner cases and then removed from the board, on Michael's word: "the register dialog's prefill can land on what is typed" and "the shutdown step can miss the asking page's banner".

### this card

It is the one that has to be in before the tag: at `v0.1.1`, the first build Michael makes of an implementer's uncommitted work would otherwise call itself the release.

- **A tree with anything uncommitted never takes the tag's version.** "Anything" is what `git status --porcelain` reports, untracked files included.
- **It is stamped as a build past the latest tag would be,** `-dev.DATE.SHORT`, with `+dirty` after it, the word Go's own build stamp uses. The form is the planning agent's choice, and Michael may name another.
- **CI is untouched.** It never builds a tree with changes.
- **How it is shown,** in a scratch clone: clean at a tag it says the tag, and says it again on a second `make`; with a file edited it says the patch after it with `+dirty`.

### the batch's rule

- **Each fix is the smallest change that removes the fault.** A few lines, with a test or a step beside the ones that exist. No new mechanism, and no scaffolding built to prove it. If a fix turns out to want more than that, stop and say so: the card goes back to the board, and the batch goes on without it.
- **The gates:** `make test`, all of `make checks` on the final tree, `make e2e`, since the round trips' entry point changes and a tag needs it, and terminus on the working tree. Run them from a disposable copy. Name the versions and every skip, and put the summary line in the day's journal.
- **A finding outside the lines this batch changes is listed, not worked.** One inside them is worked only if an operator could hit it and would notice.
- **Documents:** the guide where a sentence it holds changes, and a `FIX` in the changelog for the stamp and for the environment values. The rest get none.
- **One handoff,** for Michael to try and commit, with the scratch removed, `/tmp/.git` included if the run made it.
