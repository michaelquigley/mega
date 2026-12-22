#!/usr/bin/env bash
#
# install mega from its archive as an operator would, in empty directories
# with a home of its own, and ask its Claude bridge for the stored sessions.
# usage: ci/smoke.sh ARCHIVE
#
# setup runs the real npm and installs the real Agent SDK. Claude Code is
# internal/harness/claude/fakebuild, which only says its version, and there
# are no credentials: listing sessions needs neither. mega listens on
# 127.0.0.1:${MEGA_SMOKE_PORT:-18490}.
#
set -euo pipefail

repo=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
archive=$(realpath "$1")
url=http://127.0.0.1:${MEGA_SMOKE_PORT:-18490}
scratch=$(mktemp -d)
pid=""
finish() {
  code=$?
  [[ -z $pid ]] || { kill "$pid" 2>/dev/null || true; wait "$pid" || true; }
  [[ $code == 0 ]] || cat "$scratch"/{mega.out,home/.local/state/mega/mega.log} 2>/dev/null || true
  rm -rf -- "$scratch"
  exit "$code"
}
trap finish EXIT
mkdir -p "$scratch"/{app,bin,empty,checkout,home}
claude=$scratch/home/.local/share/claude/versions/2.1.354
(cd "$repo" && go build -o "$claude" ./internal/harness/claude/fakebuild)

tar -xzf "$archive" -C "$scratch/app"
# node and npm alone: the directory they are installed in may hold harnesses.
ln -s "$(command -v node)" "$(command -v npm)" "$scratch/bin/"
path=$scratch/bin:/usr/bin:/bin
echo "export PATH=\"$path\"" >"$scratch/home/.profile"
cat >"$scratch/mega.yaml" <<YAML
listen: ${url#http://}
data: $scratch/data
claude:
  executable: $claude
environment:
  shell: /bin/bash
YAML
cd "$scratch/empty"
mega() { env -i PATH="$path" HOME="$scratch/home" "$scratch/app/mega" "$@" --config "$scratch/mega.yaml"; }

mega version
mega setup claude
env -i PATH="$path" HOME="$scratch/home" "$scratch/app/mega" --config "$scratch/mega.yaml" >"$scratch/mega.out" 2>&1 &
pid=$!
for _ in $(seq 100); do
  kill -0 "$pid"
  ! curl -fs "$url/api/version" >"$scratch/version.json" || break
  sleep 0.2
done
# what the running build says of itself is what the archive's record says.
jq -e --slurpfile record "$scratch/app/build.json" \
  '{version, commit, target} == ($record[0] | {version, commit, target})' "$scratch/version.json"

project=$(curl -fsS -H 'Content-Type: application/json' -d "{\"name\":\"smoke\",\"checkout\":\"$scratch/checkout\"}" "$url/api/projects" | jq -r .id)
found=$(curl -sS "$url/api/projects/$project/discover?harness=claude")
printf 'the bridge on an empty store: %s\n' "$found"
jq -e '.sessions == []' <<<"$found"
