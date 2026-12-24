# Watching the constellation work

Design for [Environments](roadmap/environment-page-sparklines-and-monitoring.md). Michael chose the adaptive grid, a page per machine, plan readings on the grid, glyphs for the controls and the conversation as the unit of work. The [sketch](../../work/mega-environment-grid.html) uses fictional conversations in all projects. The [work order](environment-activity-work-order.md) covers the sampler and the two pages.

## What a busy afternoon looks like

Leave Environments open beside a conversation. After a few days Michael should recognize the shape of a busy afternoon and see when most of the work has landed on one machine. He can learn that shape because the same amount of work looks the same from one machine to another, even when the agents come from different harnesses.

Six agents run builds. The blue trace stands six conversations high even during a minute of silence. As the builds finish, tool results and replies leave marks in a stronger blue. Five agents ask for approval. The blue falls to one and a separate mark in mega's waiting colour picks up the other five. When Michael goes back to answer them the traces keep moving at central. He can come back and see the work they did while he was away.

One agent can stream hundreds of pieces of an answer or run half a dozen background jobs. It still occupies one place. A turn in flight or known background work counts as working. The stronger blue marks when central sees text, an assistant message, a tool call or its result. Harnesses report at different times. A long build can stay quiet until the call and its result arrive together at the end.

An open request takes precedence, as it does on a conversation's own activity line. An idle runtime, old unread output and an agent whose supervision was lost give no evidence of work. These readings have no effect on attention, the shutdown gate or what the operator can do.

Open a large file in Ranger while all the conversations on the machine are idle. The link trace rises on its own. Central's usual reads and heartbeats can show up here too. Read the rates in each direction from central's end, alongside the estimated round-trip time. The link is between the environment and central. The page's own connection to central still has its place in the heading.

## Environments

Keep the navigator. Give the team the full width of the main pane, then draw each enrollment in order underneath. Keep the long traces with two machines and fit a grid to the available width as more join. A busy machine stays put. Every trace covers the same five minutes, newest at the right. Point at one and a fine line marks the same instant on the others.

Give all machines the same vertical scale for each measure. Keep it steady through a quiet spell. Leave the team room for the sum. Put the current counts in words alongside each name, and say how many machines are live beside the team total. A machine lost in the middle of a build leaves a gap from the loss until central sees it again. Keep what was seen before the gap. A quiet live machine has a baseline. A break in central's own observation has no baseline at all.

Show plan usage under the link. Keep the window's name, percentage and [existing pace mark](../current/mega.md#the-ui) together. Two machines can give different readings for the same subscription. Keep each with the machine that reported it. Show when a figure has expired and distinguish a machine with no reports from one reporting zero. Keep the full reading, including the report time, on the machine's page.

The grid still offers Add environment and Sign out. A machine's standing, protocol trouble, armed shutdown or outcome stays visible here. Keep the existing empty page when there are no enrollments.

## One machine

The machine has its own address. Open it from the grid, in a second tab or from a bookmark. Its name can change without breaking the link. Move between machines with the chevrons or arrow keys. One Back from a tour that started on the grid returns to the grid.

Read down the page from the machine's activity to its conversations, link, full plan readings and version information. A conversation that went quiet or finished stays in view while there is still something to see in its trace. Open it by its name. Only opening and seeing the conversation itself can mark it read.

Use mega's pencil beside the name, start or restart beside Ranger's status and power and revoke beside the Environment heading. Name each action in its tooltip and accessible label. Keep the warning to save Ranger edits. Keep the words on the final confirmations. A shutdown waits, names its blockers and is confirmed or cancelled here. Leave the page and come back to the same shutdown. A revoked machine's old bookmark leads to an unavailable notice and a way back to Environments.

## One machine in two tabs

Six conversations are working on fortyfive. Two belong to the tab's workspace. The other four include a project Michael wants to keep out of sight during a demonstration.

| Tab | Contribution to the team and machine traces | Detail on fortyfive |
| --- | --- | --- |
| All projects | Six working | All six by name |
| Show activity outside this workspace on | Six working | Two by name and four together under “Outside this workspace” |
| Show activity outside this workspace off | Two working | Only the two by name |

The same rule covers waiting and the stronger blue of output. With outside activity off, label the conversation readings with the workspace name. Apply the current choice and project membership to the entire window. A project shared with another workspace counts once. A tab can change its view immediately without waiting for history to fill again.

Keep every enrolled machine in place. Link traffic, round-trip time and plan readings belong to the whole machine. For instance the link may be busy carrying a file for another project while the visible conversations are quiet. Keep the [shutdown list](../current/mega.md#centrals-page) as it is. Every agent on the machine has to be idle before it can stop, and blockers outside the workspace are counted without names.

## Seam census

| Boundary | Decision and reason |
| --- | --- |
| Machine and central | The machine owns its state. Central samples only what already reaches it and measures the connection it holds. Work during a break stays unknown. |
| Observation and transport | Keep a small history in central's memory. A page reads it through central's signed-in API. Opening more tabs adds no sampling and asks nothing more of the machines for the traces. |
| Observation and rendering | Central classifies each conversation once. The page applies the tab's workspace before counting and drawing. The normal state still supplies names, controls, limits and live standing. |
| Failure and recovery | A failed activity read affects the traces alone. A machine or central going away follows mega's existing last-known rules. A late graph can never make a machine live. |

## Deferred (and Why)

Persistent metrics might become useful once Michael has watched real work for a while. For now a restart of central starts the history empty. No files, backfill or export. Longer views can wait until a question needs one. [Reconciling limits across accounts](roadmap/plan-limits-across-accounts-and-environments.md) needs account identity. [Ephemeral environments](roadmap/sandboxed-ephemeral-environments.md) inform the density of the grid and keep their own lifecycle work. No score for productivity or balance. Michael is learning to read the instrument.
