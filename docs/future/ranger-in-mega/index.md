---
title: ranger in mega
state: evaluating
created: 2026-12-19
tags: [epic, spike]
---

Bring Ranger into mega using the [embedded module](#embedded-interface-settled-2026-12-21). In stage 1 (`da75af1`), an enabled environment [runs Ranger](../../current/mega.md#ranger) over its projects. Stage 2 (`ae47b9f`) carries each project's reads and writes [through its environment](#through-the-environment). [Stage 3](#stage-3-ranger-in-the-main-pane) opens the pane. Curation follows.

## The aim

Open a project's roadmap from mega, wherever the checkout lives. Make Ranger's v1 board and v2 interface each feel like part of mega. Keep Ranger useful on its own, including its standalone server over many projects. Use this first integration to learn what it takes to bring another tool into mega.

Keep changes in both projects small and easy to revise. Reuse what each already does, take simple precautions and let experience with the integration tell us where more protection is worth the cost.

## Switching views, settled 2026-12-20

Michael leaves two browser tabs open today. He can switch to one, do something there and come back to the other exactly where he left it. Give him that same freedom inside one mega tab.

A single glyph opens Ranger for the project in mega's main pane. The navigator stays put. A conversation and Ranger take turns using the whole pane. Leave a split view out. Selecting the project name still opens its project page.

Keep both drafts and both places. Leave a reply half written while reading a card. Leave an item half edited while answering an agent. Return to the same conversation or the same item, with the edit, reading position and way back to the filtered list intact. Switching views should take no save or discard decision. Keep each project's place separate, including when two environments use the same project name.

Try opening a v2 item from a saved search, starting an edit, answering an agent, returning by the glyph and pressing **Save**. The same search should reopen with its query and filters. The [spike's glyph](../../../probes/ranger/mega-spike.patch) restores only the fragment, so Save stays on the item. Keep Ranger's `history.state` with each project's last address and restore them together. Leave the contents to Ranger. An item link opened in a fresh tab has no search to return to.

The [navigation sketch](../../../work/mega-ranger.html) tries the glyph beside the project name in the tree and in the rail pop-out. Try Ranger's binoculars. The drawing is open. Ranger's columns already mean the Roadmap view, one of several places the glyph could take you.

## Ranger is optional, settled 2026-12-20

Mega must install, start and work without Ranger. Leave the integration off unless the operator enables it in mega's configuration. With it off, show no glyph and make no calls to Ranger. With it on, show the glyph for every project, including a checkout with no roadmap yet. Opening that project in Ranger should explain what is missing and leave the checkout alone.

Each environment enables Ranger in its own `mega.yaml`. Central takes that choice from each connected environment and needs neither a Ranger installation nor a switch in `central.yaml`. If fortyfive enables Ranger and twentytwo leaves it off, central offers Ranger on every fortyfive project and on none of twentytwo's, just as each machine does locally.

Install the Ranger binary on the enabled machine. Mega starts and stops one Ranger process for that environment and supplies its registered projects. Adding a project to mega should be enough. The standalone daemon and its project list stay independent.

## Restart Ranger after an update

Michael pushes a new Ranger build to fortyfive while an agent is working there. Once the binary is installed, he can restart just the Ranger that mega manages on fortyfive. All its projects pick up the new build. Central, both megas, their agents and any standalone Ranger keep running. Twentytwo can upgrade another day.

Try a **Ranger** row in the machine's [version dialog](../../../ui/src/components/About.tsx). From central, open **Environments → Version on fortyfive**. Locally, open **This mega**. Show the build reported by the running process beside **Restart Ranger**. Resolve the executable again on restart and refresh the row when the replacement answers. If it fails to start, show the reason and offer **Start Ranger**. Only a live, enabled environment can take the command. If the reply is lost, read the status again before offering another attempt.

Ranger ships its interface in the binary. A restart can reload the affected Ranger views and lose unsaved edits. Put “Save any Ranger edits on fortyfive before restarting” beside the button. Keep mega open and check that Curation resumes. Leave draft recovery and coordination across tabs out of the restart.

## One trip through central

Michael can work with agents on fortyfive and twentytwo in one tab. To see what comes next he still has to go to the machine running ranger. Suppose both machines have a project called `mega`. From the project on twentytwo, open Ranger, read a card and return to the conversation with the draft intact. The card, its links and its images must all come from that checkout. Changing projects belongs to mega in this view.

Try the same trip from the machine's local mega. A project without a roadmap, a missing ranger and an offline machine should be distinguishable. None should interfere with conversations.

## One place to work, two versions of ranger

Michael wants the move into ranger to feel like opening another part of mega. V2 is still taking shape around what the last year of work has taught him about items and their lifecycles. Ranger already chooses the interface from the project's convention (`ProjectRoute` in ranger's `ui/src/App.tsx`). Keep that choice in ranger. An operator should be able to move between a v1 and a v2 project in one workspace without choosing a version or migrating either project.

Try this division of responsibility.

- **Mega** keeps the navigator, workspace, project and machine identity in place. Give ranger the available space and the current palette, typography and spacing. The standalone ranger keeps its own application header and project selector.
- **Ranger** supplies the controls and interaction for the selected project. On v1, filter the board and open a card. On v2, go from the queue to a stage awaiting acceptance and back to the same list. Keep the richer item model, independent views and lifecycle in ranger as they evolve. Reading a conversation in mega leaves the stage awaiting acceptance.
- **At the boundary**, try both palettes and fold and expand the rail with an item open. Check where focus returns, which shortcuts work inside an editor, and what Back does. Try Ctrl+/ during an edit, answer an agent on the other machine and return to the edit. Change the file elsewhere in the meantime and check that Ranger still detects the conflict on save.

## Curation, settled 2026-12-20

Call the v2 view **Curation** in Ranger itself, both standalone and embedded. Keep the two sources Ranger already has, written requests on items and stages and built stages awaiting acceptance. Say what each entry asks of the operator.

An agent reports a stage built. Michael reads the return, tries the change for a few days and comes back to decide whether to accept it. Mega's **Needs you** can be empty that whole time. Ranger still has the stage.

## A square on the Ranger glyph

Try the workspace switcher's small red square at the upper right of the Ranger glyph wherever it appears. It means this project's v2 Curation list has at least one entry. Give the count in the tooltip and accessible name. A v1 board, a flag or uncommitted work alone gets no square.

Suppose an agent on fortyfive has a question and a project on twentytwo has two Curation entries. Mega shows one waiting conversation and a square on twentytwo's Ranger glyph. Answering the agent clears the conversation count. Opening Ranger returns to the same place, even halfway through an edit. Reading the list leaves the square in place. When Ranger reports the last entry gone, the square goes too. Leave Ctrl+/, the conversation segments of each ring and workspace counts alone.

The mark should work before the first visit to Ranger. At `5675cf5`, Ranger's v2 project has the list (`needs`). Try having Ranger supply a small, read-only summary through the owning environment. Check that a change made elsewhere reaches central while a conversation is open, without loading a whole board for every glyph. Keep last-known information distinguishable from a live report of zero.

Avoid polling Ranger's current project index for the marks. In `internal/server/projects.go`, `Index` loads each detected project and asks git for its status. The v1 load can even move a legacy `order.yaml`. Check that displaying the rail leaves those files untouched.

## Curation on the collapsed rail, settled 2026-12-20

When Ranger is enabled, **Show curation on project rings** is on by default. If a project already has a ring and its v2 Curation list has entries, show the same red square just outside the ring's upper right edge. Leave the lower right for a missing checkout. Pressing anywhere on the ring, including the square, opens the usual project pop-out.

Each named workspace can turn the indicator off in **Manage workspace** beside “Show activity outside this workspace”. Offer the checkbox only where Ranger is enabled. **All projects** uses the default.

In the [sketch](../../../work/mega-ranger.html), the same project belongs to `hq` and `focus`. Leave the square on in `hq` for planning and turn it off in `focus`. Only the ring and its label change. The Ranger glyph in either pop-out still shows the square and gives the count. Curation adds nothing to the workspace switcher's outside activity.

## A design system for application extensions

Bring ranger closer to mega's design language in ranger itself, so the standalone application benefits too. Both already use Source Serif 4. The [mega stylesheet](../../../ui/src/index.css) pairs it with Nordwand Mono for labels and offers two palettes. Ranger uses Source Code Pro, a different type scale and a light palette. Its layout expects the whole browser window.

Try the v1 board and a v2 item editor beside a mega project page. Match the type scale, spacing, controls and focus treatment. Switch palettes with the editor open. Can ranger use the same names for text, borders, selection and emphasis as mega while keeping its own way of marking uncommitted work?

If a small set of shared rules emerges, write it down for the next extension. Start with the CSS variables an extension can expect, how it fills the space mega gives it and how its controls behave. Keep the board, queue and stage interactions in Ranger.

## What to try first

The [integration spike](../../research/ranger-in-mega.md) is complete. Its [browser check](../../../checks/ranger/embed.mjs) and [patches](../../../probes/ranger/README.md) are the evidence. With the same v2 editor, the module preserved the address, focus and editor scroll in Chromium and Firefox. The iframe lost the item address in a second tab and could take over Back while hidden. Without the shadow root, Ranger's CSS broke mega's layout.

### Decisions after the spike, 2026-12-20

- Load Ranger's JavaScript module dynamically. Ranger renders into a shadow root with its own React root. Take colours and faces from the host's CSS variables.
- Mega owns the tab and the prefix `#/r/<id>`. Ranger owns the route after it and renders links with the host's address. In mega, check that reloading the tab and opening an item link in a new tab both reach the right item on the right machine.
- Keep the pane mounted across ordinary switches. Ranger ignores navigation when the fragment belongs to another view. It polls only while the tab is visible and the fragment belongs to this project. In mega, verify that project and item reads stop and resume both when switching tabs and when switching to a conversation and back.
- Run one headless Ranger per enabled environment with a project list supplied by mega. Keep the standalone daemon independent.
- Give each project its own module URL. Accept one download per opened project in a tab for now. This keeps each project's location and shadow root separate.
- Include writes in the first usable integration. Keep Ranger's save and conflict behaviour and [central's existing rules for commands](../../../internal/central/dispatch.go).

### Embedded interface, settled 2026-12-21

Use Ranger's embedded entry as described in its `docs/current/ui-and-serve.md`. Read `{base}embed/manifest.json` under the project's own base URL. Import the file named by `manifest["src/embed.tsx"].file` relative to `{base}embed/`.

```ts
const view = await mount(element, { project, hashPrefix, fetch })
```

Mega supplies the element, the project's configured Ranger name, its route prefix and a function that takes a browser `Request` and returns a `Promise<Response>`. Ranger derives its base URL from the module URL as in the spike. Switching views leaves the mount alone. Call `view.unmount()` when the pane goes away or its build is replaced.

Ranger uses the supplied fetch function for API reads and writes and for file text under `/future/`. Mega binds it to the selected project and handles central's sign-in and machine generation checks. The browser loads images and follows attachment links directly.

Pass through the status of the project's first `v2/project` read. Ranger opens v2 on 200 and the v1 board on the 400 the API reserves for a convention mismatch. On any other answer or a failed request, Ranger shows the failure and offers **retry**. In the central check, interrupt the link after the module loads but before that read completes, then retry once the environment is back.

### Headless Ranger, settled 2026-12-21

Ranger `6d4aff2` added a choice of starting directory or project list to `ranger serve`. Both modes run in the foreground on loopback without a tray. The standalone `ranger daemon` stays independent.

- `ranger serve` means `ranger serve --project .`. Accept a relative or absolute directory and use Ranger's usual upward discovery from there. A missing directory should give an error before discovery can pick up a parent project.
- `ranger serve --config <file>` uses the daemon's existing config format and reads the supplied file on each request that lists or looks up projects. Loading the page or the embedded module alone says nothing about whether Ranger can read the config. Skip directory discovery. A bad config prevents startup. An unavailable checkout leaves the others usable.
- Reject an explicit `--project` together with `--config`, even when the operator typed `--project .`. The implicit default allows `--config` alone.
- In config mode, an explicit `--port` wins over the configured port. With `--port 0` the system picks a free port. The listener stays put when the project list changes. In single-project mode, zero still selects Ranger's default port.

Mega will supply its own config file for each enabled environment. Ranger's `checks/embed.mjs` exercises `serve --config` with both conventions and checks that a project list change reaches the next index read without restarting Ranger.

### Startup announcement, 2026-12-21

Ranger `a156d90` added the startup announcement. Mega runs the following command with the path to its generated config file.

```sh
ranger serve --config ranger.yaml --port 0 --announce-json
```

Ranger reserves stdout for exactly one newline-terminated object. Logs and diagnostics go to stderr throughout, including verbose output and shutdown. A developer build might announce

```json
{"url":"http://127.0.0.1:43127","build":"v0.1.x [developer build]"}
```

`url` comes from the bound listener. `build` is Ranger's `build.String()`, which includes the version and commit on a stamped build. Mega displays that string as supplied. Keep the address local to the owning mega and use the announcement only for the lifetime of that process. Installing a new binary leaves the displayed build alone until Ranger restarts.

The line confirms the bind. Individual checkouts can still be unavailable. A bad config or failed bind should exit with an error on stderr and no announcement. Without the flag, keep today's output.

In a disposable checkout, launch with the flags above, read the line while Ranger is running and fetch the project index at the announced URL. Check that stdout stays quiet through shutdown. Try a busy port and verify that no address is announced.

## What central trusts, settled 2026-12-20

For now, the operator trusts every enrolled environment. Central can load the [module](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules) shipped in fortyfive's installed Ranger into the signed-in page that also controls twentytwo. Keep repository content untrusted. A project supplies cards and attachments. The installed Ranger supplies the code.

Revisit this design before accepting code from a [sandboxed environment](../sandboxed-ephemeral-environments/index.md) whose tooling the operator cannot trust. An ordinary [same-origin iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) shares that trust. Leave support for untrusted environments out of this integration.

## Through the environment

### Stage 2, one namespace per project, settled 2026-12-21

Give each project the [spike's](../../research/ranger-in-mega.md) base URL, `/api/projects/{id}/ranger/`. On central, the outer ID picks the machine and its project over the existing link. The [owning environment](../../current/mega.md#what-central-knows) checks that the project is registered and uses only the Ranger it manages. The browser supplies no workstation address, port or checkout path.

Mega knows which requests belong to that project and which can change it. Ranger owns the operations, their arguments, validation, file changes and conflict replies. Keep [central's routes](../../../internal/central/routes.go) explicit about reads and actions. A new Ranger operation within the same project and HTTP methods should need no new route in mega.

| Under the project's base URL | What passes |
| --- | --- |
| `embed/` | Read the installed Ranger's manifest and module files. |
| `api/v1/projects/{project}/` | Carry Ranger's GET requests as reads and POST, PUT and PATCH as [actions](../../../internal/central/dispatch.go). Preserve Ranger's query, request body, response status and body. |
| `roadmap/{project}/` and `future/{project}/` | Read files from the selected checkout. Keep these separate from the installed module. |

The outer ID decides which checkout the request may reach. Wherever Ranger's path repeats the project, require the local ID of that same project. Refuse a mismatch. Leave the server-wide project index and standalone UI outside this namespace.

### Attachments, first pass, 2026-12-21

Keep the material that explains a card beside the card. A v2 stage can show a screenshot under the paragraph that describes the interaction. A v1 card can illustrate a proposal with a diagram. Use the same rules locally and through central for files under `roadmap/{project}/` and `future/{project}/`.

| Material | What the operator sees |
| --- | --- |
| Markdown | Ranger renders the card, design, plan and stage text. Keep Ranger's links to items and sections working. |
| PNG, JPEG, GIF and WebP | Images appear in the text where the author placed them. |
| SVG | Show the diagram as an image. For a direct link to the SVG file, offer a download. |
| HTML and other attachments | Download the file. Leave a general document viewer for a demonstrated need. |

An [SVG used as an image](https://developer.mozilla.org/en-US/docs/Web/SVG/Guides/SVG_as_an_image) has different browser restrictions from an SVG opened as a document. Keep repository files out of the signed-in page as executable documents. Apply the download rule to the file response itself, including when someone opens a link in a new tab. Keep the installed Ranger's `embed/` files separate so its module still loads.

### Stage 2 checks

- On central, open a project other than the server default. Give the other machine a project of the same name. A save must change only the chosen checkout. Try naming a second project on the same machine inside the first one's URL and verify that the request never reaches Ranger.
- Read a v1 board and edit a v2 item locally and through central. Search with a query, load an item's files and check that the replies retain Ranger's convention and error handling. Try a broken checkout beside a working one, then repair it without restarting. Check that a slow checkout leaves the other usable.
- Move a card, then repeat with the card edited elsewhere before the move. Ranger's conflict needs a fresh read. Ask from an outdated machine view and verify that central sends nothing. Lose the reply after a successful move and verify that the move is never repeated automatically.
- On both the local page and signed-in central, read a stage file with a relative PNG screenshot and a card with an SVG diagram. Check that the images load from the right checkout. Open a direct link to that same SVG, an HTML file and an unrecognized file type. Verify that each downloads and the file contents survive the trip.

## Stage 3, Ranger in the main pane

Open, edit and save on the real mega page, locally and through central. Start with the [binoculars](#switching-views-settled-2026-12-20) in the tree and the rail pop-out. Give the glyph the name **Ranger**. A press in the pop-out closes it and leaves the rail folded. Keep the project and, on central, the machine identifiable with the rail folded. Leave Curation, its marks and workspace options for the next stage.

Try one optional `ranger_project` on each project in the [state read](../../../internal/server/projects.go). An enabled machine gives it the local ID it wrote into Ranger's config, even when Ranger is stopped. Central qualifies the outer ID as usual and leaves this name alone. Use the outer ID for the address, module URL and place in this tab, and the local name for `mount`. An older or disabled machine omits the field. Showing the navigator should load no Ranger code or roadmap data.

Make Ranger a [selection](../../../ui/src/selection.ts) subject to the same [workspace](../../../ui/src/workspaces.ts) as the project. Open the [module](#embedded-interface-settled-2026-12-21) on first use. Keep the tab's workspace query when following a link. Restore the fragment and its history state together when returning by the glyph. A direct link, Back or Forward opens the place it names. Drafts need only survive switches in this tab.

If the manifest, import or mount fails, keep the navigator usable and offer **Retry** in the pane. Once mounted, let Ranger show its own errors. Keep an edit through a link break. A save from a stale view must reach no checkout. Give the operator a way to resume on the live view with the draft intact, then explicitly save again. Never replay the change. A deliberate [Ranger restart](#restart-ranger-after-an-update) can discard that machine's mounts and load the new build on demand.

### Stage 3 checks

Use a real Ranger with mega's own navigator and pane. The [transport check](../../../checks/ranger/transport.mjs) supplies fixtures and a relay. Its substitute host cannot exercise the switch.

- On central give both machines a project called `shared`. Start from a saved search on twentytwo. Edit an item, use Ctrl+/ to answer a request on fortyfive, then return by the glyph. Check editor focus, cursor and scroll. Save once. Only twentytwo changes and the filtered search returns. Try a conflict too.
- Leave a reply half written and scroll up in its conversation. Open Ranger and let more output arrive. It stays unread. Return to the draft and the same passage. When starting at the bottom, keep following new output on return.
- Check v1 and v2, Back, Forward, a link in another tab, hidden polling, both palettes and both rail positions. Try a disabled environment, a project with no roadmap, a stopped Ranger and a broken link. Check the first read's retry and a stale save. Restart Ranger on one machine with a different build and keep the other machine's edit open.

### The pane heading, 2026-12-21

For the next visual pass, use **A, Project heading** in the [header sketch](../../../work/mega-ranger-header.html). Mega can do this on its own. Align the project link with Ranger's controls and the first lane, 16px in. Set it like the project page title, 20px Source Serif 4 at weight 600. On central keep the machine beside it in 12px Nordwand Mono. At the right put the binoculars and “Ranger” in the muted colour. Drop the dividing line. Keep the project link and the machine's disconnected mark working as they do today.

Michael prefers **B**, where the project and Ranger's controls share a row when they fit. Revisit it when Ranger next works on its embedded header. Ranger would need to offer a place for the project link in that row. Leave Ranger's v2 work uninterrupted and keep mega out of Ranger's internal layout.

## What carries over

Identify what a second tool would need from mega to appear on a project, reach the right checkout, report availability and let the operator return to work. Keep the roadmap vocabulary in ranger. Wait for a second use before designing a general plugin API.

[Agent coordination](../agents-roles-and-lifecycles-in-a-project/index.md), including linking stages to agents and handing work between conversations, still waits on zodiac, the constellation and ranger's work model.
