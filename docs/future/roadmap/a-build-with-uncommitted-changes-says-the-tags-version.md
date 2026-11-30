---
title: a build with uncommitted changes says the tag's version
state: researching
created: 2026-11-30
tags: [defect]
---

A build from a checkout whose `HEAD` is a `v*` tag says that version, whatever is uncommitted in the tree. So a trial build of work in progress, made while `HEAD` is still `v0.1.0`, calls itself `v0.1.0` in `mega version` and the version panel.

Found at the handoff of `first-tagged-release` on 2026-11-30 and left for after the tag. The `Makefile`'s stamp follows `push`'s `ci/version.sh`, which has no such case because CI never builds a tree with changes in it. Michael's checkout often has them: an implementer leaves work in the tree, and he builds it to try before he commits.

It matters for a short time each release. Once there is a commit after the tag, a build says the patch after it, as `-dev.DATE.SHORT`, whatever the tree holds. That is also not the whole truth for a tree with changes, since the hash names the last commit, but it does not claim to be a release.

The direction: a tree with uncommitted changes never takes the tag's version. It is stamped as a build past the latest tag, and says that it has changes in it. To check when it is built: that a build leaves no tracked file changed, so that a second `make` at a tag still says the tag.
