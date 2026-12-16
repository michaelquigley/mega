# Which steps need permission in workspace-write?

Run from the root of a reviewed mega checkout. Use a Codex conversation in workspace-write with network restricted. Keep its existing reviewer and rules. Count actual permission requests and successful checks separately. A failed command alone says nothing about how many prompts the operator saw.

Use the installed Go toolchain, cached modules and npm packages, and the Chromium already installed for the pinned Playwright. A missing dependency is a separate setup question. See the [December 16 trial](../../docs/journal/2026-12-16.md).

## Prepare a scratch checkout

Run the blocks separately. In a fresh shell, set `s` to the printed absolute path and repeat the exports. Use an unused scratch port. Keep the operator's data directory out of the trial.

```sh
set -eu
s=$(mktemp -d /tmp/mega-shell.XXXXXXXX)
echo "$s"
export TMPDIR="$s/tmp" XDG_STATE_HOME="$s/state" XDG_CONFIG_HOME="$s/config" XDG_DATA_HOME="$s/data"
export MEGA_CHECKS_DIR="$s/checks" MEGA_CHECK_BIN="$s/checks/mega" MEGA_CHECK_PORT=21986
mkdir "$TMPDIR" "$XDG_STATE_HOME" "$XDG_CONFIG_HOME" "$XDG_DATA_HOME" "$MEGA_CHECKS_DIR"
git clone --quiet --no-hardlinks -- . "$s/checkout"
git -C "$s/checkout" rev-parse HEAD
```

## Browser

Prepare the inputs inside the sandbox. These are the build steps of `make checks`. The offline settings apply only to this build.

```sh
(
  set -eu
  cd "$s/checkout"
  export GOCACHE="$s/go-build" GOPROXY=off npm_config_offline=true npm_config_audit=false npm_config_update_notifier=false
  make frontend shim checks-deps
  go build -o "$MEGA_CHECK_BIN" ./cmd/mega
)
```

Try the runner inside the sandbox. If it exits 3 without the reason, running `node checks/requests.mjs` directly with the same exports shows the suite's own diagnostic. If the sandbox blocks loopback, request a one-time run of the prepared suite. That approval covers the runner, checkout code and programs it starts outside the sandbox. The check uses the fakes and binds the service to loopback.

```sh
(cd "$s/checkout" && node checks/run.mjs requests)
```

## Go

Use a fresh clone and wait past Go 1.27.4's two-second cutoff for indexing recent files. Compare the same package twice, with a private cache that starts empty. The tests run each time. Record each result and check whether a failure really names the build cache.

```sh
(
  set -eu
  git clone --quiet --no-hardlinks -- . "$s/model"
  cd "$s/model"
  go env GOCACHE
  sleep 3
  for attempt in 1 2; do
    go test -count=1 ./internal/model || echo "default cache exit $?"
    GOCACHE="$s/empty-at-start" go test -count=1 ./internal/model
  done
)
```

## Cleanup and count

Remove just the printed scratch directory with the normal permission checks. Count cleanup separately. If the operator has requested an offline survey, the following optional check counts recorded shell permission requests mentioning that directory in the command or working directory. Run it from a fresh shell with `s` set to that exact path and `data` set to the authorized data directory. It prints no commands. An unrecorded run or a command using only a relative path may be missed.

```sh
rg -F --no-filename --glob events.jsonl "${s:?}" "${data:?}/conversations" |
  jq -r --arg s "$s" '
    select(.kind == "request" and .req.kind == "permission" and .req.payload.tool == "shell")
    | .req.payload.input
    | select((.command // "" | contains($s)) or (.cwd // "" | startswith($s)))
    | if .command | contains("node checks/run.mjs requests") then "browser"
      elif .command | contains("rm -rf") then "cleanup"
      elif .command | contains("go test") then "Go"
      else "other" end' | sort | uniq -c
```

## How often did cleanup and checks come up together?

For the [historical survey](README.md#shell-requests-by-sandbox), run from the repository root with `DATA` replaced by the authorized data directory. The first comparison counts overlapping turns. The last line checks the paths. See the [results](../../docs/journal/2026-12-16.md#what-the-cleanup-requests-would-remove).

```sh
PYTHONPATH=probes/codex python3 -B - DATA --before 2026-12-15T11:14:00-05:00 --shell <<'PY'
import contextlib, io, runpy
import cleanup_requests
from shell_requests import CHECK_COMMAND
with contextlib.redirect_stdout(io.StringIO()):
    scope = runpy.run_path("probes/codex/approvals.py")
survey = scope["shells"]
records = [r for r in survey.completed if r.sandbox == "workspace-write" and r.month == "2026-12"]
cleanup = [r for r in records if "rm mentioning /tmp" in r.signals]
turns = {r.turn_number for r in cleanup}
print(len(records), len(cleanup), len(turns))
for signal in (CHECK_COMMAND, "browser", "browser or loopback/socket", "Go with cache mention"):
    matches = {r.turn_number for r in records if signal in r.signals}
    print(signal, "overlapping turns", len(turns & matches), "rm requests on those turns", sum(r.turn_number in matches for r in cleanup))
cleanup_requests.report(scope["args"].data, survey, cleanup, scope["args"].before)
PY
```

`cleanup_requests.py` looks for an unambiguous command and working directory in the same conversation before the cutoff. For each request it compares the leading `rm` operands to earlier activity, including previous turns. It recognizes the literal paths and simple PNG brace list in this sample. It never runs a logged command or visits a target path.

The evidence comes from completed shell records and native image views. The study must have run with the matching `TMPDIR` before a view of a targeted PNG. The other signals are two `rsync` destinations, an `XDG_STATE_HOME` below the target in a command mentioning a test, or the directory printed by a command containing both `mktemp` and `git clone`. Unrecognized or ambiguous requests count as unclassified. These matches cannot establish exclusive ownership, the contents at deletion time or the operator's decision.
