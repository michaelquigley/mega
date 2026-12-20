---
title: claude's automatic denials are dropped
state: researching
created: 2026-12-17
tags: [defect]
log:
  - stamp: 2026-12-17
    note: found while reading twentytwo's logs — docs/journal/2026-12-17.md, "Two failures on twentytwo"
---

When Claude denies a tool call by itself, with no request to the operator, it sends mega a notice. Mega fails to read the notice and drops it. Record it as a native event, as other Claude system messages are, and make sure a message mega cannot read is recorded and not lost.

## why

It happens in ordinary use of auto mode: 8 times on `twentytwo` since November 12 and 16 times on `fortyfive` since November 13. Each leaves only a warning in mega's log file:

> reading sdk message: binding field sdkMessage.Message from key "message": sdkMessage.Message: expected object for struct pointer, got string

The cost is small. The operator can still see the denial, because Claude's rejection text arrives separately as the tool's result. What is lost is the record that this was an automatic denial, and the reason Claude gave for it.

## the cause

`sdkMessage.Message` (`internal/harness/claude/mapping.go`) expects an object, as user and assistant messages carry. In this notice, `system/permission_denied`, `message` is a plain string. The bind fails, and `event` in `runtime.go` logs the error and returns. Any other Claude message shaped this way would be lost too.

## how sure this is

The dropped messages were never recorded, so their type is inferred:

- `system/permission_denied` is the only message found in the Agent SDK 0.3.318 types with a string `message`.
- Five of the sixteen on `fortyfive` could be matched to a conversation's log. All five came within five seconds of a denied Bash call, and each turn's result lists one Bash denial.

## Scope, 2026-12-19

Keep the notice and Claude's reason available through the existing [native events toggle](../../../ui/src/components/InputPanel.tsx). The tool result already shows the rejection. Leave the ordinary conversation view, Needs you and Claude's permission handling alone.

Keep the warning when the [adapter](../../../internal/harness/claude/runtime.go) cannot read another SDK message. Preserve the original message as a native event subject to the same session check as a message the adapter understands.

## done when

- A recorded-shape test feeds `system/permission_denied` through the adapter and gets a native event with the whole message in `raw`.
- A Claude message that cannot be read is kept as a native event, with the warning still logged. A message naming a different session stays out of the conversation.
