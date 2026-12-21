# Hosting a project tool

Open a card from a filtered search on twentytwo. Halfway through an edit, press Ctrl+/ to answer an agent on fortyfive. Click the binoculars to return and save. The same search opens, filters intact. **mega restores the operator's place without having to understand Ranger's searches.**

That trip through [Ranger in the pane](../current/mega.md#ranger-in-the-pane) is a starting point for a second tool. These are the decisions behind mega `01be183` and Ranger `484c99f`.

## Who decides

| Question | mega | Ranger |
| --- | --- | --- |
| Where can I open it? | Show the glyph wherever the machine reports `ranger_project`. Older machines and those with Ranger disabled omit it. The navigator asks Ranger nothing. | On first visit, detect the checkout's convention or explain what's missing. |
| Which checkout gets the change? | The outer ID selects the machine and project. Central and the machine [check the local name](../../internal/ranger/route.go) wherever the path repeats it. | Map that name to the checkout. Own the operations, validation, conflicts and file writes. |
| Where was I? | Keep the workspace, navigator and `#/r/<id>`. Remember the full fragment and `history.state` together per project in the tab. | Own the rest of the route and the return to the search. Keep the draft, cursor and scroll. Pause polling while hidden. |
| Who explains a failure? | Report a stopped process, a module that won't load or a lost environment. Keep conversations usable. | Once mounted, explain a missing roadmap, a failed read or a refused edit. |

Two checks on a save are independent. [Central](../current/mega.md#what-central-knows) refuses a stale view of the machine before sending the change. **Resume** takes the current view and sends nothing. On the next Save, Ranger can still refuse because someone edited the file. If the answer is lost, the change may already be on disk. Never replay it automatically.

## What travels together

The [owning environment](../current/mega.md#ranger) runs Ranger. Its binary supplies both the API and [the interface mega loads](../current/mega.md#loading-rangers-interface). That lets fortyfive upgrade while twentytwo finishes a job on its old build. Central needs no Ranger installation. Switching views preserves edits. Restarting Ranger from this tab can discard edits on that machine.

The [shadow root](ranger-in-mega.md#results) isolates styles. The installed code still runs in the signed-in page that controls the other machines. The operator trusts that installation. Checkout files travel as content, even when opened directly in a new tab. Revisit this choice before loading a tool whose code the operator cannot trust.

## What to try with the next tool

Start with two projects of the same name on different machines. Adapt the [transport](../../checks/ranger/transport.mjs) and [pane](../../checks/ranger/pane.mjs) checks. Cut the link during a change, switch away mid-edit and upgrade one machine while the other keeps working.

Ask which parts the trip needs. A read-only report might need just a project route and a link. Ranger runs one process per environment because it already serves many projects. It needs a module URL per project because it keeps the active project in module state. A tool that keeps state per mount could share a module across projects on the same build.

Try adding one operation entirely on the tool's side. Ranger can add a filter or a new way to move a card within its existing [project routes](../../internal/central/routes.go). A live console would raise a different question. Who owns the stream when the operator leaves the pane?

The next question for Ranger is whether it can give the navigator a Curation count before the first visit, cheaply enough to leave every board closed. Ranger decides what counts. Wait for a second tool before deciding what belongs in a common interface.
