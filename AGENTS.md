# mega

mega is a project-oriented workspace for working directly with a gang of coding agents across development environments. The operator coordinates the work and talks to Claude Code, Codex and pi directly. Each harness keeps its own sessions and permissions. A standalone mega serves one environment. Central brings several environments into one workspace.

## On arrival

Read the latest entries in [the project journal](docs/journal/) before changing anything. Start with [the design](docs/current/design.md) for the promises mega makes and [the guide](docs/current/mega.md) for how each part works. Check claims about built behavior against the code. The [Ranger v2 roadmap](docs/future/) holds work from capture through evaluation.

For a stage assignment, start at the item's `index.md`. Read its design and shared plan, then find the assigned stage by its position in the plan's `stages` list. Check what earlier stages delivered. If the handoff and checkout disagree, resolve that before building. Return one stage at a time for the design agent to check against the original intent and for Michael to try.

Michael accepts stages and makes all commits. Leave changes in the working tree for his review.

## Current assignment

New user-facing features come from the roadmap. Michael uses mega daily. What he finds drives polish rounds, each a batch of related items on one surface. Look-and-feel items go straight into a batch. If a discovery changes what mega should do, settle it with Michael on its card first and update `docs/current/design.md` in the change that builds it. Everything the design leaves out stays out, and what a roadmap card defers stays deferred. New ideas go to the roadmap.

New functionality comes before the last corner case. Fix a small defect when an operator meets it in ordinary use. Leave off the board one that needs a mechanism or a proof larger than itself.

## Project history

The first slice ran the environment service alone on localhost on `fortyfive`, with Claude, Codex and attention. Its retired work order is in git history and its decisions live in `docs/current/`. During the work on installation for external operators (2026-11-13 to 2026-11-18), Michael brought pi into scope on November 13. [The pi adapter](docs/current/mega.md#the-pi-adapter) landed on November 16. At least two external operators now run mega.

The work to [simplify the core](docs/research/simplify-the-core-inventory.md) ran from 2026-11-19 to the first tag on 2026-11-30. **Since `v0.1.0`, a change to what the registry or a log holds owes a conversion or a stated rule.** Michael stopped full-tree Terminus passes on 2026-12-02 after pass 9 came back `clean`.

The [harness investigation](docs/research/harness-capabilities.md) is complete. Reopen it only if a change contradicts a recorded observation. Record the new observation with its version. Rerunnable probes live in [probes/](probes/).

## Roadmap

This checkout uses [Ranger v2](https://github.com/michaelquigley/ranger/blob/main/docs/current/v2-convention.md) (`docs/future/.ranger/version.yaml`). Check for an existing item and read a neighbor. Capture freely in a new `docs/future/<slug>/index.md` with `title`, `state: inbox` and today's `created` date (`YYYY-MM-DD`) in YAML frontmatter, then a short prompt. Use optional `tags`, link to siblings as `[title](../other-slug/index.md)` and put requests for Michael in a `needs` list. Ranger ignores flat captures in the old `docs/future/roadmap/` directory. The old `researching` lane is now `pending`.

Hand off the item directory. Keep any `design.md`, `plan.md` and `stages/` beside `index.md` through evaluation. The planner lists the stage filenames without `.md` in order under `stages` in the plan's frontmatter and records the Mercurius verdict and session ID there. The implementer records progress and the actual Terminus verdict and run ID in `stages/<name>.md`. The design agent adds `accepted: YYYY-MM-DD` after Michael accepts the stage. Check the result with `ranger show <slug>` and `ranger flags`.

Move the item into Building when implementation starts. Keep it there through intermediate stages, even after Michael accepts them. Move it into Evaluating once the whole change has landed for use. Neither move needs a separate instruction from Michael.

On a move, update `state` and set `since` to today's date in `index.md`. Preserve `created` and the item's rank. Michael decides when to retire an item. Never delete items unasked.

Leave new captures unranked. Agree on priorities with Michael unless he delegates that decision. To put the agreed order in place or rank items within that delegation, check the unfiltered lane and update `.ranger/order.yaml`. Preserve the relative order of unrelated items.

## Terminus review

Mercurius reviews the design and plan, including all stage instructions. Finish planning with your own consistency pass. Use Terminus on those inputs or on roadmap changes only if Michael explicitly asks. Routine roadmap maintenance needs neither broker.

Handle routine findings and follow-up rounds yourself. Report after each Mercurius round and Terminus run, before starting another. Give the actual verdict, what changed, any vetoes and why, and what remains open. If a decision would change the intent, weaken a guarantee, add substantial complexity or accept a consequential risk, ask Michael before acting. Bring the findings that need his judgment together with your recommendations.

Run Terminus against the canon rubric for each implementation batch before handoff. It can also check claims about built behavior in `docs/current/` against the code.

When waiting for a batch review, prefer `terminus review --kind working-tree`. It returns the findings in one invocation. Read the verdict even on exit 0. An explicit kind keeps a clean checkout from triggering a full review. For a background review, keep Codex's normal approval for `collect_review`. The tool can also list and fetch other projects' reviews.

- **Scope.** A batch fixes only what it changed. List findings on unchanged code at handoff without asking Michael, even when the file changed elsewhere. Open a card only for a fault an operator would meet in ordinary use. When the same fault appears on several surfaces, stop fixing individual instances and list them on one card for the root cause.
- **Blocking findings.** Identify the fault an operator could hit and how the batch introduced it. Fix and verify routine oversights. You can veto a false alarm. You can also veto a valid blocker if the risk is minor, you have authority to accept it and the cost of the fix clearly outweighs the benefit.
- **When fixes accumulate.** Before each round of fixes, look at the whole change since review began. If one fix keeps leading to another, the design is getting substantially more complicated or the review is going in circles, pause that line of work. Show Michael where it started, with the relevant run and finding IDs, and recommend a way forward. Continue independent work where you can.
- **Advisories are optional.** Take one only when it materially improves the work. A small fix alone is no reason to take it.
- **Vetoes stand.** Record each veto in the journal with the run and finding IDs, who decided and why. A repeat under any ID needs no new decision unless new evidence changes the case.
- **When to stop.** Rerun Terminus after substantive fixes. Cosmetic, naming and documentation corrections alone need no further round. Hand off when each blocking finding in scope has been fixed or vetoed. Report the run IDs, actual verdict and any vetoes, even when the verdict is `not_clean`.

## Working rules

- Go for the service and the UI server, using `github.com/michaelquigley/df/dl` for logging and `github.com/michaelquigley/df/dd` for YAML/JSON. TypeScript only in the UI. The Claude shim is JavaScript, run by Node.
- The [Makefile](Makefile) is the facade. Bare `make` builds. `make test` is the full ordinary gate including the UI. Run browser suites separately with `make checks SUITE=<name>` and real harness round trips by hand with `make e2e`. `make push` builds and publishes the binary to the configured push depot, so test it against a disposable depot. `make clean` removes only project-owned artifacts.
- Preserve native permission behavior. Never weaken a harness's permissions, set trust flags on Michael's behalf, or bypass an approval to make a test pass.
- If Codex reports read-only and the task needs writes, flag it early so Michael can correct the launch. Leave the sandbox, reviewer and grants to the operator.
- Do not upgrade harnesses, change global configuration, or expose network listeners beyond loopback without Michael's approval.
- Keep credentials and private transcripts out of reports and committed fixtures.

### Scratch runs and browser checks

- For a Go build cache write failure, try `GOCACHE` under the batch's private scratch directory. For browser checks, prepare the build inside the sandbox when possible. Run suites that are ready together on the same build. If loopback is blocked, request the specific run. The [trial](probes/codex/shell-checks.md) shows the split. Keep screenshots and diagnostics through review, then clean up the batch's scratch as below.
- Test against disposable repositories and newly created sessions only. Do not alter, adopt, interrupt, or delete real-work sessions.
- Leave Michael's processes, service and default data directory alone. Scratch runs, browser scripts and e2e must use a `--data` directory under scratch and a free port other than 6342 (the default since 2026-11-18) or 8470 (older instances).
- Give each scratch run its own `XDG_STATE_HOME` for logs when mega runs without a terminal. A scratch `mega daemon` also needs its own `XDG_CONFIG_HOME` for the tray runtime file and `XDG_DATA_HOME` for anything `mega desktop` writes. Never run `mega desktop integrate` or `remove` against Michael's real desktop. Installing the launcher is his.
- Keep browser tests in [checks/](checks/README.md). Before changing a surface of the interface, make sure it has a suite and leave it passing. Set `CHECKS_DIR` to a directory in the batch's private scratch space for the build and generated data (conversations, screenshots, logs). A reboot on 2026-11-12 erased every check written in `/tmp` before that day.
- Before cleanup, put rerunnable drivers, probes and scripts that produced evidence in `probes/` or `checks/`. After a batch or spike, remove the directories you made under `/tmp` and `/dev/shm`. Both are memory-backed and space is tight. Make your scratch Go module cache writable before removing it. Never remove another project's scratch. Report the cleanup and explain anything kept for a later step.

### Harness round trips and releases

- `make e2e` reads `MEGA_E2E_CLAUDE_FIXTURE`, `MEGA_E2E_CODEX_FIXTURE` and `MEGA_E2E_PI_FIXTURE` from the environment or the git-ignored `e2e.local.mk`. Michael's file points to the disposable `claude-rt1`, `codex-rt1` and `pi-rt1` checkouts under `roundhouse-fixtures/`. See [fixture requirements](internal/e2e/doc.go). A missing setting skips that harness. The pi round trips use pi's default model and skip when it does not answer. Only the idle model switch test has Michael's approval to switch to the hosted `openai-codex/gpt-6-sol`, the default for `MEGA_E2E_PI_MODEL`. It skips where pi does not list that model.
- A harness build enters its tested range when `make e2e` admits it. Run it when mega's start line calls a build newer than tested, when a change touches an adapter, and before a tag. Widen `harness.Tested` in the same change, and put the summary line in the day's journal.
- Before tagging a release that speaks a protocol version an earlier release shipped (`link.Version`), run `MEGA_UPGRADE_FROM=<binary of the first release that spoke it> make checks SUITE=upgrade`. It upgrades central first, then a machine first. Put both builds, the protocol and each direction's result in the day's journal. For the first release of a protocol, record the check as pending until there is a second release to pair with it.
- Retry a round trip that fails on a new build against `HEAD`. If it fails the same way there, capture a card for the build and leave the range unchanged.
- A change to what mega asks of a harness adds or changes its round trip, and its row in the map in `internal/e2e`.

### Documentation

- Append durable project memory to `docs/journal/YYYY-MM-DD.md`, one file per day across sessions. Keep decisions, gotchas and current state that a future session would otherwise rediscover. Where an entry conflicts with the code, the code wins.
- Keep `CHANGELOG.md` newest release first. Under `## Unreleased`, lead each entry with `FEATURE:`, `CHANGE:` or `FIX:` and write a sentence or two for someone running mega. Skip changes they would never notice.
- Run `unfurl -i <file>` on authored or edited markdown before handoff.
