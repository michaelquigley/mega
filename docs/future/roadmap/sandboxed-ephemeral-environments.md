---
title: sandboxed, ephemeral environments
state: horizon
created: 2026-11-18
tags: [epic, spike]
---

Agents run in isolated environments that are made for a piece of work and thrown away after it, reached over the overlay, with the same page and the same ease as an agent on the operator's own machine.

## why

From Michael's presentation of mega, 2026-11-18, the third of seven future directions: "sandboxed, ephemeral development environments. mega grows support for running agents over the overlay in isolated sandboxed environments, while keeping the same friction-free development experience."

Today every agent runs as the operator, on the operator's machine, in the operator's checkout. Each harness's own permissions are the only fence. That is the right start for one person on his own repositories, and it is the limit on how far attention can be spread: nobody leaves an agent unattended with their whole home directory. It is also why two implementers in one project collide.

## what the idea already rests on

- **Project environments.** A project already runs in an environment of its own, approved by content. A sandbox is that idea made strict.
- **A copy of the repository per piece of work.** The CodeAF review of the same day found this to be the concrete answer to parallel work, and it is the lightest sandbox there is.
- **An earlier placeholder.** A card named "container environments" stood on this board from 2026-11-06 until the trim earlier on this date. Its one hard observation stands: the real work is providing what a harness needs outside the checkout, its login and trust state, its configuration and its session store.

## what it has to settle

- **What crosses into a sandbox and what never does.** Logins are the hard case: a harness needs one, and a sandbox is where it is least safe to put one.
- **What comes back out.** A branch, a change, a transcript. An ephemeral environment that takes its conversation with it has lost the record.
- **Reaching it.** The [central application](central-application.md) starts with direct QUIC. [Connecting over zrok](central-application-over-zrok.md) covers the case where a sandbox has no direct route to central. Neither requires a published port on the sandbox.
- **Keeping it friction-free.** The operator should not have to think about where an agent runs in order to talk to it.

## depends on

`the-orchestration-framework-is-extracted` and `central-application`. `a-workspace-that-can-be-rebuilt-elsewhere` is close kin: both need to know exactly what a conversation is made of.

## from the spec, 2026-12-09

The spec, `docs/future/mega.md`, was split on 2026-12-09: what was built went to `docs/current/design.md`, and what was not went to the cards it belongs to. This is what it said of an environment that is a container, in its own sentences.

An **environment** is a workstation today. Later it could mean a container per project on either of them, which is why the identity belongs to the environment and not the machine, and why the service runs inside the environment rather than reaching into it from outside. A workstation hosting five project containers would have five enrolled environments. The one real cost containers carry is that so much of what a harness needs lives outside the checkout (logins, trust state, configuration, the session stores themselves) and would have to be provisioned or mounted. That work is deferred, but the shape leaves room for it.

For a container, the registry's durable storage means a mounted volume, or the arrangement dies with the container.

### seam census

| Boundary | Call | Why / revisit when |
| --- | --- | --- |
| Environment / machine | Separate identities | Cheap now, expensive later; containers depend on it. |

The call is made and not built: a project's record holds no environment, and nothing enrolls or names one yet.

### deferred, and why

Container environments and the provisioning of logins, trust, configuration, and session stores inside them, because the shape leaves room and the work is separate.
