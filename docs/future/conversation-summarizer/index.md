---
title: conversation summarizer
state: pending
created: 2026-12-07
tags: [feature, spike]
---

Give me an outline of one conversation on request, with a little expandable detail under each heading. Let me get back to the messages behind a point. Try it on a long-running design conversation when a fresh agent is about to take over.

## First use

Michael proposed an ephemeral agent, probably using local inference at HQ, with the summary reachable from the project page. See what a successor still misses after reading the outline and the day's journal. In the first [design hand-off](../agents-roles-and-lifecycles-in-a-project/index.md#when-a-conversation-ends) the successor missed details about the part of mega under discussion.

- Does the job need a harness or just a call to a model? Decide where it runs and which endpoint can read that conversation. Earlier proposals named different hosts. The pi adapter already runs a local model.
- Start by comparing prompts and replies with a reading that also includes tool results. Most of a log can be tool output.
- Decide where an outline lives, how to mark it stale and what remains useful if a source message cannot be loaded. A [jump into history](../search-over-what-was-said/index.md) should leave newer output unread.

## Later, a re-entry briefing

After a circuit elsewhere, what changed across the project, which decisions were made, and who is waiting on Michael? First compare a plain list of what finished and what was asked with a short reading that relates the conversations. The test is how much rereading it saves.

The earlier proposal had the environment generate the reading at turn end from a bounded recent window and the previous briefing. Cache it as derived state, with links to the messages it relies on. Mark it stale as soon as there is new activity and make failure or uncertainty visible. Native requests and runtime facts always take precedence. A briefing cannot send, approve, resume or edit anything, and its failure blocks no work.

Leave automatic generation, grouping closely spaced turns, the context budget and dismissal for that later decision.
