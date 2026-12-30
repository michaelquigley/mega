# Browser checks

Browser checks are tests, and they live here, not in a scratch directory. Each suite starts its own mega on a scratch port, with a data directory, XDG directories, a `HOME` and checkouts under its own scratch directory, and drives the page with Playwright. Only that data goes in scratch. Every suite runs against the committed fakes, the fake Claude shim (`shim/claude/fake/shim.mjs`), the fake npm beside it, and the fake Codex (`internal/harness/codex/fake/codex`), so none costs a model turn, touches a real harness or reaches the operator's mega.

## Running them

```sh
make checks-browser          # once: installs the Chromium the pinned Playwright drives
make checks                  # every suite
make checks SUITE=requests   # one suite; a space- or comma-separated list runs several
```

`make checks` builds the UI, the shim's dependencies and mega, then runs each suite in turn as its own process. It prints every step and ends with a table of each suite's steps, failures and time. It exits 0 when every suite passed, 1 when a step failed or a suite crashed, and 3 when the checks could not run at all. A missing browser stops it before any service starts, with the command that installs it; nothing is skipped silently. It is not part of `make test`, and `make test` never starts a browser.

Playwright is a pinned development dependency in `checks/package.json`; `make checks` installs it with `npm ci`. `make checks-browser` downloads Playwright's Chromium into Playwright's own cache (`~/.cache/ms-playwright`), which Playwright reads by default.

Where things go:

- The scratch root is `$TMPDIR/mega-checks` (`/tmp/mega-checks` without `TMPDIR`). Set `CHECKS_DIR` to put it elsewhere. Set `MEGA_CHECK_DISABLE_SNAPSHOTS=1` to run scratch services with `snapshots.keep: 0`.
- Each suite gets `<root>/<suite>/`, emptied when the suite starts and left afterwards. It holds the suite's service log, `service.log`, its screenshots under `shots/`, its checkouts and data.
- Each suite's printed output is also kept in `<root>/<suite>.out`.
- The port is 18470, or `MEGA_CHECK_PORT`. A suite refuses 6342, the operator's default, and 8470, the default before 2026-11-18, which a mega not yet restarted may still serve. It refuses to start while something else answers on its port. The firstrun suite also starts megas on the four ports above its own, and refuses those the same way, before anything starts (`requireScratchPort`).

## What each suite covers

- **`activity.mjs`** (165 steps): Environments at central, watching the machines work. Central, its front end and two machines, `fortyfive` and `twentytwo`, run as in `combined`, on the four ports above the suite's own. `fortyfive` holds `inside`, in central's workspace `hq`, and `quarry`, in none. It takes about two minutes. The first half watches the real machines:
  - an empty central, with no activity read and no uptime, and an address it has no machine for;
  - six conversations at work and one waiting counted on `fortyfive`, none on `twentytwo`, and the team their sum; link rates both ways and the round trip; each machine's limits in little; a read every two seconds; the shared marker under the pointer;
  - `fortyfive`'s page naming each of the seven once with how it stands; the next machine by the chevron and the arrow key, around the end; a modified key, a name being typed and a revocation being asked all left alone; one Back to the grid, with the focus on the machine left; a reload; a conversation opened from its name, with no activity read after it, and Back; and no conversation read or acknowledged by watching;
  - one answer of central's shown in two tabs, on all projects and on `hq`: with activity outside `hq` off, on, and with `quarry` joined, the counts, the names, the scales and the labels, `quarry` named nowhere it should not be, and the link and the limits the same in both; an unavailable workspace counting nothing;
  - a hidden tab reading nothing; shown again with its first read held, its trace last known and its counts blank until the answer, which has what finished meanwhile;
  - `twentytwo` stopped, and back with a gap, its mega's and its link's uptime started over and no other's; central stopped, with no uptime shown, and back, with its own and both links' started over while each mega's counts on.

  The second gives the page made-up state and activity, for 2, 5, 12 and 24 machines at four widths: how many stand abreast, with nothing running over; a measured zero, a gap, a machine out of reach, a limit past its reset and an armed shutdown; one scale for all, which grows and stays; a newest sample of another generation, a failed read, with the trace then timed from the last reading, and another run of central's; and a conversation that is stopping, which says No activity, and one mega lost track of, which says Unsupervised.

  It then makes up the uptimes:
  - a machine's page with ages short, long, just under a day and missing, and with a read that fails, at four widths, Shut down, Revoke and Restart Ranger staying where they are;
  - Ranger replaced on the same build: no age while the command is out, nor until the version and the activity agree on the launch, whichever comes first; one replaced from elsewhere with no age and nothing asked; a negative age not shown;
  - a page left open on an idle Ranger that then runs: one more version read, its build and its age; one that stays idle asked for once, through several polls and a gap, and once more for another launch; an idle answer that comes after the activity; a read that fails, and Try again;
  - the grid's, at two widths, gone with a failed read and back with Sign out and Add environment unmoved; an older mega; a gap; and another run of central's.

  It saves `shots/{two,two-dark,machine,machine-dark,outside,grid-5,grid-5-dark,grid-12,grid-24,grid-24-dark,grid-narrow,simulated-machine,uptime-machine-narrow,uptime-grid,uptime-grid-narrow}.png`.
- **`central.mjs`** (108 steps): central's login and its Environments page, from signing in to signing out, and two machines enrolling with it. A central of the suite's own (`lib/central.mjs`) runs beside its standalone mega, behind an HTTPS proxy (`lib/front.mjs`) with a certificate made for the run. The two machines are megas of their own. All four take the ports above the suite's own, refused as `firstrun`'s are. It checks the following:
  - the standalone page opening directly, at the start and the end, unmarked and never asking for a session;
  - central refusing to start with no login; the login set, refused while central runs, and changed, from the command line;
  - a signed-out browser shown the login, having asked for nothing but the session's status and opened no socket; a wrong password refused in words;
  - the empty Environments page after signing in, the cookie's attributes and seven days, and a second tab signed in as it opens;
  - the same pages coming back under the same sign-in after a lost connection and after central restarts;
  - a status read whose body never comes, given up after 20 seconds with the page still up. This step waits those 20 seconds;
  - signing out in one tab: both tabs at the login, each a fresh page with nothing kept, the cookie gone and no socket open;
  - signing out in one tab while the other's upgrade is held at the proxy: that socket hears no message. The narrower case, after central has accepted the cookie and before it registers the socket, is a Go test (`TestSigningOutDuringAReconnect`);
  - a replaced sign-in, met when the socket closes and met in the new socket's first message: a fresh page under the new one;
  - a session running out with its page open, and a password change signing the page out;
  - a machine enrolled with `mega enroll` while its mega runs, and one before its mega starts, each shown live in both tabs; a token refused a second time, and a name in use refused in words. The machines trust the run's certificate through `SSL_CERT_FILE`, so it is the system's roots that are used;
  - the connection lost while a token is up: the same page afterwards, with the token still there, and no token in browser storage;
  - both machines working in one folder, with a Codex conversation each: two projects and two conversations in central's state, each named with its machine, in one needs-you list; a history and a version read from the right machine; the event on the open page's socket. These steps read the state as the page would, and what the page makes of it is `combined`'s;
  - a machine renamed on its own page, whose address stays, and central restarted with both coming back by themselves, the page saying meanwhile that all of it is last known;
  - central shut down from its page: a confirmation first, an answer that never comes, and a success that is not central's own, said to be unknown, a clean exit with an agent still working, and another build started in its place, a stamped one the suite builds. The same tab comes back under the same sign-in with both machines live, and the version panel shows the new build and how long ago it was made;
  - a machine stopped: its last report kept, nothing on it waiting, and its history refused;
  - a machine revoked while stopped, the page returning to the list and its old address saying there is no such machine, and turned away when it starts, and one revoked while connected, whose own page still works;
  - how a machine of a newer and of an older protocol is shown, from a state read made up for it. The exchange itself is a Go test (`TestAnotherProtocolIsTurnedAway`);
  - the suite's own mega, never enrolled, having tried no central;
  - `central.log`, apart from `mega.log`, holding no password, username, cookie, token or credential, and neither machine's log holding a token or credential.

  It saves `shots/{login,login-dark,refused,environments,environments-dark,add,token,joined,two,two-dark,last-known,shut-down-central,central-down,next-build,revoke,mismatched}.png`.
- **`combined.mjs`** (227 steps): central's page with the work of two machines on it. `fortyfive` and `twentytwo` hold a project of the same name in the one folder, and list the same projects root, `~/projects`. It uses the four ports above the suite's own, and UDP on the fifth, where a relay stands between `twentytwo` and central and can be cut. A reply held for 20 seconds and a lost machine's 30 make it take about two minutes. The first half is the real thing:
  - the machine named on each project row, needs-you row (whole at the default width, where the project's name gives way), ring, header, request and project page; the control bar's recipient without it, types, project and title as on a standalone page, its tooltip `project / title`; one needs-you list, count and next-waiting key over both;
  - New conversation in `twentytwo`'s ring's pop-out, with a conversation of `fortyfive`'s open and a draft in it: the launch dialog naming `shared` on `twentytwo`, offering `twentytwo`'s types and asking `twentytwo`'s project, never `fortyfive`'s, for its models; Cancel leaving the conversation and its draft; a launch opening the new conversation on `twentytwo` with nothing started on `fortyfive`; the rail folded throughout;
  - Register in the panel, enabled;
  - the filter matching each project's machine by its name: part of it alone showing that machine's projects, one with no conversations among them, through a fold; with the project's name, in either order and another case, finding one machine's project of a shared name; with a conversation's name keeping only that conversation; with a type pressed keeping only conversations of it; the needs-you list and the open conversation unchanged, and the fold back once cleared;
  - commands live on a live machine, with nothing saying they wait, a request that can be answered, and a reply drafted and kept with its conversation, nothing sent by opening, typing or leaving. What the commands do is `commands`'s;
  - This mega from the folded rail's glyph and the expanded footer's version, with a conversation and its draft open: central's own version and log file, no Claude Agent SDK, harness or snapshot rows, and the same page and draft after Close or Escape;
  - each machine's own MCP profiles, both with a Studio and each Studio its own servers: a launch with it from the rail on `twentytwo` and from the project's page on `fortyfive`, each running with its own machine's; `fortyfive`'s default suggested there alone; a project's preference saved and cleared from central on `twentytwo` only; and `twentytwo`'s offered again after central restarts;
  - each machine's own plan limits, in little on the grid and in full on its page, each with its own pace; a rename seen in both tabs;
  - each machine's version on its page: read from that machine alone, with its own name, log file, Claude Agent SDK, harnesses and snapshots and no This page, the two on one build; a failed read, stood in for in the page's routing, saying so with nothing in its place;
  - central's own workspace `hq`, beside one of that name on `fortyfive`: made from the switcher, its page naming each project's machine, one project joined and starred there in one tab and the other joined from its settings and starred in all projects in the second, both tabs showing it, and neither machine's own workspaces or stars changed; with hq holding `fortyfive`'s output alone, its folded rail counting it in unread's colour, `twentytwo`'s request outside a request's square, and the list marking all projects for the request and hq for output, and once `twentytwo`'s project joins, the count a request's with nothing outside;
  - a late answer for a conversation left behind, and a large Show all left partway, which ends in the browser and at central;
  - a state read stalled halfway, given up after 20 seconds and made again;
  - a reply interrupted by the loss of either link, on screen and off: no part of it shows until the whole does, once, and the next one streams;
  - one machine lost: its page, open in a tab of its own, keeping its version marked last known, and opened again offline waiting for it, with the live machine's still read; its rows dimmed with their clocks still, its ring's New conversation disabled with the reason its project page gives and the live machine's offered, its plan limits last known, and in a tab whose clock stands an hour before the live machine's reset, the live machine's pace at that clock and the lost one's where its clock stopped; nothing of it waiting, and the other's conversation going on; its project's commands waiting and its workspaces and star still changed at central;
  - central restarted with one machine away: a chosen type kept and let go, an address unavailable and then open again, in an open tab and a cold one; hq keeping the absent machine's project and star unshown until it reports, its page counting only the members it shows; Register choosing the one live machine, and offering the absent one as not live; a project removed on its machine leaving hq and the stars; a conversation removed; and a machine revoked, taking its projects' places in hq with it;
  - registering on a chosen machine, before the revocation: nothing listed until one of two live machines is chosen; a folder listing of `fortyfive` held at the front end while `twentytwo` is chosen, and dropped when it comes; `fortyfive`'s own project marked in its folders; a project registered on `fortyfive`, the dialog closing on it; one asked into a workspace already gone, refused with nothing registered; one registered into a workspace deleted while central waits, with central's answer stood in for in the page's routing (the Go tests time the deletion, `TestWhatCameOfARegistration`), the dialog saying it can be found in All projects and no longer that it joins the workspace, and closing on Close; one registered while the page's read of central fails, the dialog saying it is as central answered, and the panel showing it after; one joined to `hq` by central, whose real answer reaches the page only after the membership is taken away, the dialog saying it is not in `hq` now and can be added from All projects, and opening nothing; central's answer that the project is not yet reported, stood in for in the page's routing since the Go tests make the failed read happen (`TestWhatCameOfARegistration`): with the project in all projects when the page reads, the dialog offers to add it from there; with the page's state reads stood in for without it too, it says to wait for `twentytwo`'s report; and the machine choice held while it was under way; and a registration whose answer the page's routing loses after central gave it, the dialog saying it is not known, and the folder, read again, marked registered so Register refuses it, with the machine holding it once.

  The second half gives the page a central of its own, scripted in the suite, so that each read, history and frame comes in the order a step says:
  - a withdrawal and a live report of one generation in both orders, a newer report ahead of its frames, and an older read released after a withdrawal; a dialog opened before a newer report, or before a newer generation's first frame and then its report, unable to act;
  - event 124 arriving before the read after 120; a hidden native event; a failed read; a log shorter than what was shown; a state from another connection or another run of central;
  - the first frame of a new generation being the tail of an interrupted reply, a machine withdrawn with its stream still up, a reply cut while its conversation was closed, a tool whose end the page missed, on a new link or with its conversation closed, and an earlier reply's history landing between two pieces of a newer one;
  - a launch dialog left open across a newer report, asking for its model list once and never again, nor for paths at an `@` typed in it, and unable to launch.

  It saves `shots/{navigator,navigator-dark,conversation,project,rail,rail-launch,rail-launch-dark,central-about,central-about-dark,apart,apart-rail,apart-conversation,apart-narrow,environments,environment-version,environment-version-dark,environment-version-lost,environment-version-lost-dark,workspace,unavailable,unreported,register}.png`.
- **`commands.mjs`** (103 steps): commands from central's page to the machine that owns them, and from a standalone page. Central, its front end and two machines, `fortyfive` and `twentytwo`, run as in `combined`, on the four ports above the suite's own and a UDP relay on the fifth. The page's requests are watched as they leave it, with the view each carries, and a reply is held, lost or replaced in the page's routing. Each command's arrival is counted on the machine. It takes about a minute, most of it one break of `twentytwo`'s link. It checks:
  - a prompt reaching only its machine, once, carrying that machine's view;
  - an answer lost on the way to the page, and one central lost: the draft kept with a warning naming the machine and the link, there again after switching conversations, dismissed by the operator, and the prompt never sent again; a refusal, the service's or the harness's, shown as an error with no warning; a prompt the harness never confirmed (`prompt_unconfirmed`) warned of by harness and machine, with nothing said of a link, reaching the machine once, its draft kept; a 200 in place of mega's 202, and an error without mega's code, each warned of as not its answer with the draft kept;
  - Send waiting for a held reply in its conversation, left and opened again; a late acceptance leaving a newer edit alone, and clearing an unedited draft while another conversation is open;
  - a read acknowledgment whose answer is lost not sent again, and newer output acknowledged afresh;
  - across one break of `twentytwo`'s link: an open dialog waiting while the machine is out of reach and saying both that it shows the last known status and that it was opened from an earlier report, then unable to save; an interrupt held from before the break refused as stale with the turn going on; the open conversation's model list asked again from the newer view and none asked of the other machine; the dialog opened again saving once, and an interrupt from the new view arriving;
  - a stopped conversation's MCP profile: a save whose answer is lost saying so in its dialog, kept and not sent again, and sent once more by the operator, starting nothing. Across a break of `twentytwo`'s link, an edit begun in the project's settings and a launch dialog opened over it keep the choice and send nothing, and the edit begun again is saved once;
  - the four lookups (models, paths, discovery and preview) as POSTs from their own machine's view, never GETs; the launch dialog offering its own machine's types;
  - Archive on an idle running conversation on `twentytwo`, from central's page: one request from `twentytwo`'s view and no Release, the runtime released and the conversation archived there, the page going to the project's page on `twentytwo`, and `fortyfive` untouched;
  - an answer Codex never confirmed, its card taken off by a state read before the machine's whole `harness_failed` reply came through central: the history saying Codex did not confirm it, the reason in the conversation with nothing said of a loss, asked once;
  - an answer whose card a state read took off before its lost reply came, shown in the conversation as lost, the answer asked once;
  - a draft kept across a lost page link and a restart of central under the same sign-in, and gone once the sign-in is replaced;
  - a standalone page warning of a lost answer naming mega and of an unconfirmed prompt naming the harness, each prompt reaching it once, a refusal shown as an error, and nothing sent with a view.

  It saves `shots/{uncertain,moved-on}.png`.
- **`conversation.mjs`** (270 steps) covers the conversation view, including long conversations and layout. Its service runs in `Asia/Kolkata` (`TZ`) and its page in UTC, as a hardened browser reports, so every time it checks is the service's. Two conversations are made about twenty thousand events long with `lib/gen.mjs` while the service is stopped. It checks the following:
  - opening reads only the tail: ten turns, at the newest reply, saying how much is earlier;
  - Show earlier and Show all, each holding the view;
  - the native events toggle refetching what is shown;
  - a log that ends in a native event read through it;
  - a streamed reply re-rendering only the tail with no long task;
  - a dropped stream naming what it waits for, and its reconnect reading only what it missed;
  - the MCP dialog, opened while live, gaining one accessible last-known notice when the service stops and clearing it when mega's state catches up. The stale modal is saved as `shots/mcp-stale.png`;
  - on a second page that hears nothing while a reply is recorded, a history read that fails after a reconnect named while it waits, tried again on that connection, and the reply arriving; against the page before this step, it fails;
  - each upward scroll made with the mouse wheel (`toTop`), as a reader makes it;
  - a held, then failed, opening read naming the request, its time, the attempt and the error;
  - the connecting view naming a failing first state read, with no last-known bar;
  - the 960px column centred in its pane, with the panel open and collapsed to the rail, light and dark; the header, history, input panel, show-earlier bar, newer-activity control and shutdown banner sharing it; the project page and the connecting view centred the same way;
  - a stop an earlier build flagged as a gap, shown as any stop, with no gap sentence and nothing of the work seeded on its session outside mega; More offering no transcript, and the transcript route gone;
  - an older log, read as today's build reads it:
    - a `choice_filled` row, a mode report an earlier build flagged `mode_confirmed`, and an old failed import, each shown as a row of its kind with its text, and paged with the turn before them;
    - the old failed import marking an error until the next start;
    - a registry entry with no model left unfilled at start-up, its launch refused with what to choose and recorded as a refused launch;
    - a model chosen for it on the control bar while idle, and the launch then made on it; against the page and service before this step, it fails;
  - acknowledging a loss with an unknown session, its Unsupervised row carrying no gap sentence, and paging and timing across an Unsupervised row;
  - a model picked and not applied, then the service restarted with that conversation unsupervised: on the page, never reloaded, the draft dropped and the stored model and effort shown, disabled, with no Apply or Undo;
  - an unsupervised conversation's control bar showing its mode, model and effort, each disabled and titled to resume first, and the service refusing a mode change there;
  - a turn cut short by its runtime's exit, on the fake shim's `die`, and by a release the harness never reports an end for, on its `deaf`: the cut turn with no outcome, the next a turn block of its own, timed from its own prompt and holding the stop lines, and paging back one turn crossing between them. A release after a turn ended pages and shows as before, its stop lines with the next turn. Against the page before this step, the cut turns' next turns say they took an hour;
  - a failed turn saying why after "Turn ended: error": on the fake shim's `fail`, its errors; on its `api-error`, the API failure, also the reply just above; on the fake Codex's `fail TEXT`, its turn's error; and a prompt the fake Codex refuses. A failure with no reason reads "Turn ended: error" alone, on each fake, and an interrupted turn whose result carries Claude's diagnostic reads "Turn ended: interrupted" alone. A refused prompt says it was refused once. A failed turn as the adapters recorded it before they gave reasons, its text the status word `failed`, written into a log while the service is stopped, reads "Turn ended: error" alone, which a page without `failed` in its fixed vocabulary fails. Saved as `shots/turn-failed.png`. Against the page and adapters before this step, each line read "Turn ended: error" alone;
  - a Claude that exits mid-turn, on the fake shim's `die-calls` after an `orphan` turn: under the runtime's error, the two calls of the cut turn with no result, each by its one line and "no result recorded", and neither the call that finished nor the earlier turn's call. The `die` conversation's error names none, and so does the error of the first runtime after adopting a session Claude died in, whose imported calls show with no result. A fake Codex that exits after a web search, on its `die-search`, shows the search as "no result recorded" and names no call under the error, which a page naming calls for every harness fails. With ten turns after the exit, the error is loaded without its cut turn and names none, and Show earlier brings the calls. Saved as `shots/unfinished-calls.png`;
  - a call Claude denies by itself, on the fake shim's `deny`: the call shown failed, nothing waiting on the operator, and the `system/permission_denied` notice, with Claude's reason and its rejection text, shown only with the native events;
  - no label on the operator's own prompts, "outside mega" on a prompt from outside, and "From outside mega" on its reply;
  - each turn's line saying what it ran with, when its prompt was sent and how long it took:
    - on turns recorded before mega kept what they ran with, their time alone, from another day with its date;
    - the time in the service's zone, not the page's UTC, and both times to the second, with the zone, in its title;
    - the operator's prompt carrying its time as its title, and a prompt from outside mega "Imported";
    - hidden at rest, shown while the pointer is over the turn and while focus is inside it, with nothing moving either way;
    - kept visible at rest, in the notice colour, naming both, on a turn the fake reports another model for (the fake shim's `fallback` verb);
    - on the turn in flight, shown on hover once it has run, with when it started, and nothing moving;
  - the "Runtime started" line, with the fake shim reporting the version its `claude-version` file names: unmarked and with no added words for a version inside the tested range and for one newer, the normal state; marked for one older, in the notice colour, naming the range after the version, its title saying what the Agent SDK expects; and none of them refused;
  - MCP servers, for the fake Claude and the fake Codex:
    - nothing of them in the header;
    - the More menu's item with the count, and "not running" with no runtime;
    - a dot on the More button, named, while a server failed or needs signing in, in view at the foot of the conversation;
    - the list the item opens: each status, a failed server's error, a server needing sign-in saying where that is done in the harness, and tools on expansion, with descriptions from Codex;
    - nothing to change in it;
    - a sign-in followed in the open list and the item;
    - never attention;
    - cleared on release;
  - context use, for the fake Claude, the fake Codex and the fake pi, with their made-up figures:
    - a still ring on the control bar after a turn, before the mode, model and effort, with the share and window size as its accessible value;
    - an empty track for measured zero, a muted arc at 79%, red at 80% and muted again at 79%;
    - the token count in text where Codex names no window, and no item before usage has been reported;
    - in view with the history scrolled to its top, and nothing of it in the header, whose first line is the harness and its version alone;
    - its tooltip giving the ring's short label, the full figures and report time, and for Claude where it compacts;
    - following a turn's end, carried by the state read, and never attention;
    - kept on release, its title saying the runtime has stopped since;
    - on a pi conversation, its figure rounded from pi's own unrounded percentage, with nothing of compaction;
  - a pi conversation, on the fake pi:
    - pi's own words under its header about how it asks;
    - its prompt, tool call and reply in the history as the others', the prompt shown once, its record of pi's identity hidden with the native events;
    - its gated tool call, while the dialog is pending, saying it waits on the dialog, with no working mark;
    - its turn line with no permission mode. Its extension's gate is not the suite's subject, so it is never answered: the fake pi's gate has a timeout, and pi settles it on its own, the command blocked.
  - actions, for each harness's fake (its `actions` verb):
    - a failed action marked " failed" while collapsed, in the error colour, and one that ran not marked;
    - expanded, the whole command, which the collapsed line cut short, under "Command", then the result under "Result";
    - the command's copy control taking all of it;
    - another tool (Claude's Edit, a Codex file change, pi's read) shown as its name and its input, field by field;
    - an action from the generated history, with nothing its adapter reads, showing the one line it has;
    - a web search the fake Codex reports for a turn after that turn's end (its `late-search` verb): it opens no turn, and shows no working mark, only "no result recorded"; and text it streams for the turn before while the next streams (`late-stream`), which is not part of that reply, with "Writing" shown.
  - a question's row in the history, once answered, copying the question as its card did while pending, as markdown and as plain text, with no answer in it, and the same after a reload.
  - Markdown destinations in a prompt and its reply, saved as `shots/links.png`. The suite checks the visible paths and reads the clipboard after copying each destination, including a line number, a space, a relative path, an encoded file URL, web and mail links and both addresses of a linked image. It checks the whole message in both formats, that only web and mail addresses open, that scripts and data URLs have no copy button and that the browser makes no attempt to load an image.
  - copy with citation, in a conversation with a working context, a name and one type, reading the clipboard after real presses:
    - a reply's and a prompt's citation, each compared whole: the credit, the quote and the closing blank line;
    - the credit with two types, a type of the operator's own, no types, and a title that is already the types;
    - a reply holding a fenced block, a blank line and a line that reads like a credit, every line of the quote starting with `>` and the fence intact;
    - a block's citation in a reply and in a prompt, each in its fence under its message's credit: with a language, with none, and holding three backticks, in a longer fence;
    - no citation on the streaming reply or its block, which keeps its Copy, and the citation once it lands; none on an action's command, input or output, or on a question's row; the other copies unchanged;
    - a reply whose first thing is a fence: its block's Copy and Copy with citation, and the message's own citation, each taking a real click with the pointer over the message;
    - the paste: a reply's citation pasted with Ctrl+V into another conversation's reply box, a line typed after it and sent, showing the credit, the quote and the typed line outside it; then a block's, showing a quote holding a code block.
  - a read-only sandbox, using `FAKE_CODEX_SANDBOX` to select the fake's `read-only`, `writable` (default) or `unknown` scenario:
    - the crossed-out pencil on the control bar after a Start with no prompt, with one sentence as its title and accessible name, and no action;
    - `sandbox_read_only` on the conversation read, and nothing new in the header;
    - the glyph after the buttons and beside the environment's mark, wide and narrow, light and dark, with nothing clipped or overlapping;
    - no glyph in a workspace-write sandbox, in one mega does not know, or on release, and none when the conversation is started again in workspace-write;
    - kept under the last-known bar when the page loses contact while Codex is running read-only, and gone once the page catches up with supervision lost.

  It saves the centred conversation as `shots/centred-{light,dark}-{panel,rail}.png`, the answered question's row with its copy controls as `shots/question-row-copy.png`, the MCP list as `shots/mcp-claude.png`, the control bar with its context use as `shots/context-claude.png`, a turn at rest, hovered and mismatched as `shots/turn-{rest,hover,mismatch}.png`, the start lines as `shots/start-{tested,newer,older}.png`, each harness's expanded command and input as `shots/action-{claude,codex,pi}{,-input}.png`, a reply holding blocks, hovered, with its three controls and each block's two, as `shots/citation-{light,dark}.png`, and a fence-only reply, at rest and hovered, as `shots/citation-fence-{light,dark}{,-hover}.png`, and the read-only glyph as `shots/read-only-bar{,-environment}-{light,dark}.png` and `shots/read-only-{wide,narrow}-{light,dark}.png`.
- **`firstrun.mjs`** (74 steps): the first run on a machine that has never had mega, with no harness installed, then with Claude Code and Codex. It is a bare suite: no fakes, no Claude settings, a config naming no harness path, and no harness on any `PATH` it gives. Claude Code's default, the bare name `claude`, is on no `PATH`, and the scratch `HOME` has no build in the installer's versions folder; Codex's and pi's, bare names, are on no `PATH`. It checks the following:
  - the start-up log's line for each harness, Claude Code, Codex and pi, saying it cannot run and why, Claude Code's naming the versions folder it looked in;
  - the first page of a mega with no project, light and dark: each harness missing with its reason and the config file mega read, the register control named in words, and the control carrying a word;
  - the register dialog opening with the focus in its checkout field, which starts at the home directory with no projects root configured, refusing a relative path and a missing one with what is wrong, then registering a checkout and opening its page;
  - the project page before any dialog: registering and five state reads resolved nothing, nothing is listed missing, and the environment section says "Not resolved yet"; a trust notice that does not tell anyone to run a Claude that is not installed, gives the start-up check's reason itself rather than pointing to the section, and says an installed Claude Code can already answer its trust prompt in a terminal; and New conversation carrying a word;
  - the new-conversation dialog resolving the project as it opens, which then lists all three harnesses as missing, Claude Code's reason saying `claude` was not found and naming the versions folder, saying to install it or set `claude.executable`, and naming the config file;
  - the dialog opening with the focus in the opening prompt, all three harnesses marked "(cannot run)" with their reasons, the model list reading "Models unavailable", nothing stale said, and Launch disabled and in view at 1280×900 with the notices, and once it closes, the trust notice pointing to the environment, and the notice above the list saying once each harness that cannot run;
  - the API refusing Claude Code's model list and a launch of either harness as `executable_missing`, with the reason, and making no conversation;
  - never "internal error" on a page, and no answer of 500, on the whole walk;
  - a restart: the project kept, nothing resolved and nothing listed missing with nothing opened, the environment section saying "Not resolved yet", and the start-up log's line for each harness again;
  - `--listen`: another mega, on its own scratch data, on the port the flag names, and one refused for `0.0.0.0`, as the config value is;
  - Claude Code installed and its bridge not, on the suite's own mega. Codex can run. Claude Code's reason names the directory and `mega setup claude` with this mega's `--config` and `--data`, in the version read, in the refused model list, and in the trust notice before a resolution; after one the notice points to the environment, which has it. Setup refuses while the mega runs and asks npm nothing. With it stopped, setup run twice asks the fake npm once. Started again, Claude Code can run, `/api/version` names the SDK installed, discovery lists a stored session through the bridge, and the trust notice asks for the terminal visit. Saved as `shots/needs-setup.png`;
  - both harnesses installed, as stand-ins that only say their versions: a native Claude Code build, built from `internal/harness/claude/fakebuild` into the versions folder, and the fake Codex package at 0.166.0 on the `PATH`, inside its range. A mega on fresh data, set up for Claude first, shows them:
    - **with Claude Code 2.1.999, newer than any range:** the start-up log, at info, says it runs from the newest build installed with no `claude` on the `PATH`. The first page says each harness in one short plain sentence: its build, where it is and the range, with no node or shim and no notice colour. `/api/version` names the ranges and what each found is, a newer one with no sentence, and `mega version` says the same plainly;
    - **with 2.1.300, older:** the start-up log warns, and the first page marks Claude Code in the notice colour with the stronger sentence;
    - **an update behind the same path, with mega running:** Claude Code found through `bin/claude`, a link the check moves to a new build, and Codex and pi as packages whose programs the check replaces in place with the modification time npm's tarballs carry. The open version panel follows all three within seconds, with no restart and no reload, and so does the first page.

  It prints the words each step showed, so its output is a record of what a newcomer reads. It saves `shots/{empty,empty-dark,register,register-refused,project,launch-missing,restarted,versions-newer,versions-older}.png`.
- **`dialogs.mjs`** (81 steps) covers Register, New conversation and Adopt. Its config names `~/Repos`, in its scratch `HOME`, as the projects root and `~/Screenshots` for path search. It checks the following:
  - the register dialog's folder picker:
    - the field starting at the root;
    - folders only, a git checkout marked, and no dot-folder, file or link leading out;
    - a registered folder saying so;
    - no way up at the root;
    - completion as it is typed, and Tab completing it, the name following;
    - a click going in and the Up control coming back;
    - a registered folder not gone into, and refused when named;
    - a folder outside the root listing nothing and saying why;
    - the keyboard: Down into the list, arrows, Enter in, Left up;
    - a name changed by hand kept;
    - a picked folder registered with its name, and a path outside the root typed in full registered too.
  - the opening prompt's `@` list, saved as `shots/opening-paths.png`. With twenty paths, it checks that Ctrl+Enter sends no request while Launch waits for models and the list stays above the prompt when the models arrive. Up wraps to the last choice in view, Enter inserts Claude's quoted mention and Escape closes the list before the dialog. In a narrow window it checks a click, a switch to Codex that keeps the earlier pick, a bare absolute path from the named directory, and the actual prompt launched with Ctrl+Enter while the list is open.
  - the opening prompt's `@` list, scrolling, giving each row's highlight 10px from either inside edge, its scroll bar at the edge;
  - the adopt dialog, over sessions of each harness's fake, made by launching and removing conversations, with one still held. At 700, 1280 and 1920 pixels:
    - the dialog wide and most of the window's height;
    - each harness's control with its mark and count;
    - the held session counted;
    - every row laid out the same, newest first: the first prompt on up to two lines, how long ago on one line with the exact time as its title, the id on one line;
    - the filter;
    - the look at a picked session for each harness, beside the list, or below it when narrow;
    - the terminal warning, pi's saying it has no lock;
    - adopting.
  - a checkout with more sessions than one page of Codex's list and more than fifty, seeded straight into the fakes' stores by the helpers beside the fakes (`internal/harness/codex/fake/threads.mjs`, `internal/harness/pi/fake/sessions.mjs`): 130 Codex threads, three created to a second, and 120 pi sessions. For each:
    - every one listed and counted, the oldest last;
    - an id typed into the filter leaving that session's row, and a first prompt still filtering;
    - the filter's label and its empty line naming a first prompt or an id;
    - the oldest adopted.

    Against the adapters and page before this step, the dialog lists 50 of each and the step fails.

  It saves `shots/register.png` and `shots/adopt-{narrow,1280,wide}.png`.
- **`environment.mjs`** (44 steps): a project's environment on its page. It checks the following:
  - the environment's disclosure, closed, saying where the environment comes from and whether it is approved;
  - the unapproved state, and its refusal on New conversation and Adopt;
  - approval, and the names it records;
  - the environment line in the header's session details;
  - a project whose file changed, reached through Search, saying so without the approved version being looked up; then, the environment opened, the two versions side by side. Closed and opened again, it keeps an override being typed;
  - the file changed while the project is away, with Environment open in two tabs: one sees the project suspended, the other only loses mega. On return both are closed and neither has looked up the approved version, until each opens Environment again and finds its override still typed. Saved as `shots/suspended.png`;
  - the refusal on Send and Start, and approving again;
  - nothing for the environment on the control bar while nothing needs attention; a runtime in an older environment marked on the bar, in view at the foot of a long conversation with the header scrolled away, the header keeping the fingerprint; then the refusal on the mark once released;
  - a sourced file changing the names;
  - the override;
  - values only on request;
  - a project with no file.
- **`panel.mjs`** (182 steps): the input panel. Its config names `~/Sandbox` and `~/Screenshots`, in its scratch `HOME`, beyond the checkout. It checks the following:
  - the reply box resting at one line with the cursor in it when the page loads on a conversation, and its title naming Ctrl+Space;
  - focus alone leaving it at one line, the first character opening it to its height, and a draft opening it on focus;
  - the line above the panel staying put as the box opens and closes, and a view at the bottom staying there;
  - a control in the bar keeping the box open, and a press outside closing it;
  - a draft kept across a switch of conversation, the box open on return with the cursor at its end;
  - at the foot of two long conversations on the same working context, the reply recipient's type, project and title visible with the side panel open and folded. Ctrl+/ switches between them with the panel folded and the heading out of view. In a narrow pane the title truncates with the full identity in its tooltip, Send stays visible and the prompt goes to the displayed recipient. The views are saved as `shots/recipient-{light,dark}-{open,folded}.png` and `shots/recipient-dark-narrow.png`;
  - the focus following the switch: the cursor in the reply box, at one line, after a pick in the side panel or the needs-you list, Ctrl+/, launching and adopting; never with a dialog open, nor from a field being typed in; and Ctrl+/ doing nothing while a dialog is open;
  - nothing read behind a dialog: a conversation switched to by the address behind one, and output arriving in the open conversation while one is open, staying unread until the dialog closes and read then;
  - Ctrl+Space from the history and from the side panel, and nothing with a dialog open or with the cursor already there;
  - Escape leaving the box for the history, whose keys then scroll it, and closing the path list first;
  - Page Up and Page Down scrolling the history from an empty box and ending following as a wheel does, and the box's own with a draft;
  - the allow keys from a box the switch focused, and from the history after Escape;
  - a read waiting for the view: output arriving while scrolled up, "Newer activity below" showing, staying unread and read on return to the newest output; the same when a dialog closes over a view still scrolled up; and a read refused once, tried again once, after a wait;
  - Ctrl+Enter sending, closing the box and going to the end, following the reply;
  - a refused send keeping the box open, focused and with its draft;
  - Send and Start disabled with the reason while a shutdown is armed or the checkout is missing, the shutdown's first, and the More menu's Start disabled with the same reason;
  - the More menu's items and the reply's `@` list each giving a row's highlight 10px from either inside edge;
  - the More menu's Start enabled when the control is, with Release disabled while there is no runtime;
  - Start on a released conversation, the menu's Start then disabled and Release enabled; and, released again, Start pressed in the More menu, the runtime running with nothing sent and the menu closed;
  - the header keeping identity only: the harness and version in words, and no model, effort or permission mode;
  - a new conversation's request concrete from creation, for Claude and for Codex, and none of the removed inherit and next-send fields on the wire;
  - the bar's closed controls showing the request in short values, Claude's `default` mode as "ask", with the full names and descriptions in their lists, and no control or note on the bar saying inherit, requested or next;
  - the harness's mark on the bar, by name, for Claude and for Codex, with the box collapsed and open, in the light and dark themes, and pi's in the dark theme;
  - a pi conversation:
    - pi's own model and thinking level copied, and pi's mark leftmost;
    - no permission mode control, no MCP item in More and no mark on it;
    - pi's words about how it asks;
    - a model with no thinking levels to choose from having no effort control, and applied with none;
    - in the launch dialog, the same words, no mode, and no effort control for such a model;
  - the permission mode switched live, and stored when nothing runs, recorded as one `mode_requested` event drawn in the history with no attention, a live switch recorded as a request before Claude's confirmation with only the confirmation drawn, the bar showing the request at once;
  - a model and effort applied for Claude and for Codex, the bar showing the request at once while the harness still runs the old ones;
  - the launch dialog preselecting the copy from the settings for each harness, with no inherit choice, and a launch from it holding a concrete request;
  - the launch dialog with its model list failed in the browser as `harness_failed`, over a checkout whose Claude settings name `plan`: the dialog saying a launch takes the settings' mode unless one is chosen, the mode selector showing "As your settings name it", a launch with none chosen sending no mode and starting in `plan`, and Ask picked sending and starting in `default`;
  - the bar on one row with the mark, mode, model and effort;
  - while the view follows the bottom, the newest content kept above the dock as it grows:
    - a prompt sent with the reply held keeps its block above the dock once the activity line shows, with the state read held so the line arrives after the view went to the end;
    - a docked request;
    - the reply box growing with its draft;
  - scrolled up, neither the activity line nor a docked request moving the view;
  - sent from above five times with the reply held, the prompt row in view above the dock before any output, each time;
  - while following, the reader's wheel during a streaming reply keeping the view where they put it, with "Newer activity below" offered;
  - while following, a move up with no input event at all during a streaming reply, the position set from the page, keeping the view where it was put. That stands in for the find bar and for a scrollbar the page cannot see;
  - `@~/` opening the list of the named directory, shown with `~`, its own files newest first and then a newer one deeper, with nothing from a dot-directory or outside it, and a directory not named never listed; `@~/Screenshots/`, the second named directory, looked in and listing its own files; the pick written per harness, `@"~/Sandbox/shots/shot one.png"` for Claude and the bare absolute path for Codex and pi;
  - archive, from the More menu:
    - Archive just before "Remove from mega", enabled on a runtime running idle, and disabled with its title saying why while a turn is in flight, a request is pending or a background job runs, the service refusing it too;
    - work another tab started after the menu showed the conversation idle, held in the page's routing until the turn is in flight: the archive refused, the reason under the reply box, the conversation still open and its turn running, saved as `shots/archive-refused.png`;
    - one press on an idle runtime releasing it and archiving, keeping its session, and going to the project's page, which lists it under "Archived";
    - the archived conversation, opened from there: its history, no reply box, its header saying "Archived" and when, a line in the reply box's place saying it takes no prompt until it is re-activated, and no row for it in the side panel, saved as `shots/archived-conversation.png`;
    - its More menu holding Re-activate, Name, types and contexts, Remove from mega and the native events, and a prompt sent anyway refused as a conflict;
    - Re-activate bringing back the reply box, and a prompt sent from it going through on the same session;
    - a released conversation archived from the menu, as before;
    - an archived conversation removed as any is, the Archived disclosure going with its last row;
  - a name is optional, in the change dialog: its name "Optional"; with the name emptied and no type or context left, Save waiting and a note saying why, saved as `shots/naming-nothing.png`; a type chosen letting Save go; and saved, no name, the header calling it by its types in words.

  The dock's steps turn off chromium's scroll anchoring, which re-pins a view at the bottom by itself and so hides the defect; firefox does not. The suite moves the view up with the mouse wheel (`wheel`), as a reader does. Any move up that mega did not make ends following, so a scripted one would do too, and step 7 relies on it. It saves the control bar for each harness, collapsed and open, light and dark, as `shots/bar-{claude,codex}-{collapsed,open}[-dark].png`, and pi's as `shots/bar-pi-{collapsed,small}.png` and `shots/bar-pi-{collapsed,open}-dark.png`, and the `@~/` lists as `shots/path-search-{outside,second}.png`.
- **`profiles.mjs`** (67 steps): choosing an MCP profile and coming back to it, on a standalone page. It checks the following:
  - New conversation: the machine's default suggested, then the project's preference; the servers named under the choice; the choice kept through a slow model list and all three harnesses, with the opening prompt focused; a one-off choice from the rail, No profile under a default, and the request then being the one made without profiles; a launch from the keyboard; a preference changed in another tab left for the next dialog;
  - Project settings: a preference saved and cleared back to the machine's default, a cancelled edit and a failed save, with no conversation changed;
  - two conversations in one checkout running at once with different profiles;
  - More on a running conversation: the profile apart from the harness's report, with a requested server missing from it, servers of the harness's own, one waiting for sign-in and one failed, and the report read again where the profile changes with the counts the same;
  - release, a change, and the return by Start and by a prompt, on the same session with the new servers, a save alone starting nothing; a runtime started under an edit, which drops it;
  - pi, with profiles and without; an unsupervised and an archived conversation, neither of which can change its profile;
  - a profile taken out of the config, with an empty catalog too: the launch dialog, the settings and the conversation each naming it, Send, Ctrl+Enter, Start and More's Start all waiting, with the draft and history kept, and another choice or none putting it right; the service's own refusal shown where it finds the loss first; no control anywhere once nothing is offered or saved; and a profile put back with other servers, which the next start has;
  - the MCP dialog left open while mega restarts with one of Studio's servers traded for another and the conversation is started again, the counts the same: the list dropped while out of reach, the profile and the last-known notice kept, and the new list read in the same dialog;
  - long names at 360px, in both palettes, with nothing past the edge.

  The fake Claude reports the servers a launch gives it, the fake Codex only its own, and the fake pi answers a `servers` prompt with what was registered. It saves `shots/{launch,launch-narrow,launch-narrow-dark,settings,settings-narrow,settings-narrow-dark,running,missing-server,stopped,stopped-narrow,stopped-narrow-dark,pi,gone,gone-narrow,gone-narrow-dark,launch-gone,settings-gone}.png`.
- **`project.mjs`** (64 steps): a project's page, busy and small, and the conversation header and the two wider dialogs. A starred project, `relay`, in a named workspace, `tools`, thirty active conversations on all three harnesses and three archived: some with no working context, several contexts, a group of one, two conversations each on two contexts, so 32 rows, and one name long enough to wrap. A small project, `atlas`, and a third, `beacon`, whose `.mega/environment.yaml` is not approved. It checks the following:
  - the head: the name and star at the left, Adopt and New conversation at the right in words, the checkout under them, and no reason beside them while they are enabled;
  - the active conversations grouped as the side tree groups them, against a grouping the suite works out for itself: those with no context first, then a heading for each context in the order the project's conversations first name them. The tree draws the same groups;
  - a conversation on two contexts under both headings, opening the same conversation from either row, with the total counting it once (30 for 32 rows), and no archived conversation in the list;
  - the marks, the types and the names each in one column down the page, whatever the group; the harness at the right in words; a heading plain text; a long name wrapping under the name; all three types one Godzilla named by them; a row of glyphs alone titled with its types; and no last-instructed arrow on the page;
  - the Guide: a 1px line beside every heading's rows, on the page and in the tree, from the first row to the last, a group of one included, taking no clicks;
  - Archived, Environment and Project settings each a disclosure, closed when the page opens, their summaries the count, where the environment comes from and the named workspaces; the archive newest first, Re-activate bringing a conversation back to the list and the count with the archive left open, and archived again; the environment opening to its section; the settings holding the name, a box for each named workspace and Remove from mega, a rename keeping them open;
  - the project that refuses work: the refusal above the list, both actions disabled with it as their reason and no reason repeated beside them, the environment's summary saying it is not approved, Environment details opening the disclosure and moving the focus to it; then the file approved through the service with the page open, the notice going and the summary following;
  - the header, on the busy project's conversations: the project, which opens its page, and the harness and version on the strip above the title; design with planning one brain; the contexts the title does not say; the session details closed at first, then the checkout, the id, selected whole with one click, and the environment; a long title wrapping with the state at the right of its first line; and an archived conversation's state;
  - New conversation at 1440 and at 360 pixels: the harness and permission mode on one row and the model and effort on another, the model the wider, the prompt full width; Codex alone on its row with no mode; at 360 every field stacked at full width. This mega 720 wide at 1440, its paths on one line, and stacked inside the window at 360;
  - Suspend, at the foot of the busy page: its progress, then its refusal, in view in the tab that pressed, also when that tab was scrolled away or left and come back to meanwhile; the suspended project in view under its name; and a reader in another tab, refused once before, kept at its row through the suspension and the resumption.

  It saves, in each palette, the busy page as `shots/project-busy-*.png`, halfway down it, checked to have scrolled, as `shots/project-middle-*.png`, its disclosures open as `shots/project-open-*.png`, the small project as `shots/project-small-*.png`, the refusing project and its details as `shots/project-blocked-*.png` and `shots/project-blocked-details-*.png`, the busy project's tree at 2x as `shots/project-tree-*.png`, a header with its details open as `shots/head-*.png`, and the dialogs as `shots/dialog-{new,about}-{1440,360}-*.png`.
- **`rail.mjs`** (79 steps): the rail's rings and the working mark, for an eye to judge as well as to check. Its own suite, so its screenshots can be made again in seconds. Eight projects: seven starred, each holding a case, and one not. It checks the following, in each palette:
  - a ring for each starred project, in tree order, and none for the project that is not;
  - on one project, a segment for each conversation not at rest, in the order of its rows, working, waiting, error, unread, background work and live idle, and none for the one at rest; the ring's title saying each state, most urgent first;
  - on a project with working contexts, stored in another order than its rows, the segments in the order of the rows, a conversation on two contexts once, at its first, and its pop-out listing the same;
  - on rings of three, five, six and ten, the first segment ending at the top and the rest following clockwise;
  - working beside unread, on a project of its own; one working conversation as one unbroken ring; a project of only conversations at rest showing the idle dot; ten conversations as ten segments, the counts in the title; a missing checkout as the tree's glyph at the ring's lower right, its reason in the title;
  - only working and background work moving, every segment solid while they breathe, and a working segment's opacity moving through the breath;
  - under reduced motion, and on a stale page, every ring still, working and background work dashed; on the stale page each ring dimmed and its title led by "Last known:", and the count, while something waits, dimmed, its title and accessible name one text led by "Last known:";
  - the working path on a conversation’s row in the tree and on its project page, a project’s row, the activity line and a running tool’s row, in the accent colour or muted for background work;
  - live motion and the shapes at each quarter of the five-second turn, a circle, an infinity, the circle drawn the other way round, and an infinity again, with where the line crosses itself travelling from left to right in both halves of the turn. The stroke fits the mark’s box and working and unread names line up. The working mark holds as an infinity under reduced motion and on stale rows. Under the last-known bar the rail stays still, and the activity line and running tool show their last-known text in place of moving marks;
  - a ring pressed opens its pop-out, whose heading opens the project’s page with the panel collapsed, and the count pressed opens the next waiting conversation, as Ctrl+/ does. The pop-out itself is the switcher suite's;
  - at 420px tall with 25 starred projects, the rings scroll to the last project above the pinned footer. The controls are centred in order, followed by the connection glyph and About. The palette and expand controls work with the list scrolled.

  It saves `shots/sheet-{light,dark}.png` with eight frames of the working mark beside the other marks, the still and stale views, and frames of the activity line and the running tool. `shots/rings-sheet-{light,dark}.png` shows the rail at three times size through a breath, still and stale. `shots/footer-{light,dark}-{expanded,collapsed}.png` shows the four footer views. `shots/rail-{light,dark}.png` shows the rail at its own size and `shots/adjacent-dark.png` shows a waiting segment beside an error's. `shots/stale-{light,dark}-{open,collapsed}.png` shows the last-known bar spanning the workspace above the 200px panel and the rail.

  Set `MEGA_CHECK_GECKODRIVER` to a local geckodriver executable to add three steps in a Firefox-family browser with scratch profiles. They check the moving, reduced-motion and stale shapes. Set `MEGA_CHECK_GECKO_BINARY` to select the browser executable, for example LibreWolf.
- **`ranger.mjs`** (92 steps): the Ranger each mega runs, in its version dialog and on its page at central. The suite's own mega enables Ranger, and so do two machines, `fortyfive` and `twentytwo`, enrolled at a central of the suite's own on the four ports above its own, as `combined`'s are. Each has a fake Ranger of its own (`lib/ranger.mjs`), a shell script installed with the build it announces and replaced, as installing a build is, to change it. It checks the following:
  - with no project, no Ranger running, and This mega's row saying it starts when a project is registered, with nothing to press;
  - the first project starting Ranger, its config under mega's data naming the project by its id at its checkout, and a second project written into the config with no restart;
  - the row showing the announced build, Restart Ranger and "Save any Ranger edits on mega-check before restarting."; a new build installed changing nothing shown, and Restart Ranger showing the replacement's build, the old process gone;
  - a build that fails at its start: the row saying "Not running." with Ranger's own error, Start Ranger in place of Restart, no reminder, and mega answering on; Start Ranger starting the build installed then;
  - a restart that is answered and has failed, with the version read after it failing too: the build from before last known, Restart Ranger waiting, why the version could not be read, and Try again; neither the command nor the read made again by itself; Try again failing once more, and then showing the failure with Start Ranger;
  - a Ranger killed from outside reported as stopped unexpectedly and not started again by mega, and Start Ranger starting it;
  - a restart whose answer is lost on the way to the page: asked once, the dialog saying whether it restarted is not known, and the status read again showing the replacement;
  - with the dialog open, mega stopped: the dialog saying it is last known and Restart Ranger waiting; mega started again on a new build, and with the version reads on reconnecting held, the page's and the dialog's, the old build last known and Restart Ranger still waiting; mega lost and back again on another build before those are answered, the last return's reads bringing that build and Restart Ranger, and the first return's, answered late with the gone mega's version, not taken; against the page before this step, it fails;
  - the last project removed stopping Ranger, the next first one starting it, mega's orderly stop stopping it, and a start with a project starting it;
  - at central, two Ranger processes, one per machine; each machine's page showing that machine's build and the reminder naming it; Restart Ranger on `fortyfive` asked of `fortyfive` alone, once, with the page's view, showing its new build while `twentytwo`'s Ranger runs on its own build; `fortyfive`'s conversation running, its draft kept, and sent and answered after the restart;
  - the same build restarted on `fortyfive`: its Ranger's uptime gone until the machine reports the replacement, and then counted from its start, while its mega's and its link's go on;
  - a failed restart on `twentytwo` through central saying why, and Start Ranger there starting the build installed then;
  - a restart whose answer is held while `fortyfive`'s page is left and opened again: the page showing the Ranger that runs after it, the version then read no more, and one restart asked;
  - a Ranger that says it is starting read again until it runs;
  - `twentytwo`'s page with its version read held until `twentytwo` has stopped and come back: the version read again by itself, with Restart Ranger offered, and the uptimes of what came back; the held read, answered late, changing nothing; back once more, the version last known until the new view's read answers;
  - Start Ranger on `twentytwo`, its answer held until `twentytwo` has stopped and come back on another build, then lost, and then the same with an answer carrying the status of before: the row on the build that runs now, current, with Restart Ranger to press, and Start asked once each time;
  - the browser alone losing central, `twentytwo`'s Ranger replaced meanwhile: back in the same view, the build from before last known and Restart Ranger waiting while the read is held, and after it fails, with nothing read again by itself; Try again showing the replacement and offering Restart Ranger;
  - each machine's orderly stop stopping its own Ranger alone.

  `combined` checks that a machine that leaves Ranger off has no Ranger row. It saves `shots/{ranger-idle,ranger-running,ranger-running-dark,ranger-failed,ranger-unread,ranger-unknown,environment-ranger,environment-ranger-dark,environment-ranger-restarted}.png`.
- **`readme.mjs`** (6 steps, 8 with Ranger) takes the [README](../README.md) and [getting started](../docs/current/getting-started.md) screenshots in the dark palette at twice the viewport resolution. The example project is a field recorder called nightjar. The conversation and roadmap are fictional.
  - `make checks SUITE=readme` uses the three fake agents and the two turns written with `lib/scene.mjs`. It checks the framing of the opening question, the palette and the six project rings. Five projects have work in progress, two approvals are waiting and two replies are unread. Reduced motion draws the working segments as dashes in `shots/workspace.png`.
  - `make readme-image` also needs a Ranger with the embedded v2 interface on your `PATH`, or `RANGER_BIN=/path/to/ranger`. It opens the scratch project's Ranger from the rail, checks that the feature is in Building, opens the card and checks the completed tasks and the expanded Needs you list. It copies `workspace.png`, `ranger-board.png` and `ranger-item.png` from `shots/` into `docs/images/` after the suite passes.
- **`rehearsal.mjs`** (51 steps): the installation of central rehearsed with a real nginx, running the server block from "Installing central" in `docs/current/mega.md` with this run's port, name, certificate and central substituted. The nginx is the machine's own, else the distribution's package, fetched with `apt-get download` and unpacked with `dpkg -x` into the scratch root once, never installed. One that cannot be had leaves the suite unable to run, saying why. A certificate authority made for the run issues central's certificate, and the machines trust it. Two machines, `fortyfive` and `twentytwo`, run as in `combined`, on the four ports above the suite's own and a UDP relay on the fifth. The suite builds the test peer in `testdata/peer`, which stands in for a machine of the next protocol. It takes about three minutes, a minute of it building a 25 MB history. It checks:
  - the login set with `mega central password`, and the sign-in, the page and its stream through nginx;
  - the two machines enrolled with the page's command and token, one while it runs and one before it starts, with their projects in one of central's workspaces, `hq`;
  - the whole circuit:
    - reading Claude on `fortyfive`, answering Codex on `twentytwo`, then back to Claude;
    - `twentytwo` cut off, with `fortyfive`'s work finished through central and a request answered on `twentytwo`'s own page, then seen once at central when it is back;
    - central restarted, with no agent lost, the tab still signed in and `hq` as it was;
  - a renewed certificate put in place: nginx reloaded and serving it, then central restarted with `twentytwo` away. `fortyfive` connects again and its Claude answers, `twentytwo` keeps its place in `hq`, and both are back once it starts;
  - the peer turned away for its protocol, shown central's new certificate, and the Environments page saying which side to update, while `fortyfive` works through central;
  - a 68 KB prompt, larger than nginx's client body buffer, reaching the machine whole;
  - Show all on a 25 MB history left partway, at 64 KB/s. It ends in the browser, and the machine's slow-request line shows its writer stopped partway. The conversation moved to hears its events on the stream the tab had;
  - Show all on a smaller history read through at 128 KB/s, every event there;
  - no file ever made in nginx's client body or proxy temporary directories, which are watched from the start for files removed at once as well, and no warning from nginx that it buffered one;
  - no page errors and nothing fetched off loopback.

  It saves `shots/{circuit,mismatched}.png`.
- **`requests.mjs`** (91 steps): requests. Every request it allows, answers with a choice, or presses a key at, is first checked to be the fake's own, by kind, tool and command or MCP parameters, as is every one it denies or dismisses as a step's subject, and a step that only needs its cards cleared interrupts and answers nothing. It checks the following:
  - a permission card docked above the reply box, not in the history, with its one-line row there;
  - focus on the card neither opening the box nor moving the card;
  - Allow, and Deny with a reason, each clearing the card, with the answer reaching the turn;
  - answering keeping an open box's draft;
  - two requests stacked oldest first, then cleared by an interrupt;
  - a question card answering only once a choice is made;
  - copying a question as it was asked, from two controls shown on hover: the Claude question as markdown, its choices a list with each label in bold and its description, and as plain text, the same lines with no markup, each equal to what the card shows, and copying answering nothing; a typed form copying its message, fields and choices; a pi dialog copying as its card shows it; and no copy control on an approval card or its row;
  - a request answered on another page refused on a page still showing it, its card keeping the reason with no answer live until a state read takes it off, and refused by the API;
  - an MCP approval from the fake Codex, allowed for the session or denied;
  - a typed form needing its required field;
  - Interrupt aborting a pending card, with a late answer refused;
  - a question the fake Codex asks in its message, while its turn waits:
    - its card steering the answer into that turn, once, and the question answered;
    - a steer written that Codex never replies to, the fake exiting on it (`askq lose`): with the page's state reads held, the card keeps the `harness_failed` reason with Answer disabled; released, the card closes, and the question's row says "Codex did not confirm whether it received your answer", after a reload too. One steer reaches the fake, by its log, one `unconfirmed` resolution is recorded, and a second answer is refused as `not_pending` and sends nothing. The deadline that ends a steer with no reply is a minute, which the adapter's tests shorten; this suite loses the connection instead;
  - the allow keys:
    - Ctrl+Enter answering the oldest approval from the empty reply box, then the next from the page itself, one per press, the Allow that answers naming its key in its title and Deny none;
    - nothing from another field, with a draft in the box, on a repeating key, on a request docked under the press, or with a dialog open;
    - neither key on a question or on a pi dialog;
    - Ctrl+Shift+Enter allowing a Codex MCP tool for the session, and doing nothing on a Claude approval, which offers no such allow;
  - a docked request held while the page is stale, after its stream is dropped and before mega's state is read again: its answers disabled, saying why, and Ctrl+Enter answering nothing; answerable, and answered, once the page has caught up. The drop closes only the page's end of the stream (`reconnectable` in `lib/mega.mjs`), so the service keeps the request pending. It saves the held card as `shots/request-held.png`;
  - pi, on the fake pi:
    - its extension's gate docked as a "Question from a pi extension", with Dismiss and no answer of one's own or allow for the session, and answered;
    - Dismiss reaching pi as its cancel;
    - an input dialog's text and an editor dialog's several prefilled lines;
    - a dialog that expires, its row saying so;
    - an interrupt waiting on a dialog, saying so, until the dialog is dismissed. Meanwhile a chosen answer, the gate's own Block after the request is checked to be the gate, is refused as `conflict` with the request still pending, and the card holds Answer, saying why, with Dismiss still live;
    - a release with a dialog pending, whose dialog warns that pi is ended and the gated command does not run, leaving the dialog's row "never answered". The release dialog is a confirmation: it says Release stops the runtime and the next prompt or Start brings the conversation back on the same session, with no terminal command and no copy control.

  It saves the pi dialog and the release warning as `shots/pi-{dialog,release-warning}.png`, the closed question's history as `shots/question-unconfirmed.png`, the question card with its copy controls as `shots/question-copy.png`, and the approval the keys answer, with its Allow's title written under it by the check, since the browser draws a title outside the page, as `shots/approval-key.png`.
- **`search.mjs`** (126 steps): Search, on a standalone mega and at central, and a project put away and taken up again. It checks the following:
  - Tab from the palette toggle goes straight to Search in the expanded panel.
  - opened from the rail over an unsent draft and a side filter, both there on the way back; its button drawn as selected; the cursor in its field;
  - words found in part, in another case, across a name and a path; nothing found, the field cleared, a workspace with no project, and no widening for any of them;
  - the result reached and opened by the keyboard alone, with nothing asked of the project and no unread conversation read;
  - Back on the result opened, or in the field once a rename has taken it out of the results; typing adding no step; two searches at one address, each with its own text, scope and result; a reload;
  - Ctrl+Shift+Space from the reply box and again in Search, and not behind a dialog, with Alt or Meta, or while text is composed; Ctrl+Space left to the reply box;
  - a result outside the workspace opened in a new tab, and in this one in the same document, joining and starring nothing;
  - no project listed while the workspace resolves, nor in one that is gone;
  - a long path at two widths;
  - a project suspended from its page, in several tabs: refused while a request waits, with nothing stopped; then asked once, saying so and holding the button while it is on its way, also when the page is left and come back to; then its page, and the panel, the rail, the filter, Needs you, the next-waiting key, the switcher and the tab's title without it;
  - a second tab's conversation turned to history at the passage being read, with its draft; its menu; a launch and an adoption left open, holding what was typed and asking nothing; the switcher skipping its conversation and restoring one in an active project;
  - mega started again with the directory gone: a workspace with no active project, whose link opens Search on the suspended ones; All, Active and Suspended, kept through an edit, a change of scope and the trip to a result and back; the page with no alarm; history from the page and from an old link; Resume refused, naming the path; and the project still suspended once the directory is back;
  - resumed by hand: nothing left open going back to work, its approved activation not run once, its star, workspace, unread output and archive as they were, and one prompt reaching the original session once. Another project, whose directory never leaves, goes the same way, and a history left open says when its agent is waiting, the request coming with the controls once opened;
  - at central, one production on two machines at one path: the workspace's copy alone, then both, told apart; the other opened and returned to with a reply in Music unsent; a machine out of reach, and one that has yet to report after a restart;
  - the production suspended at `fortyfive`'s own page and resumed at central's, each seeing the other; an answer lost before and after it reached the machine; the machine out of reach; and `twentytwo`, with the copy at the same path, asked nothing.

  It runs a central, its front end and two machines on the four ports above the suite's own. It saves `shots/{search,search-dark,search-rail,search-narrow,search-none,central,central-dark,last-known,unreported}.png`, `shots/{suspend-refused,resume-refused,no-active,suspended-launch,suspended-conversation,resumed-conversation,central-suspended,central-lost}.png`, `shots/suspended-project{,-dark,-narrow,-narrow-dark}.png`, `shots/search-suspended{,-dark,-narrow}.png` and `shots/suspended-history{,-dark,-narrow}.png`.
- **`shutdown.mjs`** (66 steps): the shutdown gate. Its service runs in `Asia/Kolkata` and its pages in UTC. It checks the following:
  - arming from the rail, which replaces the arm control with the gate badge, and arming from the expanded footer. The banner names what it waits for by count and by name, and marks the operator's request;
  - a second page seeing it;
  - new work refused with the reason, on the page and by the API;
  - a blocker's name opening it;
  - Shut down neither offered nor accepted before idle;
  - cancelling lifting it on both pages;
  - at idle, Shut down offered, the title saying so and one notification, each carrying the mega's name;
  - Shut down ending the service with status 0;
  - the page that asked, on a stopped conversation with a native session, so that Send and Start are both shown. With the service's acceptance given and its last word, `shutdown_finished`, held with the close after it, the banner says "Shutting down" and both disabled controls say mega is shutting down. The last word is then delivered with the close still held. The page counts the frame as it handles it, and the banner and both controls still say the shutdown is under way. The footer shows no shutdown glyph. Once the close is delivered, the banner, both controls and both footers say mega was shut down. In the other order, the acceptance is held until the last word has arrived and the stream has closed. Meanwhile the page claims no shutdown of its own. Once the acceptance arrives, the page says the shutdown finished. Against the page before this step, the controls say it finished while it is still under way, and the late acceptance reads as lost contact;
  - the page that asked saying when, in the service's zone, while the other shows only what it last knew;
  - the other page, its state reads given the refusal a closed service answers in the moment before it stops, `unavailable`, showing the shutdown it last read and no read error;
  - the exact glyph, accessible name and tooltip in both footers for confirmed shutdown, loss of contact before confirmation, and the other page's ordinary reconnect. The expanded footer keeps the mega's name in view, saved after confirmed shutdown as `shots/foot-shut-down.png`;
  - with that status, the footer's three rows, each centred, the controls, the status and the name, and the version, at the default width and at the panel's 200px, saved as `shots/foot-shut-down-narrow.png`;
  - the asking page, back in touch before its first state read of the new service has landed, which the check holds, not reporting the old shutdown as under way, with Send and Start saying it is reading mega's state; and, the new service armed from elsewhere before that read lands, showing the gate armed afresh, never the old shutdown;
  - a shutdown whose last word is dropped. A new service then starts, and the asking page's first read of it is held. That service is shut down from elsewhere, and its own last word is given to the page. The banner still says contact was lost, Send and Start say it is not known whether mega shut down, and both footers show the crossed link. The page recovers when the read is let go and mega starts again. Against the page before this step, the new service's last word reads as the page's own shutdown finishing;
  - both pages showing the last-known bar with “Unreachable, retrying” while the service is down, with Send held, and both clearing the bar when they catch up.

- **`side.mjs`** (316 steps): the side panel and the rail. The rail's rings and the working mark are checked by `rail.mjs`, and the tree by working context by `tree.mjs`. Its mega is named `side-check` in its config, which names `review` as a fourth type. It checks the following:
  - projects sorted by name ignoring case, the id breaking a tie, and starred first in their own group;
  - project rows bolder than their conversations;
  - folds: a starred project unfolded and any other folded until the operator chooses; his choice kept for the tab across a reload and outlasting a star or an unstar; navigation by the needs-you list or Ctrl+/ unfolding without recording a choice; fold choices kept in `localStorage` before workspaces not read; a folded project keeping its rollup mark;
  - stars set by the toggle on a project's page, and none in the tree, in either group or under the pointer; the toggle pressed and released with the star; a second page's tree and rail following a star and an unstar from the stream alone; a refused star said on the page, the toggle and the groups keeping the confirmed state, and cleared by the next star saved;
  - the panel's width within 200 to 480, kept across a reload;
  - shortcuts: Ctrl+/ from the page and from the reply box, no bare n, Ctrl+' collapsing and expanding from either, typing nothing, the titles naming them, and the "Needs you" heading carrying no hint now, only its count;
  - the rail: with no project starred, a ring for every project, unread output in an unopened conversation updating its ring and the count, which stays a request's colour beside two requests; with two starred, the count, two requests in a request's colour, titled with what pressing it does, a ring for each starred project in tree order and none for the rest, the working segment, its width, kept across a reload, and a ring's pop-out opening its project's page from its heading with the panel left collapsed;
  - a missing checkout's mark in the tree and, starred, the same glyph on its ring on the rail with the reason in its title, lifting when it is back;
  - project removal refused while a runtime lives and naming it, then deleting the project's logs;
  - the build: `GET /api/version` naming this page's interface, the footer's version and its panel, with each harness's tested range and the version found (the fake Codex's inside its range, the stand-in Claude Code's unknown and said so, in the notice colour), and when the newest configuration snapshot was taken and where the snapshots are, with nothing of what one holds, the rail's control, and a page older than the service saying so where the connection status is and in the version panel, without reloading;
  - the plan limits, with the fakes' made-up figures:
    - the foot's item opening a pop-out with a section for Claude Code and for Codex and none for pi, each saying no report has come since mega started;
    - no modal dialog, taking focus, its item saying it is open, and Escape closing it and giving focus back;
    - a Claude conversation's report: its weekly window, how full, when it resets and when it was reported, while Codex still has none;
    - beside a figure, a bar filled by the share used, 41%, hidden from assistive technology;
    - under it, the share of the week elapsed and the figure's gap from it, `57% elapsed · 16 points under pace`, the time left at the right, and a mark across the bar at 57%;
    - a Codex conversation's push showing in the open pop-out, its bar 12% filled, with its pace from the length Codex gives;
    - another Claude conversation's newer figure held in its place, its bar following it while the pop-out is open;
    - a reported 0% as an empty track, not no bar;
    - a window past its reset saying when it reset and that nothing has come since, not its old figure, with no bar, pace or time left;
    - a report with no figure, with the status Claude gives, no bar, and the time left with nothing to compare;
    - a press outside closing it; from the rail, opening beside the rail; its close control;
    - the pop-out saved as `shots/plan-limits.png`;
    - pace through the worked example on `docs/future/roadmap/plan-limits-pace.md`, from the fake Claude's `limits pace` report, on a page whose clock the suite sets: a five-hour window 60% used at noon, resetting at 3 PM, with the fill at 60% throughout; at noon `40% elapsed · 20 points over pace` and `3h left`, at 1 PM `on pace`, at 2 PM `20 points under pace`, the mark following; a gap of one as a point; half a minute before the reset `1m left` and the mark at the end; at the reset the old figure gone; at the window's start `0% elapsed`, and a minute before it the time left with nothing to compare; beside it, a window of no known length with its time left and no pace, and one with no reset keeping the line it had. Saved as `shots/plan-limits-pace.png`;
  - the keyboard shortcuts:
    - an item beside the plan limits on the rail and in the footer;
    - both at the rail's foot, above the build and the connection, apart from the rings;
    - from the rail, opening beside it and inside the window, and Escape giving focus back to its rail item;
    - from the footer, its entries read in full, grouped as Anywhere, In the side panel, While writing and Approvals, with the approvals' condition, Ctrl+\` and Ctrl+| among them, each key in its box;
    - no modal dialog, taking focus, its item saying it is open, and Escape closing it and giving focus back;
    - saved as `shots/shortcuts.png`;
  - the order of conversations in a project:
    - a row dragged past a sibling, the row moving marked and a line where it will land, saved as `shots/reorder-drop.png`;
    - the new order in the tree, in the state read, on the project page, and in a second browser's project page and tree from the stream alone;
    - the selection kept through the drop, and another project's rows unmoved;
    - Escape abandoning a drag, moving and opening nothing, and a click still opening a row;
    - a row taken out into the main pane and released level with a sibling: the line gone, no move request sent, the order kept;
    - a row held while the projects, in a short window, scroll a row under the still pointer: the line moving to the sibling now under it, gone while the pointer is below the projects' region over a row hidden there, and on the shown part of a row cut off at the region's edge where its line would be hidden, and the release landing where it says;
    - a move the service refuses, sent naming a sibling in another project, said above the projects with the confirmed order kept;
    - the needs-you list keeping its order through a move;
    - after the restart at the end, the moved project in its moved order, not the order it was made in, in the tree and the state read, and the other in its own;
  - the live dot, a harness running between turns:
    - an idle conversation with its runtime running, titled "Harness running, idle", beside a released one with the grey dot, and the project's dot in the live colour, saved as `shots/live-idle.png`;
    - unread output still winning on the row and the project;
    - the project's dot folded, and, starred, a live segment on its ring on the rail;
    - on a disconnected page, dimmed and titled as last known;
    - the background badge beside an unread conversation in both the tree and the needs-you list, dimmed with its title and accessible name saying "Last known" on disconnect, and current again on reconnect;
    - the Release dialog, opened on the jobs conversation once its read has landed and the page has disconnected, showing one shared last-known notice at its head with Release still pressable, saved as `shots/release-stale.png`, and the notice gone once the page catches up with the dialog open, the jobs still listed. `shots/stale-release-dialog.png` shows the last-known bar above the dialog, dimmed by its backdrop;
    - Register, Adopt and New conversation each showing one notice at the head of the dialog when opened while stale;
    - released, the row and the project back to grey;
  - the layout, at 420px tall with ten more conversations waiting in a new project:
    - the heading counting what waits, "Needs you (11)";
    - the panel not scrolling, the needs-you heading, the projects' heading and the footer in view, the footer at the foot, and the projects scrolling between them, with nothing that stays moving when they do;
    - the needs-you list no taller than a third of the panel, scrolling within itself;
    - Ctrl+/ walking the list to a row out of view, bringing it into view there and its row in the tree into view among the projects;
    - a project the operator folded since the last selection in it opening again when Ctrl+/ moves to another of its conversations, that row in view, and the folded choice kept;
    - saved as `shots/side-layout.png`, and in a fresh browser in each palette as `shots/side-layout-{light,dark}.png`;
    - once every request is denied and every conversation read, the heading reading "Needs you" with no count;
  - archive, on a project of three conversations at rest, the middle one unread:
    - before it, a second browser showing it in the tree and in the needs-you list with its count, and a third, collapsed to the rail with the project starred, counting it and marking its ring unread;
    - archived through the service, gone from the second browser's tree and needs-you list, whose heading loses its count, and from the rail's count, in unread's colour while that is all it counts and at zero a quiet label, not a control, and its project's ring, from the stream alone, with `archived_at` on the state read and no attention;
    - the project's page listing it under "Archived" below the active ones, closed and counted until opened, with its harness and when, titled with the full time, saved as `shots/archived-project.png`;
    - Re-activate on its row bringing it back to its place in the tree, unread, and the rail counting it again;
  - types and working contexts, in a project of their own:
    - the launch dialog's toggles, the config's types in order, each with its glyph, and `review` with its first letter;
    - the contexts the project's conversations hold offered under the input, one pressed becoming a chip and leaving the row, and back when the chip is taken off;
    - Enter in the empty input doing nothing, and Enter after a name adding it as a chip, with the dialog still open;
    - the name's placeholder "Optional"; a launch with no name storing none and called by its context, with its type, and a context typed and never entered taken at launch, saved as `shots/types-launch.png`;
    - that unnamed launch called by its context in the needs-you list, after a turn ends with the page elsewhere, and in its header, with no context after the title, which says its one, and its change dialog showing its name empty;
    - a conversation with types and no context called by its types in words, "design · planning";
    - at 200px: two unnamed implementers, each its glyph under its own context's heading; a conversation holding two contexts and a name under both, by its name, and one on one context under that; `review` as its letter; the row with types and no context its glyphs under no heading; and every row's mark, types and some of its name in the panel, saved as `shots/types-rows-200.png`; and each type glyph's centre within a pixel of its name's, at 200px and at 280px;
    - the header and the archived list calling a conversation by its first context and then its name, with the same glyphs and the contexts after the first, and the project's page listing it as the tree does, under each of its contexts by its name, saved as `shots/types-project.png`;
    - the change dialog opening on the contexts held, Enter in it saving nothing, and a type taken off and a context added, seen in a second browser from the stream alone: the one added gone first and the conversation called by it, the name unchanged;
    - that conversation's name emptied: its header calling it by its first context alone, with every context after the first, and the second browser's tree and project page holding it as its glyphs under each of its three;
    - on the unnamed implementer, a second context added, going first, the second browser's header called by it from the stream alone; then the other made first again: the first chip with no control to make it first and its title saying what being first means, Save waiting until the order alone changes, the second browser's header following from the stream alone, showing the second context after the title and not the first, and its tree holding the conversation under both, saved as `shots/unnamed-second-browser.png`;
    - a registry seeded with a label, `combined`, read as that one type and shown by its letter, not offered by the launch dialog, offered chosen in its change dialog, and gone from the registry once taken off;
    - in a 360px window, the launch dialog at its narrowest, with a long context's chip keeping both its controls inside the dialog and in reach, saved as `shots/contexts-narrow.png`; each context added going first; the second made first, the first gaining the control; and a launch with no name called by the context made first;
  - the filter, in four projects of its own, one with no conversations, the first unfolded and the others folded, with one conversation waiting:
    - off at first, its box's title naming what it matches, with no environment, and Ctrl+\`, and a toggle for each of the config's types, its glyph, and `review` by its letter;
    - a working context typed: its conversations shown, a folded project with a match showing it, its fold control waiting and no fold recorded, the projects with none gone, the hidden waiting conversation's project still marked for it, and the clear control there, saved as `shots/filter.png`;
    - two words, one in a working context and one in the name; a word in another case, and one matching a type by its name;
    - a project's name alone, showing every conversation in it; with a second word, only the conversation holding both; a project with no conversations found by its name, with no line saying nothing matches; the mega's own name finding nothing, since a standalone page names no environment; and a project's name with a type pressed, keeping only its conversations of that type and no project without one;
    - a type pressed alone, two pressed, and a type pressed with a word typed; `review` pressed by its letter;
    - nothing matching: the line and the clear control; then cleared, every project back with the fold it had, the box empty and no type pressed;
    - the needs-you list and its count unchanged throughout;
    - no drag while it is on, and a drag again once cleared;
    - a reload keeping what was typed and pressed, a pressed type the config does not name dropped, and a second tab in the same browser starting with none;
    - in a short window, the hidden waiting conversation opened from the needs-you list, open with no row, staying open as the filter changes, and once cleared, the panel not scrolling back to its row; against a page that keeps looking for that row, it fails;
    - Ctrl+\` from the reply box, putting the cursor in the box with what it holds selected and typing nothing; Escape there clearing it and leaving the box; from the rail, opening the panel on the box; and nothing with a dialog open;
    - at 200px, the box, its clear control and every toggle inside the panel and pressable, the toggles wrapped beneath, saved as `shots/filter-200.png`;
  - the palette:
    - a fresh browser in each system palette following it, with the live and the grey dot told apart in it, saved as `shots/live-idle-{light,dark}.png`;
    - in each palette, the footer's connection glyph in the muted tone, saved as `shots/foot-live-{light,dark}.png`, a limit's bar the accent on a track in the line colour, its mark for the share elapsed in the text colour edged in the page's, saved as `shots/plan-limits-{light,dark}.png`, and the keyboard shortcuts, saved as `shots/shortcuts-{light,dark}.png`;
    - the footer's toggle titled with the palette it switches to, switching the page and its native controls, kept in the browser, and holding over the system's after a reload;
    - in each palette: the colour for waiting, magenta, apart from the notices' yellow, which is unchanged; the fold control, a filter toggle and its glyph and the left-off arrow in the icons' tone, neither the muted grey nor the text; the page's star in it too, released and pressed, with the tree and a project's page saved as `shots/star-unstarred-{light,dark}.png` and `shots/star-starred-{light,dark}.png`; and the projects' scroll bar at the panel's right edge, thin, on no track;
    - in each palette: the panel's controls flat at rest, with the arrow for a pointer, a wash under it, and a type pressed told from one that is not; the filter's box 24px tall; and a drag across the tree, or a double click on a heading, selecting no text, where what is typed in the filter selects;
    - the light palette's signals against its panel at least as strong as the dark's: the selected row, the muted grey, borders, the idle dot, the icons, and the panel against the page; the live green at 5.56 and the waiting magenta at 3.97, the two named exceptions;
    - at the panel's 200px, every footer control, the keyboard shortcuts among them, inside the panel and pressable, the collapse control last in its row, the footer three rows, each centred, there and at 280px, the toggle working both ways, and the shortcut reference opening inside the window, saved as `shots/foot-narrow.png`;
  - the exact 16px glyph, tone, accessible name and tooltip in both footers for Connecting, Live, Catching up, Unreachable, Read failed and a newer build. A held first read and a held reconnect read keep their own state until mega's state is current. The tooltip includes the mega's name when known, the service address and available waits and retry details;
  - the last-known bar absent before the first read, while live and through a quick reconnect. During a held reconnect the bar announces one statement and says “Catching up”, then disappears once the state read lands. With the stream connected and the state read failing, the bar says “Read failed, retrying”;
  - after a reconnect, a change announced while the read is held: once that read lands with another queued behind it, still "Catching up", not Live;
  - where the operator left off among a project's conversations with no working context, in two new projects (within working contexts it is `tree.mjs`'s):
    - none on a project's only conversation, though it was instructed; with a second, the glyph on the conversation last instructed in each, one per project, after its name;
    - moved by a prompt to another conversation in the same project, and not by that project's agent waking on its own, nor by an approval denied;
    - moved by a question answered, to the conversation that asked, at the time of the answer's line;
    - its title and accessible name naming its group and saying when, in the service's zone;
    - none on the project's page, its list rendered, while the project's tree row has one; and none on the rail;
    - passed to the next most recently instructed conversation when its own is removed;
    - the project's rows with the marker saved as `shots/last-instructed.png`;
  - the mega's name, `side-check`, as the config sets it: on `GET /api/version` with where it came from, in the tab title, in the footer beside the connection status, in the version panel, and in the rail's title;
  - then, restarted with no name in the config, the machine's hostname in the same places. These steps compare it without printing it, and nothing is saved after them.
- **`stopping.mjs`** (73 steps): one machine shut down from central's page. Central, its front end and two machines, `fortyfive` and `twentytwo`, run as in `commands`, on the four ports above the suite's own. `fortyfive` holds `inside`, in central's workspace `hq`, and `outside`, in none. `twentytwo` holds `other`, in `hq` too, and the tab is on `hq`. A reply to the shutdown is held, lost or let through in the page's routing. It takes about a minute. It checks:
  - each machine's page offering its own shutdown, named for it;
  - arming `fortyfive` with its view. Its gate counts what it waits for on `fortyfive` alone, names the request in `hq` and counts the turn outside it, while `twentytwo` is not held. The grid says the same in a line, by count alone, and its link opens the page on the same shutdown;
  - `fortyfive`'s own page showing the gate armed from central;
  - new work on `fortyfive` waiting with its reason naming it, in `hq` and in a tab on all projects, Ctrl+Enter sending nothing and keeping the draft, while `twentytwo` offers New conversation and answers a prompt;
  - cancelling on `fortyfive`'s own page and arming there, each shown on central's, and cancelling from central, shown on the machine's;
  - at idle, Shut down offered and one notification naming `fortyfive`, with the tab's title unchanged. Cancelled and armed again on the machine while the page's state reads are held, it is announced again;
  - a confirmation held in the page's routing while the gate is cancelled and armed again on the machine, carrying the `armed_at` it was confirmed under and the view, refused by `fortyfive`, which goes on running live with its new gate on offer;
  - a 204 in place of central's 200, shown as not known. The first state read after it fails and the next is held, and it stays so until a read lands with `fortyfive` live. The same arming, idle again, is not announced again;
  - an answer lost on its way to the page after central had it, shown as not known, and new work on `fortyfive` waiting, saying so. `fortyfive` stops with status 0, is offline, and once started again is live with the note gone and `inside` still in `hq`;
  - central's answer held from the page until `fortyfive` shows offline, the page still saying its shutdown is asked. `twentytwo` answers through central meanwhile, and once the answer comes the page says `fortyfive` was shut down;
  - central stopped while `fortyfive` is down, with `twentytwo` working on its own page, and both machines live once central and `fortyfive` start again, the note gone and `inside` in `hq` on the tab with new work offered;
  - `fortyfive` stopped and live again before central's answer reaches the page. With the page's state reads held, the answer alone clears the note, and new work is offered.

  It saves `shots/{armed,armed-grid,idle,refused,unknown,asking,shut-down}.png`.
- **`standalone.mjs`** (21 steps): a machine going back to standalone after central. A central and its front end on the two ports above the suite's own, and one machine, `fortyfive`, on the third. It checks:
  - `fortyfive` with projects, a workspace, a star, two conversations and their reading positions, enrolled while it is stopped and live at central;
  - one prompt sent from central to one conversation, the only action taken;
  - `fortyfive` revoked at central, hearing so, its own page working on;
  - `fortyfive` started again without its enrollment file, dialing nothing, its own page showing both projects and the work from central;
  - its projects, workspaces and stars as before. The untouched conversation's reading position and history are as before, with only its release at the machine's stops after them. The worked one's history is as before, with only that prompt's turn after it.
- **`switcher.mjs`** (65 steps): the conversation switcher on the rail, a ring's pop-out. Four starred projects: `mega`, five conversations, one on two contexts and one at rest; `ranger`, twelve over three contexts and none, with background work, an error, a row of glyphs alone and two at rest; `grimoire`, two; and `quiet`, none. It checks the following:
  - hovering a ring opens nothing; pressing it opens the pop-out, named for its project, beside the rail with its heading level with the ring, the ring keeping its title and accessible name, and the selection, a draft in the reply box and the collapsed panel left as they were;
  - its rows against a grouping the suite works out from the state read: those with no working context, then each context in the order the project's conversations first name it, those at rest included, both of the busier project's marked idle with no harness running; the Guide beside a context's rows; a row of glyphs alone titled with its types;
  - the heading, the project's name, a link to the project's page, which it opens with the panel collapsed;
  - a press outside, the same ring, the close button and Escape each closing it, Escape giving the focus back to the ring, with the selection and draft untouched; another ring switching projects in one press, one pop-out open;
  - the last-instructed arrow in each group, including the pair without a context and a shared conversation marked under only one of its two headings. A row hidden by the tree filter keeps its arrow in the pop-out.
  - each row's highlight 10px from either inside edge, in each palette and, at 420px tall, scrolling, its scroll bar at the edge;
  - the current conversation highlighted; a conversation on two contexts with a row under each, either opening it and closing the pop-out;
  - the selection's fill on the ring of the project the page is in, and `aria-current` with it, in each palette with a conversation open: that ring alone, the same with its own pop-out open, and both rings with another project's open. On a project's own page, an empty one's too, and with the keys on the ring; no ring filled with neither open, or with an archived conversation open;
  - a ring of two as left and right, the first on the left;
  - an empty project's pop-out with its link and "No active conversations";
  - the keys: Enter on a ring opening it, Tab reaching the link, New conversation, the close button and the rows, one stop at the current conversation, Down and End moving between rows, and Enter opening one with the cursor in its reply box;
  - a conversation the expanded panel's filter hides, opened from the pop-out with the panel collapsed;
  - at 420px tall, the busier project's pop-out inside the window, its rows scrolling under the heading to the last;
  - New conversation, the `add_comment` glyph alone between the heading and Close, in each palette and in an empty project's pop-out too: it closes the pop-out and opens the launch dialog, the project named under its heading and the cursor in the opening prompt, with the panel collapsed; Cancel leaving the conversation and its draft; a launch from the empty project opening the new conversation there; a missing checkout holding it disabled, with the reason as its name that the project page's New conversation and Adopt carry;
  - output that arrives behind an open pop-out not read while it is open. When the pop-out closes with the conversation still open, the read it held is posted. When a row leaves for another conversation, the one left keeps its output unread, though the pop-out closes before the page hears the new address.

  It saves, in each palette, the five-conversation project as `shots/switcher-*.png`, the busier one as `shots/switcher-busy-*.png`, the empty one as `shots/switcher-empty-*.png` and the launch dialog opened from it as `shots/switcher-launch-*.png`, the rail alone with the open project's ring filled as `shots/switcher-rail-*.png`, and the busier one on the short window as `shots/switcher-short.png`.
- **`tree.mjs`** (77 steps): the side tree, project, working context and conversation, for an eye to judge as well as to check. Its own suite, so its screenshots can be made again in seconds. Three projects, two of them starred, and a fourth for where the operator left off. It checks the following:
  - under a project, its conversations with no working context first, then a heading for each context in the order the project's conversations first name them, with those that hold it beneath, all in the project's order;
  - a row with a type and a name, one with types alone, its title saying them, and one with neither, saying its harness;
  - every row 24px tall, whatever it holds, and a heading no taller;
  - a type with no glyph as its letter in a thin box, in the filter's toggle and on a row;
  - a conversation on two contexts as a row under each, selected in both with its mark in both, and in a short window, opened on a link, the first of them brought into view;
  - a heading that is no control, a press on it doing nothing;
  - the filter: a conversation on two contexts found by either, shown under that one alone; found by its name, a type typed or pressed, or its project, shown under both; and found by a context and its name together, or by a context with a type pressed, shown under that context alone;
  - two unnamed conversations waiting on one context told apart by their glyphs in the needs-you list; at 200px, a title there cut short only once its project's name has given way, the row's own title saying both, and at 280px both whole where there is room;
  - at 200px, every heading and row inside the panel;
  - where the operator left off, within working contexts, in a project with two contexts sharing a conversation, two conversations with none, a context held by one, and a context held by two adopted conversations that have instructed nothing:
    - the shared conversation prompted, carrying the arrow under both its headings, the unheaded pair its own, and the group of one and the untouched group none;
    - then a conversation on one of the two contexts prompted, the arrow moving under that heading alone; then one with no context, moving the unheaded pair's alone;
    - each arrow's title and accessible name naming its group and saying when, in the service's zone;
    - a filter hiding the row with the arrow passing it to no other; one keeping the unheaded winner as the only row shown in its group, where an arrow reckoned from the rows shown would be gone, keeping its arrow; and every arrow back where it was once the filter is cleared;
  - the keys: Tab stopping at the needs-you list once and at the tree once, on the selected row, and leaving from any row; Down over every row across three projects and back with Up, a heading never a stop; Home and End; Right and Left going into a project and out of it, unfolding and folding; nothing with a modifier held; under the filter, over what it shows, folding nothing; the needs-you list the same way; none of it opening anything or posting a read; and Enter and Space opening the row, typing nothing into the reply box;
  - a row dragged into another list, from a heading's or from the rows with none, landing nowhere and sending nothing; one dragged within a heading's list drawn there alone, moving the conversation in its project, and the headings following the order it leaves;
  - the combined glyphs, in a starred project of their own: design with planning one brain and all three one Godzilla, in either order, each named by every type in it; any other set, a type of the operator's own among them, a glyph each; the filter's toggles and the change dialog's still each type alone, a pressed type matching whatever the glyph; and implementation added in the dialog turning the brain into Godzilla. The Guide beside each heading's rows is checked by `project.mjs`.

  It saves the panel as `shots/tree-{light,dark}-{280,200}.png` and filtered by a working context as `shots/tree-filter-{light,dark}.png`. `shots/tree-keys-{light,dark}.png` has the keys on a row that is not the selected one, `shots/tree-controls-{light,dark}-{280,200}.png` a type pressed and the pointer over Register, `shots/tree-rail-{light,dark}.png` the rail, `shots/tree-empty-{light,dark}.png` the panel with no project yet, and `shots/tree-left-off.png` the fourth project's arrows.
- **`upgrade.mjs`** (47 steps): upgrading central or a machine first, each keeping its data. Both runs start on the build `MEGA_UPGRADE_FROM` names, by default the suite's own, with a machine enrolled, and move one side to the suite's build. A central, its front end and the machine use the three ports above the suite's own. Paired with itself, it tests the procedure, not two releases together. `AGENTS.md` says when to name an older release. It checks, in each direction:
  - central first: a reply streaming when central stops is finished on the machine while central is away. The new central has a run of its own, and the tab shows the reply once. Its Environments page, opened afresh, says how long the link has been up, and the machine's mega only where it reports that, and its state gives the machine's MCP profiles only where the machine does, with New conversation offering them then and launching as before otherwise. It says whether a project is suspended only where the machine does, and offers no Suspend for one on an older machine;
  - environment first: the machine restarted on the new build with its data, under the older central, its conversation as it was. Where the older central knows no MCP profiles, a launch from it asks for none, though the machine has a default and the project a preference, and a conversation that has one still starts with it. A project suspended at the machine, by its own API, takes no launch, prompt or Start from the older central, with nothing reaching the fake, and works again once resumed there;
  - the machine connecting again by itself with the enrollment it had;
  - a prompt from central that makes the fake ask, answered from Needs you. The fake Claude receives the prompt once and the answer once, counted in the receipts file it keeps beside it when a suite makes one, and the machine records each once, the request leaves the list and the reply shows once.

  It prints each build's version and digest, the protocol they shared and the result in each direction, for the day's journal.
- **`workspaces.mjs`** (163 steps): workspaces. Three named workspaces, `music`, `hq` and `demo`, over five projects: `atlas` in music and hq, starred only in music; `tune` in music alone; `memo` in hq alone; `stage` in demo alone; and `loose` in none. A conversation in tune and one in memo each wait on a request. It checks the following:
  - music: its two projects, atlas starred there, the switcher naming it, the needs-you list holding tune's conversation alone, with no line for memo's, which a 7px square in the colour for waiting at the switcher's layers glyph marks, 3px past its right and 2px above it, with the count in the switcher's title and accessible name, nothing selected by an address naming only the workspace, and the tab's title led by music, counting everything, with the gold mark;
  - the switcher, on the panel and beside the rail in each palette: all projects, then demo, hq and music by name, music checked, all projects, hq and music marked by a square in a request's colour, described "Needs you", demo not, the names and the squares' places each in one line, each row's highlight 10px from either inside edge, and Manage workspace and New workspace as two glyphs side by side and centred, each titled and named by its action; each choice a link to its workspace's address with nothing selected; Manage opening music's page and New the page that makes one, each closing the list; a Ctrl+press opening demo in a new tab with nothing selected, this tab left as it was; an ordinary press switching in place to hq and closing the list, the pane clearing though the open conversation is in atlas, which hq shares, since hq has shown nothing in the tab;
  - hq, which stars nothing: its projects with no starred group, the needs-you list holding memo's conversation and the switcher's square and count tune's; the rail ringing every project in it, its count and title hq's alone, with no "+N", and the square and count on the rail's switcher; music chosen from the rail's switcher, the rail staying collapsed, its one starred project ringed and its last conversation open again; Back and Forward following the address between them;
  - folds by workspace, in a tab of their own: atlas folded in music and unfolded in hq, the reverse of its stars, each recorded for its workspace and kept on return and after a reload with nothing selected; all projects at its own default, its choice its own, and a fresh tab starting from the stars with no choice; a link to a conversation in atlas revealing atlas only in the workspace it opens, recording nothing;
  - each workspace's last conversation, in the same tab, with atlas folded in music and hq: maps opened in music and recorded there; the first switch to hq clearing the pane, though atlas is in both; legend opened in hq with a draft, then atlas's page and hq's own page leaving legend recorded; switches reopening maps in music and legend in hq with its draft, atlas folded in each; a reload keeping the record; all projects opening nothing until odds is opened there, then reopening odds after music; legend reopened by a switch from the rail with the panel opened after, atlas still folded; and, with atlas taken out of hq, a switch to hq opening nothing though legend is still recorded. Against a page that reveals a reopened conversation's project, or a switch that carries the open conversation over, steps here fail;
  - Ctrl+| from the page, with the focus in the list, again to close with the focus back on the switcher, from the reply box typing nothing into the draft, from the rail beside it, and nothing with a dialog open;
  - Ctrl+/ walking only the workspace's list;
  - a conversation not in the destination leaving the pane on a switch, its new output left unread, and an address naming it in that workspace showing and reading nothing; in a fresh tab, the same address and then a switch to a workspace that holds it opening nothing, so it stays unread; in the tab that last showed it there, a switch back reopening it and reading it as usual;
  - a draft in hq kept while another tab opens demo and reloads, the pane clearing when this tab switches to demo, and the draft there again after Back;
  - demo's first paint: from the first mutation to settled, the panel and the rail drawing only demo's project, and the tab's title led by demo;
  - "Show activity outside this workspace" on for a new workspace, then off from another tab: the switcher's square and count gone in a second browser and the tab counting music alone; with the only request outside music, "nothing waiting.", the tab neither counting it nor gold, the rail's count 0 and neither switcher with a square or count; on again from the other tab, the rail's switcher with the square and count while its count and title stay music's, then the panel's, the tab counting and gold; and Ctrl+/ opening nothing;
  - an armed shutdown waiting on that request: music's banner counting it, naming nothing and saying one conversation waits in another workspace, the rail's gate saying the same, and hq's banner naming it;
  - which workspaces need the operator, in a tab on demo with its option off: no square while nothing waits; unread output in atlas marking music and hq, which share it, and all projects in unread's colour while the list stays open, the panel still showing demo alone, and a tab on hq, which shows activity outside it, holding that output as its own, its switcher with no square or count; read in another tab, the squares going with the list still open; a request in loose marking all projects alone, in a request's colour; and the closed switcher, on the panel and the rail, its title and name included, the needs-you list, the rail's count and the tab giving none of it away; without the shared room the list's steps fail;
  - the card's worked example on music's rail, each indicator coloured by what waits in its own scope: two unread in music and a request in hq give a blue 2, its title unchanged, a request's square on the switcher, on the rail and the panel, and the list marking all projects and hq for the request and music for output; the same in the dark palette, the count's figure at least 4.5 against it in both; a request in music turning the count, and, answered, the count blue again with the replies unread; only output outside turning the square blue; everything read leaving nothing marked; and a request in music alone, with nothing outside;
  - hq's management page: every project by name with its checkout, its members checked and starrable, "2 of 5"; a box joining loose at once with the rows in place and a second browser following; its star hq's alone; unchecked, loose leaving with its star;
  - all projects' page: every project, boxes fixed, no option and no delete, a star there the project's own;
  - Project settings: a box for each named workspace by name, joining and leaving at once, and the page's star the tab's workspace's;
  - registration on demo joining demo and all projects, as the dialog says, and on all projects joining none; and a workspace deleted from elsewhere while Register is open, the dialog still naming it and Register refused, said in the dialog, with nothing registered; against a dialog that follows the tab's workspace, it fails;
  - New workspace: a name taken in another case refused and said; one made while every state read fails, the coalesced follow-ups included, leaving the tab where it was with no form, never unavailable, and saying it was made and cannot be opened yet, then listed by the switcher once the page has caught up; against a page that opens it whatever the read, it fails; `blank` created, its page opened, the panel saying it has no projects, its page counting "0 of 7", the main column saying it has none yet, and the rail with no rings; deleted after asking, the deleting tab on all projects and a second tab on it unavailable, with no project;
  - a bookmark opening the renamed workspace after a rename, and after a delete "Workspace unavailable" with no project, conversation or waiting row, Choose a workspace opening the switcher with nothing checked and no Manage, and Register disabled, saying why; against an enabled Register, it fails;
  - a project taken out of demo by another browser while its conversation is open there: the conversation leaving the pane and its new output left unread;
  - at 200px, a long name given way on the switcher's line, both glyphs whole, and its list inside the window.

  It saves music's management page as `shots/workspace-manage-{light,dark}.png`, the panel, its switcher marked for memo's request outside music, as `shots/workspace-panel-{light,dark}.png`, the switcher open on it as `shots/workspace-switcher-{light,dark}.png`, the rail, its switcher marked the same, as `shots/workspace-rail-{light,dark}.png`, the switcher beside it as `shots/workspace-rail-switcher-{light,dark}.png`, the rail on music with two unread there and a request outside as `shots/workspace-rail-unread-{light,dark}.png`, the same with only output outside as `shots/workspace-rail-outside-unread.png`, and the switcher at 200px as `shots/workspace-200.png`.

Each suite also checks that the page raised no errors and fetched nothing off 127.0.0.1.

Run [the long project page check](design/suspend-project.mjs) by hand with `node checks/design/suspend-project.mjs` and the same `MEGA_CHECKS_DIR` and `MEGA_CHECK_BIN` as the browser suites. It presses Suspend at the foot of a 14-track album, first with a pending request and then with every agent idle. It measures whether the progress message, refusal and confirmed suspension are in view without a second scroll. The screenshots are in `suspend-project/shots/` under the scratch root.

`make checks` runs only the files directly in `checks/`. `ranger/embed.mjs` is the Ranger integration spike's check, run by hand against the builds `probes/ranger/build.sh` makes, as `probes/ranger/README.md` says; it needs the spike's patched builds.

`ranger/transport.mjs` (90 steps in Firefox, 89 in Chromium) is run by hand, `node checks/ranger/transport.mjs`, because it needs the real Ranger. It exports the sibling checkout's `HEAD` into scratch with that checkout's built `ui/dist` and builds it there. `RANGER_SRC` names another checkout, and `RANGER_BIN` names a built binary. It checks a project's Ranger namespace ([Ranger](../docs/current/mega.md#ranger)) on a machine's own page and through central. A central of its own runs with three machines enrolled. `fortyfive` and `twentytwo` run Ranger, each with a v2 project called `shared` in its own checkout. `fortyfive` also has a v1 board, the default in its Ranger's config, and later a broken checkout, and `twentytwo` has a slow one. `eleven` leaves Ranger off. `twentytwo` reaches central through a relay that can be cut. The suite's own mega enables Ranger with no binary. Playwright serves a disposable host page on each page's origin. The page imports Ranger's module from the project's namespace and mounts it, with a fetch that adds central's token and the view it was opened from to a change. It checks the following:
  - the installed module read locally and through central;
  - the convention read as Ranger answers it, 200 for v2 and Ranger's own 400 for v1, and a v1 search with its query;
  - board's project named under shared's namespace, the index, the standalone page and another project's file, refused by mega;
  - each machine's `shared` answering from its own checkout;
  - Ranger off, `ranger_disabled`, and Ranger not running, `ranger_unavailable` with its reason;
  - a broken checkout answering Ranger's failure beside a working one, and answering once repaired, with no restart;
  - a read held by a FIFO in one checkout while the other project on that machine answers;
  - for v2, locally and through central: the card's SVG on the overview, then the stage opened from the plan at `#/r/<id>/i/the-shared-card#stage-one` with its PNG, both images from the right checkout and running nothing; the SVG, an HTML file and an unknown file opened in a new tab downloading whole; Markdown opened directly shown as text; the stage text read through the host's fetch; a save changing only that machine's checkout; a save over an edit made elsewhere refused as Ranger's conflict with the draft open; a card dragged before another in the same lane, with the placement sent through the host to `/v2/order/place` and only that checkout's `order.yaml` changed, then dragged to another lane;
  - the v1 board through central: search, a card's SVG diagram, a drag, and a move over an edit made elsewhere refused as Ranger's conflict;
  - a move made at twentytwo whose answer the check replaces in the page with central's `outcome_unknown`, as central answers a lost one: made once, shown and never asked again. Central's own handling of a lost answer is in its Go tests;
  - `twentytwo` cut: a read refused as `environment_not_live` while `fortyfive` answers; the convention read showing Ranger's retry with neither convention open; once back, a save from the view before the break refused as stale with nothing sent, and saved from the live view; and the retry opening the shell;
  - `fortyfive`'s Ranger replaced by one that fails and restarted: a read refused with its reason, then started again and answering.

  `RANGER_TRANSPORT_FIREFOX` runs the pages in a Firefox build Playwright drives, installed into scratch as `probes/ranger/README.md` says. It saves `shots/{local-item,central-item,central-board,retry}.png`.

`ranger/pane.mjs` (149 steps in Chromium and in Firefox) is run by hand, `node checks/ranger/pane.mjs`, because it needs the real Ranger. It builds Ranger as `ranger/transport.mjs` does, or takes `RANGER_BIN`. `RANGER_BIN_B` names a second build, which Restart Ranger installs on `fortyfive`, and without it the same binary is restarted. It checks a project's Ranger in mega's own page, its navigator and main pane ([Ranger in the pane](../docs/current/mega.md#ranger-in-the-pane)), with the module loaded through the production transport. A central of its own runs with three machines. `fortyfive` and `twentytwo` run Ranger, each with a v2 project called `shared` of 42 items in its own checkout. `fortyfive` also has a v1 board and a checkout with no roadmap. `eleven` leaves Ranger off. `twentytwo` reaches central through a relay that can be cut. `twentytwo` has a conversation with a long history, and `fortyfive` one asking for an answer. Later the suite's own mega runs Ranger over a project of its own. It checks the following:
  - the state carrying each machine's own Ranger name beside central's qualified id, and none for `eleven`;
  - the binoculars on every project of a machine running Ranger, the one with no roadmap included, and none on `eleven`'s, with nothing asked of Ranger to draw the navigator;
  - the glyph opening `twentytwo`'s Ranger to fill the main column, at the project's address, with a heading naming the project and machine, everything asked under that project's namespace at central, and the tab's title mega's;
  - the heading set as a project page's title with the machine in the small mono, beginning 16px in with Ranger's controls and first lane, on v2 and on the board; the binoculars and "Ranger" muted at the right and no control; no line under it; its project link opening the project's page, and the glyph back; and in a 420px window the machine named whole on central, and a long name wrapping on the standalone page, with the binoculars still at the right;
  - the roadmap filter `lantern tag:beacon | subsystem tags` saved to `filters.yaml` in `twentytwo`'s checkout alone. Everything brings back all 42 cards. Choosing the saved filter puts the whole expression in mega's address under `?filter=`, shows the selection in brackets and leaves the field list on the line. The check counts 20 matches and reads the first card's subsystem and tags in that order;
  - an item from the results edited, in a shorter window so the item page and the editor both scroll, its history entry holding Ranger's way back;
  - Ctrl+/ from the editor opening `fortyfive`'s request, heard once, and the request answered; `twentytwo`'s pane hidden and mounted, reading nothing for 5 seconds;
  - the glyph back to the item's address with the edit, its cursor, the keys and both scroll positions, and reading again;
  - Save changing `twentytwo`'s item and not `fortyfive`'s of the same name, and returning to the same filtered roadmap with its address, bracketed selection, field list and 20 matches;
  - a save over an edit made elsewhere refused as Ranger's conflict, with the draft open and the other hand's bytes kept;
  - `fortyfive`'s `shared` in a pane of its own, from its own checkout, and `twentytwo`'s glyph returning to `twentytwo`'s place;
  - a reply half written in a conversation scrolled up, a visit to Ranger while more output arrives and stays unread, and Back to the draft at the same passage with "Newer activity below", still unread until the reader goes down; the same by way of another conversation, whose history replaces this one's, back at the passage with "Newer activity below" and nothing read on the way; and a conversation left at its newest output following it on return and read there;
  - Forward to Ranger, an item address opened, Back and Forward, a reload on it, an item link from Ranger as a mega address, and an item address opened in another tab, each on `twentytwo`;
  - Ranger in mega's light and dark palettes, background and text alike; Ctrl+' from inside Ranger folding the side panel, Ranger taking the wider pane with the heading still naming the project; and the binoculars in a ring's pop-out opening that project's Ranger, closing the pop-out with the rail left folded;
  - the v1 board through central, with an open card kept through a switch to a conversation and back;
  - an address for a Ranger on `eleven` saying it is not enabled and asking nothing, and a checkout with no roadmap showing Ranger's explanation and left as it was;
  - Restart Ranger on `fortyfive` with a broken binary, discarding `fortyfive`'s hidden panes; its Ranger saying why it is not running, with Retry, while the navigator and conversations work; and Retry opening it once started again;
  - `twentytwo` cut with an edit open: the pane saying it is out of reach and the heading marking the machine; once back, offering Resume, a save from the view before the break refused as stale with nothing reaching `twentytwo` and the draft open; Resume, nothing asked again on its own, and a save by hand reaching `twentytwo`;
  - in another tab, the first project read held until `twentytwo` is cut, then Ranger's retry, which opens the v2 shell once `twentytwo` is back;
  - Restart Ranger on `fortyfive` from its page, after which `fortyfive`'s binoculars mount its Ranger afresh from the replacement, while `twentytwo`'s edit stays open; and once more with the answer held and `fortyfive`'s pane open again before it comes, that pane alone mounted afresh once it does;
  - `twentytwo`'s project suspended from another tab, whose page says to save Ranger edits first: refused, an unsaved edit stays; done, the pane goes, shown or hidden, the address becomes the project's page and the file is unchanged. A Ranger bookmark opens that page. Resumed in the other tab, nothing is asked of Ranger through three of its polls, and the binoculars open it on what was saved;
  - the standalone mega's own page: the binoculars, no machine named, and a save reaching its checkout;
  - no page errors.

  `RANGER_PANE_FIREFOX` runs the pages in a Firefox build Playwright drives, installed into scratch as `probes/ranger/README.md` says. It saves `shots/{navigator,roadmap,filtered,edit-returned,item-light,item-dark,rail-dark,board,board-rail-dark,board-narrow,no-roadmap,not-running,cut,stale,suspended,standalone,narrow}.png`.

`install/rehearse.mjs` (17 steps) is run by hand, `MEGA_E2E_CLAUDE_FIXTURE=<checkout> node checks/install/rehearse.mjs`, because it needs push, the network and the operator's Claude login, and launches five one-word conversations in the fixture. It needs the checks' Playwright (`npm --prefix checks ci`, `make checks-browser`). It builds three archives with `ci/archive.sh` from a scratch clone of the working tree, moves the clone away, and installs each through `push vendor` and `push sync` with a private config, depot and install path. Mega runs with the operator's `HOME`, on scratch config, data, XDG directories and port. It checks:
  - each installed file against its archive, byte for byte;
  - a second build with another bridge and the same lockfile, delivered beside the running first one: `mega version` says the second, the version dialog and new Claude requests stay with the first, and a restart moves to the second's bridge with no npm;
  - a third with another Agent SDK pinned: `mega version` gives the setup remedy while the second still works, and once stopped, set up and started, Claude runs on the new SDK;
  - `make push` from the clone into the same depot.

The other surfaces' suites were lost with `/tmp` on 2026-11-12. Each is rebuilt by the first batch that changes its surface. The roadmap card `ui-test-runner` listed which lost checks covered which surface; it was retired in commit 32aaefe, and `git show 32aaefe^:docs/future/roadmap/ui-test-runner.md` reads it.

## Adding a suite

A suite is a file `checks/<name>.mjs`; the runner finds it by its name. It is its steps and nothing else. `lib/mega.mjs` does the rest:

```js
import { suite } from './lib/mega.mjs'

const t = await suite('example')
const P = await t.register('example', t.checkout('example'))
const C = (await t.launch(P.id, 'claude', 'echo\nhello')).id
await t.idle(C)

const page = await t.page()
await page.goto(`${t.url}/#/c/${C}`)
await t.until('the reply', async () => (await page.getByText('hello').count()) > 0)
t.check(true, 'the reply is shown')

await t.done()
```

`suite(name)` empties the suite's scratch directory and makes its directories, its config and its `HOME`, then starts the service and launches the browser. Its `HOME` has a `.profile` that puts the check's own `node` on `PATH`, since project environments resolve through a login shell from it. The operator's shell start-up files and Claude settings are never read. `suite(name, { bare: true })` sets up a newcomer's machine instead: no fakes and no Claude settings, a config naming no harness path so mega looks where its defaults say, and `node` with the fake npm, in a directory of their own, ahead of the system directories on mega's `PATH` and the project's. Its Claude bridge is the managed one, so a step that needs a working Claude runs `mega setup claude` on that data directory first. A bare suite can start no harness, real or fake. `suite(name, { tz })` runs the service in the zone `tz` names, with `TZ`, so a suite can give its pages another and check that times are the service's. `suite(name, { projectsRoot })` sets the register dialog's projects root, `projects_root`. `suite(name, { mcp })` gives the config MCP profiles, `{ profiles: { name: [server, ...] }, default }`, and `t.setMCP(next)` replaces them for the next start; a machine under a central takes the same `mcp`. `suite(name, { searchDirs })` names directories beyond the checkout for the `@` search, `path_search.directories`, `~` being the suite's scratch `HOME`. Every suite's mega is named `mega-check` in its config, or `{ megaName }`, so no machine's hostname lands in a screenshot or a step; `{ megaName: false }` leaves the name out, for a step about the default. It returns the following:

- `check(ok, what)` records a step. `must(ok, what)` records one the suite cannot go past: a suite checks with it, before any Allow, that the request is exactly the one the fake raised, so nothing unexpected is approved. `until(what, pred, ms)` waits on a condition, checking every 50 ms, and fails saying what it waited for.
- `api(method, path, body)`, `readState()`, `projectOf(id)` and `convOf(id)` read and call the service.
- `checkout(name, { git })` makes a scratch checkout. `register(name, path)` adds it as a project, with an override activation that points Claude at the suite's scratch settings, since mega's own environment does not reach the processes it starts. Pass `{ override: false }` for a project whose environment is under test.
- `launch(projectId, harness, prompt, extra)` starts a conversation, and `idle(id)` waits until its turn ends.
- `page({ width, height, colorScheme, init, timezoneId })` opens a page in its own context, in the zone `timezoneId` names when given. `shot(page, name)` saves a screenshot under `shots/`.
- `stop()` asks the service to stop and waits for it; `start()` starts it again on the same data. `stopped()` waits for a service a page shut down, and reports how it exited.
- `done()` adds the page-wide steps, closes everything, prints the summary the runner reads, and exits.

`footStatus(page)`, exported beside `suite`, reads the footer's connection status by the glyph’s accessible name in either layout. `checkFootStatus` compares the rendered SVG with the Material asset and checks the size, tone, accessible name and tooltip in each layout.

`reconnectable(page)`, exported beside `suite`, lets a step take a page's stream and state reads in hand, without stopping the service, so pending requests stay pending. Install it before the page loads. It returns:
- `drop()` closes the page's end of the stream, and holds the state reads after it.
- `hold()` holds the reads with the stream left as it is, for a stream that drops by itself, as when the service stops.
- `held()` counts the reads waiting.
- `releaseOne()` lets the oldest go, still holding those after it.
- `catchUp()` lets them all go, and every read after them.
- `dropFrames(test)` keeps the stream frames for which `test` is true from the page; `null` forwards them all again.
- `holdFrames(test)` keeps those frames back, and the service's close of their stream with them, so the page stays connected. `heldFrames()` counts them. `deliverFrames()` gives the page the frames and still holds the close. `deliver()` gives the page the frames, then the close, and holds nothing more.
- `given(test)` counts the frames for which `test` is true that the page has been given.
- `received()`, when `reconnectable(page, { watch })` names text, counts the frames holding it that the page itself has handled. A listener added before the page's own counts them.

The rules:

- Wait on conditions, never on delays. The one exception is a step that shows a key did nothing: nothing can be waited for, so it gives the page longer than the press needed to act (`settle` in `requests.mjs`) and then checks nothing changed. A step that cannot be made stable is reported, not left flaky.
- Allow, allow for the session, or choose an answer, only where that answer is the step's subject, after a `must` on what is pending, its kind, tool and command or MCP parameters, made before the first press that could answer it, including the presses that are meant to answer nothing. A Deny or a Dismiss grants nothing and needs no check first (`permissions-never-weakened`, 2026-11-30), though the suites still look before one that is a step's subject. Where a step only needs the request gone, nothing answers it: the fake settles it, as Claude's does on an interrupt, or the fake pi's gate does on its own with a timeout (`ask MS`). The Go tests keep the same rule: the service's `rig.looked`, Codex's `askQuestion`, and a look at the sink's payload in each adapter's tests, and a test that only needs the request gone has the fake runtime settle it (`Settle`).
- Drive the fakes by the text of each prompt. The fake shim's verbs are in its header, and the fake Codex's in its own; a verb a suite needs is added there.
- Only data goes in scratch. A suite never writes outside its scratch directory, apart from what the service writes there for it.
- Say at the top of the file what the suite checks, and add it to the list above.

`lib/central.mjs` runs a central and the machines enrolled with it, for the suites that need them. `lib/front.mjs` is the HTTPS proxy most of them put where nginx would be. It makes its own certificate with `openssl`, can drop every connection, and can hold one answer or one upgrade on its way, whole or in part. It also has the UDP relay. `lib/nginx.mjs` runs the real nginx `rehearsal` puts there, and makes the certificate authority behind its certificates. A page opened with `fixtureTLS` accepts a certificate made for the run, and `beside` opens another tab of the same browser.

`lib/gen.mjs` appends generated turns to a scratch conversation's log, for a suite that needs a long conversation. It is seeded, so the same seed writes the same conversation.
