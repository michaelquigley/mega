---
title: conversation/ring indicator
state: evaluating
created: 2026-12-15
tags: [enhancement]
---

when i have a conversation open it would be nice if there were some kind of an "active" indicator on the ring, indicating which ring the conversation belongs to.

## Decision, 2026-12-15

The ring of the project you are in has the selection's fill. That is while one of its conversations is open, as the conversation's row has the fill in the tree and in the pop-out, and while the project's own page is open with no conversation, as the project's row has it in the tree. Michael chose the fill to start with, from the four ways in the [sketch](../../../work/mega-rail-rings.html), and asked for the project's page to count. Archived conversations fill nothing: they are outside the side panel and the rail, and the tree marks nothing while one is open.

The ruling of 2026-12-12 stands: a ring whose pop-out is open has the same fill. So two rings are filled while another project's pop-out is open, and opening the pop-out of the project you are in changes nothing on its ring. If that reads badly in use, the sketch's bar at the rail's edge says where you are and leaves the fill to the pop-out.

The mark is the ring's, never a segment's, since a conversation at rest has no segment. A project with no ring on the rail has nothing to mark.

The guide says a ring has the fill while its pop-out is open, and changes with the build.

## Built, 2026-12-15

Built in `827ba37` with [(rail) ring ordering](rail-ring-ordering.md), as one batch on the rail. The rail fills the ring of the project the tree would mark something in: an active conversation's row, or the project's own page. The [switcher suite](../../../checks/switcher.mjs) checks the fill for an open conversation, for a project's page, around an idle dot, with another project's pop-out open and with its own, and that nothing is filled with an archived conversation open or with nothing open. The filled ring also has `aria-current`, as a selected row does.

To judge in use: whether two rings filled at once reads clearly while another project's pop-out is open. If it does not, the bar in the sketch is the next thing to try. Every check ran in Chromium, so LibreWolf is still to see.
