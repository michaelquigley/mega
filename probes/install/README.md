# Installing mega without a checkout

These checks cover [installing the Claude Agent SDK](../../docs/current/mega.md#setting-up-claude) and [switching depot entries](../../docs/current/mega.md#installing-from-a-push-depot). Run each block in Bash from the root of mega on Linux amd64. [`checks/install/rehearse.mjs`](../../checks/install/rehearse.mjs) rehearses an upgrade through a depot using archives it packs locally with the same script as CI.

## How much of the SDK do we need?

Use the npm cache from an earlier shim install. The shim's tests use a fake SDK. The last two commands import the real SDK and read an empty session store. Neither launches a conversation.

```bash
(
  set -eu
  scratch=$(mktemp -d /tmp/mega-sdk.XXXXXXXX)
  trap 'rm -rf -- "$scratch"' EXIT
  mkdir "$scratch"/{shim,empty,home}
  cp shim/claude/{package.json,package-lock.json,shim.mjs,shim.test.mjs} "$scratch/shim/"
  cache=$(npm config get cache)
  export HOME="$scratch/home" CLAUDE_CONFIG_DIR="$scratch/home/.claude"
  cd "$scratch/shim"
  npm ci --cache "$cache" --logs-dir "$scratch" --offline --omit=optional --ignore-scripts --no-audit --no-fund
  du -sh node_modules
  ls -1 node_modules/@anthropic-ai/
  node --test
  node shim.mjs list --cwd "$scratch/empty"
  node shim.mjs messages --session 00000000-0000-4000-8000-000000000000 --cwd "$scratch/empty"
)
```

## Two depot names, one executable name

Give each depot entry a different file called `mega`. Give both the same build identity to make a mix-up visible. Switch twice with the same install path and state directory. The second switch tests a client that has already seen both builds. The files hold their depot names and are never executed. Finally compare the metadata shown for the lowercase fields used by CI with a vendored copy.

```bash
(
  set -eu
  scratch=$(mktemp -d /tmp/mega-depot.XXXXXXXX)
  trap 'rm -rf -- "$scratch"' EXIT
  cd "$scratch"
  export HOME="$scratch/home" XDG_CONFIG_HOME="$scratch/config"
  for name in mega-ci mega-release; do
    dir="$PWD/depot/$name/builds/aabbccdd"
    mkdir -p "$dir/linux-amd64"
    printf '%s\n' "$name" > "$dir/linux-amd64/mega"
    printf '{"short":"aabbccdd","message":"%s","time":"2026-12-22T00:00:00Z","run_number":3}\n' "$name" > "$dir/build.json"
    printf 'aabbccdd.100\n' > "depot/$name/latest"
    printf 'depot: %s/depot\ninstall_path: %s/bin\nstate_dir: %s/state\nbuilds:\n  - name: %s\n' "$PWD" "$PWD" "$PWD" "$name" > "$name.yaml"
  done
  for name in mega-ci mega-release mega-ci; do
    push sync --config "$PWD/$name.yaml"
    cmp "depot/$name/builds/aabbccdd/linux-amd64/mega" bin/mega
    push status --config "$PWD/$name.yaml"
    cat bin/mega
  done
  push list mega-ci --config "$PWD/mega-ci.yaml"
  push vendor "$PWD/bin/mega" mega --version v0.1.4 --message sample --config "$PWD/mega-ci.yaml"
  push list mega --config "$PWD/mega-ci.yaml"
)
```
