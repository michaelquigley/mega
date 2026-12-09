---
title: project tags
state: evaluating
created: 2026-12-08
tags: [feature]
---

another refinement to the side panel filtering... if we added tags to projects (`music`, `hq`, etc.) and then supported filtering on those tags, it would allow us to focus on specific parts of our constellation.

## the plan, 2026-12-08

A project holds tags, given on its page. Pressing tags in a small control at the top of the side panel narrows the panel to the projects that hold them, the needs-you list included, for a working session on one part of the work. What is pressed is kept for the tab, and a key reaches it.

This card is the whole plan; there is no work order. Nothing is built.

## why

Michael's workspace holds 24 projects, 7 of them starred, and 33 active conversations. 19 of the 24 checkouts sit in one directory, so where a checkout is does not tell `music` from `hq`: the tags have to be given.

## what he has ruled

All on 2026-12-08.

- **What it is for.** "i am anticipating using tags as a tool that allows me to focus on specific groups of projects during working sessions... i expect it to be relatively persistent, and something i frequently reach for." So a pressed tag narrows which projects the panel shows, and is apart from the filter's search: inside those projects the folds, the stars and dragging work as they always do.
- **The needs-you list is narrowed too.** "this should probably (optionally?) even filter the 'needs you' section." There is no setting for it. One line under the list says how many conversations wait elsewhere, and opens to show them. The tab's count and its gold mark, and the tray, stay whole. "i think your reading sounds correct."
- **Kept for the tab.** "if i open a browser tab and filter it with tag(s)... i would expect that to be persistent for that browser tab. if i open a different browser tab, with different tags... i would expect them to both retain their different settings."
- **The control is small, a pop-out, at the top of the panel.** "ideally the tag controls would be small, possibly a pop-out. we're going to be adding more controls and more functionality to the side panel as time goes on... i do think the top of the panel is probably the right location for this."
- **The key is Ctrl+|,** a trial: "we could try `ctrl+|`?"
- **Tags are given on the project's page.** The register dialog was offered as a second place and is left out of this cut.
- **The spec has two sentences for it,** which he approved: a project may hold tags, and pressing tags narrows the navigator and both routes of attention while the tab's count stays whole (the spec then; since it was split on 2026-12-09, `docs/current/design.md`).
- **All of it is a starting position.** "as usual, once the code meets testing we may want to make adjustments."

## the word

The documents and the page say "a pressed tag", as they say "a pressed type". They do not call this "focus": the guide uses that word 36 times for where the cursor is, and `title` cost three review passes that way (journal, 2026-12-08).

## what changes

### the service

- **A project holds tags.** `model.Project` gains `Tags`, a list (`tags`, left out when empty), cleaned as types and working contexts are, by `model.Names`: each trimmed, an empty one dropped, one given twice kept once, in the order given. A tag is kept as typed.
- **The change route takes them one by one.** `PATCH /api/projects/{id}` takes `add_tags` and `remove_tags`, each a list, either or both, beside `name` and `starred`, and does not take `tags`. The service applies them to the list it holds, inside the one registry write: a removed tag is dropped, and an added one is cleaned as before and appended if not already held. Adding a held tag or removing an absent one is accepted and changes nothing. `ProjectChange` gains the two, and the refusal for a change that names nothing names them too. Michael's ruling on terminus pass 1, 2026-12-08, in place of a list sent whole, which a page sending from an older read could use to undo a change made since.
- **The project on the wire carries `tags`,** always a list, empty when it holds none.
- **Nothing is converted.** A registry written before tags reads as no tags, with its version unchanged, and a project with none writes no key. An older build ignores the key and drops it at its next write, as it does a conversation's types; the guide's registry section says so in a sentence.
- **Nothing an adapter does changes, and no log.**

### the pressed tags

- **One store for the page,** beside the filter's and apart from it, in the tab's `sessionStorage` under a key of its own. It is read when the page loads and written as it changes.
- **What narrows is the pressed tags that some project still holds,** worked out where it is read. A pressed tag no project holds any more is also dropped from the store once the workspace is read. The filter's listed finding (journal, 2026-12-08, pass 5) is a stale pressed type hiding a row for one render because an effect dropped it late; build this so the same cannot happen.
- **Several pressed tags keep a project holding any of them.**

### the control

- **`PopOut` gains two things:** a side that opens downward from its button, and a word beside its glyph.
- **Where.** On the panel's first line, at the right of the "Needs you" heading. It takes no row of its own.
- **Closed, it says what is pressed.** The `sell` glyph alone while nothing is. Otherwise the first pressed tag's name and how many more, as "music +1", with every pressed tag in its title. The title names the key.
- **It shows as pressed whenever any tag is pressed,** so the state does not depend on reading the name (Michael, 2026-12-08).
- **Where the line is short, the name gives way.** The heading never wraps, and the glyph and the "+1" always show; the first tag's name shortens with an ellipsis. At 200px, with a two-digit count, the name has about 12px (Michael, 2026-12-08).
- **Open, it lists every tag any project holds,** by name without regard to case, each a toggle that says whether it is pressed. It stays open while several are pressed, and closes as any pop-out does.
- **It is there once the workspace is read and some project holds a tag.** The rail has none.

### the projects, while a tag is pressed

- **The tree shows only the projects holding a pressed tag.** The starred group, the order by name, each fold and its control, and dragging a row are as they always are.
- **The filter works within them.** What is typed and the types pressed narrow the conversations of those projects, by the rules the filter has. Escape in its box and its clear control leave the pressed tags alone.
- **The filter's box does not read tags.** Typing a tag's name finds nothing by it.
- **The side panel's bring-into-view ends for a selected conversation or project the tags hide,** as it does for one the filter hides (`reveal` in `ui/src/components/Sidebar.tsx`). What is open stays open.

### the needs-you list, while a tag is pressed

- **It lists the waiting conversations whose project holds a pressed tag,** in the order the service gives. The heading counts those.
- **One line says what waits elsewhere,** while anything does: "3 more outside music", naming the pressed tags as the control does. It stays at the foot of the section, where the list's own scrolling does not take it.
- **With nothing waiting inside and something waiting elsewhere, that line stands alone,** and "nothing waiting." is not shown. "nothing waiting." shows only when nothing waits anywhere.
- **Pressing the line opens it:** those conversations follow the others in the list, and pressing it again closes it. That is the page's own state and is not kept; a reload closes it.
- **Ctrl+/ walks the list as shown:** the conversations inside, and those elsewhere only while the line is open. With none shown it does nothing, as with an empty list today. One function says what the list shows, and the list, the rail's count and the key all read it.

### the rail

- **It shows a mark for each project holding a pressed tag,** and its count is of what waits inside them.
- **A muted "+3" sits under the count while conversations wait elsewhere and the line is closed,** and the count's title says both numbers. The count reads the same function as the list: with the line open it counts everything, and shows no "+3" (Michael, 2026-12-08).
- **Ctrl+| from the rail opens the panel first.**

### the tab and the tray

- **The tab's count and its gold mark stay whole.** `tabState` (`ui/src/favicon.ts`) still takes everything that waits.
- **The tab's title leads with its pressed tags,** as "music · (5) mega · fortyfive", so two tabs on different tags are told apart and the count still reads as the whole.
- **The tray is untouched.** It is the service's, and the service does not know what a tab has pressed.

### the project's page

- **A "Tags" field,** near the name (`ui/src/components/ProjectDetail.tsx`): each tag a chip with a control that takes it off, one input that adds what is typed on Enter, and the tags other projects hold offered as buttons beneath, each adding itself.
- **A change is saved at once,** through the change route with the one tag added or taken off, as the star is. There is no Save, and nothing is disabled while the page is stale or waits on a save. A refusal shows in the page's error line, and the chips follow the project as the stream gives it.
- **It is the working contexts' field in form** (`ContextsField` in `ui/src/components/Naming.tsx`), without the control that makes a chip first, the first chip's title, or a draft taken at a submit. Whether the two share one component is the implementer's, by whichever is smaller.
- **Tags show nowhere else.** Not on the tree's row, which has no room at 200px.

### kept for the tab

- **A reload keeps the pressed tags, and a new tab starts with none,** though a tab the browser duplicates from this one, or restores after it was closed, starts with a copy.
- **A browser that keeps nothing starts with none.**

### the key

- **Ctrl+|** is Ctrl and Shift with the physical key `Backslash`, and no Alt, matched by its code as the other four are.
- **It opens the pop-out and puts the cursor in it,** from anywhere on the page, the reply box included. Pressed again, it closes it.
- **It does nothing while a dialog is open,** and nothing while there is no control.
- **The keyboard shortcuts item lists it** under Anywhere.

## what does not change

What the service puts in the needs-you list, and its order. The tray. The tab's count and mark. What the filter matches. The register dialog. Launching, adopting and archiving. A project's page beyond the one field. The rail's wider redesign, which is `the-collapsed-side-panel-is-useless`.

## calls that are the planning agent's

Told to Michael on 2026-12-08, who took them as a starting position, and his to reverse:

- Several pressed tags keep a project holding any of them, not all.
- A project with no tag has no row while a tag is pressed, and there is no toggle for the untagged.
- The filter's box does not read tags.
- A tag is kept as typed, so `Music` and `music` are two tags; the offered buttons are the guard.
- The rail follows the pressed tags, with "+3" under its count.
- Ctrl+/ walks the needs-you list as shown.
- The tab's title leads with its pressed tags.
- A pressed tag no project holds any more is dropped.
- Escape in the filter's box and its clear control leave the pressed tags alone.
- The control sits on the "Needs you" heading's line, and says "music +1" when closed.
- The glyph is `sell`.

## what it costs, told to Michael

- A project registered while a tag is pressed has no row until it is tagged or the tag is let go. Registering opens its page, where the field is.
- The tab's mark is gold for something waiting elsewhere, while he works in one tag.
- Tagging 24 projects is a visit to each page.
- Closing a tab loses its pressed tags, unless the browser restores the tab.
- A conversation opened from the line has no row in the tree.

## to bring back, not decide

- **Whether the checks' Chromium hears Ctrl+|** from the page, the reply box and the rail, and anything known to take it in Firefox, LibreWolf or GNOME. Michael confirms his own browser by hand. The plain key, Ctrl+\, is by the planning agent's recollection 1Password's fill key where that extension is installed, which is worth confirming; the shifted one is not known to be taken.
- **Whether the change route can tell `tags` left out from `tags` given empty.** `name` and `starred` are pointers there. If `dd` cannot do the same for a list, say so before building: a star must never empty a project's tags.
- **Whether the first line holds both at 200px,** with a count of two digits and "music +1". If it does not, say what gives way.
- **Anything larger than its line here:** the pop-out's third side, the key's reach into the pop-out, and the list as shown reaching the Ctrl+/ handler in `ui/src/App.tsx`.

## brought back, and ruled

All on 2026-12-08, before the page was built. The evidence is `probes/project-tags/probe.mjs`.

- **Ctrl+| is kept.** The checks' Chromium hands the page Ctrl and Shift with code `Backslash` and key `|` from the page, the reply box and the rail, and types nothing into a draft. Nothing in Mozilla's list, in GNOME 50.1's bindings, or in Michael's LibreWolf profile on this machine takes it. Ctrl+\ is 1Password's "Fill in Browser" on Windows and Linux, by its own shortcut page. Michael confirms Ctrl+| in LibreWolf by hand.
- **`dd` tells `tags` left out from `tags` given empty:** a `*[]string` is nil when the key is left out, empty for `[]`, and `null` is refused. The change route's field is a pointer, as `name` and `starred` are.
- **The first line does not hold both at 200px as the page stood.** It has 171px; "Needs you (12)" takes 101 and the control with "music +1" 86, so the heading and the word each wrapped to two lines, at 220px too; at the default 280px it fits. Michael: the name gives way, as "the control" above says; the control shows as pressed whenever a tag is; and the one-tag case is measured in the probe and the side suite's 200px step.
- **`PopOut` gains an optional `open` and `onOpenChange`,** so Ctrl+| opens and closes it, from the rail once the panel is open. The other pop-outs keep their own state. Ctrl+| pressed while there is no control does nothing, now or later: nothing is left waiting to open it, as the filter's key leaves nothing waiting.
- **The line's open flag is kept in memory beside the pressed tags,** not stored, so a reload closes it and collapsing to the rail does not. One function there says what the list shows, and the list, the rail's count and Ctrl+/ read it.

## how it is shown

**In Go tests:** tags cleaned on the way in; a change of tags alone leaving the name and the star, and a star alone leaving the tags; two adds one after the other both landing; a remove; adding a held tag and removing an absent one changing nothing; the refusal for a change that names nothing; a registry with no tags reading as before and writing no key; tags kept across a restart; and `tags` on the wire.

**In the side suite,** with projects some of which hold tags, and conversations waiting inside and outside them:

- no control before any project holds a tag, and the control once one does;
- one tag pressed: only its projects, each fold as it was and its control live, the starred group, and a row dragged to a new place;
- two pressed: the projects holding either;
- the filter typed while a tag is pressed: only within those projects; Escape clearing the filter and leaving the tag; and a tag's name typed in the box finding nothing by it;
- the needs-you list: its rows and its count narrowed, and the line with how many wait elsewhere;
- nothing waiting inside: the line alone, with no "nothing waiting."; nothing waiting anywhere: "nothing waiting." and no line;
- the line opened: those conversations listed, and one opened from it; closed again; and a reload closing it while keeping the tags;
- Ctrl+/ walking only what is shown, and the others too while the line is open;
- the tab: its title leading with the tag, its count whole, and its mark gold with something waiting only elsewhere;
- the rail: its marks, its count, "+3" and the count's title;
- a selected conversation in a project the tags hide: still open, and the panel not scrolling to look for it;
- a second page starting with none, and each page keeping its own across a reload;
- a pressed tag taken off its last project from a second browser: dropped, and the panel whole;
- Ctrl+| from the page, the reply box and the rail; pressed again; nothing in a dialog; nothing while no project holds a tag; and the shortcuts list with its count;
- at 200px: the heading and the control on one line, with one tag pressed and with two, the "+1" and the glyph whole and the name shortened; the pop-out inside the window; and the line.

**The Tags field,** in the suite that already covers the project's page, or the side suite if none covers its name field; say which:

- a tag added by Enter, one added from an offered button, and one taken off, each saved at once and followed by a second browser from the stream alone;
- a tag typed with spaces around it, and one typed twice;
- a refused change shown on the page.

## how it is run

- **The smallest change that does it.** If a part wants a new mechanism, stop and say so.
- **Starting positions.** Where the control sits, what it says when closed, the line's wording, the title's form, the chips' look and the key are all Michael's to move after trying, without a new plan.
- **The tree holds only this batch before the first pass.** This planning's changes to the spec, the roadmap and the journal are Michael's to commit first. A review of the page batch that also saw the board's cleanup drew findings on both (journal, 2026-12-08).
- **The gates:** `make test`, all of `make checks` from a disposable copy, and terminus on the working tree. `make checks` is run again on the final tree, after the last review fix, or the handoff names the suites the fixes could not have touched. Nothing an adapter does changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A batch fixes only what it changed. A blocking finding on code this batch did not change gets a card, or a clause proposed for the canon, and is not fixed here. A second finding in one function stops the fixing.
- **Findings already listed are listed at handoff with no question to him.** They are in the journal: 2026-12-04 for archive's two, 2026-12-07 for the changelog's bold lead and the naming dialog's hidden type, and 2026-12-08 for the filter's removed type and the spec's two built paragraphs. Two have cards: `the-background-badge-does-not-say-last-known` and `the-round-trips-answer-questions-they-did-not-check`.
- **Write the guide from the code, not from this card.** Three findings on the filter were the guide saying more than the code does about a corner, each taken from the plan's own sentence.
- **Documents:** the guide's project fields, HTTP table and registry section; its side panel, where "never filtered" becomes true of the filter only; the needs-you list, the rail, the tab's title, the project's page, the shortcuts and what the browser keeps; the glossary, for "Tag"; the README's Keys list, and its picture only if it changes, which it should not, since the readme suite's workspace holds no tag; the checks guide; and a `FEATURE` in the changelog.
- **One handoff,** for Michael to try and commit, with the scratch removed.
