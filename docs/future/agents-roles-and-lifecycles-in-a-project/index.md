---
title: agents, roles and lifecycles in a project
state: horizon
created: 2026-11-12
tags: [epic, spike]
---

Work out what a project's agents need from one another, what passes between them and what mega should know about it. Start with a design conversation.

**Wait on zodiac and ranger.** On 2026-12-19 Michael proposed letting zodiac and the constellation establish how an agent starts with the right guidance, and ranger establish how the work is identified and managed, before building more coordination in mega. Revisit this with an actual item and the conversations that worked on it.

## What happens today

One planning conversation carried a week of work while implementers came and went. Most of what Michael moved was a prompt, a return, a question for him or his decision. In one stretch he carried about forty implementer reports to the planner by hand and the prompts back. The review brokers ran inside the implementer's turn. A helper might live for only part of that turn.

Types and working contexts now tell the conversations apart. Collaborators share a context. A planner can appear under several headings. [Copy with citation](../../current/design.md#working-in-it) carries a report or a fenced prompt with a line of credit, wherever Michael pastes it. Find out what is still expensive after living with those changes.

## Joining the work to its conversations

Try going from a stage awaiting acceptance in ranger to the implementer's return, then back to the stage and its review record. Ranger has the other end on `link-an-item-to-its-design-conversation`. Its v2 items live in directories under `docs/future/` with room for a design, plan and stages. Mega's own roadmap still uses one file per item.

- Would the launch and naming dialogs offer the project's items beside the contexts already in use? Decide whether the link names an item or a stage, which roadmap forms to read, and whether to read the checkout or ask ranger. Keep the item and its state in ranger.
- Keep a phrase useful before an idea has an item. Can a conversation become the design conversation for a new item by adding or renaming its context?
- Two implementers on one checkout left Michael coordinating files, reviews and landing order. A worktree and branch per implementer might help. Ranger's `parallel-work-across-worktrees` asks who holds each stage. A second machine alone leaves the same question.

## Carrying a message

If the clipboard still gets in the way, try choosing a recipient beside Copy on a message, a fenced block or a selection. Offer conversations sharing a working context and those in the same project first. Distinguish machines with like-named projects. Put the cited text in a draft Michael can edit and send himself. Never overwrite a draft without asking. Decide what to show when a conversation cannot take a prompt.

An open question is what trail to keep. Preparing a draft says nothing about whether it was sent. Would a row at the source help, and at what point would it be true? Could the recipient get back to the passage? A copied quotation should still make sense without access to the source.

Mega currently leaves every choice of recipient and next step to Michael. Automatic coordination would change that design. Michael tied the possibility to better reviews and [change digestion](../change-digestion/index.md). Keep that question open. No routing rules, fixed pairs or automatic stage advancement follow from sharing a context.

## When a conversation ends

An implementer usually ends at acceptance. A long-running design conversation runs out of context on the harness's clock. Try winding it down at a commit with no finding awaiting a decision. In the day's journal the outgoing agent records the live contexts, what waits on Michael, the next steps and anything a successor would miss about the part of mega being worked on. Start a fresh conversation from its role, the project instructions and that entry. Carry forward only the contexts still alive, and archive the old conversation. Decide from use whether starting a successor deserves one gesture.

## When only the runtime ends

- **Per-turn mode.** An idle runtime and its MCP servers cost memory. Consider an opt-in mode per conversation, with defaults by harness and globally, that releases at turn end and resumes the exact session on the next prompt. Show the mode. Long-lived stays the default. Conversations driving Mercurius or Terminus need restartable reviews and durable session state before they can use it.
- **Project suspension.** At a stopping point release idle runtimes and keep the project's roster, placement, session identities and reading positions through a reboot. Returning should show history without starting model work. Reuse the shutdown gate where possible. With work or a request pending, show what blocks suspension and let Michael wait or interrupt. Never approve to finish. Report partial suspension when a process survives or cannot be checked. Background work and suspension below project level remain open.
