# CHANGELOG

## Unreleased

FEATURE: **Suspend project**, at the foot of a project's page, puts a project away. Its idle agents are released, it leaves the side panel, and new work there is refused until you choose **Resume project**, across restarts and with its checkout gone if need be. Search finds it under **Suspended**, with its conversations to read. Save Ranger edits first, since suspending closes the project's Ranger panes. Resume every suspended project before going back to an older mega on that machine, which would run them as active and forget they were suspended.

CHANGE: Removing a project is refused while something is still under way in it, such as an adoption reading its session. Try again once it finishes.

FEATURE: **Search** finds a project by part of its name or checkout path, and on central by its machine's name. Use Ctrl+Shift+Space or the magnifying glass just after the light/dark toggle on the panel or rail. Search looks in the tab's workspace until you choose All projects, and Back returns to the search as you left it.

FEATURE: Environments on central shows how long central, each machine's mega and each link have been up, and a machine's page how long its Ranger has. After a restart on the same build you can tell whether mega came back or only the link reconnected. A machine shows its mega's and Ranger's once it runs this build.

FEATURE: Environments on central shows the machines at work. Five minutes of each machine's conversations and link traffic, with its plan limits, stand on one grid under the team's total. It counts conversations through the tab's workspace, and **Show activity outside this workspace** now covers it too.

FEATURE: `mega.yaml` can define stdio MCP servers and group them in named profiles, so two conversations in one checkout can have different tools in Claude Code, Codex or pi. Choose one in New conversation, set a project's usual one in its Project settings, or release a conversation and change it from More. A conversation keeps its choice through release, restart and return. Going back to an older mega loses the choices saved.

FEATURE: **Shut down Central** on the Environments page ends central after a confirmation, while every agent goes on working. With `Restart=always` in central's systemd unit it comes back on whatever build is installed. A unit from the earlier guide has `Restart=on-failure`, which leaves central down: change it before using the button.

CHANGE: Each machine on central has a page of its own, opened from the grid. Its version, Rename, Revoke, Shut down and Restart Ranger have moved there, with its conversations of the last five minutes and its plan limits in full.

CHANGE: The tested range for Claude Code now reaches 2.1.357, so mega no longer calls that build newer than it was tested with.

CHANGE: More buttons are glyphs, each with its name in a tooltip, and most of the explanatory text is gone. Words stay on approvals, confirmations and where they tell choices apart. The version panel says how long ago a build was made, and mentions the page only when it is out of date.

CHANGE: The Environments pages give each machine's activity, link and plan limits more height.

CHANGE: Opening a project whose environment file has changed no longer runs `git` in its checkout. Mega looks up the approved version when you open Environment.

## v0.1.4

CHANGE: **Claude Code conversations need `mega setup claude` once, before this build's first start.** Mega no longer runs its Claude bridge from the clone it was built in. Install this build, shut mega down when idle, run `mega setup claude` with the `--config` and `--data` mega runs with, and start it again. If your config sets `claude.shim` to a clone's `shim/claude`, remove it first, or keep it and look after that directory yourself. Codex, pi and central need nothing.

FEATURE: An installed mega runs without its source tree. The binary carries the Claude bridge, and `mega setup claude` uses npm to install the Agent SDK in mega's data directory, about 60 MB. Run it after each update while mega is stopped: it does nothing when the SDK is current. Until it has run, only Claude is unavailable, and mega says what to run.

FEATURE: Releases carry a build for Linux on amd64, tested on GitHub. Download it, put `mega` on your `PATH` and start it, with no clone, Go or build. The README says how to install, update and go back.

FEATURE: A mega can run Ranger over its registered projects. Set `ranger.enabled` in its `mega.yaml`; mega starts one Ranger once a project is registered, keeps its project list in step and stops it with mega. The version dialog, This mega or Version on a machine on central's Environments page, shows the build Ranger is running with Restart Ranger, or why it is not running with Start Ranger.

FEATURE: Where a mega runs Ranger, each of its projects shows binoculars in the navigator and in a rail ring's pop-out. They open that project's Ranger in the main pane, through central for another machine, in mega's palette, under a heading that names the project, linked to its page, and its machine. Each project keeps its place in Ranger, an unfinished edit and the search it came from included, while you answer an agent and come back. A change asked from before a machine reconnected is refused and waits for Resume, with the edit kept.

CHANGE: Archive works on a conversation whose agent has finished, with no Release first. Mega releases the idle runtime, waits for it to stop and archives the conversation in the one click. Archive still waits while a turn, a request or background work is outstanding, and says which.

CHANGE: The Needs you count on the collapsed side panel and the workspace switcher's marks take a request's colour only while an agent waits for your answer. When all that waits is unread output they are blue, as an unread conversation's mark is.

FEATURE: Plan limits show whether each window is ahead of or behind an even pace. A mark across the bar shows how much of the window has elapsed, and the line under it gives the gap in points and the time left until the reset, on a standalone mega and for each machine on central.

FEATURE: A project's pop-out on the collapsed side panel has a New conversation button beside Close. It opens the launch dialog for that project, on its own machine on central, which now names where the conversation will start, and the side panel stays collapsed.

FEATURE: Each machine on central's Environments page has a Version button beside its plan limits. It shows the build of mega that machine runs, with its harness versions, read from that machine as the dialog opens.

FIX: A failed turn says why. "Turn ended: error" is followed by the reason Claude or Codex gave, such as an expired login or a turn Codex's safety filter stopped, and by the reason for a refused prompt. A failure recorded before this update still shows "Turn ended: error" alone.

FEATURE: When Claude exits in the middle of a turn, the runtime error lists the calls of that turn that have no recorded result. Their results are missing, but they may not have caused the exit.

FIX: When Claude denies a tool call by itself, as in auto mode, the denial and Claude's reason are kept and appear among the native events. They were dropped before, leaving a warning in mega's log.

FIX: The version dialog on central, from the collapsed side panel's information button or the version at the foot of the side panel, no longer leaves a blank page. It shows central's own build and log file.

CHANGE: The tested ranges now reach Claude Code 2.1.354, Codex 0.179.0 and pi 1.11.0. Mega now reports all three builds as tested.

## v0.1.3

FEATURE: [`mega central`](README.md#central) lets you work with agents on several machines in one browser tab, with a single **Needs you** list. Connect each machine with `mega enroll` and keep using its local page as before.

FEATURE: central has its own workspaces and stars, so you can group projects across machines without changing how you arrange them locally. You can filter projects by machine name and shut down mega on any one machine when its agents are idle.

FEATURE: a crossed-out pencil on the control bar tells you when Codex is running in a read-only sandbox.

CHANGE: if mega can't confirm that a prompt arrived, it keeps your draft and warns you to check the conversation before sending it again. It never resends the prompt automatically.

CHANGE: the collapsed rail highlights the current project. Each ring's segments follow the order of the conversations in its pop-out.

CHANGE: `make push` builds mega and publishes the binary to your configured push depot.

FIX: if the connection drops mid-reply, mega waits for the complete reply so you don't see gaps in the text.

FIX: loading a long conversation's history no longer delays prompts, answers or live updates in other conversations.

## v0.1.2

CHANGE: **The HTTP API reads mega's state at `GET /api/state`, in place of `GET /api/workspace`, and the stream announces a change with `state_changed`, in place of `workspace_changed`.** Reload any open mega tab after restarting mega on this build: a page from an earlier build cannot read the new route and shows nothing until it is reloaded. Named workspaces are under `/api/workspaces`, and `POST /api/projects` takes an optional `workspace_id`. A project's `tags`, which only untagged builds since `v0.1.1` had, are gone with nothing to convert, and `PATCH /api/projects/{id}` no longer takes `add_tags` or `remove_tags`.

CHANGE: **The HTTP API replaces a conversation's `label` with `types` and `working_contexts` and renames a shutdown blocker's `name` to `title`.** Send each list in full and use `title` for display because a conversation's `name` can now be empty.

FEATURE: workspaces. A named workspace is a set of projects you choose, such as `music` or `hq`, and a tab shows one at a time, its needs-you list, Ctrl+/ and the rail included; all projects shows them all. Pick one from the switcher at the top of the side panel or with Ctrl+|, make one from New workspace, and choose its projects and their stars on its own page or in each project's settings. A project can be in several, starred in some and not others. In a tab each workspace keeps its own folds and reopens its last conversation when you switch back, and each has its own address, so you can bookmark one or open it in another tab. The open switcher marks each workspace with anything waiting for you, and "Show activity outside this workspace" puts a small square on the switcher when something waits elsewhere. A workspace only changes what a tab shows: shutdown still waits for every project, and the tray counts everything.

FEATURE: a conversation can hold types, such as design, planning or implementation, and working contexts, names for the pieces of work it is on, so two implementers in one project can be told apart. Choose them in the launch dialog and change them from the More menu, under "Name, types and contexts". Types show as small glyphs, with one brain for design and planning together, Godzilla for all three and a letter in a box for a type of your own, and contexts show by name, in the side panel, the header and the project's page. The types offered are `design`, `planning` and `implementation` unless `types` in the config names others, and a conversation that had a free-text label holds it as its one type.

CHANGE: a conversation's name is now optional. It is called by its first working context and then its name, such as "structured-editor · stage-3", else by its name, else by its types. A working context you add goes first, and the control on a context's chip makes another the first, so a conversation is called by what it is on now.

CHANGE: the side panel gathers a project's conversations under their working contexts. Each context is a heading with a fine line beside the conversations on it, one on several contexts shows under each, and one on none sits directly under its project. A row is one line, its types and then its name, and the needs-you list shows types too.

FEATURE: the side panel has a filter above the projects. Type into it, or press a type beside it, to narrow the projects to the conversations whose title, types, working contexts or project's name match; the needs-you list is never filtered. Ctrl+\` puts the cursor in it from anywhere, Escape clears it, and it is kept for the tab across a reload.

FEATURE: archive a conversation from its More menu to take it off the side panel and out of needs-you without losing anything: its history and its session are kept. Its project's page lists it under "Archived", where it can be opened to read or re-activated in its place in the project's order.

CHANGE: your existing stars become the stars of all projects, with nothing to convert. Going back to `v0.1.1` or an earlier build loses every named workspace, every conversation's types and working contexts and the archive, whose conversations become active again; an unnamed conversation shows there with a blank name.

FEATURE: Copy with citation, on a message or a fenced block inside one, copies it under a line saying where it came from, such as `reply from mega / copy-with-citation (implementation):`, with the text quoted below, so a reply pasted into another conversation says whose it is. Your own prompts say `prompt to`.

FEATURE: the collapsed rail shows a ring for each starred project, or for every project while none is starred, with a segment for each conversation that is working, waiting, unread, ended in an error or idle with its harness running; working segments breathe, and a missing checkout shows as the tree's error glyph on the ring. Pressing a ring opens the project's active conversations beside it, grouped as the side panel groups them, and pressing one opens it with the panel still collapsed; the project's name at the top opens its page. Pressing the needs-you count opens the next waiting conversation, as Ctrl+/ does. The rail's footer pins the palette, plan limits, keyboard shortcuts, idle shutdown and expand controls beneath the scrolling rings.

FEATURE: the control bar keeps the reply recipient in view with its type glyphs, project and conversation title, even when the side panel is folded. Context use is a small ring that turns red at 80%, with the full report in its tooltip.

FEATURE: type `@` in the opening prompt of New conversation to pick a path, just as in a reply. Enter picks, Escape dismisses the list and Ctrl+Enter launches.

FEATURE: copy a link or image destination directly from a message with the button beside it. Local paths now appear with their labels, including any line number.

CHANGE: the arrow marking where you left off is now kept per working context. Each context's conversations have their own, in the side panel and in a project's pop-out on the rail, and so do a project's conversations with no context, so you can see which conversation you last instructed on each piece of work; a conversation on two contexts can carry it under both. A group of one conversation shows none, and neither does the project's page.

CHANGE: when the page loses contact with mega for a second, a bar above the whole page says everything shown is last known and reports the retry state, and an open dialog says the same at its head at once. The background job count in the side tree and the needs-you list dims with the rest. The notices clear when the page catches up.

CHANGE: a project's page groups its conversations as the side panel does, under each working context with a fine line beside them, a conversation on several contexts under each and counted once. Rows line up down the page with the harness at the right, the star, Adopt and New conversation sit by the project's name, and the archive, the environment and the project's settings are disclosures, closed at first, with anything keeping work from starting said above the list. The side tree no longer has a star on its rows; a starred project still heads the tree in its own group.

CHANGE: a conversation's header puts the project, which opens its page, and the harness on a line above the title, the contexts the title does not say below it, and the checkout, session id and environment under Session details, closed at first.

CHANGE: in the side panel, the needs-you list stays at the top and the footer at the bottom, and the projects scroll between them. The needs-you list takes up to a third of the panel and scrolls within itself past that, its heading counts what waits, and a conversation opened by a click or Ctrl+/ is brought into view in each list. The footer is three centred rows, the controls, the connection with this mega's name, and the version, and it shows every connection state as an icon, with the state, host and retry details in its tooltip.

CHANGE: the side panel looks and works more like a desktop application's: its rows are tighter and its controls are flat until pointed at or pressed. From a row, the arrow keys, Home and End move through the projects or the needs-you list without opening anything, and Enter opens.

CHANGE: the light palette is stronger in the side panel, and the page behind it a little lighter, so the panel stands off it as much as it does in the dark palette. Waiting on you is magenta, apart from the notices' yellow, and the panel's scroll bars are thin.

CHANGE: the working mark is a small infinity that folds into a circle and out again, always turning the same way. It holds still under reduced motion and on last-known rows.

CHANGE: New conversation and This mega are wider, so paths and long labels fit, and New conversation pairs the harness with its permission mode and the model with its effort.

CHANGE: an Unsupervised conversation's control bar shows the permission mode, model and effort its next launch will use, each disabled until Resume acknowledges the lost supervision, where it showed none.

CHANGE: a conversation's More menu offers Start beside Release, enabled when the control bar's Start is, so a runtime can be started from either.

FIX: output that arrives while a pop-out is open (plan limits, keyboard shortcuts, the workspace switcher or a project's conversations on the rail) is no longer marked read behind it. It is read when the pop-out closes, and stays unread if you move to another conversation from it.

FIX: the page that shut mega down no longer says it finished too early. Send and Start say the shutdown is under way until mega confirms it. If the page lost contact before that, a mega started afterwards and shut down from elsewhere no longer counts as confirmation.

FIX: Ctrl+Enter in New conversation now waits until the Launch button is enabled.

CHANGE: the tested ranges now reach Claude Code 2.1.346, Codex 0.177.3 and pi 1.10.0, so mega no longer calls those builds newer than it was tested with.

## v0.1.1

FEATURE: a Claude, Codex or pi conversation's control bar shows how much of the model's context window its session holds, such as "context 41% of 200k", with when it was reported in its title. It stays after the runtime stops, until mega restarts.

FEATURE: the side panel's footer, and the rail, have a plan limits item that opens a pop-out with each Claude and Codex window: how full it is, as a bar beside the exact percentage, when it resets and when it was reported, collected from whichever conversations ran. It reads nothing on its own and forgets everything when mega restarts.

FEATURE: drag a conversation within its project in the side panel to change the project's order. The new order shows in the tree and on the project page in every browser, and survives a restart; the needs-you list keeps its own order.

FEATURE: a question can be copied as it was asked, as markdown or as plain text, from two controls on its card and on its row in the history, so it can be handed to another agent.

FIX: a turn cut short by a release or by its runtime exiting is no longer joined to the next one. The next prompt's turn is timed from that prompt, the cut turn shows no outcome, and Show earlier pages the two apart.

FEATURE: an idle conversation whose harness is still running shows its small dot in green instead of grey, and so does an idle project with any harness running, on the rail too.

FEATURE: a toggle in the side panel's footer switches between the light and dark palettes. The page follows the system until you choose, and then keeps your choice in that browser.

FEATURE: a keyboard shortcuts item beside plan limits, in the side panel's footer and on the rail, lists the keys mega handles by where they work, including when Ctrl+Enter sends a draft and when it allows an approval. The `Ctrl+/` hint has moved there from the "Needs you" heading.

CHANGE: answering a question now moves the arrow that marks the conversation you last instructed, as a prompt does. An approval does not.

CHANGE: the side panel's footer shows a healthy connection as a small link glyph instead of the word "Live". Its title says what it means; every other connection state still says itself in words.

CHANGE: the side panel's footer is two rows: the connection status, name and version, then its controls, so every control stays in reach at the panel's narrowest.

FIX: a project's environment values, once shown, no longer stay on the page under a later resolution, such as one of a newly saved override. When the service reports another resolution the table goes, and Show values reads them again.

FIX: a `make` from a checkout with uncommitted changes no longer calls itself the release when its commit is tagged. It says the next patch version with `+dirty` after it, such as `v0.1.2-dev.20261202.1a2b3c4d+dirty`.

## v0.1.0

The first tagged release. It is a tag on the source: mega is built from a clone with `make`. What follows is what mega does at this tag. How it got here is in git and in `docs/journal/`.

FEATURE: a workspace on `127.0.0.1:6342`, loopback only, where projects are registered from existing checkouts and each holds conversations with coding agents. `mega daemon` runs it under a tray icon, and `mega desktop integrate` adds a launcher.

FEATURE: conversations with Claude Code, Codex and pi, each through the harness's own agent loop, permissions and session store. Launch one with an opening prompt, reply, interrupt, release its runtime, and start it again on the same session, resumed by its exact id.

FEATURE: approvals and questions are answered from the page: Claude's permission requests and questions, Codex's approvals, questions and MCP approvals, and the dialogs a pi extension raises. Only a request the service still holds as pending can be answered, and the first answer wins.

FEATURE: a needs-you list at the top of the side panel holds every conversation with a pending request, then every one with output you have not read. The tab's title and the tray icon follow it, and Ctrl+/ moves to the next one waiting.

FEATURE: sessions started outside mega can be adopted. The adopt dialog lists every session a harness stores for the checkout that no conversation holds, shows how each began and how it left off, and imports its history once.

FEATURE: a conversation runs on the model, the effort and, for Claude, the permission mode you choose. They are copied once from the harness's own settings where you choose none, changed from the control bar whether or not it is running, and each turn says what it ran with.

FEATURE: runtime state is reported as it was last confirmed. A release shows stopping until the process is seen to exit, and names anything left running. After a restart a conversation that was running is Unsupervised until you resume it, and nothing is replayed.

FEATURE: a project can have an environment: an activation in `.mega/environment.yaml` that runs in your shell before a harness starts, only once you have approved that exact content, with a local override that is yours alone.

FEATURE: the timeline renders markdown and shows each tool call with what it ran and its result, each turn's time and outcome, background jobs and MCP servers. Earlier history is paged in a turn at a time.

FEATURE: the reply box completes paths in the checkout on `@`, and in directories you name beyond it on `@~/`. Ctrl+Enter allows the oldest waiting approval.

FEATURE: "shut down when idle" waits until no turn is running and nothing is pending, then stops mega cleanly. It is armed from the side panel or the tray.

FEATURE: mega checks each harness when it starts, and says which build it found and where that stands against the range it was tested with. `make e2e` admits a new build to a range by running every round trip against it.

FEATURE: mega keeps dated snapshots of each harness's configuration.

FEATURE: workspace state is one `registry.yaml` and an append-only event log for each conversation, written only by the service. A write that fails stops mega at once, so it never runs on unable to record.

FEATURE: `make` stamps the binary with its version and commit, so `mega version` and the version panel say which build is running.
