---
title: ranger in mega
state: researching
created: 2026-12-19
tags: [epic, spike]
---

Bring Ranger into mega using the [embedded module](#embedded-interface-settled-2026-12-21). Ranger can now serve an environment's projects headlessly. Next, have it [announce its address and build](#startup-announcement-2026-12-21) so mega can manage the process. Then connect the pane and its reads and writes through mega.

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

Michael chose one JSON line from the running Ranger after it binds. Give `serve` an opt-in flag. For a generated file named `ranger.yaml`, mega would run

```sh
ranger serve --config ranger.yaml --port 0 --announce-json
```

Reserve stdout for exactly one newline-terminated object. Send logs and diagnostics to stderr throughout, including verbose output and shutdown. A developer build might announce

```json
{"url":"http://127.0.0.1:43127","build":"v0.1.x [developer build]"}
```

`url` comes from the bound listener. `build` is Ranger's `build.String()`, which includes the version and commit on a stamped build. Mega displays that string as supplied. Keep the address local to the owning mega and use the announcement only for the lifetime of that process. Installing a new binary leaves the displayed build alone until Ranger restarts.

The line confirms the bind. Individual checkouts can still be unavailable. A bad config or failed bind should exit with an error on stderr and no announcement. Without the flag, keep today's output.

In a disposable checkout, launch with the flags above, read the line while Ranger is running and fetch the project index at the announced URL. Check that stdout stays quiet through shutdown. Try a busy port and verify that no address is announced.

## What central trusts, settled 2026-12-20

For now, the operator trusts every enrolled environment. Central can load the [module](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules) shipped in fortyfive's installed Ranger into the signed-in page that also controls twentytwo. Keep repository content untrusted. A project supplies cards and attachments. The installed Ranger supplies the code.

Revisit this design before accepting code from a [sandboxed environment](sandboxed-ephemeral-environments.md) whose tooling the operator cannot trust. An ordinary [same-origin iframe](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe#sandbox) shares that trust. Leave support for untrusted environments out of this integration.

## Through the environment

The [owning environment](../../current/mega.md#what-central-knows) resolves the selected project ID to its registered checkout. Ranger supplies the UI and handles convention detection, refresh and file operations. Central carries the interaction over the existing link. The browser needs no route to a workstation, and mega keeps no second roadmap.

- Under each project's base URL, carry `embed/`, `api/v1/projects/{project}/`, `roadmap/{project}/` and `future/{project}/`. The embedded view needs no project index. Open a project other than the server default and verify that a save changes only that checkout. Exercise both the v2 editor and the v1 board that mega's own roadmap uses.
- Give each embedded view access to just its own project. Try a v1 and a v2 checkout alongside a broken one, then repair it without restarting. Check that a slow checkout leaves the other usable.
- How do we confine the view to the selected checkout? Keep [central's routing](../../../internal/central/routes.go) explicit. The browser should never supply a host, port or checkout path. Work out how to serve repository attachments safely alongside a signed-in mega page.
- Exercise writes through central. Move a card, then repeat the trial with the card edited elsewhere before the move. In a separate trial lose the reply after a successful move. A conflict needs a fresh read. An uncertain move must never be repeated automatically.

## What carries over

Identify what a second tool would need from mega to appear on a project, reach the right checkout, report availability and let the operator return to work. Keep the roadmap vocabulary in ranger. Wait for a second use before designing a general plugin API.

[Agent coordination](agents-roles-and-lifecycles-in-a-project.md), including linking stages to agents and handing work between conversations, still waits on zodiac, the constellation and ranger's work model.
