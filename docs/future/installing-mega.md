# Installing mega

Michael pushes a change to `main`. When it passes CI, the same executable lands on fortyfive and twentytwo. He can finish a conversation on one, shut that mega down when idle and start the new build. The other can run all afternoon. Neither needs a pull, a build or even a checkout of mega.

Central can stay on the last release. Someone outside Michael's network can download that same release from GitHub. Both can tell him exactly what they are running.

This is the design for [mega installs without its checkout](roadmap/mega-installs-without-its-checkout.md). The [work order](installing-mega-work-order.md) names the changes in each repository.

## One build, two ways to get it

Lore and baab build on Gitea runners that can write the depot. Mega builds on GitHub. Keep the public build there and bring the finished archive in from one machine that can write the depot. This gives the other public projects the same route. None needs a runner on Michael's network or the address of his depot.

GitHub keeps a Linux amd64 archive after a successful push to `main` or a version tag. For a tag it also puts that archive on a draft GitHub release. Michael publishes the release when it is ready. The tagged binary may already have been in daily use by then.

One scheduled job in `push-hq` runs a command from [push](https://github.com/michaelquigley/push). It checks both sources independently. Machines using push already choose their builds by name. Michael chose to keep that arrangement.

| Choose one name in the machine's push config | When the installed `mega` changes |
| --- | --- |
| `mega-ci` | Take the highest numbered successful run that supplied a build for `main` or a `v*` tag. A tag has no priority, even on the same commit. Intermediate builds between checks can be skipped. |
| `mega-release` | Follow the published stable release Michael marks [Latest on GitHub](https://docs.github.com/en/rest/releases/releases#update-a-release). He can publish a maintenance release without moving the fleet. A tag alone, a draft or a prerelease never qualifies. |
| `mega` | Someone runs `make push` to publish a local build, including one with uncommitted work. Existing installations keep this choice. |

All three write the same filename. Replace the entry to change sources. Choosing two for the same directory would make the two installers replace each other's work. Changing to releases can deliberately install an older binary. Check the release's data compatibility before doing that.

A failed build, unavailable download or failed check leaves the last good build in place. If a source has never supplied a build, say so and wait. Never fill in from another source. Installation leaves every process alone. `mega version` says what a fresh start would run, and the version dialog says what is running. Central and each environment still need a common [link protocol](../current/mega.md#enrolling-a-machine) to work together. An environment can always be used locally.

## Claude belongs to the environment

The binary brings the UI, the Claude bridge script and the two files npm needs to install the locked dependencies. Central needs only the executable. Codex and pi need their own installations as today. None of them depends on Claude setup.

Install and sign in to Claude Code as usual. If you keep an explicit `claude.shim`, maintain that directory yourself and just restart after an update. Setup refuses to touch it. Remove the setting to use the managed bridge.

For the managed bridge, run `mega setup claude` before the first start, including when moving over from a checkout. Use the same account, config and data directory as the environment. Only this explicit command runs npm.

After push installs an update on a machine with the managed bridge, the operator can follow the same routine every time.

1. Shut down that environment when idle.
2. Run `mega setup claude` with the installed binary. It skips npm if the dependencies are current.
3. Start the environment again.

Most updates need only the restart. The running build supplies its own bridge script at first use. A change to the script alone travels with the binary and needs no setup.

Since the operator already stops mega to pick up a new binary, setup can replace the dependencies in place. It refuses while the environment holds the data directory. If setup fails partway through, fix the reported problem and run it again. Rolling back across a dependency change takes the same steps with the older binary. Mega can still start without the right dependencies. Only Claude is unavailable, with instructions to stop, run setup and restart.

Project checkouts, permissions, trust, session identities, enrollment, the registry and the logs keep their meanings.

## Seam census

| Boundary | Call and reason |
| --- | --- |
| Public CI / depot | CI builds, checks and archives. The depot publisher chooses trusted sources and verifies downloads without executing them. Only the publisher needs GitHub access inside the installation. |
| Push / site | Push owns GitHub and depot behavior. The site owns the project list, credential and schedule. The existing client already knows how to select a build. |
| Installation / running service | Replacing a file cannot decide when to end work. The operator keeps the existing shutdown and restart controls. |
| Setup / Claude adapter | Setup owns npm while the environment is stopped. The adapter owns the bridge it runs. Missing setup is visible on that environment locally and through central. |

## Deferred and why

Keep Claude Code separate. Installing dependencies locally leaves redistribution of the SDK and its optional platform packages out of the release. Replacing the bridge still waits on the [adapter decision](../current/design.md#seam-census). Other platforms wait on [platform support](roadmap/mega-on-macos-and-windows.md). The first feed handles one binary per project on Linux amd64. A second platform or a project shipping several programs together will tell us what more is needed. Automatic restarts, deploying to individual machines from central and a new depot service are outside this change.
