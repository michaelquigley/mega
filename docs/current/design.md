# mega: the design as built

What mega is, the shape of it, the promises it keeps and why it is built the way it is. It holds what the guide does not: how each part works, in detail, is in [`mega.md`](mega.md), and is not repeated here. The words used here are fixed in [`glossary.md`](glossary.md). What is not built yet is on the roadmap, `docs/future/roadmap/`, one item to a file.

This was the built part of the spec until 2026-12-09. That day the spec was split and removed, and git history has it: what was built came here, in the spec's own sentences, and what was not went to the roadmap's items. A change to what mega does is written here in the change that builds it. The harness evidence this leans on is in `docs/research/harness-capabilities.md`, and anyone planning against it should check installed versions rather than assume those observations hold forever.

## What it is

mega is a project-oriented workspace for working directly with a gang of coding agents spread across development environments. One place to converse, see where attention is needed, and return to work without rebuilding a pile of terminal windows. It is not a coordinating agent, not a replacement harness, and not an IDE.

The problem it solves is attention. Michael makes circuits between projects, each with a few collaborators, and the cost is not switching windows... it is recovering what each agent needs, which conversation to enter next, and who is waiting on whom. After a reboot that cost becomes a reconstruction job: finding the native sessions among GUIDs and rebuilding the arrangement. mega keeps the arrangement separate from the processes doing the work, so a reboot interrupts execution without erasing the project map, and work can be put down and picked up later with its conversations and place intact.

Michael speaks to the agents directly. There is no intermediary model deciding what to send or where. Claude Code, Codex, and pi stay native harnesses with their own loops, permissions, and session stores; mega accommodates what they can do rather than replacing it. Project truth stays in repositories. mega holds arrangement, reading state and its own record of each conversation, never a competing copy of specs or agent memory.

## The shape

An **environment** is where a project's work physically happens: a place that runs one environment service and holds checkouts, harness installs, native session stores, and harness logins. Today that means the `fortyfive` and `twentytwo` workstations, each with a mega of its own; nothing yet joins them, so a workspace (below) holds the projects of one mega until a workspace can span environments. The service runs inside the environment rather than reaching into it from outside.

A **project** is the stable home for work: a display name, a checkout, and the shell environment its work runs in. That last part is the set of variables a terminal opened in the checkout and activated the operator's usual way would have. Every harness mega starts for a project, and every helper that needs the project's environment, runs in that project's shell environment and never in whatever environment mega itself was started from. Projects in this practice are isolated from one another that way (a Go path and a bin directory each), and build conventions rely on it. Registering one is small (pick an existing checkout, name it). Its conversations stay with it when their processes exit. Removing a project never deletes its checkout or native histories. mega refuses a second registration of the same checkout path, whatever the workspace.

A **conversation** is a durable identity wrapped around a native harness session. The session id, environment, and checkout are plumbing, not its name. A conversation is not a permanent role: one agent might carry a small change end to end, and a bigger effort might start fresh design, planning, and implementation conversations. A conversation may hold types, such as design, planning and implementation, any number at once, offered from a list the operator names. It may also name the pieces of work it is on, its working contexts, and conversations that work together share one. What a conversation is working on comes first: it is called by its first working context, and its name, when it has one, is a qualifier after it, as `structured-editor · stage-3`.

A **runtime** is the harness process or server thread currently executing. It can stop without the conversation going anywhere, and reopening a conversation need not start a process, let alone a model turn. Every runtime is long-lived: the process stays alive between turns, which keeps MCP servers connected and background work flowing, and means the conversation has a managed writer even when idle.

## Working in it

What the page shows and does is in [The UI](mega.md#the-ui), and what counts as waiting is in [Attention](mega.md#attention). What follows is why it works the way it does.

The main surface is a stable navigator, project, then working context, then conversation, beside one generous selected conversation. A conversation on several working contexts is found under each, since the grouping is read from the conversations and nothing stores it. Navigation stays put rather than re-sorting collaborators by their latest output, so a project's structure becomes spatially familiar. Desktop first.

Collapsed to its rail, the navigator still reaches every active conversation in a project with a ring on the rail in two presses: a project's ring opens its conversations, grouped and ordered as the navigator shows them, and the current conversation stays in place until one is chosen. The ring reads in that same order, from the left of its top clockwise, and the ring of the project you are in is filled as a selected row is. The tree and the pop-out both mark the conversation you last instructed in each group with an arrow, so you can see where you left off without moving any rows. The familiar order beats recency while a project holds the four or five Michael usually has active; recency can be revisited if the lists grow hard to scan. Starting new work and managing conversations stay on the project's page.

The reply box keeps its recipient in view even when the navigator is folded and the heading has scrolled away. The control bar shows the same conversation title as the heading, with its types and project to identify it among conversations on the same work. The harness's last report of context use sits beside the request settings. When Codex runs in a read-only sandbox, a glyph on the bar says so, because each edit may then wait for the operator and nothing else explains the waiting. It reports what Codex said and offers no change: the sandbox stays the operator's, chosen in Codex.

The operator can refer to a file from the first prompt. New conversation and the reply box share one `@` search, and the harness selected when a path is picked decides how it is written. In the other direction, a message can name a file behind a label like “Usage card”. The path stays visible and the operator can copy it directly, just as they can copy a web address. Opening a local file stays with the operator.

Words carried from one conversation to another say where they came from. Michael carries an implementer's report to the planner, and the planner's response back, by pasting; with two implementers on one project, the paste has to say which one spoke. A message, or a fenced block inside one, can be copied with a **citation**: one line of credit above it, then the text as a quote. The credit says whose words they are, `reply from` the agent or `prompt to` it, so the operator's words are never credited to the agent, then the conversation as the control bar names it, and the types its title does not say. Every line of the quote carries the mark, so nothing in it can end the quote early or pass for a second credit. A block keeps its fence, so a carried prompt arrives as a code block, and takes its message's credit unchanged: a quote does not claim to be all that was said. Nothing is cited while a reply streams. The citation is plain text and nothing else. It sends nothing, records nothing in the source conversation, and gives the recipient no handle on it, so it makes sense in another mega, a terminal or a note. Where it goes is chosen by the paste.

Attention has two routes: a compact cross-project list, and a keyboard shortcut to the next waiting conversation. Both work within the tab's workspace. While the workspace shows activity outside it, a small square on the workspace switcher says something waits elsewhere, its title and accessible name give the count, and the tab's count stays whole; all projects shows it. The workspace switcher, while open, marks each workspace with anything waiting, whatever that option says, since opening it asks about all of them. Replying does not move focus, because a reply may start a discussion rather than finish a queue item. Reading a conversation acknowledges its output and nothing more: a pending approval or question stays pending until answered, and [Attention](mega.md#attention) says when a read is posted. Nothing is read that could not have been seen: a read waits while a dialog or a pop-out sits over the page, and a conversation left before its output was seen stays unread. One gap is accepted, a press outside a pop-out that also leaves the conversation, and [the guide](mega.md#the-ui) has it. Unread output and an explicit request are kept visibly distinct.

A **workspace** is what one browser tab shows of this mega: all projects, every registered project, or a named workspace, a set of projects the operator makes, for a working session on one part of the work or a demo with unrelated projects out of sight. It replaced project tags, which narrowed the panel by a name each project held, on 2026-12-13. A project can be in several workspaces, with its own star in each. Within a tab each workspace keeps its own folds and its last conversation, so coming back to one through the switcher finds its tree as it was left and reopens the conversation it last showed, while that is still active there. Nothing carries over from the workspace left, even a conversation the two share. The tab's workspace is in its address, so a bookmark or a middle click opens one directly, and two tabs can show two. It is presentation only: it guards nothing, has no presentation mode, and anyone who can reach the page can switch. What the service counts stays whole, so shutdown still waits for every project and the tray follows the whole of this mega; a workspace only chooses what a tab names and counts.

Three native states carry the first version: running, unread output, and request pending (a question, an approval, or a dialog). In this practice almost every turn end means the agent is waiting on Michael, since the planning and implementation roles stop after each finding, so "turn ended, unread" is the ordinary waiting state and needs no inference to be useful. Error and unreachable are shown as what they are.

## How it is built

How each part works is in [`mega.md`](mega.md), from [Shape of the code](mega.md#shape-of-the-code) on. What follows is why it is built this way.

The **environment service** runs in each environment and owns managed execution. It keeps going whether or not a browser is up. It is not a pipeline engine: it does not choose agents, advance stages, or decide that a work order is ready.

**Truth lives in the environment.** The environment service is the single authority for everything about its projects. Browsers never write mega's state directly... every change is a command to the owning environment, and the environment's confirmed state is what every browser renders, which is also how two browsers stay consistent. Reading position lives with the conversation for the same reason, even though it is about Michael rather than the project. Unsent drafts stay in the browser.

This buys a lot for very little. There is no reconciliation between peers: after a crash the environment recovers its own records and reports any loss of supervision. Nothing in mega but the environment service launches a process for a project, so duplicate launches have one place to be prevented. The cost is that a down environment takes its arrangement with it until it returns, which matters little since its checkout and histories are gone with it anyway. The registry sits on durable storage the environment owns, as a plain file in a known place that can be read without the service running.

**Adapters** use supported structured interfaces and keep native semantics. The Claude shim carries no policy, so SDK version bumps stay inside it. Adapters account for native configuration loading, trust, tools, permissions, and interruptions rather than assuming programmatic mode equals a terminal launch, and native settings are inherited rather than silently stripped. No silent weakening of permissions as an integration convenience. The permission mode is the operator's choice per conversation and is kept with it, and mega never offers or passes a bypass mode.

## When things stop

What each stop does is in [Conversations and runtimes](mega.md#conversations-and-runtimes). What follows is what mega will not claim, and why.

Closing a browser stops nothing. When the interface comes back it recovers missed activity and the current pending-request set from the environment, without replaying prompts or approvals.

An unreachable environment is not proof its agents stopped. The probes rule out any universal completion boundary: Claude can keep working and persisting after its owner dies, Codex can leave a sandboxed child running after an interrupt, pi can save a tool call without its result. So visibility is restored automatically and uncertain execution is resumed deliberately. An in-flight command or an old permission decision is never replayed just because the connection came back.

**Shutting the service down** on purpose, to update it, is a gate rather than a kill. Nothing is approved, denied or interrupted to get there.

Mega does not support working a session in a terminal while a conversation holds it and then bringing it back. The rule for the operator is Michael's, of 2026-11-23: do not interact with a session outside mega if you want it intact inside mega. It is kept by care, since leases and locks remain deferred.

## A simpler core

Decided on 2026-11-19 and built: the epic that simplified the core closed with `v0.1.0`, and its rulings are in `docs/research/simplify-the-core-inventory.md`. What it built is described in [The Codex adapter](mega.md#the-codex-adapter), [Discovery and adoption](mega.md#discovery-and-adoption), [Data](mega.md#data), [Attention](mega.md#attention), [Conversations and runtimes](mega.md#conversations-and-runtimes) and [Project environments](mega.md#project-environments).

The first slice kept two facts about a conversation in two places: its runtime state and its unread marker were in the registry, and the events that decided them were in its log, written one after the other. Every operation then needed its own answer to what happens when the second write fails, and start-up needed its own code to work out what the service had decided before it stopped. Most of what the reviews of 2026-11-18 and 2026-11-19 found lived in those answers and that code, not in any feature. The core was made smaller, so those faults have nowhere to live. A failed write now ends mega, which took those answers away. The registry keeps a conversation's runtime state: moving it to the log, and rebuilding the service around one function that applies events, were planned and were dropped on 2026-11-24, since what they were for had gone. The inventory says why (P3). Two pieces for the page, one route for recorded history and one value for where the page stands, were set aside for the central application's design, which has to answer both for a page on another machine.

None of this changes what an operator sees when nothing has gone wrong, and none of it touches the promises: a session is resumed by its exact id, permissions are never weakened, nothing is answered for the operator, and a state mega cannot vouch for is never shown as certain.

A browser that has read mega's state and loses contact with mega marks the whole page as last known. Motion and elapsed clocks stop at once. Request answers and changes to permission mode, model and effort wait for a current state read. After one second a bar across the top says that everything shown is last known and tells the operator what the page is doing about it. The page's indicators share that statement. An open modal makes the page behind it inert, so the same statement appears immediately in the modal's own status region. A successful state read on the current connection clears the notices. Before the first read the page says what it is waiting for, since it has no last-known state.

## Seam census

The boundary calls as they stand in what is built. A call whose other side is not built is on the roadmap item for that side.

| Boundary | Call | Why / revisit when |
| --- | --- | --- |
| Operator / coordinating model | Direct conversations, no intermediary | Inference helps Michael read; delegation is out of scope. |
| Service / sandbox | Service runs inside the environment | Adapters stay identical across bare metal and containers. |
| mega / native harness | Preserve harnesses and identities | Supported adapters, not replacement loops. Revisit as versions change. |
| Service / Claude shim | Separate; shim in JavaScript on Node, no policy | The version-matched SDK is TypeScript. Revisit if a Go SDK or a stable stream-json control protocol appears. |
| Repository / mega metadata | Repositories keep project truth | Grouping, reading state, briefings never become competing specs or memory. |
| Session identity / runtime | Separate | Suspension and recovery need persistence beyond a process. |
| Ownership convention / enforcement | Operator care | Hazards documented; enforcement deferred. |
| Model / transport, model / render | Open | Protocol stays inside adapters; shared view types wait for grounded consumers. |

## What mega leaves out, and why

Leases and locks, and any sign of a terminal holding a session, because operator care is accepted for now. Live attach, because cold resumption is an honest baseline: a shared Codex app-server, which mega does not run, supports a native TUI attaching live to a managed thread, with approvals broadcast and first answer winning, and the other harnesses do not support it. Mobile, launch presets, embedded diff and file views, pane integration, agent-to-agent messaging and automatic stage advancement, repository cloning, multi-user sharing, and side-by-side conversation layouts, for the reasons the earlier draft gave: the desktop is the working environment, existing tools already cover inspection and editing, and the whole point is direct coordination with Michael's judgment intact.

What is left out stays out until a roadmap item brings it in. What is planned and not built is on the roadmap, and is not listed here.
