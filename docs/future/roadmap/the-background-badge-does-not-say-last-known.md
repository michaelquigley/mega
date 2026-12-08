---
title: the background badge does not say last known
state: inbox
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
