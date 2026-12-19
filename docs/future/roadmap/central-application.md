---
title: central application
state: evaluating
created: 2026-11-06
tags: [epic]
---

Install mega's environment service, with its harness adapters, on each development system. Give the operator one interface to work with all their sessions across all those environments. From there they can see who needs them, open any conversation, answer a request, send the next prompt or start a new conversation. Each environment keeps running its own harnesses and owns its projects and their histories.

## why, 2026-12-16

Michael already runs mega on `fortyfive` and `twentytwo`. Making a circuit of his projects means switching between two browsers in two remote desktop sessions, even to find out whether anyone on the other machine is waiting.

Suppose Michael is reading a reply from Claude on `fortyfive` when Codex on `twentytwo` asks for permission. The request appears in **Needs you** on the page he's reading. He opens it, sees which project and machine the request concerns, answers it and goes back to Claude in the same tab. Both sessions stay where they started. [Moving a conversation between hosts](moving-conversations-between-hosts.md) is separate work.

Michael's preference throughout this design is to take the simpler option wherever it meets the need.

## decisions, 2026-12-16

The [specification](../central-application.md) and [work order](../central-application-work-order.md) are ready to build as of 2026-12-17. Start by [testing the link](../central-application.md#what-the-link-must-prove). The first version keeps one executable, one operator and one outbound QUIC connection per enrolled environment. Michael can make UDP available on `apps.hq`. [Connecting over zrok](central-application-over-zrok.md) is future work for environments without a direct route.

- **One navigator.** Every enrolled environment contributes its projects to the All projects view. [Needs you](../central-application.md#who-needs-attention) combines waiting conversations from live environments within the selected workspace. Central has its own workspaces and stars. Enrollment leaves the local page and its arrangement intact.
- **Two checkouts of one repository are two projects.** `mega · fortyfive` and `mega · twentytwo` can appear side by side in the same workspace. Each keeps its own working contexts, conversations and harness configuration. The shared repository implies no synchronization.
- **Enrollment and shutdown.** Enroll each machine with a single-use token. [Remote shutdown](../central-application.md#shutdown-and-revocation) goes through that machine's idle check and keeps its enrollment. Revocation makes central forget the machine and leaves local work alone.
- **Live or last known.** [A live environment](../central-application.md#when-an-environment-is-live) has an open event stream and fresh state. If either fails, central suspends commands to that machine and shows its last report from memory. [After a restart](../central-application.md#when-central-restarts), an offline environment stays listed. Its projects and conversations reappear when it reconnects, with memberships and stars intact.
- **Updates.** [Different builds can work together](../central-application.md#updating-one-machine-at-a-time) when their mega protocol versions match. A mismatch identifies which installation needs updating. Each build speaks one version.
- **Certificates.** Only central needs a server certificate for QUIC. [Renew it](../central-application.md#renewing-the-server-certificate) with the other HQ services and restart central. The workstations [reconnect on their own](../central-application.md#reconnecting-to-central).

Keep standalone operation simple. Today [mega starts](../../../cmd/mega/startup.go) the local web server and environment service together. The [service](../../../internal/service/service.go) already accepts work from several browsers. Revisit the cost with Michael if keeping the local page would require a second implementation of the conversation interface.

## earlier design notes

The entries below preserve the proposals and open questions as they stood on each date. The decisions above supersede them. Central can ship before framework extraction or an overlay. The [reconnect design](../central-application.md#catching-up) keeps live delivery and fills gaps from the environment's log. The stream-only shutdown rule below describes the local page. For remote shutdown, central waits for completion and confirms it in the HTTP reply to the asking tab.

Where the older notes use “workspace” for everything one mega holds, a [workspace](../../current/glossary.md#this-mega) since 2026-12-13 is what one tab shows.

### the second direction, 2026-11-18

From Michael's presentation: "mega grows multiple environment support. today mega is a single service that contains the harness orchestration and the user interface. future mega separates these into any number of harness orchestration environments, reachable anywhere, consolidated into a single pane of glass."

That is this card, in his present words, and it sharpens two things the card of 2026-11-06 left loose:

- **The split is between orchestration and interface.** An environment runs harnesses; the pane of glass shows many environments. Today's mega is both in one process. `the-orchestration-framework-is-extracted` is what makes the first half something that can stand alone.
- **Reachable anywhere means the overlay.** He already reaches a mega from another machine through a private share, and each page already says which mega it is. Those are the single-environment version of this.

What the first card got right and still holds: environments dial out, nothing is published, a login stands in front, and a cached last-seen state is never an authority.

### how a recorded event reaches a page on another machine, 2026-11-25

"simplify the core" (a card closed on 2026-12-08) tried giving recorded events one route to the page: the stream carried an event's number, and the page read the event. On one machine a read costs about a millisecond. Through a relay it is a second trip for every event, and while a read is slow a tool row keeps its spinner and the start of a streaming reply can be cleared. It was set aside for that, and for adding lines where it was meant to remove them. The work is on the branch `tried/one-route-for-recorded-history`.

"The event retention and replay contract once a central application caches state" is an open question, under "from the spec" below, and this is part of it. Two shapes are on the table for when it is designed:

- **Announce and read,** as tried: simple to make whole after a reconnect, and two trips for every event.
- **The stream as the one route:** it carries the events and resumes from the last one the page was given, so nothing is read for live events at all. That is one trip, and it needs the service to replay from a number.

Today the page has both routes and merges them, in `ui/src/log.ts`.

### what the page knows of where it stands, 2026-11-26

"simplify the core" had a piece, `the-page-has-one-value-for-where-it-stands`, to gather into one function what the page knows of the workspace and what the service last said about itself. It was taken out on 2026-11-26 and its card removed. It changed almost no behaviour, and a page that reaches an environment through this application has more to know: whether the application answers, whether the environment is connected to it, and whether what is shown is live or last seen. So the one value is drawn here, once, for both hops. Michael: "if it's likely to be an obvious cleanup during that work", no card is needed for it.

What that card had worked out, for whoever draws it:

- **The page's standing has two parts, both true at once:** what it knows of the workspace (nothing yet, unreachable, unreadable, current, or only what it last read, the five values in `ui/src/stream.ts`), and what the service last said about itself (shutdown asked, or shut down).
- **A read of the workspace counts only if it was asked for on the connection the page is on now.**
- **The reply to the page's own shutdown request sets nothing when it succeeds.** That the shutdown finished comes only from the stream. Until then the banner says only that it was asked for.
- **Being behind on the open conversation's history is part of where the page stands.** After a reconnect the workspace read can land before the history read, and a tool that finished meanwhile keeps its spinner until the history arrives. Terminus raises this as `reconnect-gap-shows-completed-tool-running`. The window opens on every reconnect and closes when the read lands. It was left as it is, at Michael's word, on 2026-11-25. A review that raises it again is matched to this card.

Cases the card listed to show it right: a page that reconnects to a replacement service already armed for shutdown shows that gate and not the one it remembered; a workspace read that fails on a connected stream says so, holds the controls and acknowledges no read; a workspace response that arrives after the page has moved to a later connection changes nothing; a shutdown request still in the browser reads as asked for, and not as runtimes being released; a reply to a shutdown request that arrives after the stream's last frame leaves the shutdown showing as finished, and a refusal takes the mark back.

### from the spec, 2026-12-09

The spec, `docs/future/mega.md`, was split on 2026-12-09. What was built went to `docs/current/design.md`, and what was not went to the cards it belongs to. This is what it said of the central application, in its own sentences.

#### the two kinds of service

Two kinds of service, of which only the second is built. The **central application** on `apps.hq`, reachable at `mega.hq.quigley.com`, handles browser login, enrolls environments, relays commands and state between browsers and environments, assembles cross-project views such as the attention list, and keeps a last-seen snapshot of each environment. The **environment service** keeps going whether or not the central application is up.

```mermaid
flowchart TD
    B[Desktop browsers] -->|HTTPS| C[Central application on apps.hq: login, enrollment, relay, last-seen cache]
    C <-->|Outbound authenticated connection| E1[Environment service: fortyfive]
    C <-->|Outbound authenticated connection| E2[Environment service: twentytwo]
    E1 --- A1[Claude shim / Codex / pi adapters]
    E2 --- A2[Claude shim / Codex / pi adapters]
    E1 --- R1[Registry, event history, checkouts, native histories, local inference]
    E2 --- R2[Registry, event history, checkouts, native histories, local inference]
```

**Truth stays in the environment.** The central application owns only the login database, the enrollment records, and the snapshot, and the snapshot is a cache, never an authority. While an environment is connected its state is relayed live; while it is offline the snapshot is shown labeled as last seen.

The central application can be restarted freely and refills from the next connection.

**Stack and connection.** Go for the central application, as for the environment service. Environments dial out to `apps.hq` over persistent authenticated connections with commands flowing back, which keeps the destination simple, exposes no development machine to browsers, and means a container needs no published ports. Environment credentials are separate from the browser password, enrolled and revocable per environment, because this system exposes agents with filesystem and command capabilities and being on the network is not authentication. Password storage and browser sessions use established practice. Whether the environment link is a plain outbound WebSocket through the existing nginx or a private zrok share, along with TLS termination, enrollment mechanics, retry rules, and version negotiation, is for the work order.

#### choosing a project's environment

Registering a project will begin with picking a connected environment. Its conversations stay with it when the environment goes offline.

#### when things stop

Restarting the central application stops nothing and refills its cache on reconnect. The probes showed the interface recovering missed activity with an in-memory owner that stayed alive; the production version needs a real retention and replay contract in the environment service, including what happens when the missed interval is gone.

An unreachable environment's projects stay in the workspace showing last-seen state, and on reconnect the environment reports what it witnessed and identifies any conversation whose runtime it lost track of.

#### seam census

| Boundary | Call | Why / revisit when |
| --- | --- | --- |
| Central / environment | Separate; environment is the authority | One authority per project removes reconciliation between peers. Revisit if cross-environment projects become real. |
| Failure by layer | Provisional: environment failures stay local; central shows uncertainty | Needs an error taxonomy and a replay contract; disconnection never implies safe retry. |

#### deferred, and why

Snapshot promotion for a lost environment, because durable registries make it unnecessary.

#### open questions

Command acknowledgment and uncertain outcomes across browser, central, and environment during reconnect, without claiming more than the native protocols support. Enrollment, transport choice, version negotiation, and credential revocation. The event retention and replay contract once a central application caches state (within one environment, the first slice settled pending-request recovery, stale requests, adoption selection, and attention ordering).

These are narrow contracts to settle, not an invitation to reopen the harness investigation. The probes are evidence and regression checks, not a preselected architecture.
