# mega

mega brings Claude Code, Codex and pi into one browser workspace. The operator directs each agent. A standalone mega serves one environment. Central brings several environments together while checkouts, harness sessions and permissions stay on their own machines.

The [design](docs/current/design.md) explains what mega promises. The [guide](docs/current/mega.md#shape-of-the-code) maps the code and describes how each part works.

- The service and UI server are Go. Use `github.com/michaelquigley/df/dl` for logging and `github.com/michaelquigley/df/dd` for YAML and JSON. TypeScript stays in `ui/`. The [Claude shim](shim/claude/) is JavaScript running on Node. Keep native protocol details inside each adapter or its shim.
- Since `v0.1.0`, changing what the registry or a log stores requires a conversion or an explicit rule for existing data. See the [core simplification decisions](docs/research/simplify-the-core-inventory.md).
- The [harness investigation](docs/research/harness-capabilities.md) is complete. Reopen it only when a change contradicts a recorded observation. Record the new observation with the harness version and keep the [probes](probes/) rerunnable.

## Roadmap

New features come from the [roadmap](docs/future/). Group look-and-feel changes from daily use into batches by UI surface. If a discovery changes what mega should do, settle it with Michael on the card first. Respect deferrals and update the design in the change that builds the behavior.

Favor new functionality over rare edge cases. Fix small defects operators encounter in ordinary use. Skip filing a card if the mechanism or proof would dwarf the problem. If the same fault appears on several surfaces, stop patching individual instances and capture one card for the root cause.

For changes an operator would notice, add a sentence or two under [Unreleased](CHANGELOG.md#unreleased) with `FEATURE:`, `CHANGE:` or `FIX:`. Keep releases newest first.

## Build and test

[Build from source](docs/current/getting-started.md#build-from-source) with Git, Make, Go 1.27.4 or later, Node 24 and npm. Run these commands from the repository root. The [Makefile](Makefile) builds the frontend first because Go embeds `ui/dist`.

| Command | What it does |
| --- | --- |
| `make` | Builds the UI and installs `mega` with `go install`. |
| `make test` | Builds and lints the UI, tests the Claude shim, then runs Go tests and vet. This is the standard check for every implementation batch. |
| `make checks-browser` | Installs Chromium for the pinned Playwright. Run once and when Playwright changes. |
| `make checks SUITE=requests` | Runs a [browser suite](checks/README.md) with fake harnesses. Omit `SUITE` for all suites. |
| `make e2e` | Drives real harnesses using the operator's logins and consumes model turns. Run by hand. |

`make clean` removes the installed mega binary and project build artifacts. `make push` builds and publishes to the configured depot. Test it only against a disposable depot.

## Protect the operator's workspace

- Preserve native permissions. Never grant trust on the operator's behalf, weaken permissions or bypass approvals. Flag a read-only Codex launch early if writes are needed. Leave the sandbox, reviewer and grants to the operator.
- Get Michael's approval before upgrading harnesses, changing global configuration or listening beyond loopback. Keep credentials and private transcripts out of reports and committed fixtures.
- Test only with disposable repositories and newly created sessions. Leave the operator's sessions, processes, service and data alone. For scratch runs, browser scripts and e2e, use a free port other than **6342 or 8470** and a `--data` directory under private scratch space.
- Give each scratch run its own `XDG_STATE_HOME` for logs. A scratch `mega daemon` also needs private `XDG_CONFIG_HOME` and `XDG_DATA_HOME` directories. Never run `mega desktop integrate` or `mega desktop remove` against the operator's desktop.

### Browser checks and scratch space

Before changing a UI surface, make sure it has a suite in [checks/](checks/README.md) and leave it passing. Point `CHECKS_DIR` into the batch's private scratch directory. Run ready suites on one build, for example `make checks SUITE="dialogs conversation"`.

Prepare the build inside the sandbox when possible. If Go cannot write its cache, put `GOCACHE` under scratch. If loopback is blocked, request only the [prepared browser run](probes/codex/shell-checks.md#browser).

Keep screenshots and diagnostics through review. Save rerunnable tests and evidence scripts in `checks/` or `probes/`. After a batch or spike, remove only your own scratch directories under `/tmp` and `/dev/shm`. Both use scarce RAM here. Make a private Go module cache writable before removing it. Report cleanup and explain anything a later step still needs.

## Harness and release checks

Run `make e2e` for adapter changes, when startup reports a harness newer than tested, and before tagging. Changes to what mega asks of a harness require a matching round trip and an updated [coverage map](internal/e2e/map.go).

- Point `MEGA_E2E_CLAUDE_FIXTURE`, `MEGA_E2E_CODEX_FIXTURE` and `MEGA_E2E_PI_FIXTURE` at [disposable fixture checkouts](internal/e2e/doc.go) in the environment or git-ignored `e2e.local.mk`. Michael's copy already names the three `roundhouse-fixtures` checkouts. An unset variable skips that harness.
- The pi tests use its default model and skip if it does not answer. Only the idle model switch test has Michael's approval to switch to the hosted `openai-codex/gpt-6-sol`, the default for `MEGA_E2E_PI_MODEL`. It skips if pi does not list that model.
- Widen [`harness.Tested`](internal/harness/versions.go) in the same change only when every required round trip for that harness passes without skips. Put the summary line in the day's journal. Retry a failure on a new build against `HEAD`. If it fails the same way there, capture a card and leave the range unchanged.

Before tagging another release of the same [`link.Version`](internal/link/hello.go), run `MEGA_UPGRADE_FROM=/path/to/first-release-binary make checks SUITE=upgrade` with the first release that spoke that protocol. Record both builds, the protocol and both results in the journal, central first and machine first. For the first release of a protocol, record the check as pending until a second release exists.

## Terminus review

Use mega's canon rubric for each implementation batch. Prefer `terminus review --kind working-tree`. Routine full-tree passes ended in December 2026. For background reviews, keep Codex's normal approval for `collect_review`.

Limit fixes to faults introduced by the batch. Identify how an operator could hit each blocker. List findings on unchanged code at handoff without seeking a decision, even in a file changed elsewhere. Cosmetic, naming and documentation corrections alone need no further run.
