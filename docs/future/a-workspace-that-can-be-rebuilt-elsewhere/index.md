---
title: a workspace that can be rebuilt elsewhere
state: horizon
created: 2026-11-14
tags: [epic, spike]
---

Let an operator recover a workspace after losing a machine, move a conversation to another host, or tell mega that a checkout has moved. Find out first what each harness needs to resume the exact session under a different path.

## Three reasons to move

**The checkout moved on this machine.** The original cutover needed a hand edit of `registry.yaml`, and the first edit named the wrong path. Give the operator a deliberate operation on a project at rest. Check the destination and keep the project's identity, conversations, reading positions, workspace memberships and stars. Show any steps the operator must take in the harness's own store before a conversation can resume. Leave native trust and store edits to the operator.

**The conversation needs to run on another machine.** [Central](../../current/mega.md#central) already lets an operator reach it where it runs. Git carries the work and the journal to a fresh conversation. Moving the session itself matters when the operator needs the history and the same native session running elsewhere. Would they carry a file or ask two megas to transfer it? Try losing the reply after the destination accepted it. There must be only one writer. Consider a read-only pointer left at the source, as in [T3's hand-off test](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/peer/handoff/ThreadHandoff.test.ts#L562-L658).

**The machine is gone.** Recover the projects, arrangement, conversations and harness configuration on a replacement. [Configuration snapshots](../../current/mega.md#configuration-snapshots) cover one part. Central's last report is held in memory and leaves out the checkout, registry, logs and native sessions. Account separately for central's own workspaces and stars. The toolchain, project environment, MCP servers, review canon and any memory outside the repository all matter to a usable restore.

## One conversation first

Try a bundle containing the conversation's registry entry, mega's event log, the native session and the facts needed to restore it, including the original path and harness build. Export and import one on the same machine before tackling routine backups or transfer between machines.

- Claude keys its store by the checkout path. The [moved-store probe](../../../probes/claude/moved-store.mjs) found the session again after the store directory was renamed. Check how a changed path affects trust and resumption.
- Codex records a working directory and takes one at resume. Is the rollout sufficient, or does the thread need its databases too? For pi, check the session file and its branches.
- Try an older and a newer harness build. Establish when a copy is consistent while a harness can still write. A conversation that looks idle may still have a runtime.
- For routine backups, avoid a full copy of every store each time. Existing snapshots keep unchanged content once and record a manifest.

## What stays with the operator

Exclude credentials and logins. Re-establish trust and approve the project's environment on the destination. Even a copy that excludes credential files can contain secrets in configuration, tool output and pasted text. Pi's `models.json` is a known example in the existing snapshots. Treat a bundle as private as the source store. Keep it local by default and settle protection in transit and at rest before moving one off the machine.
