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
