---
title: Can a harness command reach the owning mega?
---

# Stage 1

Try [the agent's way in](../design.md#the-agents-way-in) before building either side. The existing [environment test](../../../../internal/e2e/environment_test.go) exercises project variables under Claude Code and Codex. We also need pi, a command outside the checkout and a receipt from a listener.

## One disposable receiver

Keep a rerunnable probe and directions in `probes/tool-context/`. Use the [real harness fixtures](../../../../internal/e2e/doc.go) and `newE2EServiceWith` in an opt-in test in `internal/e2e` behind `//go:build e2e && toolprobe`. Give it a separate manual target using the Makefile's `E2E_ENV`. Leave the production launch path, ordinary `make e2e` and version admission alone.

1. Bind the receiver on two distinct ephemeral loopback ports. Accept only a synthetic note at `POST /api/projects/{id}/tools/scratchpad/api/notes`. Record the trial label, project and conversation and count every receipt by listener. Close both listeners at the end.
2. Build a tiny command that reads the three [variables](../design.md#the-agents-way-in), reports which are present and attempts one POST only with complete context. Restrict it to the two test addresses, taking the choice solely from `MEGA_URL`. Use a short timeout, no proxy, redirects or retries. Do a direct control run with known values, then omit a value and stop a listener in separate controls. Distinguish a missing value from a failed connection and verify neither produced a note. Use fresh listeners for the harness runs.
3. For the harness runs, decorate the real harness's `Launch` in the test. Copy `spec.Env` and replace the three names with the receiver URL and synthetic IDs chosen by the test. Start on the first port. On resume supply the second port and the same IDs. Require the resume label exactly once at the new listener and never at the first, which stays up to catch stale context. Supply no values or URL in the prompt. Leave the second conversation for [stage 5](agent-commands.md), when mega supplies the IDs.

## Read the results

Have the command itself compare the directory it started in with the assigned scratch directory by file identity. Give it the expected directory independently of the three variables. Report a match flag only. Refuse to post on mismatch. Run a deliberate wrong-directory control. The prompt, executable path and shell's `PWD` are insufficient evidence.

In each harness ask for one invocation by absolute path from a scratch directory outside the checkout. Repeat after release and resume. Give each invocation a distinct label. Use ordinary permissions and pi's default model. The [environment test](../../../../internal/e2e/environment_test.go) allows exactly `./envprobe.sh` for its own run. Leave that test alone. Record any approval request and stop that trial without answering it. If the directory change itself was refused, try the command from the checkout separately so we can tell what was blocked.

Record harness build, start or resume, whether the command ran, directory match, which names arrived, any request or refusal and the receiver's count and ID match. Keep environment dumps and transcripts out of the report. Require the outside directory and exactly one matching receipt for success. A missing fixture or no model answer leaves that row untested. If the command never tried a POST, mark reachability untested for that trial. When it reached the assigned directory with incomplete context, run a separate control with explicit values under the same permissions. Count that result only as connectivity evidence.

Return the evidence with the [plan](../plan.md). Call out a harness that strips the whole context because a CLI could mistake that shell for a standalone terminal. If ordinary use needs a grant or drops context, leave automatic selection open and describe exactly where it failed.
