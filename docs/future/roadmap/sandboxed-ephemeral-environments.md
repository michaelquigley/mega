---
title: sandboxed, ephemeral environments
state: horizon
created: 2026-11-18
tags: [epic, spike]
---

Give a piece of work an isolated environment, use it from mega like any other, then discard it without losing the work or its record.

## What central gives us

[Central](../../current/mega.md#central) already recognizes each enrolled environment independently. Five containers on one machine could run five services with separate enrollments. The service dials out, so a container needs no published port. Consider [zrok](connect-an-environment-to-central-over-zrok.md) where it has no direct route.

A separate checkout can prevent two implementers editing the same files. Isolation also has to limit what a process running as the operator can read or change outside that checkout.

## What has to survive

- What belongs inside the sandbox? A harness needs configuration, login, trust and its own session store. Which can be provisioned or mounted, and which must never enter? Keep the operator's approval of the project environment.
- What leaves with the work? Decide where the branch, changes and conversation live after disposal. A mounted volume could keep the registry and logs. [Restoring a conversation](a-workspace-that-can-be-rebuilt-elsewhere.md) also needs the native session.
- How much work does Michael have to do each time he starts an agent?

The original proposal depends on [extracting the harness framework](the-orchestration-framework-is-extracted.md). Central is built. Coordinate the choice of checkout and branch with [the work on parallel stages](agents-roles-and-lifecycles-in-a-project.md#joining-the-work-to-its-conversations).
