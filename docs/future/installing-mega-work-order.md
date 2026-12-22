# Installing mega, work order

Build the [design](installing-mega.md) in four stages. Stages 1 and 2 belong to mega and deliver a standalone download. Stage 3 belongs to push and can start against fixtures using the archive described in stage 2. Stage 4 is site wiring in push-hq.

## Stage 1. Run Claude from an installed mega

**Remove the checkout default.** In [the Makefile](../../Makefile) drop `SHIM_DIR`, the shim linker flag and the `shim` prerequisite of `build`. Preserve version stamping and `make push`. Keep the checkout install for the tests and fakes that use it. Remove `defaultClaudeShim` from [config](../../internal/config/config.go). Put a small Go package beside [the bridge](../../shim/claude/shim.mjs). Embed exactly `shim.mjs`, `package.json` and `package-lock.json`. No generated copies or recursive embed.

Use one constructor from [startup](../../cmd/mega/startup.go) and [version](../../cmd/mega/version.go) for the Claude configuration. An explicit `claude.shim` wins even when broken. Retain its script and SDK checks, including support for the fake shim. Advice about installing its dependencies should name that directory and `npm ci`. Refuse setup with the override in force and explain how to switch. Nothing writes through the override.

**Install dependencies while stopped.** Add `setup claude` under [the Cobra root](../../cmd/mega/main.go). Use `config.Load` with the same flags and report the absolute data directory. Take [`registry.AcquireLock(cfg.LockPath())`](../../internal/registry/lock.go) as `serve` and `daemon` do. Hold it throughout setup. If busy, tell the operator to stop that environment and retry. Leave the running process and its files alone.

Use one directory, `<data>/claude/`. A small file called `installed` holds the SHA-256 of the embedded `package-lock.json` from the last successful setup. A change to the script or mega's version leaves it valid.

1. If the digest matches and the local SDK manifest and entry file are present, report success without running npm.
2. Otherwise check Node via `claude.node` and npm on the invoking shell's PATH. Document Node 24. Clear `installed` before changing the tree. Write the embedded npm files and run [`npm ci`](https://docs.npmjs.com/cli/v11/commands/npm-ci/) in place with `--omit=optional --ignore-scripts --no-audit --no-fund`. Use the same install options for the checkout shim in tests and CI.
3. Import the local SDK with the configured Node. Write `installed` last. On failure report the failed step and let the operator retry. The same command replaces dependencies on a downgrade. Setup starts no service, project activation, harness or login.

**Use the bridge.** Share the same install check between setup and [the Claude adapter](../../internal/harness/claude/claude.go). Keep `Check` cheap and read-only. [State reads](../../internal/service/firstrun.go) and [project preflight](../../internal/service/environment.go) call it under the service mutex. Check Node and native Claude as now, then the managed install. A missing or stale install means a `harness.MissingError` telling the operator to stop the environment, run `mega setup claude` with the flags for that data directory and restart. The service already translates this to `executable_missing`.

In `Harness.command` check only Node and the bridge dependencies. Keep the native executable check in `Check`, `Models` and `Launch`. The `list` and `messages` commands need only the SDK and Node. Test that discovery, preview and history still work while the native executable is missing and that models and launch give the existing refusal.

Adjust the [project trust notice](../../ui/src/components/ProjectDetail.tsx) with copy alone. Mega cannot launch Claude yet. If Claude Code is installed, the operator can already open it in a terminal in this checkout to answer the trust prompt. Keep the existing reason or link to the environment.

Only when preparing a managed command put the running build's script beside its dependencies. Compare the bytes and use [durable.Replace](../../internal/durable) on a difference or absence. Use that directory for `cmd.Dir` and the absolute script path. Preserve `place.Find`, `place.Env` and permission behavior.

Keep `Locate`, `SDKVersion`, startup messages and `mega version` consistent. Only report a managed SDK for a matching install. [About](../../internal/server/about.go) keeps its startup value. Neither `mega version` nor status checks write the script.

**Prove it.** Start without setup and show the remedy. Check setup refuses while the data directory is held. Stop, run setup twice and restart. A recording npm should see one call. Check a failed install leaves Claude unavailable until a successful retry. Cover the configured data path, the override and a lockfile change. Keep Codex, pi and central independent of setup.

The [bare browser fixture](../../checks/lib/mega.mjs) currently points at the checkout too. Exercise the managed default in [firstrun](../../checks/firstrun.mjs). Prepare each fresh data directory that needs a working Claude before starting its service. Check the trust notice before and after project resolution. Keep the existing fake path elsewhere. Run `make test` and `make checks SUITE='firstrun side conversation combined'` on scratch copies. Run `make e2e` with the real Claude trips using one scratch managed install in place of [the hard-coded checkout](../../internal/e2e/claude_test.go). Share setup across those trips, preserve skips and clean up in [TestMain](../../internal/e2e/summary_test.go). Follow the admission rules in [AGENTS.md](../../AGENTS.md). Until the old service has been retired, an install into the working checkout's `shim/claude` can still disrupt a live launch.

Update the README, shim README, current design and guide, and changelog as this lands. Cover migration from the stamped default and removal of old overrides, including the override in the guide's sample. Leave operator files alone.

## Stage 2. Keep the build GitHub tested

Extend [CI](../../.github/workflows/ci.yml). Keep branch and pull request checks. Only a non-deletion push to `refs/heads/main` or `refs/tags/v*` may publish an artifact for the feed. Keep the test dependency and the stamped, cgo-free Linux amd64 build. In an empty directory with isolated home and XDG paths, check the binary's own version, full commit and target, including exact tag equality on a tag. Exercise setup and bridge discovery there against an empty store, without credentials. Run that smoke test with the actual binary, a scratch loopback port, a native stand-in and the existing discovery API. Fail the job on a mismatch.

Use the same archive convention as Ranger. Upload the Actions artifact `mega-linux-amd64` with one file, `mega-linux-amd64.tar.gz`. The tar contains the executable `mega`, README, license, changelog and a small `build.json` at the root. Include only these four fields in the build record, taking the version, commit and target from the checked stamp and the full ref from [GitHub](https://docs.github.com/en/actions/reference/workflows-and-actions/variables).

```json
{"version":"v0.1.4","commit":"<full commit>","ref":"refs/tags/v0.1.4","target":"linux/amd64"}
```

Only the tag job gets `contents: write`. Download that run's archive unchanged and attach it as `mega-<tag>-linux-amd64.tar.gz` to a draft for the existing tag. Never replace a published asset. Michael publishes. Document download, replacement, setup and restart in the release and README.

Rehearse one upgrade with source trees out of reach. Use `push vendor <extracted-mega> mega` and `push sync` for each archive, passing `--config <scratch-config>` to both for a disposable depot and install path. Install A, run setup and start Claude. Deliver B with a visibly changed bridge and the same lock. Before restart, `mega version` at the installed path reports B while the environment's version dialog reports A and a new Claude request still uses A's script. After restart B uses its own script without npm.

C changes a pinned dependency. Check C's `mega version` gives the setup remedy and B still works. Stop B, run C's `mega setup claude` against that data directory, start C and try Claude. Compare installed bytes with the archive. Check `make push` in that depot too. Keep browser checks in `checks/` and other rehearsal scripts in `probes/`. Use the existing release checks before a real tag.

## Stage 3. Feed a depot from GitHub, in push

Extend push's [release feed proposal](https://github.com/michaelquigley/push/blob/main/docs/future/roadmap/release-feed-for-public-repositories.md) to cover successful workflow runs as well. Add a one-shot `push feed --config FILE` in `cmd/push`. Give it a publisher config of its own. The installer config in `internal/config` requires install paths and a list of builds to sync. Neither belongs on a publisher.

```yaml
depot: /mnt/push
github_token_file: /etc/push/github-token
feeds:
  - repository: michaelquigley/mega
    workflow: ci.yml
    binary: mega
    ci: mega-ci
    release: mega-release
```

Start on Linux amd64. The binary names the artifact stem and the installed file. Each optional source names its own depot entry. Require at least one source, distinct destinations across the file and simple filenames. Opt other projects in as they supply the same archive and build record. Keep the site, schedule and credential out of the public repository.

Only CI reads `github_token_file`. Send the trimmed token as a Bearer token only on Actions requests to `https://api.github.com`, including the download request. Drop authorization on redirects to other hosts. Keep tokens and signed download URLs out of logs and errors. Fetch public releases and assets anonymously so a missing or expired token affects CI alone.

**Select the two builds independently.**

- **CI.** [List successful runs of the configured workflow](https://docs.github.com/en/rest/actions/workflow-runs#list-workflow-runs-for-a-workflow) for push events from the configured repository. Exclude pull requests and forks. Shortlist `main` and `v*` by `head_branch`. Check runs in descending [run number](https://docs.github.com/en/actions/reference/workflows-and-actions/variables), considering only numbers higher than any already published. Take the first with [an artifact named `<binary>-linux-amd64`](https://docs.github.com/en/rest/actions/artifacts#list-workflow-run-artifacts) and verify the full ref below. Skip runs without that artifact. An expired or ambiguous match or a failed check stops this source for the poll. Tags, late finishes and reruns get no preference.
- **Release.** Use [the latest published full release](https://docs.github.com/en/rest/releases/releases#get-the-latest-release) and its exact `<binary>-<tag>-linux-amd64.tar.gz` asset. Reject drafts and prereleases. Use the release asset itself so a release still installs after the Actions artifact expires. Never infer publication from a CI stamp. Even a push to `main` can carry a tag's version.

**Verify before publishing.** Use GitHub's SHA-256 digest for the [Actions download](https://docs.github.com/en/rest/actions/artifacts#download-an-artifact) or the [release asset](https://docs.github.com/en/rest/releases/assets#get-a-release-asset). For Actions the digest covers the outer ZIP. Read only the named tarball from it. Stream only the expected regular binary and build record from the tar into private staging, rejecting duplicates, links in their place and missing entries. Never use archive paths as destinations. Check the record's target and stamp. For CI match full commit and ref name to the run and require `refs/heads/main` or a full version tag ref. On either route a tag must equal the stamped version. For releases require that release's exact tag ref. Carry the verified fields into the depot record and discard the archive. Never invoke the downloaded program on the publisher.

**Publish once.** Factor the content hashing and copying in `cmd/push/vendor.go` so the depot entry and installed filename can differ. Today `push vendor ./mega mega-ci` would name the executable `mega-ci`. Preserve that command's behavior. Use the existing layout and identity convention for each feed entry.

```text
mega-ci/
  latest
  builds/<short content hash>/
    build.json
    linux-amd64/mega
```

Use [the CI script's lowercase keys](https://github.com/michaelquigley/push/blob/v0.2.1/ci/deploy.sh) so `push list` shows the hash, time and message. Record the version, source URL, commit and workflow run number or release asset ID in the depot's `build.json`. Read that record through `latest` to skip a repeat before downloading. Always replace the record for a verified new run or asset. If the bytes are identical, updating that record by rename is the entire publication.

Only advance `latest` by a same-directory rename after the file and metadata are complete. Keep the last five builds per feed entry, protecting the current one. Leave other entries, including manual builds, alone.

Give each source its own two-minute deadline for the whole GitHub fetch, including listings, redirects and response bodies. On timeout or other failure leave that entry alone, report the error, continue with the remaining sources and return failure for the scheduler. An absent first release is a waiting state.

Use a local HTTP fixture and a private depot. Require a dummy token on the Actions download and check it stays off redirects and releases. Stall the body with a short test deadline. The release must still publish and the command finish with an error.

Have tag run 42 finish after main run 43 for the same commit. Green branch `v2` in run 44 has no feed artifact. Choose 43. Try a later run with identical bytes and poll again to check there is no repeat download. Cover a PR, a draft becoming public and a bad archive leaving the last good build in place. Check the installed bytes with the stock client, preserve `push vendor` and run push's own gate.

## Stage 4. Schedule one publisher, in push-hq

Start with one Linux amd64 host that already mounts the depot. Alongside the existing systemd unit provide a separate one-shot service and a [timer](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) with `OnCalendar=*:00/5`. Set [`ConditionPathIsMountPoint=`](https://www.freedesktop.org/software/systemd/man/latest/systemd.unit.html#ConditionPathIsMountPoint=) on the service to the mount containing the depot. If the mount is absent, skip that poll and try again at the next five-minute mark. Point `ExecStart` at a pinned build of push with `feed` outside every directory the client syncs.

Put the actual depot path and list of projects in push-hq. Start with mega alone. Pass the publisher config to `push feed --config` in the unit. Set `github_token_file` to the path of a file owned by the service account, mode `0600`, outside git and the depot. Give the token [Actions read access for artifact downloads](https://docs.github.com/en/rest/actions/artifacts#download-an-artifact) on the selected repositories. Clients need no credential.

Start a fresh timer against a disposable depot on a test host. Observe the first poll fetch a real green run and the next scheduled poll leave it in place. With two isolated client configs, check each installation receives only its chosen build. The [stock-client check](../../probes/install/README.md#two-depot-names-one-executable-name) covers switching. Use the fixture for releases until Michael publishes one. Then compare the tag returned by `/releases/latest` with the release marked Latest and check the installed bytes.

Document choosing a single entry, the poll and sync delays, checking the installed path against the desktop launcher or service unit, and restarting when idle. Make a stable release Latest on GitHub to move `mega-release`. For a maintenance fix that should leave those machines in place, clear [the Latest option](https://docs.github.com/en/rest/releases/releases#update-a-release) before publishing the draft. Check the API and depot still agree on the previous release. Leave the production depot, timer, client settings, publication and restarts to Michael.
