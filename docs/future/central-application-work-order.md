# One mega across development environments

Work order for the [central application](central-application.md). Ready to build as of 2026-12-17. The [card](roadmap/central-application.md) records why Michael wants it. The design governs what the operator sees. Package names, command spellings, file names and time limits below are implementation proposals.

## The test of the whole change

Open one tab on central. Put the mega projects on `fortyfive` and `twentytwo` in the same workspace. While reading Claude on one, answer Codex on the other, then go back to Claude. Disconnect one environment from central. Finish work on the other. Answer a request on the disconnected machine's local page, reconnect it and see the answer once. Restart central without losing either agent or rearranging the workspace.

Build in order. Stages 1 through 3 establish the connection and who can use it. Stages 4 and 5 let Michael look at two machines together. Stage 6 lets him work there. Stages 7 and 8 finish arranging projects and stopping a service. Stage 9 rehearses installation and the whole circuit. Each stage leaves standalone mega usable.

## Where the change belongs

| Boundary | Existing code to keep | New responsibility |
| --- | --- | --- |
| Process | [Startup](../../cmd/mega/startup.go), [serve](../../cmd/mega/serve.go) and [daemon](../../cmd/mega/daemon.go) share one environment service. | Attach one outgoing connection to that instance. Give central a separate start path in the same binary. |
| Transport | The [HTTP handlers](../../internal/server/server.go) and [stream](../../internal/server/stream.go) already talk to one service. | Put the QUIC stream adapter in `internal/link`. Keep transport out of the service and all harnesses. |
| Authority | The [service](../../internal/service/service.go) decides whether a command is allowed and the [registry](../../internal/registry/registry.go) records local work. | `internal/central` owns the login, enrollments, central workspaces, live connections and last reports. It never constructs a local service to stand in for a remote one. |
| Page | [App](../../ui/src/App.tsx), [API](../../ui/src/api.ts) and the existing components present one conversation interface. | Serve the same embedded assets. Give the page each item's owner and current availability. Keep workspace filtering in [viewOf](../../ui/src/workspaces.ts). |

Do not extract the orchestration framework, introduce an overlay abstraction or change how a harness launches, resumes or asks for permission. Stop for Michael if the shared interface starts to require two implementations.

## How a stage lands

- Follow [AGENTS.md](../../AGENTS.md). Run `make test` at each stage. Add deterministic Go coverage beside the changed packages. Exercise concurrent connection and storage changes under `go test -race` on the affected packages.
- Before changing a browser surface, give it a suite in [checks](../../checks/README.md). Add `checks/central.mjs` and helpers under `checks/lib/` as needed. The [runner](../../checks/run.mjs) discovers the suite. Run it and the affected standalone suites together with `make checks SUITE="..."` on one build. Extend it at each stage.
- Use disposable checkouts, fresh conversations and the existing harness fakes. Give each process private data, config, HOME and XDG directories under the batch's scratch, and distinct loopback ports away from 6342 and 8470. Check TCP and UDP binds separately. Keep real sessions, trust settings, HQ listeners and keys out of the tests. Follow the repository rules for real round trips, evidence, cleanup and the journal.
- Update the [current design](../current/design.md), [operator reference](../current/mega.md), glossary and Unreleased notes as behavior lands. Format edited Markdown with `unfurl -i`. For code changes, run `terminus review --kind working-tree` and read the verdict. Resolve in-scope blockers under the repository's review rules, then hand the stage to Michael. Michael commits.

## Stage 1. Carry a conversation over one connection

Prove the part that could change the rest of the plan first. Use real loopback UDP, a temporary test CA and a certificate valid for the test server. Pin a compatible `quic-go` in `go.mod` and `go.sum`. Build this as a rerunnable Go integration test with no new production listener or command.

1. Adapt the [server fixture](../../internal/server/server_test.go) to put its real service, disposable registry and fake harness behind either the current test server or the new link. Keep the existing TCP tests. The environment dials central. Central opens independent bidirectional streams back over that one connection.
2. Give the environment's HTTP server a listener over accepted streams. Give central a dial function for one fresh stream per HTTP/1.1 exchange, including a dedicated Gorilla WebSocket upgrade on `/api/stream`. Use the existing API handlers. Separate API registration from the embedded UI and [loopback guard](../../internal/server/guard.go). Keep that guard unchanged on the local listener. Only the test fixture can supply a link before stage 3 authenticates one.
3. Implement the [net.Conn contract](https://pkg.go.dev/net#Conn) for addresses, deadlines and concurrent close. Preserve already written bytes on normal completion. Serialize finishing the write side with writes. On abort, unblock pending reads and writes without waiting on the blocked writer. Exercise both directions of [QUIC stream cancellation](https://quic-go.net/docs/quic/streams/). Closing one stream must leave its siblings alone. On disconnect release the listener, outstanding calls and upgraded socket explicitly.
4. Shorten the critical section in [Log.Range](../../internal/events/log.go). Today [record and viewLocked](../../internal/service/live.go) can wait for that log while holding the service lock. Under the log lock capture the indexed starting offset, the requested upper sequence capped at the last confirmed event, the confirmed byte length and a separate handle to the same open file. Release the lock before scanning. Use the existing section reader with those bounds, without consulting the mutable index again. Close the read handle on every exit. An admitted read can finish against the original file if the log closes. Refuse new reads after close. Keep the append and sync rules and the on-disk format unchanged.

**Prove it before the first response byte.** Subscribe, read state and start two conversations on one service. Pause a history scan inside the first log before sending headers. While paused, append an event to that conversation, observe it live, read fresh state and answer a pending request in the other conversation. Require the command reply before releasing the scan. Verify that the original history excludes the later append and a subsequent read includes it. Cover close during a scan and the existing failed-sync cases with the race detector.

**Prove it during transfer.** Request a history large enough to block the writer when central stops reading. Read the first part of the response body, then stop consuming it. Instrument the test stream to verify that a write is blocked. While it remains blocked, require both a command reply and a subsequent live event on the same QUIC connection. Only then cancel the history read. Verify that the writer exits and another event arrives.

Drop just the WebSocket, replace it on the same connection and read fresh state. Drop the entire connection with reads and writes blocked, join the workers, reconnect and recover missing events. Count actual connections, command arrivals and stream completions. Use barriers and bounded waits. Check a bad server name fails. Run the existing history, stream, origin and local shutdown tests too.

If the bridge loses a final response, hangs on cancellation or requires a second service protocol, bring the failing test back to Michael before building on it.

## Stage 2. Start central and sign in

Add `mega central` and `mega central password` to [Cobra](../../cmd/mega/main.go). Use the latter for first setup, change and reset from the central host. Prompt for the username and read the password without echo or command-line arguments. Stop central for account changes and take the same data lock. A restart costs a reconnect. It leaves agents running.

- Give central its own config and data defaults under the XDG mega directories, with `central.yaml` for config and a `central/` data directory. Honor explicit `--config` and `--data`. Keep `--listen` loopback-only for browser HTTP behind nginx. Require a public HTTPS origin and separate QUIC listen address, certificate chain and key paths. Load only central settings. Use the existing logging conventions and a distinct log file. Skip local harness detection, tray startup, snapshots and project discovery.
- Store one versioned central document under that data directory. Start with the account and browser sessions. Use the same writer for enrollments in stage 3 and workspace settings in stage 7. Reuse [directory locking](../../internal/registry/lock.go) and the registry's private temporary file, sync, rename and [directory sync](../../internal/durable/durable.go) discipline. Serialize edits against current state, publish after success and stop serving on an indeterminate durable write. Never hold the writer across remote I/O. Refuse unsupported versions and damaged data. A missing account requires setup.
- Use `dd` for data and `dl` for logging. Store a salted, parameterized [Argon2id password hash](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) with at least 19 MiB, two iterations and one lane. Bound login attempts and input size. Issue a random 32-byte opaque browser session, keep its digest and expiration centrally, and set a host-only [session cookie](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) with Secure, HttpOnly, SameSite=Strict and Path=/. Start with seven days across browser and central restarts. Expire and prune sessions. Password reset invalidates all of them.
- Serve the login shell and assets through [ui.Middleware](../../ui/middleware.go). Use a public session-status read for the central shell and a sign-in POST. Check the configured host, exact browser origin for mutations and [WebSocket upgrades](https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html), and a session-bound CSRF token on signed-in mutations. Keep sign-in same-origin and JSON only. Authenticate every other central API and stream before use. Never trust a forwarded identity. Keep private responses out of shared caches and request contents out of central's logs.
- Give the common page a central entry marker before it starts `App`, so a signed-out browser cannot start state reads or reconnect loops. Sign-out invalidates that session and closes its sockets. Expiry does the same. Serve an empty Environments page after login.

### Keeping the same login across a reconnect

- After the WebSocket upgrade, recheck the session and register the socket under the same lock used for sign-out and expiry. If the session has ended, close the socket without sending a message. Release the lock before socket I/O.
- Give each successful login a fresh, opaque identifier for comparing sessions. Store it with the session so it survives a central restart. Return it in the signed-in session-status response and hold it in the tab's memory. Keep the cookie secret out of the response. The identifier alone grants no access.
- On loss of the browser's connection to central or a failed reconnect, check session status without caching the response. Abort the fetch if the entire response has not arrived in 20 seconds. On any failed read, including a timeout, keep the page and drafts intact and retry the check on the [existing backoff](../../ui/src/stream.ts). Losing one environment leaves the browser session alone.
- Only the same valid session can resume with the page and drafts intact. On sign-out, expiry or a different identifier, stop the old loop, clear private page state and drafts and ignore late results from the old session. Show the login page if signed out. For a replacement login, start a fresh page under that session.
- In the first message on each central browser WebSocket, send the identifier of the session that authenticated that socket. In [useStream](../../ui/src/stream.ts), wait for a match with the tab's identifier before calling `onOpen`, starting state or history reads or processing events. On a mismatch, close the socket and follow the replacement login rule above. If the connection fails before identification, repeat the status check. Keep standalone's existing opening sequence.

**Prove it.** Cover competing writers, an interrupted store, bad login, a different origin, missing session and CSRF checks, socket expiry, two tabs, sign-out, central restart and password reset. In the browser suite use a disposable HTTPS front end and a test certificate confined to the fixture. Verify the local page still opens directly. Run `central` and `firstrun`.

Simulate a disconnect. Pause the reconnect after authentication and before socket registration. Sign out in the other tab, resume registration and verify that the socket closes without receiving a message.

Repeat the browser checks [with a draft open in stage 6](#drafts-across-a-browser-disconnect).

## Stage 3. Enroll a machine and bring it back

On **Environments**, let the operator add, rename and revoke a machine. Keep its permanent ID independent of its display name. Require distinct nonempty names. One environment installation joins one central installation at a time.

1. Central reserves the chosen name and issues a single-use random 32-byte token. Show the token once. Keep only its digest in memory until use or expiry after ten minutes. A restart discards unused tokens. The CLI reads the token at a hidden prompt. Keep it out of arguments, URLs, diagnostic output, browser storage and the permanent record.
2. Complete TLS verification against the configured name and system roots before any exchange. No early data. The environment opens the first stream. Give this handshake a length-delimited `dd` JSON request and response, a size limit and deadline. Keep the QUIC application protocol identifier (ALPN) and the initial version exchange, including the mismatch response, stable across mega protocol changes. Carry the mega protocol version as an integer in that exchange, initially 1. Distinguish an enrollment exchange from a returning environment. Authenticate returning machines before attaching status to an enrollment. On a version mismatch, refuse work and report both versions and which side needs updating. For a new enrollment, stop before consuming the token. A returning service keeps its enrollment and retries.
3. Under one writer consume the token once, mint an immutable environment ID and a separate high-entropy credential, and persist the ID, name and credential digest before returning the credential. If delivery or saving fails, show the operator how to revoke the unused entry and enroll afresh. Never repeat the exchange automatically.
4. `mega enroll HOST[:PORT]` resolves the local data directory as [serve](../../cmd/mega/serve.go) does. The UDP port defaults to 6345, which IANA lists as unassigned, and is independent of browser HTTPS. Serialize enrollment commands with a separate short-lived file lock. Atomically write the endpoint, ID and credential in a private versioned `enrollment.yaml` beside the registry. Require an explicit replacement when already enrolled. Leave registry and log formats alone.
5. Have the running instance reread that file on a local-only, guarded reload request. The CLI can use the loopback address recorded by the [instance lock](../../internal/registry/lock.go). Send no credential, address or path in the request. If the service is stopped or reload cannot be confirmed, say the file was saved and will be used on next start. At startup and reload share one connection owner in `cmd/mega/startup.go` for serve and daemon. An absent file means no dial. Report an unreadable enrollment without disabling local work.
6. On a returning connection verify its credential and version before allowing reverse HTTP. Associate each connection with one enrollment and a fresh identity. Replace an old connection atomically. Ignore late cleanup from the old one. Follow the [retry schedule](central-application.md#reconnecting-to-central) on loss, cancelling timers and dials on replacement or service stop. Until stage 4, show connection progress without claiming **Live**. Give the link an idle timeout longer than the heartbeat interval and keep it alive while waiting for the first subscription.
7. Revoke under the same writer even when offline. Invalidate the binding, drop its cache and all central references, close the connection and notify browsers. Reject the forgotten credential on return. Only an explicit rejection of that enrollment by the verified central ends automatic retries. Local work stays intact. A new enrollment gets a new ID even under an old name.

**Prove it.** Race two uses of a token. Exercise expiry, interrupted delivery, rename, replacement, revocation online and offline, bad trust and old disconnect after replacement. Use a controllable clock for the retry schedule. Restart both ends independently. Exercise enrollment before and after service startup with private fixture roots. Show two enrolled machines in `central` and verify that a service without a file makes no dial.

Pair protocol 1 with a test peer speaking protocol 2, then swap the versions. Require both pairs to complete the QUIC handshake, exchange version numbers and identify the older side before refusing work. Verify that a mismatch leaves an unused token usable and an existing enrollment intact.

## Stage 4. Assemble two independent reports

Build the central state read and routed reads. Extend the authenticated browser socket from stage 2 to carry events. Keep the registered name of a machine distinct from `Project.environment`, which already means the project's shell settings.

### Which requests go where

| Central browser request | Destination |
| --- | --- |
| `/api/state`, `/api/stream`, `/api/version`, session, enrollment and workspace operations | Central itself. |
| `/api/environments/{id}/version` and `/api/environments/{id}/folders` | That service's existing version and folder reads. |
| `POST` to `models`, `discover`, `look` or `paths` under `/api/projects/{id}/` | In stage 6, central checks all four as actions and calls the owner's existing GET handlers. |
| `/api/projects/{id}/…` and `/api/conversations/{id}/…` | The owning service with the local ID. Central handles All projects stars itself. |
| `POST /api/environments/{id}/projects` | Registration on the selected service in stage 7. |
| `/api/environments/{id}/shutdown` and its arm and cancel operations | The selected service's idle gate in stage 8. |

Route the bare project and conversation paths to the owner too. Allow only the operations introduced so far. Keep local-only routes out of the environment's link handler as well as out of central's browser routes.

### One owner per item

Use the existing local IDs unchanged at home. At central form each project and conversation ID as `<enrollment-id>.<local-id>`, using the generated hex IDs on both sides. Treat the result as opaque in TypeScript. Central validates and splits it in one place, and checks that the owner is enrolled and live. Whether the project or conversation exists is the owner's to decide: its last report at central can be older than what is asked for. The source connection supplies the owner of every arriving item. Reject malformed IDs, owners that are not enrolled and references across owners. Never search other machines for a match.

Share the wire types and converters needed from [projects.go](../../internal/server/projects.go), [conversations.go](../../internal/server/conversations.go) and [workspaces.go](../../internal/server/workspaces.go) without duplicating the whole API. Qualify project IDs, conversation IDs and their project references, waiting IDs, blocker references, workspace members, stream conversation IDs and command result identities. Require move siblings to name the same owner and translate them back. The owner checks that they share a project. Leave request IDs scoped to their conversation, and native IDs, tool IDs, event sequences, activation digests and paths untouched. The [folder picker](../../internal/service/folders.go) returns a project name in `registered`. Leave it a name.

### One report per environment

- Open the authenticated subscription before the first state read. Install only a complete report from that same subscription. Discard obsolete callbacks and responses, including after revocation.
- Refresh on each state-change notice and on each [heartbeat from the environment](../../internal/server/stream.go), [every 20 seconds](../../internal/server/server.go) by default. [Service.State](../../internal/service/service.go) checks checkout availability and Claude trust on every read. Either can change locally without an event. Both triggers share one read in flight per environment and at most one pending follow-up, however many tabs are open. Keep the existing heartbeat and retry timers.
- When bringing an environment live, a state-change notice during the read makes that report stale. Wait for the already scheduled follow-up before publishing **Live** or restoring attention and commands. A heartbeat alone can schedule a refresh without holding up recovery.
- Give each state read from central to an environment 20 seconds from the start of the attempt through receipt of the entire response body. Neither heartbeats nor partial progress extend the deadline. On expiry cancel that read, free the slot, discard any late result and follow the failed-refresh rule below.
- On stream loss, heartbeat timeout or failed refresh, immediately withdraw that environment from live use, publish the change to browsers and keep its previous report labeled last known. A failed read leaves a healthy subscription open. Retry the read with capped backoff, except during the shutdown described in stage 8. Reopen the subscription and refresh if the stream itself fails. Losing QUIC leaves redial to the environment. Other environments keep serving. A slow browser must lose its own subscription before it can stall another.

### What reaches the browser

- Use a generation to tell whether an action or update belongs to the current connection or predates a break. Advance an environment's generation when its event stream opens and when it is withdrawn. A state retry that succeeds on the same stream keeps the withdrawal's generation, since frames relayed meanwhile already carry it. Within one generation an environment can only go from not live to live, so a withdrawal notice or a report that is not live is older than a live report of the same generation. Include the owner and the new generation in the withdrawal notice. Pair a fresh ID for this run of central with an increasing counter in memory. Include the run ID in the first browser socket message from stage 2. Compare counters only within that run. A restart can reuse a number without making an old command valid.
- Central's `GET /api/state` returns one flat project and conversation list, central workspaces (empty until stage 7), `needs_you` and an environments list. Each environment names its ID, label, standing, generation, last report time, harnesses and limits, types and shutdown gate. Include the owner on each project. Keep the environment's project and conversation order. Ignore local workspace lists and stars. Keep reports in memory only. Report central's own display time zone, build and `Mega-Interface-Build` header. Keep per-machine version details separate from the central [page build](../../ui/src/build.ts).
- [ConversationView](../../internal/service/live.go) has `AttentionAt` but today's JSON omits it. Carry it through the state conversion. Reuse the waiting predicate and comparison from [needsYou](../../internal/service/attention.go), with the qualified ID breaking ties. Include live machines only. Never reconstruct attention from event arrival order.
- Central owns the browser's `/api/stream` heartbeat. Relay recorded events and deltas promptly with qualified identity and generation. Assign the new generation before relaying the first frame on a new stream. Use that same generation in the recovered report. Publish state-change notices after updating the combined view. Scope machine lifecycle notices to their owner. Give each browser a bounded queue and resubscribe by reading current state and history after loss. Never store a second event log.

### Forwarding requests

- Construct each upstream request using the method, path and arguments allowed by the route table. In stage 6 this maps four browser POSTs to GETs on the owner. Keep browser credentials, headers and redirects out of the link. Preserve response status, error codes and history bounds. Expose neither the local UI nor the local enrollment control through it.
- Carry the browser request's context through stream acquisition and the upstream history GET. Stream the response through central. On cancellation close the upstream body and abort only that exchange using the stage 1 adapter. Pass the [environment handler's](../../internal/server/conversations.go) request context through [History](../../internal/service/conversation.go) to the [log scan](../../internal/events/log.go) so an abandoned read can stop between events and skip encoding its response. Leave the shared event subscription and other reads alone.

### Checking the combined view

Run two real services with deliberately identical local IDs, checkout paths, native session names and pending request IDs. Give them different output, time zones, harness availability, types and gates. Check interleaved attention timestamps, equal times and an unread running conversation. Delay a state read past stream replacement. Fail a refresh on a healthy connection. Verify withdrawals, recovery and no cross-delivery. Stall a browser. Restart central with one machine still offline and verify that the enrollment survives but its last report is gone.

On a quiet stream, restore a missing checkout with no project environment file and change the fixture's trust result. Send no state-change notice. Verify that the next heartbeat refresh clears the missing checkout and updates the trust notice in central without a reconnect. Inject several heartbeats and a state change during one read that completes within its deadline. Count one follow-up read even with two tabs open.

Hold a recovery report showing a pending approval. Answer locally and deliver the state-change notice before releasing that report. Send only a heartbeat during the follow-up read. Verify that the machine becomes live on that second response and the settled request never returns to **Needs you**.

Send the headers and half a state response, then stall while heartbeats continue. Advance the test clock past the deadline. Verify that central cancels the read, marks the machine stale and keeps its event stream open. A late response cannot restore live status. A successful retry on that stream can.

Reuse stage 1's pause between log events before the history handler sends headers. Cancel the history GET at the browser end of central. Wait for cancellation to reach the environment handler, then release the scan. Verify that it exits without reading the remaining events, closes its read handle and never starts encoding the response. Deliver another live event over the original subscription.

## Stage 5. Read both machines in one tab

Use [types.ts](../../ui/src/types.ts) and [api.ts](../../ui/src/api.ts) to give the shared page an owner lookup. For standalone use the service's current fields as the one local owner. Keep existing URLs, login-free startup and local workspace behavior. Until stage 6 central is read-only for environment work. Do not send read acknowledgments yet.

Show the controls that stage 6 brings disabled, with one unobtrusive line saying why, and allow drafting. Keep the controls of stages 7 and 8 hidden until those stages land. Keyboard shortcuts follow the same rule. `readOnly` in [central.ts](../../ui/src/central.ts) holds all of it, and stage 6 removes it.

### Identifying the machine

- Keep one project list with the machine named on each row, secondary to the project's name, and no grouping by machine. Name it even where project names are unique. None of the dialogs can open from central yet, so naming the machine in each is stage 6's.
- Name the owning machine wherever the operator chooses or acts, including the navigator, folded rail, project, conversation header, requests and dialogs. Use the qualified IDs in [selection](../../ui/src/selection.ts), React keys, [per-tab preferences](../../ui/src/prefs.ts), folded trees, drafts, open dialogs, history and outstanding reads. Use the same IDs for the workspace switcher, tab title, favicon, next shortcut and outside counts. A cold cache or absent owner leaves a deep link unavailable until its target returns. Distinguish that from confirmed removal in `App`'s selection effect.
- Give the [navigator filter](../../ui/src/components/Sidebar.tsx) the union of reported conversation types. While any enrollment lacks a report, include saved selections among the choices so [filter.keep and filter.toggle](../../ui/src/filter.ts) preserve them until the operator clears them. Once every machine has reported, resume normal pruning.
- Keep [page-wide loss](../../ui/src/pageState.ts) for browser-to-central failures. Combine it with owner standing for each row, panel, dialog and action. Freeze only stale rows' clocks and motion on a partial loss, without globally calling [freezeClock](../../ui/src/clock.ts) for one machine. Use central's zone for the combined page. A machine with no report is distinct from one reporting no projects. Show the Environments entry even in an empty workspace.
- In central, put the existing [Plan limits](../../ui/src/components/Limits.tsx) control under each named machine on **Environments**. Pass it only that machine's harness reports. Label offline figures as last known. Keep the [footer control](../../ui/src/components/SideFooter.tsx) on standalone pages only.

### Following each machine's connection

- In central mode reuse the 20-second session-status deadline for the browser's `GET /api/state`, including the entire response body. On timeout abort the fetch and let [App's existing refresh loop](../../ui/src/App.tsx) mark the page stale and retry.
- For each owner, remember the newest generation seen in either a report or a stream frame on the current browser connection. Ignore older frames and reports for that owner and results from a previous connection or central run. Within one generation, a live report stands against a withdrawal notice or a report that is not live, whichever arrives last. If a newer frame arrives first, leave the displayed report at its original generation and hold actions until a matching live report arrives. A newer report arriving first also establishes the generation before the next frame.
- Filter `needs_you` once for the page. Include only owners with a live report matching their latest generation. Matching the number is not enough: after a failed read, the last-known view and the recovered report can have the same one. On withdrawal, keep the owner's last-known rows but immediately drop its waiting conversations from **Needs you**, the next shortcut and all counts. Use the same filtered list for [workspace views](../../ui/src/workspaces.ts) and the tab.

### Recovering a conversation

- Scope [App's](../../ui/src/App.tsx) history requests to selection, browser connection and owner generation. When either link recovers, refresh the open conversation from [the last contiguous sequence](../../ui/src/log.ts), even if the browser socket stayed up. If its opening read never landed, request the opening window again. Ignore old responses and timers. Retain recorded rows during an outage. Pause older reads for that owner. Other machines' histories remain usable.
- When a selection changes, abort its outstanding history requests and clear their retry timers. Pass an `AbortSignal` through [getHistory](../../ui/src/api.ts) to `fetch` for the opening window, catch-up, Show earlier, Show all and native events. A deliberate cancellation ends quietly. It must never trigger a retry, clear the new selection's loading state or mark the environment stale.
- On a break, clear the affected view's unrecorded `delta` and suppress fragments for every conversation on that machine. A browser disconnect affects all machines. For each affected owner, start with an empty set of conversation IDs allowed to stream. Add an ID on a live, in-order `turn_end` or new managed `user` prompt for that conversation. Do this before [App](../../ui/src/App.tsx) filters frames by selection. Reset the set on the next break or generation change, before applying the first new frame. A failed state read withdraws the machine and so changes the generation, though its stream never broke. A recovery on that stream changes nothing more. State and history reads never enable streaming. Keep merging recorded events by sequence and preserve drafts.
- In [mergeEvents](../../ui/src/log.ts), preserve the live text of a newer reply when earlier history arrives. Remember the last live event sequence for that conversation when the first fragment arrives. An `assistant` or `turn_end` event at or before that sequence can fill a history gap or repeat a row, but cannot clear the fragment. Apply this rule to every history merge, including a native-events read. The current reply's recorded event still replaces its streaming text.
- Keep **Catching up** on the conversation until the missing range is covered. Merge events by sequence and respect `from` and `through` even with hidden native rows. [History](../../internal/service/conversation.go) can give an empty range. A shorter log or an explicitly unavailable interval requires a fresh window, clearing obsolete rows and partial text, and a visible gap if coverage was lost. An ordinary failed read remains retryable. Do not infer a hole from filtering. Route invocation reads to the conversation's owner. To show native events, fetch history from that same owner with `native=1`.

### Checking the page

The suite is `combined`, beside `central`, which keeps the login and the enrollments. It has two tabs, identical project names, a folded rail, direct links, owner rename, a delayed previous selection and one disconnected machine. Verify event 124 arriving before the read after 120 appears once. Exercise loss of only the environment stream, loss of only the browser socket, failed refresh, truncated history, hidden native rows and a cold central restart. Run `conversation`, `panel`, `rail`, `side` and `tree` too.

Select a type offered only by `twentytwo`. Restart central with only `fortyfive` connected. Verify that the filter stays selected and can be cleared. Leave it selected in one tab and check that matching conversations reappear when `twentytwo` reports.

Give the two fake Codex instances different usage figures. Verify each machine's **Plan limits** shows its own figure. Hold a browser state response listing requests from both machines. Withdraw one machine on the open browser socket. Verify that only its figure is marked last known and its requests immediately leave the list, shortcut and counts while the other machine's remain. Release the older response and verify that it cannot bring those requests back. Repeat with the response stalled halfway through while heartbeats continue. Check that the tab marks the page stale on timeout and recovers on the next refresh.

Start a large **Show all** download and switch conversations on the same machine after the first bytes arrive. Observe the browser abort, the upstream history stream close and the environment writer exit before the full response transfers. Deliver a live event to the new conversation over the original subscription. Check that no retry or error appears for the abandoned read.

### Checking interrupted replies

Run this once for each link. Disconnect after the first words of a reply. Miss the middle, load the recorded history and deliver the last words as a delta. Verify that neither fragment appears after reconnect, the earlier recorded rows remain, the complete recorded reply appears once and the next turn streams normally.

Repeat the environment outage with two conversations streaming on that machine. Keep one off-screen and switch away from the other to the healthy machine. After recovery, open each conversation in turn and deliver a fragment while it is selected. Both tails stay hidden until the complete replies arrive.

Keep the browser socket open and hold its state response across an environment stream replacement. Send the tail of the interrupted reply as the first frame of the new generation. Before releasing the response, verify that the first words disappear immediately and the tail never appears. Release the response and send another fragment. It stays hidden until the complete recorded reply arrives. Verify that the next turn streams normally after a live turn end.

Repeat with reply A finishing and reply B starting during the outage. Return A and its turn end in history, then send the tail of B live. Show A once and keep B's tail hidden until the complete recorded B arrives. Verify that streaming resumes after a live turn end or new prompt in that conversation, even when history already supplied the same event.

Reverse the arrival order. Hold a catch-up response containing A and its turn end. Deliver A's turn end live, followed by the first words of B. Release the held response between two fragments of B. Verify that the first words stay visible, the second fragment follows them and the complete recorded B replaces the streaming text exactly once.

## Stage 6. Work in either conversation

Use the same central page and the environment's existing permission, trust and lifecycle checks. Give every [route](../../internal/server/server.go) a place in one Go table at central, naming the corresponding [browser call](../../ui/src/api.ts) where there is one, and check the table against the service's routes in a Go test. Make a new unassigned operation fail that test. The browser suites exercise the calls themselves. No TypeScript parser or generated API. Classify central-only and local-only operations explicitly. Add registration and shutdown only in their stages.

The stage lands in two parts, each with its own review and commit. Stage 6a is central's side: the route table and its test, forwarding actions with the generation, the check before the first write, identities in request and answer bodies, the four lookups as POST, the `stale_view`, `outcome_unknown` and `environment_not_live` codes, and Go tests of the timing cases. Stage 6b is the page: drafts and the delivery warning, the owner generation sent with each action, the model cache per generation, read acknowledgments, containment of an owner's refusal and the browser `commands` suite. Keep drafts in memory in the tab, with no added persistence. Show the uncertainty warning in standalone too, where a lost reply is just as ambiguous. Keep a confirmed refusal distinct from an uncertain delivery.

### Operations on the owning machine

- [Model lookup](../../internal/service/model.go), [session discovery and session preview](../../internal/service/adopt.go) and [path search](../../internal/service/paths.go) can run the checkout's [approved activation](../../internal/service/environment.go). Accept only POST for these four central browser routes. Path search passes on `q` alone, with no exception for any folder or cached listing. In stage 6b, `@` completion in the reply box and the launch dialog uses it, keeps its typing delay and discards a result from an older owner generation. Apply stage 2's session, origin and CSRF checks and the owner generation check below before forwarding the allowed arguments to the existing GET handlers. Standalone keeps its GET routes.
- In central, bind the [model cache and useModels](../../ui/src/models.ts) to the project's owner generation. When it changes, discard only that machine's lists and ignore late results from the old generation. Once the machine is live, let the open conversation request its list as usual. Leave other lists to load on demand.
- Also route project rename and removal, adoption, path lookup, launch and project shell environment operations. Give the [launch dialog](../../ui/src/components/LaunchDialog.tsx) and [naming form](../../ui/src/components/InputPanel.tsx) the types configured on the project's machine. Keep the launch dialog's executable checks, model choices, limits and trust notices with that project. Return resolved environment variable values only to the page that requested them. Keep those values, transcripts and request bodies out of central storage and logs.
- Alongside the history and invocation reads from stage 5, route conversation naming, sibling moves, archive, reactivate, removal, MCP, prompt, answer, interrupt, release, resume, start, model, permission mode and reading position. Translate identities in successful bodies as well as in state. Central checks the form, enrollment and live status of every ID a command names, and that they all name one owner. A project rename forwards only the name. Stars stay local, and central shows none until stage 7. The owner decides whether each exists, and its `not_found` is the answer. Disable controls, shortcuts and already open forms for a stale owner.

### Dispatching a command

- Every action routed to an environment, including the four lookups above and registration and shutdown in later stages, carries the owner's generation from the live view the operator acted on. A view that is not live supplies none, so a form or dialog opened from one has nothing to send with and must be opened again once the machine is live. This matters because a recovery on the same stream keeps the withdrawal's generation, and central could not tell the two views apart by the number. Keep that value with the action or open form. Never fill it in from a newer report at send time. The `Mega-Generation` header carries it as `<run>.<generation>`, so an old command stays stale across a restart of central that reuses the number. Central checks that the owner is live and the generation is present and current when selecting the connection. Bind the request to both that connection and that generation.
- Cancel any wait for a command stream as soon as the environment loses live status, even if QUIC stays connected. Immediately before the first write, check the connection, generation and live status again. Make that check and the decision to begin sending one step under the same lock used to withdraw the environment. Release the lock before network I/O. If withdrawal wins, close any unused stream, refuse the command and refresh the view. Leave the decision to the operator. Once forwarding may have begun, apply the lost-reply rule. The service still checks the command against its own state.
- Before dispatch, use `environment_not_live` when the owner lacks a current report or stream and `stale_view` when the generation check fails. After dispatch, preserve a complete owner response, including its error code and message. For example, [HTTP 502 with `harness_failed`](../../internal/server/server.go) reports a harness failure. [shuttingDown](../../ui/src/api.ts) currently treats `unavailable` as loss of the whole service. Contain an owner's refusal to that owner.
- Use `outcome_unknown` when a command may have been dispatched and either hop lost the owner's reply or delivered it incompletely. This includes a proxy error in place of the reply. No redirect, queue, automatic repeat or fallback owner. Use a fresh [HTTP transport exchange](https://pkg.go.dev/net/http#Transport) per command and disable upstream retry at nginx.

### What the operator sees

- When a fresh live report arrives, render Send and its keyboard shortcut from that report in the open conversation. Keep the draft and any delivery warning. Normal send checks still apply, including the hold while a send is pending. Open confirmation dialogs keep their original generation.
- A state update can remove a [request card](../../ui/src/components/RequestCard.tsx) before the answer's HTTP reply arrives. Keep showing recorded outcomes in [conversation history](../../ui/src/components/EventList.tsx), including an unconfirmed Codex answer. Show any remaining delivery error in the [conversation's existing error display](../../ui/src/components/ConversationView.tsx) so it survives removal of the card.
- Keep a prompt's pending or uncertain delivery status with its [draft](../../ui/src/components/InputPanel.tsx) in the tab, keyed by qualified conversation ID for the current login. Update it even while another conversation is open. On return, hold Send while pending or show the draft with its uncertainty warning naming the intended machine. Identify the failed link only when known. Confirmed acceptance clears only the submitted draft. A late result must never clear a newer edit. Check history and current pending requests after recovery. A prompt recorded before a harness refusal proves only what mega recorded. Keep manual resubmission with the operator.
- Preserve focus, visibility, modal, follow and contiguous-history checks for read acknowledgments. `App.tsx` currently schedules a failed read POST again. For central suppress retries of the lost POST, including effect reruns with the same sequence. Make a fresh decision only from a new confirmed reading position or newly viewed output. Keep standalone behavior intact.

### Checking command delivery

Use the two fixtures with identical local IDs. Count arrivals at each service. Send, launch, move, change a setting, answer, interrupt, read, release and resume on one. Verify the other sees zero changes. Answer locally during an outage. Include a stale form, a denied permission, an unapproved shell change and an already settled request. Run `central`, `requests`, `conversation`, `project`, `environment` and `dialogs`.

For each of the four lookups, verify in the route test that central rejects GET, a different browser origin or a missing CSRF token before contacting the owner. Refused requests reach the owner zero times. A valid POST reaches the intended GET handler once.

In one tab, load the model picker for a conversation on each machine. Restart the second machine's service with different model choices while its conversation stays open. Verify that the picker shows the new list without reloading the tab and the first machine receives no extra lookup.

Reuse the [unconfirmed Codex question](../../checks/requests.mjs). Let the state refresh remove the card before delivering the owner's 502. Verify that the history row shows the `harness_failed` reason. With a fresh request, let the card disappear again and lose the HTTP reply after settlement. Only the lost reply should show `outcome_unknown` in the conversation. Neither answer is sent twice.

Send a prompt to Codex and switch to Claude on the other machine while the reply is pending. Lose the reply after the environment records the prompt. Return to Codex and verify the draft and warning appear together, the prompt arrived once and reconnect never replays it. Drop the browser link separately. Stay in Codex through recovery and verify that Send becomes usable again with the draft and warning intact.

Hold an interrupt from the old view. Disconnect the environment, finish the turn and start another locally. Reconnect before delivering the interrupt to central. Check that the new turn continues, no interrupt reaches the environment and the tab refreshes without resubmitting.

Repeat the interrupt test with central paused after it accepts the generation. Pause once while waiting for a command stream and in a separate run just before the first write. Drop and restore only the event subscription on the same QUIC connection. Verify that withdrawal cancels the wait, the old request writes no bytes in either case and the new turn continues.

Keep a confirmation dialog open across recovery. Deliver a new frame before the matching report and verify that the old confirmation cannot act. Reverse the order by delivering the new report ahead of a queued old frame. Verify that the tab ignores the frame. In both cases the operator must reopen the dialog from the fresh report to confirm. Then fail a state read on a healthy stream, open a dialog from the last-known view and let the retry succeed in the same generation. Verify that this dialog cannot act either.

### Drafts across a browser disconnect

Repeat the stage 2 check in `central` with a draft open. Disconnect that tab, sign out in the other and restore contact. The first tab must clear the conversation and draft and stop reconnecting on confirmation. Repeat with expiry during the outage.

Sign out and back in as the same operator in the second tab before restoring the first tab's connection. Verify that the first tab starts fresh and reopening the same conversation shows no old draft. Type a new draft and restart central with the login still valid. Stall the first status response halfway through until the fetch times out. Verify that the retry finds the same session and the new draft survives reconnect.

Hold a successful session-status response for the disconnected tab. Sign out and back in from the other tab, then release the old response. The new socket identifies the replacement login. Verify that the old page clears its draft and closes that socket before it reads state, fetches history or applies an event. Reopen the conversation under the new login and check that the draft is empty.

## Stage 7. Arrange and register projects centrally

Own named workspaces and All projects stars in the central document. Use the existing [workspace model and rules](../../internal/service/workspaces.go) with qualified project IDs. Factor out pure list edits and name checks where shared. Leave persistence with each owner. Central validates a membership against its own known projects and edits one member at a time under the writer. Keep creation order, per-membership stars and outside-activity choices. Broadcast changes to every central tab.

- Route `/api/workspaces` and all its member operations to central. Send an All projects star to a central star operation. Today's project PATCH can change both name and star. Keep the central rename path limited to the name and never send a central star to the environment. Preserve standalone's combined behavior.
- Add a live environment picker to registration. Bind the folder path, checkout and pending responses to that choice. Clear the old selection on a switch. Submit to the chosen machine without `workspace_id`. Today's [local create](../../internal/server/projects.go) accepts it for a single local write. Never forward a central workspace ID.
- On confirmed creation, qualify the returned project ID and request a refresh from its owner. If a read is already in flight, use stage 4's single follow-up read. Wait outside the writer for a read started after the creation reply. Add the project to the named workspace only if the resulting report is current and includes that ID. If the refresh fails or cannot confirm the project, report the registration separately and leave the membership unset.
- If registration succeeded and membership failed, use the [message that matches what the operator can see](central-application.md#registering-a-project). Direct the operator to All projects if the project is visible. Otherwise explain that it will appear when the environment reports it. On an uncertain registration, refresh before suggesting another action. Never delete a checkout or repeat registration to repair a membership. Keep each step's outcome distinct even when the workspace disappeared meanwhile.
- Remove references on confirmed removal, including removal learned through a complete current report, and on revocation. A failed read, offline machine or empty cache at startup cannot prune workspace data. Recheck the current enrollment and report when applying a cleanup so an older report cannot remove a later addition.

**Prove it.** Use identically named local and central workspaces. Star the same checkout differently in each. Vary membership in two tabs. Switch hosts during a folder read. In separate runs, fail the membership step with the project already visible, fail the refresh before it appears and lose the registration reply. Check the message in each case. Remove a project locally and verify central drops its memberships. Restart central while one machine is absent, then restore it. Verify memberships and stars survive absence and disappear on revocation. Reenroll under the same name and verify old links cannot act. Run `central`, `workspaces`, `switcher`, `project` and `firstrun`.

Hold a report from before registration until the create reply arrives. Release it without the new project. Verify that central waits for one follow-up read containing the project, adds it to the workspace once and keeps the membership when cleanup from the older report runs late. Exercise both orders of the state-change notice and the create reply.

## Stage 8. Stop one service from central

On **Environments**, let the operator arm, cancel or confirm shutdown for one machine. Use the owner's existing [idle gate](../../internal/service/shutdown.go). Name the target at each press. Show blockers inside the current workspace and the count outside it, restricted to that machine. Show readiness and hold new work on that machine across all workspaces. Keep central itself and the other environments available.

1. Scope [gate.ts](../../ui/src/gate.ts), the confirmation and notifications to the enrollment, current owner generation and gate's `armed_at`. Alongside the generation check in stage 6, require the final remote request to carry the exact `armed_at` the operator confirmed. Forward it unchanged. Under the same service lock that checks the gate and idle state, refuse a missing or mismatched timestamp before accepting shutdown. Refresh the view on refusal. Keep the existing local and tray paths. Local arm and cancel remain visible centrally and vice versa.
2. When central sends the final shutdown request, pause new commands and refreshes for that machine. Keep listening on the original stream. A read already in flight can return `unavailable` before central receives the final frame or even the HTTP acceptance. That read cannot replace the stream, restore command access or decide the outcome. If the service refuses shutdown, refresh state before allowing commands again.
3. In both serve and daemon, keep the link alive while [instance.stop](../../cmd/mega/startup.go) allows up to 30 seconds for runtime release. When [Service.Close](../../internal/service/recovery.go) publishes `shutdown_finished`, start the existing 10-second shutdown timeout for draining the HTTP reply and final stream frame. Have central acknowledge receipt on the link after observing the end of the stream and collecting any outstanding shutdown reply. Stop redial before releasing the instance lock. A disconnected central must never prevent local exit.
4. Central holds the tab's HTTP request open until the service accepts shutdown and central sees `shutdown_finished` followed by the end of the original stream. The acceptance reply can arrive before or after the stream ends. Allow `releaseTimeout + shutdownTimeout` (40 seconds) from dispatch. On link loss or timeout without that evidence, return `outcome_unknown` and resume ordinary recovery.
5. Return the confirmed result on that same HTTP request. The tab uses the reply even if a newer offline report arrived first. A lost reply follows stage 6. Keep the shared browser socket open for ordinary state updates. Starting the service again uses its saved enrollment.

**Prove it.** Put a blocker outside the workspace. Cancel from the other page. Race the final check with new work. Exercise both orders of acceptance and completion, a lost last frame, an unresponsive central and a later incarnation of the service. Verify the other machine remains usable through central during shutdown and locally during a central restart. Cover the shared stop path for serve and daemon. Run `central` and `shutdown`.

Hold the final confirmation after central dispatches it. Cancel and rearm locally on the same stream while every agent remains idle. Deliver the old confirmation. The service must refuse it and leave the new gate armed.

With an idle runtime still running, hold a state request until the service closes its logs. Let the runtime take 15 seconds on the test clock to exit. Check that central is still waiting at 10 seconds. Deliver the resulting `unavailable` response before the queued `shutdown_finished` frame. Verify that central refuses further commands and keeps the original subscription until it ends. Deliver the new offline report to the tab ahead of the confirmed HTTP reply. The tab must show confirmation when the reply arrives.

## Stage 9. Rehearse the installation

Give the operator one path through [README](../../README.md) and the operator reference. Include the two process roles, config and data locations, CLI setup and reset, a working nginx example for browser HTTPS and WebSocket upgrades, idle timeouts longer than the heartbeat, request retry policy, and the separately reachable UDP endpoint. Show a first enrollment, a second, version mismatch, revocation and recovery from a lost enrollment. Show replacing central's certificate files and restarting central. Keep certificate issuance outside mega.

### Browser traffic through nginx

Keep prompt and history bodies out of nginx temporary files. Leave access logging to the operator. In the example's API location, disable upstream retries as in stage 6 and stream [requests](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_request_buffering) and [responses](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_buffering) as they arrive. Use HTTP/1.1 upstream to cover chunked requests. Allow [five minutes between upstream reads](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_read_timeout) so a launch has time for both harness startup and the opening prompt.

```nginx
proxy_http_version 1.1;
proxy_next_upstream off;
proxy_read_timeout 5m;
proxy_request_buffering off;
proxy_buffering off;
```

### The two-machine rehearsal

Start with one scratch build, a disposable nginx serving HTTPS with the documented configuration, central, two environment instances and their local pages. Use actual CLI setup, browser enrollment tokens and fresh fakes. Run the opening circuit. Rotate the test certificate to another valid leaf, restart central with one environment absent, and bring both back. Confirm the browser session, workspace choices and running work survive. Use the stage 3 test peer to check a mismatched protocol on one machine while the other still works. Record what the test actually exercised, including any skipped manual installation checks.

Point nginx's client body and proxy temporary directories into the fixture. Monitor file creation there throughout both transfers, including files removed before the request finishes. Send a synthetic prompt larger than the [client body buffer](https://nginx.org/en/docs/http/ngx_http_core_module.html#client_body_buffer_size) but within [mega's request limit](../../internal/server/server.go). Read a history larger than the proxy buffers slowly. Verify that both transfers complete and neither creates a temporary body file.

Run stage 5's **Show all** cancellation test again through this nginx fixture. Switching conversations must stop the download all the way back to the environment writer while the new conversation continues receiving events on the original subscription.

### Upgrading either side first

In stage 9, add the rerunnable upgrade check to [checks](../../checks/README.md) and record the following rule alongside the pre-tag instructions in [AGENTS.md](../../AGENTS.md). Before tagging a release that speaks a previously shipped protocol version, run the fixture in both directions against the first release that spoke that version. For the first release of a protocol, record the check as pending until there is a second build to pair with it.

Start each run with both ends on that first release and an enrolled environment. Upgrade only one installation to the release candidate, keeping its data. Require automatic reconnection without reenrollment in both runs.

1. **Central first.** Open a conversation in central. Stop central and have the fake harness finish a reply on the still-running environment. Start the new central. Verify fresh runtime state and the missed reply appearing exactly once.
2. **Environment first.** Leave the older central running and restart the environment on the new build.

After reconnection, run the same check in both configurations. Send a prompt from central that makes the fake harness ask for permission. Answer the request from **Needs you**. Verify that the harness receives the prompt and the answer once each, the request leaves the list and the completed reply appears once.

Record both build IDs, the shared protocol version and the result in each direction in the day's journal.

### Returning to standalone

Load an existing-format disposable registry and logs before enrollment and after going back to standalone. Compare the local projects, workspaces, reading positions and histories, allowing only the actions actually performed. Revoke at central and start the local binary without the enrollment file. Earlier local builds ignore the separate file. No conversion, log rewrite or central-to-local export is needed. Treat central data as private. Document which settings are lost if the operator deliberately starts a fresh central installation.

### Handoff

Run `make test`, the full `make checks` and the targeted race tests. Follow the repository's `make e2e` triggers. Review the [specification](central-application.md) against the working circuit and close any gaps in the current docs. Record the gate results and any remaining limits. Hand the installation instructions to Michael for the HQ rollout. The work order does not deploy to HQ.
