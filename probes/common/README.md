# Common reconnect shim

`relay.mjs` is the in-memory owner-side relay used by the reconnect tests: the probe (owner) keeps the harness connection, records every event in a ring buffer, tracks pending requests, and serves clients over a unix socket. `client.mjs` is the browser-equivalent client: it connects, receives a snapshot (state plus still-pending requests) and a replay of events after `--since`, and can answer one request, submit a prompt, or drop the connection.

Everything the relay provides (replay, pending-request snapshot, first-answer-wins) is shim behavior, not a harness guarantee, and it is lost if the owner process dies.

```
node client.mjs --socket /path/relay.sock [--since N] [--watch-ms N] [--disconnect-after-ms N] \
  [--answer-json '{"decision":"allow"}' [--answer-id ID] [--answer-delay-ms N]] [--prompt TEXT] [--close]
```

Each harness probe maps relay answers to its own protocol; see the probe READMEs for the `result` shapes.

## Shapes without figures (2026-11-30)

`shape.mjs` is what the usage probes (`../claude/usage.mjs`, `../codex/usage.mjs`) print in place of an answer. It keeps every key and replaces each value with its type, so an operator's utilization, token counts, cost, plan and account never reach a summary. An array becomes one element, the union of its elements' shapes, and its length. A value is kept only where it names a kind of thing rather than measuring one: its key is one of a few (`type`, `kind`, `rateLimitType`, `limitId` and the like) and it is a short lowercase word, so no id, model name, label or time passes.
