---
title: a killed claude says what it was running
state: researching
created: 2026-12-17
tags: [enhancement, spike]
log:
  - stamp: 2026-12-17
    note: found on twentytwo — docs/journal/2026-12-17.md, "Two failures on twentytwo"
---

When Claude dies in the middle of a turn, the error line should name the tool call that was in flight, and say whether anything that call started is still running.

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

## naming the call

The service can find it without help from the harness: a `tool_use` in the open turn with no `tool_result`. There may be several, and there may be none.

Say what was running, and never that it was the cause. Mega sees the signal and not who sent it. Keep the harness's own text, and do not guess at memory.

## whether it is still running

Mega checks for leftovers in the shim's process group (`GroupSurvivors`, from `read` in `internal/harness/claude/runtime.go`). The comment there says what Claude starts joins that group. On 2.1.346 Claude itself is in it, but each Bash command gets a session and group of its own. So a command that outlives Claude is never looked at, and the exit does not mention it.

The Codex adapter has the same problem with its sandbox. It notes the processes under the app-server at each interrupt and close. A sudden death gives no such moment, so Claude needs something else.

**Not known:** whether a command does outlive a killed Claude. Try that first, in a disposable fixture and a new session: start a long command, SIGKILL that Claude, and see what is left. If nothing survives, only the comment needs correcting.

## to settle

Whether the second half is worth building. This is the first time it has been seen, and naming the call is useful without it.
