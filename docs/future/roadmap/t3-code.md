---
title: T3 Code
state: horizon
created: 2026-12-12
---

https://t3.codes/

survey and see if there are any ideas we should harvest.

## Survey, 2026-12-12

The closest overlap with mega's direction is one interface over several environments. The idea Michael picked out for daily use is [copy with citation](copy-with-citation.md). T3's review guides overlap with [narratus](change-digestion.md#narratus-2026-12-12), which already does change digestion and will eventually be integrated with mega.

I read the [user guide](https://t3.codes/docs), the [December 12 release](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) and selected source and tests at `v0.1.16` (`64fe9a6`). I didn't run T3 Code. The proposals below are for discussion.

## Where they meet

| | T3 Code | [mega today](../../current/design.md) |
| --- | --- | --- |
| Where work runs | A [server beside the code and harnesses](https://t3.codes/docs), accessed from desktop, web or phone. One client can see several servers. | The same placement. Each environment still has its own workspace. |
| What survives | [Import](https://t3.codes/docs/welcome-page) covers Claude Code, Codex and pi. A thread can switch providers through a [portable handoff](https://t3.codes/docs/portable-handoffs) that carries selected history into another session. | All three, with deliberate adoption of one native session. The conversation keeps that session's identity. A planner can live through several pieces of work and several implementers. |
| Where to look next | The [Working section](https://t3.codes/docs/thread-sidebar) moves busy threads out of the way and brings them back on completion or a request. Groups stay put. | The tree stays put. Needs you gives requests precedence over unread output, oldest first within each. Reading an answer and answering a request are separate acts. |
| Who directs the work | Direct conversation, plus [delegation](https://t3.codes/docs/subagents), worktrees and [scripted workflows](https://t3.codes/docs/workflows). | Michael chooses who gets the next instruction. The repository holds the work and the decisions. |

## One interface, several environments

Michael distinguished two goals on December 12. Separating the UI from the backends gives mega its distributed foundation. One UI can then reach the environments on fortyfive and twentytwo, each still responsible for its own work. The [central application](central-application.md) has the questions about keeping that view current.

[Worktrees](https://t3.codes/docs/thread-sidebar) answer a different question. Two implementers on fortyfive can each have a checkout and branch of their own. Giving them two machines would still leave the question of how their changes come together. See [parallel work in a project](agents-roles-and-lifecycles-in-a-project.md).

## Where T3 meets narratus

T3's [review guide](https://t3.codes/docs/source-control) has Claude or Codex read a pull request in a temporary read-only checkout. It walks the reader through the change in order, pointing out where to look closely and grouping mechanical work at the end. The [input](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/pullRequest/pullRequestReviewGuideInput.ts) even brings along the opening comments of resolved or outdated review discussions.

The useful detail is **who accounts for omissions**. The model proposes [stops with excerpts, notes and questions](https://github.com/pingdotgg/t3code/blob/v0.1.16/packages/contracts/src/pullRequestReviewGuide.ts). [Ordinary code](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/pullRequest/pullRequestReviewGuideNormalize.ts#L123-L179) checks the paths, clips the excerpts to the patch and puts every unmentioned file in a final group. The [page warns](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/web/src/components/pullRequest/PullRequestGuideTab.tsx#L93-L162) when the head commit has changed. There is a limit to that accounting. One excerpt puts a whole file on the covered list. A second change in the same file can still escape the reader.

**What would a guide have had to tell us today?** Take `git show e9ec735`, the rail switcher, built on "conversation switcher on the rail" (a card closed on 2026-12-14). Seventeen files changed. Here's where I'd start a reader.

1. A project ring now gets you to another conversation in two presses. The consequential change is what happens to the conversation you're leaving. Before the fix, a reply could arrive behind the list and disappear from Needs you without your seeing it.
2. Read [the check](../../../checks/switcher.mjs#L281-L316) alongside [the read decision](../../../ui/src/App.tsx#L551-L566). Close the list and stay, and the reply can be read. Choose another row and it must stay unread. The address changes before the page catches up. Without the address check the wrong conversation was read in all 13 trials.
3. [The outside press](../../current/mega.md#the-ui) can still lose that unread mark. Michael chose to live with it. The code shows the guard. The card told us where he chose to stop, and the guide does now.

Narratus already resolves passages against the subject and lists files left out. Its own roadmap even has `count-the-changed-lines-no-passage-shows` for the partly shown file. The question for mega is how Michael can get from the passage in the narration to the ruling in the card or [journal](../../journal/2026-12-12.md). In this case that's how he'd recover why he accepted a change after a blocking finding.

## A way back to what was said

T3 lets you [quote part of a reply, comment on it and jump back](https://t3.codes/docs/composer). Its [citation code](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/web/src/components/chat/citationProcedure.ts#L43-L95) distinguishes a failure to load earlier history from a missing source. The quotation survives either. Separately, a [prompt link](https://t3.codes/docs/prompt-links) fills a draft and asks before replacing one.

Michael's immediate use is simpler. He already carries replies between agents and types `implementer return:` himself. [Copy with citation](copy-with-citation.md) would put the attribution and the reply on the clipboard together. T3 also lets agents [read other threads by reference](https://t3.codes/docs/composer), a much larger permission to give.

The [hand-off card](hand-off-between-conversations.md) already has the draft and the likely recipients. A return trip to the source passage could also serve a [search result](search-over-what-was-said.md), a [summary](conversation-summarizer.md) and a [briefing](re-entry-briefing.md).

- T3's [search tests](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/ThreadSearch.test.ts#L225-L284) give one finished prompt or reply per thread. They [filter before ranking](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/ThreadSearch.test.ts#L438-L475) so hundreds of hidden hits can't crowd out the visible one. I'd try that over the current filter, showing who said it. Offer archives explicitly. An archived implementer may be the only one who explained a decision.
- Try a hit fifty turns back with a new reply waiting. [Today](../../current/mega.md#the-ui) mega opens the last ten turns and goes to the bottom. A jump must land on the old passage without first acknowledging the new reply. Returning to the latest output is a separate choice.

## Three distinctions worth keeping

**Now or next turn.** [T3 exposes both](https://t3.codes/docs/composer). Queued messages can be edited or removed and pause in order after a stop or server restart. Their [tests](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/story/specs/steering-completion.story.ts#L10-L113) also let a late correction become a fresh turn. For [queued operator messages](queued-operator-messages.md), try “stop, you're editing the wrong file” against “when you're done, check the docs”. If the first arrives too late, I'd give it back to Michael. Only the second authorizes another turn. Which harness can take a correction still needs the card's probes.

**Seeing another machine or moving work there.** T3 [qualifies each thread by environment](https://github.com/pingdotgg/t3code/blob/v0.1.16/packages/client-runtime/src/environment/scoped.ts). On reconnect its [workspace tests](https://github.com/pingdotgg/t3code/blob/v0.1.16/packages/client-runtime/src/state/shell-sync.test.ts#L1159-L1191) resume from a sequence or ask for a fresh snapshot. That's an answer worth trying for the [central application's](central-application.md) replay question. Let each environment say when it can no longer fill a gap. Recover the view without reissuing a command.

Try a search while only fortyfive answers. T3's [combined search](https://github.com/pingdotgg/t3code/blob/v0.1.16/packages/client-runtime/src/state/threadSearch.ts#L218-L261) reports failure only if every machine asked failed. I'd show “No matches on fortyfive. twentytwo unavailable.” The same distinction matters even more when Needs you looks empty.

For a [move](moving-conversations-between-hosts.md), T3 [leaves a read-only pointer behind](https://t3.codes/docs/remote-access). Its [lost-reply test](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/peer/handoff/ThreadHandoff.test.ts#L562-L658) is worth keeping. The destination received the work, the source never heard back, and neither side should start a second copy. T3 can continue from recent messages. Carrying the exact native session remains a separate problem for mega.

**Giving an idea a home or giving it a repository.** T3's [scratch threads](https://t3.codes/docs/thread-sidebar) get a directory that can become a project in place. [The incubator](the-incubator.md) can be tried today. Mega [accepts a plain directory](../../../internal/service/service.go#L455-L478). If an idea wants to keep its conversation, give it a directory of its own and initialize Git there when ready. If ideas share one incubator and only a few graduate, carry the design into the new repository and start fresh there. The choice turns on what ought to travel.

## What I'd leave alone

T3's [new groups](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16) span machines and projects. Its [group menu](https://t3.codes/docs/thread-sidebar) moves a thread between groups. Mega already does something valuable for the long-lived planner by showing it under every working context it holds. Keep that and the stable tree. If starting another implementer feels repetitive, borrow just “New thread in group” on the project page, with that one context filled in.

I'd also keep [mega's permission and recovery rules](../../current/design.md#when-things-stop). T3 documents [Full access as the default](https://t3.codes/docs/permission-modes) and [automatic continuation](https://t3.codes/docs/updating) for eligible threads after a restart. Even the same harness can mean different things in the two products. [T3 offers a Supervised mode for pi](https://t3.codes/docs/providers-pi). [Mega leaves pi's tool behavior intact](../../current/mega.md#the-pi-adapter) and tells the operator that only an extension will ask.
