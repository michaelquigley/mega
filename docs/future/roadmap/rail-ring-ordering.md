---
title: "(rail) ring ordering"
state: evaluating
created: 2026-12-15
tags: [enhancement]
---

i feel like the ring splits need to read left-to-right matching the top-to-bottom ordering of the conversations.

it currently reads backwards.

## Decision, 2026-12-15

Two things put a ring out of step with its list, and both change. The [sketch](../../../work/mega-rail-rings.html) draws them, and `checks/design/rail-rings.mjs` checks the sketch.

**Which way it reads.** A ring starts at the top and runs clockwise, so the first conversation's segment is on the right. Michael saw two ways of putting it on the left, A and B in the sketch, and asked for the two together: where A starts, and B's direction over the top. That is C in the sketch. The first segment is the one just left of the top, ending there, and the rest follow clockwise. So the first two conversations sit either side of the top, left then right, and the rest run down the right side and back up the left. The gaps stay where they are, so no ring changes shape. Two segments are left and right. Three are left, right and bottom. Michael saw C drawn and confirmed it.

**Which list it follows.** The ring and its pop-out match. A ring takes its segments in the order of the pop-out's rows, top to bottom: the conversations with no working context first, then each working context's, as the tree groups them. Today it takes them in the project's stored order, which differs once a project has working contexts. A conversation under two working contexts keeps one segment, at its first row. A conversation at rest still has no segment. The ring and the pop-out read one order from one place, so they cannot drift apart again.

The guide's ring paragraph and `checks/rail.mjs` both say "in the project's order of conversations", and change with the build.

## Built, 2026-12-15

Built in `827ba37` with [conversation/ring indicator](conversationring-indicator.md), as one batch on the rail. A ring takes its segments from the grouped list its pop-out shows, and its first segment ends at the top with the rest clockwise. The [rail suite](../../../checks/rail.mjs) checks two segments as left and right, three as left, right and bottom, and a project with working contexts whose ring follows its rows as grouped, with a conversation on two contexts at its first row. The guide's ring paragraph says the same.

To judge in use: whether a ring now reads as its list does, on a project with working contexts and on one with five or more segments. Every check ran in Chromium, so LibreWolf is still to see.
