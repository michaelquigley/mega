---
title: needs you indicator color
state: researching
created: 2026-12-17
---

Red means an agent needs an answer. Blue means there is output to read.

## Settled 2026-12-19

Use the existing request color if any conversation the indicator covers has a pending request. Use unread blue if all that waits is new output. Keep today's quiet appearance when nothing waits.

Apply the rule separately to the [rail count](../../../ui/src/components/Rail.tsx) for the current workspace, the [switcher's mark](../../../ui/src/components/Workspaces.tsx) for activity outside it and each workspace in the open menu. Keep the counts, [order](../../../internal/model/attention.go) and Ctrl+/ behavior.

Suppose two conversations here have unread replies and an agent elsewhere needs approval. The rail shows a blue 2 and the switcher's outside mark is red. All projects is red in the menu. If a request arrives here too, the rail turns red. Once the last request here is answered, the rail returns to blue while those replies remain unread.
