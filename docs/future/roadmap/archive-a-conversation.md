---
title: archive a conversation
state: evaluating
created: 2026-12-02
tags: [feature]
---

An operator can archive a conversation. It is kept whole, its log and its native session, and leaves the side panel. Its project's page lists it under "Archived", where it is read or re-activated.

The second of three handoffs from `conversation-metadata`, whose last section, "the shape as settled", holds Michael's rulings. This card is the whole plan; there is no work order.

## why

Removing a conversation is the only way to take it off the list today, and it deletes the log. Michael asked for somewhere to park one on 2026-11-19, and again on 2026-12-01: "slap something like an `archived` tag on a conversation so that we hang onto it, but it's no longer in the active list." Asked whether archived should be a strict state or only hide: "strict is fine."

## what changes

### in the service

- **A conversation holds when it was archived.** `model.Conversation` gains that time, absent while it is active, and the workspace read carries it as `archived_at`. A registry without it reads as nothing archived. That is the stated rule for older registries, and there is no conversion.
- **Archive** is `POST /api/conversations/{id}/archive`, answering 204, in one registry write through the path every other workspace change takes, so every page hears of it.
  - It is refused as `conflict`, with nothing written and saying what holds it, for a conversation whose runtime is in any state but none, or that has a pending request.
  - Unread output does not stop it.
- **Re-activate** is `POST /api/conversations/{id}/reactivate`, answering 204. The conversation is active again, in the place it always had in its project's order.
- **While archived, nothing starts it.** A prompt, a start and a resume are each refused as `conflict`: the conversation is archived, and is re-activated first. Renaming, reading and removing work as they do.
- **It raises no attention.** An archived conversation is not in `NeedsYou`, whatever its log holds, so the tab's title and the tray follow. It never holds the shutdown gate, being at rest.
- **Nothing is written to its log,** and nothing changes in an adapter. Its native session is still held by the conversation, so discovery does not offer it for adoption.

### on the page

- **The side tree, the needs-you list, the rail and a project's rollup mark** are made from active conversations only.
- **A project's page gains an "Archived" section** under its conversations, shown when there is one to show. Each row has the name, the label as it shows today, the harness's mark, when it was archived, and a Re-activate control. Pressing the row opens the conversation.
- **An archived conversation, opened,** shows its history as any does. Its header says it is archived and when. Where the reply box is, a line says it is archived, with Re-activate beside it. Its More menu offers Re-activate, the rename and "Remove from workspace".
- **An active conversation's More menu gains "Archive",** beside "Remove from workspace". While the conversation has a runtime or a pending request it is disabled and says why. After archiving, the page shows the project's page.
- **The last-instructed mark** is taken from active conversations.
- **The side panel's bring-into-view ends for a selection the tree does not show.** Since the layout handoff it waits for the selected row to appear (`reveal` in `Sidebar.tsx`), and an archived conversation has none.

## what does not change

Removing a conversation. What start-up reads: an archived conversation's log is still read, and `start-up-reads-every-log` is where that would change. The label, which the third handoff turns into types. The rail's layout.

## to bring back, not decide

- **What an older build does with the new field.** Say what `v0.1.1` does with a registry that holds `archived_at`: whether it starts, and whether it keeps the field when it next writes. Expected, and not checked: it ignores it, so the conversation shows as active there.
- **Anything that turns out larger than a guard.** If refusing a prompt, a start and a resume while archived, or leaving archived conversations out of the last-instructed mark, takes more than a few lines each, say so before building it.

## how it is shown

- **Service tests:** an archive that holds across a restart; each refusal, with the registry file untouched; a conversation with unread output archived and out of `NeedsYou`; a prompt, a start and a resume refused while archived; a re-activated conversation back in its place and taking a prompt; a registry with no such field reading as nothing archived.
- **On the wire:** the two routes, their refusal codes, and `archived_at` on the workspace read.
- **In the checks,** in the side suite and whichever suite covers the More menu:
  - the control, and its disabled state saying why while a runtime is running;
  - the tree, the needs-you list with its count, and the rail losing the conversation, in a second browser from the stream alone;
  - the project's page listing it under "Archived" with when;
  - the archived conversation opened, with its history and no reply box;
  - Re-activate bringing it back to its place, and a prompt going through;
  - removing an archived conversation.

## how it is run

- **The smallest change that does it.** Two routes, one field, guards where a runtime would start, and the page reading the field. If a part wants a new mechanism, stop and say so.
- **The gates:** `make test`, all of `make checks` on the final tree from a disposable copy, and terminus on the working tree. No adapter changes, so no `make e2e`.
- **Bring each new terminus finding to Michael, one at a time,** with the fix proposed. A finding already on `harden-requests-stops-and-restarts` is listed at handoff with no question to him. One outside the lines this changes, or one no operator would meet, is proposed as listed.
- **Documents:** the guide's side panel, project page and conversation sections, its account of the registry with the rule for older ones, and the HTTP reference; the glossary, for "archived"; the checks guide; a `FEATURE` in the changelog; and the README's picture only if it now shows differently.
- **One handoff,** for Michael to try and commit, with the scratch removed. Placement changes he asks for after trying it are built and reviewed again without a new plan.
