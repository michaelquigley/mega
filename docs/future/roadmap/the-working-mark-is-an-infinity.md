---
title: the working mark is an infinity
state: evaluating
created: 2026-12-10
tags: [enhancement]
---

The mark for a conversation that is working becomes a small infinity that folds out of a circle and back, wherever the pulse is drawn today.

**Where this stands, 2026-12-10.** Built and committed in `6ad668c`, and in evaluating. Michael: "i dig the new spinner."

**Where this stands, 2026-12-11.** The onward turn, left to right, and the round infinity of eight curves are built and uncommitted, under "onward, explored 2026-12-11" below.

## what Michael said

On 2026-12-10, after the pulse was committed in `b27d2cf`, he brought two drawings he had found, a ripple and the "morphing infinity" from loading-ui.com, and was shown both at 11px beside mega's other marks, the infinity as the library gives it and fitted to the mark's box: "i like the fitted infinity, also. i think we should consider switching to the fitted infinity everywhere the pulse dot is used today. the rail's indicators are fine as is."

## the plan

A small handoff of its own, taken next, before `a-stale-page-says-so-once`. This card is the plan; there is no work order.

### what changes

All on the page.

- **The working mark is one stroked path that goes from a circle to an infinity, to the circle drawn the other way round, to the infinity, and back,** over five seconds, easing in and out of each shape. It is drawn wherever the pulse is today (`.mark-running` and `.spinner`): a conversation's mark and a project's in the side tree and on the project's page, the activity line under a conversation, and a tool's row while it runs.
- **Fitted to the mark.** As he saw it: the infinity 14 units wide and 7 tall in a box of 16 by 14 cut close around it, the circle 8 across at its centre, a stroke of 2 with round ends and joins. It sits inside the mark's 11px box, so the names beside it stay in line with the other marks'. The library's own 24-unit box made a stroke of 0.7px at this size, which is why it is fitted.
- **The shapes are drawn afresh.** A circle and an infinity, each as four curves so that one can become the other. The library's licence was not found, so its path data is not taken.
- **No package.** The library moves the path with `motion`, which mega's UI does not have and does not gain. The browser does it, by the path's `d` in CSS or by the SVG's own `<animate>`.
- **It takes its colour as the pulse does:** the accent, and the muted grey for work that is only background jobs.
- **When it does not move, it shows the infinity, held in place:** on a stale page, where it is also dimmed as every mark is, and under reduced motion.
- **The pulse's drawing goes,** with its keyframes and every word that describes it.

### what does not change

The rail's rings, which keep breathing as they do: "the rail's indicators are fine as is". What the mark means, its titles and its accessible names. Every other mark: the unread dot, the idle and live dots, the request's square and the error's ring are as they are. The names `Spinner` and `.spinner`, kept by his ruling of 2026-12-10, so `EventList.tsx` is not opened.

### to bring back, not decide

- **Which way the browser moves it, and how it is stopped.** It has to move in Firefox, which is LibreWolf, and in Chromium, and stop for a stale page and for reduced motion. Say what Safari does with the way you choose, since `mega-on-macos-and-windows` is on the board.
- **The circle beside an error's mark.** For part of each turn the working mark is a small ring in the accent, and an error's mark is a ring in the error's colour. Show the two side by side at that moment, in each palette.
- **The size on the activity line,** where the mark is 0.8em and not 11px.
- **Anything larger than its line here.**

### how it is shown

In `checks/rail.mjs`, which holds the working mark's frames:

- the mark on a conversation's row, a project's row, the activity line and a running tool's row is the path, in the accent, and muted for background-only work;
- its shape at two moments differs, and the same two moments on a stale page and under reduced motion do not, where it is the infinity;
- it is inside the mark's box, and a name beside it starts where a name beside an unread mark does;
- the rail's rings are as they were;
- frames through one turn, in each palette, beside the unread, request, error, live and idle marks, saved for an eye to judge.

### how it is run

- **The smallest change that does it.** If a part wants a new mechanism, stop and say so.
- **A starting position.** The size, the stroke and the five seconds are Michael's to move after trying it in his browser.
- **A fix covers its kind,** and **the guide is swept** before the first review: for "pulse", "breathes" where it means the mark and not the ring, and the dot and its ring, in the code's comments, the guide, the glossary's "Mark", the checks and their guide.
- **The gates:** `make test`, all of `make checks` from a disposable copy on the final tree, and terminus on the working tree. No adapter changes, so no `make e2e`.
- **Findings** by the standing rule in `AGENTS.md`.
- **Documents:** the guide, the glossary, the checks guide, the README's picture, which shows a working mark, and a `CHANGE` in the changelog.
- **One handoff,** for Michael to try and commit, with the scratch removed.

## onward, explored 2026-12-11

Michael asked whether the infinity could "always continue to proceed in one direction, rather than going back and forth between two sides". It can. Nothing is built yet.

- **Why it rocks.** The four drawings are one ring turned 0, 90, 180 and 90 degrees, so the second half of the turn replays the first backwards. The knot where the line crosses itself comes in at the right and goes out at the left, then comes back in at the left and goes out at the right.
- **The change.** The fourth drawing becomes the infinity drawn the other way round, the infinity flipped top to bottom, so the turns are 0, 90, 180, 270 and 360. The crossing then goes the same way on every half turn. The quarters keep their shapes, the easing and the five seconds, and the line stays in its box. Putting the two infinities in the other order reverses the direction.
- **Evidence.** `probes/working-mark/` holds the sketch page, the measurements and their readings. The crossing was read from the paths that Chromium and LibreWolf 162 draw, and the two browsers agree.
- **Ruled, having seen the sketch:** "i like the left-to-right version. i agree that we don't need the eased version so small." So the crossing goes left to right, with the infinity flipped top to bottom first. The four drawings stay; the version that follows the turn between the quarters, with 48 drawings, is not taken.
- **Rounder, from the same look:** "the infinity shape itself could use a bit more rounding... it has what looks like a slightly sharper pair of corners, rather than being round." Each lobe runs nearly straight from the centre and turns at a radius of 1.35 at its outer shoulders, under a pixel at 11px, then runs flat down to the tip. Three rounder drawings, with the same box and crossing at the centre, are in the sketch, each turning left to right: four curves crossing at 55° (tightest turn 1.97) or 60° (2.31), where only the infinity's numbers change; and eight curves at today's 48° (2.63), the roundest, where the circle is drawn as eight curves too. Which one is his to pick by eye; the readings are in the probe's README.
- **Ruled:** "i like the eight curves version the best... but if it ends up being a large change, i could live with the 4 curve 60 degree version." It was small: the four drawings in `AttentionMark.tsx` become eight curves each. The circle stays the same circle, each quarter cut in two.
- **Built, 2026-12-11, uncommitted.** The drawings are `eight(48, 4.1, 1.5, 2.45)` and the circle cut in two, printed by `probes/working-mark/sketch.mjs --paths`, in the order circle, infinity flipped, circle reversed, infinity, circle. `checks/rail.mjs` reads where the drawn line crosses itself an eighth and three eighths into each half of the turn, and requires left of centre, then right of it. The step fails on `HEAD`'s mark, which goes 11.1, 8.0, 4.9, then 4.9, 8.0, 11.1.
- **What building it would touch:** the drawings and their comment in `AttentionMark.tsx`; a step in `checks/rail.mjs` that sees the crossing go the same way in both halves; the motion's sentence in the guide and the checks guide; and the unreleased `CHANGE` line, which would be amended rather than joined by another.
