---
stages:
  - uptime
mercurius: ready_to_build s_KFRqkz7OhXox
---

# Uptime on Environments

Build the [design](design.md) in one stage, [stage 1, Uptime](stages/uptime.md). Keep the reporting change and the page that reads it together so a restart on the same build can be tried end to end.

Follow [AGENTS.md](../../../AGENTS.md). Work with disposable builds, checkouts, data, XDG directories and loopback listeners. Keep a build of the starting revision for the two upgrade orders. Leave Michael's services, desktop launchers and systemd units alone.

The [UI nitpicks](../ui-nitpicks/index.md) touch the same header and version display. Keep that work separate. Give central's uptime its own text so it still makes sense if the healthy connection message goes away.

Record progress and the actual Terminus result in the stage file, and the evidence in the day's journal. Leave the directory in place for Michael's review and evaluation.
