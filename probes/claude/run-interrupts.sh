#!/usr/bin/env bash
# run-interrupts.sh [EXEC]
#
# the record Claude Code writes when a turn is interrupted (2026-11-30, for
# claudes-interruption-record-is-adopted-as-a-prompt). three fresh sessions
# in the fixture, each interrupting its first turn and then sending a second
# prompt in the same run:
#   permission  a Bash approval pending, never answered (int-permission.json)
#   running     a Bash command allowed and running (int-active2.json), a
#               python sleep in the foreground: from 2.1.331 Claude refuses a
#               standalone sleep and backgrounds it
#   text        no tool use, the reply being written (int-text.json)
#
# for each it prints, from the session's transcript, every user record that
# is neither a tool result nor a prompt the probe sent: its flags, the shape
# of its message and its text. nothing else of the transcript is read. it
# then says whether the live stream (the probe's log) and the history reader
# (the SDK's getSessionMessages, which an import reads) carry each such text.
#
# EXEC is the Claude Code build, by default the one claude on PATH points to.
# FIXTURE overrides the fixture (claude-rt1). logs are logs/interrupt-*.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"
F=${FIXTURE:-/home/michael/Repos/q/research/roundhouse-fixtures/claude-rt1}
EXEC=${1:-$(readlink -f "$(command -v claude)")}
STORE=${CLAUDE_CONFIG_DIR:-$HOME/.claude}/projects/$(printf '%s' "$F" | sed 's|[^A-Za-z0-9]|-|g')

echo "build: $("$EXEC" --version 2>&1 | head -n 1) ($EXEC)"
echo "sdk: $(jq -r .version node_modules/@anthropic-ai/claude-agent-sdk/package.json)"
rm -f logs/interrupt-*

probe() { # name scenario flags...
  local name=$1 scenario=$2; shift 2
  node probe.mjs run --cwd "$F" --exec "$EXEC" --permission-mode default --turns "scenarios/$scenario" \
    --log "logs/interrupt-$name.jsonl" "$@" 2>"logs/interrupt-$name.stderr.txt" >"logs/interrupt-$name.summary.json" || true
  local sid
  sid=$(jq -r '.session_id // empty' "logs/interrupt-$name.summary.json")
  echo
  echo "== $name: session ${sid:-none}, results $(jq -c '[.results[].subtype]' "logs/interrupt-$name.summary.json")"
  [[ -n $sid && -f $STORE/$sid.jsonl ]] || { echo "no transcript"; return; }
  # user records in the transcript that are no tool result and no sent prompt.
  jq -c --slurpfile sent "scenarios/$scenario" '
    select(.type == "user")
    | (.message.content) as $c
    | (if ($c | type) == "string" then $c
       else ([$c[] | select(.type == "text") | .text] | join("\n")) end) as $text
    | select(($c | type) == "string" or ([$c[] | select(.type == "tool_result")] | length) == 0)
    | select(($sent[0] | map(if type == "string" then . else .prompt end) | index($text)) == null)
    | {flags: ([to_entries[] | select(.value == true) | .key]),
       origin: (.origin // null),
       message_keys: (.message | keys),
       content: (if ($c | type) == "string" then "string" else [$c[] | .type] end),
       text: $text}' "$STORE/$sid.jsonl" | tee "logs/interrupt-$name.records.jsonl"
  while IFS= read -r enc; do
    text=$(jq -r . <<<"$enc")
    printf 'live stream carries %s: %s\n' "$enc" \
      "$(jq -r --arg t "$text" 'select(.kind == "msg" and .msg.type == "user") | .msg.message.content | if type == "string" then . else (.[]? | select(.type == "text") | .text) end | select(. == $t)' "logs/interrupt-$name.jsonl" | wc -l)"
    printf 'history reader carries %s: %s\n' "$enc" \
      "$(node probe.mjs messages --session "$sid" --cwd "$F" 2>/dev/null | awk -F'\t' -v t="$text" '$1 == "user" && $3 == t' | wc -l)"
  done < <(jq -c '.text' "logs/interrupt-$name.records.jsonl" | sort -u)
}

probe permission int-permission.json --interrupt-on-permission
probe running int-active2.json --approve '^Bash:.*time\.sleep\(45\)' --interrupt-after-ms 15000
probe text int-text.json --interrupt-after-ms 8000
