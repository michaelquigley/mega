---
title: last pointer within contexts?
state: building
created: 2026-12-11
---

it might be helpful if the "last instructed" pointer was separate within working contexts, rather than the entire project.

## The side tree, agreed 2026-12-11

Each working context in a project has its own last-instructed arrow. The project's conversations with no working context form one group of their own. They stay directly under the project. In each group with at least two active conversations, the conversation with the most recent `instructed_at` gets the arrow. A group of one, or a group where the operator has instructed none, has no arrow.

A conversation on two contexts competes in each. It can carry the arrow under both headings, or under just one. For example, if it leads in both and the operator prompts another conversation that belongs only to the first context, the arrow moves under the first heading and stays where it was under the second.

## The project page

Keep the arrow in the side tree only. The project's flat list has no headings to show which conversations an arrow compares. Remove the existing project-page arrow.

## Implementation handoff

Compute the winners in `ui/src/instructed.ts` from the active workspace conversations before applying the tree filter, as today. A filter can hide an arrow without awarding it to another row. In `Sidebar.tsx`, look up the winner for the project and the row's own group. Have `LastInstructed.tsx` name that group in the tooltip and accessible label and keep the existing time in the service's zone. Remove the marker and its lookup from `ProjectDetail.tsx`. The service supplies the working contexts and `instructed_at` today.

Extend the side or tree browser suite with a project containing two named contexts, a conversation shared between them and two conversations without a context. Prompt the shared conversation, then a conversation in just one context. Check which rows carry the arrow under each heading after both prompts, and that the unheaded pair keeps its own arrow. Filter away a winner and clear the filter. In `checks/side.mjs`, open the project page for a project with a marked tree row, wait for its conversation list to render and check that the list contains no arrow. Retain coverage of singletons, untouched conversations and separate projects. Update the current guide's “Where the operator left off” section in the build.
