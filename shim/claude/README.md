# Claude shim

A policy-free bridge between the mega service and the Claude Agent SDK, speaking one JSON object per line on stdio. The protocol is documented at the top of `shim.mjs`. The service spawns one `run` process per runtime, and runs `messages` and `list` without a runtime.

- `@anthropic-ai/claude-agent-sdk` is pinned to 0.3.318, matched against Claude Code 2.1.318. The service passes the executable explicitly (`claude.executable` in its config).
- The mega binary carries `shim.mjs`, `package.json` and `package-lock.json` (`embed.go`), and runs nothing from this directory. `mega setup claude` installs the locked dependencies in `claude/` under mega's data directory. The running build puts its own `shim.mjs` beside them as it first uses it, so a change to the script alone needs no setup.
- `make shim` installs the same dependencies here, for the tests, the browser checks' fakes and the probes. `make test` runs `shim.test.mjs`, which round-trips the protocol against a fake SDK.
- To run a changed script without building mega, set `claude.shim` to this directory after `make shim`. Mega then uses it as it stands, and `mega setup claude` leaves it alone.
- The shim decides nothing. It launches with `permissionMode: 'default'` and the default setting sources, relays every request, and waits for the service's answer.
- `fake/shim.mjs` stands in for the shim in browser checks that need no model turns. It speaks the same frames, acts on prompt text, and never runs Claude; its header says how to point a scratch service at it. `fake/npm` stands in for npm in the tests of `mega setup claude`, installing `fake/sdk` as the SDK.
