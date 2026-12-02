---
title: a checks suite empties its scratch before it knows its port is free
state: evaluating
created: 2026-11-24
tags: [defect]
---

`suite()` in `checks/lib/mega.mjs` removes `<checks root>/<suite>/` before `start()` asks whether something already answers on the port. A second `make checks` on the same machine, with the default `CHECKS_DIR`, therefore deletes the HOME, checkouts and data of a suite the first is running, and only then refuses for the port. Check the port first, and empty the directory only once the suite knows it will run.

## why

Found on 2026-11-24 while looking for the cause of "the dialogs suite crashes on a first full run", which turned out to be something else. Nothing is known to have hit it. A gate run beside a terminus review, or beside another session's gate, is the way it would: the second run's suites each fail fast on the port and take the first run's scratch with them as they go.

## the batch before v0.1.1, 2026-12-02

One of five small fixes built as one handoff. The batch's rule and gates are on `a-build-with-uncommitted-changes-says-the-tags-version`. Read against the tree on this date: `suite()` still removes the directory before anything asks about the port.

- **The port is asked first.** `suite()` empties its directory only once it knows the suite will run. It is a change of order in `checks/lib/mega.mjs`.
- **Tried by hand once,** with something listening on the port and a file in the suite's directory, and said in the report. No test is kept for it.
