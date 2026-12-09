---
title: group the side panel by working context
state: horizon
created: 2026-12-08
tags: [feature]
---

A way of looking at a project's conversations gathered under the pieces of work they are on, in place of the one flat list.

Captured by the planning agent from `conversation-metadata`, where it is named as later work, so that it outlives that card.

## what Michael said

On putting conversations under a level named for their work, 2026-12-05: "when we want to deal with `hand-off-between-conversations`, that kind of grouping might be helpful. it might also be a limitation if we want to be able to form collaborations between agents as separate organizational scheme on top of the agents list. it might also be that those collaborations are ephemeral."

## the thinking so far

- **It is a view, and nothing stored.** A conversation holds its working contexts; grouping reads them. It can be turned off, and the flat list is still there.
- **A conversation with several contexts shows under each,** as a label does and a folder cannot. A planning conversation kept across pieces of work belongs in every group it has worked on, which is why a tree that stores the grouping does not hold.
- **Most groups would hold one row.** A project has three to five conversations, and an implementer has one context. The filter already answers "show me everything on this piece of work", by typing its name.
- **It is the spec's provisional work group.** What the spec said of it is below, under "from the spec".

## open

- Whether it is wanted once the filter has been used for a while.
- Where a conversation with no working context goes.
- What reordering by drag means inside a group.

## from the spec, 2026-12-09

The spec, `docs/future/mega.md`, was split on 2026-12-09: what was built went to `docs/current/design.md`, and what was not went to the cards it belongs to. This is what it said of grouping, in its own sentences.

A named work group was the provisional form of a conversation's working contexts; grouping the list by working context is a later view of it, and its interactions are still to be worked out. Grouping never implies a pipeline engine, and mega never merges model contexts because it groups their conversations.

Open, from the spec's list: group interactions.
