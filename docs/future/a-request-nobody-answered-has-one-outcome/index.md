---
title: a request nobody answered has one outcome
state: horizon
created: 2026-11-30
tags: [story]
---

Use one outcome for a request nobody answered if doing so simplifies the implementation. Michael is happy with that change on those terms (2026-12-19). Keep `answered` and `unconfirmed` distinct. An answer sent without confirmation might have been taken.

## What would get simpler?

Today [the record](../../../internal/model/request.go) distinguishes `aborted`, `expired`, `unanswered` and `lost`. The [pi adapter](../../../internal/harness/pi/runtime.go) sometimes has to choose between them. If an interrupt or exit and a deadline almost coincide, `settleLocked` checks the deadline again so expiry wins. One outcome would remove that choice and the need to pass the reason into that function.

Most of the code still has a job. Pi lets a timed dialog lapse silently, so mega needs the timer to take it off the page and a deadline check to refuse a late answer. A run can still abort or exit with a dialog pending. [Recovery](../../../internal/service/recovery.go) must still close out unresolved requests after a restart.

## What the operator would lose

[History](../../../ui/src/components/EventList.tsx) can say that pi went on after a timeout, that ending the runtime kept the command from running, or that a request was lost on restart. In particular, `unanswered` already tells the reader the command did not run. Reusing that word for every case would make a promise mega cannot keep. Preserving the reasons in another field would bring the distinction back.

Leave the record alone for now. Revisit if a change removes more of the machinery while keeping history truthful. Any change needs a rule for existing logs. Keep relaying pi dialogs. Dropping support for extensions that ask before running a command is a separate product decision.
