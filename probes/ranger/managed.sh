#!/usr/bin/env bash
# the Ranger mega runs, with the real ranger: a scratch mega with Ranger
# enabled starts it with its first project, hands it a second without a
# restart, restarts it onto another build, and stops it as mega stops.
#
#   probes/ranger/managed.sh [parent]        # scratch in <parent>/mega-ranger-managed, default $TMPDIR
#
# RANGER_SRC names the ranger checkout (default ../ranger beside mega). its
# HEAD is exported into the scratch and built there twice, stamped
# v0.1.98-probe and v0.1.99-probe, with the checkout's built ui/dist copied
# in; the checkout itself is only read. nothing is installed. the scratch
# mega listens on 127.0.0.1:${MEGA_PROBE_PORT:-18620}, with its own HOME,
# XDG directories and data, and SHELL=/bin/sh.
set -euo pipefail

here=$(cd "$(dirname "$0")/../.." && pwd)
src=${RANGER_SRC:-$here/../ranger}
# the probe's own directory under the parent given, so only what it made
# before is ever removed.
scratch=${1:-${TMPDIR:-/tmp}}/mega-ranger-managed
port=${MEGA_PROBE_PORT:-18620}
url=http://127.0.0.1:$port

fail() { echo "FAIL $*"; exit 1; }
pass() { echo "ok   $*"; }

[ -d "$src/ui/dist" ] || fail "no built ui/dist in '$src'; build ranger's UI there first"
rm -rf "$scratch"
mkdir -p "$scratch"/{src,a,b,bin,home,state,config,data-xdg,checkouts}

# ranger's HEAD, never its working tree, with the UI it built.
git -C "$src" archive HEAD | tar -x -C "$scratch/src"
cp -r "$src/ui/dist" "$scratch/src/ui/dist"
hash=$(git -C "$src" rev-parse --short=8 HEAD)
for v in a:v0.1.98-probe b:v0.1.99-probe; do
  (cd "$scratch/src" && go build -o "$scratch/${v%%:*}/ranger" \
    -ldflags "-X github.com/michaelquigley/push/build.Version=${v#*:} -X github.com/michaelquigley/push/build.Hash=$hash" ./cmd/ranger)
done
ln -s "$scratch/a/ranger" "$scratch/bin/ranger"
(cd "$here" && go build -o "$scratch/mega" ./cmd/mega)
pass "built ranger $hash twice and mega, into $scratch"

# two disposable checkouts, each with a v1 roadmap of one card.
for name in alpha beta; do
  mkdir -p "$scratch/checkouts/$name/docs/future/roadmap"
  printf -- '---\ntitle: a card in %s\nstate: inbox\n---\n\nIt lives in %s.\n' "$name" "$name" >"$scratch/checkouts/$name/docs/future/roadmap/a-card-in-$name.md"
  git -C "$scratch/checkouts/$name" init -q
done

cat >"$scratch/mega.yaml" <<EOF
listen: 127.0.0.1:$port
data: $scratch/data
name: probe
ranger:
  enabled: true
  binary: $scratch/bin/ranger
EOF

# the probe registers checkouts, so it must talk only to the mega it starts.
! curl -sf "$url/api/state" >/dev/null || fail "something already answers on port $port; set MEGA_PROBE_PORT to a free one"
HOME=$scratch/home XDG_STATE_HOME=$scratch/state XDG_CONFIG_HOME=$scratch/config XDG_DATA_HOME=$scratch/data-xdg SHELL=/bin/sh \
  "$scratch/mega" --config "$scratch/mega.yaml" >"$scratch/mega.out" 2>&1 &
mega=$!
trap 'kill $mega 2>/dev/null || true' EXIT
for _ in $(seq 100); do curl -sf "$url/api/state" >/dev/null && break; sleep 0.1; done
kill -0 $mega 2>/dev/null && curl -sf "$url/api/state" >/dev/null || fail "the scratch mega did not come up; $scratch/mega.out has what it said"

ranger() { curl -sf "$url/api/version" | python3 -c 'import json,sys; r=json.load(sys.stdin).get("ranger"); print(r["state"], r.get("build",""), r.get("reason",""))'; }
await() { for _ in $(seq 150); do [[ "$(ranger)" == "$1"* ]] && return 0; sleep 0.1; done; fail "ranger is '$(ranger)', want '$1'"; }
pids() { pgrep -f "serve --config $scratch/data/ranger/ranger.yaml" | sort | tr '\n' ' ' || true; }
announced() { grep -o "running, build '[^']*', serving [0-9]* projects at '[^']*'" "$scratch/state/mega/mega.log" | tail -1 | sed -E "s/.* at '([^']*)'/\1/"; }
index() { curl -sf "$(announced)/api/v1/projects" | python3 -c 'import json,sys; print(" ".join(sorted(p["name"] for p in json.load(sys.stdin)["projects"])))'; }

await idle
[ -z "$(pids)" ] || fail "a Ranger runs with no project: $(pids)"
pass "enabled with no project: idle, nothing running"

register() { curl -sf -X POST -H 'Content-Type: application/json' -d "{\"name\":\"$1\",\"checkout\":\"$scratch/checkouts/$1\"}" "$url/api/projects" | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])'; }
alpha=$(register alpha)
await "running v0.1.98-probe [$hash]"
first=$(pids)
[ "$(index)" == "$alpha" ] || fail "index '$(index)', want '$alpha'"
pass "the first project started ranger v0.1.98-probe [$hash] (pid $first), whose index names it by its mega id"

beta=$(register beta)
for _ in $(seq 50); do [ "$(index)" == "$(printf '%s\n' "$alpha" "$beta" | sort | tr '\n' ' ' | sed 's/ $//')" ] && break; sleep 0.1; done
[ "$(index)" == "$(printf '%s\n' "$alpha" "$beta" | sort | tr '\n' ' ' | sed 's/ $//')" ] || fail "index '$(index)' after the second project"
[ "$(pids)" == "$first" ] || fail "the second project restarted ranger: $first then $(pids)"
pass "the second project reached ranger's next index read, same process"
cards=$(curl -sf "$(announced)/api/v1/projects/$beta/board" | grep -o 'a card in beta' | head -1 || true)
[ "$cards" == "a card in beta" ] || fail "beta's board does not hold its card"
pass "beta's board comes from beta's checkout"

ln -sfn "$scratch/b/ranger" "$scratch/bin/ranger"
[[ "$(ranger)" == "running v0.1.98-probe"* ]] || fail "installing a build changed the shown one"
restarted=$(curl -sf -X POST "$url/api/ranger/restart")
[[ "$restarted" == *"v0.1.99-probe [$hash]"* ]] || fail "restart answered $restarted"
second=$(pids)
[ "$second" != "$first" ] && ! kill -0 $first 2>/dev/null || fail "the old ranger outlived the restart"
pass "restart answered v0.1.99-probe [$hash], pid $second; the old one is gone"

started=$(curl -sf -X POST "$url/api/ranger/start")
[ "$(pids)" == "$second" ] || fail "start replaced a running ranger"
pass "start leaves a running ranger alone: $started"

kill -INT $mega
wait $mega || true
trap - EXIT
[ -z "$(pids)" ] || fail "ranger outlived mega: $(pids)"
grep -q '"msg":"ranger: stopped, as mega stops"' "$scratch/state/mega/mega.log" || fail "mega's log does not say it stopped ranger"
pass "mega's orderly stop stopped ranger"
grep -c '"msg":"ranger: says: ' "$scratch/state/mega/mega.log" | sed 's/^/     ranger stderr lines relayed to mega.log: /'
