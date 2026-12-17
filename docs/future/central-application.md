# One mega across development environments

Design for the central application, 2026-12-17. The [roadmap card](roadmap/central-application.md) holds the history of this design. The [work order](central-application-work-order.md) lays out the stages. The [current design](../current/design.md) describes what a single installation does today.

## A circuit through two machines

Michael already runs mega on `fortyfive` and `twentytwo`. Even finding out who needs him means checking two browsers in two remote desktop sessions. The point of the central application is to make that circuit in one tab.

Michael is reading a reply from Claude on `fortyfive` when Codex on `twentytwo` asks for permission. The request appears in **Needs you** on the page he's reading. He opens it, checks the project and machine, answers Codex and goes back to Claude. Both sessions stay where they started.

## One navigator

Keep the familiar path from project to working context to conversation. Each project identifies its environment and tells mega where to send the work. Opening a conversation never requires switching environments first.

Suppose both machines have a checkout of the same repository at the same path. **mega · fortyfive** and **mega · twentytwo** can sit side by side in one workspace. Each has its own working contexts, conversations, reading positions and harness configuration. Matching names, paths or git remotes never cause a merge. The existing rule against registering the same checkout twice applies within an environment.

That distinction has to survive leaving the navigator. A link, a draft in the reply box and an answer to a pending request must still refer to the right conversation with the side panel folded, after an environment rename or when the other copy is the only one online. An unavailable destination stays unavailable.

When launching or naming a conversation, the operator chooses from the types configured on its machine. The navigator combines the types reported by all machines. If only `twentytwo` offers `review`, a saved `review` filter stays selected while that machine is offline. Michael can clear it or leave it in place for when `twentytwo` returns.

## What belongs to a workspace

Every registered project in every enrolled environment belongs to **All projects**. Enroll `fortyfive` and its existing projects appear when it reports them. Register another project there later from either page and it appears both centrally and on the local page on `fortyfive`. The local page on `twentytwo` stays as it was.

Central starts with **All projects**. The operator makes named workspaces there and can put projects from any mix of environments in each. Central keeps its own memberships, stars and choices about showing activity outside a workspace. A local workspace named `hq` and a central workspace named `hq` can be entirely different. Enrollment leaves the local arrangement alone.

Removing a project from a named workspace leaves it in **All projects**. A workspace only controls what the tab shows.

### Registering a project

Choose a live machine in the registration dialog and the folder browser shows checkouts on that machine. As soon as the environment confirms registration, the project belongs to **All projects**. Central can display it once the environment reports it. If the operator opened the dialog in a named workspace, central adds the project there after refreshing the project list.

Suppose `fortyfive` registers `mega`, but central cannot add it to `hq`. If the project is already visible, tell the operator where to find it.

> Registered mega on fortyfive. Couldn't add it to hq. You can add it from All projects.

If the refresh failed before central could show the project, explain when it will appear.

> Registered mega on fortyfive. Couldn't add it to hq. Once fortyfive reports the project, you can add it to hq from All projects.

Central never rolls back the registration or automatically repeats either step. If the registration reply itself is lost, the outcome is still unknown.

## Who needs attention

Central combines the conversations each [live environment](#when-an-environment-is-live) marks [`request` or `unread`](../current/mega.md#attention). A conversation marked `running` can have unread output and still stay out of the list.

Requests come first, ordered by the oldest pending request in each conversation. The `unread` group follows, ordered by the newest recorded agent output in each conversation, including tool activity. Both groups run oldest first using the timestamps each environment reports. Small differences between machine clocks can change the order of nearly simultaneous events. We accept that.

**Needs you** and the shortcut to the next waiting conversation follow that order within the tab's workspace. When the workspace shows outside activity, its count covers waiting conversations in the other projects across the same live environments.

If `twentytwo` goes offline while Codex is waiting for permission, its projects stay visible with their last known state. The request drops out of the list, the shortcut and the counts. On reconnect it returns only if `twentytwo` confirms it is still pending. Michael might already have answered it on the local page.

## Installing and joining

The same executable runs central on `apps.hq` and the environment service on each workstation. The command names below illustrate the intended experience.

1. On `apps.hq`, the operator sets up one local username and password from the command line and runs `mega central`. The operator signs in at `mega.hq.quigley.com`. The browser keeps the session across visits and offers sign-out. Password changes and resets use the same command line.
2. In central, choose **Add environment** and give the machine a name such as `fortyfive`. Central issues a short-lived, single-use token.
3. On `fortyfive`, run `mega enroll mega.hq.quigley.com` and paste the token at the prompt. The command exchanges it for a revocable credential, saves it and asks the running service to reload. If the service is stopped or the command cannot confirm the reload, it tells the operator that the credential is saved for the next start. The operator's browser password stays separate.
4. On reload and on each start the environment connects with its saved credential. The **Environments** page shows which machines are live and lets the operator rename one, shut down its service or revoke its enrollment. Renaming preserves identity and memberships.

Open **Plan limits** under a machine on the **Environments** page to see the figures its harnesses reported. Codex on `fortyfive` and Codex on `twentytwo` may use different accounts. Central keeps their figures separate and labels an offline machine's figures as last known.

Running `mega` on a single machine still gives the operator today's local service and page without enrollment. The loopback page keeps working without a login after enrollment, even while central is down. Both pages use the same conversations. Reading a reply on one moves the same reading position. Answer a request on one and the other learns of the answer from the environment.

## Who owns the work

The arrows show who opens each connection. Once connected, the environment accepts requests from central and sends state and events back.

```mermaid
flowchart TD
    B[Browser] -->|HTTPS through nginx| C[Central mega on apps.hq]
    F[Environment service on fortyfive] -->|Outbound QUIC| C
    T[Environment service on twentytwo] -->|Outbound QUIC| C
    F --- L[Local projects and harnesses on fortyfive]
    T --- R[Local projects and harnesses on twentytwo]
```

Central saves the operator's account and password hash, browser session records, environment enrollments and its own workspace memberships, stars and preferences. The last state each environment reported stays in memory and can be rebuilt when that environment reconnects.

The environment service remains the only writer of its projects and conversations. It owns their histories, pending requests and execution. A command from central goes through the same service decisions as a local command. Each native harness keeps its own permissions and login. Central relays the operator's decisions and displays confirmed state.

### One outbound connection per environment

Both workstations have a direct route to `apps.hq`. Each enrolled service opens one persistent QUIC connection to central's [UDP listener with TLS](https://quic-go.net/docs/quic/server/). The environment verifies central's certificate against the server name and its system trust store. It opens the first stream to exchange protocol versions and authenticate with its saved credential.

**The environment opens the connection and central makes the HTTP requests.** Once authenticated, central opens [bidirectional streams](https://quic-go.net/docs/quic/streams/) back to the environment. Each carries one HTTP/1.1 exchange. One upgrades to the existing WebSocket event stream. Others carry state and history reads and commands, so Michael can answer a request while a history read is in flight. This uses QUIC directly. Standard [HTTP/3](https://www.rfc-editor.org/rfc/rfc9114.html#section-6.1) reserves request initiation for the client, here the workstation.

### Renewing the server certificate

nginx handles HTTPS for the browser. Central handles TLS for QUIC and reads the certificate chain and private key at startup from paths the operator supplies in its configuration. Neither workstation needs a certificate of its own.

Michael can add central to his quarterly Let's Encrypt renewal routine at HQ. After replacing the files on `apps.hq`, restart central to load them. The environment services reconnect with their saved credentials. Running agents continue through the restart. Mega needs no certificate issuance, distribution or live reload.

### Updating one machine at a time

Central and each environment exchange their mega protocol versions when they connect. Only an incompatible change to the protocol increments the number. Michael can update central for a better navigator and keep both workstations on their current builds.

Each build speaks one protocol version. If the versions match, different mega releases can work together. If they differ, the two services refuse the connection and report both protocol versions and which installation needs updating. The other environments stay connected. The affected machine keeps its enrollment, local page and running agents.

For example, if central and `fortyfive` speak version 2 and `twentytwo` still speaks version 1, central tells Michael to update `twentytwo`. If `twentytwo` is the first to move to version 2 while central still speaks version 1, the message points to central instead.

## When contact is lost

The browser can lose central, or central can lose one environment. The page should say which link it knows is down. If the browser loses central, it cannot tell what happened to any particular environment. Restarting central stops no agents. The local pages continue to work.

If only `twentytwo` drops out, its projects stay in place, marked offline. Central labels their last known state as such. Agents may still be working. Michael can keep reading the recorded history the tab already loaded and keep working on `fortyfive`. Opening another history or loading older messages on `twentytwo` waits for it to return. Central keeps no replica of conversation histories.

### When an environment is live

Central marks an environment **Live** once its event stream is open and central has refreshed its state. The stream must stay open throughout that read. A late reply from before a disconnect cannot make the environment live. Central accepts commands only for live environments and queues nothing.

If the environment reports a change during that read, central waits for the follow-up read before marking it **Live**. That keeps a request Michael just answered locally out of **Needs you**. A heartbeat alone never delays recovery.

Suppose the event stream from `twentytwo` closes while the QUIC connection still works. Central marks that machine's state as last known and drops its conversations from **Needs you**, the shortcut and the counts. Work on `fortyfive` continues as usual.

Central automatically reopens the stream and refreshes state. If a state refresh fails while the stream is open, central applies the same limits and retries the read. Once the machine is live again, an individual conversation's history may still be [catching up](#catching-up).

### Reconnecting to central

An enrolled environment tries to connect as soon as it starts. If that attempt fails or an established connection drops, the environment follows the [browser's retry schedule](../../ui/src/stream.ts). It waits half a second, then one, two, four and finally eight seconds between attempts. It keeps trying every eight seconds until it reconnects. A successful connection resets the delay.

If central explicitly rejects the enrollment as revoked, the environment stops trying until the operator enrolls it again. A network outage leaves the enrollment intact. Reconnecting never repeats [a command that lost its reply](#when-a-command-loses-its-reply).

### Catching up

Central relays live events as they arrive. The environment's event log is the only source of recorded history. This keeps the [existing approach](../../ui/src/log.ts) and avoids an [extra trip for each event](roadmap/central-application.md#how-a-recorded-event-reaches-a-page-on-another-machine-2026-11-25).

If either link drops while Claude is typing, the partial reply disappears. Claude might finish that reply and start another while the page is disconnected. The page shows complete recorded messages as they arrive. For every conversation on the affected machine, even one Michael opens only after reconnecting, streaming resumes once the page sees a turn end or a new prompt for that conversation on the live stream.

When either link recovers, the page gets current runtime state and pending requests from central. For the open conversation it also asks the environment for recorded events after the last sequence number it has in an unbroken stretch. If the page has events through 120 and receives 124 live, it still asks for everything after 120. It merges by sequence number so 124 appears once.

The conversation shows **Catching up** until its history is current, even if the project list has already refreshed. If the environment can no longer supply the missing stretch, reload the conversation from the history it can supply and mark any remaining gap explicitly. Central keeps no separate replay log.

### When central restarts

Suppose central restarts while `twentytwo` is still offline. Central starts with an empty last-seen cache. The **Environments** page still lists `twentytwo` as offline, but central cannot show its projects or conversations until it hears from that machine again.

An empty cache says nothing about which projects still exist. Central keeps their workspace memberships and stars. As each environment reports its projects, they reappear in their workspaces with their stars intact. Michael can get back to work on `fortyfive` without waiting for `twentytwo`.

### When a command loses its reply

Michael sends a prompt to Codex on `twentytwo` and switches to Claude on `fortyfive`. While he's away, the connection drops before the reply reaches his browser. Codex might already be working. When Michael returns to Codex, he sees his draft and the warning together.

> Delivery to twentytwo is uncertain. Check the conversation before sending again.

The [environment service](../../internal/service/conversation.go) records a prompt before handing it to the harness. A prompt in history shows what the environment recorded. The harness can still refuse it. Show the history and current state when they arrive. If the outcome remains uncertain, leave the decision to send again to the operator.

**Neither the central page nor central itself automatically retries a command sent to an environment.** The same rule covers approvals, launches, interrupts and other changes. On reconnect the operator can answer a request that the environment still reports as pending. The page never reapplies an earlier answer.

## Shutdown and revocation

**Shut down when idle** names one environment, both when arming the shutdown and at the final confirmation. Arming it on `twentytwo` holds new work there across every project. The page names the conversations holding up shutdown in the tab's workspace and counts the others. Nothing is answered or interrupted to hurry it along. The operator can cancel from either page while the gate is armed.

Once every agent there is idle, the operator chooses **Shut down**. The environment checks again, releases its runtimes and reports completion. Central replies to the tab that asked once it confirms the shutdown. The machine may appear offline before that reply arrives. If confirmation is lost, the tab shows the outcome as unknown.

Only that service stops. Its enrollment and central workspace memberships survive. Starting the service again brings it back into the same arrangement.

**Revoke enrollment** takes effect even while the environment is offline. Central immediately invalidates the credential, closes any active connection and forgets the environment, including its cached state, project memberships and stars. Its local installation, projects, workspaces, conversations and running agents stay intact. Enroll it again under the same name and it joins as a new environment. Its projects return to **All projects** and the operator groups them afresh.

## Seam census

| Boundary | Decision | Why |
| --- | --- | --- |
| Project and workspace | One environment owns each project. Central owns its own grouping. | A workspace can span machines without reconciling copies of a project. |
| Local and central pages | Both use the owning service for work and attention. | One pending request can be settled only once, whichever page answers. |
| Environment and transport | Carry the existing HTTP and WebSocket operations over QUIC streams. | The harness adapters and project model have no network decisions to make. |
| Loss of contact | Central needs a live stream and fresh state from each environment it sends commands to. | A machine can still answer HTTP requests after central has stopped receiving its updates. |

## What the link must prove

Stage 1 of the [work order](central-application-work-order.md#stage-1-carry-a-conversation-over-one-connection) exercises the [history handler](../../internal/server/conversations.go) and [WebSocket stream](../../internal/server/stream.go) over one QUIC connection in a Go test. A [QUIC stream](https://pkg.go.dev/github.com/quic-go/quic-go#Stream.Close) closes its directions separately, while [Go connections](https://pkg.go.dev/net#Conn) must unblock both reads and writes on close.

First prove that a command and a live event can get through while a history read is blocked. As central and the browser come online, check the same link from the operator's side.

- Michael switches conversations while a long history loads. Cancelling the read leaves the event stream delivering updates.
- The event stream alone drops. A state read started before the drop finishes late. Central keeps the machine out of **Needs you** and refuses commands to it until the replacement stream opens and a fresh state read succeeds.
- The whole connection drops during a read. Both the read and the event stream end cleanly.

## Deferred and why

- The first version leaves uncertain commands to the operator. A distributed command ledger and exactly-once delivery would add more machinery than the occasional lost reply warrants.
- [zrok](roadmap/central-application-over-zrok.md) is for an environment without a direct route to central. One transport suffices for the two workstations.
- [Moving a conversation between hosts](roadmap/moving-conversations-between-hosts.md) is separate work. Both sessions in the opening example can stay where they are.
- Promoting the last-seen cache to replace a lost environment would leave out the checkout, native sessions and registry that make the work resumable.
- Per-project enrollment, synchronized workspaces and multi-user administration add choices this single operator does not need.
