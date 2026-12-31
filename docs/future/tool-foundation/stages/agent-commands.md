---
title: Associate a real command with its conversation
---

# Stage 5

Use [stage 1](tool-context.md)'s evidence before adopting the [launch convention](../design.md#the-agents-way-in). Proceed with automatic association when all three harnesses support it under ordinary permissions. Bring a blocked or incomplete result to Michael before choosing a different contract. Keep the explicit CLI path usable throughout.

## Supply context at launch

1. Pass the actual loopback URL from [startup](../../../../cmd/mega/startup.go) into the service options after binding the listener. Use the owning machine even when the operator is on Central. Test a port assigned at bind time.
2. In [startRuntime](../../../../internal/service/conversation.go), after resolving the environment and checking launch settings, make a fresh `spec.Env`. Replace all inherited copies of `MEGA_URL`, `MEGA_PROJECT_ID` and `MEGA_CONVERSATION_ID` with one value apiece. Use the conversation's local project and conversation IDs. Cover a fresh start, idle launch and resume through this same path. Update the [harness contract](../../../../internal/harness/harness.go). Leave activation, fingerprints, executable lookup, history, discovery, settings, MCP profiles and native session IDs unchanged.
3. In `mega-sdk` follow the [destination rule](../design.md#the-agents-way-in). Require a loopback origin. Treat caller-supplied IDs as hints. Reject partial selections and never retry against another destination on refusal, unknown project or lost response. Publish only what the trials establish.

## Check destination and launch context

Inherit A's complete context and explicitly target B. Only B gets a note, with no attribution unless supplied explicitly for B. Try each explicit field alone with A still present and verify no writes. Also test incomplete inherited context with no explicit destination.

Use service tests to capture simultaneous launches from the same resolved environment. Seed stale, duplicate values. Check that each runtime gets its own IDs, a resume keeps them and the input slice, recorded facts and helper calls stay unchanged. Supply no child address, Central credential or new permission. Keep the registry and log formats unchanged.

## One exercise, two fixtures

Turn the probe into one reusable `Launch` exercise in `internal/e2e`. Use the real local handler and the service's own IDs with no test decorator. By default `make e2e` uses a lightweight tool and command. For the integration run supply the [stage 4](tool-views.md) scratchpad and its CLI in their place. Select one fixture per run. Keep the ordinary checks independent of `mega-sdk`.

For Claude Code, Codex and pi, ask for one add with no explicit destination from outside the checkout at each step. Use distinct note text. Keep [stage 1](tool-context.md)'s directory check at command entry, including the wrong-directory control. For the real CLI use a test build with just that precondition. Record only the match flag.

1. Start a conversation. Require one receipt with the service's project and conversation IDs.
2. Release it and restart the disposable mega on a new loopback port with the same data and store. Follow [the profile tests](../../../../internal/e2e/profiles_test.go) in using `newE2EServiceOver`. Resume. Require zero requests at a counting receiver on the old port and exactly one at the new listener with the original IDs.
3. Start a second conversation in the same project. Require one receipt with the same project ID and the new conversation ID.

With the scratchpad, first check an explicit destination as a control. After the exercise verify each note appears once in the store and both views with the right attribution. Check the other machine and standalone store stayed unchanged.

Add the round trips to the [coverage map](../../../../internal/e2e/map.go). Run `make e2e` by hand with the [project rules](../../../../AGENTS.md), including the rules on skips and version admission. Record required approvals, missing evidence and failures separately. Follow the [shared checks](../plan.md#at-each-handoff).

Return what the experiment taught us about associating records with a project from a temporary directory. A successful note gives no authority to publish that directory. Leave Ranger's migration and the broker design for their own decisions.
