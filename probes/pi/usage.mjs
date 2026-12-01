#!/usr/bin/env node
// usage probe (2026-11-30): what pi reports about a session's context use,
// when, and in what shape, on pi's own default model.
//
//   node usage.mjs --cwd DIR --local PROVIDER[,PROVIDER] --log logs/usage.jsonl [--idle SECONDS]
//   node usage.mjs --summarize logs/usage.jsonl
//
// it starts a new session with `pi --mode rpc --session-id`, passing no
// --model, so pi runs its own default, and asks get_state. unless the model
// pi reports is from a provider --local names, it stops there, before any
// prompt: the probe runs only on a local model. otherwise it asks
// get_session_stats before any prompt, waits --idle seconds (2 by default),
// sends one prompt asking for a short reply and no tools, and asks again as
// soon as the reply streams, at agent_settled, and 3 s after it. that pi is
// then closed, and a second resumes the session with --session and sends no
// prompt: it asks get_session_stats once get_state has answered. a dialog an
// extension raises is never answered: it is recorded and the run stops.
//
// one model turn, on the local model. the log holds every frame whole,
// figures included, and is git-ignored. the summary on stdout holds shapes
// only (../common/shape.mjs) and relations computed from the figures, never
// the figures. --summarize prints the summary again from a log, with no pi
// and no turn.
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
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

// quiet: too many to name in a timeline.
const quiet = new Set(['message_update', 'tool_execution_update'])

if (typeof opt.summarize === 'string') {
  const entries = readFileSync(opt.summarize, 'utf8').trim().split('\n').map((l) => JSON.parse(l)).filter((e) => e.kind !== 'summary')
  console.log(JSON.stringify(summarize(entries), null, 2))
  process.exit(0)
}

if (typeof opt.local !== 'string') {
  process.stderr.write('--local PROVIDER[,PROVIDER] is required: the providers whose models run locally\n')
  process.exit(2)
}
const local = new Set(opt.local.split(','))
const cwd = resolve(opt.cwd ?? '.')
const idle = Number(opt.idle ?? 2) * 1000
const log = createWriteStream(opt.log ?? `logs/usage-${Date.now()}.jsonl`)
const t0 = Date.now()
const ms = () => Date.now() - t0
const entries = []
const rec = (kind, data) => { const e = { ms: ms(), kind, ...data }; entries.push(e); log.write(JSON.stringify(e) + '\n') }
const say = (s) => process.stderr.write(`[usage +${(ms() / 1000).toFixed(1)}s] ${s}\n`)
const sleep = (n) => new Promise((r) => setTimeout(r, n))
const finish = (code) => { log.end(() => process.exit(code)) }

function pi(name, args) {
  const child = spawn('pi', ['--mode', 'rpc', ...args], { cwd, stdio: ['pipe', 'pipe', 'pipe'] })
  let next = 1
  const waiting = new Map()
  const handlers = []
  const send = (frame) => { rec('send', { pi: name, frame }); child.stdin.write(JSON.stringify(frame) + '\n') }
  const request = (frame) => new Promise((res) => { const id = `u${next++}`; waiting.set(id, { res, at: Date.now() }); send({ id, ...frame }) })
  createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', (line) => {
    if (!line.trim()) return
    let f
    try { f = JSON.parse(line) } catch { rec('unreadable', { pi: name, line: line.slice(0, 200) }); return }
    rec('recv', { pi: name, frame: f })
    if (f.type === 'response' && waiting.has(f.id)) {
      const w = waiting.get(f.id)
      waiting.delete(f.id)
      w.res({ ...f, took: Date.now() - w.at })
      return
    }
    if (!quiet.has(f.type)) say(`${name} ${f.type}`)
    for (const h of handlers) h(f)
  })
  child.stderr.on('data', (d) => rec('stderr', { pi: name, text: String(d) }))
  const exited = new Promise((r) => child.on('exit', (code, signal) => r({ code, signal })))
  return { child, request, handlers, exited }
}

// asked logs get_session_stats's answer under a label.
const stats = async (p, label) => {
  const at = ms()
  const r = await p.request({ type: 'get_session_stats' })
  rec('asked', { label, askedMs: at, took: r.took, success: r.success, data: r.data, error: r.error })
  say(`${label}: get_session_stats ${r.success ? 'answered' : 'failed'} in ${r.took} ms`)
  return r
}

const version = await new Promise((r) => { const c = spawn('pi', ['--version']); let o = ''; c.stdout.on('data', (d) => (o += d)); c.on('exit', () => r(o.trim())) })
rec('mark', { what: 'version', version })

const session = randomUUID()
const a = pi('first', ['--session-id', session])
// a dialog is never answered: the run stops.
let dialog = false
a.handlers.push((f) => {
  if (f.type === 'extension_ui_request' && ['select', 'confirm', 'input', 'editor'].includes(f.method)) {
    dialog = true
    rec('mark', { what: 'unexpected dialog' })
  }
})
await sleep(1500)
const state = await a.request({ type: 'get_state' })
const provider = state.data?.model?.provider ?? ''
rec('mark', { what: 'default model', local: local.has(provider) })
if (!local.has(provider)) {
  say(`stopped: pi's default model is from '${provider || 'no provider'}', which --local does not name; no prompt was sent`)
  a.child.stdin.end()
  await Promise.race([a.exited, sleep(10000)])
  a.child.kill('SIGKILL')
  finish(3)
} else {
  await stats(a, 'new session, before any prompt')
  await sleep(idle)

  let settled = false
  let midTurn = null
  let atEnd = null
  a.handlers.push((f) => {
    if (f.type === 'message_update' && f.assistantMessageEvent?.type === 'text_delta' && !midTurn) {
      rec('mark', { what: 'first text delta' })
      midTurn = stats(a, 'mid-turn, as the reply streams')
    }
    if (f.type === 'agent_settled') {
      settled = true
      atEnd = stats(a, 'at agent_settled')
    }
  })
  rec('mark', { what: 'prompt sent' })
  const sent = await a.request({ type: 'prompt', message: 'Reply with the word ALPHA-USAGE and nothing else. Do not use any tools.' })
  rec('mark', { what: 'prompt answered', success: sent.success })
  const deadline = Date.now() + 300000
  while (!settled && !dialog && Date.now() < deadline) await sleep(50)
  if (midTurn) await midTurn
  if (atEnd) await atEnd
  if (settled) {
    await sleep(3000)
    await stats(a, '3 s after agent_settled')
  } else {
    rec('mark', { what: dialog ? 'stopped at a dialog' : 'no agent_settled in 300 s' })
  }
  a.child.stdin.end()
  await Promise.race([a.exited, sleep(30000)])
  rec('mark', { what: 'first pi closed' })

  if (settled) {
    const b = pi('resumed', ['--session', session])
    await sleep(1500)
    await b.request({ type: 'get_state' })
    await stats(b, 'resumed, no prompt')
    await sleep(idle)
    b.child.stdin.end()
    await Promise.race([b.exited, sleep(30000)])
    rec('mark', { what: 'resumed pi closed' })
  }

  const summary = summarize(entries)
  rec('summary', summary)
  console.log(JSON.stringify(summary, null, 2))
  finish(settled ? 0 : 1)
}

// summarize turns a log into shapes, a timeline and relations. the relations
// are computed from the figures and reported as true or false; no figure
// leaves this function.
function summarize(entries) {
  const version = entries.find((e) => e.what === 'version')?.version
  const asks = entries.filter((e) => e.kind === 'asked')
  const turns = entries.filter((e) => e.kind === 'mark' && e.what === 'prompt sent').length
  const usage = (e) => e.data?.contextUsage
  const window0 = asks.map(usage).find((u) => u)?.contextWindow
  const timeline = entries
    .filter((e) => (e.kind === 'recv' && !quiet.has(e.frame.type) && e.frame.type !== 'response') || e.kind === 'mark' || e.kind === 'asked')
    .map((e) => ({ ms: e.ms, what: e.kind === 'recv' ? `${e.pi} ${e.frame.type}` : e.kind === 'asked' ? `asked: ${e.label}` : e.what }))
  const byLabel = Object.fromEntries(asks.map((e) => [e.label, e]))
  const tokensOf = (label) => usage(byLabel[label])?.tokens
  return {
    version,
    modelTurns: turns,
    defaultModelLocal: entries.find((e) => e.what === 'default model')?.local ?? null,
    asks: asks.map((e) => {
      const u = usage(e)
      return {
        label: e.label,
        answered: e.success === true,
        tookMs: e.took,
        shape: e.success ? shape(e.data) : null,
        contextUsage: u === undefined ? 'absent' : {
          tokensNull: u.tokens === null,
          tokensZero: u.tokens === 0,
          percentNull: u.percent === null,
          percentIsInteger: Number.isInteger(u.percent),
          percentIsTheRatio: u.tokens !== null && u.contextWindow > 0 && u.percent !== null ? Math.abs(u.percent - (100 * u.tokens) / u.contextWindow) < 1e-6 : null,
          percentIsTheRoundedRatio: u.tokens !== null && u.contextWindow > 0 && u.percent !== null ? u.percent === Math.round((100 * u.tokens) / u.contextWindow) : null,
          tokensWithinWindow: u.tokens !== null ? u.tokens <= u.contextWindow : null,
          sameWindowAsFirst: u.contextWindow === window0,
        },
      }
    }),
    relations: {
      tokensGrewOverTheTurn: tokensOf('at agent_settled') != null && tokensOf('new session, before any prompt') != null ? tokensOf('at agent_settled') > tokensOf('new session, before any prompt') : null,
      sameAtSettledAndThreeSecondsLater: tokensOf('at agent_settled') != null ? tokensOf('at agent_settled') === tokensOf('3 s after agent_settled') : null,
      resumedEqualsTheLast: tokensOf('resumed, no prompt') !== undefined ? tokensOf('resumed, no prompt') === tokensOf('3 s after agent_settled') : null,
    },
    timeline,
  }
}
