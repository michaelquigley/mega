# Projects that come and go

Michael is finishing a session with a production on `fortyfive`. Two agents are idle. The third is finishing a render. He wants to check the production back into flo, which gathers the files and removes the local directory. Tomorrow he might open it on `twentytwo`. It may be a month before it comes back to this machine.

In mega he opens the project and chooses **Suspend project**. The page names the conversation running the background render and leaves all three agents available. He asks the third agent to check on the render. Once the job and the agent's follow-up turn finish, he chooses Suspend again. The idle runtimes stop. **Suspended** appears on the project page, which stays open even as the project leaves the navigator. He checks that the renderer and his other tools have finished writing before closing the production in flo.

The same gesture puts a software project aside with its checkout still on disk. The operator decides when work leaves the daily rotation and when it returns.

## What Suspend tells you

The project's machine makes the call once for all its workspaces, on its own page and at central. A conversation that could be [archived](../../current/mega.md#conversations-and-runtimes) can give up its runtime. Unread output is fine. A turn, pending request, background job, change in progress, runtime starting or stopping, or loss of supervision needs attention first. A launch being prepared can hold up suspension even before it has a conversation to name.

As with **Shut down when idle**, a background job counts as work even between turns. Check the whole project before releasing anything. If work remains, refuse immediately and name what stands in the way. Leave the agent available for another prompt. There is no pending suspension to cancel and nothing happens automatically when the job finishes. Once release begins, hold new work on this project until the outcome is known. Other projects carry on.

Say **Suspended** only after mega has seen its managed runtimes exit and saved the decision. A job can first be reported during release. If it is still listed at exit, refuse suspension and identify the conversation and job. Keep the project active, just as when a release times out, leaves a process behind or cannot check for survivors. Some runtimes may already have stopped. Leave them stopped. A lost answer calls for a fresh look at the owning machine's state. Never repeat a command on reconnect.

Success means the managed runtimes exited and the adapters' existing checks found no survivors from those releases. A render an agent started can run in a separate process group and escape those checks without a warning. See the [Claude observation](../../journal/2026-12-17.md#gotchas-1). Remind the operator on the suspended page to check detached work, earlier process warnings and independent writers such as a DAW before `flo close`. Mega cannot certify that the files are safe to remove.

## What stays in place

Starred projects come first in their workspace. Other active projects follow. **Suspended** projects leave the tree and rail altogether, including their rings, pop-outs and filter matches. They stay registered in the same workspaces with the same stars. The machine and central keep their own arrangements. Manage workspace still lists these projects, marked Suspended. An empty navigator with suspended projects offers a way to find them.

The project keeps its checkout path, settings, conversations, working contexts, order and reading positions across restarts. Each conversation keeps its own archive status and native session. Suspension acknowledges nothing. Unread output stops asking for attention everywhere while the project is suspended. Anything still unread returns on resumption. An actual visit to a conversation still counts as reading under the usual rules.

History stays available through the project page, Search, existing links and a conversation already open in another tab. The conversation shows that its project is suspended and links back to it. Keep reply drafts in their usual place in the tab. Switching workspaces won't automatically reopen a suspended conversation.

A tab that saw the suspension stays quiet when another tab resumes the project. History already on screen waits for the operator to open the conversation for work. A launch or adoption dialog left open keeps its text for copying and asks the operator to close and reopen it. Even a request for a model list can run the checkout's activation. On the project page, close **Environment** when the tab sees suspension or loses contact with the machine. Show a changed environment in the summary on return. Wait until the operator opens Environment to look up the approved version in Git.

These tab rules apply to changes the tab sees. Two consecutive active reports can hide an entire suspension between them. The machine enforces suspension for its full duration, even when a tab misses it.

While suspended, the project accepts no prompts, starts, adoptions or new conversations. Helpers that run in the checkout and the project's Ranger in mega wait too.

**Save Ranger edits before suspending.** Say so beside Suspend project. When a tab sees the project suspended it closes that project's Ranger pane, even one hidden behind another view. Unsaved Ranger edits are lost. A tab showing Ranger goes to the project page, as does a Ranger bookmark opened during suspension. Resume leaves the operator there. Opening Ranger again reads the saved work from the checkout.

Ordinary project administration such as renaming, changing workspace membership or deliberately removing the project remains available. Removal still has its own warning and deletes mega's record. A missing checkout is ordinary here and still an error on an active project.

## Search

Open **Search** in the main pane from the side panel, the folded rail or a keyboard shortcut. The side panel's Filter keeps its text, type choices and job of narrowing the active tree. Search works even when the last active project has been put away.

In a workspace called Music, a visit might look like this.

```text
Search

[ black forest                             ]

Scope       [ Music ]       All projects
Projects      All     Active    [ Suspended ]

Black Forest              fortyfive      Suspended
  …/music/productions/black-forest
```

A fresh search starts with a blank field and **All** projects in the tab's workspace, including its suspended ones. Choose **Suspended** to browse without remembering a title. **Active** includes starred projects. Type to narrow the list by project name, checkout path or machine. Each result is a project, even when two machines give one the same name.

The scope control offers the current workspace by name and **All projects**. Omit it when the tab already shows All projects. Broadening keeps the query and project filter. The navigator stays where it is. A machine out of reach contributes only clearly marked last-known results. Say when a machine has yet to report.

Suppose only the copy on `fortyfive` belongs to Music. Broaden to see the copy on `twentytwo`. A result in Music opens there. An outside result says it opens in All projects and takes the tab there without changing memberships. Back returns to the same search in Music, including the broader scope. Opening a result opens its project page and starts nothing.

## Resume project

Read last month's exchanges on `fortyfive` even while the production is open elsewhere. To work here again, first finish opening it in flo at its registered path. The directory can appear well before all the media has arrived. Mega trusts the operator to wait for flo to finish.

Choose **Resume project** on that machine's project page, locally or through central. The machine checks the directory at that moment. If absent, inaccessible or a file, it names the path and reason and keeps the project suspended. The button works again as soon as the operator wants to retry. Finding the directory on a state read never resumes anything.

Success returns the project to its places and leaves all conversations stopped. The next Start or prompt uses the normal environment, approval, profile, trust and exact-session rules. A changed activation might need approval. A missing native session still cannot be replaced silently. The separate conversation command for acknowledging lost supervision keeps its meaning.

## Deferred (and why)

- Flo controls checkout, readiness and check-in. Automatic detection would have to distinguish a complete work from a partial download. Explicit gestures also work for projects that stay on disk.
- Each studio has its own registrations and agents. A journal can travel with the production. [Moving a checkout or native session](../a-workspace-that-can-be-rebuilt-elsewhere/index.md) needs separate evidence about the harness stores.
- Search starts with projects. Finding conversations, tools or [words in the logs](../search-over-what-was-said/index.md) needs its own examples of useful results and where they should open. Keep general scaling work separate.
