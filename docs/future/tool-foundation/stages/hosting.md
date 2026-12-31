---
title: Run each configured tool on its owning machine
---

# Stage 3

Implement the [stage 2](scratchpad.md) protocol in mega. Use a small fake executable for ordinary tests and pass in the built scratchpad for a separate integration run. Record the revision before this stage for the two upgrade directions. No new registry or log fields.

## One process per installation

- In `internal/config` accept an optional `tools` mapping from stable key to binary. Use a single path segment such as `scratchpad`, restricted to lowercase ASCII letters, digits and internal hyphens. Reject collisions and reserve `ranger` during coexistence. An absent mapping keeps today's behavior.
- Wire a manager into [startup](../../../../cmd/mega/startup.go) and orderly shutdown. Follow [Ranger's executable lookup](../../../../cmd/mega/ranger.go) before project activation. Launch independently of conversations, even with no projects. Give each key a private working directory under mega's data directory and a persistent store. Leave `followProjects` and the checkout configuration with Ranger.
- Try Ranger's 15 seconds to announce and 7 seconds to stop. Bound the announcement to 16 KiB. Check protocol, display fields, glyph path, scopes and an HTTP origin with a literal loopback address and port. Keep it private to the running process. Reap failures, clear the address on exit and wait for an explicit Start or Restart.
- Keep the sole writer of the child's stdin pipe in mega so the child sees EOF on a crash. Give each launch its own host file so even a delayed start sees the run ID it was given. Keep the same persistent store for that key. Surface the [tool's exclusive ownership check](scratchpad.md#write-down-the-exchange) like any other failure to start.
- Serialize Start, Restart and shutdown per key. Follow [Ranger's stopLocked](../../../../internal/ranger/ranger.go). Withdraw the old run from dispatch, request termination and force a stop after the deadline. Reap the old process before launching any replacement, including after a failed launch. If exit cannot be confirmed, show the reason and block subsequent starts for that key until it can. A new port or run ID cannot make sharing the store safe.
- Include key, safe status or reason and validated description once in the machine's `StateView`. Give a never-started installation a fresh initial ID on host startup. Use a fresh opaque run ID for each launch and retain that ID in the stopped report. Only a running report can establish a new mount. Notify subscribers on transitions even without a project change. Carry the report into [Central's environment view](../../../../internal/central/state.go), retaining last-known status on disconnect. Check that a state notification never causes another unchanged report to be published.

## One route per scope and method

Add the [two namespaces](../design.md#carry-a-request) to `internal/server/server.go` for local and link requests. Use `POST /api/tools/{key}/start` and `restart` for management, outside the child's namespaces. Route those commands through the selected machine on Central. Share a path classifier between the server and `internal/central`. Keep all knowledge of notes in the example.

Check management commands under the per-key lifecycle lock. Both require exactly one `mega_run` matching the ID in the report the operator confirmed. Start requires that same stopped installation and Restart that same running process. A failed or intervening launch changes the ID even if the key is stopped again. Refuse a stale command without retargeting it.

1. Extend Central's [route inventory](../../../../internal/central/routes.go), forwarder and action dispatch. Its environment branch currently returns a fixed path. Substitute the validated key and remaining path there too. For a project split the qualified ID once. Preserve the tool's query. Never take the target machine or project from the body.
2. Check escaped and decoded paths, method, configured key, running process and advertised scope before forwarding. Reject traversal and ambiguous separators. Build the child URL from its origin, the host's scope prefix and the validated remainder.
3. Reserve the `mega_run` query parameter for the mounted view's run ID. Pass it through Central. A fresh CLI request can omit it. Under the manager's lock capture one immutable pair of run ID and origin and compare the supplied value with that exact ID. Reject stale or ambiguous values. Strip the parameter, contact only the captured origin and set `Mega-Tool-Run` from the captured ID, ignoring any caller header. Never look up the target again for this request. The [child's check](scratchpad.md#write-down-the-exchange) covers port reuse between selection and connection.
4. Follow [Ranger's transport](../../../../internal/server/ranger.go) for the local guard, redirects, safe headers and lost answers. Send no browser credentials to a child. Pass only read-only installed assets under `embed/` and JSON under `api/`. Reject `files/` and unknown prefixes at both hops. Limit changes to JSON POST, PUT and PATCH under `api/` with the existing action guards. Keep Central's 1 MiB request and 16 MiB action answer limits. Refuse stale actions before sending. Return `outcome_unknown` after a possible write whose answer was lost. Never replay it.

Route all tool actions, including Start and Restart, through [Central's existing dispatch](../../../../internal/central/dispatch.go). Its first write checks the generation and the connection that opened the stream together. A withdrawn connection before that check means a definite refusal. Never reacquire another link for the same action. Pass the tool's JSON body unchanged.

On hosted API writes set [`Mega-Tool-Result`](scratchpad.md#write-down-the-exchange) at the machine, ignoring any child-supplied marker. Carry the machine's marker alongside status and content type in Central's `answered` and return it on a complete answer. When either host generates its own result, mark a known pre-dispatch refusal `refused` and a possibly dispatched failure `unknown`. A lost or oversized answer cannot inherit a success marker. Keep this specific to the new API.

## Project selection

On the owning machine, check registration and active status under the service lock when admitting a project request. Share the [suspension checks](../../../../internal/service/suspend.go) with `admitLocked` without incrementing the checkout work count. Refuse a missing, suspending or suspended project before calling the tool. Keep the admitted ID for the whole request. An operation already admitted may finish against the tool's own records after Suspend or Remove. Leave Ranger's `UseProject` behavior intact.

## Try it

Test a missing binary, bad and late announcements, exit, manual restart, clean shutdown and two keys running independently. Exercise project changes down to zero. Observe status changes on both pages' state feeds. Check that no private URL or path leaks in the tool description or failure reason.

Hold a write in a fake child that ignores graceful termination. Restart with a shortened stop deadline and a different port for the replacement. Record the old process being reaped and the replacement opening the store. Require that order, even with another Start arriving during the stop. Separately end a disposable mega abruptly and hold the old child in shutdown after EOF. A fresh mega must report the busy store without a second writer. After the child exits, Start succeeds.

Pause a save first before selecting a run and then in a separate trial after selection but before connecting. Restart the same build on the same port. Release the save and verify the replacement performs no operation. Try an ordinary new request and check it reaches the new process once. Repeat the second trial with a standalone scratchpad on the vacated port. Verify it refuses the hosted request and its own store stays unchanged.

Run the same request cases locally and through Central. Count child requests for bad paths, unsupported views, file routes, stale actions, old run IDs, wrong machines and suspended projects. Adapt [TestWithdrawalWinsBeforeTheFirstByte](../../../../internal/central/dispatch_test.go) for a tool action. Reconnect after stream selection but before the first write. Require a definite refusal and zero requests on either link. Repeat with the link cut during a write and check the uncertain outcome.

Use the real mega and Central handlers with a counting test tool for [the documented limits](scratchpad.md#write-down-the-exchange). Exercise requests at 1 MiB and one byte over, both locally and through Central. The first reaches the child once. The second is refused before dispatch. Have the child commit and return a complete JSON answer at 16 MiB and then one byte over through Central. Expect the first answer intact and the second reported as `outcome_unknown`, with just one write per request.

Return the same 409 status and stale-view JSON from the child and from a real host refusal. Even if the child supplies a `refused` header, the client should see `tool` for its answer and `refused` for the host's. Test both hops and loss of the marker.

Pause a note write on an otherwise idle project. Suspend it, remove it and register the same path under a new ID. New requests to the original project must fail. Release the write and find the note only in the environment under the old ID. Check the child receives no checkout path and a marker in the checkout's activation never fires for tool requests.

Run the real scratchpad through both paths. Verify an explicit local CLI write keeps its supplied conversation hint on the stored note and a second write without it stays unattributed. Keep Ranger running on one machine.

Keep link protocol 1. Run `MEGA_UPGRADE_FROM=/path/to/pre-stage-build make checks SUITE=upgrade` in private scratch. Verify that older Central keeps working with the extra report field and new Central treats a missing field as no offered tools. Repeat with the finished UI in [stage 4](tool-views.md). Follow the [shared checks](../plan.md#at-each-handoff).
