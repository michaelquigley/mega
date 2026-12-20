---
title: archive and release in one step
state: researching
created: 2026-12-18
---

When the agent has finished its work, choose Archive once. Mega releases the idle runtime and archives the conversation without a separate Release or confirmation.

## Settled 2026-12-19

Keep Archive in the [More menu](../../../ui/src/components/InputPanel.tsx). A conversation with no runtime archives as it does today. A running session is idle for this purpose when it has no turn in flight, no pending request and no background job. Unread output alone is fine.

Keep Archive disabled with a reason while work is active, a runtime is starting or stopping, or supervision has been lost. Leave the separate Release action as it is.

## What to check

The [service](../../../internal/service/archive.go) must check for work again when it starts the release. If another tab started a turn since the menu opened, refuse the archive and leave that turn alone. The ordinary [Release](../../../internal/service/conversation.go) can interrupt a turn.

Wait for the runtime to exit before archiving. On success return to the project page as today. If the operation fails, keep the conversation visible and say why. Check the idle and busy cases in the [service tests](../../../internal/service/archive_test.go) and the [panel suite](../../../checks/panel.mjs).
