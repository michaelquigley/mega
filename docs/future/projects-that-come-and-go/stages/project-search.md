---
title: Find a project and come back to the search
status: built
terminus: clean 069e87965dbe
accepted: 2026-12-29
---

# Stage 1

Build [Search](../design.md#search) using the existing project list. Every registered project is active at this point. Leave the All, Active and Suspended filter until [stage 3](suspended-projects.md). Keep the scope control. Read the [shared plan](../plan.md).

## A page of its own

- Add Search to the main pane via `ui/src/selection.ts` and `App.tsx`. Give it a magnifying glass button in the shared `SideFooter` on panel and rail, with a label and selected state. Try Ctrl+Shift+Space to open Search with the field focused, or refocus it when already there. Follow the page's dialog, modifier and composition rules. Include the shortcut in `Shortcuts.tsx`. Leave Ctrl+Space, the side filter and any reply draft alone.
- A fresh visit shows the workspace name and All projects as scope choices in a named workspace, the current one selected. In All projects omit that control. Use a visible label and native field, keyboard-operable choices and ordinary project links. Keep the field and results usable with long paths, a folded rail and either palette. Say when nothing matches and distinguish an empty workspace. A missing or unresolved workspace must never fall through to a list of all projects.
- Filter the existing `view.projects` or, only when broadened, `state.projects` as the operator types. Match all words without regard to case across display name, registered path and the owner's displayed name. Reuse the word matching in `filter.ts` without touching the side filter's state. A blank query lists the whole scope. Sort by project name with machine and ID breaking ties. Show name, path and, at central, machine, including last-known and unreported notices using the same ownership rules as the rest of the page. Take no action on the project and read no conversations to produce a result.

## Getting back

Put the search behind one address such as `#/search` in the tab's workspace. Keep the text and scope on that history entry, using the existing browser history machinery in `selection.ts`. Replace as the controls change. Avoid a new Back step per character. The search page and controls must follow Back and Forward, even across two entries with the same hash. A fresh visit starts narrow. The workspace switcher retains its ordinary behavior.

Use a project link in the current workspace for a member even while broadened. Mark an outside result “Opens in All projects” and link directly to the project there. Handle an ordinary click or keyboard activation in the same document with `switchWorkspace(null, projectSelection)`. Following the changed query in the browser would reload the page and lose in-memory drafts. Keep the real href for modified clicks. Don't join, star or open a remembered conversation along the way. On Back, restore the search and focus the result by its machine-qualified project ID. If that result is gone, focus the search field. Keep the existing behavior of Ranger addresses and the operator's side panel.

Opening a result should run no checkout command. Today `Compare` in `EnvironmentSection.tsx` asks for the approved version from Git even inside a closed disclosure. Use `ProjectDetail`'s existing `open.environment` to mount the comparison only when the operator opens Environment. Leave the summary, changed-file warning, override draft and approval rules intact.

## Try it

Start a `checks/search.mjs` suite. In a named workspace find an empty project by part of its path, search from the rail with an unsent draft and a side filter, and go back to both intact. Try mixed case and multiple words, no match, clearing, a long path, keyboard alone, a modal open, focus, Back and Forward. Check that opening Search and a project leaves unread replies alone.

At central, use the Music example from the [card](../index.md), both copies active for now. Carry an unsent reply in Music through the outside result and Back. Verify the document survived, the broadened results return and the draft is intact. Check scope while the tab's workspace resolves, inside links, the current tab after a modified click, the list after a rename, and a disconnected machine. No widening by default, even for zero matches. Test a workspace with no members and a stale workspace address.

In `checks/environment.mjs` reach the project with a changed file through Search. Count requests to `environment/approved`. Expect none before opening Environment and the usual side-by-side comparison after opening it.

Run `search workspaces side rail panel combined environment` and the [shared gates](../plan.md#at-each-handoff). Leave the shortcut for Michael to try in his browser, with the button usable even if the desktop takes the key.

## Progress

Built on 2026-12-29 in `3b5b2d7`. The [guide](../../../current/mega.md) describes Search as built, and the [journal](../../../journal/2026-12-29.md#project-search-is-built) has the evidence.

- Michael confirmed Ctrl+Shift+Space opens Search in his browser. Keep the shortcut and put Search immediately after the light/dark toggle on the panel and rail. The magnifying glass also works in a [fresh LibreWolf profile](../../../../probes/search/README.md) where the shortcut arrives as Ctrl+Space.
- **The footer's selected state is shared,** so the Environments button now shows it too on its own page.
- The stage's seven suites and `make test` pass. A full browser run passed apart from steps in `activity` and `project` that depend on where the scratch directory is. Both passed from a shorter path, `activity` in `/tmp`.
- Terminus `643960d13be0` was `clean`. Two of its three advisories are fixed. Elio vetoed `search-unavailable-empty-central` as too rare to earn the code.
- After the footer reorder, `make test` and the `search`, `rail` and `side` suites passed. Tab now goes from the palette toggle to Search. Terminus `069e87965dbe` was `clean` with no findings.
