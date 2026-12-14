# The canon read against the design

Moved here from `docs/future/` on 2026-12-09: every item in it is made or declined, so it is a record of a finished review, and `docs/future/` holds only what is not built.

A read of mega's seven qualities in `terminus-canon/projects/mega/`, each whole, against the design and the code as they stand at `bec9fa0` with the batch for pass 7 in the tree. It lists every place where a quality says something the design does not mean, with the wording proposed. Nothing here is in the canon until Michael approves it.

Michael went through the items one at a time on 2026-11-30. Eight are made: 1 and 3 to 9, the last at the tag. Item 2 is a card, with no clause. Item 10 was added on 2026-12-08 and is not made, by his word of 2026-12-09.

Why it was done: five of the batch's resolutions were clauses added to the canon after a review had tripped over them, one finding at a time. Michael, 2026-11-30, on why `clean` matters: "part of getting that `clean` from terminus is ensuring that we've got the design, the code, and the terminus canon aligned."

## rulings that never reached the canon

Each of these was raised as blocking, brought to Michael, and ruled to be left as it is. The canon still says otherwise, so each comes back in every pass.

**1. `honest-runtime-state`: a finished tool shown running after a reconnect.** After a reconnect the read of the workspace can land before the read of the conversation's history, and a tool that finished while the stream was down keeps its spinner until the history arrives. Raised as `reconnect-gap-shows-completed-tool-running`. Left on 2026-11-26, with its notes on `central-application`. Add to "Do not flag":

> a tool call shown as running for the moment between a reconnect's read of the workspace and its read of the conversation's history, when the tool finished while the stream was down

Approved by Michael on 2026-11-30, and made: "yes... make the clause." He asked first whether the page re-synchronizes. It does, when the history read lands, which the page retries until it succeeds, and the spinner otherwise ends with its turn.

**2. `honest-runtime-state`: a turn cut short is joined to the next.** A runtime that exits in the middle of a turn leaves no turn end in the log, so the timeline and the paging join that turn to the next. Raised as `release-merges-unfinished-turn-with-next-turn`. Michael ruled on 2026-11-24 to leave it and add nothing. Add to "Do not flag":

> a turn that a runtime's exit cut short, which has no recorded end, being joined to the next turn in the timeline and in paging

Not made. Michael, 2026-11-30: "ok. let's card it." An operator can hit it with an ordinary action, the wrong time stays in what the page shows, and the rule lives in two predicates. The card is "a runtime's exit starts the next turn afresh" (a card closed on 2026-12-08), for after the tag. The finding stays raised until it is built, and the canon is not changed for it.

**3. `bookkeeping-never-creates-attention`: opening acknowledges output above the view.** A view that follows a conversation's tail posts a read through the newest output, though a long prompt can fill the viewport and leave the reply before it offscreen. Raised as `opening-acknowledges-output-outside-viewport`. Michael ruled on 2026-11-24 to keep it. The boundary's first paragraph gains a sentence:

> A view that follows a conversation's tail acknowledges it through its newest output, including output that sits above the viewport.

Approved by Michael on 2026-11-30: "make it." Made the same day, at his second word. The session's permission check refused the edit the first time, with no prompt to him, and it was not worked around. Attention is per conversation, and holding the acknowledgment back until a reply is on screen would be the finer reading position the boundary already says is not required.

## text about things that no longer exist

**4. `permissions-never-weakened`: the fill.** The flag list excepts "the single recorded fill of conversations that predate the copy rule". The fill was removed on 2026-11-26. The item becomes:

> a conversation's stored mode changed after its creation by anything but the operator's gesture;

Approved by Michael on 2026-11-30, and made: "approve."

**5. `honest-runtime-state`: "Start advisory".** The boundary opens "Start advisory: the release and restart paths land in stages 2 and 3 and the wording will be calibrated against them." The quality was made blocking on 2026-11-09 and those stages are long built. The sentence goes.

Approved by Michael on 2026-11-30, and made: "approve."

**6. `protocol-confined-to-adapters`: "as the second adapter lands".** There are three adapters. In "Do not flag": "the adapter interface itself changing as the adapters do". In the boundary: "so its shape may change as they do".

Approved by Michael on 2026-11-30, and made: "approve."

**7. `exact-id-resume`: pi.** The statement names "a Claude session id, a Codex thread id". It gains "a pi session id".

Approved by Michael on 2026-11-30, and made: "approve."

## a rule the reviewer has been reaching by extension

**8. `protocol-confined-to-adapters`: labels.** Four findings in the batch were tests that decided by an adapter's label for a native record, or by Claude's own wording. The quality names method names, message types and field names, and the reviewer reached labels from there. Each was fixed by checking prompts and replies. The rule is stated, with its limit. Add to "Flag":

> a test or a check outside the adapters that decides by an adapter's label for a native record, or by a harness's own wording

and to "Do not flag":

> a test outside the adapters using a native event's label as sample text, where nothing is decided by it

The second is for the service's and the server's tests, which emit a native event named `system/init` to show that native events count for nothing. Nothing outside the adapters decides by a label today.

Approved by Michael on 2026-11-30, and made, both halves: "approve."

## at the tag, not now

**9. The paragraph on older logs** in `honest-runtime-state` and `bookkeeping-never-creates-attention` lapses at the first tagged release, with ruling 2. "first tagged release" (a card closed on 2026-12-08) carries the reminder.

Made on 2026-11-30, at Michael's word, as he prepared to tag `v0.1.0`: "yes to both." The paragraph is out of both qualities.

## a general rule that does not fit the spec

Added on 2026-12-08, after two batches drew the same finding.

**10. `general-conventions/docs-current-sync`: the spec is a standing document.** The quality says `docs/future/` "holds design for what is still ahead and is removed once realized", and flags "a `docs/future/` document describing work the code has since realized". That fits a feature's spec and its work order. It does not fit `docs/future/mega.md`, which is the description of what mega should do, the whole of it. Its own first paragraph calls it "a future-state description, not a report of built behavior". `AGENTS.md` sends a change in what mega should do there first, and the sentence stays once the change is built, since it is still what mega should do. So every batch that begins in the spec leaves a sentence the quality reads as realized.

Raised three times, each advisory:

- the page batch's pass 2, on "A simpler core" reading as a plan, which was reworded;
- its pass 4, on the paragraphs for the conversation order and the idle running dot, which Michael ruled to list: "the shape of a design document, not a fault an operator meets";
- "project tags" (a card closed on 2026-12-14), pass 3, on its two tag sentences, listed the same way. That finding also counted against the spec a corner it leaves out, that Ctrl+/ reaches the conversations waiting elsewhere while their line is open.

The quality is shared by twenty projects and is right for them, so it is not touched. The rubric's `characteristics` already scope two general qualities for mega, the diagrams one and the lowercase one, and this is a third. Add to `projects/mega/rubric.yaml`, under `characteristics`:

> docs/future/mega.md is the standing spec: it describes what mega should do, the whole of it, whether or not a part is built yet. a change to what mega should do is written there first and stays once it is built; docs/current/mega.md says what is built. so a spec sentence that states built behaviour is by design, and a mechanism or a corner the spec leaves to docs/current is not a finding; a spec sentence that contradicts docs/current/mega.md or the code is. general-conventions/docs-current-sync's rule on a realized docs/future document binds the other documents under docs/future

What it keeps: a spec sentence that says something the guide or the code does not do is still raised, and so is any other realized document under `docs/future/`. What it gives up: the reviewer no longer prompts a read of the spec for built against intended. That read, if it is wanted, is one pass over the whole document by the planning agent.

Not made. Michael, 2026-12-09: "i think i disagree with your proposal. if a document is a spec that describes how the system works, it _should_ live in `docs/current/` not `docs/future/`. `docs/future/` is specifically for describing things that are not built yet. maybe the spec needs to be split up accordingly?" So the quality is right about the spec and the rubric is not changed for it. The answer is in the documents: what the spec says of built behaviour moves under `docs/current/`, and `docs/future/mega.md` keeps what is ahead. The spec was split that day: its built part is `docs/current/design.md`, the rest went to the roadmap's cards, and `docs/future/mega.md` was removed.

## read and left as they are

- **`single-authority`** matches the code since a failed write was made to stop mega, on 2026-11-24. Nothing is proposed.
- **`pending-requests-distinct-from-history`** gained three clauses on 2026-11-29. Nothing more is proposed.
- **`permissions-never-weakened`, on the mode a conversation starts in.** The statement has mega copy the mode Claude's settings name, which is the mirror on the card `mega-stops-mirroring-claudes-settings`. Corners of Claude's precedence will go on drawing findings here. No tolerance is proposed: a looser mode than Claude would have chosen is a permission nobody granted, and the question of whether to keep the mirror is that card's.
