---
title: harden requests, stops and restarts
state: evaluating
created: 2026-11-19
tags: [enhancement, spike]
---

Review the full tree with terminus and work through every finding until it is clean, so that a review of ordinary work comes back clean unless the work itself is not. Most of what it will find is in three places: the life of a request, what happens when a runtime is stopped, and what is counted when one is lost and resumed.

Cards named in quotes in this document were retired on 2026-11-30, once built and in use. Their files are in git at `7ef5c6a` and before.


## why

Between 2026-11-18 and 2026-11-19, five reviews of five different batches each confirmed the batch and then blocked on five or six older findings in the files it touched. Every finding was real. Twenty-odd were fixed, in two rounds built for nothing else, and the sixth review returned six more. Michael, 2026-11-19: "we need to figure out how to clean up these recurring terminus findings... should we do full-tree terminus until clean?"

Three things explain the pattern:

- **The faults cluster.** Nearly all sit in `internal/service/conversation.go` and `live.go`, the adapters' stop paths, and the page's sense of whether it is current. Each concerns one of a few sequences: answering a request, stopping a runtime, resuming after a loss.
- **Those sequences are written out by hand each time.** Record, then change memory, then tell readers; check for a stop, then start work. Each place that does it can get the order wrong in its own way, so fixing one finding leaves its siblings.
- **A reviewer samples.** Each pass reads what it has room for and reports what it sees. Fixing after every pass means never seeing the whole list.

The second is the one to act on. It has a precedent here: stage 2 went four rounds without a clean review until every runtime state change was put through one helper, `Service.transition`, and then it converged.

## the method: the full tree, to clean

Michael, 2026-11-19, on the planning agent's first answer, which argued against this: "terminus always eventually converges, in every other project? by working through all of the findings and either adjusting the code or the qualities, eventually we get to `clean`. i don't understand why we wouldn't just do that here?"

He is right, and the first answer was a prediction against the evidence. Terminus has converged on every other project of his, and on this one: each of the four stages of the first slice reached clean, the second after a helper was built in its fifth round. The planning agent's worry, that fixing after each pass has no reason to end, is not what has happened anywhere.

A clean full tree is also the direct cure for what prompted the question. Reviews of ordinary batches have been blocking on older findings in the files a batch touches. With nothing older left to find, a batch's review is clean unless the batch itself is not.

So: review the full tree, work through every finding, and repeat until it is clean.

- **Each finding ends one of two ways:** the code changes, or the quality does. A finding that is a fault is fixed. A finding that is a matter of judgement goes to Michael as a proposed change to the canon, with the reason, and the canon is his to amend.
- **Nothing is listed and left.** The rule of the last few rounds, that an older finding is reported once and not touched, does not apply to this work.
- **A fix is proven before it is kept:** a test that fails first, then `make test` and `make checks`.

What survives from the first answer is advice on how, not whether: where several findings share one sequence of steps, fix the sequence in one place, which is what made stage 2 converge.

## where one change may settle several findings

- **A request's life in one place.** Pending, being answered, answered, aborted, lost. One function decides each move, records it, and only then changes what readers see. Four of the fixed findings and three of the six below are about this order.
- **One fence for a stop.** Once an interrupt or a release has begun, one check decides what may still be delivered, for every harness. Fixed for answers on 2026-11-19; a Codex answer already accepted still gets through.
- **One sense of "current" in the page.** The footer, the rail, the shutdown banner and the held controls each ask in their own words whether the page has caught up. Three findings were the same question answered differently.
- **Turns that the harness declares.** "a turn is inferred from a message" is this card's fourth candidate, already written.

## the seed list: six older findings from the review of 2026-11-19

The [November 19 journal](../../journal/2026-11-19.md#batch-loose-ends-around-stops-and-restarts-implementation-agent) records these findings from the preceding batch.

1. Release does not fence a Codex answer already accepted, which can start a turn just after Release returns; the adapter then interrupts it.
2. A harness's own resolution of a request that cannot be recorded leaves the request answerable.
3. An answer the adapter rejects without settling it, such as a choice pi did not offer, is recorded as aborted, removing a dialog pi still waits on.
4. pi's history never marks an open turn, as Claude's did not until that round.
5. A dropped connection after a shutdown request reads as a completed shutdown, in the banner, the footer and the rail.
6. Resume logs a failure to save the unread marker, then clears "unsupervised" anyway.

## also for terminus

A card in terminus's own roadmap proposes a baseline of known findings, so a carded finding stops coming back as new. It was written before Michael's answer above. A clean tree needs no baseline, so it matters only for a project that chooses not to go to clean.

## after two passes, 2026-11-19

The seed list and two full passes are worked: five of the six seeds and ten findings fixed, each with a test seen to fail first. Two changes of shape came out of it, as hoped: every move of a request out of the pending list goes through one function that records first, and every runtime has one stop fence, latched in all three adapters, that refuses anything but Deny or Dismiss. The fence came back once because its first version was too narrow, which is the one finding that recurred.

The count went five, five, five. The implementer's reading, which the planning agent shares: these are not the same findings returning. Each pass reads a different part of a large tree, and the three areas still hold more. It should fall as they are worked through.

Decisions, as the planning agent recommended them to Michael:

- **The shutdown banner.** Fix it without changing what an ordinary shutdown says: the service tells the page when a shutdown has finished, as its last word before it closes. A page that heard it says mega was shut down. A page that asked and then lost contact without hearing it says a shutdown was asked for and contact was lost.
- **A request whose settlement could not be recorded** stays on the page as last confirmed, unmarked, with further answers refused. The canon's `single-authority` gained a line saying so, so two reviews do not disagree about it again.
- **Go on,** reporting after each pass.

One thing noticed on the way, not yet a finding: when a write has failed and the service refuses further writes, nothing on the page says so until the operator tries something. A sign that mega can no longer record would say it once, for everything.

## after three passes, 2026-11-19

Pass 3's five are fixed, and both rulings are built: the service's last word on the stream says a shutdown has finished, so an ordinary shutdown reads as before and a lost one says contact was lost; and a settlement that could not be recorded now refuses a further answer with the reason. Pass 4 returned six. The counts are five, five, five, six.

**What the passes show when read together.** The same kind of finding has been arriving one harness at a time:

- "Is this the session that was asked for": pi importing a file by name (pass 1), Codex's history read unchecked (pass 2), Claude's check running only once (pass 3), pi checking one read and importing another (pass 4).
- "What was left running": Codex and pi before this card, Claude in pass 3.
- "A test that allows a request without looking": two fixed on 2026-11-19, one more in pass 4.

Each was fixed where the review pointed, and its sibling turned up a pass later. The count will fall faster if a fix is made for the kind and not the instance: when a finding names one harness or one call site, the same question is asked of the other two harnesses and every other caller before the next review.

**A decision for Michael, from pass 4.** If the registry write that marks a finished turn's output as unread fails, the output is never counted and nothing tries again. The planning agent's recommendation: do not retry while the registry refuses writes, which is the rule, and reconcile the marker from the event log at the next start. The log is the record and the registry's marker is derived from it, so start-up can always rebuild it.


## after four passes, 2026-11-19

Pass 4's six are fixed, and this was the first pass worked by kind and not by instance. For each finding the implementer asked the same question of the other harnesses and callers, and fixed what it found that the review had not named: every environment resolution checked as it finishes, shutdown waiting for a launch already under way, a failed launch's request settled, pi's runtime and Claude's history each checking whose session they read, and about thirty tests that answered a request without looking. Pass 5 returned five, four blocking, the first fall: five, five, five, six, five. One of the five is a hole in pass 4's own fix for the unread marker.

One thing left as it is, by the planning agent's recommendation: if the registry write of a runtime's state fails after a stop the log recorded, the next start shows the conversation as unsupervised. That is the safe side, and it is what `honest-runtime-state` asks of a state the service cannot vouch for.

## after five passes, 2026-11-19

Pass 5's five are fixed; the race detector is clean on the three adapters. Pass 6 returned five, four blocking. The counts are five, five, five, six, five, five.

**What is in the count now.** The findings have moved from the common paths to the corners, and about a third of each pass is a hole in an earlier pass's fix. One fix in particular has now needed three passes: rebuilding the unread marker from the event log at start-up. It was added in pass 4, found to depend on a fact not in the log in pass 5, and found in pass 6 to treat every runtime error as the end of a turn.

**The planning agent's reading of that one.** It keeps failing because it works out, from other events, what the service had decided. Each pass finds another event it reads wrongly. Recording the decision itself would end that: when the service counts output as unread, it logs that it did, and start-up takes the last such record. Nothing is inferred, so there is nothing to infer wrongly.

**A decision for Michael, as recommended.** When mega itself stops a runtime because of an error, such as a runtime on the wrong session, the stop ends as stopped and that clears the error. A stop mega forced because something was wrong is not a clean stop. The error should keep showing until a runtime starts, so the operator learns that something was wrong. A stop the operator asked for still clears it. `docs/current/mega.md` says an error shows "until a runtime starts or stops cleanly"; it wants the difference stated.

Michael's direction the same day: simplify the core where it can be, instead of covering every corner. That is the card `simplify-the-core`. The hardening passes continue to be the measure, on a core with fewer corners in it.

## paused, 2026-11-19

Michael stopped the passes here: "i think the implementer should stop now, and we should commit what they've done." Pass 5's fixes are the last work under this card until the simpler core is in. The work is the sequence of cards under `simplify-the-core`.

**Pass 6's five findings are not worked.** Two of them live in code the simplification removes. The other three stand on their own, are small, and can be fixed as a short batch at any time or when the passes resume. Each is checked again then.

- **`recovery-counts-non-exit-errors`** (blocking): the start-up rebuild of the unread marker treats every runtime error as the end of a turn. Gone with "unread is output beyond where you have read". Both a log open and an append follow the newest output without interpreting turn ends.
- **`answer-clears-concurrent-settlement-hold`** (blocking): when the adapter rejects an answer as invalid, the service drops the "takes no further answer" mark on a request settled meanwhile. That mark exists for a settlement that could not be recorded, and "a failed write stops mega" removes it. Gone with that card on 2026-11-24: the mark, and the branch in the answer that dropped it, no longer exist.
- **`pi-cache-loses-native-identity`** (blocking): when pi cannot find a message's session entry, the message is stored without an id, and if the entry turns up later an import adds the same message a second time. Gone with "mega's history may have a gap" on 2026-11-23, which removed both pi's matching of live messages to its session file and every import after adoption.
- **`turn-record-shared-between-subscribers`** (blocking): copying an event for each stream subscriber does not copy its turn record, so one subscriber could change what another sees. It has a card of its own since 2026-11-24, "a copied event shares its turn record".
- **`http-contract-omits-pi`** (advisory): the HTTP reference lists only `claude` and `codex`, and omits Dismiss for pi's dialogs. A documentation fix. Fixed on 2026-11-23 in "a first launch holds nothing back": the answer route now names `dismiss` where the request offers it, as each pi dialog does, and the workspace read's `harness` is `claude`, `codex` or `pi`.

**The two decisions above are carried into that sequence.** Whether a stop mega forced clears an error was dropped as a question on 2026-11-24, with the piece that carried it: any completed stop clears the mark. Recording the unread decision instead of inferring it is overtaken: the plain unread rule leaves nothing to rebuild.

## raised on "reads after the service closes", 2026-11-24

Terminus `734bc5bc263d` raised `answer-in-flight-still-listed-as-pending` (blocking, `pending-requests-distinct-from-history`) in `Service.Answer`, which that card did not touch. An answer on its way to the harness is reserved in `l.answering` but stays in the pending set, so another page still offers its card, and a second answer is refused as `conflict`; `TestAnAnswerHidesNoRequest` asserts both on purpose. Terminus suggests taking it out of the actionable set while the answer is in flight, `not_pending` for a second answer, and putting it back if the harness rejects it without settling it. It belongs to "A request's life in one place" above.

Raised again, blocking, as `request-stays-pending-during-delivery` by terminus `6e2622950f83` on `the-tested-ranges-reach-the-builds-in-use` (2026-11-27), which did not touch `Service.Answer`.

## resumed, 2026-11-27: pass 7, on the simpler core

Every card of `simplify-the-core` is built, and `internal/service` is 5,955 non-test lines against 6,643 when that epic began. Terminus `9cccc8f23ea2` reviewed the full tree at `bec9fa0` and was `not_clean` on four findings, three blocking. The counts are five, five, five, six, five, five, four. Each was checked against the code by the planning agent, and each is real.

- **`claude-worktree-mode`** (blocking, `permissions-never-weakened`), new. For a project whose checkout is a linked worktree, mega does not read the main checkout's `settings.local.json`, where Claude does. `localSettingsDir` in `internal/harness/claude/settings.go` says so in its comment, and so do the capability report and `docs/current/mega.md`: it was a known gap, left open. Because every launch passes a mode, a stricter mode named there is replaced by whatever a lower layer names.
- **`release-retires-live-dialog`** (blocking, `pending-requests-distinct-from-history`), on the board as "an answer racing a release retires a live pi dialog". All three adapters answer a stop-fenced answer with `ErrNotPending`, which the service reads as the harness having settled the request. The service already has a path for an answer refused without settling.
- **`tray-test-grants-approval`** (blocking, `permissions-never-weakened`), new. `TestTrayFollowsNeedsYouAndTheGate` in `cmd/mega/tray_test.go` allows a fake Bash request without asserting it, to reach its tray assertions. The same kind as "the planner deny step does not check the tool".
- **`release-docs-terminal-handoff`** (advisory, `docs-current-sync`), new. `docs/current/mega.md` still says "released for a terminal" in its opening, and in the pi section that the release dialog says both would write to the file. Left over from "release only stops a runtime".

**Standing from earlier reviews and not raised in this pass:** `request-stays-pending-during-delivery` above, "the planner deny step does not check the tool", "the idle switch round trip reads Claude's replay label", and the advisory "the codex release round trip does not see its command running".

**Coverage.** The review reports 17 files in no quality's territory: every suite under `checks/`, its package files, the CI workflow and the licence. Terminus has raised blocking findings in `checks/` all the same, under two qualities whose territories leave it out.

What is done with these waits on Michael.

## the batch for pass 7

This section is the implementer's whole plan for the batch; there is no work order. Michael, 2026-11-29, on the release race: "if the release race is small enough to get fixed in this batch, then i say we go ahead and do it?"

Each item is worked by kind, as pass 4 was: where a finding names one harness or one call site, the same question is asked of the other harnesses and every other caller before the review.

1. **An answer the stop fence refuses is refused, not settled.** All three adapters return `harness.ErrNotPending` for an answer that would carry work on once a stop has begun, and `Service.Answer` reads that as the harness having settled the request: it records `aborted` and removes the card. The fence gets a refusal of its own in `internal/harness`, each adapter returns it there, and the service treats it as it treats an answer refused without settling. The request stays pending with Deny and Dismiss, and the operator gets the conflict sentence the service already has for a turn that is stopping. The runtime's exit then settles it as it settles any pending request. Shown per adapter and in the service: an Allow that crosses a release records no `aborted` and leaves the request pending. This closes "an answer racing a release retires a live pi dialog". If it turns out to need state, a hold or an ordering rule, the work stops and asks.
2. **A worktree's local settings are read from its main checkout.** `localSettingsDir` stops at a worktree's `.git` file and stays in the checkout, so a mode named in the main checkout's `settings.local.json` is passed over, and a looser one from a lower layer is passed to Claude.
   - **It starts by observing.** The capability report has the worktree rule from Claude's documentation and not from a run (`[docs]`, in "the environment a harness's commands run in"). Observe it on the installed build as P1 to P4 were observed, with a disposable worktree of the Claude fixture, and record what was seen with its version. Answer no approval, and remove the worktree afterwards. If what Claude does is not what its documentation says, the work stops and asks.
   - **Then** the main checkout's root is resolved for a linked worktree, under the same ownership checks a repository root gets, and read at the precedence observed. A test sets conflicting modes in the main checkout and in the user's settings.
   - **Documents:** the comment on `localSettingsDir`, the capability report, and the paragraph in `docs/current/mega.md` that says mega does not resolve it.
3. **A test answers a request only when the request is its subject.** That is the canon's rule in `permissions-never-weakened`, and three findings in three days were of this kind. Every test and check that sends an answer is looked at once:
   - the Go tests outside `internal/e2e` that send an Allow, in `cmd/mega/tray_test.go`, `internal/service/conversation_test.go` and `stops_test.go`, and the adapters' own tests;
   - the check suites other than `requests`: `panel`, `conversation` and `side`. For each, either the answer is what the test is about and the request is asserted before it is answered, or the test does not answer and the fake settles the request. The report lists each site and which it was. This fixes `tray-test-grants-approval` and closes "the planner deny step does not check the tool".
4. **"the idle switch round trip reads Claude's replay label",** as its card says.
5. **"the codex release round trip does not see its command running",** as its card says. It adds no model turn.
6. **The guide no longer describes a handoff.** The two places terminus named in `docs/current/mega.md`, and any other sentence in `docs/current`, the glossary or the README that still has Release hand a session to a terminal.

**Not in this batch:** the answer that stays listed while it is delivered, and the canon's reach over `checks/`. Michael settled both in the canon on 2026-11-29. A request stays pending while its answer is delivered, which is the code as it is, so nothing is built for it. `checks/` is now in the territory of `permissions-never-weakened` and `protocol-confined-to-adapters`, so the next full pass reads every suite for those two, which item 3 prepares for.

How it is run:

- **Tests and checks of changed behaviour** are named in the report. One that fails for any other reason is a change in behaviour, and stops and asks.
- **The gates:** `make test`, all of `make checks` on the final code, `make e2e`, since the batch touches all three adapters, and terminus on the working tree, to `clean`. Run them from a disposable copy of the tree, so the Makefile's reinstall of the shim leaves Michael's running mega alone. The planning agent runs the next full-tree pass after Michael commits.
- **A terminus finding in code this batch did not touch and did not make newly reachable** is listed at handoff for the next pass, and not worked.
- **A finding that is only wording,** or a fix that only changes this batch's own check or test, is made and reported at handoff.
- **A finding whose fix would add state, a hold or an ordering rule** is brought to Michael as a question of whether to fix it at all. Anything else comes to him one at a time.
- **Size.** `internal/service` was 5,955 non-test lines at `bec9fa0`. The report gives the figure afterwards.

## the posture for the first tag, 2026-11-30

The batch for pass 7 had six items and drew about a dozen findings more, each a question to Michael. Three or four of them were things an operator could notice. He asked what was being over-built, and then: "i'm concerned that we're going to find ourselves stuck in an endless loop fixing and polishing."

**`clean` stays the aim, and the tag does not wait for it.** Michael, on why `clean` matters: "part of getting that `clean` from terminus is ensuring that we've got the design, the code, and the terminus canon aligned so that we can continue to keep the project in a reasonable state as we extend. if we can't count on `clean`, then terminus is permanently in a semi-faulty state preventing us from reliably closing work." And on tagging once this batch and the one real defect it exposed are in: "i _think_ that's probably a reasonable opening tag posture."

So the passes go on after the tag, as alignment of the design, the code and the canon, until a review of ordinary work can be counted on to come back clean. What changes is how a finding is worked:

- **A batch fixes only a finding in code it changed.** Anything else is listed for the next pass. The rule of working by kind, from pass 4, widened this batch without limit, because the working-tree review reads beyond the batch.
- **Before a fix: could an operator hit this, and would he notice?** If not, the answer is a card or a clause in the canon, not code.
- **A second finding in the same function stops the fixing.** The question becomes which of three things is wrong: the code, a quality that says more than the design means, or the design. Six findings in pi's `Answer` were worked one at a time before that was asked.
- **A quality is read whole before a change to it is proposed.**

**Three places account for most of what the passes find,** and each is mega working out something a harness knows and does not tell it: Claude's settings, the kinds of record in Claude's transcript, and how a pi dialog ended. They are cards on the horizon, as product decisions: `mega-stops-mirroring-claudes-settings`, `adoption-does-not-sort-claudes-bookkeeping` and `a-request-nobody-answered-has-one-outcome`.

**Before the tag:** this batch committed, `claudes-interruption-record-is-adopted-as-a-prompt`, and `first-tagged-release`.

## the batch for pass 7, as built

Built between 2026-11-28 and 2026-11-30. `internal/service` went from 5,955 non-test lines to 5,966. Checked at handoff: `go vet` passes with and without the `e2e` tag, `go test ./... -count=1` passes, and the race detector is clean on the pi adapter and the service.

- **Item 1, the stop fence.** `harness.ErrStopping` is the fence's own refusal, in all three adapters. The service leaves the request pending and answers with the conflict it already had for a turn that is stopping. "an answer racing a release retires a live pi dialog" is closed by it.
- **Item 2, a worktree's settings.** Observed first, with `probes/claude/run-worktree.sh`: in a linked worktree Claude reads the local file at the main checkout's root, as its documentation says. `localSettingsDir` resolves it. Two findings followed in the same code and were fixed: the home exception now compares against the HOME of the Claude that runs, and a `.git` file with an empty `gitdir:` names no directory.
- **Item 3, tests that answer requests.** The tray test, the planner step and `checks/requests.mjs` assert a request before an answer that lets work go on, or let the fake settle it. "the planner deny step does not check the tool" is closed by it. The canon was narrowed on 2026-11-30: a Deny or a Dismiss needs no assertion first, so the Go Deny sites were not swept.
- **Item 4, labels.** The idle-switch round trip, a browser check and the version driver check prompts and replies and read no label. "the idle switch round trip reads Claude's replay label" and "the versions driver reads labels in its snapshot check" are closed by it.
- **Item 5.** The Codex release round trip fails unless it has seen its command running. "the codex release round trip does not see its command running" is closed by it.
- **Item 6.** The guide no longer has Release hand a session to a terminal.
- **pi's dialogs.** One step settles a dialog, under pi's lock, and records `expired` for one past its deadline. Six findings were raised on which outcome a pi dialog gets. Four were fixed and the canon settled the rest on 2026-11-29.
- **A defect the version driver found,** with its check made honest: `claudes-interruption-record-is-adopted-as-a-prompt`. The driver reports 64 of 65 until that card is built.

**Gates.** `make test` and all of `make checks`, 620 steps, passed. `make e2e` admitted all three builds: Claude Code 2.1.331 on 10 of 10, Codex 0.172.0 on 9 of 9, pi 1.6.1 on 7 of 7, so `harness.Tested` is unchanged.

**Terminus.** The last review, `5f8b273210e5`, was `not_clean` on three findings, all in code the batch did not change.

## listed for the next pass

Not worked. Each is matched to a card or waits here.

- **`claude-round-trip-interprets-native-transcript-marker`** (blocking): settled on 2026-11-30 by `claudes-interruption-record-is-adopted-as-a-prompt`, which rewrote that round trip.
- **`release-merges-unfinished-turn-with-next-turn`** (blocking): matched to `a-runtimes-exit-starts-the-next-turn-afresh`, for after the tag.
- **`codex-tests-grant-partially-verified-requests`** (blocking): two tests in the Codex adapter send an Allow after checking only part of the request.
- **`runtime-stop-fence-overstates-what-it-blocks`** (advisory): the comments on `Stopping` claim more than the fence refuses.
- **From earlier reviews of the batch:** round trips that answer a question through `svc.Answer` without asserting all of it; the round trips' shared approval check stripping Codex's shell wrapper itself, as `probes/versions/codex-driver.mjs` does; and the trust notice keying a worktree on its own root, where the settings lookup now uses the main checkout's.
- **Added on 2026-11-30, from the review of `claudes-interruption-record-is-adopted-as-a-prompt`:**
  - `interrupt-probe-auto-approves-bash` (blocking): the new `probes/claude/run-interrupts.sh` approves its running command by a partial match, as `probe.mjs --approve` always has. No quality's territory reaches `probes/`, and the question under it is the canon's: what a probe may approve.
  - `claude-adoption-test-overstates-speech-coverage` (advisory): the interrupted-turn round trip's name still says speech, and it no longer checks that nothing extra is in speech.
  - Two more were the ones already listed above under other names: the round trips that answer a question without asserting all of it, and the shared approval check that strips Codex's shell wrapper.

## pass 8, 2026-11-30: one finding

Terminus `b4f6dd84867d` reviewed the full tree at `9f33299`, one commit after `v0.1.0`, with no file left out of a quality's territory. It was `not_clean` on one finding. The counts are five, five, five, six, five, five, four, one.

- **`runtime-exit-turn-boundary`** (blocking, `honest-runtime-state`): a runtime that exits in the middle of a turn marks no boundary before the next observed turn. It is the item Michael carded on 2026-11-30, `a-runtimes-exit-starts-the-next-turn-afresh`, and the reviewer's suggestion is that card's direction, down to keeping recovery's check narrow. The card is a plan, in building.

**What it did not raise:** the three rulings the canon took in on 2026-11-30, or any of the findings listed above for the next pass. A pass is a sample, so those stay listed. A review of work near that code may raise one again.

`a-runtimes-exit-starts-the-next-turn-afresh` was built the same day, and terminus on its working tree was `clean` with no findings. One thing was listed at its handoff: `checks/README.md` says the `side` suite has 76 steps, and it runs 75.

## pass 9, 2026-11-30: clean

Terminus `36278045a0e6` reviewed the full tree as committed at `7ef5c6a`, with `a-runtimes-exit-starts-the-next-turn-afresh` in it, and returned `clean`. The counts are five, five, five, six, five, five, four, one, none.

It carried one advisory, `quoted-harness-status`, under `golang-conventions/quoted-output`: the harness status lines logged at start-up in `internal/service/firstrun.go` put a location and a reason into the sentence without single quotes. It is listed with the others, for a batch that next touches that file.

**What a clean pass does and does not say.** It is the first since this card was written on 2026-11-19, and it is what the card was for: a review of ordinary work can now come back clean unless the work itself is not. A pass is still a sample. The findings listed above from the batch reviews were raised by reviews working near that code, and neither of the last two full passes raised them. If a review of later work raises one, it is worked under the rules in "the posture for the first tag".

**What got it here.** Not more fixing. The simplification removed the places most findings lived. The canon was read whole against the design and changed in fifteen places over three days, so that it says what the design means. And the last finding was a real fault, fixed as one.

## listed since pass 9, from the side-panel batches of 2026-12-01

Not worked. Each was listed on Michael's ruling in the journal of 2026-12-01 and was missing from this card until the board was triaged on 2026-12-02. A review that raises one again is matched here.

- **`plan-limit-checks-depend-on-native-window-ids`** (blocking, `checks/side.mjs`): the side suite finds the plan-limit rows by the adapters' window ids. No operator meets it.
- **`negative-live-checks-ignore-live-text`** (advisory, `checks/side.mjs` and `checks/shutdown.mjs`): two steps test that the footer's status is not the glyph, so neither would catch the footer saying Live in words.
- **`pop-out-can-exceed-viewport-width`** (advisory, `PopOut`): a window under about 372px cuts off the shortcut reference's right side, and one under about 332px the plan limits'. The guide names the gap.
- **`narrow-footer-can-obscure-connection-status`** (advisory, `ui/src/index.css`): a long configured name at the panel's 200px minimum can crowd a long status or the version. Michael: "I'd wait to see it interfere with use."
- **`interface-build-omits-palette-bootstrap`** (advisory, `ui/build.go`): the palette script in `ui/index.html` is outside the interface's identity, so a change to it alone would not show the reload notice. Raised under three names in one day.
- **`approval-reference-omits-page-focus`** (advisory): the shortcut reference's approvals note leaves out a press with nothing focused. The wording is kept, on his ruling.

Two more from those batches were accepted, not listed, and are in `docs/current/mega.md` as residuals: `idle-dot-clears-before-exit` and `drop-preview-misses-workspace-layout-changes`.

## removed from the board as over-hardening, 2026-12-02

Michael, 2026-12-02: "we're going to need to balance fixing reasonable defects against being careful not to over-harden the code... we should fix what's reasonable", and then: "we should remove anything that falls into 'over-hardening' like that." These left the board on that word. None is to be built, and a review that raises one again is matched here. Their cards are in git at `203c060`.

- **A directory mega creates may not be synced** (`first-append-misses-unsynced-directory-entry`). Losing anything takes a failed sync or a crash at the instant a directory is made, and then a power loss before the kernel writes it back. What is lost is mega's log of one new conversation, whose native session can be adopted again.
- **The register dialog's prefill can land on what is typed.** Met only by typing or pasting in the moment between the dialog opening and its first listing. It shows a doubled path and a refusal, and registers nothing wrongly.
- **A new conversation with no model list gets the Claude effort sentence** (`launch-refusal-docs-conflate-creation-and-resume`). It needs the settings read to succeed while the list read fails, and the fix changes what `copyFor` reports.
- **The copy guesses when the list has no default.** `copyFor` takes the list's first model when no row is marked default, and no harness produces such a list.
- **The shutdown step can miss the asking page's banner.** A browser step that failed once on a loaded machine, on 2026-11-26, and not since.

## the full-tree passes stop for now, 2026-12-02

Michael, 2026-12-02, asked whether the passes go on now that pass 9 was clean and new functionality comes first: "i think we can stop the full-tree passes for now."

No pass 10 is planned. Terminus still reviews each batch on its working tree, and the rules above for working a finding still hold there. The lists on this card stay as the place a finding raised again is matched. `AGENTS.md` says the same.

## listed from the batch before v0.1.1, 2026-12-02

From terminus `f60ea2031ff0` on that batch. Not worked, on Michael's rulings of the day.

- **The environment values' time can come from another resolution** (blocking, `internal/service/environment.go`, `single-authority`). `ResolveEnvironment` takes the values from its own resolution and the time from whatever `s.envs` holds a moment later, so two resolves of one project that overlap can cross. The page draws the table only while time, source and fingerprint match the resolution the service reports, and a matching fingerprint is the same environment, so the worst case is a table not drawn and Show values pressed again. The fix would change `resolveProject`, which the batch did not touch.
- **`plan-limit-checks-depend-on-native-window-ids`,** raised again. It is the one listed above from 2026-12-01, and is matched to it.

## listed from the preparation of the second tag, 2026-12-02

From terminus `77deee76dd28`, which was `clean`. Two advisory findings, both outside what that card changed, and both known already.

- **The guide says a streaming reply renders "from its first character"** (`docs/current/mega.md`). A conversation opened during a reply shows only what arrives after. It is the second lead on `strange-streaming-in-claude`, which is deferred, and is matched to that card.
- **The spec still holds the conversation order and the idle dot as design** (`docs/future/mega.md`). Michael ruled on those two paragraphs on 2026-12-01 and shortened them to the decisions a redesign should keep. It has been raised five times under four names, and his ruling stands.

## one listed finding is fixed, 2026-12-02

**`plan-limit-checks-depend-on-native-window-ids`** is gone. It was listed three times and then came back on the first pass of the side panel's layout, as a blocking finding on every review that touched `checks/side.mjs`, with two more handoffs on that suite ahead. Michael had it fixed in that handoff: `windowOf` now finds a plan-limit row by the name shown on screen. Four lines. The last two passes of that handoff were `clean`.

A listed finding that blocks every review of a surface being worked is worth its few lines. The two entries for it above are history.

## listed from the archive handoff, 2026-12-04

From five terminus passes on `archive-a-conversation`, the last `clean`. Listed on Michael's word, not worked, and matched here if raised again. The third handoff, types with a filter, extends the same pages and will likely meet them.

- **The README's quickstart** says opening a conversation puts the cursor in its reply box, and does not mention archive. It is a first session's guide, where nothing is archived.
- **The guide's three Ctrl+Space sentences and the glossary's "Input panel"** assume every conversation has a reply box. An archived one has a line in its place, and the guide's bullet on an opened archived conversation says so.

## listed from the types and working contexts handoff, 2026-12-07

From five terminus passes on `types-and-working-contexts`, all `clean`. Listed on Michael's word, not worked, and matched here if raised again. The fourth handoff, the filter, works the same side panel.

- **The changelog's entry for the label has no bold lead.** The HTTP API no longer takes or returns `label`, and the convention gives a breaking change a bolded clause at the head of its release. The entry leads Unreleased and names the API's change in a clause. The page is the API's only known client and a label carries over as a type, and a bolded breaking change would make the next release a major bump. Raised in every pass.
- **The naming dialog can save back a type that is no longer shown in it.** With the dialog open on a conversation that holds a type the config does not name, another browser taking that type off removes its toggle while the draft still holds it. It needs two browsers on one conversation at once, the save overwrites the other's change either way, and the type shows on the row afterwards. The fix, if it is ever wanted, is to take the conversation's types once when the dialog opens (`NamingForm` in `ui/src/components/InputPanel.tsx`).

## listed from the filter's handoff, 2026-12-08

From five terminus passes on `a-filter-in-the-side-panel`, all `clean`. Listed on Michael's word, not worked.

- **A pressed type the config no longer names hides a row for one render.** The filter drops such a type in an effect, after the tree has first drawn with it. With a type pressed, then taken out of the config, mega restarted and the tab reloaded on a conversation's link, that conversation's row is hidden for the first render, the bring-into-view ends, and the row then shows without being scrolled to. Only the scroll is lost. The fix, if it is ever wanted, is one line in `ui/src/components/Sidebar.tsx`: match only on the pressed types the config names.
- **The changelog's bold lead** was raised again in every pass, and is listed above from the handoff before.
