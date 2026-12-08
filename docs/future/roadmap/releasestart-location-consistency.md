---
title: release/start location consistency
state: researching
created: 2026-12-08
tags: [enhancement]
---

we need to make the release and start actions consistent. "release" appears in the 3-dot menu in the operator panel. "start" appears on the operator panel itself, but not in the menu.

i don't think we need to put release on the operator panel, but "start" should appear in the 3-dot menu at the very least.

## background

Noted by the planning agent on 2026-12-08.

- **The More menu holds Release,** and Resume for a conversation whose supervision was lost. Start is a control on the input panel alone, where the reply box is, for a conversation with no runtime (`ui/src/components/InputPanel.tsx`).
- **The smallest form** is a Start item in the More menu, beside Release, enabled when Release is not. The control on the panel stays.

## the page batch, 2026-12-08

Planned with `featured-conversational-context` and `lowercase-nothing-waiting`, as one handoff. How the batch is run is on `featured-conversational-context`.

### what changes

- **The More menu gains Start,** beside Release. It does what the control on the input panel does: it starts the runtime on the conversation's session and sends nothing.
- **It is enabled exactly when that control is offered and enabled,** and disabled otherwise, so one of Start and Release is always the one that can be pressed on an active conversation. Where the panel's control gives a reason it waits, the menu's item gives the same one.
- **An archived conversation's menu has neither,** as today.
- **The control on the input panel stays.** Michael: "i don't think we need to put release on the operator panel, but 'start' should appear in the 3-dot menu at the very least."

### what does not change

What starting a runtime does, and when the service allows it. Release, Resume and the rest of the menu.

### how it is shown

In the panel suite: the menu's Start on a conversation with no runtime, starting it, with nothing sent; the item disabled while the runtime runs, and Release disabled while it does not; and no Start in an archived conversation's menu.
