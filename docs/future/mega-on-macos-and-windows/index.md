---
title: mega on macos and windows
state: pending
created: 2026-11-13
tags: [story, spike]
---

Find out what it takes to run mega on a Mac, on Michael's Windows development machine under Cygwin, and inside WSL2. Keep the evidence for each separate. A [central page](../../current/mega.md#central) on any of them can already reach another machine. The question here is running the environment service and its harnesses on the machine itself.

## macOS

There is a local Mac user. In November 2026, pull request 2 (`b176718`) got the build and `mega version` working on darwin/arm64 with Go 1.27.4 and Node 24. It split the ctime and terminal requests by OS. Recheck on the current tree. A successful build still leaves two questions about actual use.

- **What survived a stop?** Codex and pi check for descendants through Linux's `/proc`. On a Mac that listing is unavailable. Mega reports an unchecked stop when it cannot read the listing. That path was tested with an unreadable listing on Linux. Try a Darwin process listing against `TestDescendantsOutlivingTheirParentAreReported` first.
- **What survived an activation timeout?** `TestATimedOutActivationRefusesTheLaunch` took twenty seconds. Check whether an interactive zsh puts a backgrounded job outside the shell's process group.

The other reported failures were Linux terminal requests in `internal/environ/tty_test.go`, a desktop integration test on a platform where integration is refused, and temporary paths spelled with and without `/private`.

A reporting macOS CI job could expose failures as annotations, run the browser checks with fakes, and check harness discovery without logins. A person with a Mac is needed to try their own shell, paths and stores, native trust, a conversation per harness, the tray and daily use. Keep the [platform notes](../../current/getting-started.md#platforms) in step with what has actually run. Michael commits and pushes as usual.

## Windows with Cygwin

Michael's development shell is Cygwin. Investigate a native Windows Go program started from that shell. The following is a starting list from reading the code on 2026-12-02. No Windows run established it.

- Cross-build for `windows/amd64` and record the first failures. Check the registry lock, ctime and termios files, the launcher and tray.
- Check how the Cygwin login shell presents `PATH` and checkout paths to a Windows process. Establish how each harness is installed and which names it uses for settings, session stores and the checkout during discovery, adoption and exact-id resume.
- Work out how to stop an activation, a runtime and its descendants, and tell what survived. Cover the timeout in the environment resolver and all three adapters. Decide what to support and where to report that a check is unavailable.

## Windows with WSL2

Run mega and the harnesses inside a fresh Linux installation and open the page from the Windows browser. Try loopback forwarding, real logins and a conversation. Compare a checkout inside Linux with one on the Windows filesystem. The Ubuntu installation rehearsal never reached this case.

[Window mode](../dfw-window-mode/index.md) is a separate question. A working webview on Windows would tell us little about native process handling.
