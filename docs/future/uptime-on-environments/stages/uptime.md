---
title: Uptime on Environments
status: built
terminus: not_clean 03131b368980
accepted: 2026-12-25
---

# Stage 1. Uptime on Environments

Read the [design](../design.md) and [plan](../plan.md). Extend the existing reports and activity read. No new route, polling loop, persisted field or change to `link.Version`.

## Try the readings on the page first

Start in the simulated half of [activity.mjs](../../../../checks/activity.mjs). Use the field names below in its made-up answers and supply a running Ranger in the machine's version. Try the labels in the real components before wiring up Go. Keep this case in the suite.

On a narrow machine page, hold the rest of the page still and switch between long ages and missing ages. A wrapping link line can shift everything below it. The Ranger build can wrap just above Restart. Check that the shutdown, revoke and Restart Ranger buttons stay put. Leave enough space for the labels where they would push a button out from under the pointer.

## What the environment knows

Use Go's monotonic time for elapsed durations. On the wire use optional, nonnegative integer milliseconds. Preserve a measured zero with a pointer and `dd:",+omitempty"`. Missing means unknown.

1. Remember the start of this environment server in [server.New](../../../../internal/server/server.go), shared by serve and daemon. In [getState](../../../../internal/server/projects.go), add `uptime_millis` to `StateView`. Measure at the end of the read, after taking Ranger's status. A reconnect keeps this server.
2. In [ranger.Manager.startLocked](../../../../internal/ranger/ranger.go), take the time just after a successful `cmd.Start`. Carry it in the running `Status` when that very process announces its build. Keep the Go time private to the program with `dd:"-"`. The existing status replacements clear it when Ranger leaves running. No change to Ranger itself.
3. Include `ranger_start_millis` in both the state report and the machine's [versionView](../../../../internal/server/about.go) only for a running Ranger with a known start. This is the elapsed time from that mega's server start to Ranger's launch. Compute it in one helper from the status each handler obtained. In the version answer use the same status copy that supplies the build. The offset stays fixed for that launch, even across a link change. No PID, private address or wall time travels with it.

Use the existing `dd` bindings. [readReport](../../../../internal/central/follow.go) already accepts additive fields. An older central can ignore them, and a newer central with an older machine still measures the link. Leave the opening exchange and stream alone.

## What central knows

- In [environments.attach](../../../../internal/central/environments.go), remember `e.now()` each time central accepts an authenticated connection, including one that replaces another. Clear it on the matching detach. Preserve it through `withdraw`, a failed report, reopening the stream on that connection and a missed sample.
- At `reported`, keep the monotonic part of `m.reportedAt` by storing `e.now()`. Move the existing UTC conversion to the [state view](../../../../internal/central/state.go) where that timestamp goes to the browser. Use only the accepted report, so a late answer from a discarded connection changes nothing.
- In [environments.activity](../../../../internal/central/activity.go), take one `now` under the existing lock. Give the activity answer `uptime_millis` from `now.Sub(e.began)`, the start of central's environment listener. Take each machine's current readings with its samples under the same lock. Finish laying out the series and encoding outside it.
- For a live machine with a current connection and a latest sample in its live generation, add `link.uptime_millis` from the attachment time. If the report gives mega's `uptime_millis`, add the milliseconds since central accepted it and return that as the machine's `uptime_millis`. This keeps a quiet machine advancing between heartbeats. Accept ordinary delivery delay and the correction on a fresh report. In the single-machine answer pass on `ranger_start_millis` too when known. Keep these figures out of the 150 history slots. Leave the existing generation and gap rules intact.

## What the page shows

- Extend the optional fields in [observations.ts](../../../../ui/src/observations.ts) and `MachineAbout` in [types.ts](../../../../ui/src/types.ts). Use the successful activity reads already made every two seconds. Render central's figure on the [grid](../../../../ui/src/components/Environments.tsx) with a current answer for this run. Keep the empty page free of activity requests and uptime labels. Hide the figures when watching stops, the page is stale or a read fails. For a machine use the existing `isCurrent` check on both pages. Wait through a gap for the next full sample.
- Use one compact formatter. Reuse [shortElapsed](../../../../ui/src/clock.ts) below a day, then show whole days and remaining hours. Use visible labels such as “mega up 18s” and “link up 2d 3h”. Keep the figures out of live regions. Allow wrapping at narrow widths, including in [LinkRates](../../../../ui/src/components/Machine.tsx). Keep controls, machine names and the meaning of the status dot intact.
- On the grid put mega's age alongside the name. In `MachineBody` show it in the Environment section.
- Pass the current readings to [MachineVersion](../../../../ui/src/components/About.tsx). When the version is current, Ranger is running and both offsets are present and equal, show mega's elapsed milliseconds minus that offset beside the Ranger build. Omit a negative result. Hide the age while a command is pending or the version is last known. A restart can return a new version before the next regular state report. Wait for agreement. A restart in another tab can leave the age absent until the version is read again.
- If a current version says Ranger is idle and current activity for the same view supplies a Ranger start offset, use the existing `refresh` once. Check whenever either answer arrives. Remember the last view and offset tried in `MachineVersion` before asking. Repeated samples, a gap or another idle answer for that launch must not keep asking. Leave the existing reads while starting or stopping, manual retry on failure, command handling and standalone dialog alone.

## Prove the distinctions

- In the Ranger and server Go tests cover a second launch of the same build, a running status that becomes failed or stopped, the matching offsets in state and version, zero and missing fields. Check the actual JSON and a round trip through the bindings.
- Use [newWatching](../../../../internal/central/activity_test.go) to advance through a quiet interval and a failed report that recovers on the same link. Reopen the event stream on that connection too. After each gap the link still counts from the original attachment. Replace the connection with the same mega still running. Only link age resets. Replace it again with a freshly restarted mega. Both ages reset. Check both activity shapes, including a machine with no uptime fields, zero age and a gap. Check that the report time on the ordinary state remains UTC.
- Extend the activity suite and [ranger.mjs](../../../../checks/ranger.mjs). Try a restart on the same build, an old machine, a new central run, and Ranger replaced on the same build with the version and activity answers arriving in either order. Exercise the day boundary and the existing narrow layouts. Fail an activity read and recover while the machine stays live. The ages should disappear and return without disturbing the controls.
- Leave a machine page open. Let its first version say idle and then report a running Ranger through activity with no command or change of view. Check for one extra version read and the new build and age. Hold the answer at idle in a second case and let several polls pass. Check that there is no loop. Keep the empty grid free of activity reads. Update [suite coverage](../../../../checks/README.md).
- Run `make test` and the activity, ranger, combined and central browser suites on the same disposable build. Run [upgrade](../../../../checks/upgrade.mjs) with `MEGA_UPGRADE_FROM` pointing at the saved pre-change binary for both directions. In the central-first case, after the conversation checks, load the new central's grid afresh. Assert a link age once samples arrive. Expect a mega age only if the machine's own state includes `uptime_millis`, so the check also works when pairing the build with itself. The reverse run already checks that the older central accepts the new machine's reports.
- Update [design.md](../../../current/design.md), [mega.md](../../../current/mega.md) including the activity response, and [CHANGELOG.md](../../../../CHANGELOG.md). Run `unfurl -i` on edited Markdown, check Ranger, review the working tree with Terminus and record the result as the [plan](../plan.md) describes.
