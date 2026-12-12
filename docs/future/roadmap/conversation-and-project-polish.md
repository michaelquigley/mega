---
title: conversation and project polish
state: evaluating
created: 2026-12-11
tags: [enhancement]
---

Michael wants more room in New conversation and the version dialog, a fresh look at the conversation header and project page, a way to see which rows belong together and two glyphs for combinations of types. One UI batch, still to build.

## The look, 2026-12-11

Michael chose **Guide**. Under each working context's heading, draw a fine vertical line in the existing indent beside its conversations. End it at the last row, even for a group of one. Leave conversations with no context directly under the project. Keep the 24px rows, the full width of selection and keyboard focus, and the space for the name. The line takes no clicks and the heading stays a label.

He suggested a **brain** for design and planning together and **Godzilla** for all three built-in types. The [light and dark drawing](../../../work/mega-type-glyphs.png) shows Guide, the three current glyphs and the two candidates at 14px, then the candidates enlarged. The first drawings got “i don't hate those.” Try them in the interface before settling the shapes. The print can be made again with `node probes/type-glyphs.mjs`.

## Starting layout

- **New conversation and This mega.** Raise the cap from 480px to 720px for these two alone. Keep the 16px window margins, inner scrolling and reachable actions. New conversation has its own dialog in `LaunchDialog.tsx`. About uses the shared `Dialog` in `About.tsx`.
- **Conversation header.** Project on the left, harness and reported version on the right. Below, give the title and type glyphs room to wrap, with the runtime state or archive time clear, including “last known” when stale. Show the remaining working contexts below the title when there are any. Put checkout, native session ID and runtime environment fingerprint and changed names in Session details, initially closed. Keep the ID easy to select for Adopt. Leave warnings visible and the operator panel alone.
- **Project page.** Start at the conversation column's 960px. Name and star at left, Adopt and New conversation at right with their words, checkout below. Keep the reasons work is held visible by the actions. Active conversations come first, with marks and type glyphs aligned at the left and harness names at the right. Below them give Archived, Environment and Project settings their own disclosures. Keep archive order and Re-activate. Show the environment source and status even when closed. Bring a refusal, failed resolution or missing harness to the operator's attention above the list, with a way straight to the details. Keep the existing approval comparison and the explicit request to show values. Put rename, tags and the existing removal confirmation in Project settings.
- **Combined glyphs.** In `Naming.tsx`, let `Types` recognize the two exact sets in any order. Use one glyph in the usual tone wherever the conversation shows its types, including Needs You, the archive and the reply recipient. Name every constituent type in the tooltip and accessible name. For any other set, including a custom type, start with today's separate glyphs. The filter and the dialogs still offer each type separately. No change to titles, stored types or matching.

## The project list, agreed 2026-12-11

Michael wants the project page to follow the [tree](group-the-side-panel-by-working-context.md). Put the active conversations that hold no working context first. Then show each working context with the same Guide, in the order the project's conversations first name it. Within a group keep the project's order. A shared conversation appears under every context it holds. “Retry policy” in the drawing appears under sync and storage, counts once in the project total, and opens the same conversation from either row.

Let the heading say the context. Use the tree's name and type glyphs beneath it, with the harness at the right. The project page still shows the full active set regardless of the tree filter. The archive stays chronological with one row per archived conversation. The [last-instructed arrow](last-pointer-within-contexts.md) stays in the tree.

## Reading a busy page

On 2026-12-11 Michael said “it's not a "problem" at all yet... i just feel like the page is starting to get messy, and giving it a pass to make it parse more easily will help.”

Give a heading a little more space above than below so it reads with the rows it introduces. Keep the rows close together. Align the attention marks, type glyphs, names and harnesses down the page. When a long name wraps, start its next line under the name. Leave the side tree's rows on one line. Keep each heading a plain label. No new controls for managing the list.

Use the same grouping rule in `Sidebar.tsx` and `ProjectDetail.tsx`. A simple pass through the project's active conversations can put each straight into its groups in order. Keep the tree's existing filter behavior, including heading order and which headings a shared conversation appears under.

## Seeing it in mega

The earlier [layout](../../../work/mega-header-and-project.html) and [grouping comparison](../../../work/mega-conversation-groups.html) are sketches. Their external glyphs failed to appear for Michael. Use the embedded artwork and show the actual page in both palettes before the final pass.

- Show a busy project as well as a small one. Fill more than a screen with a mix of singletons, several agents on one context, a shared conversation, long names and rows with glyphs alone. Look halfway down the page as well as at the top. Check that the next group is easy to pick out, every row opens the right conversation and the project total counts the shared one once.
- In `checks/side.mjs` and `checks/tree.mjs`, look at a 200px panel, a singleton, an unnamed conversation, a shared one, keyboard focus, selection, dragging and filtering. Exercise both combinations in different orders, a custom type and the separate filter and edit toggles. Check the agreed project list, the archive and Re-activate.
- Cover both wider dialogs on desktop and at 360px, including a long path and working context. Check the header with a long title, more than one context, a selectable session ID and stale and archived states. Exercise a blocked project and an environment that changes while the page is open. Use the existing side, conversation, panel, first-run and environment suites.
- Update the current guide, glossary where needed, checks guide and changelog in the build. Check the README picture. Run `make test`, `make checks` and the batch Terminus review.

## Built, 2026-12-12

Built as one UI batch, uncommitted. Nothing in the service, registry, logs or adapters changed. Michael approved the first visual pass and the revised New conversation layout.

- **Glyphs.** `combinedGlyph` in `ui/src/naming.ts` recognizes the two exact sets in any order, and `Types` draws one glyph with every type in its title and accessible name. The drawings are in `ui/src/components/TypeDrawings.tsx`. The brain is the candidate with wider folds, cut out by a mask with an id of its own per instance. Godzilla is redrawn as pixel art on a 14-pixel grid, so it stays crisp at 1x. Michael kept both.
- **Grouping.** `contextGroups` in `ui/src/naming.ts` is the one rule for the tree and the page, a single pass that puts each conversation into its groups in order. The tree passes the filter's `contextsShown`, so its filter behavior is unchanged.
- **Guide.** A 1px line in `--guide`, drawn by each group's list, beside the rows in the tree and on the page.
- **Project page.** 960px. The head carries the name, star, Adopt and New conversation in words, and the checkout. A held reason is said by the actions only when no notice says it. The environment's refusal, failed resolution or missing harness is said above the list, with Environment details. The rows are a grid, so the marks, glyphs and names align across groups. Headings sit a step left of the marks, with the Guide between, which Michael kept. Archived, Environment and Project settings are disclosures. Archived rows give the harness in words with the time, which Michael kept. The page is keyed by the project alone, so a rename keeps settings open.
- **Header.** A strip with the project, which links to its page, and the harness. The title and its glyphs wrap, with the state on the right. "also on" lists the other contexts. Session details, closed at first, holds the checkout, the id, which selects whole, and the environment.
- **Dialogs.** New conversation and This mega are 720px (`Dialog`'s `wide`). New conversation pairs the harness with its mode and the model with its effort, in flex rows that wrap. This mega stacks its values below 560px.
- **Checks.** A new suite, `checks/project.mjs`, has a busy project of 30 active conversations in 32 rows, a small one and a blocked one, with the header and the two dialogs. The other suites follow the new page and header, and the README picture is remade. Terminus was `clean` on three passes, and their advisories are in the [journal](../../journal/2026-12-12.md).
