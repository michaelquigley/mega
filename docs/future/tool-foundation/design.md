# Hosting tools in mega

An agent working on the recorder on fortyfive leaves a note. “Listen to the first half second after the count-in.” Michael opens the scratchpad from the project header, adds a timing observation and switches back to his half-written reply. Later he's on Central and can't remember which project the note was about. He opens **Tools**, picks fortyfive under Scratchpad and finds it among that machine's notes.

The scratchpad author started work after the versions of mega on fortyfive and Central had shipped. Michael installed one executable on fortyfive and added it to that machine's configuration. Nobody had to teach mega about notes.

That's the test for the [tool foundation](index.md). We've settled on independently developed tools, two scopes and a way to reach them. The protocol below is a proposal to try with the scratchpad. Names, paths and examples can change as we learn from writing both sides.

## Where the operator goes

Use **Quiet** in the [header study](../../../work/mega-tool-strip.html). The project name opens its page. On Central the machine's name sits beside it. The conversation glyph and the tools for this project stay at the right as the work scrolls beneath them. A short underline moves to the open view. A tool gets the rest of the pane. Leave the reply recipient on the control bar, where the operator can check it before sending.

Switch from a conversation to a tool and back in one press each way. Return to the same conversation, reading position and reply draft. Time spent inside a tool marks no conversation read. A project can have several conversations. The conversation glyph should return to the one the operator left in this project, even if another agent has since asked a question. If the tab has no such conversation to return to, offer the project's conversation list.

Open another project's ring on the folded rail. Its pop-out offers the same tools in the same order along the bottom, so the operator can go straight to that project's board without unfolding the panel. In the expanded tree the project's name already leads to its page. Give that page the strip too.

**Tools** in the footer of both the panel and the rail opens a palette beside it. Only tools offering an environment view appear there. On standalone mega, pick the tool. On Central, pick a machine under the tool's name. The heading of the resulting pane identifies the tool and its environment. There's no implied project. An operator can get here with an empty navigator.

Start with this workspace rule. A project view follows the selected project in the tab's workspace. An environment view covers the whole machine. Mega keeps the workspace selected and makes the scope clear in the heading. Tool authors need no knowledge of workspaces.

The future [zrok broker](../zrok-tool/index.md) illustrates why the two views matter. In the Music workspace, open zrok from the recorder's strip. You see just the recorder's connections, including a preview its agent shared from a temporary directory. Open zrok on fortyfive from **Tools**. The heading says **zrok · fortyfive · whole environment**. You also see a software project's share and an access with no project. Music stays selected and the software project stays out of the navigator. Both views come from the same running broker.

## What a tool author supplies

The scratchpad works on its own, with its own storage, browser interface and CLI. In hosted mode it uses the same operations and renders into a space mega gives it. Its CLI lets an agent add a note to the same store. An edit from either side can conflict with another edit. The scratchpad decides how to detect and present that conflict.

Keep `mega-sdk` in its own repository beside mega. Start with the scratchpad. Write down the exchange as the example takes shape so an author using any language can implement it. A constellation module can teach an agent when and how to use a particular tool.

```text
mega-sdk/
  docs/protocol/        Versioned conventions for tool authors
  examples/scratchpad/  Standalone application and integration test
```

The example's test host starts one child and mounts both views on a local page. Try routing across machines, size limits and lost connections against mega and Central themselves. This gives us one implementation of those behaviors to maintain.

The operator chooses which installed programs to run in the environment's own `mega.yaml`. This entry would enable the scratchpad.

```yaml
tools:
  scratchpad:
    binary: scratchpad
```

The key gives the installation a stable name in addresses. Changing its display name or upgrading the binary leaves bookmarks intact. Neither the browser nor a checkout supplies an executable. Installing a tool is a trust decision. As with [Ranger](../../research/hosting-a-project-tool.md#what-travels-together), its interface runs in the signed-in page, with access to the other machines that page controls. A shadow root separates styles and offers no security boundary.

## A first protocol to try

### What version 1 can do

Both the browser and the agent CLI can read and change the tool's own records. For the scratchpad these are notes, their revisions and later their pins. A project ID selects records. It carries no permission to use the checkout. The local route cannot tell what a harness allowed an agent to do, and the tool runs under its own permissions.

Keep checkout reads and writes, activation, commands, publishing and other external effects out of both scopes, including work triggered later by a stored record. This is a contract with trusted tool authors. Installing an executable gives it the machine access of the account running it.

### Start and announce

The environment starts one process per configured tool. Try a common invocation such as `scratchpad serve --mega <host-file>`. Mega resolves the executable in the operator's environment before any project activation. It supplies a private host file with the protocol version, a fresh ID for this run and a directory for this installation's data. The child reads its run ID once at launch. Keep these separate from the tool's ordinary standalone configuration.

The tool binds to loopback and writes one line to standard output when ready. The scratchpad might announce itself like this.

```json
{"protocol":1,"name":"Scratchpad","build":"0.1.0","glyph":"M4 3h16v18H4z","views":["project","environment"],"url":"http://127.0.0.1:49152"}
```

The tool protocol has its own version, independent of the [link between mega and Central](../../../internal/link/hello.go). The machine checks the announcement before offering a view. It keeps the address private. The page gets a name, build, scopes and a glyph it can draw in the current colour. A path in a fixed icon box lets a new tool bring a mark without supplying HTML to the navigator.

A missing binary, incompatible announcement or unexpected exit leaves this tool stopped with a reason. Show the configured key even if the tool never supplied a name. Start applies to a stopped tool. Restart applies to a running one. Both require the state and identity the operator confirmed, even when another run has come and gone. No conversation waits for a tool.

Only one process at a time may own the installation's store. On Restart mega stops and reaps the old child before launching another. If exit is uncertain, block replacement and show why. On orderly shutdown mega stops the child. If mega itself dies, the child sees its input pipe close and shuts down. To cover the overlap with a new mega, the tool must acquire exclusive ownership before opening its store or announcing readiness, and retain ownership until all use of the store ends.

### Show what is available

Start the example even with no projects. [Ranger stops with the last project](../../../internal/ranger/ranger.go). A broker can still have work then.

Include the tool descriptions, availability and current run ID once in the machine's state report. A change should wake the page. Central keeps each report with its machine. Drawing a strip or a palette takes no calls to individual tools. A project view is offered on active projects. The tool can explain missing prerequisites on opening, just as Ranger explains a missing roadmap. A machine out of contact is last known.

### Carry a request

Give the tool a small hosted interface alongside any native API it has. Today [both ends](../../../internal/ranger/route.go) know where a Ranger request repeats a project name. We can eliminate that check for the new protocol by giving the caller just one place to select the project. For example, these are browser requests to read notes.

| Open view | Request |
| --- | --- |
| A project, standalone or through Central | `GET /api/projects/{project}/tools/scratchpad/api/notes` |
| An environment, standalone | `GET /api/tools/scratchpad/api/notes` |
| An environment, through Central | `GET /api/environments/{machine}/tools/scratchpad/api/notes` |

On Central the project ID includes its machine. Central resolves that owner and sends the local ID. The environment checks the configured key and offered scope and constructs the request to the running child. For the first row the child receives `GET /projects/{localID}/api/notes`. For either other row it receives `GET /environment/api/notes`. The host constructs the prefix and checks that the rest stays beneath it. Only the address from the running child's announcement can receive the request.

Reserve the public tool routes above for mega and Central. A standalone tool must reject them even if it happens to listen on a former mega port. On the second hop mega sends the selected run ID in a `Mega-Tool-Run` header on every request to the child. The hosted tool checks it against the value it read at launch before doing any work. A standalone tool refuses any request carrying that header. The ID distinguishes processes and grants no authority.

The scratchpad looks up a note within the given project, even when handed a note ID from elsewhere. A project add takes its project from the route and optional conversation from the command. An environment add creates an unassigned note. Editing or pinning from either view preserves the original project and conversation, even after removal. A later version can add pinning without adding a mega route.

The scratchpad process needs only the local ID from the route. Its interface calls `projectLabel(localID)` on the host when showing a note. Mega uses the selected machine's projects in the browser, including suspended projects and those outside the workspace. A rename changes the label. Removing a project leaves the old ID on the note, even if the same path is registered again.

Show the label beside **Save** and in the environment list. Use “Removed project” when the ID is no longer registered and “Unassigned” when the note has no ID. Distinguish like labels with enough of the local ID to tell projects apart. Start a note from **Tools** with Recorder still selected in the navigator. The editor should say “Unassigned” before you save.

Serve installed interface assets read-only under `embed/` and the tool's JSON operations under `api/`. Reserve GET for harmless reads. Changes go through the existing action guards. There is no file route.

Check that a project is registered and active when admitting a project request. A note already being saved may finish under its original ID after suspension or removal. Neither operation has to wait for a note. The machine refuses new project requests while suspending or suspended and after removal. The environment view can still use the tool's records, including notes without a current project.

### Mount and return

Load `embed/index.js` from the selected machine under the view's prefix. Distinguish builds in module URLs. Mega supplies a host element, the scope and local project ID when applicable, the project label lookup, the palette and faces, navigation and a request function bound to this view. The tool returns a way to unmount.

On an ordinary switch, mega keeps the pane mounted and tells the tool when it is hidden or shown. The tool pauses polling while hidden. Mega keeps the reply and reading position in the conversation. The scratchpad keeps the unfinished edit in its own pane. Neither needs to know the other's draft format.

Each view has one pane and one last place in the tab, shared across workspaces. Choosing it from the strip, rail or palette keeps the current workspace. Start editing a note in fortyfive's environment view in Music. Switch workspaces and open that view again from **Tools**. You're still editing the same note.

Mega owns browser history. Only the visible mount can push or replace its fragment suffix and navigation state. Back and Forward restore the entry's workspace, view, suffix and state. The scratchpad keeps unfinished text with the note while the pane stays mounted.

Follow [Ranger's handling of a break](../../current/mega.md#ranger-in-the-pane). Keep the pane mounted while Central is disconnected. Central [checks the generation and connection](../../../internal/central/dispatch.go) as the first byte goes out. Resume uses the new connection for future requests to the same run and sends nothing. A Save already in flight still reports its outcome to the pane that sent it while that pane remains mounted.

Mega distinguishes a tool answer, a definite host refusal and a write whose outcome is unknown. If the answer is lost after possible submission, report `outcome_unknown` and never replay the write automatically. The scratchpad keeps the text and says “This note may have been saved. Check the notes before saving again.” It handles revision conflicts itself.

Warn at Restart and Suspend to save edits first. A confirmed stop or replacement ends the affected tool's mounts on that machine. A confirmed suspension or removal closes only that project's panes. A refusal leaves them intact. Bookmarks name the installation and open the current run.

## The agent's way in

An agent working on the recorder runs `scratchpad add "Listen to the count-in"` from a temporary directory. The CLI uses the launch context described by `mega-sdk` to send the note through the recorder's project route on the local mega. The scratchpad can also record the conversation that asked. An ordinary terminal outside mega can still use the tool on its own. The same association could one day identify the project behind a zrok preview. Authorizing a share is a separate decision.

Use this convention if the scratchpad round trip below works under native permissions. On every conversation runtime start, including a resume, supply three values.

| Variable | What the CLI gets |
| --- | --- |
| `MEGA_URL` | The owning mega's actual loopback URL, even when the operator is on Central |
| `MEGA_PROJECT_ID` | The machine's local project ID for the project route |
| `MEGA_CONVERSATION_ID` | The local mega conversation ID for optional attribution, independent of the harness session ID |

[Startup](../../../cmd/mega/startup.go) binds the listener before creating the service. By [runtime launch](../../../internal/service/conversation.go) both IDs are known. Set the three names on a fresh copy of the resolved environment for that launch, replacing any values left by the shell. Leave project activation, its fingerprint, executable lookup and unrelated helpers alone. Two conversations in one project must keep distinct IDs.

Keep the child's private listener and Central credentials out of the launch environment. The values are hints a caller can change. They grant no approval and cannot prove who acted.

Choose one destination for the whole command. An explicit mega URL and project win together. Use only the conversation supplied with that explicit choice, if any. With no explicit destination, use the complete launch context. Reject a partial selection without filling gaps from the other source. Use standalone mode when neither source is present. If a harness strips all three values, the CLI cannot distinguish that shell from an ordinary terminal. Test for that before relying on automatic selection.

Send the command directly to the selected loopback address. Disable proxies, redirects and automatic retries. A redirect cannot select a new destination. Never retry a failed hosted write against a standalone store.

For example, the scratchpad sends `{"text":"Listen to the count-in","conversation_id":"c1"}` to the project's notes route. The optional conversation field belongs to the scratchpad's JSON. Mega passes the body through unchanged. The route alone selects the project.

Tools may already have an agent interface. [Narratus](../narratus-tool/index.md) can keep its MCP tools. Enabling an operator view in mega makes no changes to a conversation's MCP profile.

### What would establish viability

The [earlier probes](../../research/harness-capabilities.md#follow-up-2026-11-12-the-environment-a-harnesss-commands-run-in) saw Claude Code and Codex shell commands inherit a marker on start and resume. The [environment round trip](../../../internal/e2e/environment_test.go) checks project variables for those two harnesses. Neither establishes that a command can reach the local listener, and that round trip omits pi.

Before building the SDK, [try a disposable receiver](stages/tool-context.md) with synthetic context on launch and resume. Check separately whether the command gets the three values and whether it can reach the listener. Record any missing context or required approval separately from a successful write. Leave the sandbox and grants alone. If the command cannot reach mega, revisit delivery before promising automatic association for that harness.

Use [one exercise](stages/agent-commands.md) with a lightweight tool for ongoing harness checks and the real scratchpad for integration. For the scratchpad trial, first supply the destination explicitly and check the route. Then have Claude Code, Codex and pi each run `scratchpad add "Listen to the count-in"` from outside the checkout in a disposable session. Check the stored note's project and conversation. Release the conversation, move the listener to a different port and resume. The command must use the new URL with the original IDs. Verify a second conversation in the same project gets its own attribution. Check both views see the same note exactly once.

## Trying the design

Build mega and Central once. Register two projects with the same name on different machines. Only then install the scratchpad on one machine. Use its standalone interface separately to show that it needs no running mega. In hosted mode try the following trips.

- Leave a note with the CLI. Find it from the project's glyph and from the environment palette. Check the other machine offers no scratchpad. Rename the project and find the note again.
- Leave a note on another project on the same machine, outside Music. In Music, check that only the environment view shows that note, the heading names the whole environment and the navigator stays in Music. Go Back to the original project view.
- Start a reply, open a note, start an edit, answer an agent elsewhere and return to both drafts. Lose the answer to a Save and check that the scratchpad keeps the edit, explains the uncertainty and sends the write only once.
- Give the other machine its own copy. Add pinning to one copy alone. Keep the original mega and Central builds. Pin the first note from the environment view. The first project's route should refuse to pin the second note. Check that it's still unpinned, then pin it from its own project.
- Put a project away and check that an environment view can still show the scratchpad's records without touching that checkout. Remove the last project and open the environment view again.

## Open questions

- **Another project.** The [header study](../../../work/mega-tool-strip.html) offers the strip on right-click in the expanded tree. Decide whether the project's page is enough before taking on [row menus](../a-rows-own-menu-on-a-right-click/index.md).

## Deferred (and why)

- **Optional Go and TypeScript libraries.** Keep helpers with the scratchpad until the working example shows what another tool could reuse. The protocol and example are useful on their own.
- **Recovering tool edits after a stop or restart.** Each tool decides what to persist. The normal switch and a lost connection need only a stable pane and a clear write result. Let experience with the scratchpad show whether any further help from mega is useful.
- **Site-wide views and moving Environments into a tool.** The first tools can run entirely on their own machines. Let those examples shape the protocol before deciding what Central itself might host.
- **Project discovery and moving Ranger.** Today [mega gives Ranger](../../../cmd/mega/ranger.go) the registered IDs and checkout roots, and [updates its configuration](../../../internal/ranger/ranger.go) as projects change. Keep that working. Ranger's migration to `mega-sdk` must settle how its process discovers projects, how it gets authorized checkout access and how existing installations, bookmarks and older builds keep working. The scratchpad needs no project list in its process.
- **A common agent API, streams and cross-tool actions.** The scratchpad needs ordinary requests. Let a real tool demonstrate what else needs to travel, including [links into conversations](../links-between-mega-and-ranger/index.md).
- **Checkout access and publishing.** Decide who can authorize these operations and how Suspend can tell when checkout work has ended before adding them. Associating a note with a project requires neither.
