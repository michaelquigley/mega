# CHANGELOG

## Unreleased

CHANGE: **The HTTP API reads mega's state at `GET /api/state`, in place of `GET /api/workspace`, the stream announces a change with `state_changed`, in place of `workspace_changed`, and a project drops `tags`, with `PATCH /api/projects/{id}` no longer taking `add_tags` or `remove_tags`.** Reload any open mega tab after restarting mega on this build: a page from an earlier build cannot read the new route and shows nothing until it is reloaded. Named workspaces are under `/api/workspaces`, and `POST /api/projects` takes an optional `workspace_id`.

CHANGE: **The HTTP API replaces a conversation's `label` with `types` and `working_contexts` and renames a shutdown blocker's `name` to `title`.** Send each list in full and use `title` for display because a conversation's `name` can now be empty.

FEATURE: workspaces. A named workspace is a set of projects you choose, such as `music` or `hq`, and a tab shows one at a time, its needs-you list, Ctrl+/ and the rail included; all projects shows them all. Pick one from the switcher at the top of the side panel, or with Ctrl+|; make one from New workspace, and choose its projects and their stars on its own page or in each project's settings. A project can be in several, starred in some and not others, and in a tab each workspace keeps its own folds and its last conversation, so switching back to one reopens the conversation you left there and its tree as you left it; nothing carries over from the workspace you leave. Each workspace has its own address, so you can bookmark one or open it in another tab. The open switcher marks each workspace with anything waiting for you. "Show activity outside this workspace" puts a small square on the switcher when something waits elsewhere, with the count in its tooltip; with it off, the tab counts the workspace alone. A workspace only changes what a tab shows: shutdown still waits for every project, and the tray counts everything.

CHANGE: workspaces replace project tags, which this build drops: a registry's `tags` are ignored and gone at its next write, with nothing to convert. Your existing stars become the stars of all projects. A build from before workspaces drops them from the registry the first time it writes it, so going back to one loses every named workspace.

FEATURE: type `@` in the opening prompt of New conversation to pick a path, just as in a reply. Enter picks, Escape dismisses the list and Ctrl+Enter launches.

FIX: Ctrl+Enter in New conversation now waits until the Launch button is enabled.

FEATURE: copy a link or image destination directly from a message with the button beside it. Local paths now appear with their labels, including any line number.

FEATURE: Copy with citation, on a message and on a fenced block in one, copies it with one line above saying where it came from, such as `reply from mega / copy-with-citation (implementation):`, and the text quoted below, so a reply pasted into another conversation says whose it is. Your own prompts say `prompt to`.

FIX: output that arrives while a pop-out is open (plan limits, keyboard shortcuts, the workspace switcher or a project's conversations on the rail) is no longer marked read behind it. It is read when the pop-out closes, and stays unread if you move to another conversation from it.

FEATURE: on the collapsed rail, pressing a project's ring opens its active conversations beside it, grouped as the side panel groups them, with the same arrow marking where you left off in each group. Press a conversation to open it with the panel still collapsed. The project's name at the top opens its page.

CHANGE: a project's page groups its conversations as the side panel does, under each working context with a fine line beside them, a conversation on several contexts under each and counted once. Rows line up down the page with the harness at the right, Adopt and New conversation sit by the project's name, and the archive, the environment and the project's settings are disclosures, closed at first, with anything keeping work from starting said above the list.

CHANGE: the side panel draws a fine line beside each working context's conversations. A conversation that is exactly design and planning shows one brain glyph, and one on all three shows Godzilla.

CHANGE: a conversation's header puts the project, which opens its page, and the harness on a line above the title, the contexts the title does not say below it, and the checkout, session id and environment under Session details, closed at first.

CHANGE: New conversation and This mega are wider, 720px, so paths and long labels fit; New conversation pairs the harness with its permission mode and the model with its effort.

CHANGE: the arrow marking where you left off is now kept per working context. In the side panel, each context heading has its own, and so do a project's conversations with no context, so you can see which conversation you last instructed on each piece of work; a conversation on two contexts can carry it under both. The project's page no longer shows the arrow.

FIX: the page that shut mega down no longer says it finished too early. Send and Start say the shutdown is under way until mega confirms it. If the page lost contact before that, a mega started afterwards and shut down from elsewhere no longer counts as confirmation.

CHANGE: the collapsed rail pins the palette, plan limits, keyboard shortcuts, idle shutdown and expand controls beneath the scrolling project rings. Both footers use the same connection icons, with the state, host and retry details in their tooltips.

FEATURE: the operator panel keeps the reply recipient in view with its type glyphs, project and conversation title, even when the side panel is folded. Context use is a small ring that turns red at 80%, with the full report in its tooltip.

CHANGE: the side panel looks and works more like a desktop application's. Its rows are tighter, its controls are flat until pointed at or pressed, and a type with no glyph shows its letter in a box; its footer is three centred rows, the controls, the connection and the mega's name, and the version; on the rail, the plan limits and the keyboard shortcuts sit at the foot. From a row, the arrow keys, Home and End move through the projects or the needs-you list without opening anything, and Enter opens. The arrow marking where you left off no longer shows in a project with one conversation.

CHANGE: the side panel gathers a project's conversations under their working contexts. Each context is a heading with the conversations on it beneath, one on several shows under each, and one on none sits directly under its project. A row is one line, its types and then its name, and the needs-you list shows types too.

CHANGE: a conversation is called by its first working context and then its name, such as "structured-editor · stage-3", where its name came first and hid its context. A working context added in either dialog now goes first, so the conversation is called by what it is on now.

CHANGE: when a loaded workspace loses contact with mega for a second, a bar above the whole page says everything shown is last known and reports the retry state. An open dialog shows the same statement at its head as soon as the workspace goes stale. The notices clear when the workspace catches up.

CHANGE: the working mark is a small ring that keeps turning over, from a circle into an infinity with round lobes and on, so the place where its line crosses itself always travels from left to right. The infinity holds still under reduced motion and on last-known rows.

CHANGE: the collapsed side panel shows a ring for each starred project, or for every project while none is starred, with a segment for each conversation that is working, waiting, unread, ended in an error or idle with its harness running; working segments breathe. Pressing a ring opens the project's page, and pressing the needs-you count opens the next waiting conversation, as Ctrl+/ does, both leaving the panel collapsed. A missing checkout shows as the tree's error glyph on the ring.

CHANGE: the light palette is stronger in the side panel: the selected row, the muted grey, borders, and the idle and live dots. The whole page's background is a little lighter, so the panel stands off it as much as it does in the dark palette, and the selected row's blue-grey, which also fills your own prompts in a conversation, is a little darker. Waiting on you is magenta, apart from the notices' yellow. The panel's icons, the fold control, the filter's toggles, type glyphs and the left-off arrow, take a tone of their own between the muted grey and the text, type glyphs sit on their row's centre, and the panel's scroll bars are thin, at its right edge.

CHANGE: a project is starred with the star by its name at the head of its page. The side tree no longer has a star on its rows; a starred project still heads the tree in its own group.

FIX: when the page loses its connection to mega, the background job count in the side tree and the needs-you list dims. Its tooltip and screen reader name say "Last known" until the page catches up.


CHANGE: an Unsupervised conversation's control bar shows the permission mode, model and effort its next launch will use, each disabled until Resume acknowledges the lost supervision, where it showed none.

CHANGE: a conversation's More menu offers Start beside Release, enabled when the control bar's Start is, so a runtime can be started from either.

FEATURE: the side panel has a filter above the projects. Type into it, or press a type beside it, to narrow the projects to the conversations whose title, types, working contexts or project's name match; the needs-you list is never filtered. Ctrl+\` puts the cursor in it from anywhere, Escape clears it, and it is kept for the tab across a reload.

CHANGE: types replace a conversation's free-text label. A conversation that had a label holds it as its one type, and the More menu's "Name and label" is now "Name, types and contexts".

FEATURE: archive a conversation from its More menu to take it off the side panel and out of needs-you without losing anything: its history and its session are kept. Its project's page lists it under "Archived", where it can be opened to read or re-activated in its place in the project's order.

FEATURE: a conversation can hold types, such as design, planning or implementation, and working contexts, names for the pieces of work it is on, chosen in the launch dialog and changed from its More menu. Its types show as small glyphs and its contexts by name in the side panel, the header and the project's page, so two implementers in one project can be told apart. A name is now optional: a conversation with none is called by its first working context, or by its types where it has none, and follows them as they change. In either dialog, the control on a context's chip makes it the first. The types offered are `design`, `planning` and `implementation` unless `types` in the config names others.

CHANGE: in the side panel, the needs-you list stays at the top and the footer at the bottom, and the projects scroll between them. The needs-you list takes up to a third of the panel and scrolls within itself past that, its heading counts what waits, and a conversation opened by a click or Ctrl+/ is brought into view in each list.

CHANGE: the tested ranges now reach Claude Code 2.1.346, Codex 0.177.3 and pi 1.10.0, so mega no longer calls those builds newer than it was tested with.

CHANGE: the More menu and the `@` path list leave the same room either side of a highlighted row as the rail's pop-out.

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
