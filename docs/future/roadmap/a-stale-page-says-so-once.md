---
title: a stale page says so once
state: evaluating
created: 2026-12-09
tags: [enhancement]
---

Decide how a page that has lost mega marks what it shows, once, so that last-known state is not marked one element at a time.

**Where this stands, 2026-12-10.** Built and committed in `c5e343a`, and in evaluating: the page says it once in a bar at its root, and a modal says it at its head. The canon's line is made in `terminus-canon`, uncommitted there. Two instances stay listed below, the pi tool row's words, which the bar now covers, and the MCP dialog's read after a catch-up, which is not this family.

## why

Michael, 2026-12-09, after two batches of small defects each left more behind: "we're going to need to figure out how stop the peppering of symptoms and go after root causes."

This is the root cause behind one family of them. Captured by the planning agent.

## the root cause

That the page shows only last-known state is one fact about the whole page. It is worked out in one place, `stale` in `ui/src/App.tsx`, and then handed down as a prop to about twenty files. Each element that shows something live decides for itself whether and how to say so: a mark dims, a tooltip gains "Last known:", a clock stands still, a control is held. Nothing marks the page, or a view, as a whole.

So marking is opt-in, and every element that does not opt in presents last-known state as current. Each new feature adds elements, and each has to remember. A review finds the ones that did not, one at a time.

## the instances so far

- **The background badge,** `2 bg`: fixed on 2026-12-09, in `0239eb8`.
- **The Release dialog:** fixed on 2026-12-09. It was first given a prefix on one sentence, and the next pass found a second sentence in the same dialog. A notice at its head replaced the prefix. On 2026-12-10 the shared modal notice replaced the Release-specific copy.
- **A tool row in the history,** a pi tool "waiting on a dialog" on a stale page (`ui/src/components/EventList.tsx`): raised as blocking on terminus pass `3f29d8d58288`, listed, not fixed.
- **The rail's needs-you count, while something waits:** its title said "Last known:" on a stale page and its accessible name did not, so a screen reader heard the cached count as current. Raised as blocking on terminus pass `383755753851`, 2026-12-10, in the rail's batch, which had rewritten those lines. Fixed in that batch for the control the count is while it counts something: one text for its title and its accessible name.
- **The rail's needs-you count at zero:** open. It is a `span` with no role, so its accessible name, "Last known: nothing needs you" on a stale page, is not read out, and a screen reader hears "0". The label was carried over from before the rail's batch. Raised as blocking on terminus pass `bd768ec9fdec`, 2026-12-10, the second finding in `Rail()` in that batch, so by the standing rule it was listed and not fixed. A role that takes a name, as the rail's connection dot has, would do it.
- **Not yet looked for:** every other place the page states something live. The first step of this card is one read of the page for them, as a list, and not a fix for each.

## what to settle

- **Where the page says it once.** By view: the side panel, the conversation and each dialog carry one mark at their head while stale, as the Release dialog now does, and what is inside need not each say so. Or at the root: one mark on the whole page, with one shared rule for how everything live looks under it.
- **What stays per element.** A control that would let work go on is held one by one today, with its reason. That is behaviour and not marking, and probably stays.
- **What comes out.** The per-element marks that exist would be redundant. Whether they are removed or left is part of the answer.

## what follows it

Once it is built, `honest-runtime-state` in the canon gains a line saying that a view marked as last known covers what it shows. Until the rule changes, the canon does not: it changes when a rule does.

## not this card

Fixing the next surface a review names. An instance is listed here, and waits for the answer.

## taken before the tree, 2026-12-10

Ranked second in researching by the planning agent, at Michael's word: "feel free to order the roadmap as necessary". It goes after the rail and the colours and before the tree on `group-the-side-panel-by-working-context`.

- **Why now.** Across the three terminus passes on the rail and the colours, three of the four blocking findings were this family: the tool row above, the rail's count read out as current, and the zero count's label. The next two handoffs rebuild the side tree's rows and the panel's controls, and each new element would have to mark itself again.
- **The channels, which the list above did not have.** An element marks itself four ways today: it dims, its title is led by "Last known:", its accessible name says the same, and it has a role so that the name is read out. A finding came from each of the last two being missed. Whatever says it once has to say it to a screen reader too.
- **Not planned yet.** "What to settle", above, is still to be put to him.


## ruled and planned, 2026-12-10

Asked whether the page says it once at its root or once in each view, Michael: "i think once for the whole page sounds completely reasonable, especially if that's the simpler option to implement?" It is the simpler of the two: one statement and one rule, where each view would be one more place to remember. This card is the plan; there is no work order. It is built before the tree on `group-the-side-panel-by-working-context`.

### what the code holds today

Read on 2026-12-10. `stale` is worked out once, in `ui/src/App.tsx`, and reaches twenty files as a prop. What they do with it is four different things, and only the first is this card's:

- **Marking:** a dimmed mark, state or gate, a title or a name led by "Last known:", "(last known)" after a state. About ten strings and five rules in the stylesheet.
- **Stopping what moves:** a mark's animation, the working shape, and the clocks, which `freezeClock` in `ui/src/clock.ts` already stops in one place for the whole page.
- **Holding a control** that would let work go on: a disabled button, a held request card, a key not taken, the Release dialog's notice.
- **Saying something else:** the activity line's words, the tab's count.

### what changes

All on the page.

- **One statement at the page's root.** While the page has read the workspace and has since lost mega, a bar across the top of the window, over the side panel and the conversation alike, says that everything shown is as last known, and what the page is doing about it in the words the footer uses today: "Reconnecting", "Unreachable, retrying", "Catching up", "Read failed, retrying".
- **It is heard once.** The bar is a status region, so a screen reader announces it when it appears. What is under it need not say it again in its own name.
- **Nothing moves under it.** One rule at the root stops every animation on the page while it shows, and the working shape, which CSS does not stop, reads the page's state for itself. So the activity line's and a running tool's working shapes hold too, with `EventList.tsx` not opened.
- **The page's state is there to be read without a prop:** once at the root, as a class for the stylesheet and a context for a component. The props that carry it today stay; nothing is rewired.
- **It does not flicker.** The page is stale for a moment at every reconnect, while it catches up. The bar takes its place only once the page has been stale for about a second. The marks dim at once, as they do today.
- **Before the first read there is no bar.** The page then says "Not known yet", which is another thing: nothing is last known.

### what stays, one element at a time

- **A control that would let work go on is still held where it is,** with its reason. That is behaviour and not marking.
- **The marks that exist are left as they are:** what dims, and the titles and names led by "Last known:". They are in pieces every surface shares, and taking them out is twenty steps in the suites and a dozen sentences in the guide for nothing an operator would see. No new element adds one.

### what it covers

Under the bar, last-known state needs no mark of its own. So the two open instances above are answered without being touched: the pi tool row's words in `EventList.tsx`, and the rail's count at zero.

### the canon, which is Michael's to change

`honest-runtime-state` flags "a UI that renders last-known state with a live indicator". Until it says otherwise, terminus will go on raising each element. A line for its "Do not flag", proposed by the planning agent, for him to make in `terminus-canon` once this is built:

> last-known state on a page that says, once and at its root, that everything it shows is last known, and says it again at the head of any modal dialog open over it, while nothing on the page moves.

Reworded on 2026-12-10 for the modal ruling below: the first wording spoke of the root alone.

### calls that are the planning agent's

Told to Michael on 2026-12-10, and his to reverse: a bar across the top of the window as the form of the statement; the second's wait before it shows; the existing marks left in place; and the bar's words.

### to bring back, not decide

- **Whether the page knows when it last heard from mega,** so that the bar can say the time.
- **What the second's wait does at an ordinary reconnect,** and whether a shorter or a longer one reads better.
- **Anything larger than its line here.** If reading the page's state without a prop wants more than a class and a context, say so first.

### how it is shown

In the suites that already stop the service under a page, the side, rail, conversation and shutdown suites:

- the bar absent while the page is live and before the first read; present, with its words, once the service is stopped; gone when it is back and the page has caught up;
- a reconnect shorter than the wait showing no bar;
- the bar a status region, with the words a screen reader would be given;
- nothing animating under it: a working mark on a row, the working shape on the activity line and on a running tool's row, a ring's working segment;
- the held controls still held;
- the bar with the panel open and collapsed, at 200px, in each palette, saved as screenshots.

### how it is run

- **The smallest change that does it.** If a part wants a new mechanism, stop and say so.
- **A fix covers its kind,** and **the guide is swept** before the first review, for every sentence that says an element marks itself as last known.
- **The gates:** `make test`, all of `make checks` from a disposable copy on the final tree, and terminus on the working tree. No adapter changes, so no `make e2e`.
- **Findings** by the standing rule in `AGENTS.md`. Until the canon's line is made, a finding that last-known state under the bar is unmarked is listed, with no question to Michael.
- **Documents:** `docs/current/design.md`, where it says a state mega cannot vouch for is never shown as certain, since this changes how the page keeps that; the guide; the glossary; the checks guide; and a `CHANGE` in the changelog.
- **One handoff,** for Michael to try and commit, with the scratch removed.

## the modal ruling, 2026-12-10

A native modal makes the workspace behind it inert, including the page's status region. Michael ruled that every modal says “Everything shown is last known.” at its head as soon as the page is stale, whether the modal was already open or opens then. It clears when the workspace catches up. `Dialog`, Register, Adopt and Launch use one shared notice. Release uses it in place of its own, and it covers the MCP dialog raised by Terminus `e16e0a6a4bf8`.

The proposed canon exception above also needs the same statement within any modal that makes the workspace bar inaccessible.
