---
title: a filter in the side panel
state: building
created: 2026-12-08
tags: [feature]
---

The side panel has a filter. What is typed into its box, and the types pressed beside it, narrow the projects to the conversations that match, by what a conversation is called, its types, its working contexts and its project's name. A key reaches it, and it is kept for the tab.

The fourth handoff from `conversation-metadata`, whose last section, "where this stands", holds Michael's rulings. This card is the whole plan; there is no work order.

## why

Michael's card of 2026-12-01 began with it: "it would be useful if we had the ability to use tags or other conversation metadata to filter and search for conversations." Until the third handoff there was nothing to filter by but a name. Now a conversation says what it is and what it is on, and his workspace holds 37 of them.

## what he has ruled

- **Where.** "My instinct would be to put the filter at the very top of the panel... but let's try it your way, filtering only the projects." So the box sits below the needs-you list and above the projects, with the type toggles beside it. Its place is a trial.
- **What it narrows.** The projects only. The needs-you list is never filtered, so nothing waiting is hidden by a filter left on.
- **Kept for the tab,** 2026-12-08: "a fine starting position". A reload keeps it, and a new tab starts with none.
- **The key is Ctrl+\`,** the backtick, 2026-12-08: "it's on the same side of the keyboard as the side panel." Ctrl+; was offered first, and GNOME takes it for its emoji picker.

## what changes

All of it is on the page. The service, the registry and the wire are untouched.

### the filter

- **The box and the toggles** sit in place at the head of the projects, under their heading, and do not scroll with them. The toggles are the config's types, each its glyph or its letter, named in its title, as everywhere. They sit beside the box, and wrap beneath it where the panel has no room, as at 200px.
- **What is typed** is matched without regard to case against what a conversation is called, each of its working contexts, each of its types' names, and its project's name. Every word typed must be found somewhere among them.
- **A project whose own name holds every word typed is shown** even when no conversation of its is kept, so a project with no conversations is found by its name. Only when no type is pressed: a pressed type still keeps only projects holding a conversation of that type. Michael's ruling, 2026-12-08: "i would expect to be able to type a project name and have the project show up in the filtered list." It reverses the planning agent's call, below, that a project's own name is not matched.
- **A pressed type** keeps the conversations that hold it. With several pressed, a conversation holding any of them is kept. What is typed and what is pressed both have to hold.
- **The filter is on** when the box holds a word or a type is pressed. While it is on, the box shows a control that clears both.

### the projects, while it is on

- **A project with a match shows its matching conversations,** whatever its fold. The fold is not changed or recorded, and is as it was when the filter is cleared.
- **The fold control waits while the filter is on,** dimmed, titled "The filter shows the conversations in X that match; clear it to fold the project". Left live, a click would record a fold the operator cannot see. Michael's ruling during the build, 2026-12-08.
- **A project with none is not shown,** unless its name holds every word typed and no type is pressed. When none has a match, a line says no conversation matches.
- **A project's mark still says all of its active conversations,** as the rail's does. It is the truth about the project, not about the rows shown.
- **Rows cannot be dragged to reorder.** A place among the rows shown is not a place among all of them.
- **The side panel's bring-into-view ends for a selected conversation the filter hides,** as it does for an archived one (`reveal` in `ui/src/components/Sidebar.tsx`). The conversation stays open; opening one from the needs-you list or by Ctrl+/ works as it does.
- **Archived conversations are not reached.** They are on their project's page.

### kept for the tab

- **What is typed and which types are pressed** are kept in the tab's own storage, `sessionStorage`, which the page does not use yet: read when the page loads, written as they change. A browser that keeps nothing starts with no filter.
- **A pressed type the config no longer names** is dropped when it is read.

### the key

- **Ctrl+\`** puts the cursor in the box and selects what it holds, from anywhere on the page, the reply box included. It matches the physical key, `Backquote`, as the other three match theirs, and takes no Alt.
- **From the rail** it opens the side panel first.
- **Escape in the box** clears the filter and leaves the box.
- **It does nothing while a dialog is open.**
- **The box's title names the key,** and the keyboard shortcuts item lists it.

## what does not change

The needs-you list, its count and its order. The rail. A project's page. What the service holds or sends. Search over what was said, which is to grow from this box later: build the box as one component, and nothing more for search now.

## calls that are the planning agent's

Told to Michael with the prompt, and his to reverse:

- Every word typed must match, where the whole text could have been one phrase.
- Several pressed types keep a conversation holding any of them, not all.
- The toggles are the config's types only. A type of the operator's own that the config no longer names is found by typing it.
- ~~A project's own name is not matched.~~ Reversed by Michael, 2026-12-08: a project's name is matched, above.
- A project's mark says all its conversations, not only the rows shown.
- Reordering is off while the filter is on.
- Pressing a glyph or a context on a row to filter by it is not in this cut.

## what it costs, told to Michael

- A conversation launched while the filter is on opens, and has no row if it does not match.
- A project's mark can say unread while no row shown is. The needs-you list has the conversation.

## to bring back, not decide

- **Whether the page hears Ctrl+\` in the checks' browser,** and anything that suggests LibreWolf or the desktop would take it. Michael confirms his own browser by hand.
  - **Brought back, 2026-12-08.** The checks' Chromium hears it, by its code `Backquote`, from the page, the reply box and the rail. Nothing known in Firefox, LibreWolf or GNOME takes Ctrl+\`; GNOME's switch between an application's windows is Super+\`. Michael: keep it. He has since confirmed it in LibreWolf.
- **Anything larger than its line here.** If showing a project against its fold, or ending the bring-into-view, wants more than a condition, say so before building it.

## how it is shown

In the side suite, with a workspace of several projects and conversations that hold types and working contexts:

- typing a working context: its conversations shown, the others not, a project with none gone, and a folded project with a match showing it;
- a project's name alone, a project's name with a second word, a project with no conversations found by its name, and a project's name with a type pressed;
- two words, each matching a different thing on one conversation;
- a word in another case;
- a type pressed alone, two pressed, and a type pressed with a word typed;
- a type of the suite's own config, by its letter;
- nothing matching: the line, and the clear control;
- cleared: every project back, each with the fold it had;
- the needs-you list and its count unchanged throughout, with a waiting conversation the filter hides still in it and opening from it;
- a selected conversation hidden by the filter: still open, and the panel not scrolling back to look for it;
- no drag while it is on, and a drag again once cleared;
- a reload keeping what was typed and pressed, and a second page starting with none;
- Ctrl+\` from the reply box and from the rail, Escape, and nothing in a dialog;
- at 200px: the box, the toggles and the clear control all in reach.

There is no service test to add. If a helper that decides a match is written apart from the component, it has a unit test where the page's others are.

## how it is run

- **The smallest change that does it.** One component for the box and its toggles, one function that says whether a conversation matches, and the tree reading it. If a part wants a new mechanism, stop and say so.
- **Starting positions.** The box's place, how the toggles sit, the wording of the empty line and the key are all Michael's to move after trying it, without a new plan.
- **The gates:** `make test`, all of `make checks` from a disposable copy, and terminus on the working tree. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched. Nothing an adapter does changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A finding already on `harden-requests-stops-and-restarts` is listed at handoff with no question to him: the changelog's bold lead and the naming dialog's hidden type are there from the last two handoffs.
- **Documents:** the guide's side panel and its shortcuts, with the keyboard shortcuts item's list; the glossary, for "filter"; the checks guide; a `FEATURE` in the changelog; and the README's picture, which shows the side panel and so now shows the box.
- **One handoff,** for Michael to try and commit, with the scratch removed.
