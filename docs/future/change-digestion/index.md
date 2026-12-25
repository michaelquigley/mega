---
title: change digestion
state: horizon
created: 2026-11-18
tags: [epic, spike]
---

From an implementer's return, open the Narratus reading of the change. From a passage in the narration, get back to the conversation and the decision that explains it.

## What each brings

Narratus already reads a commit or working tree, checks the passages against the code and serves the narration as a page. A copied reference identifies the narration, repository, revision or working tree, and lines. The other end of the integration is `docs/future/roadmap/a-narration-as-a-job-in-mega.md` in the narratus repository.

Mega holds the prompts, actions, requests and answers. Today a review can pass by as tool calls, and a conversation has no record of which commits it produced. [The hub](../mega-as-the-development-hub/index.md) asks how to bring the review, the work in ranger and the discussion within reach of one another.

Michael's test is how a developer would explain the change to another developer. Lead with the architectural decision, then the behavior it changes. Group mechanical follow-ups and keep the raw diff within reach. Leave the reader a way to see what failed, what was omitted and whether the code has since changed. Accounting for a file can still miss a second change in that file.

## Try the rail switcher

In `e9ec735`, seventeen files changed to put conversations two presses away. The consequential decision concerned the conversation being left. New output could disappear from Needs you behind the pop-out without Michael seeing it. The [browser check](../../../checks/switcher.mjs) covers closing the list and staying, and choosing a different conversation. The [guide](../../current/mega.md#the-ui) describes the remaining gap on an outside press.

Can Michael go from that passage in the narration to the finding, then to [the reason he accepted the limitation](../../journal/2026-12-12.md#conversation-switcher-on-the-rail-built-to-the-gates-implementation-agent)? Could the next planner find it after the original card is gone?

## Open

How does a narration identify the requesting conversation and the tree it read? Where does a running or finished job appear on the conversation and project? How can an operator on central reach a narration served on another machine?
