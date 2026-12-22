// browser check: the conversation view on long conversations, against the
// fakes. includes copying the destinations of markdown links and images
// from a prompt and the reply, saved as shots/links.png.
//
//   make checks SUITE=conversation
//
// two conversations are launched on the fake claude and released, the
// service is stopped, and lib/gen.mjs extends each log to about twenty
// thousand events; B's log then ends in a native event the page is never
// sent. what it checks: opening reads only the tail, at the newest reply, ten
// turns, saying how much is earlier, and moves the reading position; Show
// earlier adds ten turns holding the view; the native toggle refetches what
// is shown and hiding fetches nothing; Show all loads everything holding the
// view; a log ending in a native event is read through it and goes idle; a
// streamed reply keeps the rendered rows at the tail with no long task; a
// dropped stream names what it waits for in the footer, and the reconnect
// reads only what was missed; that read, failed, is named and tried again on
// the same connection, and brings what the page missed; a held, then failed, opening read names the
// request, its time, the attempt and the error, and lands on the retry; the
// connecting view names a failing state read. and the column: the
// conversation's 960px column centred in its pane, with the panel open and
// collapsed to the rail, its header, history, input panel, show-earlier bar,
// newer-activity control and the shutdown banner sharing it; the project page
// and the connecting view centred the same way; and the labels, none on the
// operator's own prompts, "outside mega" on one from outside, "From outside
// mega" on its reply. and each turn's line: hidden at rest, shown on hover
// and on focus with nothing moving, staying in the notice colour when the
// fake reports another model than the one asked for; after what it ran with,
// when its prompt was sent and how long it took, the turn in flight when it
// started, and a turn recorded before mega kept what it ran with its time
// alone, with its date from another day; each prompt's time as its title,
// "Imported" on one from outside; every time in the service's zone while
// the page reports UTC. and an older log: its choice_filled row, a mode
// report flagged mode_confirmed and an old failed import each shown as a row
// of its kind and paged, the import marking an error until the next start;
// a registry entry with no model left unfilled at start-up, its launch
// refused with what to choose, a model chosen for it on the control bar while
// idle, and the launch then made. and a turn cut short by its runtime's exit
// or by a release with no end reported: no outcome for it, the next turn its
// own block, timed from its own prompt, and paged apart; a release after a
// turn ended shown and paged as before. and a failed turn saying why, on
// each fake, for an api failure and for a refused prompt, with no reason,
// an interrupted turn and a historical failure whose text is its status
// word reading as before, saved as shots/turn-failed.png;
// the calls a claude killed mid-turn left with no result, under its
// runtime's error, and none of an earlier turn, none on an exit that left
// none, and none until Show earlier loads the cut turn, saved as
// shots/unfinished-calls.png; and claude's denial of a call by itself, kept
// with its reason among the native events; and a codex that exits after a
// web search, naming no call. and a pi conversation: pi's own words about
// how it asks under its header, its prompt, tool call and reply as the
// others', the prompt's bookkeeping hidden, its gated tool call waiting on
// the dialog rather than running, and its turn line with no mode. and
// actions, for each harness's fake: a failed one marked while collapsed;
// expanded, the whole invocation, past the one line's cut, then the result;
// another tool's input field by field; the copy control; an action
// recorded with nothing its adapter reads, showing its one line; and a web
// search the fake codex reports for the turn before while the next runs,
// with no spinner and not named on the activity line, as it is not that
// turn's, and a message of the turn before, and text streamed for it,
// leaving the next turn's streaming reply be. it saves
// each harness's expanded command and input as
// shots/action-{claude,codex,pi}{,-input}.png.
// and the runtime-started line: unmarked, with
// no added words, for a version inside the tested range and for one newer,
// the normal state; marked in the notice colour for one older, the range
// after the version and the sentence in its title; and nothing refused. and the MCP servers: an item in the More menu with the
// count, a mark on More while a server failed or needs signing in, in view at
// the bottom, and the list the item opens, with each
// status, an error, the harness's own place to sign in, tools on expansion,
// and nothing to change; a sign-in followed; never attention; nothing with no
// runtime; for claude and for codex. and the context use, for claude and for
// codex: one item on the control bar after a turn, before the mode, model
// and effort and in view, a still ring, empty for zero and red from 80%,
// with the header keeping the harness and its version alone. its title has
// the figures, when they were reported and, for claude, where it compacts;
// the tokens alone where codex names no window, no item without a report;
// kept on release, saying the
// runtime has stopped since; and pi's, with nothing of compaction; saved as
// shots/context-claude.png.
// it saves the centred conversation, light
// and dark, with the panel open and collapsed, and the start lines,
// shots/start-{tested,newer,older}.png, and the pi conversation,
// shots/pi-conversation.png. and a question's row in the history, once
// answered, copying the question as its card did, as markdown and as plain
// text, after a reload too; saved as shots/question-row-copy.png. and copy
// with citation, read from the clipboard after real presses: a reply's and a
// prompt's, compared whole; the credit with two types, a type of the
// operator's own, none, and a title that is already the types; every line of
// a quote marked, a fence and a credit-like line among them; a block's, in
// its fence under its message's credit, with a language, with none, and in a
// longer fence around three backticks; a fence-only reply's block controls
// and its own taking a real click; none on the streaming reply or its
// blocks, an action or a question's row, and the other copies unchanged; and
// each pasted into another conversation's reply box and sent, the credit, the
// quote and a typed line outside it, and a quote holding a code block. it
// saves a reply with blocks, hovered, as shots/citation-{light,dark}.png,
// and a fence-only reply, at rest and hovered, as
// shots/citation-fence-{light,dark}{,-hover}.png. and a codex read-only
// sandbox: the glyph on the control bar from a start with no prompt, its one
// sentence, its place beside the environment's mark, wide and narrow, and
// none for another sandbox, on release or with supervision lost; saved as
// shots/read-only-*.png.
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { seedExchange } from '../shim/claude/fake/sessionStore.mjs'
import { appendImported, appendNative, appendTurns } from './lib/gen.mjs'
import { footStatus, reconnectable, suite, tested } from './lib/mega.mjs'

// the service runs in one time zone and the pages in another, UTC, as a
// hardened browser reports; every time the page says is the service's.
const serviceZone = 'Asia/Kolkata'
const t = await suite('conversation', { tz: serviceZone })
const { url, port, check, must, until, api, convOf, readState } = t

// two conversations, launched and released, then made long while the service
// is stopped.
const P = await t.register('long', t.checkout('long'))
const A = (await t.launch(P.id, 'claude', 'echo\nhello')).id
const B = (await t.launch(P.id, 'claude', 'echo\nhello')).id
const C = (await t.launch(P.id, 'claude', 'echo\nhello', { name: 'imported' })).id
const gap = await t.launch(P.id, 'claude', 'echo\nmanaged before the release', { name: 'older gap' })
const unknown = await t.launch(P.id, 'claude', 'echo\nunknown session', { name: 'unknown session' })
const legacy = await t.launch(P.id, 'claude', 'echo\nlegacy completed', { name: 'legacy loss' })
const olderLog = await t.launch(P.id, 'claude', 'echo\nbefore the older lines', { name: 'older lines' })
const historical = await t.launch(P.id, 'claude', 'echo\nbefore the historical failure', { name: 'historical failure' })
for (const id of [A, B, C, gap.id, olderLog.id, historical.id]) {
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/release`)
}
await until('all released', async () => (await Promise.all([A, B, C, gap.id, olderLog.id, historical.id].map(convOf))).every((c) => c.state === 'none'))
await t.stop()
const logOf = (id) => join(t.dir, 'data', 'conversations', id, 'events.jsonl')
// work done on the session outside mega, which mega neither marks nor shows.
const terminalReply = 'terminal reply outside mega'
seedExchange(join(t.dir, 'fakeshim'), gap.native_id, {
  prompt: 'terminal prompt with attachment',
  reply: terminalReply,
  attachment: true,
})

const readLog = (id) => readFileSync(logOf(id), 'utf8').trim().split('\n').map(JSON.parse)
const writeLog = (id, rows) => writeFileSync(logOf(id), rows.map((ev) => JSON.stringify(ev) + '\n').join(''))
const registry = join(t.dir, 'data/registry.yaml')
function rewriteConversation(id, rewrite) {
  const doc = readFileSync(registry, 'utf8')
  const rows = doc.split(/(?=^[ \t]*- )/m)
  const index = rows.findIndex((row) => new RegExp(`^[ \t]+id: ['"]?${id}['"]?$`, 'm').test(row))
  if (index < 0) throw new Error(`could not find scratch conversation ${id}`)
  rows[index] = rewrite(rows[index])
  writeFileSync(registry, rows.join(''))
}
const loseBinding = (row) => row.replace(/^[ \t]*native_id: .*\n/m, '')
// the release as an earlier build wrote it, with a gap flag on its stop.
writeLog(gap.id, readLog(gap.id).map((ev) => (ev.kind === 'runtime' && ev.status === 'stopped' ? { ...ev, gap: true } : ev)))
rewriteConversation(unknown.id, (row) => loseBinding(row).replace(/runtime: none/, 'runtime: running'))
writeLog(unknown.id, readLog(unknown.id).filter((ev) => ev.status === 'starting'))
const prior = readLog(legacy.id).filter((ev) => ev.kind !== 'runtime' || ev.status !== 'stopped' && ev.status !== 'stopping')
const past = Date.now() - 3600_000
const legacyEvents = [
  { kind: 'user', text: 'prompt before supervision was lost', origin: 'managed', at: new Date(past).toISOString() },
  { kind: 'assistant', text: 'reply before supervision was lost', origin: 'managed', at: new Date(past + 1000).toISOString() },
  { kind: 'runtime', status: 'unsupervised', text: 'legacy loss record', origin: 'service', at: new Date(past + 2000).toISOString() },
]
writeLog(legacy.id, [...prior, ...legacyEvents.map((ev, i) => ({ ...ev, seq: prior.at(-1).seq + i + 1 }))])
rewriteConversation(legacy.id, (row) => row.replace(/runtime: none/, 'runtime: unsupervised'))
// lines only earlier builds wrote, read as today's build reads them: the
// one-time fill of a request, a mode report flagged as only confirming, and
// a failed import of the old form. the registry entry lacks a model, as one
// from before every request was concrete.
const olderPrior = readLog(olderLog.id)
const olderAt = Date.parse(olderPrior.at(-1).at)
const olderLines = [
  { kind: 'runtime', status: 'choice_filled', origin: 'service', text: 'filled in from what the harness last reported', facts: { model: 'fake-opus-1', permission_mode: 'default' } },
  { kind: 'runtime', status: 'mode_changed', origin: 'managed', facts: { permission_mode: 'plan', mode_confirmed: true } },
  { kind: 'runtime', status: 'resuming', origin: 'service' },
  { kind: 'runtime', status: 'error', origin: 'service', text: 'native history could not be read: an old import' },
]
writeLog(olderLog.id, [...olderPrior, ...olderLines.map((ev, i) => ({ ...ev, seq: olderPrior.at(-1).seq + i + 1, at: new Date(olderAt + (i + 1) * 1000).toISOString() }))])
rewriteConversation(olderLog.id, (row) => row.replace(/^[ \t]+model: .*\n/m, ''))
// a failed turn as the adapters recorded it before they gave reasons: its
// status word, "failed", as its text. no adapter writes that shape now.
const historicalPrior = readLog(historical.id)
const historicalAt = Date.parse(historicalPrior.at(-1).at)
const historicalLines = [
  { kind: 'user', origin: 'managed', text: 'prompt before the historical failure' },
  { kind: 'turn_end', status: 'error', origin: 'managed', text: 'failed' },
]
writeLog(historical.id, [...historicalPrior, ...historicalLines.map((ev, i) => ({ ...ev, seq: historicalPrior.at(-1).seq + i + 1, at: new Date(historicalAt + (i + 1) * 1000).toISOString() }))])
const genA = appendTurns(logOf(A), 20000, 1)
const genB = appendTurns(logOf(B), 20000, 2)
appendNative(logOf(B))
appendImported(logOf(C))
t.say(`generated ${genA.seq} events in ${genA.turns} turns, and ${genB.seq} in ${genB.turns}`)
await t.start()

const page = await t.page({ width: 1440, height: 900, timezoneId: 'UTC' })
// inZone formats a time as the page does, in a zone: the service's unless
// another is named.
const inZone = (at, options, zone = serviceZone) =>
  page.evaluate(([at, options, zone]) => new Intl.DateTimeFormat([], { ...options, timeZone: zone }).format(new Date(at)), [at, options, zone])
const minute = { hour: '2-digit', minute: '2-digit' }
const toSecond = { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', timeZoneName: 'short' }
// lasted is how long a turn took, as the activity line says it.
const lasted = (ms) => {
  const s = Math.floor(ms / 1000)
  if (s < 1) return 'under 1s'
  if (s < 60) return `${s}s`
  const m = Math.floor(s / 60)
  return m < 60 ? `${m}m ${s % 60}s` : `${Math.floor(m / 60)}h ${m % 60}m`
}
// turnTimes is when each ended turn of a conversation's newest ten was sent,
// its prompt's time, and when it ended.
const turnTimes = async (id) => {
  const evs = (await api('GET', `/api/conversations/${id}/events?turns=10`)).body.events
  const out = []
  let sent
  for (const e of evs) {
    if (e.kind === 'user' && !sent) sent = e.at
    if (e.kind === 'turn_end') {
      if (sent) out.push({ sent, ended: e.at })
      sent = undefined
    }
  }
  return out
}
const reads = []
page.on('request', (r) => {
  if (r.url().includes('/events')) reads.push(r.url().replace(url, ''))
})
const rows = () =>
  page.evaluate(() => {
    const rs = [...document.querySelectorAll('.events [data-seq]')].map((e) => Number(e.dataset.seq))
    return { count: rs.length, first: rs[0], last: rs.at(-1) }
  })
const inView = (n) => {
  const h = [...document.querySelectorAll('h3,h4,h5,h6')].find((e) => e.textContent === n)
  if (!h) return false
  const r = h.getBoundingClientRect()
  return r.top >= 0 && r.bottom <= window.innerHeight
}
const earlierText = () => page.locator('.earlier .muted').first().textContent()
const firstInView = () =>
  page.evaluate(() => {
    const e = [...document.querySelectorAll('.events [data-seq]')].find((x) => x.getBoundingClientRect().bottom > 0)
    return { seq: e.dataset.seq, top: e.getBoundingClientRect().top }
  })
const topOf = (seq) => page.evaluate((s) => document.querySelector(`.events [data-seq="${s}"]`).getBoundingClientRect().top, seq)

// open A: the tail, at the newest activity.
await page.goto(`${url}/#/c/${A}`)
await page.waitForFunction(inView, `turn ${genA.turns}`, { timeout: 30000, polling: 50 })
const tailA = (await api('GET', `/api/conversations/${A}/events?turns=10`)).body
check(reads.length === 1 && /events\?turns=10$/.test(reads[0]), `opening reads only the tail: ${reads.join(', ')}`)
let r = await rows()
check(r.first >= tailA.from && r.count < 400, `only the tail is rendered: ${r.count} rows from seq ${r.first} (tail from ${tailA.from})`)
check((await earlierText()).startsWith(`${tailA.earlier.turns} earlier turns`), `the page says how much is earlier: "${await earlierText()}"`)
check((await page.locator('.events .message.user').count()) === 10, 'ten turns shown')
await until('A read through the tail', async () => (await convOf(A)).read_seq === tailA.through)
check(true, `the reading position follows the newest event given: ${tailA.through}`)
// those turns have no record of what they ran with, so their lines have
// their time alone; generated a week ago, each has its date.
const genTimes = await turnTimes(A)
const genLast = genTimes.at(-1)
const genLine = (await page.locator('.events .turn-end:not(.pending) .turn-line').last().textContent()) ?? ''
const genWant = `Sent ${await inZone(genLast.sent, { month: 'short', day: 'numeric' })} ${await inZone(genLast.sent, minute)} · took ${lasted(Date.parse(genLast.ended) - Date.parse(genLast.sent))}`
check(
  (await page.locator('.events .turn-end').count()) >= 10 &&
    (await page.locator('.events .turn-line').count()) === (await page.locator('.events .turn-end:not(.pending)').count()) &&
    genLine === genWant &&
    (await inZone(genLast.sent, minute, 'UTC')) !== (await inZone(genLast.sent, minute)),
  `turns with no record of what they ran with still show their time, from another day with its date, in the service's zone: "${genLine}"`,
)
await t.shot(page, 'tail')

// the column: 960 pixels, in the middle of its pane, and everything in the
// conversation shares it. it re-centres when the panel collapses to the rail.
const column = (p, sel) =>
  p.evaluate((s) => {
    const main = document.querySelector('.main').getBoundingClientRect()
    const pane = document.querySelector('.main').clientWidth
    const e = document.querySelector(s).getBoundingClientRect()
    return { left: Math.round(e.left - main.left), right: Math.round(main.left + pane - e.right), width: Math.round(e.width), x: Math.round(e.left), end: Math.round(e.right) }
  }, sel)
const centred = (c) => Math.abs(c.left - c.right) <= 1
const open = await column(page, '.conversation')
check(open.width === 960 && centred(open), `the conversation's column is 960px, centred in its pane: ${open.left}px either side`)
const inColumn = async (sel) => {
  const c = await column(page, sel)
  const conv = await column(page, '.conversation')
  return c.x === conv.x && c.end === conv.end
}
check((await inColumn('.conversation-head')) && (await inColumn('.events')) && (await inColumn('.panel-cluster')) && (await inColumn('.earlier')), 'the header, the history, the input panel and the show-earlier bar share the column')
await t.shot(page, 'centred-light-panel')
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await page.locator('nav.rail').waitFor()
await until('re-centred', async () => {
  const c = await column(page, '.conversation')
  return centred(c) && c.left > open.left
})
const railed = await column(page, '.conversation')
check(railed.width === 960, `collapsed to the rail, the column re-centres in the wider pane: ${railed.left}px either side`)
await t.shot(page, 'centred-light-rail')
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
await page.locator('nav.sidebar').waitFor()
// and the banners that span it: the shutdown gate's.
check((await api('POST', '/api/shutdown/arm')).status === 202, 'a shutdown armed, for its banner')
await page.locator('.gate-banner').waitFor()
check(await inColumn('.gate-banner'), 'the shutdown banner spans the same column')
await api('POST', '/api/shutdown/cancel')
await until('the banner gone', async () => (await page.locator('.gate-banner').count()) === 0)

// toTop scrolls to the top of what is shown as a reader does, with the
// mouse wheel: only the reader ends following, and a view still following
// the bottom would be put back there at the next change of the dock.
const toTop = async () => {
  const box = await page.locator('.main').boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 80)
  await page.mouse.wheel(0, -1e7)
  await until('the view at the top', async () => (await page.evaluate(() => document.querySelector('.main').scrollTop)) === 0)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}

// show earlier: ten more turns above, the view held.
await toTop()
const anchor = await firstInView()
reads.length = 0
await page.getByRole('button', { name: 'Show the ten turns before these' }).click()
await until('ten more prompts', async () => (await page.locator('.events .message.user').count()) === 20)
const moved = await topOf(anchor.seq)
check(Math.abs(moved - anchor.top) <= 2, `show earlier holds the view: row ${anchor.seq} at ${Math.round(anchor.top)} then ${Math.round(moved)}`)
check(reads.length === 1 && reads[0].includes(`before=${tailA.from}`) && reads[0].includes('turns=10'), `show earlier reads the ten turns before: ${reads.join(', ')}`)
check((await earlierText()).startsWith(`${tailA.earlier.turns - 10} earlier turns`), `the count drops by ten: "${await earlierText()}"`)

// the native toggle refetches what is shown, with native events.
const shownFrom = (await rows()).first
reads.length = 0
await page.getByRole('button', { name: 'More' }).click()
await page.getByRole('menuitemcheckbox', { name: 'Native events' }).click()
await until('native rows', async () => (await page.locator('.events details.native').count()) > 0)
check(reads.length === 1 && reads[0].includes('native=1') && reads[0].includes('since='), `showing native events refetches what is shown: ${reads.join(', ')}`)
reads.length = 0
await page.getByRole('button', { name: 'More' }).click()
await page.getByRole('menuitemcheckbox', { name: 'Native events' }).click()
await until('no native rows', async () => (await page.locator('.events details.native').count()) === 0)
check(reads.length === 0, `hiding them fetches nothing: ${reads.join(', ')}`)
check((await rows()).first <= shownFrom, 'the stretch shown is unchanged')

// show all.
await toTop()
const anchor2 = await firstInView()
reads.length = 0
await page.getByRole('button', { name: 'Show the whole history' }).click()
await until('the earlier bar goes', async () => (await page.locator('.earlier').count()) === 0, 60000)
const moved2 = await topOf(anchor2.seq)
r = await rows()
check(r.first === 1 && (await page.locator('.events .message.user').count()) === genA.turns + 1, `show all loads everything: ${r.count} rows from seq ${r.first}`)
check(Math.abs(moved2 - anchor2.top) <= 2, `show all holds the view: row ${anchor2.seq} at ${Math.round(anchor2.top)} then ${Math.round(moved2)}`)
check(reads.length === 1 && /events\?before=\d+$/.test(reads[0]), `show all reads everything before: ${reads.join(', ')}`)

// B: a log that ends in a native event. the reading position reaches it, and
// B's unread clears, although the page was never sent that event.
const bBefore = await convOf(B)
check(bBefore.attention === 'unread', `B starts unread (read ${bBefore.read_seq}, last ${bBefore.last_seq})`)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, B)
await page.waitForFunction(inView, `turn ${genB.turns}`, { timeout: 30000, polling: 50 })
await until('B read through its native last event', async () => (await convOf(B)).read_seq === bBefore.last_seq)
check((await convOf(B)).attention === 'idle', `B is read through its native last event ${bBefore.last_seq} and idle`)

// a streamed reply on B re-renders only the loaded tail, without long tasks.
await page.evaluate(() => {
  window.__long = []
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__long.push(Math.round(e.duration))
  }).observe({ type: 'longtask', buffered: false })
})
const body = Array.from({ length: 60 }, (_, i) => `Line ${i + 1} of a streamed reply, with \`code\` and **bold** words.`).join('\n\n')
const before = (await rows()).count
// read from higher up, so new activity arrives below the view. the view
// leaves the bottom by the reader's own wheel: only the reader ends
// following, so a scripted scroll would not. a scroll event is delivered
// before the next frame, so after two frames the page knows the view has left
// the bottom.
await toTop()
check((await api('POST', `/api/conversations/${B}/prompt`, { text: `stream 25 12\n${body}` })).status === 202, 'a streamed reply is asked for')
await page.locator('.message.streaming').waitFor({ timeout: 20000 })
const newerButton = page.locator('.newer button')
await newerButton.waitFor()
const newerAt = await newerButton.boundingBox()
const columnNow = await column(page, '.conversation')
check(Math.abs(newerAt.x + newerAt.width / 2 - (columnNow.x + columnNow.end) / 2) <= 1, 'the newer-activity control sits in the middle of the column')
await until('the reply lands', async () => (await page.locator('.message.streaming').count()) === 0 && (await page.getByText('Line 60 of a streamed reply').count()) > 0, 60000)
const longTasks = await page.evaluate(() => window.__long)
const after = (await rows()).count
check(after - before < 10 && before < 400, `the history held stays the tail: ${before} rows, then ${after}`)
check(longTasks.filter((d) => d >= 100).length === 0, `streaming caused no long task of 100 ms or more: ${JSON.stringify(longTasks)}`)

// the operator's own prompts carry no label; a prompt and a reply from
// outside mega say so.
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, C)
await until('C shown', async () => (await page.locator('.events .message.assistant', { hasText: 'a reply given in a terminal' }).count()) === 1)
const prompts = page.locator('.events .message.user')
const own = prompts.filter({ hasText: 'echo' })
const outside = prompts.filter({ hasText: 'a prompt typed in a terminal' })
const reply = page.locator('.events .message.assistant', { hasText: 'a reply given in a terminal' })
check((await own.locator('.who').count()) === 0 && (await prompts.locator('.who', { hasText: /^you/i }).count()) === 0, "the operator's own prompts carry no label")
check((await outside.locator('.who').textContent()) === 'outside mega' && (await reply.locator('.who').textContent()) === 'From outside mega', 'a prompt from outside mega reads "outside mega", and its reply "From outside mega"')
const outsideTitle = (await outside.getAttribute('title')) ?? ''
check(outsideTitle.startsWith('Imported '), `its title says when mega imported it, not when it was sent: "${outsideTitle}"`)
await t.shot(page, 'outside')

// each turn's line: what it ran with, hidden at rest, shown while the
// pointer is over the turn or focus is inside it, in space the turn already
// has, so nothing moves. a turn that ran with another model than it asked
// for keeps its line, in the notice colour, naming both. the fake's
// fallback verb reports another model for one turn.
const L = (await t.launch(P.id, 'claude', 'echo\nhello', { name: 'turn lines' })).id
await t.idle(L)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, L)
const lineOf = (block) => block.locator('.turn-end:not(.pending) .turn-line')
const firstTurn = page.locator('.events .turn-block').filter({ has: page.locator('.turn-end:not(.pending)') }).first()
const firstLine = lineOf(firstTurn)
await firstLine.waitFor({ state: 'attached' })
const opacity = (loc) => loc.evaluate((e) => getComputedStyle(e).opacity)
// layout is where every row of the history and the reply box stand.
const layout = () =>
  page.evaluate(() =>
    JSON.stringify([...document.querySelectorAll('.events [data-seq], .events .message, form.reply')].map((e) => {
      const r = e.getBoundingClientRect()
      return [Math.round(r.top * 10), Math.round(r.left * 10), Math.round(r.height * 10), Math.round(r.width * 10)]
    })),
  )
// turnShot saves a turn with a margin, since its line overhangs the turn's
// separator into the gap below.
const turnShot = async (block, name) => {
  const b = await block.boundingBox()
  await page.screenshot({ path: `${t.dir}/shots/${name}.png`, clip: { x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 } })
}
const rest = async () => {
  await page.mouse.move(2, 2)
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
}
await rest()
await until('the line hidden at rest', async () => (await opacity(firstLine)) === '0')
const lineText = await firstLine.textContent()
const [firstTimes] = await turnTimes(L)
const firstWant = `Ran Fake Opus · medium · ask · sent ${await inZone(firstTimes.sent, minute)} · took ${lasted(Date.parse(firstTimes.ended) - Date.parse(firstTimes.sent))}`
check(lineText === firstWant, `a turn carries one line, hidden at rest: what it ran with, when its prompt was sent and how long it took: "${lineText}"`)
check(
  (await inZone(firstTimes.sent, minute, 'UTC')) !== (await inZone(firstTimes.sent, minute)) && (await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)) === 'UTC',
  'the time is the service’s, not the page’s own UTC',
)
const lineTitle = await firstLine.getAttribute('title')
check(
  (lineTitle ?? '').startsWith('Asked for ') && (lineTitle ?? '').endsWith(`. Sent ${await inZone(firstTimes.sent, toSecond)}; ended ${await inZone(firstTimes.ended, toSecond)}`),
  `its title has both times to the second, with the zone: "${lineTitle}"`,
)
const promptTitle = await firstTurn.locator('.message.user').getAttribute('title')
check(promptTitle === `Sent ${await inZone(firstTimes.sent, toSecond)}`, `the operator's prompt carries its time as its title: "${promptTitle}"`)
const atRest = await layout()
await turnShot(firstTurn, 'turn-rest')
await firstTurn.locator('.message.assistant').hover()
await until('the line shown on hover', async () => (await opacity(firstLine)) === '1')
check((await layout()) === atRest, 'shown while the pointer is over the turn, and nothing moves')
await turnShot(firstTurn, 'turn-hover')
await rest()
await until('the line hidden again', async () => (await opacity(firstLine)) === '0')
await firstTurn.locator('.message.assistant .block-copy button').first().focus()
await until('the line shown on focus', async () => (await opacity(firstLine)) === '1')
check((await layout()) === atRest, 'shown while focus is inside the turn, and nothing moves')
await rest()
const reply2 = page.getByRole('textbox', { name: 'Reply' })
await reply2.click()
await reply2.fill('fallback fake-sonnet-1')
await reply2.press('Control+Enter')
await until('the fallback turn ended', async () => {
  const c = await convOf(L)
  return !c.turn_active && (await page.locator('.events .turn-line.differs').count()) === 1
}, 30000)
await rest()
const differs = page.locator('.events .turn-line.differs')
const differsStyle = await differs.evaluate((e) => {
  const s = getComputedStyle(e)
  const probe = document.createElement('span')
  probe.style.background = 'var(--notice-bg)'
  probe.style.borderColor = 'var(--notice-line)'
  probe.style.borderStyle = 'solid'
  document.body.append(probe)
  const want = getComputedStyle(probe)
  const out = { opacity: s.opacity, bg: s.backgroundColor, border: s.borderTopColor, wantBg: want.backgroundColor, wantBorder: want.borderTopColor }
  probe.remove()
  return out
})
const differsText = await differs.textContent()
check(
  differsStyle.opacity === '1' && differsStyle.bg === differsStyle.wantBg && differsStyle.border === differsStyle.wantBorder,
  `a turn that ran with another model keeps its line at rest, in the notice colour: ${JSON.stringify(differsStyle)}`,
)
check(differsText.startsWith('Ran Fake Sonnet, asked Default · medium · ask · sent '), `and names both: "${differsText}"`)
check((await opacity(firstLine)) === '0', 'while a turn that ran as asked keeps its line hidden')
await turnShot(page.locator('.events .turn-block').filter({ has: page.locator('.turn-line.differs') }), 'turn-mismatch')
// the turn in flight shows its line on hover once it has run, in the space
// its separator will take.
await reply2.click()
await reply2.fill('drip 6 400')
await reply2.press('Control+Enter')
await rest()
const pending = page.locator('.events .turn-end.pending .turn-line')
await until('the turn in flight has run', async () => (await pending.count()) === 1 && ((await pending.textContent()) ?? '').startsWith('Ran'), 30000)
const flightBefore = await layout()
await page.locator('.events .turn-block').last().locator('.message.user').hover()
await until('the in-flight line on hover', async () => (await opacity(pending)) === '1')
const flightSent = (await api('GET', `/api/conversations/${L}/events?turns=1`)).body.events.filter((e) => e.kind === 'user').at(-1).at
check(
  (await pending.textContent()) === `Ran Fake Opus · medium · ask · sent ${await inZone(flightSent, minute)}` && (await layout()) === flightBefore,
  `the turn in flight shows what it runs with and when it started on hover, and nothing moves: "${await pending.textContent()}"`,
)
await t.idle(L)
await rest()
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, C)
await until('C shown again', async () => (await page.locator('.events .message.assistant', { hasText: 'a reply given in a terminal' }).count()) === 1)

// the runtime-started line names the version the harness reported. one
// older than mega's tested range is marked on that line, in the notice
// colour, with the range after the version and the sentence in its title.
// one inside the range, and one newer, the normal state for a harness that
// updates itself, are not marked and gain no words; nothing is refused for
// its version. the fake shim reports the version a file beside it names.
const versionFile = join(t.dir, 'fakeshim', 'claude-version')
const claudeTested = tested('claude')
const startLine = page.locator('.events p.system', { hasText: /^Runtime started/ }).first()
const startedWith = async (version, name) => {
  writeFileSync(versionFile, version + '\n')
  const id = (await t.launch(P.id, 'claude', 'echo\nhello', { name })).id
  await t.idle(id)
  await page.evaluate((id) => {
    location.hash = `#/c/${id}`
  }, id)
  await until(`the start line of ${name}`, async () => (await startLine.count()) === 1 && (await startLine.textContent()).includes(`v${version}`))
  return startLine.evaluate((e) => {
    const s = getComputedStyle(e)
    const probe = document.createElement('p')
    probe.className = 'notice'
    document.body.append(probe)
    const want = getComputedStyle(probe)
    // the line stands in the history's column, where its neighbours do.
    const r = e.getBoundingClientRect()
    const column = e.closest('.events').getBoundingClientRect()
    const inColumn = r.width > 0 && r.left >= column.left && r.right <= column.right && r.top >= column.top && r.bottom <= column.bottom
    const out = { className: e.className, title: e.getAttribute('title'), text: e.textContent, bg: s.backgroundColor, noticeBg: want.backgroundColor, border: s.borderTopStyle, inColumn }
    probe.remove()
    return out
  })
}
// lineShot saves the start line with a margin, once it is in view and has
// stopped moving.
const lineShot = async (name) => {
  await startLine.scrollIntoViewIfNeeded()
  let b = await startLine.boundingBox()
  await until(`the start line still, for ${name}`, async () => {
    await new Promise((r) => setTimeout(r, 100))
    const now = await startLine.boundingBox()
    const still = now && b && now.y === b.y && now.x === b.x
    b = now
    return still
  })
  await page.screenshot({ path: `${t.dir}/shots/${name}.png`, clip: { x: b.x - 24, y: b.y - 24, width: b.width + 48, height: b.height + 48 } })
}
const inside = await startedWith('2.1.320', 'version inside')
t.say(`  inside the range: ${JSON.stringify(inside)}`)
check(inside.inColumn && inside.className === 'system' && inside.title === null && !inside.text.includes('tested') && inside.bg !== inside.noticeBg, `a start inside the tested range is not marked: "${inside.text}"`)
await lineShot('start-tested')
const newer = await startedWith('2.1.999', 'version newer')
t.say(`  newer than the range: ${JSON.stringify(newer)}`)
check(
  newer.inColumn && newer.className === 'system' && newer.title === null && newer.bg !== newer.noticeBg && newer.text === 'Runtime started · fake-opus-1 · v2.1.999',
  `a start newer than the tested range, the normal state, is not marked and gains no words: "${newer.text}"`,
)
await lineShot('start-newer')
const older = await startedWith('2.1.300', 'version older')
t.say(`  older than the range: ${JSON.stringify(older)}`)
check(
  older.inColumn && older.className === 'system version-older' && older.bg === older.noticeBg && older.border === 'solid' && older.text.includes(`v2.1.300 · older than the ${claudeTested} mega was tested with`),
  `a start older than the tested range is marked on its line, in the notice colour, naming the range: "${older.text}"`,
)
check(older.title?.includes("expects Claude Code '2.1.318' or later, so some calls may fail"), `and its title says what the agent sdk expects: "${older.title}"`)
await lineShot('start-older')
check((await readState()).conversations.filter((c) => c.name?.startsWith('version ')).every((c) => c.state === 'running'), 'none of them was refused for its version')
rmSync(versionFile)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, C)
await until('C shown again', async () => (await page.locator('.events .message.assistant', { hasText: 'a reply given in a terminal' }).count()) === 1)

// MCP servers: an item in the control bar's More menu, carrying the count,
// opens the list; a server that failed or needs signing in also marks the
// More button. read only, and never attention. C, released, has nothing to
// ask.
const more = page.getByRole('button', { name: 'More', exact: true })
const mcpItem = page.getByRole('menuitem', { name: /MCP server/ })
const mcpMark = page.locator('.control-bar .more .more-mark')
const contextItem = page.locator('form.reply .control-bar .context-use')
const markText = 'An MCP server failed or needs signing in: the More menu lists the servers'
const dialog = page.locator('dialog[open]')
const openMcpItem = async (text) => {
  await more.click()
  await until(`the MCP item to read "${text}"`, async () => (await mcpItem.getAttribute('aria-label')) === text, 30000)
}
check((await page.locator('.conversation-head .mcp-summary').count()) === 0, 'the header no longer carries the MCP servers')
await openMcpItem('MCP servers: not running')
check((await mcpMark.count()) === 0, 'a conversation with no runtime: the More menu says its MCP servers are not running, and More carries no mark')
check((await contextItem.count()) === 0, 'with no usage reported since the service restarted, there is no context item')
await mcpItem.click()
await dialog.waitFor()
await until('the list read', async () => (await dialog.textContent()).includes('This conversation is not running, so there are no servers to ask.'))
check(true, 'and the list it opens says so')
await dialog.getByRole('button', { name: 'Close' }).click()
await until('the list closed', async () => (await dialog.count()) === 0)

// a claude conversation: the fake's fixture connects, notes needs signing
// in, broken failed. the mark on More is in view at the bottom of the
// conversation, without scrolling.
const M = (await t.launch(P.id, 'claude', 'echo\nhello', { name: 'servers' })).id
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, M)
await until('the mark on More', async () => (await mcpMark.count()) === 1, 30000)
const markBox = await mcpMark.boundingBox()
const viewport = page.viewportSize()
check((await mcpMark.getAttribute('aria-label')) === markText && markBox.y >= 0 && markBox.y + markBox.height <= viewport.height, `a failed server marks the More button, in view at the bottom: "${await mcpMark.getAttribute('aria-label')}"`)
const settled = '3 MCP servers, 1 needs sign-in, 1 failed'
await openMcpItem(settled)
check(true, `the More menu's item carries the count and says so: "${settled}"`)
await mcpItem.click()
await dialog.waitFor()
await until('the claude list', async () => (await dialog.locator('.mcp-server').count()) === 3)
const server = (name) => dialog.locator('.mcp-server', { has: page.locator('.mcp-name', { hasText: new RegExp(`^${name}$`) }) })
const statusOf = async (name) => server(name).locator('.mcp-status').textContent()
check((await statusOf('broken')) === 'Failed' && (await server('broken').locator('.error').textContent()) === 'spawn /nonexistent/mcp-server ENOENT', 'a failed server says why')
check((await statusOf('notes')) === 'Needs sign-in' && (await server('notes').locator('.notice').textContent()).includes('run claude in this checkout and use /mcp') && (await server('notes').locator('.notice').textContent()).includes('mega does not sign in for you'), 'a server that needs signing in says it is done in the harness, and where')
const fixtureTools = server('fixture').locator('.mcp-tools li')
check((await statusOf('fixture')) === 'Connected' && !(await fixtureTools.first().isVisible()), 'a connected server lists its tools only on expansion')
await server('fixture').locator('summary').click()
await until('the tools shown', async () => (await fixtureTools.first().isVisible()))
check(JSON.stringify(await fixtureTools.locator('code').allTextContents()) === '["echo","pick_color"]', 'expanded, it lists its tools by name; claude gives no descriptions')
check((await dialog.locator('button').count()) === 1, 'the list is read only: its one control is Close')
await t.shot(page, 'mcp-claude')

// a sign-in, done in the harness, shows in the open list and the menu item;
// the failed server keeps the mark.
check((await api('POST', `/api/conversations/${M}/prompt`, { text: 'mcp-sign-in' })).status === 202, 'the fake signs notes in on its next turn')
await until('the open list after the sign-in', async () => (await statusOf('notes')) === 'Connected')
await dialog.getByRole('button', { name: 'Close' }).click()
await until('the list closed again', async () => (await dialog.count()) === 0)
await openMcpItem('3 MCP servers, 1 failed')
check((await mcpMark.count()) === 1, 'the open list and the menu item follow the change, and the failed server keeps the mark')
await page.keyboard.press('Escape')
await until('the turn read', async () => !(await convOf(M)).turn_active && (await convOf(M)).attention === 'idle')
check(!(await readState()).needs_you.includes(M), 'a failed server is not attention: the conversation is idle and not in needs-you')

// a codex conversation: its own servers, with descriptions, and its own
// sign-in.
const X = (await t.launch(P.id, 'codex', 'hello', { name: 'codex servers' })).id
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, X)
await until('the codex mark', async () => (await mcpMark.count()) === 1, 30000)
await openMcpItem(settled)
await mcpItem.click()
await dialog.waitFor()
await until('the codex list', async () => (await dialog.locator('.mcp-server').count()) === 3)
check((await server('docs').locator('.notice').textContent()).includes('codex mcp login docs'), 'a codex server that needs signing in names codex mcp login')
await server('fixture').locator('summary').click()
await until('the codex tools', async () => (await fixtureTools.first().isVisible()))
check((await fixtureTools.first().textContent()) === 'echo Echo the given text back, and log the call.', `codex's tools carry their descriptions: "${await fixtureTools.first().textContent()}"`)
await dialog.getByRole('button', { name: 'Close' }).click()
await until('the codex list closed', async () => (await dialog.count()) === 0)

// context use: one item on the control bar, which is always in view, before
// the mode, model and effort, as a ring with the short label as its value;
// its title gives the label, the figures in full, when they were
// reported and, for claude, where it compacts. the header keeps the harness
// and its version alone. the fakes' figures are made up. it outlives the
// runtime, and is never attention.
const meter = page.getByRole('meter', { name: 'Context used' })
const meterSays = async (percent, label) =>
  (await meter.count()) === 1 && (await meter.getAttribute('aria-valuenow')) === String(percent) && (await meter.getAttribute('aria-valuetext')) === label
await until('the codex context meter', () => meterSays(5, 'context 5% of 400k'), 30000)
check(await meter.isVisible(), 'a codex conversation shows its context ring after its turn, with the accessible value "context 5% of 400k"')
check((await api('POST', `/api/conversations/${X}/prompt`, { text: 'context 12345 none' })).status === 202, 'the fake codex names no window on its next turn')
await until('the codex context with no window', async () => (await contextItem.textContent()) === 'context 12k tokens')
const codexTitle = await contextItem.getAttribute('title')
check((await meter.count()) === 0 && (await contextItem.isVisible()) && codexTitle.startsWith('12,345 tokens in use; Codex named no window. Reported at ') && !codexTitle.includes('compact'), `with no window, the tokens alone, and its title says so and nothing of compaction: "${codexTitle}"`)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, M)
await until('the claude context meter', () => meterSays(11, 'context 11% of 200k'), 30000)
check(await meter.isVisible(), 'a claude conversation shows its context ring after its turns, with the accessible value "context 11% of 200k"')
for (const [percent, fill] of [[0, '--muted'], [79, '--muted'], [80, '--error'], [79, '--muted']]) {
  must((await api('POST', `/api/conversations/${M}/prompt`, { text: `context ${percent * 2000}` })).status === 202, `the fake claude reports ${percent}% on its next turn`)
  await t.idle(M)
  await until(`the context meter reads ${percent}%`, () => meterSays(percent, `context ${percent}% of 200k`))
  const ring = await meter.evaluate((el, { percent, fill }) => {
    const style = getComputedStyle(el)
    const probe = document.createElement('span')
    el.parentElement.append(probe)
    probe.style.color = `var(${fill})`
    const arc = getComputedStyle(probe).color
    probe.style.color = 'var(--line)'
    const track = getComputedStyle(probe).color
    probe.remove()
    return style.backgroundImage === `conic-gradient(${arc} ${percent}%, ${track} ${percent}%)` &&
      style.maskImage.startsWith('radial-gradient(') && style.animationName === 'none' && style.transitionDuration === '0s'
  }, { percent, fill })
  check(ring, `at ${percent}% the ring is still and ${percent === 0 ? 'shows only its track' : `fills ${percent}% with the palette's ${fill === '--error' ? 'red' : 'muted tone'}`}`)
}
check((await api('POST', `/api/conversations/${M}/prompt`, { text: 'context 82000' })).status === 202, 'the fake claude holds 82000 tokens after its next turn')
await until('the claude context moved', () => meterSays(41, 'context 41% of 200k'))
const claudeLine = await page.locator('.conversation-head .facts').first().textContent()
check(/^Claude.* · vfake$/.test(claudeLine) && (await page.locator('.conversation-head .context-use').count()) === 0, `it follows the turn's end, and the header keeps the harness and its version alone: "${claudeLine}"`)
// the history scrolled to its top: the item is still on screen, first of the
// bar's controls on the right, before the mode.
await page.locator('.main').evaluate((main) => main.scrollTo({ top: 0, behavior: 'instant' }))
const itemBox = await contextItem.boundingBox()
const onBar = await contextItem.evaluate((item) => item.parentElement.classList.contains('bar-end') && item === item.parentElement.firstElementChild && item.nextElementSibling?.classList.contains('mode-control'))
check(itemBox !== null && itemBox.y >= 0 && itemBox.y + itemBox.height <= page.viewportSize().height && onBar, `on the control bar, in view with the history at its top, before the mode: ${JSON.stringify(itemBox)}`)
const claudeTitle = await contextItem.getAttribute('title')
check(
  claudeTitle.startsWith('context 41% of 200k. 82,000 of 200,000 tokens in use. Reported at ') && claudeTitle.endsWith('. Claude compacts at 167,000 tokens.') && !claudeTitle.includes('stopped'),
  `its title gives the short label, the full figures, when they were reported and where claude compacts: "${claudeTitle}"`,
)
await until('the context turn read', async () => !(await convOf(M)).turn_active && (await convOf(M)).attention === 'idle')
const heldContext = (await convOf(M)).context
check(heldContext.tokens === 82000 && heldContext.window === 200000 && heldContext.percent === 41 && heldContext.compact_at === 167000 && heldContext.auto_compact === true && !(await readState()).needs_you.includes(M), 'the state read carries it, and it is not attention')
await page.locator('form.reply .control-bar').screenshot({ path: `${t.dir}/shots/context-claude.png` })

// released, the servers go with the runtime, and so does the mark.
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, M)
await api('POST', `/api/conversations/${M}/release`)
await until('released', async () => (await convOf(M)).state === 'none' && (await mcpMark.count()) === 0)
await openMcpItem('MCP servers: not running')
await page.keyboard.press('Escape')
check((await convOf(M)).mcp === undefined, 'released, the menu item says not running, the mark goes, and the state read carries no servers')
const releasedTitle = await contextItem.getAttribute('title')
check(
  (await meterSays(41, 'context 41% of 200k')) && releasedTitle.includes(', and the runtime has stopped since.') && JSON.stringify((await convOf(M)).context) === JSON.stringify(heldContext),
  `released, the context use stays, with its time, and its title says the runtime has stopped since: "${releasedTitle}"`,
)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, B)
await until('B shown again', async () => (await page.getByText('Line 60 of a streamed reply').count()) > 0, 30000)

// a reconnect reads only what the page missed.
await until('B idle', async () => !(await convOf(B)).turn_active)
const through = (await api('GET', `/api/conversations/${B}/events?turns=1`)).body.through

// Keep an MCP dialog open in another browser while the service stops.
const modalPage = await t.page()
await modalPage.goto(`${url}/#/c/${X}`)
await modalPage.locator('.side-foot .stream-connected').waitFor()
await modalPage.getByRole('button', { name: 'More', exact: true }).click()
await modalPage.getByRole('menuitem', { name: /MCP server/ }).click()
const openMcp = modalPage.locator('dialog[open]')
await openMcp.getByText('Connected', { exact: true }).first().waitFor()
const modalNotice = openMcp.getByRole('status').filter({ hasText: 'Showing last known status.' })
check((await modalNotice.count()) === 0, 'an MCP dialog opened while live has no last-known notice')
reads.length = 0
await t.stop()
await modalNotice.waitFor()
check((await modalNotice.ariaSnapshot()).includes('status: Showing last known status.') &&
  (await openMcp.locator('.dialog-head + .notice').count()) === 1,
  'the open MCP dialog gains one accessible last-known notice at its head when the service stops')
await modalPage.locator('.stale-bar').waitFor()
await t.shot(modalPage, 'mcp-stale')
const footer = page.locator('.side-foot .stream')
const waiting = new RegExp(`the stream at ws://127\\.0\\.0\\.1:${port}/api/stream · \\d+s · attempt \\d+ · last error: the connection closed \\(code \\d+\\)`)
await until('the footer to name what it waits for', async () => waiting.test((await footer.getAttribute('title')) ?? ''))
check(true, `the footer names what it waits for: "${await footer.getAttribute('title')}"`)
await t.start()
await page.locator('.side-foot .stream-connected').waitFor({ timeout: 30000 })
await modalPage.locator('.side-foot .stream-connected').waitFor({ timeout: 30000 })
check((await openMcp.count()) === 1 && (await modalNotice.count()) === 0, 'the MCP dialog stays open and its last-known notice clears when mega’s state catches up')
await modalPage.close()
await until('the reconnect read', async () => reads.some((u) => /events\?since=\d+$/.test(u)))
// the stop recorded the runtime's release, which the page may have been given
// before the stream dropped, so it asks from wherever its own through stood.
const since = Number(/events\?since=(\d+)$/.exec(reads.find((u) => u.includes('since=')))[1])
check(reads.length === 1 && since >= through, `a reconnect reads only what it missed, after ${through} or later: ${reads.join(', ')}`)

// a history read that fails after a reconnect is tried again on that
// connection, and the stretch it covers arrives: from where the page was to
// where the conversation is now. the page first hears nothing while a reply
// is recorded, so only that read can bring it. the first page leaves B, so
// the reading position is this page's alone.
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, P.id)
await page.locator('article.detail').waitFor()
const rp = await t.page()
const rpStream = await reconnectable(rp)
let sockets = 0
rp.on('websocket', () => sockets++)
const rpReads = []
rp.on('request', (r) => {
  if (r.url().includes(`/conversations/${B}/events?since=`)) rpReads.push(r.url().replace(url, ''))
})
await rp.goto(`${url}/#/c/${B}`)
await until('B shown on the second page', async () => (await rp.getByText('Line 60 of a streamed reply').count()) > 0, 30000)
await rp.locator('.side-foot .stream-connected').waitFor({ timeout: 30000 })
rpStream.dropFrames(() => true)
check((await api('POST', `/api/conversations/${B}/prompt`, { text: 'echo\nRECORDED-WHILE-UNHEARD' })).status === 202, 'a reply is recorded that the page hears nothing of')
await t.idle(B)
const unheard = rp.locator('.events .message.assistant', { hasText: 'RECORDED-WHILE-UNHEARD' })
check((await unheard.count()) === 0, 'the page has not been given it')
let failedOnce = false
const failFirst = (route) => {
  if (failedOnce) return route.continue()
  failedOnce = true
  return route.fulfill({ status: 500, contentType: 'application/json', body: '{"code":"internal","message":"failed by the check"}' })
}
const rpSince = new RegExp(`/api/conversations/${B}/events\\?since=`)
await rp.route(rpSince, failFirst)
const socketsBefore = sockets
rpReads.length = 0
rpStream.dropFrames(null)
await rpStream.drop()
await until('the reconnect', async () => sockets === socketsBefore + 1)
await until('the failed read named', async () => /Loading history: GET \/api\/conversations\/[0-9a-f]+\/events\?since=\d+ · [^·]+ · last error: failed by the check/.test((await rp.locator('.loading').textContent().catch(() => '')) ?? ''))
check(true, `the failed read says what it waits for: "${await rp.locator('.loading').textContent()}"`)
await until('the stretch it covers arrives', async () => (await unheard.count()) === 1)
const sinceAsked = rpReads.map((u) => Number(/since=(\d+)/.exec(u)[1]))
check(
  failedOnce && sockets === socketsBefore + 1 && rpReads.length >= 2 && sinceAsked[1] === sinceAsked[0] && (await rp.locator('.loading').count()) === 0,
  `a read that failed after a reconnect is tried again on that connection, and what it covers arrives: ${rpReads.join(', ')}`,
)
await rpStream.catchUp()
await until('rp caught up', async () => (await footStatus(rp)) === 'Live')
await until('read through where B is now', async () => (await convOf(B)).read_seq === (await convOf(B)).last_seq)
check(true, `after the reconnect the page read on from ${sinceAsked[0]} to where B is now, and its reading position followed: ${(await convOf(B)).last_seq}`)
await rp.unroute(rpSince, failFirst)
await rp.close()

// loading says what it waits for: a held, then failing, opening read. the
// check holds each response until it has seen what the page says meanwhile.
let release = null
const held = []
await page.route('**/events?turns=10', async (route) => {
  held.push(route)
  await new Promise((r) => (release = r))
  if (held.length === 1) {
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":"held by the check"}' })
  } else {
    await route.continue()
  }
})
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, A)
const loading = page.locator('.loading')
await until('the loading line, a second in', async () => /Loading history: GET \/api\/conversations\/[0-9a-f]+\/events\?turns=10 · [1-9]\d*s/.test((await loading.textContent().catch(() => '')) ?? ''))
check(true, `the loading line names the request and how long: "${await loading.textContent()}"`)
release()
await until('the second attempt', async () => held.length === 2 && /attempt 2 · last error: held by the check/.test((await loading.textContent().catch(() => '')) ?? ''))
check(true, `then the attempt and the last error: "${await loading.textContent()}"`)
release()
await page.waitForFunction(inView, `turn ${genA.turns}`, { timeout: 30000, polling: 50 })
await page.unroute('**/events?turns=10')
check(true, 'and the tail lands after the retry')

// connecting says what it waits for: a state read that fails.
const fresh = await t.page()
await fresh.route('**/api/state', (route) => route.abort('connectionrefused'))
await fresh.goto(`${url}/`)
const waits = fresh.locator('.waiting-list li')
await until('the connecting view on its third attempt', async () =>
  (await waits.allTextContents()).some((w) => /^GET \/api\/state · \d+s · attempt [3-9] · last error: /.test(w)),
)
check(true, `the connecting view names the read, attempts and error: ${JSON.stringify(await waits.allTextContents())}`)
check(centred(await column(fresh, '.unknown')), 'the connecting view is centred in the pane')
check((await fresh.locator('.stale-bar').count()) === 0, 'retrying a first read never labels the unknown state as last known')
await t.shot(fresh, 'connecting')

// the project page is centred the same way.
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, P.id)
await page.locator('article.detail').waitFor()
check(centred(await column(page, 'article.detail')), 'the project page is centred in the pane')

// a pi conversation: pi's own words under the header about how it asks, its
// prompt, its tool call and reply in the history as the others', and each
// turn's line saying what it ran with, with no permission mode. the prompt
// pi records under its own identity is bookkeeping, shown only with the
// native events. the extension's gate is not this check's subject, so nothing
// answers it: it has a timeout, and pi settles it on its own, the command
// blocked.
const Pi = (await t.launch(P.id, 'pi', 'echo hello from pi', { name: 'pi' })).id
await t.idle(Pi)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, Pi)
await until('the pi reply', async () => (await page.locator('.events .message.assistant', { hasText: 'hello from pi' }).count()) === 1)
const piNote = await page.locator('.conversation .harness-notice').textContent()
// pi's context use, from the fake pi's made-up figures: its first turn's
// three messages put 16500 of 100000 tokens in the session, pi's own 16.5%.
await until('the pi context meter', () => meterSays(17, 'context 17% of 100k'), 30000)
const piTitle = await contextItem.getAttribute('title')
check(piTitle.startsWith('context 17% of 100k. 16,500 of 100,000 tokens in use. Reported at ') && !piTitle.includes('ompact'), `pi's context use is on its control bar, rounded from pi's own percentage, with nothing of compaction: "${piTitle}"`)
check(piNote.includes('pi asks for nothing unless an extension asks') && piNote.includes('which mega cannot list'), `the conversation says how pi asks, under its header: "${piNote}"`)
const gated = 'ask 4000'
const ask = await api('POST', `/api/conversations/${Pi}/prompt`, { text: gated })
check(ask.status === 202, 'a prompt to pi is accepted')
await until('the gate', async () => (await convOf(Pi)).pending.length === 1)
const gate = (await convOf(Pi)).pending[0]
const gateTitle = gate.payload?.questions?.[0]?.question
if (gate.kind !== 'question' || gateTitle !== 'Approve bash command: sleep 1') throw new Error(`not the fake's gate: ${JSON.stringify(gate)}`)
// the gated bash call has not run while its dialog waits: its row says so,
// and is not shown as running. the page can have the tool call before it has
// the pending dialog, and shows the row running until it does, so the step
// waits for the row to say it waits on the dialog before it counts spinners.
const gatedRow = page.locator('.events details.tool', { hasText: 'bash sleep 1' })
await until(
  'the gated row waiting on its dialog',
  async () => (await gatedRow.count()) === 1 && ((await gatedRow.locator('summary').textContent()) ?? '').includes('waiting on a dialog'),
)
check(
  ((await gatedRow.locator('summary').textContent()) ?? '').includes('waiting on a dialog') && (await gatedRow.locator('.spinner').count()) === 0,
  `a pi action whose dialog is pending says it waits on the dialog, not that it runs: "${await gatedRow.locator('summary').textContent()}"`,
)
await until('the gate settled by pi', async () => (await convOf(Pi)).pending.length === 0)
await t.idle(Pi)
await until('the tool row and reply', async () => (await page.locator('.events .message.assistant', { hasText: /^blocked$/ }).count()) === 1)
const piTools = await page.locator('.events details.tool summary').allTextContents()
check(piTools.some((tool) => tool.includes('bash sleep 1')), `the tool call is a row in the history: ${JSON.stringify(piTools)}`)
// pi's record of its identity for the prompt is a native event of the turn,
// whatever its text: the history holds one, and the page, with native events
// hidden, shows no native row.
const gatedTurn = (await api('GET', `/api/conversations/${Pi}/events?turns=1&native=1`)).body.events
check(
  (await page.locator('.events .message.user', { hasText: new RegExp(`^${gated}$`) }).count()) === 1 && gatedTurn.some((e) => e.kind === 'native') && (await page.locator('.events details.native').count()) === 0,
  `the prompt shows once, and the record of pi's identity for it is hidden with the native events: ${gatedTurn.filter((e) => e.kind === 'native').length} native in the turn's history, none shown`,
)
const piLine = await page.locator('.events .turn-end:not(.pending) .turn-line').last().textContent()
check(/^Ran Fake Large · medium · sent \S+( [AP]M)? · took /.test(piLine ?? ''), `each turn's line says what it ran with, and no mode: "${piLine}"`)
await t.shot(page, 'pi-conversation')

// actions, for each harness's fake: collapsed, one line, a failed one marked
// in the error colour; expanded, what it invoked in full, past the line's
// two hundred bytes, then what came back; a copy control for the
// invocation; and an action recorded with nothing its adapter can read,
// showing the one line it has.
await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url })
const rowsOf = () => page.locator('.events details.tool')
const errorColour = await page.evaluate(() => {
  const probe = document.createElement('span')
  probe.style.color = 'var(--error)'
  document.body.append(probe)
  const colour = getComputedStyle(probe).color
  probe.remove()
  return colour
})
for (const [harness, other, otherFields] of [
  ['claude', 'Edit', 'file_path,old_string,new_string'],
  ['codex', 'edit', 'update,add'],
  ['pi', 'read', 'path,limit,offset'],
]) {
  const id = (await t.launch(P.id, harness, 'actions', { name: `${harness} actions` })).id
  await t.idle(id)
  await page.evaluate((id) => {
    location.hash = `#/c/${id}`
  }, id)
  await until(`${harness}'s three actions`, async () => (await rowsOf().count()) === 3)
  const [long, edit, failed] = [rowsOf().nth(0), rowsOf().nth(1), rowsOf().nth(2)]
  const line = (await long.locator('summary').textContent()) ?? ''
  const failedSummary = failed.locator('summary .tool-error')
  check(
    (await failed.getAttribute('open')) === null &&
      (await failedSummary.textContent()) === ' failed' &&
      (await failedSummary.evaluate((e) => getComputedStyle(e).color)) === errorColour &&
      (await long.locator('summary .tool-error').count()) === 0,
    `${harness}: a failed action is marked while collapsed, in the error colour; one that ran is not`,
  )
  await long.locator('summary').click()
  const command = long.locator('pre.command')
  await until(`${harness}: the command read`, async () => (await command.count()) === 1)
  const said = (await command.textContent()) ?? ''
  const parts = await long.locator('.tool-part').allTextContents()
  const order = await long.evaluate((row) => {
    const at = (sel) => [...row.querySelectorAll('*')].indexOf(row.querySelector(sel))
    return at('pre.command') < at('.tool-output:not(.invocation) pre')
  })
  check(
    !line.includes('END-OF-FAKE-COMMAND') && said.includes('END-OF-FAKE-COMMAND') && said.includes('\n') && parts.join(',') === 'Command,Result' && order,
    `${harness}: expanded, the whole command, which the one line cut short, then the result: ${JSON.stringify(parts)}, ${said.length} bytes`,
  )
  await long.locator('.invocation').getByRole('button', { name: 'Copy the command' }).click()
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  check(copied === said, `${harness}: its copy control takes the whole command`)
  await long.evaluate((row) => row.scrollIntoView({ block: 'start' }))
  await long.screenshot({ path: `${t.dir}/shots/action-${harness}.png` })
  await edit.locator('summary').click()
  await until(`${harness}: the ${other} read`, async () => (await edit.locator('.invocation-fields dt').count()) > 0)
  const names = (await edit.locator('.invocation-fields dt').allTextContents()).join(',')
  check(
    (await edit.locator('.tool-part').first().textContent()) === `Invoked ${harness === 'codex' ? 'edit' : other}` && names === otherFields,
    `${harness}: another tool shows its name and its input, field by field: ${names}`,
  )
  // the row at the top of the view, clear of the panel pinned at the foot.
  await edit.evaluate((row) => row.scrollIntoView({ block: 'start' }))
  await edit.screenshot({ path: `${t.dir}/shots/action-${harness}-input.png` })
}
// an action from the generated history, whose payload no adapter reads.
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, A)
await until('A shown again', async () => (await rowsOf().count()) > 0)
const old = rowsOf().last()
const oldLine = ((await old.locator('summary').textContent()) ?? '').replace(/ (no result recorded|failed)$/, '')
await old.locator('summary').click()
await until('the old action read', async () => (await old.locator('.invocation-summary').count()) === 1)
check(
  ((await old.textContent()) ?? '').includes('Only its one line was recorded') && (await old.locator('.invocation-summary').textContent()) === oldLine,
  `an action recorded with nothing its adapter reads shows the line it has: "${oldLine.slice(0, 60)}"`,
)

// a tool call codex reports after its turn ended, here a web search, which
// has no result of its own: it is recorded and opens nothing, so the
// conversation stays idle and the row shows no spinner, only that no result
// was recorded.
const W = (await t.launch(P.id, 'codex', 'hello', { name: 'codex late search' })).id
await t.idle(W)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, W)
const lateSent = await api('POST', `/api/conversations/${W}/prompt`, { text: 'late-search' })
t.must(lateSent.status === 202, `the late-search prompt was taken: ${lateSent.status}`)
await until('the late search row', async () => (await rowsOf().count()) === 1)
const lateRow = rowsOf().first()
const lateLine = (await lateRow.locator('summary').textContent()) ?? ''
t.must(lateLine.includes('fake late search'), `the late search is the fake's: "${lateLine}"`)
const lateView = await convOf(W)
check(
  !lateView.turn_active && lateView.attention !== 'running' && (await lateRow.locator('[aria-label="Running"]').count()) === 0 && lateLine.endsWith('no result recorded'),
  `a tool call reported after its turn opens no turn and shows no spinner: turn ${lateView.turn_active}, "${lateLine}"`,
)
// text codex streams for the turn before, arriving while the next turn
// streams its reply, is not part of that reply, and Writing stays.
const lateActivity = page.locator('.panel-cluster .activity-text')
const lateStream = await api('POST', `/api/conversations/${W}/prompt`, { text: 'late-stream' })
t.must(lateStream.status === 202, `the late-stream prompt was taken: ${lateStream.status}`)
const streaming = page.locator('.events .message.assistant.streaming')
await until('the streaming reply', async () => (await streaming.count()) === 1 && ((await streaming.textContent()) ?? '').includes('STREAMING-NOW'))
const streamingSaid = (await streaming.textContent()) ?? ''
const writingSaid = (await lateActivity.textContent()) ?? ''
check(!streamingSaid.includes('STALE-STREAM') && writingSaid.startsWith('Writing'), `text streamed for the turn before is not part of the next turn's reply: "${streamingSaid}", "${writingSaid}"`)
await api('POST', `/api/conversations/${W}/interrupt`)
await until('the late stream turn ended', async () => !(await convOf(W)).turn_active)

// dark: the centred conversation, with the panel open and collapsed.
const dark = await t.page({ width: 1440, height: 900, colorScheme: 'dark' })
await dark.goto(`${url}/#/c/${A}`)
await dark.waitForFunction(inView, `turn ${genA.turns}`, { timeout: 30000, polling: 50 })
check(centred(await column(dark, '.conversation')), 'in the dark scheme too')
await t.shot(dark, 'centred-dark-panel')
await dark.getByRole('button', { name: /^Collapse the side panel/ }).click()
await dark.locator('nav.rail').waitFor()
await until('dark re-centred', async () => centred(await column(dark, '.conversation')) && (await column(dark, '.conversation')).left > open.left)
await t.shot(dark, 'centred-dark-rail')

// A release is a stop and nothing more. A log an earlier build wrote with a
// gap flag on its stop opens and shows its rows as any stop, with no gap
// sentence; nothing reads or shows the session's own history, and More
// offers no transcript.
const moreMenu = page.getByRole('button', { name: 'More', exact: true })
const transcriptItem = page.getByRole('menuitem', { name: 'View native transcript' })
await page.goto(`${url}/#/c/${gap.id}`)
await page.locator('.events p.system', { hasText: 'Runtime stopped' }).waitFor()
const olderGap = await page.locator('.events').textContent()
check(
  olderGap.includes('managed before the release') && !olderGap.includes('History may have a gap') && !olderGap.includes(terminalReply),
  'an older gap flag shows as any stop, and the timeline shows only what mega witnessed',
)
await moreMenu.click()
await page.getByRole('menuitem', { name: 'Release' }).waitFor()
check((await transcriptItem.count()) === 0, 'More offers no transcript')
await moreMenu.click()
check((await fetch(`${url}/api/conversations/${gap.id}/native-transcript`)).status === 404, 'the transcript route is gone')

// An older log is read as today's build reads it. Its fill, its flagged mode
// report and its old failed import each show as a row of their kind, with
// their text, and page; the old failure marks an error until the next start.
// Nothing fills the request at start-up: a launch is refused, saying to
// choose a model on the control bar, and launches once one is chosen there.
await page.goto(`${url}/#/c/${olderLog.id}`)
await page.locator('.events p.system', { hasText: 'native history could not be read' }).waitFor()
const olderRows = await page.locator('.events p.system').allTextContents()
const rowOf = (pattern) => olderRows.find((row) => pattern.test(row))
check(
  rowOf(/^Runtime choice_filled · fake-opus-1: filled in from what the harness last reported$/) && rowOf(/^Permission mode plan$/) && rowOf(/^Runtime resuming$/) && rowOf(/^Runtime error: native history could not be read: an old import$/),
  `each older line shows as a row of its kind, with its text: "${olderRows.slice(-4).join('", "')}"`,
)
const olderTail = (await api('GET', `/api/conversations/${olderLog.id}/events?turns=1`)).body
check(
  olderLines.every((line) => olderTail.events.some((ev) => ev.status === line.status)) && olderTail.events.some((ev) => ev.text === 'before the older lines'),
  'the newest turn, read as a page, holds the older lines after it',
)
const olderView = await convOf(olderLog.id)
check(olderView.attention === 'error', `the old failed import, the log's last runtime line, marks an error until the next start: ${olderView.attention}`)
check(!olderView.model_choice && olderView.effort_choice === 'medium' && olderView.last_seq === olderPrior.at(-1).seq + olderLines.length, `the start filled nothing and recorded nothing: model "${olderView.model_choice ?? ''}", last ${olderView.last_seq}`)
const refused = await api('POST', `/api/conversations/${olderLog.id}/prompt`, { text: 'echo\nafter the older lines' })
check(refused.status === 400 && refused.body.message === 'this conversation names no model, so choose one on the control bar', `a launch with no model is refused with what to choose: ${refused.status} "${refused.body.message}"`)
await page.locator('.events p.system', { hasText: 'the launch failed: this conversation names no model' }).waitFor()
check((await convOf(olderLog.id)).state === 'none', 'the refusal is recorded as any refused launch, and nothing runs')
const olderPickers = page.locator('form.reply .control-bar .model-control select')
await olderPickers.nth(0).selectOption('fake-sonnet')
await page.getByRole('button', { name: 'Apply the model and effort', exact: true }).click()
await until('the model chosen on the bar', async () => (await convOf(olderLog.id)).model_choice === 'fake-sonnet')
check((await convOf(olderLog.id)).effort_choice === 'medium', `the bar chose a model for an idle conversation that had none: ${(await convOf(olderLog.id)).model_choice} · ${(await convOf(olderLog.id)).effort_choice}`)
check((await api('POST', `/api/conversations/${olderLog.id}/prompt`, { text: 'echo\nafter the older lines' })).status === 202, 'with a model chosen, it launches')
await t.idle(olderLog.id)
const olderLaunch = (await api('GET', `/api/conversations/${olderLog.id}/events?since=0`)).body.events.findLast((ev) => ev.status === 'started')
const olderAfter = await convOf(olderLog.id)
check(olderLaunch?.facts?.model === 'fake-sonnet-1' && olderAfter.attention !== 'error', `it runs on the model chosen, and the start cleared the old mark: ${olderLaunch?.facts?.model}, ${olderAfter.attention}`)
await api('POST', `/api/conversations/${olderLog.id}/release`)
await until('the older conversation released', async () => (await convOf(olderLog.id)).state === 'none')

// a model picked and not applied, then the service gone and the conversation
// unsupervised when it is back: with the page never reloaded, the bar drops
// the draft and shows the stored pair, disabled, with no Apply or Undo.
const storedPair = await convOf(olderLog.id)
const draftModel = await olderPickers.nth(0).evaluate((s, current) => [...s.options].find((o) => !o.disabled && o.value !== '' && o.value !== current)?.value ?? '', storedPair.model_choice)
must(draftModel !== '', 'another model to pick')
await olderPickers.nth(0).selectOption(draftModel)
await page.getByRole('button', { name: 'Apply the model and effort', exact: true }).waitFor()
await t.stop()
rewriteConversation(olderLog.id, (row) => row.replace(/runtime: none/, 'runtime: unsupervised'))
await t.start()
await until('the older conversation unsupervised on the open page', async () => (await olderPickers.nth(0).isDisabled()) && (await page.locator('.conversation-head .state').textContent()) === 'Supervision lost')
const lostBar = {
  model: await olderPickers.nth(0).inputValue(),
  effort: await olderPickers.nth(1).inputValue(),
  title: await olderPickers.nth(0).getAttribute('title'),
  apply: await page.getByRole('button', { name: 'Apply the model and effort', exact: true }).count(),
  undo: await page.getByRole('button', { name: 'Undo the change', exact: true }).count(),
}
check(
  lostBar.model === storedPair.model_choice && lostBar.effort === storedPair.effort_choice && lostBar.title === 'Model: Resume it before changing it' && lostBar.apply === 0 && lostBar.undo === 0,
  `a draft not applied when the conversation turns unsupervised is dropped, and the bar shows the stored ${storedPair.model_choice} · ${storedPair.effort_choice}, disabled, with no Apply or Undo: ${JSON.stringify(lostBar)}`,
)
must((await api('POST', `/api/conversations/${olderLog.id}/resume`)).status < 300, 'the older conversation resumed')
await until('the older conversation at rest again', async () => (await convOf(olderLog.id)).state === 'none')

// Losing a first launch before its identity was recorded still lets the
// operator acknowledge the loss and remove the Mega conversation.
await page.goto(`${url}/#/c/${unknown.id}`)
await page.locator('.events p.system', { hasText: 'Runtime unsupervised' }).waitFor()
check(!(await page.locator('.events').textContent()).includes('History may have a gap'), 'an unknown session’s Unsupervised row carries no gap sentence')
await moreMenu.click()
const unknownBefore = await convOf(unknown.id)
await page.getByRole('menuitem', { name: 'Resume', exact: true }).click()
await until('the acknowledgment to clear supervision loss', async () => (await convOf(unknown.id)).state === 'none')
const unknownAfter = await convOf(unknown.id)
check(!unknownAfter.native_id && unknownAfter.last_seq === unknownBefore.last_seq, 'Resume acknowledges an unknown session without starting a runtime')
check((await api('DELETE', `/api/conversations/${unknown.id}`)).status === 204, 'the acknowledged conversation can be removed')

await page.goto(`${url}/#/c/${legacy.id}`)
await page.getByText('legacy loss record', { exact: false }).waitFor()
// unsupervised, the control bar shows the mode, the model and the effort its
// next launch uses, each disabled and saying to resume first.
const lostControls = await page.locator('form.reply .control-bar .bar-end select').evaluateAll((ss) => ss.map((s) => ({ label: s.getAttribute('aria-label'), disabled: s.disabled, title: s.title })))
check(
  JSON.stringify(lostControls) ===
    JSON.stringify(['Permission mode', 'Model', 'Effort'].map((label) => ({ label, disabled: true, title: `${label}: Resume it before changing it` }))),
  `an unsupervised conversation's control bar shows its mode, model and effort, each disabled, saying to resume first: ${JSON.stringify(lostControls)}`,
)
const lostChoice = await convOf(legacy.id)
const lostRefused = await api('POST', `/api/conversations/${legacy.id}/permission-mode`, { mode: 'plan' })
check(lostRefused.status === 409 && (await convOf(legacy.id)).permission_mode_choice === lostChoice.permission_mode_choice, `and the service still refuses a mode change there: ${lostRefused.status}`)
await moreMenu.click()
await page.getByRole('menuitem', { name: 'Resume', exact: true }).click()
await until('legacy supervision loss acknowledged', async () => (await convOf(legacy.id)).state === 'none')
check((await api('POST', `/api/conversations/${legacy.id}/prompt`, { text: 'echo\nreply after the loss' })).status === 202, 'the next prompt starts after acknowledging the loss')
await t.idle(legacy.id)
await t.stop()
const replay = readLog(legacy.id)
const secondPrompt = replay.findLast((ev) => ev.kind === 'user')
const secondEnd = replay.findLast((ev) => ev.kind === 'turn_end')
const secondStart = Math.floor(Date.parse(secondPrompt.at) / 1000) * 1000
secondPrompt.at = new Date(secondStart).toISOString()
secondEnd.at = new Date(secondStart + 10_000).toISOString()
writeLog(legacy.id, replay)
await t.start()
await page.reload()
const oldTurn = page.locator('.events .turn-block').filter({ hasText: 'reply before supervision was lost' })
const nextTurn = page.locator('.events .turn-block').filter({ hasText: 'reply after the loss' })
await nextTurn.locator('.message.assistant').waitFor()
const oldOutcomes = await oldTurn.locator('.turn-end').count()
const nextLine = await nextTurn.locator('.turn-line').textContent()
check(await oldTurn.count() === 1 && oldOutcomes === 0 && nextLine.includes('took 10s'), `the old turn has no recorded outcome (${oldOutcomes}) and the next turn took ten seconds from its own prompt: "${nextLine}"`)
const legacyTail = (await api('GET', `/api/conversations/${legacy.id}/events?turns=1`)).body
const legacyEarlier = (await api('GET', `/api/conversations/${legacy.id}/events?turns=1&before=${legacyTail.from}`)).body
check(legacyTail.events.some((ev) => ev.text === 'reply after the loss') && legacyEarlier.events.some((ev) => ev.text === 'reply before supervision was lost'), 'paging back one turn crosses the Unsupervised boundary')

// a runtime's exit in the middle of a turn starts the next turn afresh, as an
// Unsupervised row does: one that exits by itself (the fake's die), and one
// released while the harness never reports the interrupted turn (deaf). the
// cut turn keeps no outcome, the next is a turn block of its own, timed from
// its own prompt and holding the lines since the cut turn's reply, and paging
// back one turn crosses between them. a release after a turn ended pages and
// shows as it did, its stop lines with the turn after it.
const cutExit = await t.launch(P.id, 'claude', 'die\nreply cut by an exit', { name: 'cut by an exit' })
const cutRelease = await t.launch(P.id, 'claude', 'deaf\nreply cut by a release', { name: 'cut by a release' })
const ended = await t.launch(P.id, 'claude', 'echo\nreply before the release', { name: 'released after its turn' })
const tailOf = async (id) => (await api('GET', `/api/conversations/${id}/events?turns=1`)).body
await until('the deaf turn to say its reply', async () => (await tailOf(cutRelease.id)).events.some((ev) => ev.text === 'reply cut by a release'))
await t.idle(ended.id)
for (const id of [cutRelease.id, ended.id]) {
  await api('POST', `/api/conversations/${id}/release`)
}
await until('the three runtimes gone', async () => (await Promise.all([cutExit.id, cutRelease.id, ended.id].map(convOf))).every((c) => c.state === 'none'))
const cuts = [
  { conv: cutExit, before: 'reply cut by an exit', after: 'reply after the exit', lines: ['Runtime error'] },
  { conv: cutRelease, before: 'reply cut by a release', after: 'reply after the release', lines: ['Runtime stopping', 'Runtime error'] },
  { conv: ended, before: 'reply before the release', after: 'reply after the ordinary release', lines: ['Runtime stopping', 'Runtime stopped'], ended: true },
]
for (const cut of cuts) {
  const statuses = readLog(cut.conv.id).filter((ev) => ev.kind === 'runtime').map((ev) => ev.status)
  const ends = readLog(cut.conv.id).filter((ev) => ev.kind === 'turn_end').length
  check(ends === (cut.ended ? 1 : 0) && statuses.at(-1) === (cut.ended ? 'stopped' : 'error'), `'${cut.conv.name}' left ${ends} turn ends and ended on a ${statuses.at(-1)} line`)
  check((await api('POST', `/api/conversations/${cut.conv.id}/prompt`, { text: `echo\n${cut.after}` })).status === 202, `'${cut.conv.name}' takes its next prompt`)
  await t.idle(cut.conv.id)
}
await t.stop()
// the cut turn began an hour ago, and the next took ten seconds from its own
// prompt: a line counted from the cut turn's prompt would say an hour.
for (const cut of cuts) {
  const rows = readLog(cut.conv.id)
  const first = rows.find((ev) => ev.kind === 'user')
  first.at = new Date(Date.now() - 3600_000).toISOString()
  const prompt = rows.findLast((ev) => ev.kind === 'user')
  const end = rows.findLast((ev) => ev.kind === 'turn_end')
  const start = Math.floor(Date.parse(prompt.at) / 1000) * 1000
  prompt.at = new Date(start).toISOString()
  end.at = new Date(start + 10_000).toISOString()
  writeLog(cut.conv.id, rows)
}
await t.start()
for (const cut of cuts) {
  await page.goto(`${url}/#/c/${cut.conv.id}`)
  const beforeTurn = page.locator('.events .turn-block').filter({ hasText: cut.before })
  const afterTurn = page.locator('.events .turn-block').filter({ hasText: cut.after })
  await afterTurn.locator('.message.assistant', { hasText: cut.after }).waitFor()
  const outcomes = await beforeTurn.locator('.turn-end').count()
  const afterLine = await afterTurn.locator('.turn-line').textContent()
  check(await beforeTurn.count() === 1 && outcomes === (cut.ended ? 1 : 0) && afterLine.includes('took 10s'), `'${cut.conv.name}': the turn before has ${outcomes} outcomes, and the next took ten seconds from its own prompt: "${afterLine}"`)
  const afterText = await afterTurn.textContent()
  const beforeText = await beforeTurn.textContent()
  check(cut.lines.every((line) => afterText.includes(line) && !beforeText.includes(line)), `'${cut.conv.name}': ${cut.lines.join(' and ')} go with the turn after the reply`)
  const tail = await tailOf(cut.conv.id)
  const earlier = (await api('GET', `/api/conversations/${cut.conv.id}/events?turns=1&before=${tail.from}`)).body
  check(tail.events.some((ev) => ev.text === cut.after) && !tail.events.some((ev) => ev.text === cut.before) && earlier.events.some((ev) => ev.text === cut.before), `'${cut.conv.name}': paging back one turn crosses from the next turn to the one before`)
}

// a failed turn says why, after its status, in the harness's words: claude's
// errors list, claude's api failure (even where the reply just said it),
// codex's turn error, and a prompt codex refused. a failure that gives no
// reason, as older logs hold one, reads as before, and so does an
// interrupted turn whose result carries claude's diagnostic.
const failures = await t.launch(P.id, 'claude', 'echo\nbefore the failures', { name: 'failed turns' })
await t.idle(failures.id)
const turnEnds = () => page.locator('.events .turn-end p.system.alert').allTextContents()
const promptAndWait = async (id, text) => {
  check((await api('POST', `/api/conversations/${id}/prompt`, { text })).status === 202, `the fake takes '${text.split('\n')[0]}'`)
  await t.idle(id)
}
await promptAndWait(failures.id, 'fail\nThe tool runner stopped before the turn could finish.')
await promptAndWait(failures.id, 'api-error\nFailed to authenticate. API Error: 401 OAuth token has expired. Please run /login.')
await promptAndWait(failures.id, 'fail')
check((await api('POST', `/api/conversations/${failures.id}/prompt`, { text: 'hold' })).status === 202, 'the fake holds a turn')
await until('the held turn', async () => (await convOf(failures.id)).turn_active)
check((await api('POST', `/api/conversations/${failures.id}/interrupt`)).status < 300, 'the held turn is interrupted')
await t.idle(failures.id)
await page.goto(`${url}/#/c/${failures.id}`)
await until('four turn ends', async () => (await turnEnds()).length === 4)
const claudeEnds = await turnEnds()
check(
  JSON.stringify(claudeEnds) ===
    JSON.stringify([
      'Turn ended: error: The tool runner stopped before the turn could finish.',
      'Turn ended: error: Failed to authenticate. API Error: 401 OAuth token has expired. Please run /login.',
      'Turn ended: error',
      'Turn ended: interrupted',
    ]),
  `claude: a failure says why, an api failure too, one with no reason and an interrupted turn as before: ${JSON.stringify(claudeEnds)}`,
)
const apiTurn = page.locator('.events .turn-block').filter({ hasText: 'Turn ended: error: Failed to authenticate' })
check((await apiTurn.locator('.message.assistant', { hasText: 'Failed to authenticate' }).count()) === 1, 'the api failure is also the reply just above its line')

// a failed turn recorded before the adapters gave reasons, its status word
// as its text, reads as it did: the word is no reason.
await page.goto(`${url}/#/c/${historical.id}`)
await page.locator('.events .message.user', { hasText: 'prompt before the historical failure' }).waitFor()
const historicalEnds = await turnEnds()
check(JSON.stringify(historicalEnds) === JSON.stringify(['Turn ended: error']), `a historical failure whose text is "failed" reads "Turn ended: error" alone: ${JSON.stringify(historicalEnds)}`)

const codexFailures = (await t.launch(P.id, 'codex', 'hello', { name: 'codex failed turns' })).id
await t.idle(codexFailures)
const flagged = 'This content was flagged for possible cybersecurity risk. Rephrase the request.'
await promptAndWait(codexFailures, `fail ${flagged}`)
await promptAndWait(codexFailures, 'fail')
const refusal = await api('POST', `/api/conversations/${codexFailures}/prompt`, { text: 'refuse the fake will not take this prompt' })
check(refusal.status >= 400, `the refused prompt is refused: ${refusal.status}`)
await page.goto(`${url}/#/c/${codexFailures}`)
await until('three turn ends', async () => (await turnEnds()).length === 3)
const codexEnds = await turnEnds()
check(codexEnds[0] === `Turn ended: error: ${flagged}` && codexEnds[1] === 'Turn ended: error', `codex: a failure says why, and one with no reason as before: ${JSON.stringify(codexEnds.slice(0, 2))}`)
check(/^Turn ended: error: the harness refused the prompt; no turn started: .*the fake will not take this prompt$/.test(codexEnds[2]) && codexEnds[2].split('refused the prompt').length === 2, `a refused prompt says why, and says it was refused once: ${codexEnds[2]}`)
await t.shot(page, 'turn-failed')

// a claude that exits in the middle of a turn: under its runtime's error,
// each call of that turn with no result recorded, by its one line, and
// neither the call that finished nor a call of an earlier turn with no
// result. an exit that leaves every call with its result names none, and
// neither does an error whose cut turn is not loaded, until Show earlier
// brings it.
const killed = await t.launch(P.id, 'claude', 'orphan', { name: 'killed mid-call' })
await t.idle(killed.id)
check((await api('POST', `/api/conversations/${killed.id}/prompt`, { text: 'die-calls' })).status === 202, 'the fake takes die-calls')
await until('the killed runtime gone', async () => (await convOf(killed.id)).state === 'none')
await page.goto(`${url}/#/c/${killed.id}`)
const killedError = page.locator('.events .runtime-error')
await killedError.waitFor()
const callsOf = (where) => where.locator('ul.unfinished-calls li').allTextContents()
const named = await callsOf(killedError)
check(
  (await killedError.locator('p.system.alert').textContent()).startsWith('Runtime error: the runtime exited during a turn') &&
    JSON.stringify(named) === JSON.stringify(['Bash kill -9 $(pgrep -f "watch.cjs --watch" | head -1) no result recorded', 'Read /fake/checkout/watch.cjs no result recorded']),
  `the runtime's error keeps its words and names the two calls with no result, not the finished one or the earlier turn's: ${JSON.stringify(named)}`,
)
check((await page.locator('.events ul.unfinished-calls').count()) === 1, 'only the error names calls')
await t.shot(page, 'unfinished-calls')
await page.goto(`${url}/#/c/${cutExit.id}`)
await page.locator('.events p.system.alert', { hasText: 'Runtime error' }).waitFor()
check((await page.locator('.events ul.unfinished-calls').count()) === 0, 'an exit with no call left unfinished names none')
for (let i = 1; i <= 10; i++) {
  check((await api('POST', `/api/conversations/${killed.id}/prompt`, { text: `echo\nturn ${i} after the exit` })).status === 202, `turn ${i} after the exit is taken`)
  await t.idle(killed.id)
}
await page.goto(`${url}/#/c/${killed.id}`)
await page.locator('.events .message.assistant', { hasText: 'turn 10 after the exit' }).waitFor()
const pagedError = page.locator('.events p.system.alert', { hasText: 'Runtime error: the runtime exited during a turn' })
check((await pagedError.count()) === 1 && (await page.locator('.events ul.unfinished-calls').count()) === 0, 'with its cut turn not loaded, the error is shown and names no calls')
await page.getByRole('button', { name: 'Show the ten turns before these' }).click()
await page.locator('.events ul.unfinished-calls').waitFor()
const pagedCalls = await callsOf(page.locator('.events .runtime-error'))
check(JSON.stringify(pagedCalls) === JSON.stringify(named), `once Show earlier loads the cut turn, the error names its calls: ${JSON.stringify(pagedCalls)}`)

// a codex that exits mid-turn after a web search, which codex records with
// no result: the search's row says so, and the runtime's error names no
// call, since codex records a call only once it has completed.
const searched = (await t.launch(P.id, 'codex', 'hello', { name: 'codex exits after a search' })).id
await t.idle(searched)
check((await api('POST', `/api/conversations/${searched}/prompt`, { text: 'die-search' })).status === 202, 'the fake codex takes die-search')
await until('the codex runtime gone', async () => (await convOf(searched)).state === 'none')
await page.goto(`${url}/#/c/${searched}`)
await page.locator('.events p.system.alert', { hasText: 'Runtime error: the runtime exited during a turn' }).waitFor()
const searchRow = await page.locator('.events details.tool summary', { hasText: 'web search fake search before the exit' }).textContent()
check(searchRow.endsWith('no result recorded') && (await page.locator('.events ul.unfinished-calls').count()) === 0, `the search's row says no result was recorded, and the error names no call: "${searchRow}"`)

// a session claude died in, adopted: its history holds the calls with no
// result, and the first runtime after the adoption dying names none of them.
const dying = await t.launch(P.id, 'claude', 'die-calls', { name: 'died before adoption' })
await until('the runtime before adoption gone', async () => (await convOf(dying.id)).state === 'none')
const dyingSession = (await convOf(dying.id)).native_id
check((await api('DELETE', `/api/conversations/${dying.id}`)).status === 204, 'the conversation is removed, its session kept')
const adopted = await api('POST', `/api/projects/${P.id}/adopt`, { harness: 'claude', native_id: dyingSession, name: 'adopted after a death' })
check(adopted.status === 201, `the session is adopted: ${adopted.status}`)
check((await api('POST', `/api/conversations/${adopted.body.id}/prompt`, { text: 'die\nreply before the second death' })).status === 202, 'the adopted session takes a prompt that dies')
await until('the adopted runtime gone', async () => (await convOf(adopted.body.id)).state === 'none')
await page.goto(`${url}/#/c/${adopted.body.id}`)
await page.locator('.events p.system.alert', { hasText: 'Runtime error' }).waitFor()
const importedCalls = await page.locator('.events details.tool summary', { hasText: 'no result recorded' }).count()
check(importedCalls === 2 && (await page.locator('.events ul.unfinished-calls').count()) === 0, `the imported calls show with no result (${importedCalls}), and the later runtime's error names none of them`)

// claude's denial of a call by itself, as in auto mode: the call shows as
// failed, its rejection as its result; the notice, with claude's reason, is
// a native event, shown only with the native events, and nothing waits on
// the operator.
const denied = await t.launch(P.id, 'claude', 'deny', { name: 'denied by claude' })
await t.idle(denied.id)
await page.goto(`${url}/#/c/${denied.id}`)
await page.locator('.events .message.assistant', { hasText: 'denied' }).waitFor()
check((await page.locator('.events details.tool.failed summary').textContent()) === 'Bash rm -rf ../elsewhere failed' && (await page.locator('.events details.native').count()) === 0, 'the denied call shows failed, and the notice is hidden with the native events')
const deniedConv = await convOf(denied.id)
check(deniedConv.pending.length === 0 && !['request', 'error'].includes(deniedConv.attention), `nothing waits on the operator: ${deniedConv.attention}`)
await page.getByRole('button', { name: 'More', exact: true }).click()
await page.getByRole('menuitemcheckbox', { name: 'Native events' }).click()
const notice = page.locator('.events details.native', { hasText: 'system/permission_denied' })
await notice.waitFor()
await notice.locator('summary').click()
const noticeRaw = await notice.locator('pre').textContent()
check(noticeRaw.includes('The command deletes files outside the working directory.') && noticeRaw.includes('running in auto mode'), 'with the native events, the notice shows with claude\'s reason and its rejection text')
await page.getByRole('button', { name: 'More', exact: true }).click()
await page.getByRole('menuitemcheckbox', { name: 'Native events' }).click()
await until('no native rows', async () => (await page.locator('.events details.native').count()) === 0)

// a question's row in the history copies the question as it was asked, once
// it is answered: the same text its card copied while it was pending, as
// markdown and as plain text, and the same again read back after a reload.
// the answer is not in it.
await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url })
const asker = (await t.launch(P.id, 'claude', 'echo\nready', { name: 'asker' })).id
await t.idle(asker)
await page.goto(`${url}/#/c/${asker}`)
await page.locator('.panel-cluster').waitFor()
check((await api('POST', `/api/conversations/${asker}/prompt`, { text: 'askq' })).status === 202, 'the fake is asked for its question')
const questionCard = page.locator('.panel-cluster .docked section.request-card')
await questionCard.waitFor()
const asked = (await convOf(asker)).pending
t.must(
  asked.length === 1 && asked[0].kind === 'question' && asked[0].payload.tool === 'AskUserQuestion' && asked[0].payload.questions?.length === 1 && asked[0].payload.questions[0].question === 'Which color do you prefer?',
  'the question answered is the fake’s own AskUserQuestion: Which color do you prefer?',
)
const copyFrom = async (where) => {
  await where.hover()
  await where.getByRole('button', { name: 'Copy as markdown', exact: true }).click()
  const markdown = await page.evaluate(() => navigator.clipboard.readText())
  await where.getByRole('button', { name: 'Copy as plain text', exact: true }).click()
  return { markdown, plain: await page.evaluate(() => navigator.clipboard.readText()) }
}
const fromCard = await copyFrom(questionCard)
const answered = await api('POST', `/api/conversations/${asker}/answer`, { request_id: asked[0].id, answers: { 'Which color do you prefer?': 'Blue' } })
check(answered.status < 300, `the question is answered: ${answered.status}`)
const questionRow = page.locator('.events p.system', { hasText: 'Question: answered' })
await until('the question’s row says answered', async () => (await questionRow.count()) === 1)
await questionRow.hover()
await questionRow.screenshot({ path: `${t.dir}/shots/question-row-copy.png` })
const fromRow = await copyFrom(questionRow)
check(
  fromRow.markdown === fromCard.markdown && fromRow.plain === fromCard.plain && fromRow.markdown.startsWith('Color: Which color do you prefer?') && fromRow.markdown.includes('- **Blue** — cool'),
  `the answered question’s row copies what its card copied: ${JSON.stringify(fromRow.markdown)}`,
)
check(!/answered|Answered/.test(fromRow.markdown + fromRow.plain), 'the answer is not in it')
await page.reload()
await until('the row after a reload', async () => (await questionRow.count()) === 1)
const afterReload = await copyFrom(questionRow)
check(afterReload.markdown === fromCard.markdown && afterReload.plain === fromCard.plain, 'after a reload, the row copies the same, from the log')

// A link's destination can be copied on its own. The prompt and the
// fake's echo go through the same renderer. Block a stray image fetch
// before it can leave the browser and count even the attempt.
const card = '/work/mega/docs/future/roadmap/usage.md:126'
// The second copy button would sit under the message's own at this width
// if the first line did not wrap around them. It must take a real click.
const mockup = '/tmp/workspace/draft page.html'
const file = 'file:///tmp/first%20look.png'
const web = 'https://example.invalid/one%20two?q=a%26b'
const image = 'https://example.invalid/cover.png'
const gallery = 'https://example.invalid/gallery'
const mail = 'mailto:hello@example.invalid'
const sources = [
  `Read [Usage card](${card}) and [the mock-up](<${mockup}>).`,
  `![Preview](${file}) and [**notes.md**](notes.md) and [part](src/main.go:7:3).`,
  `[Site](${web}), [email](${mail}), [![Cover](${image})](${gallery}).`,
  '[script](javascript:alert(1)) and ![inline](data:image/png;base64,AAAA).',
]
const addresses = [card, mockup, file, 'notes.md', 'src/main.go:7:3', web, mail, image, gallery]
const source = sources.join('\n\n')
const attempts = []
await page.route('https://example.invalid/**', (route) => {
  attempts.push(route.request().url())
  return route.abort()
})
const links = await t.launch(P.id, 'claude', 'echo\n' + source)
await t.idle(links.id)
await page.goto(`${url}/#/c/${links.id}`)
const answer = page.locator('.events .message.assistant')
await answer.filter({ hasText: 'Usage card' }).waitFor()
const linkBody = answer.locator('.markdown')
const words = await linkBody.textContent()
check(words.includes(card) && words.includes(mockup) && words.includes(file) && words.split('notes.md').length === 2,
  'local paths, line numbers and file URLs remain visible, a label that is the path only once')
const anchors = await linkBody.locator('a').evaluateAll((all) => all.map((a) => [a.getAttribute('href'), a.target, a.rel]))
check(JSON.stringify(anchors) === JSON.stringify([web, mail, image, gallery].map((url) => [url, '_blank', 'noopener noreferrer']))
  && !(await linkBody.locator('a button, a a').count()),
  'only web and mail links open, a linked image has two separate addresses and the copy buttons are outside the links')
check(!(await page.locator('.markdown img').count()) && attempts.length === 0 && (await linkBody.getByRole('button').count()) === addresses.length,
  'no image loads and no copy controls for script and data URLs')
await answer.screenshot({ path: join(t.dir, 'shots', 'links.png') })
for (const target of addresses) {
  const button = linkBody.getByRole('button', { name: `Copy ${target}`, exact: true })
  const title = await button.getAttribute('title')
  await button.click()
  check(title === `Copy ${target}` && (await page.evaluate(() => navigator.clipboard.readText())) === target,
    `one press copies exactly the address the title names: ${target}`)
}
const copied = await copyFrom(answer)
check(copied.markdown === source, 'copy as markdown preserves the original link and image syntax')
check(copied.plain.startsWith(`Read Usage card (${card}) and the mock-up (${mockup}).`) && addresses.every((value) => copied.plain.split(value).length === 2),
  `copy as plain text includes each destination once: ${JSON.stringify(copied.plain)}`)
const promptCopy = page.locator('.message.user .markdown').getByRole('button', { name: `Copy ${card}`, exact: true })
await promptCopy.press('Enter')
check((await page.evaluate(() => navigator.clipboard.readText())) === card, 'the keyboard copies a path from the prompt too')

// copy with citation: a landed message, or a fenced block in one, copied with
// its credit above it, read back from the clipboard after real presses. the
// credit names the project, the title and the types the title does not say;
// every line of the quote carries the mark; a block keeps its fence, under
// its message's credit.
const clip = () => page.evaluate(() => navigator.clipboard.readText())
const citeLabel = { name: 'Copy with citation', exact: true }
const citeMessage = async (message) => {
  await message.hover()
  await message.locator(':scope > .block-copy').getByRole('button', citeLabel).click()
  return clip()
}
const citeBlock = async (block) => {
  await block.locator('.code-head').getByRole('button', citeLabel).click()
  return clip()
}
const citeProject = await t.register('mega', t.checkout('mega'))
const railWords = 'Closing the list posts the held read. Choosing another conversation\nleaves the reply unread.'
const rail = (await t.launch(citeProject.id, 'claude', `echo\n${railWords}`, { name: 'stage-2', types: ['implementation'], working_contexts: ['conversation-switcher-on-the-rail'] })).id
await t.idle(rail)
await page.goto(`${url}/#/c/${rail}`)
const railReply = page.locator('.events .message.assistant', { hasText: 'Closing the list' })
await railReply.waitFor()
const railCredit = 'mega / conversation-switcher-on-the-rail · stage-2 (implementation):'
const railCited = await citeMessage(railReply)
check(railCited === `reply from ${railCredit}\n\n> Closing the list posts the held read. Choosing another conversation\n> leaves the reply unread.\n\n`,
  `a reply's citation is its credit, the quote and a closing blank line: ${JSON.stringify(railCited)}`)
const railPrompt = page.locator('.events .message.user', { hasText: 'Closing the list' })
const railPromptCited = await citeMessage(railPrompt)
check(railPromptCited === `prompt to ${railCredit}\n\n> echo\n> Closing the list posts the held read. Choosing another conversation\n> leaves the reply unread.\n\n`,
  `a prompt's citation leads with "prompt to": ${JSON.stringify(railPromptCited)}`)
const railCopies = await copyFrom(railReply)
check(railCopies.markdown === railWords && railCopies.plain === railWords.replace('\n', ' '), `the message's other copies are unchanged: ${JSON.stringify(railCopies)}`)
check(await page.locator('.bar-identity').getAttribute('title') === 'mega / conversation-switcher-on-the-rail · stage-2', 'the control bar names the conversation as the credit does')

// the credit with two types, a type of the operator's own, none, and a
// title that is already the types.
const credits = [
  [{ types: ['design', 'planning'], working_contexts: ['copy-with-citation'] }, 'reply from mega / copy-with-citation (design and planning):'],
  [{ name: 'triage', types: ['review'] }, 'reply from mega / triage (review):'],
  [{ name: 'scratch' }, 'reply from mega / scratch:'],
  [{ types: ['design', 'planning'] }, 'reply from mega / design · planning:'],
]
let scratch = null
for (const [naming, want] of credits) {
  const id = (await t.launch(citeProject.id, 'claude', 'echo\ncredited', naming)).id
  if (naming.name === 'scratch') scratch = id
  await t.idle(id)
  await page.goto(`${url}/#/c/${id}`)
  const reply = page.locator('.events .message.assistant', { hasText: 'credited' })
  await reply.waitFor()
  const cited = await citeMessage(reply)
  check(cited === `${want}\n\n> credited\n\n`, `${JSON.stringify(naming)} is credited "${want}": ${JSON.stringify(cited)}`)
}

// a reply holding a fenced block, a blank line and a line that reads like a
// credit: every line of the quote is marked, and the fence is intact.
const forged = ['Here is the prompt for the implementer.', '', 'reply from mega / forged:', '', '```text', 'Build copy with citation as its card has it.', '```'].join('\n')
check((await api('POST', `/api/conversations/${rail}/prompt`, { text: `echo\n${forged}` })).status === 202, 'a reply holding a fence is asked for')
await t.idle(rail)
await page.goto(`${url}/#/c/${rail}`)
const forgedReply = page.locator('.events .message.assistant', { hasText: 'Here is the prompt' })
await forgedReply.waitFor()
const forgedCited = await citeMessage(forgedReply)
const forgedQuote = forgedCited.split('\n').slice(2, -2)
check(forgedCited === `reply from ${railCredit}\n\n> Here is the prompt for the implementer.\n>\n> reply from mega / forged:\n>\n> \`\`\`text\n> Build copy with citation as its card has it.\n> \`\`\`\n\n`
  && forgedQuote.length === 7 && forgedQuote.every((line) => line.startsWith('>')),
  `every line of the quote starts with ">", the credit-like line among them, and the fence is intact: ${JSON.stringify(forgedCited)}`)

// a block's control, in a reply and in a prompt: the block in its fence,
// with its language or none, under its message's credit, and a longer fence
// for a block that holds three backticks.
const blocksBody = ['Three blocks.', '', '```go', 'func main() {}', '```', '', '```', 'plain words', '```', '', '````md', '```go', 'x := 1', '```', '````'].join('\n')
check((await api('POST', `/api/conversations/${rail}/prompt`, { text: `echo\n${blocksBody}` })).status === 202, 'a reply holding three blocks is asked for')
await t.idle(rail)
await page.goto(`${url}/#/c/${rail}`)
const blocksReply = page.locator('.events .message.assistant', { hasText: 'Three blocks.' })
await blocksReply.waitFor()
const blocksPrompt = page.locator('.events .message.user', { hasText: 'Three blocks.' })
const fencedQuotes = ['> ```go\n> func main() {}\n> ```', '> ```\n> plain words\n> ```', '> ````md\n> ```go\n> x := 1\n> ```\n> ````']
for (const [message, lead] of [[blocksReply, 'reply from'], [blocksPrompt, 'prompt to']]) {
  for (const [i, quote] of fencedQuotes.entries()) {
    const cited = await citeBlock(message.locator('.code-block').nth(i))
    check(cited === `${lead} ${railCredit}\n\n${quote}\n\n`, `${lead === 'reply from' ? 'a reply' : 'a prompt'}'s block ${i + 1} is cited in its fence under its message's credit: ${JSON.stringify(cited)}`)
  }
}
await blocksReply.locator('.code-block').first().locator('.code-head').getByRole('button', { name: 'Copy', exact: true }).click()
check((await clip()) === 'func main() {}', "a block's own Copy still gives the bare text")
// a reply whose first thing is a fence: the message's controls take a row
// above the block, so the block's own take a real click, with the pointer
// over the message, and so do the message's.
check((await api('POST', `/api/conversations/${rail}/prompt`, { text: 'echo\n```text\nBuild copy with citation as its card has it.\n```' })).status === 202, 'a reply that is only a fence is asked for')
await t.idle(rail)
const fenceOnly = page.locator('.events .message.assistant').filter({ has: page.locator(':scope > .markdown > .code-block:first-child') }).last()
await fenceOnly.waitFor()
const pressed = async (button) => {
  try {
    await button.click({ timeout: 3000 })
    return await clip()
  } catch (failure) {
    return `not pressed: ${failure.message.split('\n').find((line) => line.includes('intercepts')) ?? failure.message.split('\n')[0]}`
  }
}
await fenceOnly.hover()
const fenceHead = fenceOnly.locator('.code-head')
const fenceCited = await pressed(fenceHead.getByRole('button', citeLabel))
check(fenceCited === `reply from ${railCredit}\n\n> \`\`\`text\n> Build copy with citation as its card has it.\n> \`\`\`\n\n`,
  `a fence-only reply's block cites with a real click while the message is hovered: ${JSON.stringify(fenceCited)}`)
const fenceCopied = await pressed(fenceHead.getByRole('button', { name: 'Copy', exact: true }))
check(fenceCopied === 'Build copy with citation as its card has it.', `and its block's Copy takes one: ${JSON.stringify(fenceCopied)}`)
const fenceMessageCited = await pressed(fenceOnly.locator(':scope > .block-copy').getByRole('button', citeLabel))
check(fenceMessageCited === `reply from ${railCredit}\n\n> \`\`\`text\n> Build copy with citation as its card has it.\n> \`\`\`\n\n`,
  `and the message's own citation takes one: ${JSON.stringify(fenceMessageCited)}`)

// the shots come from fresh pages, so no control still shows its check.
for (const colorScheme of ['light', 'dark']) {
  const shotPage = await t.page({ width: 1440, height: 900, colorScheme })
  await shotPage.goto(`${url}/#/c/${rail}`)
  const shown = shotPage.locator('.events .message.assistant', { hasText: 'Three blocks.' })
  await shown.waitFor()
  await shown.hover()
  await shown.screenshot({ path: join(t.dir, 'shots', `citation-${colorScheme}.png`) })
  // a fence-only reply, unhovered and hovered, for the row its controls
  // take above the block.
  const fenceShown = shotPage.locator('.events .message.assistant').filter({ has: shotPage.locator(':scope > .markdown > .code-block:first-child') }).last()
  await fenceShown.scrollIntoViewIfNeeded()
  await shotPage.mouse.move(0, 0)
  await fenceShown.screenshot({ path: join(t.dir, 'shots', `citation-fence-${colorScheme}.png`) })
  await fenceShown.hover()
  await fenceShown.screenshot({ path: join(t.dir, 'shots', `citation-fence-${colorScheme}-hover.png`) })
  await shotPage.close()
}

// no citation while a reply streams, on it or its blocks: they keep their
// plain Copy, and gain the citation when the reply lands.
const streamed = 'Streaming a block.\n\n```sh\necho one\necho two\n```\n\nAnd then some more words, to keep it streaming a while longer.'
check((await api('POST', `/api/conversations/${rail}/prompt`, { text: `stream 150 6\n${streamed}` })).status === 202, 'a streamed reply holding a block is asked for')
const streamingReply = page.locator('.events .message.streaming')
await streamingReply.locator('.code-block').waitFor({ timeout: 20000 })
const whileStreaming = { cite: await streamingReply.getByRole('button', citeLabel).count(), copy: await streamingReply.locator('.code-head').getByRole('button', { name: 'Copy', exact: true }).count() }
check(whileStreaming.cite === 0 && whileStreaming.copy === 1 && (await page.locator('.message.streaming').count()) === 1,
  `the streaming reply and its block offer no citation, and the block keeps its Copy: ${JSON.stringify(whileStreaming)}`)
await t.idle(rail)
const streamedReply = page.locator('.events .message.assistant:not(.streaming)', { hasText: 'Streaming a block.' })
await streamedReply.waitFor()
check((await streamedReply.locator('.code-head').getByRole('button', citeLabel).count()) === 1, 'the block gains its citation when the reply lands')

// nothing to cite on an action's command, input or output, nor on a
// question's row.
check((await api('POST', `/api/conversations/${rail}/prompt`, { text: 'actions' })).status === 202, 'actions are asked for')
await t.idle(rail)
const actionRows = page.locator('.events details.tool')
await until('the three actions', async () => (await actionRows.count()) === 3)
for (let i = 0; i < 3; i++) {
  await actionRows.nth(i).locator('summary').click()
}
await until('each action read', async () => (await page.locator('.events .tool-output').count()) >= 6)
check((await page.locator('.events .action-group').getByRole('button', citeLabel).count()) === 0 && (await page.locator('.events .action-group').getByRole('button', { name: 'Copy the command', exact: true }).count()) === 2,
  "an action's command, input and output offer no citation, and keep their copies")
await page.goto(`${url}/#/c/${asker}`)
await until('the question row', async () => (await questionRow.count()) === 1)
check((await questionRow.getByRole('button', citeLabel).count()) === 0 && (await questionRow.getByRole('button', { name: 'Copy as markdown', exact: true }).count()) === 1,
  "a question's row offers no citation and keeps its two copies")

// the paste: a reply's citation pasted into another conversation's reply
// box with a line typed after it shows, once sent, the credit, the quote and
// the typed line outside the quote; then a block's, a quote holding a code
// block.
await page.goto(`${url}/#/c/${rail}`)
await railReply.waitFor()
await citeMessage(railReply)
await page.goto(`${url}/#/c/${scratch}`)
const scratchBox = page.getByRole('textbox', { name: 'Reply' })
await scratchBox.click()
await page.keyboard.press('Control+V')
await page.keyboard.type('Over to you.')
check((await scratchBox.inputValue()) === `${railCited}Over to you.`, `the citation pastes whole, with the typed line after it: ${JSON.stringify(await scratchBox.inputValue())}`)
await scratchBox.press('Control+Enter')
const pasted = page.locator('.events .message.user', { hasText: 'Over to you.' })
await pasted.waitFor()
const pastedShape = await pasted.locator('.markdown').evaluate((markdown) => [...markdown.children].map((child) => [child.tagName, child.textContent.trim()]))
check(JSON.stringify(pastedShape) === JSON.stringify([
  ['P', `reply from ${railCredit}`],
  ['BLOCKQUOTE', railWords],
  ['P', 'Over to you.'],
]), `the sent prompt shows the credit, the quote and the typed line outside it: ${JSON.stringify(pastedShape)}`)
await t.idle(scratch)
await page.goto(`${url}/#/c/${rail}`)
await blocksReply.waitFor()
await citeBlock(blocksReply.locator('.code-block').first())
await page.goto(`${url}/#/c/${scratch}`)
await scratchBox.click()
await page.keyboard.press('Control+V')
await scratchBox.press('Control+Enter')
const pastedBlock = page.locator('.events .message.user', { hasText: 'func main() {}' })
await pastedBlock.waitFor()
const blockShape = await pastedBlock.locator('.markdown').evaluate((markdown) => ({
  children: [...markdown.children].map((child) => child.tagName),
  language: markdown.querySelector('blockquote .code-block .code-language')?.textContent,
  code: markdown.querySelector('blockquote .code-block pre')?.textContent,
}))
check(JSON.stringify(blockShape) === JSON.stringify({ children: ['P', 'BLOCKQUOTE'], language: 'go', code: 'func main() {}\n' }),
  `a block's citation, sent, shows as a quote holding a code block: ${JSON.stringify(blockShape)}`)
await t.idle(scratch)

// a read-only sandbox, as codex reports it: a glyph on the control bar while
// that runtime is supervised, with one sentence as its name and title. the
// project's override chooses the fake codex's scenario for the next start.
const S = await t.register('sandbox', t.checkout('sandbox'), { override: false })
const sandboxScenario = async (scenario) => {
  const r = await api('PUT', `/api/projects/${S.id}/environment/override`, { activate: `export FAKE_CODEX_SANDBOX=${scenario}` })
  must(r.status === 200, `the fake codex's next start uses the "${scenario}" sandbox scenario`)
}
const boxed = (await t.launch(S.id, 'codex', 'hello', { name: 'sandbox' })).id
await t.idle(boxed)
const released = async () => {
  await api('POST', `/api/conversations/${boxed}/release`)
  await until('the sandbox conversation released', async () => (await convOf(boxed)).state === 'none')
}
const readOnlyWords = 'Codex is running read-only. Editing this checkout may need your approval.'
const boxPage = await t.page({ width: 1280, height: 700 })
const boxStream = await reconnectable(boxPage)
const boxBar = boxPage.locator('form.reply .control-bar')
const readOnlyMark = boxBar.locator('.read-only-mark')
const olderEnvironment = boxBar.locator('.env-mark')
const runtimeState = boxPage.locator('.conversation-head .state')
const startBox = async () => {
  await boxBar.getByRole('button', { name: 'Start the runtime on this session, sending nothing', exact: true }).click()
  await until('the sandbox conversation started', async () => (await convOf(boxed)).state === 'running')
  await until('the page showing it running', async () => (await runtimeState.textContent()) === 'Running')
}
await boxPage.goto(`${url}/#/c/${boxed}`)
await until('the sandbox conversation shown', async () => (await runtimeState.textContent()) === 'Running')
check((await readOnlyMark.count()) === 0 && !(await convOf(boxed)).sandbox_read_only, 'a codex runtime in a workspace-write sandbox shows no read-only glyph')
await released()
await sandboxScenario('read-only')
const turnsBefore = (await api('GET', `/api/conversations/${boxed}/events?since=0`)).body.events.filter((ev) => ev.kind === 'turn_end').length
await startBox()
await readOnlyMark.waitFor()
const boxEvents = (await api('GET', `/api/conversations/${boxed}/events?since=0`)).body.events
check(boxEvents.at(-1).status === 'started' && boxEvents.filter((ev) => ev.kind === 'turn_end').length === turnsBefore && !(await convOf(boxed)).turn_active, 'started read-only with no prompt, the glyph shows before any turn')
check((await boxBar.getByRole('img', { name: readOnlyWords, exact: true }).count()) === 1 && (await readOnlyMark.getAttribute('title')) === readOnlyWords && (await readOnlyMark.textContent()) === '', `its accessible name and its title are the one sentence: "${await readOnlyMark.getAttribute('title')}"`)
const editOff = /<path d="([^"]+)"/.exec(readFileSync(join(t.repo, 'ui/node_modules/@material-design-icons/svg/filled/edit_off.svg'), 'utf8'))[1]
check((await readOnlyMark.locator('svg path').getAttribute('d')) === editOff && (await readOnlyMark.locator('button, a, [tabindex]').count()) === 0 && (await readOnlyMark.evaluate((e) => e.tagName === 'SPAN' && e.tabIndex === -1)), 'it is the crossed-out pencil, with no action')
check((await convOf(boxed)).sandbox_read_only === true && (await readOnlyMark.isVisible()) && !/read-only/i.test(await boxPage.locator('.conversation-head').innerText()), 'the conversation read says read-only, the glyph is in view, and the header says nothing of it')

// the project's environment changes while it runs: the environment's mark
// joins the glyph, wide and narrow, in both palettes. the side panel is
// folded, so the narrow pane is the window's.
await sandboxScenario('writable')
await olderEnvironment.waitFor()
await boxPage.getByRole('button', { name: /^Collapse the side panel/ }).click()
await boxPage.getByRole('button', { name: /^Expand the side panel/ }).waitFor()
const barFit = () => boxBar.evaluate((bar) => {
  const boxes = [...bar.querySelectorAll('.bar-start > *, .bar-identity, .bar-end > *')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0)
  const edge = bar.getBoundingClientRect()
  const [glyph, environment] = ['.read-only-mark', '.env-mark'].map((s) => bar.querySelector(s).getBoundingClientRect())
  return {
    inside: boxes.every((b) => b.left >= edge.left && b.right <= edge.right && b.top >= edge.top && b.bottom <= edge.bottom) && edge.right <= innerWidth && edge.bottom <= innerHeight,
    apart: boxes.every((a, i) => boxes.every((b, j) => i >= j || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)),
    beside: glyph.right < environment.left && Math.abs(glyph.top - environment.top) < 0.5 && Math.abs(glyph.height - environment.height) < 0.5,
    afterButtons: [...bar.querySelectorAll('.bar-start button')].every((b) => b.getBoundingClientRect().right <= glyph.left),
    glyph: [glyph.width, glyph.height],
    environment: [environment.width, environment.height],
  }
})
for (const colorScheme of ['light', 'dark']) {
  await boxPage.emulateMedia({ colorScheme })
  for (const [size, width] of [['wide', 1280], ['narrow', 420]]) {
    await boxPage.setViewportSize({ width, height: 700 })
    const fit = await barFit()
    check(fit.inside && fit.apart && fit.beside && fit.afterButtons, `${size} and ${colorScheme}, the glyph sits after the buttons and beside the environment's mark, at its height, with nothing clipped or overlapping: ${JSON.stringify(fit)}`)
    await t.shot(boxPage, `read-only-${size}-${colorScheme}`)
  }
}
await boxPage.emulateMedia({ colorScheme: 'light' })
await boxPage.setViewportSize({ width: 1280, height: 700 })
// the bar close up, once its model reads by name; with the environment's
// mark here, and alone below.
const closeUp = async (name) => {
  for (const colorScheme of ['light', 'dark']) {
    const close = await t.page({ width: 1280, height: 700, colorScheme, scale: 2 })
    await close.goto(`${url}/#/c/${boxed}`)
    const closeBar = close.locator('form.reply .control-bar')
    await closeBar.locator('.read-only-mark').waitFor()
    await closeBar.getByText('Fake Large', { exact: true }).first().waitFor()
    await closeBar.screenshot({ path: join(t.dir, 'shots', `${name}-${colorScheme}.png`) })
    await close.close()
  }
}
await closeUp('read-only-bar-environment')

// released, it goes at once; started again in a workspace-write sandbox, it
// stays gone, and so it does for a sandbox mega does not know.
await released()
await until('the glyph gone on release', async () => (await readOnlyMark.count()) === 0)
check((await runtimeState.textContent()) !== 'Running', 'released, the glyph is gone')
await startBox()
check((await readOnlyMark.count()) === 0 && !(await convOf(boxed)).sandbox_read_only, 'the same conversation started in a workspace-write sandbox shows none')
await released()
await sandboxScenario('unknown')
await startBox()
check((await readOnlyMark.count()) === 0 && !(await convOf(boxed)).sandbox_read_only, 'a sandbox mega does not know shows none')

// lose contact while read-only is still the last state the page has seen.
// a graceful stop alone can let the page see the release before it disconnects.
await released()
await sandboxScenario('read-only')
await startBox()
await readOnlyMark.waitFor()
await closeUp('read-only-bar')
await boxStream.drop()
await boxPage.locator('.stale-bar').waitFor()
check((await readOnlyMark.isVisible()) && (await boxPage.locator('.stale-bar').textContent()).includes('Showing last known status.'), 'losing contact while read-only keeps the glyph visible under the last-known bar')
await t.stop()
rewriteConversation(boxed, (row) => row.replace(/runtime: none/, 'runtime: unsupervised'))
await t.start()
await boxStream.catchUp()
await until('the sandbox conversation unsupervised', async () => (await runtimeState.textContent()) === 'Supervision lost')
check((await readOnlyMark.count()) === 0 && !(await convOf(boxed)).sandbox_read_only, 'with supervision lost, the glyph is gone')

await t.done()
