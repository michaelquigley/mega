---
title: the round trips answer questions they did not check
state: inbox
created: 2026-12-08
tags: [defect]
---

Two of the harness round trips in `internal/e2e` answer "Blue" to whatever is pending, without first checking that it is the question the test asked or that "Blue" is among its choices.

Captured by the planning agent from a terminus finding, so that it has a home now that the card that held listed findings is closed.

## what was found

Raised as blocking under `permissions-never-weakened` on pass 4 of the page batch (`a7210dc91afa`), on 2026-12-08. The batch changed nothing in `internal/e2e`; the files are as `4db50a8` left them.

- **Codex,** `codex_test.go`: it checks that the first thing pending is a question with at least one part, then answers "Blue" under that part's title. It does not check that it is the colour question, or that "Blue" is offered.
- **pi,** `pi_test.go`: it accepts a dialog with any title and answers "Blue". The model words that title, so the title cannot be matched; what can be checked is that "Blue" is among the select's choices.
- **Claude,** `claude_test.go`, checks its question first. It is the form the other two would take.

## what it comes to

No permission is weakened: these are answers to questions the tests ask themselves, on disposable fixtures, and no tool approval is involved. An unexpected question would be answered "Blue" and the trip would fail at its reply check, not pass. So the gap is a failure reported one step late and for the wrong reason.

## the fix, as the implementer named it

Before answering, assert what can be asserted: for Codex, the colour question and "Blue" among its choices; for pi, "Blue" among the choices. Then `make e2e` for those two harnesses, which costs model turns, and is why this was not worked in a batch that changed nothing an adapter does.

## declined, and why

The same finding asked that Claude's trip answer through the HTTP route and not `svc.Answer`. The round trips test what mega asks of each harness; the route has its own tests in `internal/server`. Which layer a round trip drives is a separate question, and is not on this card.
