---
title: codex approval policy
state: evaluating
created: 2026-11-12
tags: [feature, spike]
---

Reduce the time Codex spends waiting for Michael without giving it wider access. On 2026-12-15 Michael chose three steps. The old proposal to copy a sandbox and approval policy into every conversation and override both at launch is set aside. Codex decides what needs approval. Mega never answers for the operator.

The [survey and fixture results](../../journal/2026-12-15.md) explain the order. Of 976 turns, 262 stopped for permission. Just 39 turns accounted for 333 of the 730 requests. An answer in the log can be Allow or Deny. We have no basis for treating a frequent request as one Michael always grants.

## Decision, 2026-12-16

The investigation is complete. The read-only glyph in `cbf579b` is the only product change. Keep Codex's sandbox, reviewer and approval choices. Leave MCP grants and browser cleanup alone. The [agent guidance](../../../AGENTS.md) covers the practical changes to review and testing.

To judge in use, watch whether the glyph catches an unintended read-only start before a series of edit requests. Revisit Grimoire access when agent guidance moves to Zodiac. The survey does not establish how many prompts a writable sandbox would have prevented.

## 1. Say when Codex is running read-only

The two busiest turns stopped 28 and 22 times. Codex was read-only for both. Say so where the operator works, even before the first prompt on a conversation opened with Start.

Michael settled the first batch on 2026-12-15. Put one glyph on the operator panel's control bar, where his attention goes while working in a conversation. It stays in view as the history scrolls.

The glyph is a crossed-out pencil (`edit_off`) in the notice colour, just after the action buttons where the environment mark also appears. It has no action. The tooltip and accessible name share one sentence.

> Codex is running read-only. Editing this checkout may need your approval.

Show it only when Codex reports a read-only sandbox for the current runtime. The operator handles any change in Codex. Read-only alone cannot tell us why the sandbox was chosen. Leave the header, Session details, the controls and the other sandbox modes alone.

- **Source.** The Codex adapter already receives `sandbox.type` on start and resume. Pass the read-only fact through the runtime facts and the conversation read. Keep the existing `permissionSummary` text intact. The page never parses it or reads trust settings. The page's last-known rule covers the glyph. Release or loss of supervision clears it. No registry change. Older logs need no rewrite.
- **Proof.** Start read-only without a prompt. Check the glyph, its tooltip and accessible name on the control bar. Check that it fits alongside the environment mark on wide and narrow screens. Release, then start the same conversation with workspace-write and check that the glyph stays gone. Cover missing and unfamiliar sandbox values, stale state and loss of supervision. Keep the check that no sandbox, policy or configuration override goes out. Update the current design, guide and changelog in that batch. Run the ordinary gates, the conversation suite, harness round trips and Terminus.

**Built, 2026-12-15,** as settled. The fact is `sandbox_read_only`, described with [the Codex adapter](../../current/mega.md#the-codex-adapter). The glyph sits on the notice tone, as the environment mark does. The [journal](../../journal/2026-12-15.md) has the checks.

## 2. Investigate who reviews a request

Codex can route eligible requests to the operator or to its own [Auto-review](https://learn.chatgpt.com/docs/sandboxing/auto-review). The reviewer can authorize an action outside the sandbox. Keeping the sandbox unchanged does not guarantee the same risk.

**Investigated, 2026-12-15.** In [live comparisons](../../journal/2026-12-15.md#live-codex-approval-routing) on 0.177.3 a Go loopback test and a fixed MCP lookup both needed an operator answer on the manual route. Under Auto-review the test passed and the lookup returned its marker without a prompt. Codex rated all nine approvals across the trials low risk, twice with user authorization unknown. It denied two expressly forbidden actions in assessments without execution. The live refusal used a temporary deny-all policy. None of this tells us how many of Michael's 730 requests he would have wanted Codex to decide.

**Recommendation for Michael.** Keep inheriting Codex's choice. Under the goal of no extra risk, leave delegation in Codex. An existing thread can resume under Auto-review even when mega sends no choice. If we build anything here first, show when Codex reports Auto-review on the operator panel and identify its decisions in history. A tool's outcome stays separate from the decision. The live review notifications were absent from the resumed items, so retaining a decision would require a record in mega.

Only revisit a switch if Michael accepts delegating these decisions. The smallest proposal is an explicit change on an idle Codex conversation, effective once Codex confirms it. Let Codex remember it. An old build can ignore the request and a managed start can give a different reviewer. An absent report means unknown. Never apply a change to a pending approval, imply it revokes earlier grants, or retry a refusal automatically. Settle the record and the canon's `permissions-never-weakened` rule with Michael before a build. No classifier in mega, blanket command rules or guesses about consent from old answers.

## 3. Investigate recurring MCP requests separately

Of 211 MCP requests, 203 were the first for that tool in that runtime. A session grant may have prevented later requests. The count tells us how often the operator still had to answer the first one. Keep the button where Codex offers it. Mega never sends “Always” or writes the operator's settings.

**Investigated, 2026-12-15.** The Grimoire accounted for 59 requests for `read_note` and `read_notes`. Michael usually approves each for the session. In the [synthetic trial](../../journal/2026-12-15.md#codex-and-lore-note-reads), changing only `readOnlyHint` on both let them run without asking. The separate `outline` tool still asked. Either read tool can return a complete note. Leave `search_notes` separate because a search can send the query to an embedding service.

**The migration changes the question.** Michael plans to move agent guidance to a [Zodiac constellation](mega-as-the-development-hub.md) and give only selected agents access to the legacy Grimoire. A session approval leaves him a choice the first time a tool is used. Removing the prompt now would carry that decision into future sessions as the purpose of the Grimoire changes.

**Recommendation.** Leave Lore and the session choice alone. When the guidance moves, check that a fresh ordinary agent can bootstrap and follow guidance without access to the Grimoire. Check that a selected agent can still request a Grimoire read. Verify access through the runtime, including direct file access where available. A Zodiac entry point determines which guidance to load. The current server lets the caller choose the entry point on each call. Measure the prompts that remain after the move before adding controls in mega.

### Terminus

**Investigated, 2026-12-15.** Of 33 prompts for `collect_review`, 25 asked for an id returned by an earlier start in the same runtime. The median wait for those 25 was 21.7 seconds. Three fetches had no such match and five requests were lists. In the [two-project trial](../../journal/2026-12-15.md#codex-and-terminus-review-results), approving one fetch for the session also let Codex list both projects and read the other project's findings and raw reviewer output. Marking the tool read-only had that reach from the first call. Starting a review still asked in both cases.

**Recommendation.** Keep the prompt on general collection. Where an agent waits for a review, the existing foreground `terminus review` command returns the verdict and compact findings in the same operation, subject to the harness's shell permissions. For background work, the narrower question for Terminus is whether the agent that starts a review can receive that result under the original approval. Leave listing and fetching other results separate. Mega should never treat a match in its logs as permission.

### Other tools

Mercurius's `collect_round` (22 requests) can record a lost runner as a failed round. Keep it with starting reviews, recording notes, closing sessions and other actions with effects. The [native per-tool settings](https://learn.chatgpt.com/docs/config-file/config-reference) are an operator option. No server-wide grant or permission store in mega.

## Where the waits remain

Michael asked to look at the shell commands. The [breakdown](../../journal/2026-12-15.md#what-the-shell-requests-were-for) splits the 381 workspace-write requests two ways. One conversation accounts for 91 of the 111 led by Go. In December through the cutoff, browser, loopback or socket terms appeared in 54 of 117 request descriptions across eleven conversations, including 38 of the 68 shell requests on busy turns. Another 19 requests began with `rm` and mentioned `/tmp/`.

**Investigated, 2026-12-16.** The [workspace-write trial](../../journal/2026-12-16.md) needed two approvals. Preparing a browser check from cached dependencies worked inside the sandbox. The runner needed approval at its loopback check and passed all 89 steps. Removing the scratch directory prompted separately. A private Go build cache let a package test pass inside the sandbox when the default cache was read-only.

**Practice.** Use an existing batch's scratch directory for `GOCACHE` when a test needs a writable cache. A separate scratch directory can trade a cache prompt for a cleanup prompt. Prepare browser checks inside the sandbox where possible and request just the ready suites together when they can run on the same build. This limits what runs outside. Of 13 later check requests in the same turn, 11 followed a recorded edit. Little here supports a large saving from grouping runs.

**Cleanup investigated, 2026-12-16.** Of the [19 December cleanup requests](../../journal/2026-12-16.md#what-the-cleanup-requests-would-remove), 14 concerned test state, clone setup or copied trees. The other five concerned a standalone design study. In every one of those five, Codex viewed a targeted PNG after the script ran. No clear case concerned only the regular browser runner's disposable files. Keep the runner's outputs available for review and leave cleanup with the batch that created them.

Keep the decision with Codex and the operator. No blanket grant for a test runner, an interpreter or deletion.
