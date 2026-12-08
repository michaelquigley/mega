---
title: types and working contexts
state: evaluating
created: 2026-12-07
tags: [feature]
---

A conversation says what it is and what it is on. It holds any number of types, from the operator's list, and any number of working contexts, each a name for a piece of work. Both are chosen when it is launched and changed afterwards, and both show wherever the conversation does. Two implementers in one project are told apart by them.

The third handoff from `conversation-metadata`, whose last section, "where this stands", holds Michael's rulings. This card is the whole plan; there is no work order.

## why

Sixteen of the 37 conversations in Michael's workspace share four names: "planning", "implementer", "design" and "combined". The name is doing the type's job, because nothing else can be set at launch, and what a conversation is working on is recorded nowhere. Michael, 2026-12-05: "if i have multiple implementation agents in a project, how will we differentiate them." And of working contexts: "i think we _have_ to include those in order to have the side panel make sense."

## what changes

### in the service

- **The config names the types.** `types` in mega's config is a list of names, and is `design`, `planning` and `implementation` when it names none. The page learns the list from the service.
- **A conversation holds its types and its working contexts,** two lists of names, in the registry and on the workspace read as `types` and `working_contexts`. Each name is trimmed, an empty one is dropped, and one given twice is kept once. The order is kept, since the first working context is the one a default name takes and the one a row shows.
- **The service does not hold a type to the config's list.** A conversation keeps a type the config no longer names, and one that came from an older registry's label.
- **The label goes.** A registry that holds a label on a conversation is read as that conversation holding that one type, and the label is not written again. That is the stated rule for older registries, and there is no conversion.
- **A launch takes both lists.** `POST` of a new conversation accepts `types` and `working_contexts`.
- **A launch with no name takes its first working context as its name,** and the first line of its opening prompt, as today, when it has none. The default is taken once: changing the contexts later renames nothing.
- **The change after launch is the route that renames.** `PATCH` of a conversation takes the name, the types and the working contexts, each whole, in one registry write. It works on an archived conversation, as renaming does.
- **Nothing is written to a log, and nothing changes in an adapter.** No harness is told a type or a context.

### on the page

One representation, wherever a conversation shows them. Michael, 2026-12-07: "we should make sure that we have a consistent representation across all of those locations." So there is one component for a conversation's types and one for its working contexts, used in every place below.

- **A type is a glyph,** 14px, muted, with the type's name as its title and its accessible name: `lightbulb` for `design`, `format_list_bulleted` for `planning`, and `build` for `implementation`, all from the Material set mega already embeds. A type with no glyph, which is any type of the operator's own, shows its first letter in the mono face.
- **A working context is its name,** in the mono face, muted.
- **The side tree's row** keeps what it has: the mark, the name, the last-instructed arrow, a turn's time and `2 bg`. The types follow, at the row's right edge. A second line under the name holds the working contexts, and is there only for a context the name does not already say: the first of them, then `+1` for how many more, with every context in its title. So an implementer named for its context is one line, and a conversation holding several contexts shows them.
- **The row at 200px,** as Michael chose it from a rendering. A lightbulb, a list and a wrench stand here as `d`, `p` and `i`, and the marks are today's:

  ```
  ● mega …   ← dp        two contexts, neither its name
    conversati… +1
  ◐ archive… 4m i        named for its one context
  ● types-and-…  i
  ○ what woul…   d       one context, "search", not its name
    search
  ○ fix the flaky …      no types, no contexts
  ```
- **The row holds at 200px,** the panel's narrowest. There a row has about 100px after its mark. The name gives way first and is cut short; the types, the time and the arrow are never squeezed out.
- **The conversation's header** shows the types and every working context after the name, where the label's tag is now.
- **The project's page** shows them on each active conversation and on each archived one.
- **The needs-you list and the rail are unchanged.** The needs-you row has no room at 200px, and it answers who is waiting.
- **The launch dialog gains two fields, above the name:** the types, each a toggle showing its glyph and its name, and the working contexts, a field that takes several names and offers the ones the project's conversations already hold. The name's placeholder says what it now defaults to.
- **The More menu's "Name and label" becomes the name, the types and the working contexts,** with the same two fields. A type the conversation holds and the config does not name is offered there, on that conversation only, so it can be taken off.
- **Every place the label showed** shows the types instead, and no control sets a label.

## what does not change

The filter, which is the fourth handoff. Grouping the list by context, hand-off between conversations, and anything read from ranger: each is a later card. Adoption: an adopted conversation is given its types and contexts afterwards. What archive allows and refuses. Attention, and the rollup mark. Reordering, which measures each row as it finds it.

## calls that are the planning agent's

Told to Michael with the prompt, and his to reverse:

- The service accepts any name as a type, where it could have refused one the config does not list.
- A type the config no longer names keeps showing, as its first letter, until it is taken off.
- Adoption takes no types or contexts.
- The needs-you list shows neither.
- The archived list shows working contexts, which an earlier table left off.
- Contexts already held in the project are offered when one is typed, so that sharing one is a pick and not a spelling.

## to bring back, not decide

- **How several names are entered.** The launch dialog's working contexts field is described by what it does. If the form mega's dialogs have makes one way of entering several names plainly the smallest, build that and say which. A slug has no spaces and a phrase does, so a space cannot end a name.
- **Anything that turns out larger than its line here.** If reading the label as a type, or a row of two lines in the tree, wants a mechanism, say so before building it.
- **What an older build does** is known from archive: `v0.1.1` starts on a registry with keys it does not know and drops them at its next write. So going back a build loses types and working contexts. Say so in one sentence in the guide's registry section, and nowhere else. Say only if it turns out otherwise.

## how it is shown

- **Service tests:** types and contexts set at launch and held across a restart; a launch with no name named for its first context, and for its prompt with none; the change route replacing each list whole; names trimmed, emptied and repeated; a type outside the config's list kept; a registry holding a label read as that one type, and the label gone at the next write; a registry with neither list reading as none; the config's list, and its default.
- **On the wire:** the two lists on a launch, on the change route and on the workspace read, and the config's types where the page reads them.
- **In the checks,** in the side suite and whichever suites cover the launch dialog and the More menu:
  - a launch with types and a context, and its row: the glyphs, one line, the name the context;
  - a conversation holding two contexts and its own name: the second line, the first context and `+1`, and all of them in the title;
  - two implementers with different contexts told apart at 200px, each with some of its name, its glyph and its mark showing;
  - a type of the operator's own, from the suite's config, showing its first letter, in the dialog and on the row;
  - the header, the project's page and its archived list showing the same glyphs and names;
  - the change dialog taking a type off and adding a context, seen in a second browser from the stream alone;
  - a registry seeded with a label, shown as that type.

## how it is run

- **The smallest change that does it.** Two lists on a conversation, one list in the config, two fields in two dialogs, and two components on the page. If a part wants a new mechanism, stop and say so.
- **The gates:** `make test`, all of `make checks` from a disposable copy, and terminus on the working tree. `make checks` is run again on the final tree, after the last review fix, or the handoff says which suites the fixes could not have touched. No adapter changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A finding already on `harden-requests-stops-and-restarts` is listed at handoff with no question to him. One outside the lines this changes, or one no operator would meet, is proposed as listed.
- **Documents:** the guide's side panel, project page, conversation header, launch dialog and More menu sections, its config reference for `types`, its account of the registry with the rule for older ones, and the HTTP reference; the glossary, for "type" and "working context", and wherever it says "label"; the checks guide; a `FEATURE` and a `CHANGE` in the changelog, the second for the label; and the README's picture only if it now shows differently.
- **One handoff,** for Michael to try and commit, with the scratch removed. Placement changes he asks for after trying it are built and reviewed again without a new plan. The glyphs, the second line's wording and the dialogs' fields are starting positions.
