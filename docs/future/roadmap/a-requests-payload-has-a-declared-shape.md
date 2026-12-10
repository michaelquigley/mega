---
title: a request's payload has a declared shape
state: researching
created: 2026-12-09
tags: [enhancement]
---

Declare, on the service's side, what a request's payload holds, so that it is plain which names are mega's own and which would be a harness's leaking through.

## why

Michael, 2026-12-09, after two batches of small defects each left more behind: "we're going to need to figure out how stop the peppering of symptoms and go after root causes."

This is the root cause behind one family of them. Captured by the planning agent.

## the root cause

`model.Request.Payload` is opaque, `any`. Each of the three adapters builds it by hand, as a map with string keys. The only place its shape is written down is the page's own type, `RequestPayload` in `ui/src/types.ts`, which is the reader and not the authority.

So nothing on the service's side says what a payload may hold. A name in it is mega's or the harness's depending on who is reading. `protocol-confined-to-adapters` forbids a harness's field name outside its adapter, and a reviewer has no contract to tell the two apart, so it raises each name the harness also uses.

## the instances so far

- **`multiSelect` on a question,** which is Claude's word: raised as blocking on 2026-12-09. The Claude adapter now builds the question's shape itself, under today's names. The page still reads the name.
- **`dialog` on a pi dialog,** whose values `select`, `input` and `editor` are pi's method names, copied by the adapter and matched by the requests suite: raised as blocking on terminus pass `3f29d8d58288`, listed, not fixed.
- **The guide says "Everything is JSON with `snake_case` keys",** and a question holds `multiSelect`: raised as advisory on the same pass, and worded around.

## what the design already says

The seam census in `docs/current/design.md` has this row, with its call left open: "Model / transport, model / render: Protocol stays inside adapters; shared view types wait for grounded consumers." The consumers are grounded now. Three adapters build the same question, and one page reads six of its fields.

## what to settle

- **Whether the payload gets types in `internal/model`,** one for each kind a request has: a permission, a question, a form, a pi dialog. The adapters would fill them and the page's type would follow them.
- **That the names on the wire stay as they are.** A request's payload is recorded in the event log, so a rename owes a conversion or a stated rule. Declaring the shape under today's names changes nothing a log holds.
- **Whether a declared name may be a word a harness also uses.** `multiSelect` and `select` would then be mega's by declaration.

## what follows it

Once it is built, `protocol-confined-to-adapters` in the canon can point at the declared shape: a declared field is mega's own, and anything else in a payload is a finding. The open row in the seam census gets its call.

## not this card

Renaming a field because a review named it. An instance is listed here, and waits for the answer.
