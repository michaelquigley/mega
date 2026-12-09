---
title: a stale page says so once
state: inbox
created: 2026-12-09
tags: [enhancement]
---

Decide how a page that has lost mega marks what it shows, once, so that last-known state is not marked one element at a time.

## why

Michael, 2026-12-09, after two batches of small defects each left more behind: "we're going to need to figure out how stop the peppering of symptoms and go after root causes."

This is the root cause behind one family of them. Captured by the planning agent.

## the root cause

That the page shows only last-known state is one fact about the whole page. It is worked out in one place, `stale` in `ui/src/App.tsx`, and then handed down as a prop to about twenty files. Each element that shows something live decides for itself whether and how to say so: a mark dims, a tooltip gains "Last known:", a clock stands still, a control is held. Nothing marks the page, or a view, as a whole.

So marking is opt-in, and every element that does not opt in presents last-known state as current. Each new feature adds elements, and each has to remember. A review finds the ones that did not, one at a time.

## the instances so far

- **The background badge,** `2 bg`: fixed on 2026-12-09, in `0239eb8`.
- **The Release dialog:** fixed on 2026-12-09. It was first given a prefix on one sentence, and the next pass found a second sentence in the same dialog. It now carries one notice at its head, which is this card's idea tried in one place.
- **A tool row in the history,** a pi tool "waiting on a dialog" on a stale page (`ui/src/components/EventList.tsx`): raised as blocking on terminus pass `3f29d8d58288`, listed, not fixed.
- **Not yet looked for:** every other place the page states something live. The first step of this card is one read of the page for them, as a list, and not a fix for each.

## what to settle

- **Where the page says it once.** By view: the side panel, the conversation and each dialog carry one mark at their head while stale, as the Release dialog now does, and what is inside need not each say so. Or at the root: one mark on the whole page, with one shared rule for how everything live looks under it.
- **What stays per element.** A control that would let work go on is held one by one today, with its reason. That is behaviour and not marking, and probably stays.
- **What comes out.** The per-element marks that exist would be redundant. Whether they are removed or left is part of the answer.

## what follows it

Once it is built, `honest-runtime-state` in the canon gains a line saying that a view marked as last known covers what it shows. Until the rule changes, the canon does not: it changes when a rule does.

## not this card

Fixing the next surface a review names. An instance is listed here, and waits for the answer.
