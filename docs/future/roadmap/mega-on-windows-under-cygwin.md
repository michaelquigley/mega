---
title: mega on windows under cygwin
state: researching
created: 2026-12-02
tags: [story, spike]
---

Find out what it takes for mega to run on Michael's Windows development environment, which is Cygwin and not WSL2, and what of it is worth building.

Michael, 2026-12-02: "it would probably be smart to get this working on windows as we have a development environment on windows", and, asked whether that work runs inside WSL2 or natively: "my development environment uses cygwin." Captured by the planning agent. `mega-on-macos-and-windows` covers Windows only as WSL2 and says native Windows "is a separate card when someone needs it". This is that card.

## what cygwin means for mega

None of this has been observed; it is what to expect, and the spike checks it.

- **Go has no Cygwin target.** A mega built for Windows is a native Windows program started from a Cygwin shell. It sees Windows paths, not Cygwin's.
- **So it is the native Windows work,** with one thing added: the operator's shell, and so his project environments, are Cygwin's.

## what in the tree is unix only

Read on 2026-12-02 by searching for the calls, not by building:

- **The data directory's lock:** `internal/registry/lock.go`.
- **Process groups, signals and the listing of leftover processes** in all three adapters: `internal/harness/claude`, `internal/harness/codex`, `internal/harness/pi` and `internal/harness/versions.go`. The listing reads `/proc`, which is also macOS's gap.
- **Project environments:** `internal/environ/resolve.go` runs the operator's login shell in a session of its own and kills its process group on a timeout.
- **Two per-OS files that have no Windows form:** `cmd/mega/termios_*.go` and `internal/service/ctime_*.go`.
- **The desktop launcher** is Linux only by design. The tray comes from `dfw`, and what it does on Windows is not known.

## the spike

Recorded in the capability report, with versions:

- **How each harness runs there today:** whether Michael's Claude Code, Codex and pi on that machine are Windows programs or run inside Cygwin, where each keeps its sessions and settings, and how each names a checkout's path. Discovery, adoption and exact-id resume all read those.
- **How far a Windows build gets:** which packages compile for `windows/amd64`, and which tests pass.
- **What a project environment is there:** whether running Cygwin's login shell from a Windows program gives an environment the harnesses can be started in, and what form `PATH` arrives in.
- **What honest runtime state needs:** a way to stop a process and what it started, and to see what outlived it, without process groups or `/proc`.

## to settle

- **Whether mega runs on that machine at all,** or his Linux mega reaches the work there another way. `central-application` is the long answer to a second environment; this card is the short one.
- **How much of the Unix behaviour is rebuilt and how much refused.** The macOS half already has a refusal that says leftover processes could not be checked.

## kin

`mega-on-macos-and-windows`, whose macOS half shares the process listing. `mega-installs-without-its-checkout`, for a build someone can install. `dfw-window-mode`, which needs each platform's webview.
