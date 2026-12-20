---
title: a killed claude says what it was running
state: researching
created: 2026-12-17
tags: [enhancement]
log:
  - stamp: 2026-12-17
    note: found on twentytwo — docs/journal/2026-12-17.md, "Two failures on twentytwo"
---

When Claude dies in the middle of a turn, show which tool calls had no recorded result alongside the runtime error.

## why

On December 17 at 11:17:33, a conversation on `twentytwo` ended with:

> Runtime error: the runtime exited during a turn: exit status 1: Claude Code process terminated by signal SIGKILL

That reads as a crash in Claude, mega or the machine. It took two reads of the host's logs to find the likely cause: Claude's own command. The log already held the clue, a Bash call with no result, 72 seconds before the death.

## what happened

The agent was testing that a killed test worker leaves no watcher behind. Its command looked up the worker like this:

```sh
p=$(pgrep -f "watch.cjs --watch" | head -1)
w=$(ps -o ppid= -p $p)
kill -9 $w
```

`pgrep -f` matches whole command lines, and the shell running this has the pattern in its own. So the first match is that shell, and its parent is Claude. The same lookup, with no kill, was repeated on `fortyfive` under Claude Code 2.1.346: it matched the agent's shell, whose parent was `claude`.

The pid that was killed was not seen, so this is the likely cause and not a recorded one. The kernel and `systemd-oomd` logged no kill. Mega and the Agent SDK are ruled out by how each ends a process.

Mega cannot prevent this. Which commands run is for Claude's permissions to decide.

## Unfinished calls, settled 2026-12-19

Keep Claude's own error text. For each `tool_use` in the interrupted turn with no matching `tool_result`, show the tool's existing summary under the error. If every call has a result, leave the error alone. Ignore calls from earlier turns.

Use “No result recorded” as the [tool row](../../../ui/src/components/EventList.tsx) does. Mega sees the signal. It cannot tell who sent it, whether the call caused the exit or whether the command is still running.

## Deferred until a surviving process causes trouble

Mega checks for leftovers in the shim's process group (`GroupSurvivors`, from `read` in `internal/harness/claude/runtime.go`). The comment there says what Claude starts joins that group. On 2.1.346 Claude itself is in it, but each Bash command gets a session and group of its own. So a command that outlives Claude is never looked at, and the exit does not mention it.

The Codex adapter has the same problem with its sandbox. It notes the processes under the app-server at each interrupt and close. A sudden death gives no such moment, so Claude needs something else.

Whether a command outlives a killed Claude remains open. Michael deferred the investigation and any additional process tracking. If a surviving command causes trouble in ordinary use, reproduce it in a disposable fixture with a new session before deciding what to track.
