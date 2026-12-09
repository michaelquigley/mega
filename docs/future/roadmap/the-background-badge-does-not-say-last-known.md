---
title: the background badge does not say last known
state: evaluating
created: 2026-12-08
tags: [defect]
---

When the page has lost the service, a conversation's mark dims and its title says "Last known". The small `2 bg` badge beside it does not: its title, and what a screen reader hears, still say "2 background jobs running".

Captured by the planning agent from a terminus finding, so that it has a home now that the card that held listed findings is closed.

## what was found

Raised as blocking under `honest-runtime-state` on pass 4 of the page batch (`a7210dc91afa`), on 2026-12-08. The batch had changed three strings in `ui/src/components/Sidebar.tsx` and nothing near the badge, which is as the background-jobs work left it, in `c152008`.

- **Where:** `BackgroundLabel` in `ui/src/components/AttentionMark.tsx` is not given `stale`, in the side tree or in the needs-you list.
- **When an operator meets it:** only while the page has lost the service, and only on a conversation that has background jobs and some other mark, a turn, a request or unread output. Everything else on the page says it is last known then.
- **The fix, as the implementer named it:** pass `stale` to `BackgroundLabel` in both lists, and title it "Last known: 2 background jobs running", as the marks are titled.

## why it was not fixed where it was found

A batch fixes only what it changed. Michael's ruling on the finding is in the journal for 2026-12-08.

## the plan, 2026-12-09

Planned with `the-round-trips-answer-questions-they-did-not-check`, as one handoff, at Michael's word: "why don't we deal with those two defects before we move on to the next features?" Each card holds its own part; this one also says how the batch is run. The implementation and its checks are recorded in the [December 9 journal](../../journal/2026-12-09.md#the-background-badge-and-the-question-round-trips-implementation-agent).

### what changes

- **`BackgroundLabel` takes `stale`** (`ui/src/components/AttentionMark.tsx`), and both places that show it pass it: the side tree's row and the needs-you list's row, in `ui/src/components/Sidebar.tsx`.
- **While the page shows last-known state, the badge says so,** in its title and in what a screen reader hears: "Last known: 2 background jobs running", worded as the mark beside it is.
- **It is dimmed then, as that mark is.** If the mark's dimming is not one class the badge can share, say so before adding a second way to dim.

### what does not change

The badge on a page that is current. The mark, the project's mark and the rail, which already take `stale`. The service.

### how it is shown

In the side suite, on a conversation that has background jobs and some other mark, with the page disconnected as the live dot's step disconnects it: the badge's title and its accessible name both say last known, in the tree and in the needs-you list; and after the page reconnects, both say it plainly again.

### how the batch is run

- **Two small defects, one handoff.** The smallest change that does each. If either wants a new mechanism, stop and say so.
- **The gates:** `make test`, all of `make checks` from a disposable copy, terminus on the working tree, and `make e2e` as the other card says. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A batch fixes only what it changed. A blocking finding on code this batch did not change gets a card and is not fixed here. A second finding in one function stops the fixing.
- **Findings already listed are listed at handoff with no question to him.** They are in the journal: 2026-12-04 for archive's two, 2026-12-07 for the changelog's bold lead and the naming dialog's hidden type, and 2026-12-08 for the filter's removed type.
- **Documents.** There is no spec. A change to what mega does is written into `docs/current/design.md`, and how it works into `docs/current/mega.md`; neither defect changes what the design says. The guide where it describes the badge, the checks guide for the new step, and a `FIX` in the changelog for the badge. The round trips' change gets no changelog entry, since no one running mega would notice it.
- **One handoff,** for Michael to try and commit, with the scratch removed.
