---
title: adoption does not sort claude's bookkeeping
state: horizon
created: 2026-11-30
tags: [story]
---

Keep the ability to [adopt a session started outside mega](../../current/mega.md#discovery-and-adoption). Michael uses it infrequently and wants it available. Leave this question in horizon at low priority (2026-12-19). How should mega show Claude's own notices in imported history without making them look like prompts Michael typed?

## Where it goes wrong

Claude sometimes records its own notices as user messages. The [adapter](../../../internal/harness/claude/mapping.go) recognizes flags for some, including replays and completed local commands. For an interruption it has to recognize the entire text, such as `[Request interrupted by user for tool use]`. A change in wording can make a notice look like an instruction.

The [capability report](../../research/harness-capabilities.md) records a background job finishing with a `<task-notification>` user record. It had an origin and no `isMeta` flag. A record like that can still appear as a prompt.

## When to revisit

If this gets in the way during a real adoption, compare today's individual labels with a simpler distinction between speech and native records. Another option is to show the transcript as the harness wrote it and make its origin clear. Check which records would count as prompts for paging and the last-instructed arrow. The adapter shares mapping between live and imported messages, so check that a change for imported history leaves live attention accurate.
