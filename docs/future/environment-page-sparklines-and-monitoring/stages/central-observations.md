---
title: What central has observed
status: built
terminus: clean a6d9cbdc9a6f
accepted: 2026-12-24
---

## Stage 1. What central has observed

Give central one clock and a small, bounded history. The first cut holds 150 completed intervals of two seconds. Use central's time of observation throughout. Do not compare clocks on two machines.

### Make one observation

- In [ServeEnvironments](../../../../internal/central/link.go) run one sampler for the life of that listener. Stop and join it on return. Use the ticker only to wake it. Under `environments.mu`, read central's clock to place the observation on the common two-second grid. Take at most one sample per interval. Ignore a second wake in the same interval before touching marks or counters. Tests can advance the same clock directly.
- Keep the history with each [machine](../../../../internal/central/environments.go), so rename keeps it, revoke drops it and a replacement enrollment starts empty.
- In `environments.relay`, after the existing connection check and ID qualification, remember a set of conversation IDs with output since the last tick. A nonempty delta or an assistant, tool use or tool result event counts. Ignore prompts, housekeeping and changes to attention. No message text, tool arguments or raw payload in the set. Never read a log. [Adoption](../../../../internal/service/adopt.go) writes a snapshot without relaying the imported rows.
- At the tick walk the [conversations](../../../../internal/server/conversations.go) in the last accepted live report. Skip archived and unsupervised conversations. A pending request wins, then output seen in the interval, then a turn active or background jobs present at the tick. Leave out the rest. Keep one of waiting, working with output or working quietly per contributing ID. Clear all marks at the tick, including any the report cannot place. Derive totals from those contributions. Counts beside the charts describe the newest sample.
- A brief reply between ticks counts if the report already names the conversation at the tick. A new conversation can finish before its first report and a quiet turn can pass entirely between reports. Accept both misses.
- Read the current connection's `ConnectionStats()` from the pinned quic-go. Subtract the previous byte counters and divide by actual elapsed seconds. Received means into central. Sent means out. The small link trace draws their sum. Use `SmoothedRTT` for the figure. Keep an unknown rate until there are two observations on the same live connection. Do not send probes.
- A missing report, withdrawal or missed tick leaves a gap. Discard unfinished marks and the byte baseline. Leave every interval spanning the break blank. Use the first live observation after the break as the new baseline and plot the next full interval. Advance the window even with no machines live. Preserve earlier samples across a reconnect.
- Keep the snapshot work under `environments.mu` short. Use the existing immutable reports, publish completed samples whole and release the lock before encoding. No network calls under the lock.

### Read it

Add a signed-in, central-only `GET /api/activity` in [Handler](../../../../internal/central/server.go). Return one snapshot for the grid. With `?environment=<id>` return just that enrollment with conversation histories as well. Look it up in central's enrollments, including offline machines. Unknown or revoked is 404. Use the existing JSON writer. Leave the service routes, `/api/state`, the event stream and `link.Version` unchanged.

Carry the central run, interval duration and common end time. Align all series oldest first. Each machine has its ID and link samples of received and sent bytes per second and round-trip time. Return the generation observed at the newest tick for that machine. Leave it absent for a gap. A gap must be distinguishable from a measured zero, including before the first sample.

Keep the qualified project ID from the report alongside each conversation's contribution. Return three counts per project per sample. Each conversation contributes to at most one of working quietly, working with output or waiting. Omit projects with no contributions. Detail adds the sparse per-conversation contributions within each group. Leave names and workspace membership to the existing state. Store no separate aggregate or workspace histories.

### Show it works

Drive the sampler and read path in `internal/central`.

- Try two machines with colliding local IDs, one working silently and one streaming, a hundred deltas and the final message in one interval, approval during background work, an unanswered prompt before turn start and idle unread output. Try a short reply with the conversation's first report arriving just before the tick and again just after. Only the first case counts.
- Roll over a full window. Wake twice in one interval, then skip an interval with output and traffic on a live connection. Check that the extra wake changes nothing and the missed activity stays out of the next sample. Try withdrawal, replacement counters, rename and revoke. Use controlled counters for a measured zero and a real loopback transfer to check direction.
- Check a signed-out read and a browser arriving after the work. A history read must still work when the machine cannot answer anything. Check that the grid response holds no conversation IDs and that neither answer includes a distinctive text or payload planted in the stream.
