---
title: the release dialog shows stale background jobs as running
state: evaluating
created: 2026-12-09
tags: [defect]
---

The Release dialog's job summary in `ui/src/components/InputPanel.tsx` says “2 background jobs are running”. If the operator has the dialog open when the page loses the service and a job finishes during the disconnect, the dialog still presents the cached count and list as current.

Use the dialog's existing `stale` flag to prefix the job summary with “Last known:” while the page is stale. Check it with the dialog open across a disconnect and reconnect. Once the page catches up, the warning should reflect the remaining jobs and disappear if they have all finished.

Terminus raised this under `honest-runtime-state` on pass `c4752309e6aa`. The badge and round-trip batch did not change `InputPanel.tsx`. Michael ruled on 2026-12-09 to capture it as a separate inbox defect.

## the plan, 2026-12-09

Planned with `the-question-card-reads-claudes-sdk-selection-mode`, as one handoff, at Michael's word: "if they're both small... maybe we just knock them out now, so we can keep the way clear for new feature development?" Each card holds its own part; this one also says how the batch is run. Nothing is built.

### what was found on reading the code

The dialog does not have to be open as the page disconnects. The More menu's Release item is not held while the page is stale, so the dialog can be opened on a stale page, and its job list is last-known from the start. The one fix covers both.

### what changes

- **While the page shows last-known state, the dialog's job summary says so:** "Last known: 2 background jobs are running:", worded as the badge and the marks are (`ui/src/components/InputPanel.tsx`, the `release-background` block, where `stale` is already a prop).
- **Once the page catches up, the summary is plain again,** with the jobs that are left, and goes when none are.

### what does not change

Whether Release can be pressed on a stale page, which is as it is today. The sentence on what each harness does with running jobs. The service.

### how it is shown

In the side suite, which already holds a conversation with background jobs and disconnects the page for the badge: the Release dialog opened on the disconnected page says last known; left open across the reconnect, it says it plainly again. If the side suite cannot open that dialog, say which suite can and put the step there.

### how the batch is run

- **Two small defects, one handoff.** The smallest change that does each. If either wants a new mechanism, stop and say so.
- **Both came from a review and not from use.** A review of this batch will read old code beside it and may find more. A blocking finding on code this batch did not change gets a card and is not fixed here, and it is listed at handoff.
- **The gates:** `make test`, all of `make checks` from a disposable copy, terminus on the working tree, and `make e2e` as the other card says. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A batch fixes only what it changed, and a second finding in one function stops the fixing.
- **Findings already listed are listed at handoff with no question to him:** the changelog's bold lead, and those in the journal of 2026-12-04, 2026-12-07 and 2026-12-08.
- **Documents:** the guide where it describes the Release dialog and a question's payload, the checks guide for the new step, and a `FIX` in the changelog for the dialog. The adapter's change gets no entry: no one running mega would notice it. Neither defect changes what `docs/current/design.md` says.
- **One handoff,** for Michael to try and commit, with the scratch removed.

## as built, 2026-12-09

The dialog marks itself as last known, not the job summary. Terminus pass `76601cc48aec` found the pi warning in the same dialog presenting a cached request as current. Michael ruled that the dialog makes three claims about live state, the turn in flight, a pi dialog waiting and the background jobs, so a prefix on one sentence at a time is the wrong shape, and that it was the plan's mistake.

- **While the page is stale, one notice heads the dialog,** in the notice colour, in the words the file uses for docked requests: "The page has not caught up with mega: what this dialog says is only last known." No sentence below it carries a prefix.
- **Release stays pressable,** as interrupt does.
- **Once the page catches up, the notice goes,** and the dialog says what is current.
- **The side suite** opens the dialog on the jobs conversation once its read has landed and the page has disconnected, checks the notice and that Release can be pressed, and checks the notice gone after the reconnect with the dialog open.
