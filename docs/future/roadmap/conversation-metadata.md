---
title: conversation metadata
state: researching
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

From the planning agent, for Michael to push on, with his rulings of the same day worked in. It is shaped here on the card, as `usage` was. There is no spec unless it proves to need one. It lands after `v0.1.1`, and its shape, the side panel's part in it and search are still being refined: nothing here is ready to build.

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
- **A filter box in the side panel** narrows the conversations to those whose name, label or tags hold what is typed. Pressing a tag filters by it. Where the box sits depends on the side panel's layout, which `the-side-panels-header-and-footer-stay-in-place` changes.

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

This section is where a reader starts. It gathers the rulings of the dated sections above, and replaces them where they differ.

Michael, on how it is built: "three handoffs is fine." Each is handed off, tried and committed before the next is planned.

1. **The side panel's layout.** `the-side-panels-header-and-footer-stay-in-place`, which has its plan.
2. **Archive.** `archive-a-conversation`, which has its plan.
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
