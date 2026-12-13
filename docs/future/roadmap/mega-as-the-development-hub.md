---
title: mega as the development hub
state: horizon
created: 2026-11-11
tags: [epic]
---

Bring the tools of orienteering together in mega so one operator can direct more work, understand the changes and decide what to accept. Make it possible to follow a piece of work from the idea that started it to the code that realizes it, even when the agents, conversations and machines change along the way.

## Built around orienteering, 2026-12-12

Michael set the direction on 2026-11-11 and clarified it in the [T3 Code discussion](t3-code.md). Mega is built first for his own daily work and for other operators who want to adopt his orienteering practice. Supporting several harnesses gives us a choice of collaborators. Orienteering tells us which parts of working with them are worth building into mega.

> i'm literally working with these tools every day and figuring out how to improve my working experience and scale my productivity.

The tools help build one another. Working on mega exposed gaps in how ranger tracked a batch and its follow-ups. Those observations went into ranger's field notes. Now ranger v2 gives the people and agents building ranger a way to see which stage needs a decision. A small improvement to how Michael works with an implementer in mega pays off again on every project he visits.

**How much more work can one operator direct and still understand well enough to judge?** Two implementers can finish while Michael is elsewhere. When he comes back, he has to recover what he asked each to do, what changed, what the reviewers challenged and which decisions are still his. How much of the time he gained by running them in parallel does he spend rereading those conversations?

An operator should be able to adopt as much of the practice as suits them. Someone might use mega for conversations and terminus for review while keeping their existing issue tracker. Someone else might start with narratus alone. Each integration should make the tools more useful together while leaving each useful on its own.

## One piece of work across the tools

Michael described the tools as “slowly converging into one unified experience.” Here's a way to picture that experience as the integrations take shape.

An idea starts in a design conversation in mega, perhaps before it even has a name. Zodiac supplies the guidance the agent starts from. Once the work takes shape, a ranger item gives it a home in the repository. The design conversation can outlive several items. One item can occupy several implementers.

Mercurius challenges the design and work order. An implementer takes a stage and brings back the findings from terminus. [Narratus explains the change](change-digestion.md#narratus-2026-12-12) so Michael can read the code himself. Mega keeps the conversations within reach and shows who needs him. Michael works through the findings with the agents, decides what to accept and commits. The repository keeps the decisions a future collaborator will need.

Suppose the implementer reports that a race remains. Can Michael get from the report to the finding, the passage of code it concerns and the reason he chose to live with it? Can a fresh planner recover that reason next week? The [rail switcher](pop-outs-hold-the-read.md#known-limitation-2026-12-12) gives us a real case to try.

Sometimes the improvement is as small as [copy with citation](copy-with-citation.md). Michael already knows which planner should see a report. Giving him the report with its source attached saves him typing `implementer return:` and working out which implementer to name, while leaving him free to add a question or send only the passage that matters.

Two larger changes serve different parts of this experience. [Separating the UI from the backends](central-application.md) lets Michael make one circuit of the work across environments. [Worktrees](agents-roles-and-lifecycles-in-a-project.md) give parallel implementers separate checkouts, even on one machine. Neither settles who should direct the next step. The question of automatic coordination remains open below.

## Where ranger v2 and mega meet

Ranger is trying v2 on its own repository and refining it in use. Mega's own roadmap still uses v1. The [v2 convention](https://github.com/michaelquigley/ranger/blob/main/docs/current/v2-convention.md) gives each item room for a design, a plan and individual stage files. The roadmap and the queue can show different selections of the same work. An item can say what it includes, what it requires and what is holding it up.

The files let the agents collaborate even when their conversations have different lifetimes. A planner can leave the Mercurius verdict and session with the plan. Each implementer can post progress, the Terminus verdict and run, and anything Michael needs to decide in the file for that stage. The design agent records acceptance after Michael gives it. A replacement agent can see where the work stands.

Both tools have a **Needs you** list. Suppose a stage is built, Terminus is clean, and Michael has read the implementer's return. Mega can clear the unread mark while ranger still shows the stage awaiting acceptance. The distinction matters even if the implementation conversation has been archived.

The first connection I'd explore is already on [working contexts from ranger's items](working-contexts-from-rangers-items.md). From a stage awaiting acceptance, find the implementer's return. From the return, reach the stage and its review record. Whether to identify the stage separately from the item is open. Ad hoc working contexts still have a place before there's an item at all.

## Where this started

Two days of building mega through mega showed the tax plainly. Michael carried some forty implementer reports to the planning conversation by hand and carried prompts back; roadmap cards were written in one place and rewritten as prompts in another; terminus verdicts arrived as prose inside a report; ranger sat in a separate window from the conversations it steered. All of it is transport, the same tax mercurius was built to remove between a design agent and a reviewer.

The practice predates mega by more than a year. By November it supported on the order of a million lines of code, with a shared roadmap convention, about a hundred converged mercurius sessions and terminus gating implementation stages. The grimoire's `agents/orienteering` describes how those pieces fit together.

## the seven directions, from the presentation of 2026-11-18

Michael presented mega and named where it goes next. Each direction, and where it lives:

1. **The harness orchestration framework is extracted** from mega, mercurius and terminus, as the foundation for orchestration native to the overlay. `the-orchestration-framework-is-extracted`.
2. **Multiple environments.** Any number of orchestration environments, reachable anywhere, in a single pane of glass. `central-application`, with `a-workspace-that-can-be-rebuilt-elsewhere` and the two cards under it.
3. **Sandboxed, ephemeral development environments,** reached over the overlay. `sandboxed-ephemeral-environments`.
4. **Change digestion as a first-class model:** a change presented as a story. `change-digestion`.
5. **Terminus grows reference-model reviews:** quality steered by reference architecture components. Terminus's own roadmap, and the last piece listed below.
6. **Collaborative agent flows.** Work that is moved between agents by hand today may be coordinated by mega. `agents-roles-and-lifecycles-in-a-project`, with `hand-off-between-conversations` as its first step and `re-entry-briefing` beside it.
7. **Ranger grows an extensive metadata model:** epics, punchlists, defects, specs and work orders, and other structured project artifacts. Ranger's own roadmap, where `field-notes-from-megas-roadmap` holds the evidence, and the first piece listed below.

The first three stack: the framework, then environments built on it, then sandboxes among those environments. The fourth and sixth stack too, in his words: "as quality management and change digestion get better, attention scales wider."

## the principle

Mega carries; it never decides. The design says mega is not a coordinating agent, not a pipeline engine, and holds no competing copy of project truth. Every integration here is something mega shows the operator or moves at his command. Choosing the next agent, advancing a stage, or keeping its own copy of a card or a verdict would make it the thing the design rules out (`docs/current/design.md`, "What it is").

The sixth direction tests this, and the tension is recorded here and not resolved. Michael, 2026-11-18: "today we manually move work around between agents. future mega potentially auto-coordinates." That is mega choosing the next agent, which this principle rules out. Two readings keep both: coordination that the operator sets up and mega then carries out, so the deciding is still his; or the principle giving way as review and change digestion become good enough to trust. Which it is belongs to the conversation on `agents-roles-and-lifecycles-in-a-project`.

A second rule follows from it: each tool keeps working without mega. Ranger's truth stays in files, the brokers stay usable from a terminal, the practice stays readable as plain documents.

## the pieces Michael named

- **Ranger inside mega, and ranger gaining issue management.** A project page shows its board from the files in its checkout. A conversation can be launched from a card, with the card as its opening prompt, which is what the convention already calls a card. Issues from the forge reach the roadmap with their `source`.
  - Michael, 2026-11-14, a week into daily use: "i suspect the velocity we're developing with mega will result in a substantial overhaul of ranger, and possibly integrating ranger's new functionality directly into mega. or at least making them work together very well." The evidence for what that overhaul needs is being kept as it happens, in ranger's own roadmap, on the card `field-notes-from-megas-roadmap`.
- **Terminus and mercurius as first-class citizens.** Mega understands a review as an object: running or finished, its verdict, its findings one at a time, its log, shown on the conversation and the project instead of scrolling past as tool calls. The brokers stay standalone and are observed, not absorbed. Their restartability, which per-turn mode already waits on, belongs to the same work.
- **Zodiac.** The modular successor to the grimoire now has its own project, `~/Repos/q/products/zodiac/`. Its reading core can bootstrap an agent from a chosen entry point and follow links within that agent's scope. See `docs/current/overview.md` there. How an operator chooses an entry point in mega is open. A conversation's types describe its work and can change during its lifetime.
- **Narratus.** Its roadmap proposes showing a narration as a job on the conversation and project that asked for it. Michael can already copy a passage reference into a conversation to ask a question about the code.
- **Terminus referencing complete architectural examples.** A quality points at a running reference such as the console project, whose own instructions call it the standard. To design for: the reviewer's context budget, and pinning the reference so it cannot drift from the rule.

## a first step

An operator-initiated hand-off: send this message or this report to that conversation. Pure transport, inside the design's lines, and the seed of mercurius living in mega. Then the board on the project page, then a review verdict on its conversation.

## harvested from CodeAF, 2026-11-18

Michael asked for a look at CodeAF (`github.com/Agent-Field/CodeAF`) for ideas. The planning agent read its README on this date; nothing was run, and its benchmark and memory figures are its own claims. The review had a card of its own, closed into this section.

**What it is.** A coding harness for open models, in Go, that calls itself a software factory: one window over every project on the machine, where you describe work and it sizes, splits, runs, checks and merges it, asking only when it must. That is the opposite of mega's principle. CodeAF decides; mega carries and never decides. So what is worth taking is how it shows and moves work, not who is in charge of it.

**Worth taking, roughly in order of fit:**

- **Each piece of work in its own copy of the repository, on its own branch.** Its tasks run where they cannot collide, and land on your branch only when a check passes, never on a main or release branch. For mega this is the concrete answer to running two implementers in one project: a conversation launched in a worktree of its own, by the operator's choice. It bears directly on `agents-roles-and-lifecycles-in-a-project`.
- **A home that answers five questions at once:** what needs you, what is unread, where you were, what is running, and what changed since you left. Mega has the first, second and fourth, and since 2026-11-17 a mark for the third. "Since you left" is `re-entry-briefing` without the inference: a plain list of what ended and what was asked while the page was not being watched.
- **Answering from the list.** A digit answers a question from its row, without opening the conversation. Mega's Allow keys answer the oldest docked approval of the open conversation only; the needs-you list could take an answer too.
- **Files crossing to the machine that owns the work.** Paste a screenshot or drop a file and it lands on the remote machine; click a path and it opens locally. Mega reaches files by path search, which needs the file to be on the service's machine already. A dropped or pasted file landing in a named directory would close that gap, and matters most through a share.
- **Typing that never waits on the network.** Its screen runs where you sit and the conversation where the work is. Michael found mega through a share slower than a local page, enough to change how it comes across. Worth knowing what in mega's page waits on a round trip that need not.
- **What each piece of work cost.** Every task says which models ran it and what it cost against an estimate, with a limit per task and per day. Mega shows no usage at all, though the harnesses report it.
- **Roles as seats.** A worker, a planner and a checker, chosen per task. Michael's practice has the same three as a planning agent, implementers and the review brokers; CodeAF fills the seats itself, where he fills them.
- **Idle sessions are not free.** Its own table puts sixteen idle Claude Code sessions at about 3.5 GB. Unverified, and the reason per-turn runtime mode is on the agents card.

**Not for mega.** The factory deciding what to run and what to merge; a headless mode that answers its own questions; automations that act on a clock; telemetry.

