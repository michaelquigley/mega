---
title: mega stops mirroring claude's settings
state: horizon
created: 2026-11-30
tags: [story]
---

Mega works out which permission mode, model and effort Claude would start with by reading Claude's settings files in Claude's order of precedence, so that it can copy them once into a new conversation and pass them at every launch. The question for this card is whether mega should stop working that out, and take Claude's word or the operator's choice in its place.

One of three places where mega reconstructs something a harness knows and does not tell it. They were named on 2026-11-30, when the batch for pass 7 of "harden requests, stops and restarts" (a card closed on 2026-12-08) drew a dozen findings beyond its six items and Michael asked what was being over-built. Each is a product decision, to be weighed against new features, and not polish.

## what mega reconstructs

`internal/harness/claude/settings.go` reads managed settings, the local file at the repository root and in the checkout, the shared file, and the user's file, with Claude's exceptions: a worktree's main checkout, a root that is the home directory, a root another user owns, and the modes Claude ignores in a project file. `internal/service/choice.go` copies a model and an effort from the same settings and the model list. Together they are about 590 non-test lines, with about 900 lines of tests.

## why it cannot be exact

Claude's precedence is Claude's own. It is partly documented and partly observed, it has changed between builds, and nothing reports which file decided. A mismatch here is not cosmetic: a looser mode than Claude would have chosen is a permission that was never granted, so the canon's `permissions-never-weakened` treats every corner as blocking.

## what it has cost

Pass 7 and its batch raised three findings in it: a worktree's main checkout, a home directory that the project's environment moves, and a `.git` file that names no directory. Earlier cards came from the same copy: "a failed model list launches claude in default mode", "the failed model list sentence overstates the refusal" (a card closed on 2026-12-08), "a new conversation with no model list gets the Claude effort sentence", a card removed on 2026-12-02, and the refusal "an older log is read as today's build reads it" (a card closed on 2026-12-08) had to write for a request with no effort.

## directions, not designs

- **Claude resolves its own.** A new conversation launches with no mode passed, and mega records the mode Claude reports with its first turn and passes that from then on. Claude reports no mode without a turn, so a conversation started with no prompt would show no mode until its first one.
- **The operator chooses at launch.** The launch dialog asks for a mode, and nothing is copied.

Either changes rules Michael set on 2026-11-13: every conversation holds a concrete request from its creation, copied once from the harness's settings. The canon's statement that mega always passes the mode would change with it. Neither is sized.
