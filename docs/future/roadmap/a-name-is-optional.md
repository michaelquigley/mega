---
title: a name is optional
state: evaluating
created: 2026-12-07
tags: [enhancement]
---

A conversation needs no name. One with none is called by its first working context, and failing that by its types. A name is for the special case: two conversations that would otherwise be called the same, or one the operator wants to call something of his own.

A follow-up to `types-and-working-contexts`, committed as `bc317bb`. This card is the whole plan; there is no work order.

## why

Michael, 2026-12-07, after trying types and working contexts: "for a lot of things the conversation context and the agent type is all i need. i still want the name, but only for special situations." Offered the rule below: "the name rule seems like a reasonable starting point. we may still revise things as we progress... we're experimenting here."

It reverses one part of his ruling of 2026-12-05, that a launch with no name copies its first working context into the name once, and that changing the contexts later renames nothing. The copy was the smallest rule at the time. It leaves a name that repeats the context, goes stale when the context changes, and has to be typed again by hand on every older conversation.

## the rule

What a conversation is called is, in order:

1. its name, when it has one;
2. its first working context;
3. its types in words, in their order, as "design · planning";
4. its harness, as "claude session", worded as adoption words it.

A conversation the page or the service makes always has one of the first three. The fourth is for a registry an older build has written: `v0.1.1` keeps an empty name and drops types and contexts at its next write, so an unnamed conversation taken back to it and returned has none of the three. Michael, 2026-12-07, ruled on that being brought back.

## what changes

### in the service

- **A conversation's name may be empty,** in the registry and on the wire.
- **The service works out what a conversation is called,** by the rule, and the conversation read carries it beside the name: `name` is what the operator gave, and may be empty, and `title` is what it is called. One rule in one place, so the page and the service's own messages cannot disagree.
- **A launch with no name stores none** when it has a working context or a type. With neither it stores the first line of its opening prompt as its name, as today, since the registry keeps no copy of the prompt to be called by later.
- **The change route takes an empty name** when a working context or a type is left, and refuses it as `invalid` when nothing would be, saying to give a name, a type or a working context. The name is whole like the lists: a name left out is a name emptied.
- **Where the service says a conversation's name itself,** it says what it is called: what holds the shutdown gate, and the refusal to remove a project with a busy conversation.
- **Adoption is as it is.** An adopted conversation is named from its session, since it has no context or type yet.
- **Nothing is converted.** Every conversation in a registry today has a name and keeps it, one launched since `bc317bb` with its context copied into its name included. The operator empties a name to have the conversation follow its context.

### on the page

- **Every place that shows a conversation's name shows what it is called:** the side tree, the needs-you list, the header, the project's page and its archived list, the Re-activate control's name, and the list of what to release before a project is removed.
- **The side tree's second line holds the working contexts the title does not already say.** So an unnamed conversation with two contexts shows the first as its title and the second beneath it.
- **The header and the project's page, its archived list included, follow the row's rule.** Michael, 2026-12-08: "yes... the row's rule everywhere." They show only the working contexts the title does not already say, through the row's own helper (`unsaid`), and since they have room, all of those, in order, with no count. So an unnamed conversation on one context shows no context after its title.
- **Both dialogs' name field may be empty.** Its placeholder is "Optional". Michael, 2026-12-07: no copy of the rule on the page, which a placeholder saying what the conversation will be called would need; the result shows in the header after Save and on the opened conversation after Launch. Save and Launch wait only when there would be nothing to call it, and say so; a launch always has its prompt, so only the change dialog can wait, when the name, the types and the working contexts are all empty.
- **The header of an unnamed conversation** is its title, as any is, followed by the contexts the title does not say. Nothing marks it as unnamed.

## what does not change

The row as chosen on 2026-12-05, the glyphs, and the one representation. Adoption. The filter, which is the fourth handoff and will match what a conversation is called. `harness-session-names`, which will push what a conversation is called when it is built.

## what it costs, told to Michael

- A conversation with types and no context says its types twice on its row, in words and as glyphs.
- Two unnamed conversations with the same first context and types read the same. That is the case a name is for.
- What a conversation is called changes when its first working context is taken off or another is put before it.

## to bring back, not decide

- **What an older build does with an empty name.** Expected, and not checked: `v0.1.1` shows a blank row and keeps the empty name. If it instead refuses to start, or writes something into the name, say so before handing off. Otherwise it is one sentence in the guide's registry section. Run on 2026-12-07: it starts, shows a blank row and keeps the empty name, and drops types and contexts at its next write, which is where the rule's fourth step came from.
- **Anything larger than its line here.** If carrying `title` on the read wants more than a field and a function, say so first.

## how it is shown

- **Service tests:** the rule, each step of it; a launch with a context and no name storing none, and one with neither storing its prompt's first line; an empty name accepted with a context or a type left and refused with neither, with the registry untouched; a name left out of a change emptied; the title following a change of the first context; a registry whose conversations all have names reading as before; the shutdown gate's blocker carrying the title.
- **On the wire:** `name` and `title` on the conversation read, and the refusal's code.
- **In the checks,** in the side suite and the panel suite:
  - a launch with a context and no name: its row, its header and its needs-you entry called by the context, and its name empty in the change dialog;
  - a second context put first, and every place following it, in a second browser from the stream alone;
  - a named conversation's name emptied, falling to its context;
  - a conversation with types and no context, called by its types in words;
  - the change dialog with the name emptied and nothing else left: Save waiting, and saying why;
  - an unnamed conversation with two contexts: the first as its title and the second on the row's second line.

## how it is run

- **The smallest change that does it.** One function in the service, one field on the read, the page reading that field where it read the name, and two dialogs letting the name be empty. If a part wants a new mechanism, stop and say so.
- **It is an experiment.** The rule is a starting position, and Michael expects to revise it in use. Keep it in one place so that changing it is one edit.
- **The gates:** `make test`, all of `make checks` from a disposable copy, and terminus on the working tree. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched. No adapter changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A finding already listed from an earlier handoff is listed at handoff with no question to him: two stand from `types-and-working-contexts`, the changelog's bold lead and the naming dialog's hidden type.
- **Documents:** the guide, wherever it says a conversation's name is shown, defaulted or required, with the registry's sentence and the HTTP reference; the glossary's "Name"; the checks guide; and the changelog's unreleased `FEATURE` for types and working contexts, reworded where it says a launch is named for its first context. No new entry: the two are one feature to someone running the next tag.
- **One handoff,** for Michael to try and commit, with the scratch removed.

## revised, 2026-12-10

Noted by the planning agent: the order of its rule is revised, by `confusing-conversation-labels`, built in `30c0e45`. A conversation is now called by its first working context and then its name.
