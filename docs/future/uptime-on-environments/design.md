# Uptime on Environments

Michael shuts down mega on fortyfive from central. A moment later fortyfive is live again, on the same build. Did systemd bring up a fresh mega, or did central just lose sight of it for a few seconds?

With **mega up 3d 6h** and **link up 12s**, he knows the service kept running. With **mega up 14s** and **link up 12s**, he can see the new service connected almost as soon as it started. The build tells him which version he got. The two durations tell him what came back.

## Where to look

Keep the readings in the quiet type already used for status. On the [grid](../../current/mega.md#the-environments-pages), show **central up 4d 7h** once above the machines. Put each mega's uptime by its name and the link's alongside its traffic. A look down the grid should be enough to spot every link coming back at about the same time after a central restart.

On a machine's page repeat mega's uptime in Environment and the link's beside its traffic. Put Ranger's uptime beside the build the running Ranger announced. Leave the controls where they are. Workspace selection changes none of these readings.

## What starts over

| What happened | What starts counting again |
| --- | --- |
| Reload the tab or open another one | Nothing |
| A report fails, then recovers on the same connection | Nothing |
| The machine connects again while both services keep running | Its link |
| Restart Ranger, even on the same build | That Ranger |
| Restart one environment service | Its mega, its link and the Ranger it launches, if any |
| Restart central | Central and every link as it returns |

Use the same refresh as activity. These are approximate durations. Keep a reading off the page when its source is unavailable or stale. The existing status and last-known traces still explain what happened. A fresh reading can return without starting over. If an older mega reports no uptime, its link still has one.

## Leaving the page open

One operator can watch the same machine in several tabs. Each machine runs its own Ranger when enabled. Only that mega starts or replaces the process. Its version and its regular report can reach the page in either order.

On a restart, mega can be answering while Ranger still waits for the first list of projects. The version can say idle even though the next report shows a running Ranger. Read the version once more when that happens so the operator sees the build and uptime without reopening the page. Keep the usual **Try again** if the read fails.

An age is a reading for the operator. No action depends on it. Briefly missing a figure while the two answers catch up costs little. If a different tab replaces Ranger, reopening the machine page gets a fresh version. Leave cross-tab coordination out.

## Seam census

| Boundary | Call and reason |
| --- | --- |
| Environment and central | Each service measures its own lifetime. The mega that launches Ranger knows when it started. Central knows when it accepted the machine's connection. No two computers need to agree on the time of day. |
| Connection and activity | Measure the life of the actual connection. An event stream can reopen on it and a quiet link can carry almost nothing. Neither says when the link began. |
| Reporting and display | Carry elapsed time on existing reads. Keep the words and rounding in the page. Watching the grid adds no requests to the machines. The machine page can catch up with Ranger's launch through its usual version read. |
| Version and activity | Show Ranger's uptime only when the running process in the version row agrees with the report. An old reading must never make a replacement look days old. A missing duration has no effect on actions or standing. |

## Deferred (and Why)

Michael cares about the components and links. Host uptime tells him little about either. The same readings should work when he runs mega from a shell. Leave systemd, host metrics and harness sessions out. A history of outages would need a record of earlier runs. This question takes only the current one. Leave the standalone version dialog and exact wall-clock start times alone.
