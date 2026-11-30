#!/usr/bin/env bash
# run-worktree.sh [EXEC]
#
# where Claude Code reads settings.local.json for a session in a linked git
# worktree and a submodule (2026-11-29, for harden-requests-stops-and-restarts,
# pass 7 item 2).
# the settings documentation says the local file is read at the repository
# root, and for a worktree at the main checkout's root, the root winning over
# the starting directory. P1 to P4 (2026-11-09) observed the ordinary
# repository; this observes the worktree.
#
# it makes a detached worktree of the fixture under a scratch directory, runs
# five one-turn sessions with no permission mode, each with its own temporary
# settings.local.json files, and reports the mode system/init names. then, for
# the other checkout whose .git is a file, it makes a scratch superproject with
# a clone of the fixture as a submodule, and runs two more. the probe's policy
# denies any tool request, and the prompt needs none. the main checkout's
# settings.local.json must not exist beforehand; it is removed afterwards, and
# so are the worktree and the scratch directory, which holds the superproject.
#
# EXEC is the Claude Code build, by default the one claude on PATH points to.
# FIXTURE overrides the fixture (claude-rt1). logs are logs/worktree-*.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
F=${FIXTURE:-/home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1}
EXEC=${1:-$(readlink -f "$(command -v claude)")}
SCRATCH=$(mktemp -d /tmp/mega-wt-probe.XXXXXX)
WT=$SCRATCH/claude-rt1-wt
MAIN_LOCAL=$F/.claude/settings.local.json

[[ -e $MAIN_LOCAL ]] && { echo "$MAIN_LOCAL exists; refusing to touch it" >&2; exit 2; }
cleanup() {
  rm -f "$MAIN_LOCAL"
  git -C "$F" worktree remove --force "$WT" 2>/dev/null || true
  git -C "$F" worktree prune
  rm -rf "$SCRATCH"
}
trap cleanup EXIT

echo "build: $("$EXEC" --version 2>&1 | head -n 1) ($EXEC)"
echo "sdk: $(jq -r .version node_modules/@anthropic-ai/claude-agent-sdk/package.json)"
git -C "$F" worktree add --detach "$WT" HEAD >/dev/null 2>&1
mkdir -p "$WT/sub"
echo "worktree: $WT, .git is a $(stat -c %F "$WT/.git")"

local_mode() { mkdir -p "$1/.claude" && printf '{"permissions":{"defaultMode":"%s"}}\n' "$2" >"$1/.claude/settings.local.json"; }
clear_all() { rm -f "$MAIN_LOCAL" "$WT/.claude/settings.local.json"; }

probe() { # name cwd description
  local name=$1 cwd=$2 desc=$3
  node probe.mjs run --cwd "$cwd" --exec "$EXEC" --turns scenarios/mode-omitted.json \
    --log "logs/worktree-$name.jsonl" 2>"logs/worktree-$name.stderr.txt" >"logs/worktree-$name.summary.json" || true
  printf '%s | %s | %s | %s | %s\n' "$name" "$desc" "${cwd#$SCRATCH/}" \
    "$(jq -r '.init.permissionMode // "no init"' "logs/worktree-$name.summary.json")" \
    "$(jq -r '.session_id // "-"' "logs/worktree-$name.summary.json")"
  clear_all
}

rm -f logs/worktree-*
echo "probe | setting | session started in | mode | session"
local_mode "$F" plan
probe w1 "$WT" "main checkout's settings.local.json names plan"
local_mode "$WT" plan
probe w2 "$WT" "the worktree's own settings.local.json names plan"
local_mode "$F" plan; local_mode "$WT" acceptEdits
probe w3 "$WT" "main names plan, the worktree's own names acceptEdits"
local_mode "$F" plan
probe w4 "$WT/sub" "main checkout's settings.local.json names plan"
local_mode "$WT" plan
probe w5 "$WT/sub" "the worktree root's settings.local.json names plan"

# a submodule: its .git is a file naming the superproject's .git/modules.
SUPER=$SCRATCH/super
git init -q "$SUPER"
git -C "$SUPER" -c protocol.file.allow=always submodule --quiet add "$F" rt1 2>/dev/null
git -C "$SUPER" -c user.name=probe -c user.email=probe@localhost commit -qm super
mkdir -p "$SUPER/rt1/inner"
echo "submodule: $SUPER/rt1, .git is a $(stat -c %F "$SUPER/rt1/.git")"
local_mode "$SUPER/rt1" plan
probe w6 "$SUPER/rt1/inner" "the submodule root's settings.local.json names plan"
rm -f "$SUPER/rt1/.claude/settings.local.json"
local_mode "$SUPER" plan
probe w7 "$SUPER/rt1" "the superproject root's settings.local.json names plan"
rm -f "$SUPER/.claude/settings.local.json"
