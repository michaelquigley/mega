---
title: sandboxed, ephemeral environments
state: horizon
created: 2026-11-18
tags: [epic, spike]
---

Give a piece of work an isolated environment, use it from mega like any other, then discard it without losing the work or its record.

Michael sees two possible uses. A container or one-off VM could last for a group of conversations and go away when they finish. A longer-lived container could keep its projects and sessions while limiting the resources its agents can use. He expects to operate both himself.

## What the operator trusts

Consider the lifetime of an environment separately from what its agents can reach and who controls its installed software. [Ranger in mega](../ranger-in-mega/index.md#what-central-trusts-settled-2026-12-20) assumes central can trust the environment to supply its Ranger interface. Could a workload the operator wants to confine change the code central receives? If so, revisit how central gets that interface.

## What central gives us

[Central](../../current/mega.md#central) already recognizes each enrolled environment independently. Five containers on one machine could run five services with separate enrollments. The service dials out, so a container needs no published port. Consider [zrok](../connect-an-environment-to-central-over-zrok/index.md) where it has no direct route.

A separate checkout can prevent two implementers editing the same files. Isolation also has to limit what a process running as the operator can read or change outside that checkout.

## What has to survive

- What belongs inside the sandbox? A harness needs configuration, login, trust and its own session store. Which can be provisioned or mounted, and which must never enter? Keep the operator's approval of the project environment.
- What leaves with the work? Decide where the branch, changes and conversation live after disposal. A mounted volume could keep the registry and logs. [Restoring a conversation](../a-workspace-that-can-be-rebuilt-elsewhere/index.md) also needs the native session.
- How much work does Michael have to do each time he starts an agent?

The original proposal depends on [extracting the harness framework](../the-orchestration-framework-is-extracted/index.md). Central is built. Coordinate the choice of checkout and branch with [the work on parallel stages](../agents-roles-and-lifecycles-in-a-project/index.md#joining-the-work-to-its-conversations).
