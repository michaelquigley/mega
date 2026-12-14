---
title: search over what was said
state: horizon
created: 2026-12-08
tags: [feature, spike]
---

Find a conversation by something said in it, and then the moment it was said. The side panel's filter matches what the registry holds; this reads the logs.

Captured by the planning agent from "conversation metadata" (a card closed on 2026-12-14), where Michael deferred it on 2026-12-02, so that it outlives that card.

## what Michael said

"We should also discuss search... search would be a powerful feature in the sidebar." Asked whether it finds a conversation or a moment in one: "i think it's primarily the first, but it's also the second. i've never had the ability to search all of my conversations, so i can't cite an easy example of how i might use it... but i suspect it would be highly powerful to search conversations within a project, within specific tagged/filtered conversations, or potentially across all conversations in all projects." And: "that might be a feature we defer until we've worked out the metadata and the side panel, first." The metadata and the side panel are now worked out, and the filter is built, on "a filter in the side panel" (a card closed on 2026-12-14).

## what was settled then

- **It finds conversations first, and moments second.** A result is a conversation with the line that matched; going to that line is the second part.
- **Its scope is what the side panel is showing.** His three scopes, a project, a filtered set, and everything, are the filter's own. So search is the filter's box asked to read further, over whichever conversations the filter has left. The box was built as one component with that in mind.
- **The opening prompt is read from the logs.** The registry keeps no copy of it, by his ruling: "leave it for search."

## an index may not be needed

Measured on 2026-12-02 on Michael's workspace, 35 conversations and 218 MB of logs, with the files already in memory: a plain scan of every log for a phrase took 0.04 seconds, and 0.11 ignoring case. That is a scan of raw lines, not a search that knows a prompt from a tool's output, and a cold disk is slower. At ten times the logs a scan is about a second. So it starts from reading the logs when asked, in the service, which alone can read them.

## open

- **What is read:** prompts and replies only, or what tools printed as well, which is most of a log and most of its noise.
- **Whether archived conversations are reached,** which the filter does not do.
- **`start-up-reads-every-log` is kin:** both are about what reading every log costs as kept conversations grow.
