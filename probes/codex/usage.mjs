#!/usr/bin/env node
// usage probe (2026-11-30): what codex reports about a thread's context use
// and the account's plan limits, when, and in what shape.
//
//   node usage.mjs --cwd DIR --log logs/usage.jsonl [--idle SECONDS]
//   node usage.mjs --summarize logs/usage.jsonl
//
// on a private app-server over stdio it asks account/rateLimits/read before
// any thread exists, starts a new thread and waits --idle seconds (5 by
// default), then sends one turn, a long reply with no commands, and asks the
// read again as soon as the reply streams and once after the turn completes,
// with account/usage/read for the thread beside it. a second app-server then
// resumes the thread and sends no turn, for --idle seconds, to see what
// arrives with none. every server request is declined. it records every frame
// as it arrives.
//
// one model turn. the log holds every frame whole, figures included, and is
// git-ignored. the summary on stdout holds shapes only (../common/shape.mjs)
// and relations computed from the figures, never the figures. --summarize
// prints the summary again from a log, with no app-server and no turn.
import { spawn } from 'node:child_process'
import { createWriteStream, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createInterface } from 'node:readline'
import { shape } from '../common/shape.mjs'

const argv = process.argv.slice(2)
const opt = {}
for (let i = 0; i < argv.length; i++) {
  if (!argv[i].startsWith('--')) continue
  const next = argv[i + 1]
  if (next === undefined || next.startsWith('--')) opt[argv[i].slice(2)] = true
  else { opt[argv[i].slice(2)] = next; i++ }
}

// deltas: too many to name in a timeline.
const quiet = new Set(['item/agentMessage/delta', 'item/reasoning/summaryTextDelta', 'item/reasoning/textDelta', 'item/commandExecution/outputDelta'])

if (typeof opt.summarize === 'string') {
  const entries = readFileSync(opt.summarize, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.kind !== 'summary')
  console.log(JSON.stringify(summarize(entries), null, 2))
  process.exit(0)
}

const cwd = resolve(opt.cwd ?? '.')
const idle = Number(opt.idle ?? 5) * 1000
const log = createWriteStream(opt.log ?? `logs/usage-${Date.now()}.jsonl`)
const t0 = Date.now()
const ms = () => Date.now() - t0
const entries = []
const rec = (kind, data) => { const e = { ms: ms(), kind, ...data }; entries.push(e); log.write(JSON.stringify(e) + '\n') }
const say = (s) => process.stderr.write(`[usage +${(ms() / 1000).toFixed(1)}s] ${s}\n`)
const sleep = (n) => new Promise((r) => setTimeout(r, n))

function server(name) {
  const child = spawn('codex', ['app-server'], { cwd, stdio: ['pipe', 'pipe', 'pipe'] })
  let nextId = 1
  const waiting = new Map()
  const handlers = []
  const send = (frame) => { rec('send', { server: name, frame }); child.stdin.write(JSON.stringify(frame) + '\n') }
  const request = (method, params) => new Promise((res) => { const id = nextId++; waiting.set(id, { res, method, at: Date.now() }); send({ id, method, params }) })
  createInterface({ input: child.stdout }).on('line', (line) => {
    if (!line.trim()) return
    const msg = JSON.parse(line)
    rec('recv', { server: name, frame: msg })
    if (msg.id !== undefined && msg.method === undefined) {
      const w = waiting.get(msg.id)
      if (w) { waiting.delete(msg.id); w.res(msg.error ? { error: msg.error, took: Date.now() - w.at } : { ok: msg.result, took: Date.now() - w.at }) }
      return
    }
    if (msg.id !== undefined && msg.method) { send({ id: msg.id, result: { decision: 'decline' } }); say(`declined ${msg.method}`); return }
    if (!quiet.has(msg.method)) say(`${name} ${msg.method}`)
    for (const h of handlers) h(msg)
  })
  child.stderr.on('data', (d) => rec('stderr', { server: name, text: String(d) }))
  const exited = new Promise((r) => child.on('exit', (code, signal) => r({ code, signal })))
  const init = async () => {
    const r = await request('initialize', { clientInfo: { name: 'mega-usage-probe', version: '0' }, capabilities: { experimentalApi: true } })
    send({ method: 'initialized', params: {} })
    return r
  }
  return { child, request, handlers, exited, init }
}

// asked logs a request and its answer under a label.
const asked = async (s, label, method, params) => {
  const at = ms()
  const r = await s.request(method, params)
  rec('asked', { label, method, askedMs: at, ...r })
  say(`${label}: ${method} ${r.error ? 'error' : 'answered'} in ${r.took} ms`)
  return r
}

const version = await new Promise((r) => { const c = spawn('codex', ['--version']); let o = ''; c.stdout.on('data', (d) => (o += d)); c.on('exit', () => r(o.trim())) })
rec('mark', { what: 'version', version })

const a = server('first')
await a.init()
await asked(a, 'before-thread', 'account/rateLimits/read', {})
const started = await a.request('thread/start', { cwd })
const thread = started.ok.thread.id
rec('mark', { what: 'thread started' })
await sleep(idle)

let completed = false
let midTurn = null
a.handlers.push((m) => {
  if (m.method === 'item/agentMessage/delta' && !midTurn) {
    rec('mark', { what: 'first message delta' })
    midTurn = asked(a, 'mid-turn', 'account/rateLimits/read', {})
  }
  if (m.method === 'turn/completed') completed = true
})
rec('mark', { what: 'prompt sent' })
await a.request('turn/start', { threadId: thread, input: [{ type: 'text', text: 'Write the whole numbers from 1 to 400 in order, separated by single spaces, and nothing else. Do not run any commands.' }] })
while (!completed) await sleep(50)
if (midTurn) await midTurn
await sleep(3000)
await asked(a, 'after-turn', 'account/rateLimits/read', {})
await asked(a, 'after-turn', 'account/usage/read', { threadId: thread })
a.child.stdin.end()
await Promise.race([a.exited, sleep(30000)])
rec('mark', { what: 'first server closed' })

const b = server('resumed')
await b.init()
rec('mark', { what: 'resume sent' })
await b.request('thread/resume', { threadId: thread })
await sleep(idle)
b.child.stdin.end()
await Promise.race([b.exited, sleep(30000)])
rec('mark', { what: 'resumed server closed' })

const summary = summarize(entries)
rec('summary', summary)
log.end()
console.log(JSON.stringify(summary, null, 2))
process.exit(0)

// summarize turns a log into shapes, a timeline and relations. the relations
// are computed from the figures and reported as true, false or a word.
function summarize(entries) {
  const markAt = (what) => entries.find((e) => e.kind === 'mark' && e.what === what)?.ms ?? null
  const notes = entries.filter((e) => e.kind === 'recv' && e.frame.method && e.frame.id === undefined)
  const by = (method, server) => notes.filter((e) => e.frame.method === method && (!server || e.server === server))
  const turnStarted = by('turn/started', 'first')[0]?.ms ?? null
  const turnDone = by('turn/completed', 'first')[0]?.ms ?? null
  const prompted = markAt('prompt sent')
  const asks = entries.filter((e) => e.kind === 'asked')
  const read = (label, method = 'account/rateLimits/read') => asks.find((e) => e.label === label && e.method === method)
  const phase = (e) => (e.server === 'resumed' ? 'after resume, no turn' : prompted === null || e.ms < prompted ? 'before the turn' : turnDone === null || e.ms <= turnDone ? 'in the turn' : 'after the turn')
  const tokens = by('thread/tokenUsage/updated')
  const limits = by('account/rateLimits/updated')
  const summary = { turns: prompted === null ? 0 : 1, version: entries.find((e) => e.what === 'version')?.version ?? null }

  summary.reads = {}
  for (const e of asks) summary.reads[`${e.label} ${e.method}`] = e.error ? { error: shape(e.error) } : { took: e.took, answeredBeforeTurnCompleted: turnDone === null ? null : e.askedMs + e.took < turnDone }
  const last = read('after-turn') ?? read('before-thread')
  summary.rateLimitsReadShape = last?.ok ? shape(last.ok) : null
  summary.rateLimitsByLimitId = last?.ok?.rateLimitsByLimitId ? Object.keys(last.ok.rateLimitsByLimitId).map((k) => (/^[a-z][a-z_\-]{0,39}$/.test(k) ? k : '(an id)')) : null
  // a window's length names the limit: five hours, or a week.
  const length = (w) => (!w ? 'null' : w.windowDurationMins === 300 ? 'five hours' : w.windowDurationMins === 10080 ? 'seven days' : w.windowDurationMins === null ? 'no length' : 'another length')
  summary.windows = last?.ok ? Object.fromEntries(Object.entries({ 'rateLimits (the single view)': last.ok.rateLimits, ...Object.fromEntries(Object.entries(last.ok.rateLimitsByLimitId ?? {}).map(([k, v]) => [/^[a-z][a-z_\-]{0,39}$/.test(k) ? `byLimitId ${k}` : 'byLimitId (an id)', v])) }).map(([k, s]) => [k, { primary: length(s?.primary), secondary: length(s?.secondary) }])) : null
  summary.usageReadShape = read('after-turn', 'account/usage/read')?.ok ? shape(read('after-turn', 'account/usage/read').ok) : null

  const when = (list) => list.map((e) => ({ phase: phase(e), msAfterTurnStarted: turnStarted === null || e.server === 'resumed' ? null : e.ms - turnStarted, msBeforeTurnCompleted: turnDone === null || e.server === 'resumed' ? null : turnDone - e.ms }))
  summary.tokenUsageUpdated = { count: tokens.length, when: when(tokens), shape: tokens.length ? shape(tokens.map((e) => e.frame.params)) : null }
  summary.rateLimitsUpdated = { count: limits.length, when: when(limits), shape: limits.length ? shape(limits.map((e) => e.frame.params)) : null }
  summary.turnCompletedShape = by('turn/completed', 'first')[0] ? shape(by('turn/completed', 'first')[0].frame.params) : null

  const rel = {}
  const tu = tokens.map((e) => ({ server: e.server, u: e.frame.params?.tokenUsage }))
  const inTurn = tu.filter((t) => t.server === 'first' && t.u)
  if (inTurn.length) {
    const fin = inTurn[inTurn.length - 1].u
    rel.contextWindowPresent = tu.every((t) => typeof t.u?.modelContextWindow === 'number')
    rel.lastTotalBelowWindow = typeof fin.modelContextWindow === 'number' ? fin.last.totalTokens < fin.modelContextWindow : null
    rel.lastTotalIsInputPlusOutput = fin.last.totalTokens === fin.last.inputTokens + fin.last.outputTokens
    rel.totalAtLeastLast = fin.total.totalTokens >= fin.last.totalTokens
    const resumed = tu.filter((t) => t.server === 'resumed' && t.u)
    rel.resumedEqualsLastBeforeClose = resumed.length ? JSON.stringify(resumed[resumed.length - 1].u) === JSON.stringify(fin) : null
    rel.resumedLastEqualsLastBeforeClose = resumed.length ? JSON.stringify(resumed[resumed.length - 1].u.last) === JSON.stringify(fin.last) : null
    rel.resumedTotalEqualsTotalBeforeClose = resumed.length ? JSON.stringify(resumed[resumed.length - 1].u.total) === JSON.stringify(fin.total) : null
  }
  const before = read('before-thread')?.ok
  const after = read('after-turn')?.ok
  if (before && after) {
    rel.primaryUsedChangedOverTheTurn = before.rateLimits?.primary?.usedPercent !== after.rateLimits?.primary?.usedPercent
    rel.secondaryUsedChangedOverTheTurn = before.rateLimits?.secondary?.usedPercent !== after.rateLimits?.secondary?.usedPercent
    rel.usedPercentIsInteger = [after.rateLimits?.primary, after.rateLimits?.secondary].filter(Boolean).every((w) => Number.isInteger(w.usedPercent))
    rel.resetsAtIsEpochSeconds = [after.rateLimits?.primary, after.rateLimits?.secondary].filter((w) => w?.resetsAt).every((w) => Math.abs(w.resetsAt * 1000 - Date.now()) < 400 * 24 * 3600 * 1000)
  }
  if (limits.length && after) {
    const u = limits[limits.length - 1].frame.params.rateLimits
    rel.lastUpdateMatchesReadAfterTurn = { primary: u.primary?.usedPercent === after.rateLimits?.primary?.usedPercent, secondary: u.secondary?.usedPercent === after.rateLimits?.secondary?.usedPercent }
    rel.updateLimitIdIsReadsLimitId = u.limitId === after.rateLimits?.limitId
    rel.updateLeavesAccountFieldsNull = { planType: u.planType === null, credits: u.credits === null }
  }
  summary.relations = rel
  summary.timeline = entries
    .filter((e) => e.kind === 'mark' || e.kind === 'asked' || (e.kind === 'recv' && e.frame.method && !quiet.has(e.frame.method)))
    .map((e) => ({ ms: e.ms, what: e.kind === 'mark' ? e.what : e.kind === 'asked' ? `${e.label} ${e.method} answered` : `${e.server} ${e.frame.method}` }))
  return summary
}
