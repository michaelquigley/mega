# mega

mega is a project-oriented workspace for working directly with a gang of heterogeneous coding agents across development environments. It is not an autonomous coordinator or a replacement coding harness. The design as built is `docs/current/design.md`, and how each part works, in full, is `docs/current/mega.md`. The [Ranger v2 roadmap](docs/future/) holds work from capture through evaluation. The harness evidence is in `docs/research/harness-capabilities.md`, with the rerunnable probes under `probes/`. The first-slice work order was retired when its last stage gated. Its decisions live in `docs/current/`, and git history has the document.

## Current assignment

The first slice runs the environment service alone on `fortyfive`, reached on localhost, with Claude and Codex adapters and attention. The third harness, pi, was built on 2026-11-16. Michael uses mega daily. What he finds drives polish rounds, each a batch of related items on one surface. Stop and ask when a decision is needed. Look-and-feel items go straight into a batch. If a discovery changes what mega should do, settle it on its card first and update `docs/current/design.md` in the change that builds it. Everything the design leaves out stays out, and what a roadmap card defers stays deferred. New ideas go to the roadmap.

From 2026-11-13 the work in front was the epic for an external operator installing mega: anyone other than Michael running their own mega. Its card was closed on 2026-11-18, and at least two external operators now run it. One deferral was lifted by his decision of 2026-11-13: pi came into scope, and its adapter is built (`docs/current/mega.md`, "The pi adapter").

From 2026-11-19 to 2026-11-30 the work in front was the epic that simplified the core: a sequence of small pieces that made the core smaller so that whole kinds of fault have nowhere to live. It closed with the first tag, `v0.1.0`. Its rulings are in `docs/research/simplify-the-core-inventory.md`. From `v0.1.0`, a change to what the registry or a log holds owes a conversion or a stated rule.

The work in front is now new user-facing features, taken from the roadmap. Michael stopped full-tree Terminus passes on 2026-12-02 after pass 9 came back `clean`.

New functionality comes before the last corner case. Mega is early, and staying nimble and simple matters more than closing every gap: fix a defect when an operator meets it in ordinary use and the fix is small, and leave off the board one that needs a mechanism or a proof larger than itself.

Read the most recent entries in `docs/journal/` on arrival. The investigation that produced the capability report is complete; do not reopen it unless a change contradicts a recorded observation, in which case record the new observation with its version.

## Roadmap

This checkout uses [Ranger v2](https://github.com/michaelquigley/ranger/blob/main/docs/current/v2-convention.md) (`docs/future/.ranger/version.yaml`). Check for an existing item and read a neighbor. Capture freely in a new `docs/future/<slug>/index.md` with `title`, `state: inbox` and today's `created` date (`YYYY-MM-DD`) in YAML frontmatter, then a short prompt. Use optional `tags`, link to siblings as `[title](../other-slug/index.md)` and put requests for Michael in a `needs` list. Ranger ignores flat captures in the old `docs/future/roadmap/` directory. The old `researching` lane is now `pending`.

Hand off the item directory. Keep any `design.md`, `plan.md` and `stages/` beside `index.md` through evaluation. The planner lists the stage filenames without `.md` in order under `stages` in the plan's frontmatter and records the Mercurius verdict and session ID there. The implementer records progress and the actual Terminus verdict and run ID in `stages/<name>.md`. The design agent adds `accepted: YYYY-MM-DD` after Michael accepts the stage. Check the result with `ranger show <slug>` and `ranger flags`.

Leave captures unranked and leave `.ranger/` alone. Michael directs moves into Building or Evaluating. When moving an item, set `state` and today's `since` and keep `created`. Never delete items unasked.

## Terminus review

Mercurius reviews the design and plan, including stage instructions. Finish planning with your own consistency pass. Use Terminus on those inputs or on roadmap changes only if Michael explicitly asks. Routine roadmap maintenance needs neither broker.

Run Terminus against the canon rubric for each implementation batch before handoff. It can also check claims about built behavior in `docs/current/` against the code. Bring findings that need Michael's judgment together, with the proposed resolutions, before fixing them. A second finding in the same function stops the fixing. Bring it back to Michael for a design decision.

When waiting for a batch review, prefer `terminus review --kind working-tree`. It returns the findings in one invocation. Read the verdict even on exit 0. An explicit kind keeps a clean checkout from triggering a full review. For a background review, keep Codex's normal approval for `collect_review`. The tool can also list and fetch other projects' reviews.

- **Scope.** A batch fixes only what it changed. List findings on unchanged code at handoff without asking Michael, even when the file changed elsewhere. Open a card only for a fault an operator would meet in ordinary use. When the same fault appears on several surfaces, stop fixing individual instances and list them on one card for the root cause.
- **Blocking findings.** Identify the fault an operator could hit and how the batch introduced it. If the evidence falls short, explain why and propose a veto to Michael.
- **Advisories are optional.** Take one only when it materially improves the work. A small fix alone is no reason to take it.
- **Vetoes stand.** A repeat of the same finding, even under a new ID, needs no further decision unless new evidence changes the case.
- **When to stop.** Rerun Terminus after substantive fixes. Cosmetic, naming and documentation corrections alone need no further round. Hand off when each blocking finding in scope has been fixed or vetoed by Michael. Report the actual verdict and any vetoes, even when the verdict is `not_clean`.

## Working rules

- Michael commits; agents do not. Leave changes in the working tree and hand off.
- Go for the service and the UI server, using `github.com/michaelquigley/df/dl` for logging and `github.com/michaelquigley/df/dd` for YAML/JSON. TypeScript only in the UI; the Claude shim is JavaScript, run by Node.
- Preserve native permission behavior. Never weaken a harness's permissions, set trust flags on Michael's behalf, or bypass an approval to make a test pass.
- If Codex reports read-only and the task needs writes, flag it early so Michael can correct the launch. Leave the sandbox, reviewer and grants to the operator.
- For a Go build cache write failure, try `GOCACHE` under the batch's private scratch directory. For browser checks, prepare the build inside the sandbox when possible. Run suites that are ready together on the same build. If loopback is blocked, request the specific run. The [trial](probes/codex/shell-checks.md) shows the split. Keep screenshots and diagnostics through review, then clean up the batch's scratch as below.
- Test against disposable repositories and newly created sessions only. Do not alter, adopt, interrupt, or delete real-work sessions. The fixtures live under `/home/michael/Repos/q/research/roundhouse-fixtures/`.
- Do not upgrade harnesses, change global configuration, or expose network listeners beyond loopback without Michael's approval.
- Michael runs his own mega on the default port and the default data directory: 6342 since 2026-11-18, and 8470 on any of his megas not yet restarted on a build with that default. Scratch runs, browser scripts and e2e use another port and a `--data` directory under scratch, never his service or his data. Leave his processes alone.
- A browser check is a test, not a spike. Write it into the repository's `checks/` directory and leave it there; only its data (generated conversations, screenshots, logs) goes in scratch. Scratch directories live under `/tmp`, which is erased at reboot, and a reboot on 2026-11-12 took every check written before that day. A batch that changes a surface of the interface first makes sure that surface has a suite in `checks/` and leaves it passing; `checks/README.md` says what each suite covers.
- Clean up scratch when a batch or a spike is done: remove the directories you made under `/tmp` and `/dev/shm`, and say in the report that you did. Both are memory-backed and space is tight; `/dev/shm` is RAM. Keep only what a later step needs, and say what and why. Anything rerunnable, a driver, a probe, a script that produced evidence, goes in the repository under `probes/` or `checks/` before the scratch is removed, never only in scratch. A Go module cache is read-only, so make it writable before removing it. Never remove another project's scratch.
- A scratch run also needs its own `XDG_STATE_HOME`, because mega writes its log file there whenever it is not attached to a terminal, and a scratch `mega daemon` needs its own `XDG_CONFIG_HOME` for the tray runtime file and `XDG_DATA_HOME` for anything `mega desktop` writes. Never run `mega desktop integrate` or `remove` against Michael's real desktop; installing the launcher is his.
- The e2e round trips take their fixtures from the environment and skip when unset. Michael's values: `MEGA_E2E_CLAUDE_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1`, `MEGA_E2E_CODEX_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/codex-rt1` and `MEGA_E2E_PI_FIXTURE=/home/michael/Repos/q/research/roundhouse-fixtures/pi-rt1`, which `make e2e` also reads from his git-ignored `e2e.local.mk`. The pi round trips run on pi's own default model and skip when it does not answer; the idle model switch round trip then moves to `MEGA_E2E_PI_MODEL`, by default the hosted `openai-codex/gpt-6-sol`, which Michael approved for that one test, and skips where pi does not list it.
- A harness build enters its tested range when `make e2e` admits it. Run it when mega's start line calls a build newer than tested, when a change touches an adapter, and before a tag. Widen `harness.Tested` in the same change, and put the summary line in the day's journal.
- Before tagging a release that speaks a protocol version an earlier release shipped (`link.Version`), run `MEGA_UPGRADE_FROM=<binary of the first release that spoke it> make checks SUITE=upgrade`. It upgrades central first, then a machine first. Put both builds, the protocol and each direction's result in the day's journal. For the first release of a protocol, record the check as pending until there is a second release to pair with it.
- A round trip that fails on a new build is tried on `HEAD`. The same failure there is the build's: capture a card and leave the range.
- A change to what mega asks of a harness adds or changes its round trip, and its row in the map in `internal/e2e`.
- Keep credentials and private transcripts out of reports and committed fixtures.
- Durable project memory goes in `docs/journal/YYYY-MM-DD.md`, one file per day, appended across sessions: current state, gotchas, decisions, and what a future session would otherwise rediscover. Read recent entries before changing anything; where an entry conflicts with the code, the code wins.
- `CHANGELOG.md` follows the house convention: newest release first, prose entries led by `FEATURE:`, `CHANGE:` or `FIX:`, new entries into the `## Unreleased` slot. An entry is a sentence or two for someone running mega, and a change they would not notice gets none.
- The `Makefile` is the facade. Bare `make` builds. `make push` builds and publishes the binary to the configured push depot, so test it against a disposable depot. `make test` is the full ordinary gate including the UI. `make clean` removes only project-owned artifacts. Harness round trips live under `make e2e` and are run by hand.
- Run `unfurl -i <file>` on authored or edited markdown before handoff.

The grimoire's `AGENTS.md`, `agents/agent-roles`, and `software/conventions/` carry the broader practice when available.
