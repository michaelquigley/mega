---
title: agents, roles and lifecycles in a project
state: horizon
created: 2026-11-12
tags: [epic, spike]
---

Work out, as a design conversation before any building, what the agents in a project are to one another: which roles exist, when each begins and ends, what passes between them, and what mega should know about any of it.

## why

Michael, 2026-11-12: a hand-off between conversations is probably bigger than a mechanism to pass work back and forth, and wants a wider conversation about the relationships between a project's agents and their lifecycles. The spec, which was split and removed on 2026-12-09, left the same question open: roles were optional labels, a project might gather conversations into a provisional work group, and the grouping interactions were "still to be worked out". What it said of grouping was built on "group the side panel by working context" (a card closed on 2026-12-14).

## what the last week showed

Evidence from building mega through mega, for whoever holds the design conversation:

- Two long-lived conversations did most of the work: a planning agent that wrote cards and prompts and reviewed returns, and implementers that built to them. The loop was card, prompt, build, review to clean, return, follow-up, commit.
- Implementers were replaced often and arrived cold; the planning conversation persisted for the whole week and carried the continuity. Their lifetimes are different in kind.
- Almost everything that moved between them was one of four things: a prompt, a return, a decision request, a decision. Michael carried each by hand.
- The brokers sat inside the implementer's turn: terminus rounds ran and were reported in prose, and their verdicts reached the planning agent second-hand.
- Short-lived helpers appeared and vanished inside a turn: subagents, one-off triage instances, a reviewer.
- The roadmap card was the unit the whole loop turned on, and it lived in ranger, outside mega.

## what the first week of daily use showed

Michael, 2026-11-13, after a week on two hosts: mega "has removed a couple of different classes of bottlenecks in my own work", and what remains is "agent organization and lifecycle work that needs to happen in mega, and the structures around the agents... things like the grimoire/lore, and ranger need to continue to evolve to keep removing friction."

One concrete case from the same day. With a demo a week out and two independent pieces of work ready, an adapter and a round of polish, he chose to run them one after the other: "parallelism is one of the things mega needs to grow to help with." Two implementers on one repository meant coordination that fell on him: who has which files, whose review is running, what order things land in. Mega could show both conversations and did nothing to make running them together safe or legible.

## per-turn runtime mode, folded in on 2026-11-18

This was a card of its own from 2026-11-06, and it is a lifecycle question, so it lives here now.

Make runtime mode a real per-conversation setting with a per-harness default and a global switch. In per-turn mode the harness process exits when a turn ends and the next prompt resumes by exact id. An idle conversation then has no managed writer and holds no memory. It depends on mercurius and terminus being restartable first, with session state rebuilt from disk and reviewer rounds detached, before conversations that drive them can opt in; that work lives in those repositories.

Why it matters more as a project grows: every idle conversation today keeps a harness process and the MCP servers it started. A project with a planner and several implementers pays for all of them while only one works.

## the sixth direction, 2026-11-18

From Michael's presentation of mega: "collaborative agent flows in mega. today we manually move work around between agents. future mega potentially auto-coordinates. as quality management and change digestion get better, attention scales wider."

This is the direction this card exists to design. Two things it adds:

- **Coordination is now named as a possibility,** where the hub epic's principle says mega carries and never decides. The epic records that tension. This conversation is where it gets settled.
- **It is conditional.** Wider attention comes from better quality management and better change digestion, not from automation first. `change-digestion` and reviews as first-class things come before anything coordinates itself.

A concrete piece from the CodeAF review of the same day, recorded on the hub epic: each agent working in its own copy of the repository, on its own branch, is what lets two of them work one project without colliding.

## questions for the conversation

- Is a role a property of a conversation, of a position in a project, or only a label the operator reads?
- Does a project have a shape, such as one planner and its implementers, or only a set of conversations?
- What is the lifecycle of each kind: when it starts, what ends it, what it hands on when it does?
- Which of the things that pass between agents should mega carry, and which stay the operator's to move? The hub principle stands: mega carries, it never decides.
- How do the pipeline's phases in the grimoire, the roles in `agents/agent-roles`, and a mercurius or terminus review show up here, if at all?

## not this card

The interim "send to" mechanism (`hand-off-between-conversations`); building anything before the conversation has been had.

## how a long-running design conversation ends, 2026-12-05

Raised while "conversation metadata" (a card closed on 2026-12-14) was being shaped, on the question of how a working context leaves a conversation that outlives its work. Michael: "we don't actually have a formal approach to ending longer-running design conversations. usually i keep an eye on the context size and i try to wind them down and start a new one when it feels right. if we had a more precise process for that, i would be open to it."

It is this card's own question, "what ends it, what it hands on when it does", for the one kind of conversation that has no natural end. An implementer ends when its handoff is committed. A design conversation ends when its context is full, which is a fact about the harness and not about the work.

A process proposed by the planning agent, as practice first and with nothing built:

1. **Wind down at a seam, not when the context forces it.** A seam is a commit with nothing in building and no finding waiting on an answer. The context figure on the control bar, and where Claude says it will compact, say when to take the next seam.
2. **The outgoing conversation writes where things stand** as an entry in the day's journal: each live working context with its card and its state, what waits on Michael, what it would do next, and what it learned that is written nowhere else. The journal convention already carries this; the entry is one of its kinds, with a name.
3. **The successor starts from a pointer,** its role, `AGENTS.md`, and that entry, as any conversation is bootstrapped.
4. **The outgoing conversation is archived,** which mega can do since 2026-12-04. It is kept whole and can be read.
5. **Its working contexts pass to the successor.** That is the answer to how a context leaves a long-lived conversation: it does not leave, it is handed on, and one whose work is finished is simply not carried over.

What mega has for it today: the context figure, and archive. What it lacks: working contexts, and one gesture that does steps 3 to 5 together, starting a successor with the same types and contexts and archiving the one it follows.

The conversation that wrote this is four days old and has crossed a triage, a batch of fixes, a tag, two handoffs and a dependency round. It is offered to Michael as the first trial.

## from the spec, 2026-12-09

The spec, `docs/future/mega.md`, was split on 2026-12-09: what was built went to `docs/current/design.md`, and what was not went to the cards it belongs to. This is what it said of the two lifecycles that are not built, per-turn mode and suspension, in its own sentences. Suspension had no card: it was taken off the roadmap on 2026-11-18, when the board was trimmed, because the spec described it. It is here because it is a lifecycle, and it can be a card of its own when it is wanted.

### per-turn mode

Each conversation's **runtime** runs in one of two modes. The long-lived mode, which is built, is the default. In the per-turn mode, opt-in per conversation with a per-harness default and a global switch, the process exits at the end of each turn and the next prompt resumes the exact session. Per-turn makes suspension nearly free, at the cost of per-turn startup and of anything that keeps state inside the harness process. Mercurius and terminus both do that today (session state in memory, review rounds running inside the MCP server), so conversations that drive them stay long-lived until those brokers are made restartable in their own repos. That is follow-on work the practice can ease into one conversation at a time, not a prerequisite. With two modes, the selected conversation shows its runtime mode.

### suspension

**Suspension** is intentional, and distinct from a crash or an outage. A suspended project keeps its roster, native identities, placement, and reading context, and does not wake up because its environment rebooted. The ordinary case is a stopping point: idle long-lived conversations shut down cleanly, per-turn ones are already stopped, and on resume the same conversations come back with history and no model work (for Claude, history first and a runtime only with the next prompt). With a request pending or work active, the interface shows what is in the way and Michael chooses to wait or interrupt; nothing is approved to make shutdown finish, and on Claude a pending request is interrupted or denied before input is closed, since closing first leaves the process alive for minutes. If anything is still running or cannot be verified (the surviving Codex sandbox child is the known case), the project is reported as partly suspended rather than stopped. Project-level suspension is decided; conversation and group level are provisional extensions. Project suspension is expected to reuse the shutdown gate's rule.

A project's conversations stay with it when the project is suspended. The environment service is the single authority for everything about its projects, which will come to include whether each project is suspended.

### seam census

| Boundary | Call | Why / revisit when |
| --- | --- | --- |
| Runtime / turn | Per-conversation mode, long-lived default | Per-turn is cheaper to suspend but breaks in-process broker state. Revisit the default once mercurius and terminus are restartable. |

### deferred, and why

Mercurius and terminus restartability, because it lives in those repos and only gates per-turn mode.

### open questions

Suspension completion criteria for active and background tools, and how partial shutdown is presented. Sub-project suspension.
