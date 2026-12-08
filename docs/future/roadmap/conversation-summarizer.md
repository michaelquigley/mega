---
title: conversation summarizer
state: researching
created: 2026-12-07
tags: [feature, spike]
---

it would be really useful if we could have a tool in mega that spawns an ephemeral agent just to summarize a conversation into an outline with a small amount of expandable detail for each section.

in practice, in HQ, this will likely run against local inference... a qwen3.8 or qwen4 model, or similar.

maybe we access conversation summaries from the project page.

## background

Noted by the planning agent on 2026-12-08.

- **`re-entry-briefing`, in horizon, is kin.** It is the same reading made by local inference, at the end of every turn and for a whole project. This card is one conversation, when asked.
- **What it would settle before it has a shape:** what the ephemeral agent is, a conversation of mega's own on a harness or a call to a model with no harness; what it reads, prompts and replies only or what tools printed as well, which is most of a log; and where a summary is kept and when it goes stale.
- **The pi adapter already runs a local model.** Michael's pi default is the local model on his host `eleven`, and pi's round trips use it.
- **A long-running design conversation's wind-down wants the same thing.** The practice on `agents-roles-and-lifecycles-in-a-project` has the outgoing conversation write where things stand; its first trial, on 2026-12-05, found that what a successor misses is about the surface being worked.
