---
title: the collapsed side panel is useless
state: evaluating
created: 2026-12-08
---

when the side panel is collapsed, it doesn't really show anything that's easily interpretable visually.

**Where this stands, 2026-12-10.** Built and committed in `b27d2cf`, and in evaluating. The working mark the rings were first timed to has since become the infinity, on `the-working-mark-is-an-infinity`; the rings breathe as they did.

we should revisit the collapsed side panel to figure out what we can do there.

## what Michael said, 2026-12-09

Offered the rail as a map, every project named in its place, or as a signal, only what needs him and what is working: "for the rail... even just a flashy, graphical activity indicator might be fun... part of mega's approach is keeping a lot of agents fed... so having a fun indicator of activity might be nice there. there's not a lot of room to communicate a lot of details."

So the rail does not try to say which conversation or which project. It says how busy the gang is.

## the rail as built, 2026-12-09

Read by the planning agent. It is 44px wide: the control to expand, the needs-you count, one 11px mark for each project in tree order with its name in a tooltip only, the plan limits, the shortcuts, the build and the connection dot. On Michael's workspace that is 25 marks, most of them the small idle dot. Pressing a mark opens the panel, and the count cannot be pressed.

## ruled, 2026-12-09

Shown a level meter, one light for each conversation whose harness is running, sorted so that the lit run is how many agents are fed, Michael: "yes... just some basic visual eye candy. we should strive to make it at least minimally useful... even the rail there now is good, but there's too many dots... maybe if it _just_ showed the project-level activity for the favorited projects, that would be more useful."

- **The rail shows the starred projects,** each in its place in tree order, and what it shows of each is the project's activity, as today. On his workspace that is 8 marks where there are 25.
- **The meter is dropped.** A sorted run of lights has no fixed places, and a starred project's place can be learned.
- **Some eye candy is wanted,** kept basic, in how a project's activity is drawn.
- **The ring is his.** Of a project's mark drawn as a ring with a segment for each running conversation: "i like your "ring" idea around each project's indicator... _that_ is slick."
- **Starred projects and nothing else.** Offered an unstarred project showing while it needs him or is working: "the rail should probably just be starred projects... but needs you can indicate for any project that meets the existing filter." So the count stays what it is, what the needs-you list shows, whatever project it is in and inside the pressed tags, and a project that is not starred has no mark on the rail.

### calls that are the planning agent's

Told to Michael on 2026-12-09, and his to reverse:

- **How the ring is drawn.** A segment for each of the project's conversations that is not at rest, each in its mark's colour, and moving only while its conversation works. A project with none keeps the small idle dot. The plan below has each state. The size and the drawing are a starting position, to be judged in his browser.
- **With no project starred, the rail shows every project, as it does today.** Otherwise an operator who has starred nothing has a rail with a count and no marks.
- **The needs-you count can be pressed:** it opens the next waiting conversation, as Ctrl+/ does, with the panel still collapsed.
- **Pressing a project's mark opens its page and leaves the panel collapsed.** Today it opens the panel as well.
- **What holds whatever is drawn:** the marks' own colours and no second vocabulary; still and dimmed on a stale page, since a state mega cannot vouch for is never shown as certain; still under reduced motion; and only working moves.

### what it costs, told to Michael

- The count can say that something waits while no mark on the rail shows where, when it waits in a project that is not starred. Pressing the count opens it.
- Work running in a project that is not starred has no sign on the rail.

## the plan, 2026-12-09

One handoff with the colours on `a-denser-side-panel`, which include the working mark drawn anew: the rail and the colours. It is the first of three, before the tree on `group-the-side-panel-by-working-context` and the rest of the pass. This card holds the rail and says how the batch is run. There is no work order.

### what changes

All of it is on the page. The service, the registry and the wire are untouched.

- **The rail's marks are the starred projects,** in tree order, among those holding a pressed tag while tags are pressed, as today. While the workspace holds no starred project, they are every project, as today.
- **A project's mark on the rail is a ring** (`ui/src/components/Rail.tsx`, and a piece of its own beside `ProjectMark`). It has a segment for each of the project's active conversations that is not at rest, in the project's order of conversations:
  - working, in the accent, and moving; muted when the work is only background jobs, as the mark is;
  - waiting on a request, in the colour for waiting on him, which is new on `a-denser-side-panel`;
  - unread, in the accent, and still;
  - ended in an error, or supervision lost, in the error colour;
  - idle with its harness running, in the live colour.
- **A conversation at rest has no segment:** idle, with no runtime. A project with no segment shows the small idle dot, as today.
- **The ring's title says the project and what its segments say,** in the words a project's mark uses today, as "ranger: 1 working, 1 waiting for your answer".
- **Pressing a ring opens the project's page and leaves the panel collapsed.** Today it opens the panel too.
- **The needs-you count is a control while it counts something.** Pressing it opens the next waiting conversation the needs-you list shows, by the function Ctrl+/ uses (`ui/src/App.tsx`), so the two cannot differ, and leaves the panel collapsed. At zero, and before the first read, it is the label it is today.

### what does not change

The control to expand, the "+4" beneath the count, the armed gate, the plan limits, the shortcuts, the build's control and the connection dot. The rail's width. The side panel, whose tree keeps one mark per project. What a mark means in the tree and the needs-you list.

### what the ring has to hold

- **The marks' colours, and nothing new.** No second vocabulary.
- **Working and unread are told apart without motion,** as the marks are by shape, since both are the accent and a stale page or reduced motion stops the movement.
- **Only working moves:** its segment breathes in place, in time with the working mark, which Michael picked as the pulse on `a-denser-side-panel`. Shown the ring in the sketch there: "the rail ring idea is look good. i like that." That it breathes, where the sketch also showed a lit run travelling, is the planning agent's call, to match the pulse.
- **On a stale page it is last known:** dimmed and still, its title led by "Last known:", as every mark is.
- **Under reduced motion it is still.**

How it is drawn inside those is the implementer's to propose, in screenshots of each state in both palettes, before the rest is finished. Michael called the idea slick, and the drawing is what he will judge.

### to bring back, not decide

- **A project whose checkout is missing** is marked on the rail today by a red ring around its mark, which the new ring would be mistaken for. Propose another sign, such as the tree's `error_outline`.
- **A project with many conversations running.** If the segments stop reading past some number, say what number and what you would do.
- **Anything larger than its line here.**

### how it is shown

In the side suite, where the rail's steps are:

- with two projects starred, their two marks and no other, in tree order; with none starred, every project;
- with a tag pressed, only the starred projects that hold it;
- a ring with a segment for each state above, each in its mark's colour, and the working one alone moving;
- a conversation at rest with no segment, and a project of only those showing the idle dot;
- the ring's title, with one segment and with two;
- a stale page: every ring dimmed and still, its title last known; and reduced motion: still;
- a ring pressed: the project's page, and the rail still there;
- the count pressed with two waiting: the first opens, then the second, in the list's order, the rail still there; at zero it is not a control;
- a missing checkout, by whatever sign is chosen;
- the rail in each palette, saved as `shots/rail-{light,dark}.png`.

### how the batch is run

- **The smallest change that does each part.** If a part wants a new mechanism, stop and say so.
- **Starting positions.** The ring's drawing and size, the light palette's values and the star's colour are Michael's to move after trying them, without a new plan.
- **The gates:** `make test`, all of `make checks` from a disposable copy, on the final tree, and terminus on the working tree, to `clean`. Nothing an adapter does changes, so no `make e2e`.
- **Findings** are worked by the standing rule in `AGENTS.md`: one on the batch's own code comes to Michael, one at a time, with the fix proposed; one on code the batch did not change is listed at handoff with no question. The ring is a new live element, so its stale state is the batch's own.
- **Documents:** the guide's paragraph on the rail, which today says collapsing hides no mark of attention or activity, and its paragraphs on the marks, the star and the palettes; the glossary's "Mark"; the checks guide; the README's picture; and two `CHANGE` entries in the changelog, one for the rail and one for the light palette.
- **One handoff,** for Michael to try in his browser and commit, with the scratch removed.

## ruled on the first return, 2026-12-10

The implementer stopped with the ring and the pulse in screenshots. Michael's rulings, on the planning agent's reading of them:

- **A working segment is solid and breathes, and is dashed only when still.** The return had it dashed at every moment, which made every working ring a dotted circle. Michael: "we're going to want the rings to work as we described in this session." A lone working conversation is one unbroken ring.
- **No second drawing for many conversations.** The return proposed one arc for each state past six. Michael: "we'll deal with that if/when it becomes a problem." Past about six a ring reads as busy, and its title has the counts.
- **A missing checkout is the tree's `error_outline`, small, at the ring's lower right,** as built. "agreed."
- **Magenta beside the error's colour, in dark, is left as built.** The implementer and the planning agent both doubted they can be told apart at the rail's size. Michael: "i'll check it out in practice." It is his to judge in his browser, and is listed at handoff.

