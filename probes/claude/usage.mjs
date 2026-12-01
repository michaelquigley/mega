#!/usr/bin/env node
// usage probe (2026-11-30): what claude reports about a session's context
// use and the plan's limits, when, and in what shape.
//
//   node usage.mjs --cwd DIR --log logs/usage.jsonl [--exec PATH] [--idle SECONDS]
//   node usage.mjs --summarize logs/usage.jsonl
//
// it starts a new session with streaming input and sends nothing for --idle
// seconds (5 by default). while idle it asks getContextUsage({detail:
// 'summary'}) and the experimental usage call with skipBehaviors. it then
// sends one prompt, a long reply with every tool denied, and asks both again
// as soon as the reply starts to stream, and once more after the turn's
// result. it records every message as it arrives.
//
// one model turn. the log holds every message whole, figures included, and
// is git-ignored. the summary on stdout holds shapes only (../common/shape.mjs)
// and relations computed from the figures, never the figures. --summarize
// prints the summary again from a log, with no session and no turn.
import { createWriteStream, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { randomUUID } from 'node:crypto'
import { shape, windows } from '../common/shape.mjs'

const argv = process.argv.slice(2)
const opt = {}
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue
  const next = argv[i + 1]
  if (next === undefined || next.startsWith('--')) opt[argv[i].slice(2)] = true
  else { opt[argv[i].slice(2)] = next; i++ }
}

if (typeof opt.summarize === 'string') {
  const entries = readFileSync(opt.summarize, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.kind !== 'summary')
  console.log(JSON.stringify(summarize(entries), null, 2))
  process.exit(0)
}

const { query } = await import('@anthropic-ai/claude-agent-sdk')
const cwd = resolve(opt.cwd ?? '.')
const idle = Number(opt.idle ?? 5) * 1000
const exec = opt.exec ?? '/home/michael/.local/share/claude/versions/2.1.331'
const log = createWriteStream(opt.log ?? `logs/usage-${Date.now()}.jsonl`)
const t0 = Date.now()
const ms = () => Date.now() - t0
const entries = []
const rec = (kind, data) => { const e = { ms: ms(), kind, ...data }; entries.push(e); log.write(JSON.stringify(e) + '\n') }
const say = (s) => process.stderr.write(`[usage +${(ms() / 1000).toFixed(1)}s] ${s}\n`)
const sleep = (n) => new Promise((r) => setTimeout(r, n))
const deny = async (_tool, _input, o) => ({ behavior: 'deny', message: 'usage probe: no tools', toolUseID: o.toolUseID })

let wake = null
const queue = []
let closed = false
const push = (m) => { queue.push(m); if (wake) { const w = wake; wake = null; w() } }
async function* input() {
  while (true) {
    if (queue.length) { yield queue.shift(); continue }
    if (closed) return
    await new Promise((r) => { wake = r })
  }
}

const q = query({ prompt: input(), options: { cwd, pathToClaudeCodeExecutable: exec, sessionId: randomUUID(), permissionMode: 'default', canUseTool: deny, includePartialMessages: true } })
let result = false
let firstDelta = false
let onDelta = null
const reading = (async () => {
  for await (const m of q) {
    rec('msg', { msg: m })
    if (m.type === 'stream_event') {
      if (!firstDelta && m.event?.type === 'content_block_delta') { firstDelta = true; rec('mark', { what: 'first content delta' }); onDelta?.() }
      continue
    }
    if (m.type === 'result') result = true
    say(`${m.type}${m.subtype ? '/' + m.subtype : ''}${m.type === 'rate_limit_event' ? ' ' + (m.rate_limit_info?.rateLimitType ?? '') : ''}`)
  }
})()

// read asks both questions at once, and logs the answers whole.
const read = async (label) => {
  const asked = Date.now()
  const timed = (p) => p.then((r) => ({ ok: r, took: Date.now() - asked }), (e) => ({ error: String(e?.message ?? e), took: Date.now() - asked }))
  const [context, usage] = await Promise.all([
    timed(q.getContextUsage({ detail: 'summary' })),
    timed(q.usage_EXPERIMENTAL_MAY_CHANGE_DO_NOT_RELY_ON_THIS_API_YET({ skipBehaviors: true })),
  ])
  rec('read', { label, askedMs: asked - t0, context, usage })
  say(`read ${label}: context ${context.error ? 'error' : 'answered'} in ${context.took} ms, usage ${usage.error ? 'error' : 'answered'} in ${usage.took} ms`)
}

const init = await q.initializationResult().then((r) => r, (e) => ({ error: String(e) }))
rec('mark', { what: 'initialized', version: init.claude_code_version ?? null })
await read('idle')
await sleep(idle)

// the turn, with the reads issued as soon as the reply streams.
let midTurn = null
onDelta = () => { midTurn = read('mid-turn') }
rec('mark', { what: 'prompt sent' })
push({ type: 'user', message: { role: 'user', content: 'Write the whole numbers from 1 to 400 in order, separated by single spaces, and nothing else. Do not use any tools.' }, parent_tool_use_id: null })
while (!result) await sleep(50)
if (midTurn) await midTurn
await sleep(3000)
await read('after-turn')

closed = true
if (wake) { const w = wake; wake = null; w() }
await Promise.race([reading, sleep(60000)])
const summary = summarize(entries)
rec('summary', summary)
log.end()
console.log(JSON.stringify(summary, null, 2))
process.exit(0)

// summarize turns a log into shapes, a timeline and relations. the relations
// are computed from the figures and reported as true, false or a word.
function summarize(entries) {
  const near = (a, b, tol) => typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol
  const msgs = entries.filter((e) => e.kind === 'msg').map((e) => ({ ms: e.ms, m: e.msg }))
  const reads = Object.fromEntries(entries.filter((e) => e.kind === 'read').map((e) => [e.label, e]))
  const markAt = (what) => entries.find((e) => e.kind === 'mark' && e.what === what)?.ms ?? null
  const prompted = markAt('prompt sent')
  const resultAt = msgs.find((x) => x.m.type === 'result')?.ms ?? null
  const rm = msgs.find((x) => x.m.type === 'result')?.m
  const events = msgs.filter((x) => x.m.type === 'rate_limit_event')
  const assistant = msgs.filter((x) => x.m.type === 'assistant')
  const summary = { turns: prompted === null ? 0 : 1, version: entries.find((e) => e.what === 'initialized')?.version ?? null }

  summary.reads = {}
  for (const [label, r] of Object.entries(reads)) {
    const one = (a) => (a.error ? { error: a.error } : { took: a.took, answeredBeforeResult: resultAt === null ? null : r.askedMs + a.took < resultAt })
    summary.reads[label] = { context: one(r.context), usage: one(r.usage) }
  }
  const ok = (label, which) => reads[label]?.[which]?.ok ?? null
  const ctx = ok('after-turn', 'context') ?? ok('idle', 'context')
  const use = ok('after-turn', 'usage') ?? ok('idle', 'usage')
  summary.contextShape = ctx && shape({ ...ctx, categories: undefined, gridRows: undefined })
  summary.contextCategories = ctx && [...new Set(ctx.categories.map((c) => `${c.id ?? '?'}:${c.kind}`))]
  summary.usageShape = use && shape(use)
  summary.usageWindows = use && windows(use.rate_limits)
  summary.rateLimitEvents = {
    count: events.length,
    beforePrompt: events.filter((e) => prompted !== null && e.ms < prompted).length,
    beforeResult: events.filter((e) => resultAt !== null && e.ms < resultAt).length,
    msBeforeResult: events.map((e) => (resultAt === null ? null : resultAt - e.ms)),
    types: [...new Set(events.map((e) => e.m.rate_limit_info?.rateLimitType ?? '(none)'))],
    shape: events.length ? shape(events.map((e) => e.m.rate_limit_info)) : null,
  }
  summary.assistantUsage = { count: assistant.length, withUsage: assistant.filter((a) => a.m.message?.usage).length, shape: assistant.length ? shape(assistant.map((a) => a.m.message?.usage ?? null)) : null }
  summary.result = rm && { subtype: rm.subtype, usageShape: shape(rm.usage), modelUsageShape: shape(Object.values(rm.modelUsage ?? {})), models: Object.keys(rm.modelUsage ?? {}).length, hasTotalCost: typeof rm.total_cost_usd === 'number' }

  const rel = {}
  if (ctx) {
    rel.percentageIsRoundedTotalOverMax = Object.values(reads).every((r) => !r.context.ok || r.context.ok.percentage === Math.round((100 * r.context.ok.totalTokens) / r.context.ok.maxTokens))
    rel.percentageIsInteger = Object.values(reads).every((r) => !r.context.ok || Number.isInteger(r.context.ok.percentage))
    rel.maxEqualsRawMax = ctx.maxTokens === ctx.rawMaxTokens
    rel.resultContextWindowEqualsMax = Object.values(rm?.modelUsage ?? {}).some((u) => u.contextWindow === ctx.maxTokens)
    rel.autoCompactThresholdBelowMax = typeof ctx.autoCompactThreshold === 'number' ? ctx.autoCompactThreshold < ctx.maxTokens : null
    rel.categoriesBesideDeferredSumToMax = near(ctx.categories.filter((c) => c.kind !== 'deferred').reduce((s, c) => s + c.tokens, 0), ctx.maxTokens, ctx.maxTokens * 0.01)
    rel.usedCategoriesSumToTotal = near(ctx.categories.filter((c) => c.kind === 'used').reduce((s, c) => s + c.tokens, 0), ctx.totalTokens, ctx.totalTokens * 0.02)
    const idleCtx = ok('idle', 'context')
    const midCtx = ok('mid-turn', 'context')
    rel.totalGrewOverTheTurn = idleCtx ? ctx.totalTokens > idleCtx.totalTokens : null
    rel.midTurnTotalDiffersFromIdle = midCtx && idleCtx ? midCtx.totalTokens !== idleCtx.totalTokens : null
    rel.midTurnTotalDiffersFromAfter = midCtx ? midCtx.totalTokens !== ctx.totalTokens : null
    const last = [...assistant].reverse().find((a) => a.m.message?.usage)?.m.message.usage
    if (last) {
      const prompt = (last.input_tokens ?? 0) + (last.cache_read_input_tokens ?? 0) + (last.cache_creation_input_tokens ?? 0)
      rel.lastAssistantInputNearAfterTotal = near(prompt, ctx.totalTokens, ctx.totalTokens * 0.05)
      rel.lastAssistantInputPlusOutputNearAfterTotal = near(prompt + (last.output_tokens ?? 0), ctx.totalTokens, ctx.totalTokens * 0.05)
    }
  }
  if (use?.rate_limits) {
    const r = use.rate_limits
    const a = ok('idle', 'usage')?.rate_limits
    const b = ok('mid-turn', 'usage')?.rate_limits
    const same = (x, y) => JSON.stringify(x) === JSON.stringify(y)
    rel.usageIdleEqualsMidTurn = a && b ? same(a, b) : null
    rel.usageMidTurnEqualsAfter = b ? same(b, r) : null
    // limits[] against the named windows: the same figure, by kind.
    const all = (r.limits ?? []).find((l) => l.kind === 'weekly_all')
    rel.limitsWeeklyAllEqualsSevenDay = all && r.seven_day ? near(all.percent, r.seven_day.utilization, 0.5) : null
    // each event's windows against the call's: the scale of utilization, and
    // the unit of a reset time.
    rel.eventWindows = {}
    for (const e of events) {
      for (const [name, w] of Object.entries(e.m.rate_limit_info?.unifiedWindows ?? {})) {
        const c = r[name]
        const out = {}
        if (c && typeof c.utilization === 'number' && typeof w.utilization === 'number') {
          out.utilization = near(w.utilization * 100, c.utilization, 1) && !near(w.utilization, c.utilization, 1) ? 'a fraction of 1, where the call is 0-100' : near(w.utilization, c.utilization, 1) ? 'the call\'s 0-100' : 'neither'
        }
        if (c?.resets_at && typeof w.resetsAt === 'number') {
          const iso = Date.parse(c.resets_at)
          out.resetsAt = Math.abs(w.resetsAt * 1000 - iso) < 120000 ? 'epoch seconds, the call\'s time' : Math.abs(w.resetsAt - iso) < 120000 ? 'epoch milliseconds, the call\'s time' : 'neither'
        }
        rel.eventWindows[name] = out
      }
      const top = e.m.rate_limit_info
      if (typeof top?.resetsAt === 'number' && top.rateLimitType && r[top.rateLimitType]?.resets_at) {
        rel.eventTopResetsAtIsWindowsReset = Math.abs(top.resetsAt * 1000 - Date.parse(r[top.rateLimitType].resets_at)) < 120000
      }
    }
  }
  summary.relations = rel
  summary.timeline = entries
    .filter((e) => e.kind === 'mark' || e.kind === 'read' || (e.kind === 'msg' && e.msg.type !== 'stream_event'))
    .map((e) => ({ ms: e.ms, what: e.kind === 'mark' ? e.what : e.kind === 'read' ? `read ${e.label} answered` : `${e.msg.type}${e.msg.subtype ? '/' + e.msg.subtype : ''}${e.msg.type === 'assistant' && e.msg.message?.usage ? ' with usage' : ''}` }))
  return summary
}
