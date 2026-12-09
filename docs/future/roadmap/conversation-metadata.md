---
title: conversation metadata
state: evaluating
created: 2026-12-01
tags: [feature]
---

it would be useful if we had the ability to use tags or other conversation metadata to filter and search for conversations. 

it would be useful if we had the ability to slap something like an `archived` tag on a conversation so that we hang onto it, but it's no longer in the active list. 

it would be useful if we had the ability to add notes.

it would be useful to be able to see the opening prompt in a search.

## folded in: retired conversations, 2026-12-02

Michael's card of 2026-11-19, "retired conversations", in full: "it would be nice to have some place to park conversations that have been "retired"." It asks for what the `archived` paragraph above asks for, and he combined the two on 2026-12-02.

## linking conversations, 2026-12-02

Michael, 2026-12-02: "i do think that `conversation-metadata` card is fairly important. that could also be used to link conversations for agent handoffs."

Asked the same day whether links belong in the first cut: "we can leave links out of the first cut." So the first cut is what the operator says about one conversation, and whether it is kept off the active list. Links come after.

A link is a relation to another conversation, beside what one says about itself. Two cards meet that: `hand-off-between-conversations`, which records one row saying a message was sent and nothing more, so as not to prejudge the larger question, and `agents-roles-and-lifecycles-in-a-project`, which is that question.

## notes from the planning agent, 2026-12-02

What the tree holds, for the design conversation:

- **A conversation already carries two things the operator set:** a name and a label (`internal/model/conversation.go`). A project carries a star. Nothing else is the operator's own word.
- **Removing a conversation is the only way to take it off the list,** and it deletes the log. The native session stays with the harness.
- **The registry is where this would live,** and from `v0.1.0` a change to what it holds owes a conversion or a stated rule.
- **The opening prompt is in the log and nowhere else.** A search over it reads logs, or the registry gains a copy. The last-instructed mark leans on start-up's full read in the same way, as `start-up-reads-every-log` records, and conversations that are kept instead of removed are what makes that read grow.
- **`harness-session-names` is kin:** it pushes the name a conversation already has into the harness's own session.

## a first shape, 2026-12-02

From the planning agent, for Michael to push on, with his rulings of the same day worked in. It is shaped here on the card, as "usage" (a card closed on 2026-12-08) was. There is no spec unless it proves to need one. It lands after `v0.1.1`, and its shape, the side panel's part in it and search are still being refined: nothing here is ready to build.

### what is already there

- **One label.** A conversation may have a label, edited beside its name in the rename dialog and shown as a tag in the side tree and the header. It is optional today, and stays.
- **The start of the opening prompt.** A conversation's default name is the first line of its opening prompt, shortened, until the operator renames it.
- **No way to find a conversation** but reading the tree.

### step 1: archive

The smallest piece, and the one that removes a loss: today the only way off the list deletes the log.

- **An archived conversation is kept whole,** its log and its native session, and leaves the side tree, the needs-you list and the rail. Its project's page lists it under "Archived", where it can be opened, read, and brought back.
- **Only a conversation at rest can be archived:** no runtime and no pending request, the test the shutdown gate already makes. Unread output does not stop it, and an archived conversation raises no attention.
- **It takes no prompt and starts no runtime until it is brought back.** So archived is a state with rules and not a tag: a tag could not promise that. Michael, 2026-12-02: "strict is fine."
- **The registry gains one field,** when it was archived. A registry without it reads as nothing archived, which is the stated rule; no conversion.
- **Removing stays what it is,** for a conversation that is really to go.

### step 2: tags, and a filter

- **Tags sit beside the label.** Michael, 2026-12-02: "i think having an optional label is still useful alongside the tags... but it should be optional." So the label is unchanged, one optional name for what a conversation is, and tags are a list of the operator's own words added beside it. The registry gains the list; one without it reads as no tags.
- **A filter box in the side panel** narrows the conversations to those whose name, label or tags hold what is typed. Pressing a tag filters by it. Where the box sits depends on the side panel's layout, which "the side panel's header and footer stay in place" (a card closed on 2026-12-08) changes.

### step 3: notes, and the opening prompt

- **A note** is free text the operator keeps on a conversation, edited where the name is.
- **The registry keeps the start of the opening prompt,** written when a conversation is made. Existing conversations get theirs once, at a start-up, from the read of every log that start-up already makes. The filter then matches notes and opening prompts too, and says which it matched.

### out of the first cut

Links between conversations, on Michael's word. Pushing names into the harnesses, which is `harness-session-names`. Searching the history itself. Not reading an archived conversation's log at start-up, which is where `start-up-reads-every-log` would begin.

### search, to be discussed

Michael, 2026-12-02: "we should also discuss search... search would be a powerful feature in the sidebar."

The filter above is the small form of it: it matches what the registry holds, in the page, as it is typed. Search in the larger sense reads what was said, and that is in the logs, 212 MB of them on this date, which only the service can read. Two things it would settle before it has a shape:

- **What is being looked for:** a conversation, by something remembered from it, or a moment in one, to go back to.
- **What is read:** prompts and replies only, or what tools printed as well, which is most of a log and most of its noise.

A first position, not a design: one box, where typing filters at once on names, labels, tags and notes, and asking for more has the service read the logs for the words and list the conversations that hold them, archived ones included, each with the line it matched. No index to begin with; the logs are read when asked.

### how it goes from here

Michael, 2026-12-02: "i think we keep refining the shape of the conversational metadata and also the side panel support, and it lands after `v0.1.1`." So no step goes ahead alone. The order of the steps above is the planning agent's and is open with the rest.

## search over what was said is deferred, 2026-12-02

Michael, asked whether search is for finding a conversation or a moment in one: "i think it's primarily the first, but it's also the second. i've never had the ability to search all of my conversations, so i can't cite an easy example of how i might use it... but i suspect it would be highly powerful to search conversations within a project, within specific tagged/filtered conversations, or potentially across all conversations in all projects." And: "i suspect we might need to build some sort of background indexing subsystem to accomplish that, though... so that might be a feature we defer until we've worked out the metadata and the side panel, first."

- **Deferred** until the metadata and the side panel are worked out. The first cut has the filter over what the registry holds, and no search of the logs.
- **It finds conversations first, and moments second.** A result is a conversation with the line that matched; going to that line is the second part.
- **Its scope is what the side panel is showing.** His three scopes, a project, a tagged or filtered set, and everything, are the filter's own. So search is the filter's box asked to read further, over whichever conversations the filter has left, and the first cut's filter should be built as the thing search will later extend.
- **An index may not be needed.** Measured on this date on Michael's workspace, 35 conversations and 218 MB of logs, with the files already in memory: a plain scan of every log for a phrase took 0.04 seconds, and 0.11 ignoring case. That is a scan of raw lines, not a search that knows a prompt from a tool's output, and a cold disk is slower. But it puts a background indexing subsystem a long way off: at ten times the logs a scan is about a second. When search is shaped, it starts from reading the logs when asked.
- **Whether tool output is read** waits with the rest.

## tags leave the first cut, 2026-12-02

Michael, asked what he would tag: "to be fair, the `design`, `planning`, `implementation` 'types' remove a big chunk of the need to tag. the `archive` removes another. we might end up pulling in ranger roadmap item slugs as tags... ranger is currently working on a massive `v2` re-write that aims towards further integration with mega, in general."

- **No free tags are built now.** The label says what a conversation is, and archive says whether it is active. What is left for a tag to say is which piece of work a conversation belongs to, and that already has a name: the roadmap item's slug.
- **So the tag that matters is a link from a conversation to a roadmap item,** and its shape waits on ranger's v2. Ranger has the same link from its side, on its card `link-an-item-to-its-design-conversation`: an item pointing at the conversation where it is being designed. The two are one join, to be drawn once.
- **Step 2 above is smaller for it:** the filter stays, over names and labels, and the tags go. What "tags sit beside the label" said there is superseded.
- **The first cut is now** archive, a note, the opening prompt kept for the filter, and the filter itself, with the side panel's layout beside them.

## types are not exclusive, and the note waits, 2026-12-02

Michael: "to be fair, the `design`, `planning` and `implementation` types should not be mutually exclusive... there are plenty of times i combine design and planning, or even all 3 types." And, of notes: "let's leave the note out until we've settled the basic shape, first."

- **The note is out of the first cut.** Step 3 above keeps only the opening prompt.
- **A conversation may be of several types at once.** What mega has today is one free-text label, typed into the rename dialog, with the placeholder "Label, such as planning". It can hold one thing, and it cannot be given when a conversation is launched.
- **It is not being used.** Read on this date, labels only: none of the 35 conversations in Michael's workspace has one. So the types he speaks of are how he thinks of his conversations, and not yet something mega holds. Making them real is more than allowing several: they need to be choosable where a conversation starts.
- **The first cut is now** archive, types, the opening prompt kept for the filter, the filter, and the side panel's layout. Open on types: whether the set is fixed at those three or is the operator's own list.

## the types are the operator's list, 2026-12-02

Michael, asked whether the set of types is fixed or the operator's own: "yes. i think the list should be configured by the operator, but should default to our list when nothing is configured."

- **The list is named in mega's config,** and is `design`, `planning` and `implementation` when the config names none.
- **A conversation holds any number of them,** chosen in the launch dialog and changeable afterwards.
- **The free-text label goes,** since types are what it was for. A registry that holds a label is read as holding that one type, which is the stated rule for older registries. This was the planning agent's proposal alongside the question, and his "yes" was to the whole of it.
- **To settle when it is built:** what a conversation shows when it holds a type the config no longer names.

## archived conversations are on the project's page, 2026-12-02

Michael, asked where archived conversations live: "the project's page sounds like a reasonable place to find (and potentially re-activate?) archived projects." He meant archived conversations, and said so when asked; archiving a whole project is not on this card.

- **An "Archived" section on the project's page,** under its active conversations, lists each archived conversation with its types and when it was archived.
- **From there one is opened to read, or re-activated,** which puts it back in the side tree and lets it take a prompt again.
- **The side tree shows none of them.** The filter may reach them later; that would be a second way in, not the only one.

## the filter sits above the projects, as a trial, 2026-12-02

Michael, offered the filter above the projects, at the very top, or behind a footer item: "my instinct would be to put the filter at the very top of the panel... but let's try it your way, filtering only the projects."

- **The filter's box sits below the needs-you list and above the projects,** in place at the head of the region that scrolls, with the type toggles beside it.
- **It narrows the projects only.** Conversations that do not match are hidden, and a project with none folds away while the filter is on. The needs-you list is never filtered, so nothing waiting is hidden by a filter left on.
- **It is a starting position.** His instinct is the very top. If it reads wrong in use, moving it is a placement change and needs no new ruling.

## the opening prompt is left for search, 2026-12-02

Michael, asked whether the filter should match the opening prompt in this cut: "leave it for search."

- **The filter matches a conversation's name and its types,** and nothing else. A conversation's default name is already the first line of its opening prompt.
- **The registry keeps no copy of the opening prompt.** Search, when it is built, reads the logs, and the whole prompt is there.
- **So the first cut stores two new things and no more:** when a conversation was archived, and its types.

## the shape as settled, and three handoffs, 2026-12-02

From 2026-12-05 a reader starts at "where this stands", the last section of the card. This section gathered the rulings of the dated sections above it, and is still right about the two handoffs that are built; its third is superseded there.

Michael, on how it is built: "three handoffs is fine." Each is handed off, tried and committed before the next is planned.

1. **The side panel's layout.** "the side panel's header and footer stay in place", which has its plan.
2. **Archive.** "archive a conversation" (a card closed on 2026-12-08), which has its plan.
   - An archived conversation is kept whole, its log and its native session, and leaves the side tree, the needs-you list and the rail.
   - Only a conversation at rest can be archived: no runtime and no pending request. It takes no prompt and starts no runtime until it is re-activated.
   - Its project's page lists it under "Archived", with when it was archived. From there it is opened to read, or re-activated.
   - The control sits beside "Remove from workspace" in the conversation's More menu. Removing stays what it is.
   - The registry gains when a conversation was archived. One without it reads as nothing archived.
3. **Types, and a filter.** Not yet planned.
   - The list of types is named in mega's config, and is `design`, `planning` and `implementation` when it names none.
   - A conversation holds any number of them, chosen in the launch dialog and changeable afterwards. The free-text label goes, and a registry that holds a label is read as holding that one type.
   - A filter's box sits below the needs-you list and above the projects, with the type toggles beside it. It narrows the projects only, by name and by type. Its place is a trial: Michael's instinct is the very top of the panel.

**Left out of this cut,** each by his word: notes; free tags; the link from a conversation to a roadmap item, which waits on ranger's v2; search over what was said, which the filter's box is to grow into; the opening prompt, which search will read from the logs; links between conversations; and pushing names into the harnesses, which is `harness-session-names`.

## a note for the second and third handoffs, 2026-12-02

From the review of the first handoff. The side panel now brings a newly selected conversation's row into view, and it keeps trying until that row is in the tree (`reveal` in `ui/src/components/Sidebar.tsx`). While it waits, each redraw scrolls the needs-you list back to the selection. Today every conversation has a row once its project unfolds, so the wait ends.

Both later handoffs make a selected conversation with no row in the tree: an archived one opened from its project's page, and one the filter has hidden. Their plans must say that the wait ends for a selection the tree does not show.

## telling conversations apart: thinking, 2026-12-05

The third handoff is not planned yet. Before it was, Michael raised what it does not answer: "if i have multiple implementation agents in a project, how will we differentiate them. with ranger v2 in horizon, i think we'll have reasonably clear identifiers for work streams, and we might want to use those. but i'd also like to be able bring up ad-hoc design assistants for exploring concepts before it even gets into ranger." And: "we should spend a few cycles thinking about these issues and how this will look/work in the side panel." This section is that thinking, and decides nothing.

### what the workspace shows

Read on this date, names only: of the 37 conversations in Michael's workspace, sixteen share four names: "planning" five times, "implementer" five, "design" four, "combined" twice. No conversation has a label.

So the name is doing the type's job, since nothing else can be set when a conversation starts. Within a project that works while there is one of each. Two implementers are both "implementer". And what a conversation is working on is recorded nowhere.

### three things a row has to say

- **What it is:** design, planning, implementation, or several. The types settled above.
- **What it is on:** the piece of work. Nothing holds this today.
- **Whether it needs him:** the mark, which exists.

Once types say what a conversation is, the name is free to say what it is on.

### where the name for a piece of work comes from

- **From ranger, when the work is there.** Ranger's v2 convention is built and in use on ranger's own repository. An item is a directory, `docs/future/<slug>/`, and its slug is its identifier. A plan lists stages by name, and an implementer posts a stage's status. So an implementer's work is an item, or an item and a stage.
- **From the operator, when it is not there yet.** An ad-hoc design assistant explores a concept that has no item. Its work is a phrase he types. If the concept becomes an item, the same conversation is then that item's design conversation, which ranger's `link-an-item-to-its-design-conversation` asks for from its side.
- **So the work is optional, starts as a phrase, and can be pointed at an item later.** Mega would hold the pointer and never a copy of the item.

### lifetimes differ

A planning conversation is long-lived and crosses many pieces of work: the one that wrote this crossed a triage, a batch of fixes, a tag and three handoffs. It has no single piece of work. An implementer has one and is short-lived. An ad-hoc design assistant has one concept, and either ends or becomes an item's design conversation.

### what running two at once adds

Two implementers at the same time in one checkout collide, which is why Michael has run them one after another. Ranger has `parallel-work-across-worktrees` in horizon, and the hub epic took from CodeAF that each piece of work wants its own copy of the repository. In that world, where a conversation works is part of what tells it apart, and the item's slug, a branch and a worktree would likely share one name. In mega today a project is one checkout.

### in the side panel

A project today has three to five conversations. A flat list where each row leads with what the conversation is on, and its types follow, may be all it needs:

```
mega
  ● planning                       design · planning
  ◐ archive-a-conversation         implementation
  ● types-with-a-filter            implementation
  ○ what would search index?       design
```

Grouping conversations under their piece of work is the other shape. It is the provisional work group the spec had, now on `group-the-side-panel-by-working-context`, and it adds a level to the tree for rows that mostly come one to a group.

### open

- Whether implementers run at once or one after another, since that decides whether a piece of work is only a name on a conversation or something mega has to know about, with a checkout of its own.
- Whether what a conversation is on is its name, better asked for at launch, or a field of its own that can point at a ranger item.
- What the third handoff becomes: types alone are still right, but the launch dialog and the row change with the answers.

### one after another for now, and what grouping would cost

Michael, the same day: "for now i imagine them working one after the other... but when we get to a place where we've got worktrees in the mix, we're probably going to be running multiple implementers in the same project." And on putting conversations under a level named for their work: "when we want to deal with `hand-off-between-conversations`, that kind of grouping might be helpful. it might also be a limitation if we want to be able to form collaborations between agents as separate organizational scheme on top of the agents list. it might also be that those collaborations are ephemeral."

So a piece of work is a name on a conversation for now, and mega does not have to know more until worktrees arrive. On grouping, the planning agent's thinking, which decides nothing:

- **Being on a piece of work and collaborating are two different things.** The first is a fact about one conversation. The second is between conversations, can cross pieces of work, and ends.
- **A tree cannot hold the second.** A planning conversation works with each implementer in turn, so under a tree grouped by work it belongs in every group. The conversation that wrote this is the case: one planner, four implementers in three days, each gone when its handoff was committed.
- **So keep what is stored to facts, and let the arrangements be ways of looking.** The facts would be what a conversation is on, where it was started from, and what was handed to which conversation. Grouping by work is then a way to view the list, and can be turned off. A collaboration is read from the hand-offs between two conversations, and fades when they stop or one is archived. Nothing has to be declared, kept up, or taken apart.
- **"Started from" may be the first relation worth having.** Today a planner writes a prompt in a code block and Michael carries it to a new conversation. Launching from that block would start the implementer with it and record where it came from, so the implementer's reports have somewhere to go by default. That is `hand-off-between-conversations` with its target known.
- **The tax, measured.** Across the three handoffs this conversation planned, Michael pasted about twenty implementer returns in and about twenty replies back.

Open: whether a collaboration is always a conversation and the one it briefed, or can be formed between conversations that did not start that way.

### working contexts

Michael, asked whether a collaboration is always a conversation and the one it briefed: "conversations almost always share one or more working contexts... i may keep a design agent like yourself around across multiple pieces of work, bringing implementers in as needed. i don't know that i would bring unrelated conversations together."

That gives the thing its name, and changes the thinking above in one place: what a conversation is on is not one thing.

- **A conversation has working contexts, none, one or several.** An implementer has one. A design conversation kept across pieces of work gathers several, at once and over time. An ad-hoc assistant has one that may never be in ranger.
- **A collaboration is conversations sharing a working context.** It needs no relation of its own, and nothing unrelated is ever brought together, so there is no second scheme to keep. This replaces "started from" as the first relation: starting an implementer from a design conversation is one way two conversations come to share a context, and not the only one.
- **A working context is a name:** a ranger item's slug when the work is there, a phrase when it is not. It is the tag the earlier section put off, with a meaning: tags that name pieces of work, several to a conversation.
- **Hand-off follows from it.** The conversations a message is most likely meant for are the ones that share a context with the sender.
- **Grouping by working context is a view,** and a conversation with several shows under each, as a label does and a folder cannot.

In the side panel, with the name no longer able to stand for the work on a conversation that has several:

```
mega
  ● planning            design · planning      archive, types-with-a-filter
  ◐ archive             implementation         archive
  ○ search ideas        design                 what would search index?
```

Open: how a working context leaves a long-lived conversation when its work is done, and whether this is part of the third handoff or its own.

### how a context leaves a long-lived conversation

Asked whether a finished context should be removed by hand, fade, or stay as history, Michael answered a question underneath it: there is no formal way a long-running design conversation ends, and he would be open to one. A process is proposed on `agents-roles-and-lifecycles-in-a-project`, in a section dated 2026-12-05. Its answer for this card: a long-lived conversation's working contexts are handed to its successor when it is wound down, and one whose work is finished is not carried over. Within one conversation's life, a finished context can stay as history.

## where this stands, 2026-12-05

A reader starts here. Everything above is the record of how it was reached, in the order it happened, and this section replaces it where they differ.

### built

1. **The side panel's layout,** committed as `bbbd6ae`: the needs-you list and the footer stay in place, and the projects scroll between them.
2. **Archive,** committed as `6c23bb7`: a conversation is kept whole, leaves the side panel, and is read or re-activated from its project's page.
3. **Types and working contexts,** committed as `bc317bb`, on `types-and-working-contexts`: a conversation holds both, chosen at launch and changed from its More menu, and shows them the same way wherever it appears.
4. **A name is optional,** committed as `47948dd`, on `a-name-is-optional`: a conversation with no name is called by its first working context, else its types, and every place shows only the contexts its title does not already say.

The first two cards are in evaluating.

### ruled by Michael, not yet built

- **Types.** The list is the operator's, named in mega's config, and is `design`, `planning` and `implementation` when it names none. A conversation holds any number, chosen in the launch dialog and changeable afterwards. They replace the free-text label, and a registry that holds a label is read as holding that one type.
- **A filter** in a box below the needs-you list and above the projects, narrowing the projects only. Its place is a trial; his instinct is the very top.
- **Implementers run one after another for now.** Several at once comes with worktrees, and is not designed here.
- **Conversations that work together share a working context,** and he would not bring unrelated ones together.
- **Working contexts are in.** Michael, 2026-12-05: "so by 'working context' we mean a name for the work... the ranger identity or an identity that i provide for ad-hoc work, correct? if so, i think we _have_ to include those in order to have the side panel make sense in this updated approach." Yes: a working context is a name for a piece of work, a ranger item's identity or one he gives for ad-hoc work. A conversation holds none, one or several, chosen in the launch dialog and changeable afterwards, and the registry gains the list. Two implementers are told apart by them.
- **The row.** Michael, 2026-12-05, shown five candidates rendered at 200px: "i like `E` also." A conversation's row in the side tree is its mark, its name, the last-instructed arrow, a turn's time and `2 bg` as today, then its types at the right edge, small and muted. A second line under the name, in the mono face and muted, holds its working contexts, and is there only for a context the name does not already say: the first, then `+1` for how many more. So an implementer named for its context is one line, and a conversation holding several contexts shows them.
  - **Why not the others.** At 200px a row has about 100px after its mark: 13 characters of the mono face, or eight to ten of a name. A tag for each type and context leaves no name at any width. A second line with the types spelled out reads "implementatio…" and shows no context.
  - **A type is not a word on the row.** It is a small glyph, with the word in its title. Michael: "instead of text `d`, `p`, and `i`, we might want to find tiny material icons glyphs." Shown six sets rendered at 200px: "i think i like the 'lightbulb / list / build' variant the most." So `design` is `lightbulb`, `planning` is `format_list_bulleted` and `implementation` is `build`, each at 14px. Of the others drawn, `edit` and `code` also held their shape and already mean other things in mega; `architecture`, `checklist`, `draw`, `map` and `route` went thin or muddy, and `construction` and `handyman` read as a cross.
  - **A type of the operator's own shows its first letter.** Michael: "we'll use the first letter for other types, for now." The config stays a list of names. Mega embeds each icon when the page is built (`ui/src/components/Icon.tsx`), so naming a glyph in the config would need a set mega carries, and that waits until he wants it.
  - **What it costs.** A glyph is 14px where a letter is 7px, so each type takes a character or two from the name at 200px.
- **A name says what a conversation is on, and defaults to its first working context.** Offered that, the types joined, or no change, Michael, 2026-12-05: "i think #1 probably makes the most sense." A conversation launched with no name takes its first working context, and the first line of its opening prompt, as today, when it has none. The default is taken once, at launch: changing its contexts later renames nothing, and a name he types always wins.
- **A name is optional.** Michael, 2026-12-07, after trying the third handoff: "for a lot of things the conversation context and the agent type is all i need. i still want the name, but only for special situations." A conversation is called by its name when it has one, then by its first working context, then by its types in words. Of that rule: "a reasonable starting point. we may still revise things as we progress... we're experimenting here." It reverses the bullet above in one part: a launch no longer copies the context into the name, so what an unnamed conversation is called follows its contexts. Planned on `a-name-is-optional`.
- **One representation everywhere.** Shown a table of what the header, the project's page, its archived list and the needs-you list would each show, Michael, 2026-12-07: "we should make sure that we have a consistent representation across all of those locations. otherwise, what you've come up with sounds reasonable." So a type is its glyph and a working context is its name in the mono face wherever a conversation shows them: the tree, the header, and the project's page with its archived list. The needs-you list and the rail show neither, which is the planning agent's reading and his to reverse. Types and contexts are changed in the More menu's dialog, where the name is.
- **The row's rule everywhere.** With a name optional, an unnamed conversation on one context said that context twice in its header and on its project's page, as its title and again among its contexts. Asked whether those places should leave it out as the side tree's row does, Michael, 2026-12-08: "yes... the row's rule everywhere." So every place shows only the working contexts the title does not already say. The header and the project's page have room for all of those; the row shows the first and a count.
- **The filter is kept for the tab.** Offered that, kept in the browser like the folds, or not kept, Michael, 2026-12-08: "i think keeping the filter for the tab is fine starting position." A reload keeps it, and a new tab starts unfiltered.
- **The filter's key is Ctrl+\`.** Offered Ctrl+;, Michael, 2026-12-08: "`ctrl+;` is used by the gnome desktop for the emoji picker. what about ctrl+backtick... it's on the same side of the keyboard as the side panel." It puts the cursor in the filter's box from anywhere.
- **The filter matches a project's name.** The plan had left it out, as the planning agent's call. Michael, 2026-12-08, after trying the filter: "i would expect to be able to type a project name and have the project show up in the filtered list." So a project's name is one more thing each of its conversations is matched on, and a project whose own name holds every word typed is shown even when it holds no conversation. He also confirmed that Ctrl+\` reaches the page in LibreWolf.
- **Left out:** notes; the opening prompt in the registry; search over what was said, which needs no index at today's size and is to grow from the filter's box; links between conversations as a thing of their own.

### proposed by the planning agent, not yet ruled

- **Nothing else is stored about how conversations relate.** A collaboration is conversations sharing a context. Grouping by context is a view of the list. Hand-off, when it is designed, offers the conversations that share a context with the sender.
- **How a long-running conversation ends** is on `agents-roles-and-lifecycles-in-a-project`: wound down at a seam, with its contexts handed to a successor.

### an approach for what is left

- **A follow-up to the third handoff: a name is optional.** Planned on 2026-12-07 on `a-name-is-optional`, and built before the filter.
- **A fourth: the filter,** by what a conversation is called, its types and its working contexts. Planned on 2026-12-08 on `a-filter-in-the-side-panel`, which is the whole plan.
- **Later, each its own card:** suggesting contexts from the project's ranger items, and linking to them; hand-off between conversations that share a context; a gesture that succeeds one conversation with another; grouping the list by context; search.

### open

- **Whether the needs-you list should show types or contexts after all.** It is left as it is; names that default to a context mostly tell two waiting implementers apart.
