---
title: ranger in mega
state: researching
created: 2026-12-19
tags: [epic, spike]
---

Open a project's roadmap from mega, wherever the checkout lives. Make ranger's v1 board and v2 interface each feel like part of mega. Keep ranger useful on its own, including its standalone server over many projects. Use this first integration to learn what it takes to bring another tool into mega.

## One trip through central

Michael can work with agents on fortyfive and twentytwo in one tab. To see what comes next he still has to go to the machine running ranger. Suppose both machines have a project called `mega`. From the project on twentytwo, open Roadmap, read a card and return to the conversation with the draft intact. The card, its links and its images must all come from that checkout. Changing projects belongs to mega in this view.

Try the same trip from the machine's local mega. A project without a roadmap, a missing ranger and an offline machine should be distinguishable. None should interfere with conversations.

## One place to work, two versions of ranger

Michael wants the move into ranger to feel like opening another part of mega. V2 is still taking shape around what the last year of work has taught him about items and their lifecycles. Ranger already chooses the interface from the project's convention (`ProjectRoute` in ranger's `ui/src/App.tsx`). Keep that choice in ranger. An operator should be able to move between a v1 and a v2 project in one workspace without choosing a version or migrating either project.

Try this division of responsibility.

- **Mega** keeps the navigator, workspace, project and machine identity in place. Give ranger the available space and the current palette, typography and spacing. The standalone ranger keeps its own application header and project selector.
- **Ranger** supplies the controls and interaction for the selected project. On v1, filter the board and open a card. On v2, go from the queue to a stage awaiting acceptance and back to the same list. Keep the richer item model, independent views and lifecycle in ranger as they evolve. Reading a conversation in mega leaves the stage awaiting acceptance.
- **At the boundary**, try both palettes and fold and expand the rail with an item open. Check where focus returns, which shortcuts work inside an editor, and what Back does. When an agent needs an answer during a roadmap edit, can Michael answer and come back to the same item without losing either draft?

## A design system for application extensions

Bring ranger closer to mega's design language in ranger itself, so the standalone application benefits too. Both already use Source Serif 4. The [mega stylesheet](../../../ui/src/index.css) pairs it with Nordwand Mono for labels and offers two palettes. Ranger uses Source Code Pro, a different type scale and a light palette. Its layout expects the whole browser window.

Try the v1 board and a v2 item editor beside a mega project page. Match the type scale, spacing, controls and focus treatment. Switch palettes with the editor open. Can ranger use the same names for text, borders, selection and emphasis as mega while keeping its own way of marking uncommitted work?

If a small set of shared rules emerges, write it down for the next extension. Start with the CSS variables an extension can expect, how it fills the space mega gives it and how its controls behave. Keep the board, queue and stage interactions in ranger. The design system can take shape before we decide how to load an extension.

## What to try first

Ranger already has two ways to serve the same application. At `5675cf5` in the ranger repository, `cmd/ranger/serve.go` builds a one-project server for `ranger serve` using the same HTTP routes as the multi-project daemon. The API is scoped by project name. The page also uses a project index, navigation under `/p/`, API calls under `/api/v1/` and attachments under `/roadmap/` and `/future/`.

The first approach worth trying is a single-project view supplied by ranger inside mega's project page. The [owning environment](../../current/mega.md#what-central-knows) resolves the selected project ID to its registered checkout. Ranger supplies the UI and handles convention detection, refresh and file operations. Central carries the interaction over the existing link. The browser needs no route to a workstation, and mega keeps no second roadmap.

- Can ranger serve its page and assets under a project URL supplied by mega, with a one-project index and no selector? Compare that with using its API to build a view in mega. How much of ranger would we end up maintaining twice?
- Does the environment start a single-project process on demand, use an existing ranger service, or mount a handler supplied by ranger? Try a registered checkout absent from the daemon's config. The server construction is private to ranger today.
- How do we confine the view to the selected checkout? Keep [central's routing](../../../internal/central/routes.go) explicit. The browser should never supply a host, port or checkout path. Work out how to serve repository attachments safely alongside a signed-in mega page.
- Which gestures are essential on the first pass? Try reading an item first, then moving one card. For writes keep ranger's file and order checks and [central's command rules](../../../internal/central/dispatch.go). Edit the card elsewhere before the move, then in a separate trial lose the reply after a successful move. A conflict needs a fresh read. An uncertain move must never be repeated automatically.

## What carries over

Identify what a second tool would need from mega to appear on a project, reach the right checkout, report availability and let the operator return to work. Keep the roadmap vocabulary in ranger. Wait for a second use before designing a general plugin API.

[Agent coordination](agents-roles-and-lifecycles-in-a-project.md), including linking stages to agents and handing work between conversations, still waits on zodiac, the constellation and ranger's work model.
