---
title: environment page sparklines and monitoring
state: building
created: 2026-12-24
---

it would be really nice if the environment page contained activity sparklines and/or monitoring/metering for the activity both in conversations as well as across the environment links.

## An instrument for the constellation

Michael wants to learn what a busy afternoon looks like. Six agents working quietly while their builds run, six exploring their checkouts and five waiting for him to answer should each have a recognizable shape. He should be able to see when most of the work has landed on one machine. The traffic on the links is interesting in its own right. A large read from one machine can move a lot of bytes while every agent there is idle.

## The adaptive grid, settled 2026-12-24

Give the whole team the width of the page. Underneath it, lay out the environments in a grid. Keep the long traces when there are just two machines. Make room for four or five soon and for many more as [ephemeral environments](sandboxed-ephemeral-environments.md) come along. Fit the columns to the room the navigator leaves. Keep machines in enrollment order so Michael can learn where to look as they get busy and go quiet.

The [sketch](../../../work/mega-environment-grid.html) shows 2, 5, 12 and 24 machines. Michael chose the adaptive grid after comparing it with compact rows. [Its browser check](../../../checks/design/environment-grid.mjs) exercises the grid at four widths, the shared time marker, the plan readings and the trip to a machine and back.

## A page for one environment, settled 2026-12-24

Each machine on the grid is a link. Open it in place, in a second tab or from a bookmark. Keep mega's navigator alongside. Give the machine its own address, `#/environments/{id}`, so renaming it leaves the address alone. Show its activity, the conversations behind it, its link, full plan limits, version information and controls here. Keep the shutdown visible on the grid while it waits. After stepping through several machines with the arrows, Back from the last should still return to the grid in one step.

Use [mega's glyphs](../../../ui/src/components/Icon.tsx) wherever possible on this page. Put the pencil by the machine's name and the play or refresh glyph beside Ranger's status. Keep power and revoke together in the Environment section, away from the chevrons that move between machines. Give each glyph the action's name as both tooltip and accessible label. Keep the warning to save Ranger edits and the words that explain what a shutdown or revocation will do.

## Plan limits on the grid

Michael checks limits often. Show the percentage used and the existing elapsed mark under each machine's link trace. The full reading, including the time left, reset and report time, is on the machine's page. Compare with and without the meters in the sketch. The switch belongs to the comparison.

Each machine shows the last report it heard. If fortyfive reports 41% and twentytwo reports 73%, keep both with their sources. Knowing when two reports describe the same plan is a [separate question](plan-limits-across-accounts-and-environments.md).

## Count conversations, settled 2026-12-24

Give each conversation at most one place in a sample. A conversation running six background jobs takes the same space as one running a single build. Count it as working while a turn is underway or there is known background work, including after the turn ends. A pending question or approval takes precedence and moves that conversation to the waiting mark. An unread answer alone contributes nothing.

The height of the blue trace counts conversations working. Stronger blue picks out those producing text or making or finishing tool calls. A hundred pieces of streaming text in the same interval count the same as one. A build stays visible in the quieter blue between the call and its result. Leave a gap where central could not see a machine.

## Activity outside the workspace, settled 2026-12-24

Use the workspace's existing **Show activity outside this workspace** setting. Only name conversations in the workspace. With outside activity on, include the others in the totals and group them in one anonymous trace on the machine page. With it off, leave them out of the conversation counts and traces altogether. Keep one history and apply the tab's present choice to the whole window.

Every enrolled machine stays visible, even one with no projects in this workspace. Its link, plan readings and shutdown still cover the machine. A shutdown can wait for work the tab has hidden. Keep the [existing explanation](../../current/mega.md#centrals-page) of what holds it up.

## The first cut

Keep five minutes of observations in memory at central, even while no one is watching. A restart begins with a blank history. Persistent history and metrics are out of scope for this build.

The [design](../environment-activity.md) and [work order](../environment-activity-work-order.md) take this through two stages, first the observations at central, then the grid and the individual machine page.
