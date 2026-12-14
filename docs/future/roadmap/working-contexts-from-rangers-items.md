---
title: working contexts from ranger's items
state: horizon
created: 2026-12-08
tags: [feature]
---

When a project keeps its roadmap with ranger, offer its items as working contexts where one is chosen, and let a working context that names an item point at it.

Captured by the planning agent from "conversation metadata" (a card closed on 2026-12-14), where it was named as later work, so that it outlives that card.

## what Michael said

2026-12-02: "we might end up pulling in ranger roadmap item slugs as tags... ranger is currently working on a massive `v2` re-write that aims towards further integration with mega, in general." And on 2026-12-05, of telling implementers apart: "with ranger v2 in horizon, i think we'll have reasonably clear identifiers for work streams, and we might want to use those. but i'd also like to be able bring up ad-hoc design assistants for exploring concepts before it even gets into ranger."

## what is there now

- **A working context is a name,** a ranger item's slug when the work is there and a phrase when it is not. Mega holds the name and nothing about the item.
- **The dialogs offer the contexts the project's conversations already hold,** as buttons. They know nothing of the roadmap.
- **Ranger's v2 is built,** in use on ranger's own repository: an item is a directory, `docs/future/<slug>/`, and a plan names its stages. Mega's own roadmap is still the v1 form, one file a card.
- **Ranger has the same link from its side,** on its card `link-an-item-to-its-design-conversation`: an item pointing at the conversation where it is being designed. The two are one join, to be drawn once.

## the shape, as far as it goes

- **Offer the project's items** beside the held contexts, read from the checkout when the dialog opens.
- **Hold a pointer and never a copy.** A context that names an item can open it; the item's state and text stay ranger's.
- **A phrase stays a phrase.** If an ad-hoc concept becomes an item, the same conversation is then that item's design conversation, by its context being renamed or the item being added.

## open

- Which of ranger's two forms mega reads, and whether it reads the files or asks ranger.
- Whether a stage is part of a context, for an implementer on one stage of an item.
- `parallel-work-across-worktrees`, on ranger's roadmap: with worktrees, an item's slug, a branch and a worktree would likely share one name.
