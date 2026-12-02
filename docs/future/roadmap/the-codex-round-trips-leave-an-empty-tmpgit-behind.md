---
title: the codex round trips leave an empty /tmp/.git behind
state: evaluating
created: 2026-11-25
tags: [defect]
---

`make e2e` can leave an empty `/tmp/.git` on the host. Have the round trips remove it when they caused it: note before the run whether it exists, and after the run remove it if it did not exist before and is empty.

## why

Codex 0.166.0 creates an empty `/tmp/.git` while a sandboxed command runs under workspace-write, and takes it away when the command ends. A command that is cut off leaves it behind. `TestCodexReleaseDuringCommand` releases a runtime in the middle of a command, so a full run of the round trips leaves one almost every time. This was first recorded on 2026-11-09, and implementers have been removing it by hand after their runs since.

It is not harmless. Anything that walks up from a directory under `/tmp` looking for a repository stops at it. A Go build in a scratch directory under `/tmp` fails at VCS stamping. Mega's own trust tests failed on it on 2026-11-08. Michael, 2026-11-25: "it's wreaking havoc on other projects working on this same host."

## what this card does not fix

The round trips are one source. The other is ordinary use: any Codex session on the host, in mega, in a terminal or as a broker's reviewer, whose sandboxed command is cut off. The one found on 2026-11-25 was made at 13:45:41 while one of Michael's own Codex conversations was running commands, not by a test. Stopping that is a matter of Codex's own settings or version, which are Michael's.

## the batch before v0.1.1, 2026-12-02

One of five small fixes built as one handoff. The batch's rule and gates are on `a-build-with-uncommitted-changes-says-the-tags-version`. Read against the tree on this date: nothing under `internal/e2e` looks at `/tmp/.git`. An empty one from 2026-12-01 was on the host on this date, with Codex 0.172.0 installed.

- **`TestMain` in `internal/e2e/summary_test.go` notes before the run whether `/tmp/.git` exists.** After the run it removes it if it was not there before and is an empty directory, and the summary says that it did.
- **One that was there before is left,** empty or not. So are `/tmp/.codex`, `/tmp/.aws` and `/tmp/.agents`, which stop nothing.
- **Ordinary use is not this card's:** `codex-sessions-leave-an-empty-tmpgit-on-the-host` holds it.
