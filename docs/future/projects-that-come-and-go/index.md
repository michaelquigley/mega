---
title: projects that come and go
state: evaluating
since: 2026-12-30
created: 2026-12-22
tags:
  - spike
  - story
---

Let the operator explicitly suspend and resume a project. A suspended project can spend months without a working copy. It can also be a software project the operator wants to put aside with the checkout still in place.

The [design](design.md) follows one production from the end of a session to its return through Search. The [plan](plan.md) starts with finding projects.

## A production in two studios

Michael uses flo for heavy media projects. One studio at a time checks a work out from the flo service. Open a production on `fortyfive`, work on it with a few agents and suspend the project in mega. Then `flo close` checks the work back in and removes the local directory. Spend the next session on `twentytwo`. When the production comes back to `fortyfive`, resume the project there and pick up the conversations left there.

Each machine keeps its own mega project, conversations, native sessions and preferences. Flo carries the production between studios. A journal kept with the work could tell the returning agents what changed elsewhere. [Moving a native session between machines](../a-workspace-that-can-be-rebuilt-elsewhere/index.md#three-reasons-to-move) is a separate problem.

Get the project's runtimes out of the checkout before flo starts gathering files. See [project suspension](../agents-roles-and-lifecycles-in-a-project/index.md#when-only-the-runtime-ends). On return, the directory appears before the media has finished downloading. A failed open can leave a partial tree. Michael can wait for flo to finish before choosing Resume. Mega can stay independent of flo.

## Three levels of visibility

Starred projects are close at hand. Other active projects are in the navigator. Suspended projects are out of the way until the operator goes looking for them.

Save any Ranger edits before suspending. Suspension closes this project's Ranger panes in mega and discards unsaved edits. Reopen Ranger deliberately after resuming.

## Finding a suspended project

Search starts in the tab's current workspace, including its suspended projects. In a named workspace the scope control offers that workspace by name and All projects. A tab already in All projects needs no scope control. Keep the search text and the project filter (All, Active or Suspended) when the scope changes.

Start with projects. Leave the side panel's filter to narrow the active tree. Later, the same Search interface could find conversations, tools and other things in mega, including [what was said](../search-over-what-was-said/index.md).

Try opening Search with nothing typed and choosing Suspended. That should be enough to browse the projects put away, even after suspending the last active project. Type part of a name to narrow the list. From central, tell the two studios' copies apart. Opening a result is a chance to read the project's history before deciding whether to resume it.

## Cases to try

- In Music, search suspended projects for a production. Only the copy on `fortyfive` belongs to Music. Broaden to All projects to find the one on `twentytwo`. Try opening that result in All projects without adding it to Music. Back should return to the broadened results in Music.
- Star a project in one workspace and leave it unstarred in another. Try suspending it once on its machine and keeping both memberships and the star for its return.
- Try suspending with two idle agents and a third running a background render. As with [Shut down when idle](../../current/mega.md#conversations-and-runtimes), the job blocks the stop. Leave all three agents available. Work with the third to settle the job, then choose Suspend again before `flo close`. Leave each conversation's own archive status alone.
- From central, read the last exchange on one machine without resuming the project, then resume it on the other. Check that returning to the project starts no agents.
- Keep a [missing checkout](../../current/mega.md#a-missing-checkout) conspicuous on an active project. While suspended, its absence is ordinary.
