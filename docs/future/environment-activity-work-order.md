# Environment activity work order

Build [the design](environment-activity.md) in two stages, both in mega. The [sketch](../../work/mega-environment-grid.html) shows the layout and navigation.

## Stage 1. What central has observed

Give central one clock and a small, bounded history. The first cut holds 150 completed intervals of two seconds. Use central's time of observation throughout. Do not compare clocks on two machines.

### Make one observation

- In [ServeEnvironments](../../internal/central/link.go) run one sampler for the life of that listener. Stop and join it on return. Use the ticker only to wake it. Under `environments.mu`, read central's clock to place the observation on the common two-second grid. Take at most one sample per interval. Ignore a second wake in the same interval before touching marks or counters. Tests can advance the same clock directly.
- Keep the history with each [machine](../../internal/central/environments.go), so rename keeps it, revoke drops it and a replacement enrollment starts empty.
- In `environments.relay`, after the existing connection check and ID qualification, remember a set of conversation IDs with output since the last tick. A nonempty delta or an assistant, tool use or tool result event counts. Ignore prompts, housekeeping and changes to attention. No message text, tool arguments or raw payload in the set. Never read a log. [Adoption](../../internal/service/adopt.go) writes a snapshot without relaying the imported rows.
- At the tick walk the [conversations](../../internal/server/conversations.go) in the last accepted live report. Skip archived and unsupervised conversations. A pending request wins, then output seen in the interval, then a turn active or background jobs present at the tick. Leave out the rest. Keep one of waiting, working with output or working quietly per contributing ID. Clear all marks at the tick, including any the report cannot place. Derive totals from those contributions. Counts beside the charts describe the newest sample.
- A brief reply between ticks counts if the report already names the conversation at the tick. A new conversation can finish before its first report and a quiet turn can pass entirely between reports. Accept both misses.
- Read the current connection's `ConnectionStats()` from the pinned quic-go. Subtract the previous byte counters and divide by actual elapsed seconds. Received means into central. Sent means out. The small link trace draws their sum. Use `SmoothedRTT` for the figure. Keep an unknown rate until there are two observations on the same live connection. Do not send probes.
- A missing report, withdrawal or missed tick leaves a gap. Discard unfinished marks and the byte baseline. Leave every interval spanning the break blank. Use the first live observation after the break as the new baseline and plot the next full interval. Advance the window even with no machines live. Preserve earlier samples across a reconnect.
- Keep the snapshot work under `environments.mu` short. Use the existing immutable reports, publish completed samples whole and release the lock before encoding. No network calls under the lock.

### Read it

Add a signed-in, central-only `GET /api/activity` in [Handler](../../internal/central/server.go). Return one snapshot for the grid. With `?environment=<id>` return just that enrollment with conversation histories as well. Look it up in central's enrollments, including offline machines. Unknown or revoked is 404. Use the existing JSON writer. Leave the service routes, `/api/state`, the event stream and `link.Version` unchanged.

Carry the central run, interval duration and common end time. Align all series oldest first. Each machine has its ID and link samples of received and sent bytes per second and round-trip time. Return the generation observed at the newest tick for that machine. Leave it absent for a gap. A gap must be distinguishable from a measured zero, including before the first sample.

Keep the qualified project ID from the report alongside each conversation's contribution. Return three counts per project per sample. Each conversation contributes to at most one of working quietly, working with output or waiting. Omit projects with no contributions. Detail adds the sparse per-conversation contributions within each group. Leave names and workspace membership to the existing state. Store no separate aggregate or workspace histories.

### Show it works

Drive the sampler and read path in `internal/central`.

- Try two machines with colliding local IDs, one working silently and one streaming, a hundred deltas and the final message in one interval, approval during background work, an unanswered prompt before turn start and idle unread output. Try a short reply with the conversation's first report arriving just before the tick and again just after. Only the first case counts.
- Roll over a full window. Wake twice in one interval, then skip an interval with output and traffic on a live connection. Check that the extra wake changes nothing and the missed activity stays out of the next sample. Try withdrawal, replacement counters, rename and revoke. Use controlled counters for a measured zero and a real loopback transfer to check direction.
- Check a signed-out read and a browser arriving after the work. A history read must still work when the machine cannot answer anything. Check that the grid response holds no conversation IDs and that neither answer includes a distinctive text or payload planted in the stream.

## Stage 2. The grid and the machine page

### Read only while watching

Use [central.ts](../../ui/src/central.ts) and the existing request and timeout helpers. Read once on entering either view and every two seconds while visible and current. Allow one outstanding read. Cancel when hidden, on departure, on change of machine or on loss of central. Resume with a fresh read. Until it answers, show any retained trace as last known and leave current counts and rates blank, even if the same central and machines are still running.

Keep only replies for this view, sign-in and run. Use the existing signed-out handling. On an ordinary failure mark the traces unavailable and try again at the next interval. Leave the controls and normal state alone.

Use [the existing owner](../../ui/src/owners.ts) for standing and action eligibility. Current readings and the team total use the newest completed sample in the reply, provided it belongs to the machine's live generation. This holds on the first reply after resuming too, even when the sample predates the tab becoming visible. Keep the earlier trace through a machine reconnect and leave current readings blank until a sample from the new generation arrives. While central itself is lost freeze the whole display as last known. A new run starts over.

### Draw the instrument

- Add quiet work and work with output for the working count and the full blue height. Draw the part with output in stronger blue. Show waiting separately. One quiet build, one streaming reply and one approval should read “2 working, 1 waiting” with half the blue in the stronger shade.
- Pass the [workspace view](../../ui/src/workspaces.ts) alongside the `shows(projectId)` lookup [App.tsx](../../ui/src/App.tsx) already passes to Environments. Select project groups before summing each sample for a machine and then for the team. All projects includes every group. In a named workspace, include outside groups only with `show_outside` on and combine them anonymously on detail. An unavailable workspace shows no conversation activity. A known live sample with no included work is zero. Leave an all-missing column blank. Recompute on membership or setting changes, including the scales and accessible labels. Leave machine readings and gates alone.
- Keep the existing setting and extend the explanatory note in [Workspaces.tsx](../../ui/src/components/Workspaces.tsx) on central to mention Environments. No new preference, query parameter or change to saved data.
- In [Environments.tsx](../../ui/src/components/Environments.tsx) keep the page header, empty state, enroll and sign-out flows. Replace the rows with links in enrollment order. Use the available pane width in [index.css](../../ui/src/index.css), including when the rail opens. The sketch starts with one column for two machines, up to two through five, then up to four, allowing about 300px per column. Keep the count and palette controls in the sketch alone.
- Use the same trace drawing for grid and detail. Draw discrete samples, with no interpolation or scrolling animation. Align on the returned clock. Start with space for six working conversations per machine and twelve on the team. Grow to fit larger peaks, together for the machine plots, without shrinking as work subsides on the open page. Label the link trace “Link traffic” on both pages, whichever transport carries it. Use a separate common scale for link rates. Keep words for counts, waiting, missing observations and rates. The shared pointer marker is a convenience. No reading or action depends on it.
- Use [limitLine and windowOrder](../../ui/src/limits.ts) for compact meters and reuse the full harness sections from [Limits.tsx](../../ui/src/components/Limits.tsx) on detail. Keep the existing time, expiry and last-known rules. Use the harness list for who reports. No fixed pair of windows. Leave the standalone pop-out alone.

### Open a machine

- In [selection.ts](../../ui/src/selection.ts) use the existing `environments` selection with an empty ID for the grid and an encoded ID for detail, central only. Preserve the workspace query. Use a normal link into detail. Replace the current history entry and notify the existing address listener for previous and next. Leave modified keys, typing, other widgets and confirmations alone. Cover direct loads, an empty central and a missing enrollment in [App.tsx](../../ui/src/App.tsx). Never substitute another machine for a missing ID.
- Key detail by enrollment ID. Match qualified IDs to the latest state. Name only recent contributors in the workspace, once each in report order with the usual project and conversation titles, linked with the existing selection helpers. Omit named rows once removed or archived. Keep their past contributions in the project totals. Visiting either page never fetches transcripts or posts a read.
- Move the existing rename, revoke, arming and `MachineGate` controls to detail. Keep a named summary on the grid for an armed gate or an outstanding result, including the grid link into detail. Reuse the tab's `stops` and existing notifications and guards. Keep the final actions explicit. Return to the grid on successful revoke here.
- Extract the machine version content from [About.tsx](../../ui/src/components/About.tsx). Read the version on entering live detail, on a fresh live view and when that machine's Ranger replacement count changes in `App.tsx`. Only the latest read for that view can update the display. While Ranger reports starting or stopping, repeat the read every two seconds. Stop when Ranger settles, the machine goes offline or the operator leaves the page. Retain last-known information while disconnected.
- Bind Ranger actions to the view that supplied the displayed version. Keep the existing start and restart behavior, including failures. Never repeat the command. On a successful restart or an unknown outcome still call [rangerReplaced](../../ui/src/rangers.ts) for the machine named by the original click, even after leaving detail. Use [IconButton](../../ui/src/components/Icon.tsx) with the named machine for tooltips and accessible labels.

### Show it works

Extend the real checks in [checks](../../checks/README.md). The design check alone exercises a drawing. Keep the existing assertions as controls move.

- `central` and `combined` cover the empty grid, two enrolled machines, limits and version information, a late read, rename and revoke. Reconnect a machine before the next tick. Keep its old work in the trace and out of current totals. Resume a hidden tab after central has sampled a finished build. Delay the first reply and check that current counts stay blank until it arrives, then reflect the completed sample.
- Exercise the grid with many simulated enrollments in both palettes. Open a machine from the grid, move to the next, go Back, reload a deep link, open a conversation and return. Check counts, gaps, zero traffic, plan expiry, no read acknowledgments from observing and no more activity reads after leaving.
- Run the [two-tab example](environment-activity.md#one-machine-in-two-tabs) over the same samples. Give an outside project a distinctive name, output burst and pending request. Check names, links, waiting, scale and counts on both pages with the setting on and off, then change membership. Even a machine with no member projects stays visible. Check the same link readings, limits and shutdown blocker counts in both tabs.
- `stopping` covers arming, leaving, returning, cancelling, confirming and losing the answer. `ranger` and the separate [pane check](../../checks/ranger/pane.mjs) exercise version and restart through the new page, including the reminder and stale views. Leave and return during a delayed restart. Check that the page picks up the running Ranger and stops rereading the version after a single restart command. Also return to an open pane before the restart reply arrives. Only the restarted machine's panes should be discarded.
- Run the ordinary suites together with `make checks SUITE="central combined workspaces stopping ranger upgrade"`. Run the pane check with its real Ranger fixture.
- Update the current design, guide, checks index and Unreleased entry with the built change. In the guide explain that today's link rates include QUIC traffic and retransmissions and exclude UDP and IP headers. No adapter, registry, log or enrollment conversion is involved.

For each stage follow [AGENTS.md](../../AGENTS.md) for disposable builds, `make test`, Terminus, the journal and Michael's commit. Keep the two stages independently reviewable.
