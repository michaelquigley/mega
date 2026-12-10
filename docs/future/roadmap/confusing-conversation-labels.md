---
title: confusing conversation labels
state: evaluating
created: 2026-12-09
---

i find it somewhat confusing that a context can sit in the place where a name sits when no name is present.

**Where this stands, 2026-12-10.** Built and committed in `30c0e45`, with the tree, and in evaluating.

i think we need to revisit the conversation labels.

## ruled, 2026-12-09

Recorded by the planning agent from the side panel's design conversation, which took this card with `a-denser-side-panel` and `the-collapsed-side-panel-is-useless`. The counts behind it are in the journal for 2026-12-09.

- **What a conversation is working on comes first.** Asked whether a row's first line should say who the conversation is or what it is working on, Michael: "i _think_ what it's working on is the most important aspect." So a working context in the first place is in the right place. What was confusing is that it was drawn as a name, and that a name, when there was one, took that place and put the work beneath it.
- **A name is a qualifier on the work.** Michael: "yes... a name is a qualifier... i am now at the point where i am trying to take advantage of the labels and the contexts, reliably. those are useful." His example is `stage-3`, a fresh implementer for the third stage of ranger's `structured-editor`: "this is very typical of my current practice." A name says which conversation on a piece of work this is. It is drawn with the work and after it, never above it.
- **The role is the types.** A name that only repeats a type, such as "design", has nothing left to say, and the operator empties it.
- **The side tree says the work by position.** It is `project > context > conversation`, ruled on `group-the-side-panel-by-working-context`.
- **A working context added to a conversation goes first.** Michael: "when i add a context to a design agent, i expect that to be it's focus and it should be called by that." Today one added goes last (`ContextsField` in `ui/src/components/Naming.tsx`). "Make first" stays, for going back to an earlier one. This adds to `featured-conversational-context`, where the first is the featured one.

## what a conversation is called

Where there is no tree to say the work by position, which is the needs-you list, the header, the project's page and the service's own messages, a conversation is called by the work it is on now and then its qualifier, as `structured-editor · stage-3`. In order:

1. its first working context, followed by its name when it has one;
2. its name alone, when it holds no working context;
3. its types in words;
4. its harness, as "claude session".

This revises the order on `a-name-is-optional`, where the name came first and the context was called on only without one. It is still one rule in one place, `Title` in `internal/model/conversation.go`.

Michael answered for the context: "it should be called by that". The form with the qualifier after it is the planning agent's, put to him the same day, and his to reverse.

## what it costs, told to Michael

- **Nothing is converted.** A conversation with a name and a working context is called by both once this is built, so one named "design" on `side-panel` reads `side-panel · design` until its name is emptied.

## the plan

It is built with the tree, as the second handoff, and the plan for both is on `group-the-side-panel-by-working-context`. Two things left open here are called there by the planning agent, his to reverse: a row says its role as type glyphs, and the needs-you row gains them.
