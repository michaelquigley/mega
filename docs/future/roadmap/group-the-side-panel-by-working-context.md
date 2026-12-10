---
title: group the side panel by working context
state: evaluating
created: 2026-12-08
tags: [feature]
---

A way of looking at a project's conversations gathered under the pieces of work they are on, in place of the one flat list.

**Where this stands, 2026-12-10.** Built and committed in `30c0e45`, and in evaluating. During the build Michael ruled two things the plan below does not have: under the filter a conversation shows only under the headings whose names hold a word typed, and under all of them when none does; and in a needs-you row the project's name gives way before the title.

Captured by the planning agent from `conversation-metadata`, where it is named as later work, so that it outlives that card.

## what Michael said

On putting conversations under a level named for their work, 2026-12-05: "when we want to deal with `hand-off-between-conversations`, that kind of grouping might be helpful. it might also be a limitation if we want to be able to form collaborations between agents as separate organizational scheme on top of the agents list. it might also be that those collaborations are ephemeral."

## the thinking so far

- **It is a view, and nothing stored.** A conversation holds its working contexts; grouping reads them. It can be turned off, and the flat list is still there.
- **A conversation with several contexts shows under each,** as a label does and a folder cannot. A planning conversation kept across pieces of work belongs in every group it has worked on, which is why a tree that stores the grouping does not hold.
- **Most groups would hold one row.** A project has three to five conversations, and an implementer has one context. The filter already answers "show me everything on this piece of work", by typing its name.
- **It is the spec's provisional work group.** What the spec said of it is below, under "from the spec".

## open

- Whether it is wanted once the filter has been used for a while.
- Where a conversation with no working context goes.
- What reordering by drag means inside a group.

## from the spec, 2026-12-09

The spec, `docs/future/mega.md`, was split on 2026-12-09: what was built went to `docs/current/design.md`, and what was not went to the cards it belongs to. This is what it said of grouping, in its own sentences.

A named work group was the provisional form of a conversation's working contexts; grouping the list by working context is a later view of it, and its interactions are still to be worked out. Grouping never implies a pipeline engine, and mega never merges model contexts because it groups their conversations.

Open, from the spec's list: group interactions.

## ruled, 2026-12-09

From the side panel's design conversation, with `confusing-conversation-labels`, which holds what a conversation is called.

- **The side tree is `project > context > conversation`.** Michael, shown his own open rows with the work leading each: "i kind of like your nested context idea". And then: "i think i kind of like this concept of `project > context > conversation` with name being a final qualifier."
- **A conversation shows under each working context it holds.** The planning agent offered showing it once, under its first. Michael: "even if the design agent is contained in multiple contexts... that's actually fine in practice, i think. they don't usually collect more than ~5 at most. but a design agent is usually only working on one context at a time, currently."

### calls that are the planning agent's

Told to Michael on 2026-12-09, and his to reverse:

- **A working context always has its heading,** with one conversation under it or several, so an implementer launched or archived moves nothing else.
- **A conversation with no working context sits directly under its project,** as every row does today. This answers "where a conversation with no working context goes", above.
- **There is no switch, and no flat list beside it.** This is the tree. It reverses "it can be turned off", above. Nothing is stored: the headings are read from the conversations, in the order the project's conversations first name them.
- **A row under a heading leads with its role and then its name.** The plan below makes the role the type glyphs, for every row.

### what it costs, told to Michael

- **Height.** His six open projects take 15 lines where they take 12 today.
- **A conversation on several working contexts is several rows,** and each shows its mark and its selection.
- **A finished working context keeps its heading** while a conversation still holds it. Taking the context off the conversation clears it.
- **A third level of indent,** which is tight at 200px. `a-denser-side-panel` has the indent.

### still open

- What reordering by drag means under a heading.
- Whether a working context folds, as a project does.
- "Most groups would hold one row" still holds: five of his six open working contexts held one conversation on 2026-12-09. He took the tree knowing it.

## the plan, 2026-12-09: the second handoff

The tree and what a conversation is called, as one handoff, with `confusing-conversation-labels`, which holds the rule for what a conversation is called. After the rail and the colours, then `a-stale-page-says-so-once`, which was put before this one on 2026-12-10, and before the rest of the pass on `a-denser-side-panel`. This card is the plan; there is no work order.

### in the service

- **`Title` in `internal/model/conversation.go` follows the new order:** the first working context, with " · " and the name after it when there is one; else the name; else the types in words; else the harness. It is still the one place.
- **Everything that reads it follows:** `title` on the conversation read, what holds the shutdown gate, and the two refusals that name a conversation (`internal/service`).
- **Nothing the registry or a log holds changes,** and nothing is converted. What a conversation is called is worked out, as before. A launch stores a name as it does today.

### on the page

- **The side tree is three levels.** Under a project: first its conversations that hold no working context, in the project's order; then a heading for each working context its active conversations hold, in the order they first name them (`heldContexts` in `ui/src/naming.ts` already gives it), with each conversation that holds it beneath, in the project's order.
- **A heading is the working context's name,** in the mono face and the text colour. It is not a control: it does not fold and is not pressed.
- **A conversation's row is one line, the same wherever it sits:** its mark, its type glyphs, its name, then the left-off arrow, a turn's time and `2 bg`. With no type and no name it says its harness, as "claude session". The row's second line and the types at the right edge are gone.
- **A conversation under several headings is several rows.** Each shows its mark and its selection, and the panel brings the first into view.
- **A row is dragged within its own list,** under its heading or among the project's unheaded rows, and moves the conversation in the project's order, as today. It lands nowhere in another list.
- **The filter matches as it does,** on what a conversation is called, its working contexts, its types and its project. A conversation it keeps shows under each of its headings.
- **A working context added goes first,** in both dialogs (`ContextsField`). "Make first" stays.
- **The header and the project's page** show what the conversation is called, its type glyphs, and its working contexts after the first (`unsaid`, which today compares against the title and must not).
- **The needs-you row gains the type glyphs,** before what the conversation is called, so two unnamed conversations waiting on one working context are told apart.

### calls that are the planning agent's

Told to Michael on 2026-12-09 with the plan, and his to reverse: the row's role as glyphs and not words; the unheaded conversations first; a heading that is not a control; the filter showing a kept conversation under every heading it holds; and the glyphs on the needs-you row.

### what it costs, told to Michael

- In the launch dialog, working contexts typed one after another end in the reverse of the order typed, since each added goes first.
- A row that holds only type glyphs has no words on it. Its title says them.

### to bring back, not decide

- **Whether the filter reads badly** with a kept conversation under headings the typed words do not match. If so, say what you would show.
- **The needs-you row at 200px,** where the title already gives way to the project's name.
- **Anything larger than its line here.**

### how it is shown

- **Service tests:** each step of the rule, with the name after the context; the gate's blocker and the refusals carrying it; a registry read and written with nothing changed in it.
- **In the side suite:** a project with unheaded conversations and two working contexts, in the order above; one conversation under two headings, selected in both and its mark in both; a row with types and a name, with types alone, and with neither; a heading that takes no press; a drag within a heading's list moving the conversation, and none across lists; the filter by a working context; a context added in the change dialog going first, the conversation called by it in a second browser from the stream alone; the header and the project's page; two unnamed conversations waiting on one context, told apart in the needs-you list; the tree at 200px.
- **In the panel suite,** the dialogs' contexts field: one added goes first, and "make first" still works.

### how it is run

As the first handoff is, by `the-collapsed-side-panel-is-useless`: the smallest change that does each part, `make test`, all of `make checks` from a disposable copy on the final tree, terminus to `clean`, findings by the rule in `AGENTS.md`, no `make e2e` since no adapter changes, and one handoff.

- **A fix covers its kind, not only the instances a finding names.** Added on 2026-12-10, from the first handoff, where a fix for three stale comments left a fourth for the next pass, and a fix for the count's name was checked in one of its two forms. Before returning a fix, search the batch's files for the rest of its kind, and check every form of what was fixed.
- **The guide is swept for what the batch changes.** For each thing the batch redraws or moves, search `docs/current/` for its words, its colour and its place before the first review, since the guide says how things look in many scattered sentences and a review finds the missed ones one pass at a time.

Documents, in the same change: `docs/current/design.md`, where a conversation is described and where the navigator is, since this changes what mega does; the guide, wherever it says what a conversation is called, the row, the tree, the filter and the dialogs, with the HTTP reference for `title`; the glossary's "Name", "Working context" and "Mark"; the checks guide; the README's picture; and a `CHANGE` in the changelog.
