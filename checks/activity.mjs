// browser check: Environments at central, watching the machines work.
//
//   make checks SUITE=activity
//
// central, its front end and the two machines are lib/central.mjs's and
// lib/front.mjs's, as in combined. fortyfive holds two projects, inside, in
// central's workspace hq, and quarry, in none, whose name must not show in a
// tab on hq; twentytwo holds other, in none.
//
// the first half watches the real machines. the second stands in for
// central's state and activity in the page's routing, with as many machines
// as a step asks for and each reading as it asks, which the real ones cannot
// be made to give.
//
// README.md says what it checks. it saves shots/{two,two-dark,machine,
// machine-dark,outside,grid-5,grid-5-dark,grid-12,grid-24,grid-24-dark,
// grid-narrow,simulated-machine,uptime-machine-narrow,
// uptime-grid,uptime-grid-narrow}.png.
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('activity')
const { check, must } = t
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })

const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}
// the main column scrolls, not the window, so a page taller than it is taken
// in a window that holds it.
const whole = async (page, name) => {
  await page.setViewportSize({ width: 1440, height: 1700 })
  await t.shot(page, name)
  await page.setViewportSize({ width: 1440, height: 900 })
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

// a tab can be hidden: nothing else in the browser hides one.
const hideable = () => {
  let state = 'visible'
  Object.defineProperty(document, 'visibilityState', { get: () => state })
  window.__show = (to) => {
    state = to
    document.dispatchEvent(new Event('visibilitychange'))
  }
}
const watch = (page) => {
  const asked = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    asked.push({ method: r.method(), path: url.pathname, query: url.search, at: Date.now() })
  })
  return { asked, reads: () => asked.filter((r) => r.path === '/api/activity') }
}

const a = await t.page({ fixtureTLS: true, width: 1440, init: hideable })
const seen = watch(a)
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'an empty central opens on its machines’ page')
const go = (page, hash) => page.evaluate((h) => (window.location.hash = h), hash)
await go(a, '#/environments/gone')
check(await soon(() => a.getByRole('heading', { name: 'Environment unavailable' }).isVisible()), 'an address of a machine it does not hold says so')
await a.getByRole('link', { name: 'See every environment' }).click()
check(await soon(() => a.getByText('No environments yet.').isVisible()), 'with a way back')
check(seen.reads().length === 0 && (await a.locator('.uptime').count()) === 0, 'and with no machines there is no activity to read, nor any uptime')

const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => {
  const r = await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })
  return r.status() === 204 ? null : r.json()
}
const combined = () => ask('GET', '/api/state')
const machines = { fortyfive: under.machine('fortyfive', at(3)), twentytwo: under.machine('twentytwo', at(4)) }
const post = async (name, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await ask('POST', '/api/environments', { name })
  const enrolled = m.enroll(`mega enroll localhost:${at(1)}`, token)
  must(enrolled.status === 0, `${name} enrolls${enrolled.status ? `: ${enrolled.stdout}${enrolled.stderr}` : ''}`)
  await m.start()
}
const project = {}
for (const [name, on] of [['inside', 'fortyfive'], ['quarry', 'fortyfive'], ['other', 'twentytwo']]) {
  project[name] = (await post(on, '/api/projects', { name, checkout: t.checkout(name) })).id
}
must(await soon(async () => (await combined()).environments.filter((e) => e.live).length === 2, 30000), 'both machines are live')
const env = Object.fromEntries((await combined()).environments.map((e) => [e.name, e.id]))
const launch = async (name, where, title, prompt, harness = 'claude') => (await post(name, `/api/projects/${project[where]}/conversations`, { harness, prompt, name: title })).id

// six at work on fortyfive, one of them streaming, and one waiting.
const words = Array.from({ length: 900 }, (_, i) => `word${i}`).join(' ')
const c = {
  build: await launch('fortyfive', 'inside', 'long build', 'tool 600000'),
  tests: await launch('fortyfive', 'inside', 'slow tests', 'tool 600000'),
}
for (const n of [1, 2, 3]) c[`dig${n}`] = await launch('fortyfive', 'quarry', `dig ${n}`, 'tool 600000')
c.blast = await launch('fortyfive', 'quarry', 'blast', `stream 300 1\n${words}`)
c.permit = await launch('fortyfive', 'quarry', 'permit', 'ask')
c.plan = await launch('twentytwo', 'other', 'plan', 'limits 73', 'codex')

const cell = (page, name) => page.getByRole('list', { name: 'Environments' }).getByRole('link', { name, exact: true })
const counts = (where) => where.locator('.work-counts').first().innerText().then((said) => said.replace(/\s+/g, ' ').trim())
const team = (page) => page.getByRole('region', { name: 'All environments', exact: true })
const traceOf = (where) => where.locator('.history').first().getAttribute('aria-label')
// what each uptime in where says, '' for one with nothing to say, and on the
// grid all of them in seconds, by what is up.
const said = (where) => where.locator('.uptime').allInnerTexts().then((all) => all.map((text) => text.trim()))
const inSeconds = (text) => [...text.matchAll(/(\d+)([dhms])/g)].reduce((sum, [, n, unit]) => sum + n * { d: 86400, h: 3600, m: 60, s: 1 }[unit], 0)
const ups = async (page) => {
  const [central, ...rest] = await said(page.locator('.central-page'))
  const [mega45, link45, mega22, link22] = rest
  if (![central, mega45, link45, mega22, link22].every((text) => / up \d/.test(text ?? ''))) return null
  return Object.fromEntries(Object.entries({ central, mega45, link45, mega22, link22 }).map(([what, text]) => [what, inSeconds(text)]))
}
const upsOf = async (page) => {
  let now = null
  must(await soon(async () => (now = await ups(page)) !== null, 30000), 'central, both machines and their links say how long they have been up')
  return now
}

check(await soon(async () => (await counts(cell(a, 'fortyfive'))) === '6 working 1 waiting', 30000), `fortyfive reads six working and one waiting (${await counts(cell(a, 'fortyfive'))})`)
check((await counts(cell(a, 'twentytwo'))) === '0 working', 'twentytwo, live with nothing at work, reads none')
check(await soon(async () => (await counts(team(a))) === '2 of 2 live 6 working 1 waiting'), `and the team is their sum (${await counts(team(a))})`)
check(/↓ [\d.]+ [KM]iB\/s ↑ [\d.]+ [KM]iB\/s [\d.]+ ms RTT/.test((await cell(a, 'fortyfive').locator('.link-rates').innerText()).replace(/\s+/g, ' ')), 'its link reads in both directions, with its round trip')
check((await cell(a, 'twentytwo').locator('.meters').innerText()).includes('73%') && (await cell(a, 'fortyfive').locator('.meters').innerText()) === 'No plan reports', 'each shows its own plan limits, or that there are none')
{
  const now = await upsOf(a)
  check(now.central >= now.link45 && now.mega45 >= now.link45 && now.mega22 >= now.link22 && now.central < 300, `each no longer than what it hangs on (${JSON.stringify(now)})`)
}
check(await cell(a, 'fortyfive').evaluate((el) => el.offsetWidth === el.closest('ul').offsetWidth), 'two machines stand one above the other, at the full width')
{
  const started = seen.reads().length
  await pause(6200)
  const read = seen.reads().length - started
  check(read >= 2 && read <= 4, `the page reads the activity every two seconds (${read} in six)`)
}
await t.shot(a, 'two')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'two-dark')
await a.emulateMedia({ colorScheme: 'light' })
{
  const box = await cell(a, 'twentytwo').locator('.history').boundingBox()
  await a.mouse.move(box.x + box.width / 2, box.y + 10)
  check(/^2m 30s ago$/.test(await a.locator('.trace-pointed').innerText()) && (await a.locator('.inspecting .trace').count()) === 5, 'pointing at a trace marks the instant on all of them, and says how long ago')
  await a.mouse.move(0, 0)
  check((await a.locator('.inspecting').count()) === 0, 'and leaving takes it away')
}

// one machine, the next, and Back.
await cell(a, 'fortyfive').click()
const lanes = (page) => page.getByRole('region', { name: 'Conversations', exact: true })
const titled = (page) => page.getByRole('heading', { level: 1 })
must(await soon(async () => a.url().endsWith(`#/environments/${env.fortyfive}`) && (await titled(a).innerText()) === 'fortyfive'), 'its page opens at its own address')
const names = (page) => lanes(page).locator('.machine-lane a').allInnerTexts()
check(
  await soon(async () => JSON.stringify((await names(a)).sort()) === JSON.stringify(['inside / long build', 'inside / slow tests', 'quarry / blast', 'quarry / dig 1', 'quarry / dig 2', 'quarry / dig 3', 'quarry / permit'])),
  `each conversation seen at work is named once (${await names(a)})`,
)
const lane = (page, name) => lanes(page).locator('.machine-lane').filter({ hasText: name })
check(
  (await lane(a, 'permit').locator('.lane-state').innerText()) === 'Waiting' && (await lane(a, 'long build').locator('.lane-state').innerText()) === 'Working' && (await soon(async () => (await lane(a, 'blast').locator('.lane-state').innerText()) === 'Output or tool')),
  'each with how it stands in words',
)
await whole(a, 'machine')
await a.emulateMedia({ colorScheme: 'dark' })
await whole(a, 'machine-dark')
await a.emulateMedia({ colorScheme: 'light' })
await a.getByRole('button', { name: 'Next environment' }).click()
check((await soon(async () => (await titled(a).innerText()) === 'twentytwo')) && a.url().endsWith(env.twentytwo), 'the chevron opens the next machine')
check(await soon(() => lanes(a).getByText('No recent conversations.').isVisible()), 'which has had no work to name')
await a.keyboard.press('ArrowRight')
check(await soon(async () => (await titled(a).innerText()) === 'fortyfive'), 'and the arrow key the one after it, around the end')
await a.keyboard.press('Control+ArrowRight')
await a.getByRole('button', { name: 'Rename fortyfive' }).click()
await a.keyboard.press('ArrowRight')
check((await titled(a).count()) === 0 && a.url().endsWith(env.fortyfive), 'a modified key and a key in the name being typed leave the page where it is')
await a.getByRole('button', { name: 'Cancel' }).click()
await a.getByRole('button', { name: 'Revoke the enrollment of fortyfive' }).click()
await a.keyboard.press('ArrowRight')
check(a.url().endsWith(env.fortyfive) && (await a.getByRole('button', { name: 'Revoke fortyfive' }).isVisible()), 'as does one while a revocation asks')
await a.getByRole('button', { name: 'Cancel' }).click()
await a.goBack()
check((await soon(() => cell(a, 'fortyfive').isVisible())) && a.url().endsWith('#/environments'), 'one Back from the tour returns to the grid')
check(await cell(a, 'fortyfive').evaluate((el) => el === document.activeElement), 'with the keys on the machine left')

// a deep link, a conversation, and nothing asked by looking.
await go(a, `#/environments/${env.fortyfive}`)
await a.reload()
check(await soon(async () => (await titled(a).innerText()) === 'fortyfive' && (await names(a)).length === 7), 'reloaded, the address opens the same machine')
check(!seen.asked.some((r) => /\/api\/conversations\//.test(r.path)), 'watching has read no conversation and acknowledged none')
await lanes(a).getByRole('link', { name: 'inside / long build' }).click()
await a.locator('.conversation').waitFor()
await pause(300)
{
  const left = seen.reads().length
  await pause(4500)
  check(seen.reads().length === left, 'its name opens the conversation, and the activity is read no more')
}
await a.goBack()
check(await soon(async () => (await counts(a.locator('.machine-page'))) === '6 working 1 waiting'), 'back on the machine it is read again')
await go(a, '#/environments')
await cell(a, 'fortyfive').waitFor()

// one machine in two tabs, over one answer of central's.
const hq = await ask('POST', '/api/workspaces', { name: 'hq' })
await ask('PUT', `/api/workspaces/${hq.id}/projects/${env.fortyfive}.${project.inside}`)
const b = await t.page({ beside: a, width: 1440 })
{
  const answers = { '': await ask('GET', '/api/activity') }
  for (const id of Object.values(env)) answers[id] = await ask('GET', `/api/activity?environment=${id}`)
  const same = (route) => route.fulfill({ json: answers[new URL(route.request().url()).searchParams.get('environment') ?? ''] })
  for (const page of [a, b]) await page.route('**/api/activity*', same)
}
await b.goto(`${origin}/?workspace=${hq.id}#/environments`)
const main = (page) => page.locator('main')
const drawn = (where, trace) => where.locator(`${trace} path`).evaluateAll((paths) => paths.map((p) => p.getAttribute('d')).join('|'))
const setOutside = (to) => ask('PATCH', `/api/workspaces/${hq.id}`, { show_outside: to })
await setOutside(false)
check(await soon(async () => (await counts(team(b))) === '2 of 2 live 2 working'), `with outside activity off, hq’s tab counts its own two alone (${await counts(team(b))})`)
check((await counts(team(a))) === '2 of 2 live 6 working 1 waiting', 'while all projects’ counts all six and the one waiting')
check((await team(b).innerText()).includes('Activity in hq') && (await traceOf(cell(b, 'fortyfive'))) === 'Conversations on fortyfive in hq over five minutes. At most 2 working and 0 waiting. Some of it was not observed.', `its readings say whose they are (${await traceOf(cell(b, 'fortyfive'))})`)
check((await cell(b, 'twentytwo').isVisible()) && (await counts(cell(b, 'twentytwo'))) === '0 working', 'a machine with no project in hq stays in its place')
const machineWide = async (page) => JSON.stringify([await drawn(cell(page, 'fortyfive'), '.link-trace'), await cell(page, 'fortyfive').locator('.link-rates').innerText(), await cell(page, 'twentytwo').locator('.meters').innerText()])
check((await machineWide(a)) === (await machineWide(b)), 'and the link and the plan limits are the machine’s in both')
const detail = `#/environments/${env.fortyfive}`
await go(b, detail)
check(await soon(async () => JSON.stringify((await names(b)).sort()) === '["inside / long build","inside / slow tests"]'), 'its page names hq’s two')
check(!/quarry|blast|dig|permit|Outside/.test(await main(b).innerHTML()), 'and says nothing of the rest')
await setOutside(true)
const elsewhere = lanes(b).locator('.outside')
check(await soon(async () => (await elsewhere.locator('.lane-state').innerText()).replace(/\s+/g, ' ') === '4 working 1 waiting'), 'with outside activity on, the rest stand together')
check((await counts(b.locator('.machine-page'))) === '6 working 1 waiting' && (await names(b)).length === 2, 'counted with hq’s two, which alone are named')
check(!/quarry|blast|dig|permit/.test(await main(b).innerHTML()), 'and with no name outside it shown')
await whole(b, 'outside')
await go(b, '#/environments')
check(await soon(async () => (await counts(team(b))) === '2 of 2 live 6 working 1 waiting' && (await drawn(team(b), '.history')) === (await drawn(team(a), '.history'))), 'the grid is then all projects’')
await ask('PUT', `/api/workspaces/${hq.id}/projects/${env.fortyfive}.${project.quarry}`)
await go(b, detail)
check(await soon(async () => (await names(b)).length === 7 && (await elsewhere.count()) === 0), 'once quarry joins hq its conversations have their names')
await b.goto(`${origin}/?workspace=none#/environments`)
check(await soon(async () => (await counts(team(b))) === '2 of 2 live' && (await cell(b, 'fortyfive').isVisible())), 'an unavailable workspace counts nothing, and keeps the machines')
await b.close()
await a.unroute('**/api/activity*')

// hidden, the tab asks nothing; shown again it says nothing current until
// the first answer.
await a.evaluate(() => window.__show('hidden'))
await pause(300)
{
  const hidden = seen.reads().length
  await post('fortyfive', `/api/conversations/${c.build}/interrupt`)
  await post('fortyfive', `/api/conversations/${c.tests}/interrupt`)
  await until('central to see fewer at work', async () => {
    const now = (await ask('GET', '/api/activity')).environments[0]
    const last = (series) => series.at(-1) ?? 0
    return now.projects.reduce((n, p) => n + last(p.quiet) + last(p.output), 0) === 4
  })
  check(seen.reads().length === hidden, 'hidden, the tab reads nothing')
}
let letGo = null
await a.route('**/api/activity', async (route) => {
  await new Promise((r) => (letGo = r))
  await route.continue()
})
await a.evaluate(() => window.__show('visible'))
await until('the read to be held', () => letGo !== null)
check((await said(a.locator('.central-page'))).every((text) => text === ''), 'shown again, it gives no uptime until central answers')
check(
  (await counts(cell(a, 'fortyfive'))) === '' && (await cell(a, 'fortyfive').locator('.link-rates').innerText()) === 'Last known' && /At most 6 working/.test(await traceOf(cell(a, 'fortyfive'))),
  'and keeps the trace as last known and counts nothing until central answers',
)
letGo()
check(await soon(async () => (await counts(cell(a, 'fortyfive'))) === '4 working 1 waiting'), 'and then counts what finished meanwhile')
await a.unroute('**/api/activity')

// a machine gone and back.
const atFirst = await upsOf(a)
await machines.twentytwo.stop()
check(
  (await soon(async () => /^Offline/.test(await cell(a, 'twentytwo').locator('.environment-standing').innerText()))) && (await counts(cell(a, 'twentytwo'))) === '' && (await soon(async () => (await counts(team(a))) === '1 of 2 live 4 working 1 waiting')),
  'a machine stopped is offline with no counts, and the team goes on without it',
)
await machines.twentytwo.start()
check(await soon(async () => (await counts(cell(a, 'twentytwo'))) === '0 working', 30000), 'and back, it is counted again')
check(/Some of it was not observed/.test(await traceOf(cell(a, 'twentytwo'))), 'with a gap for while it was gone')
{
  const now = await upsOf(a)
  check(now.mega22 < atFirst.mega22 && now.link22 < atFirst.link22 && now.mega45 > atFirst.mega45 && now.link45 > atFirst.link45 && now.central > atFirst.central, `its mega and its link count from their start, and nothing else does (${JSON.stringify(atFirst)} to ${JSON.stringify(now)})`)
  // central gone and back, with both machines running on.
  await under.stop()
  must(await soon(() => a.locator('.stale-bar').isVisible()), 'central stops')
  check((await said(a.locator('.central-page'))).every((text) => text === ''), 'and the page, which has lost it, gives no uptime')
  await under.start()
  must(await soon(async () => (await a.locator('.stale-bar').count()) === 0, 30000), 'central is back')
  const after = await upsOf(a)
  const apart = (ages, name) => ages[`mega${name}`] - ages[`link${name}`]
  check(after.central < now.central && after.link45 < now.link45 && after.mega45 > now.mega45 && after.mega22 > now.mega22 && apart(after, 45) > apart(now, 45) && apart(after, 22) > apart(now, 22), `and it and both links count from their start, while each mega counts on (${JSON.stringify(after)})`)
}

// from here central's state and activity are stood in for. a project and a
// conversation of the real ones are the pattern for the made-up ones.
const real = await combined()
const sim = { count: 5, generation: 1, run: undefined, status: 200, alter: () => {} }
// up is what the made-up readings say has been up how long, in milliseconds,
// each absent where unset: central, and every machine's mega and link, with
// how long its mega had been up when it launched its Ranger. ranger and start
// are what its version says of that Ranger, reads counts the reads of it, and
// gate holds its answers.
const minute = 60000
const day = 1440 * minute
const up = {}
const version = { ranger: { state: 'running', build: 'v0.3.x [a developer build with a long name]' }, start: undefined, reads: 0, gate: null }
const SAMPLES = 150
const noise = (x) => {
  const n = Math.sin(23.11 * x + 2.15) * 8491.79
  return n - Math.floor(n)
}
const labels = ['fortyfive', 'twentytwo', 'eight', 'seventeen', 'thirtysix', 'build-01', 'build-02', 'review-01', 'review-02', 'studio', 'linux-01', 'linux-02']
const work = [5, 3, 1, 0, 2, 1, 1, 2, 1, 0, 1, 0, 1, 1, 1, 0, 2, 0, 1, 1, 0, 1, 1, 1]
const nameOf = (i) => labels[i] ?? `scratch-${String(i - 11).padStart(2, '0')}`
const idOf = (i) => `sim${i}`
const reported = (percent, minutes, left, id, name) => ({ id, name, minutes, percent, resets_at: new Date(Date.now() + left * 60000).toISOString(), at: new Date(Date.now() - 600000).toISOString() })
const limitsOf = (i) => {
  const five = (used) => reported(used, 300, 180, 'five', '5-hour')
  const week = (used) => reported(used, 10080, 4320, 'week', 'Weekly')
  const claude = i === 3 ? [] : [five(60 - i), week(38 + i)]
  if (i === 2) claude[0] = { ...claude[0], resets_at: new Date(Date.now() - 3600000).toISOString() }
  if (i === 4) claude.push(reported(24, 10080, 4320, 'opus', 'Weekly, Opus'))
  return [
    { name: 'claude', found: true, limits: claude },
    { name: 'codex', found: true, limits: i < 2 ? [five(23), week(i === 1 ? 73 : 41)] : [] },
  ]
}
const simulated = () => {
  const every = Array.from({ length: sim.count }, (_, i) => i)
  return {
    ...real,
    run: real.run,
    environments: every.map((i) => ({ ...real.environments[0], id: idOf(i), name: nameOf(i), live: i !== 9, connected: i !== 9, generation: sim.generation, harnesses: limitsOf(i), shutdown: i === 1 ? { armed: true, idle: false, armed_at: new Date().toISOString(), blockers: [{ conversation_id: 'x', project_id: 'none', title: 'secret', turn: true, requests: 0, background: 0 }] } : { armed: false, idle: true, blockers: [] } })),
    projects: every.map((i) => ({ ...real.projects[0], id: `${idOf(i)}.p`, name: 'mega', owner: idOf(i) })),
    conversations: every.flatMap((i) => Array.from({ length: work[i] }, (_, j) => ({ ...real.conversations[0], id: `${idOf(i)}.c${j}`, project_id: `${idOf(i)}.p`, title: `task ${j}`, attention: 'none', ...(sim.state ? { state: sim.state } : {}) }))),
    needs_you: [],
    workspaces: [],
  }
}
// doing is what one made-up conversation does in one interval.
const doing = (i, j, at) => {
  const seed = i * 13 + j * 3
  const phase = (at + Math.floor(noise(seed) * 140)) % 245
  if ((i === 1 && j === 2 && at >= 117) || (i === 8 && at > 123)) return 'waiting'
  if (phase < 23 || (phase > 194 && phase < 218) || (at < 12 + j * 11 && i < 2)) return null
  return Math.sin(at * 0.32 + seed) + Math.cos(at * 0.095 + seed * 2) > 0.64 || noise(300 * seed + at) > 0.83 ? 'output' : 'quiet'
}
const observed = (only) => {
  const places = [...Array(SAMPLES).keys()]
  const answer = {
    run: sim.run ?? real.run,
    interval_seconds: 2,
    uptime_millis: up.central,
    end: new Date().toISOString(),
    environments: Array.from({ length: sim.count }, (_, i) => i)
      .filter((i) => only === null || idOf(i) === only)
      .map((i) => {
        const gap = (at) => (i === 9 && at >= 106) || (i === 7 && at > 59 && at < 86)
        const series = (measure) => places.map((at) => (gap(at) ? null : measure(at)))
        const tasks = Array.from({ length: work[i] }, (_, j) => places.map((at) => (gap(at) ? null : doing(i, j, at))))
        const counted = (kind) => series((at) => tasks.filter((task) => task[at] === kind).length)
        const busy = (at) => tasks.filter((task) => task[at] === 'output').length
        return {
          id: idOf(i),
          ...(gap(SAMPLES - 1) ? {} : { generation: sim.generation, uptime_millis: up.mega, ...(only === null ? {} : { ranger_start_millis: up.start }) }),
          link: {
            ...(gap(SAMPLES - 1) ? {} : { uptime_millis: up.link }),
            received: series((at) => (i === 3 ? 0 : Math.round(1024 * (0.2 + busy(at) * (3 + 10 * noise(11 * i + at)))))),
            sent: series((at) => (i === 3 ? 0 : Math.round(1024 * (0.1 + busy(at))))),
            round_trip_micros: series(() => 1000 + i * 1400),
          },
          projects: work[i] === 0 ? [] : [
            {
              id: `${idOf(i)}.p`,
              quiet: counted('quiet'),
              output: counted('output'),
              waiting: counted('waiting'),
              ...(only === null ? {} : { conversations: tasks.map((task, j) => ({ id: `${idOf(i)}.c${j}`, ...Object.fromEntries(['quiet', 'output', 'waiting'].map((kind) => [kind, places.filter((at) => task[at] === kind)])) })) }),
            },
          ],
        }
      }),
  }
  sim.alter(answer)
  return answer
}
const s = await t.page({ beside: a, width: 1440 })
await s.route('**/api/state', (route) => route.fulfill({ json: simulated() }))
await s.route('**/api/activity*', (route) => (sim.status === 200 ? route.fulfill({ json: observed(new URL(route.request().url()).searchParams.get('environment')) }) : route.fulfill({ status: sim.status, json: { code: sim.status === 401 ? 'signed_out' : 'internal', message: 'made up' } })))
const about = await (await fetch(`${machines.fortyfive.url}/api/version`)).json()
const answerVersions = () =>
  s.route('**/api/environments/*/version', async (route) => {
    version.reads++
    // what it answers is decided as it is asked, however long it is held.
    const json = { ...about, name: undefined, ranger: version.ranger, ranger_start_millis: version.start }
    if (version.gate) await version.gate
    await route.fulfill({ json }).catch(() => {})
  })
await answerVersions()
const every = (page) => page.getByRole('list', { name: 'Environments' }).getByRole('link')
// a new machine or generation is announced as central announces one.
const announce = async () => {
  await s.reload()
  await every(s).first().waitFor()
}
await s.goto(`${origin}/#/environments`)
for (const [count, most] of [[2, 1], [5, 2], [12, 4], [24, 4]]) {
  sim.count = count
  await announce()
  must(await soon(async () => (await every(s).count()) === count && (await counts(cell(s, 'fortyfive'))) !== ''), `${count} machines are shown`)
  // the narrowest has the side panel folded to its rail.
  for (const width of [1800, 1280, 1000, 420]) {
    await s.setViewportSize({ width, height: 900 })
    if (width === 420) await s.keyboard.press('Control+Quote')
    const shape = await s.getByRole('list', { name: 'Environments' }).evaluate((list) => {
      const all = [...list.children]
      return { width: list.clientWidth, abreast: all.filter((li) => li.offsetTop === all[0].offsetTop).length, over: document.documentElement.scrollWidth > innerWidth || all.some((li) => li.scrollWidth > li.clientWidth) }
    })
    const expected = Math.max(1, Math.min(most, Math.floor((shape.width + 28) / 320)))
    check(shape.abreast === expected && !shape.over, `${count} at ${width}: ${shape.abreast} abreast in ${shape.width}px, with nothing running over`)
  }
  if (count === 24) await t.shot(s, 'grid-narrow')
  await s.keyboard.press('Control+Quote')
  await s.setViewportSize({ width: 1440, height: 900 })
  if (count === 2) continue
  await t.shot(s, `grid-${count}`)
  if (count === 12) continue
  await s.emulateMedia({ colorScheme: 'dark' })
  await t.shot(s, `grid-${count}-dark`)
  await s.emulateMedia({ colorScheme: 'light' })
}
const before = seen.reads().length
check((await every(s).evaluateAll((all) => all.map((el) => el.querySelector('strong').textContent).join())) === Array.from({ length: 24 }, (_, i) => nameOf(i)).join(), 'in the order they were enrolled')
check((await counts(cell(s, 'seventeen'))) === '0 working' && (await cell(s, 'seventeen').locator('.link-rates').innerText()).replace(/\s+/g, ' ') === '↓ 0.0 KiB/s ↑ 0.0 KiB/s 5.2 ms RTT', 'a measured zero is said as one')
check((await cell(s, 'studio').locator('.link-rates').innerText()) === 'Last known' && (await counts(cell(s, 'studio'))) === '' && /Offline/.test(await cell(s, 'studio').innerText()), 'a machine out of reach reads last known, never zero')
check(/Some of it was not observed/.test(await traceOf(cell(s, 'review-01'))) && !/not observed/.test(await traceOf(cell(s, 'eight'))), 'and a gap is said where there is one')
check(/5-hour\s*reset/.test(await cell(s, 'eight').locator('.meters').innerText()) && (await cell(s, 'seventeen').locator('.meters').innerText()) === 'No plan reports' && /Weekly, Opus/.test(await cell(s, 'thirtysix').locator('.meters').innerText()), 'a limit past its reset says so, and every window reported has its place')
check((await cell(s, 'twentytwo').locator('.machine-gate').innerText()) === 'Waiting to shut down twentytwo: 1 turn in flight', 'an armed shutdown is said on the grid, by count alone')

// one scale for all the machines, which grows and stays.
const top = (where) => where.locator('.history svg').first().evaluate((svg) => Number(svg.getAttribute('viewBox').split(' ')[3]))
const tops = async () => [await top(team(s)), ...new Set(await Promise.all([0, 1, 7].map((i) => top(cell(s, nameOf(i))))))].join()
check((await tops()).endsWith(',6'), `the machines have room for six each (${await tops()})`)
sim.alter = (answer) => {
  answer.environments[0].projects[0].quiet[140] = 40
}
check(await soon(async () => (await tops()) .split(',').length === 2 && Number((await tops()).split(',')[1]) >= 40), 'one that passes it gives them all more')
const grown = await tops()
sim.alter = () => {}
await pause(4500)
check((await tops()) === grown, 'and they keep it once it has gone by')

// what the readings go by.
sim.generation = 2
const stale = observed(null)
sim.generation = 1
await announce()
await until('the counts', async () => (await counts(cell(s, 'fortyfive'))) !== '')
sim.alter = (answer) => answer.environments.forEach((e) => (e.generation = 2))
check(await soon(async () => (await counts(cell(s, 'fortyfive'))) === '' && /At most [1-9]/.test(await traceOf(cell(s, 'fortyfive')))), 'a newest sample from another report than the live one is drawn, and counted as nothing current')
must(stale.environments.length === 24, 'the made-up answers are whole')
sim.alter = () => {}
check(await soon(async () => (await counts(cell(s, 'fortyfive'))) !== ''), 'until the two agree')
sim.status = 500
check((await soon(async () => /Activity unavailable/.test(await counts(team(s))))) && (await counts(cell(s, 'fortyfive'))) === '' && /Live/.test(await cell(s, 'fortyfive').innerText()) && (await s.getByRole('button', { name: 'Add an environment' }).isEnabled()), 'a read that fails marks the activity unavailable, and touches nothing else')
const scale = () => team(s).locator('.trace-scale span').allInnerTexts()
await team(s).locator('.trace').first().hover()
const kept = [await team(s).locator('.trace-pointed').innerText(), ...(await scale())]
check(kept.join() === '2m 30s before last known,5m before,4m,3m,2m,1m,last known', `its trace is timed from the last reading, under the pointer and along the scale (${kept.join(', ')})`)
sim.status = 200
check(await soon(async () => (await counts(cell(s, 'fortyfive'))) !== '' && !/unavailable/.test(await counts(team(s)))), 'and the next makes it good')
check(/ ago$/.test(await team(s).locator('.trace-pointed').innerText()) && (await scale()).join() === '5m ago,4m,3m,2m,1m,now', 'timed from now again')
sim.run = 'another'
await announce()
await pause(2500)
check((await counts(cell(s, 'fortyfive'))) === '' && /Nothing observed/.test(await traceOf(cell(s, 'fortyfive'))), 'another run of central’s is not this page’s')
sim.run = undefined
await cell(s, 'fortyfive').click()
must(await soon(async () => (await names(s)).length === 5), 'a made-up machine’s page names its five')
await whole(s, 'simulated-machine')
// states is what each conversation named there is doing now, in words.
const states = () => lanes(s).locator('.lane-state').allInnerTexts()
sim.state = 'stopping'
await s.reload()
check(await soon(async () => (await states()).length === 5 && (await states()).includes('No activity')), 'one with nothing observed now, its work stopping, says No activity')
check(!/\bidle\b/i.test((await states()).join(' ')), `and none is said to be idle (${(await states()).join(', ')})`)
sim.state = 'unsupervised'
await s.reload()
check(await soon(async () => (await states())[0] === 'Unsupervised'), 'one that mega lost track of is Unsupervised, never No activity')
check(before <= seen.reads().length, 'the first tab goes on meanwhile')
sim.state = undefined

// how long everything has been up, on a machine's page: its link, its mega and
// its Ranger, in that order.
const environment = s.getByRole('region', { name: 'Environment', exact: true })
const detailed = () => said(s.locator('.machine-page'))
const shows = async (read, want) => (await soon(async () => JSON.stringify(await read()) === JSON.stringify(want))) || t.say(`shown: ${JSON.stringify(await read())}`)
const ranger = environment.locator('[data-ranger-build]')
await ranger.waitFor()
check(await shows(detailed, ['', '', '']), 'a central and a machine that give no uptime have nothing said of one')
Object.assign(up, { central: 4 * day + 7 * 60 * minute, mega: 3 * day + 6 * 60 * minute, link: 12000, start: 40000 })
version.start = 40000
await s.reload()
check(await shows(detailed, ['link up 12s', 'mega up 3d 6h', 'Ranger up 3d 5h']), 'a machine’s page says how long its link, its mega and its Ranger have been up')
// the controls, held still while the readings come, grow and go, at a
// narrow width too.
const controls = async () => {
  const places = {}
  for (const name of ['Shut down fortyfive when every agent there is idle', 'Revoke the enrollment of fortyfive', 'Restart Ranger on fortyfive']) {
    const box = await environment.getByRole('button', { name, exact: true }).boundingBox()
    places[name] = [Math.round(box.x), Math.round(box.y)]
  }
  return JSON.stringify(places)
}
const readings = {
  short: { mega: 9000, link: 8000, start: 1000 },
  long: { mega: 364 * day + 23 * 60 * minute + 59 * minute, link: 364 * day + 23 * 60 * minute, start: 2000 },
  'under a day': { mega: day - 1000, link: day - minute, start: 1000 },
  missing: { mega: undefined, link: undefined, start: undefined },
}
const worded = {
  short: ['link up 8s', 'mega up 9s', 'Ranger up 8s'],
  long: ['link up 364d 23h', 'mega up 364d 23h', 'Ranger up 364d 23h'],
  'under a day': ['link up 23h 59m', 'mega up 23h 59m', 'Ranger up 23h 59m'],
  missing: ['', '', ''],
}
const pane = s.locator('.main')
for (const width of [1440, 700, 420, 340]) {
  await s.setViewportSize({ width, height: 900 })
  if (width === 420) await s.keyboard.press('Control+Quote')
  const places = {}
  for (const [name, reading] of Object.entries(readings)) {
    Object.assign(up, reading)
    version.start = reading.start
    // the version is read again only as the page is.
    await s.reload()
    await ranger.waitFor()
    must(await shows(detailed, worded[name]), `at ${width} the readings are ${name}`)
    await pane.evaluate((el) => el.scrollTo(0, 0))
    places[name] = await controls()
    if (width === 420 && name === 'long') {
      await environment.getByRole('button', { name: 'Restart Ranger on fortyfive' }).scrollIntoViewIfNeeded()
      await t.shot(s, 'uptime-machine-narrow')
      await pane.evaluate((el) => el.scrollTo(0, 0))
      sim.status = 500
      must(await shows(detailed, ['', '']), 'a failed read takes the readings away')
      places.unavailable = await controls()
      sim.status = 200
      must(await shows(detailed, worded[name]), 'and the next brings them back')
    }
  }
  check(new Set(Object.values(places)).size === 1 && (await pane.evaluate((el) => el.scrollWidth <= el.clientWidth)), `at ${width} Shut down, Revoke and Restart Ranger stay put through all of them (${[...new Set(Object.values(places))].join(' | ')})`)
}

await s.setViewportSize({ width: 1440, height: 900 })
await s.keyboard.press('Control+Quote')

// one Ranger replaced by another of the same build. its age waits until the
// version and the activity speak of the same launch, whichever comes first.
const read = (n) => soon(() => version.reads >= n)
Object.assign(up, { mega: 50 * minute, link: 50 * minute, start: 5 * minute })
version.start = up.start
await s.reload()
must(await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 45m']), 'a Ranger up 45 minutes')
{
  const restart = environment.getByRole('button', { name: 'Restart Ranger on fortyfive', exact: true })
  let answer = null
  await s.route('**/ranger/restart', (route) => (answer = route))
  await restart.click()
  await until('the restart to be out', () => answer !== null)
  check(await shows(detailed, ['link up 50m', 'mega up 50m', '']), 'has no age while a restart is out')
  version.start = 50 * minute - 3000
  const reads = version.reads
  await answer.fulfill({ json: { state: 'running', build: version.ranger.build } })
  must((await read(reads + 1)) && (await soon(() => restart.isEnabled())), 'the restart is answered, and the version read')
  await pause(2500)
  check(await shows(detailed, ['link up 50m', 'mega up 50m', '']), 'the replacement never has the old one’s, though its build is the same')
  up.start = version.start
  check((await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 3s'])) && (await ranger.innerText()) === version.ranger.build, 'and has its own once the activity knows of it')
  await s.unroute('**/ranger/restart')
}
{
  // replaced from another tab: the activity hears of it, and this version is
  // read again only as the page is.
  const reads = version.reads
  up.start = 50 * minute - 1000
  version.start = up.start
  check(await shows(detailed, ['link up 50m', 'mega up 50m', '']), 'one replaced from elsewhere has no age here')
  await pause(2500)
  check(version.reads === reads, 'and nothing is asked for it')
  await s.reload()
  check(await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 1s']), 'until the page is opened again')
}
{
  up.start = version.start = up.mega + 1000
  await s.reload()
  await ranger.waitFor()
  check(await shows(detailed, ['link up 50m', 'mega up 50m', '']), 'and an age that would be negative is not shown')
}

// a page left open while its Ranger waits for the first list of projects.
const running = version.ranger
const idle = { state: 'idle' }
const row = environment.locator('dd[data-ranger]')
const waits = 'Starts when a project is registered.'
const opened = async () => {
  Object.assign(version, { ranger: idle, start: undefined, reads: 0 })
  up.start = undefined
  await s.reload()
  must((await soon(async () => (await row.innerText()) === waits)) && version.reads === 1 && (await shows(detailed, ['link up 50m', 'mega up 50m'])), 'a page opens on an idle Ranger')
}
await opened()
Object.assign(version, { ranger: running, start: 50 * minute - 7000 })
up.start = version.start
check((await soon(async () => (await ranger.count()) === 1 && (await ranger.innerText()) === running.build)) && (await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 7s'])), 'once it runs, the page shows its build and age by itself')
await pause(4500)
check(version.reads === 2, `with one more read (${version.reads})`)
await opened()
up.start = 50 * minute - 7000
must(await read(2), 'one that the version goes on calling idle is asked for again')
sim.alter = (answer) => answer.environments.forEach((e) => (e.generation = 2))
must(await shows(detailed, ['']), 'a gap comes')
sim.alter = () => {}
must(await shows(detailed, ['link up 50m', 'mega up 50m']), 'and goes')
await pause(4500)
check(version.reads === 2 && (await row.innerText()) === waits, `once, however many polls and gaps follow (${version.reads})`)
up.start += 1000
Object.assign(version, { ranger: running, start: up.start })
check((await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 6s'])) && version.reads === 3, 'and once more for another launch')
{
  // the idle answer comes only after the activity shows the launch.
  Object.assign(version, { ranger: idle, start: undefined, reads: 0 })
  let letVersion
  version.gate = new Promise((r) => (letVersion = r))
  up.start = 50 * minute - 7000
  await s.reload()
  must((await read(1)) && (await shows(detailed, ['link up 50m', 'mega up 50m'])), 'the activity shows a Ranger running, the version still to answer')
  version.gate = null
  Object.assign(version, { ranger: running, start: up.start })
  letVersion()
  check((await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 7s'])) && version.reads === 2, 'its late idle answer is read once more too')
}
{
  await opened()
  await s.route('**/api/environments/*/version', (route) => (version.reads++, route.fulfill({ status: 502, json: { code: 'not_live', message: 'the machine did not answer' } })))
  up.start = 50 * minute - 7000
  const again = environment.getByRole('button', { name: 'Read the version on fortyfive again', exact: true })
  must(await soon(() => again.isVisible()), 'the one more read fails')
  await pause(4500)
  check(version.reads === 2 && (await row.innerText()) === waits, `and is not made again by itself (${version.reads})`)
  await s.unroute('**/api/environments/*/version')
  await answerVersions()
  Object.assign(version, { ranger: running, start: up.start })
  await again.click()
  check(await shows(detailed, ['link up 50m', 'mega up 50m', 'Ranger up 7s']), 'Try again shows the Ranger that runs')
}

// the grid: central's once, and each machine's mega and link.
sim.count = 5
Object.assign(up, { central: 4 * day + 7 * 60 * minute, mega: 3 * day + 6 * 60 * minute, link: 12000 })
await go(s, '#/environments')
await announce()
const onGrid = () => said(s.locator('.central-page')).then((all) => all.slice(0, 5))
const shown = ['central up 4d 7h', 'mega up 3d 6h', 'link up 12s', 'mega up 3d 6h', 'link up 12s']
check(await shows(onGrid, shown), 'the grid says how long central has been up, and each machine’s mega and link')
await t.shot(s, 'uptime-grid')
check((await s.locator('[role=status] .uptime, [role=alert] .uptime, [aria-live] .uptime').count()) === 0, 'none of it where it would be read out each time')
for (const width of [1440, 420]) {
  await s.setViewportSize({ width, height: 900 })
  if (width === 420) await s.keyboard.press('Control+Quote')
  const places = async () => {
    await pane.evaluate((el) => el.scrollTo(0, 0))
    const boxes = [await s.getByRole('button', { name: 'Sign out' }).boundingBox(), await s.getByRole('button', { name: 'Add an environment' }).boundingBox()]
    return boxes.map(({ x, y }) => `${Math.round(x)},${Math.round(y)}`).join(' ')
  }
  must(await shows(onGrid, shown), `at ${width} the grid has its readings`)
  const before = await places()
  if (width === 420) await t.shot(s, 'uptime-grid-narrow')
  sim.status = 500
  check(await soon(async () => (await said(s.locator('.central-page'))).every((text) => text === '')), `at ${width} a failed read takes them all away`)
  const without = await places()
  sim.status = 200
  check((await shows(onGrid, shown)) && without === before && (await places()) === before, `and the next brings them back, with the controls where they were (${before} | ${without})`)
}
await s.keyboard.press('Control+Quote')
await s.setViewportSize({ width: 1440, height: 900 })
up.mega = undefined
check(await shows(onGrid, ['central up 4d 7h', '', 'link up 12s', '', 'link up 12s']), 'a machine on an older mega has its link’s alone')
up.mega = 14000
sim.alter = (answer) => answer.environments.forEach((e) => (e.generation = 2))
check(await shows(() => said(s.locator('.central-page')), ['central up 4d 7h', '', '', '', '', '']), 'over a gap central’s stays, and no machine has any')
sim.alter = () => {}
check(await shows(onGrid, ['central up 4d 7h', 'mega up 14s', 'link up 12s', 'mega up 14s', 'link up 12s']), 'and they come back after it')
sim.run = 'another'
check(await soon(async () => (await announce(), await pause(2500), (await said(s.locator('.central-page'))).every((text) => text === ''))), 'another run of central’s has none here')
sim.run = undefined

for (const name of Object.keys(machines)) await machines[name].stop()
await under.stop()
await t.done()
