---
title: search over what was said
state: horizon
created: 2026-12-08
tags: [feature, spike]
---

Find a conversation by something said in it, then go to the moment it was said. A result names the conversation and shows who said the matching line.

## Scope

Michael wants to look within one project, within a filtered set or across everything. Start from the side panel's filter and the workspace it is in. Apply that scope [before ranking](https://github.com/pingdotgg/t3code/blob/v0.1.16/apps/server/src/orchestration-v2/ThreadSearch.test.ts#L438-L475) or limiting hits, so matches elsewhere cannot crowd out the visible ones. The service reads the logs, including the opening prompt. The registry keeps no extra copy.

## Cases to try

- An implementer who has since been archived was the only one to explain a decision. Should the search explicitly offer archives?
- A match is fifty turns back and a new reply is waiting. Land on the match without acknowledging that reply on the way. Going back to the latest output is a separate choice. The same trip could serve a [summary](../conversation-summarizer/index.md) or a cited passage.
- Only one of two machines answers. Distinguish “No matches on fortyfive” from “twentytwo unavailable”. Each machine can read only its own logs.
- Compare prompts and replies alone with a search that includes tool output. How much of what comes back is noise?

## Cost

On 2026-12-02 a warm scan of raw lines in 35 conversations (218 MB) took 0.04 seconds for a phrase and 0.11 ignoring case. Try reading logs on demand before deciding on an index. Measure again with cold files and with the real work of distinguishing messages from tool output. [Startup](../start-up-reads-every-log/index.md) pays for a different read of those same logs.
