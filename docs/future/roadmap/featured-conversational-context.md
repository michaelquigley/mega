---
title: featured conversational context
state: evaluating
created: 2026-12-08
tags: [enhancement]
---

when a conversation contains multiple contexts, we probably need some mechanism to pick which one is _primary_ and featured in naming areas in the user interface.

## background

Noted by the planning agent on 2026-12-08.

- **The first working context is already the featured one.** Since `a-name-is-optional`, an unnamed conversation is called by its first working context, and the side tree's row shows the first its title does not say (`model.Conversation.Title`, and `unsaid` in `ui/src/naming.ts`).
- **What is missing is a way to choose which is first.** The naming dialog keeps the contexts in the order they were added, as chips, and the only way to put another first is to take contexts off and add them again.
- **So this may come down to reordering the chips,** or one control on a chip that makes it first. A mark of its own for "primary", stored apart from the order, would be a second way of saying the same thing.

## ruled, 2026-12-08

Offered a control that makes a chip first, dragging the chips, or a mark for "primary" stored apart from the order, Michael: "i think any of 1, 2, or 3 could work... #1 sounds reasonable." So the featured working context is the first, as it already is, and what is added is one press that makes another the first.

## the page batch, 2026-12-08

Planned with `lowercase-nothing-waiting` and `releasestart-location-consistency`, as one handoff. Each card holds its own part; this one also says how the batch is run.

### what changes

- **Each chip but the first has a "make first" control,** beside the one that takes it off, in the field both dialogs share (`ContextsField` in `ui/src/components/Naming.tsx`). Pressing it moves that working context to the front and leaves the rest in their order. It uses an icon mega already embeds, `vertical_align_top`.
- **The first chip says what being first means,** in its title: it is what the conversation is called when it has no name, and the context shown first.
- **Nothing new is stored.** The order is the list, and the change route already takes the list whole. The naming dialog already counts a change of order as a change, so Save wakes for it.
- **Every place follows from the stream,** as it does for any change of contexts: an unnamed conversation's title, its row's second line, its header and its project's page.

### what does not change

The service, the registry and the wire. What a conversation is called, which stays `model.Conversation.Title`. Dragging chips, and a stored mark for "primary": both were offered and passed over.

### how it is shown

In the suite that covers the naming dialog, and the side suite where the row is read:

- a conversation with two contexts and no name: the second made first, Save waking, and after it the title, the row's second line and the header following, in a second browser from the stream alone;
- the first chip with no such control, and its title;
- the same control in the launch dialog, and a launch named for the context made first;
- at the dialog's narrowest, both controls on a chip in reach.

### how the batch is run

- **Three small changes on the page, one handoff.** The smallest change that does each. If a part wants a new mechanism, stop and say so.
- **Starting positions.** The control's glyph and wording, and where Start sits in the menu, are Michael's to move after trying, without a new plan.
- **The gates:** `make test`, all of `make checks` from a disposable copy, and terminus on the working tree. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched. Nothing an adapter does changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. The findings listed and not worked from earlier handoffs are in the journal, since the card that held them is closed: 2026-12-04 for archive's two, 2026-12-07 for the changelog's bold lead and the naming dialog's hidden type, and 2026-12-08 for the filter's removed type. One of those raised again is listed at handoff with no question to him.
- **Documents:** the guide where it describes the naming dialog's contexts, the More menu's items and the needs-you list's empty line; the glossary and the README only where they quote what changed; the checks guide; and the changelog, where the unreleased `FEATURE` for types and working contexts gains a clause for making a context first, and Start in the menu is a sentence of its own. The lowercase line gets no entry.
- **One handoff,** for Michael to try and commit, with the scratch removed.

### added during the build

- **An Unsupervised conversation's control bar shows the mode, the model and the effort,** each disabled, its title saying "Resume it before changing it". Before, it showed none of them. Nothing can be changed there, as before, and the service's refusal stays. Michael's ruling of 2026-12-08, on terminus pass 2's one blocking finding (`unsupervised-claude-hides-permission-mode`), which this batch did not cause: a listed blocking finding returns on every review of the input panel, and the mode a lost conversation will resume in is worth seeing. "Resume in" was loose, since Resume acknowledges the loss and starts nothing; what is shown is what the next launch uses. Shown in the conversation suite, on its unsupervised conversation; the guide, the checks guide and the changelog say it.

## revised, 2026-12-10

Noted by the planning agent: a working context added now goes first, by `confusing-conversation-labels`, built in `30c0e45`. A conversation is now called by its first working context and then its name.
