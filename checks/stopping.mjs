// browser check: one machine shut down from central's page, against the
// fakes.
//
//   make checks SUITE=stopping
//
// central, its front end and the two machines are lib/central.mjs's and
// lib/front.mjs's, as in commands. fortyfive holds two projects, inside, in
// central's workspace hq, and outside, in none; twentytwo holds other, in hq
// too. the tab is on hq. a reply to the shutdown is held, lost or let through
// in the page's routing, where a step needs the moment it comes.
//
// README.md says what it checks. it saves shots/{armed,armed-grid,idle,refused,unknown,
// asking,shut-down}.png.
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('stopping')
const { check, must } = t
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
const proxy = await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })

const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// notifications are recorded, not shown: the page sees a granted permission.
const notes = () => {
  window.__notes = []
  class Recorded {
    static permission = 'granted'
    static requestPermission() {
      return Promise.resolve('granted')
    }
    constructor(title, options) {
      window.__notes.push({ title, body: options?.body })
    }
  }
  window.Notification = Recorded
}

// the operator's tab, and the view each request carries.
const a = await t.page({ fixtureTLS: true, init: notes })
const sent = []
a.on('request', (r) => sent.push({ method: r.method(), path: new URL(r.url()).pathname, view: r.headers()['mega-generation'], body: r.postData() }))
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'an empty central opens on its machines’ page')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => {
  const r = await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })
  return r.status() === 204 ? null : r.json()
}
const combined = () => ask('GET', '/api/state')

const machines = { fortyfive: under.machine('fortyfive', at(3)), twentytwo: under.machine('twentytwo', at(4)) }
const { fortyfive, twentytwo } = machines
const local = async (name, method, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const project = {}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await ask('POST', '/api/environments', { name })
  const enrolled = m.enroll(`mega enroll localhost:${at(1)}`, token)
  must(enrolled.status === 0, `${name} enrolls${enrolled.status ? `: ${enrolled.stdout}${enrolled.stderr}` : ''}`)
  await m.start()
}
for (const [name, where] of [['inside', 'fortyfive'], ['outside', 'fortyfive'], ['other', 'twentytwo']]) {
  project[name] = (await local(where, 'POST', '/api/projects', { name, checkout: t.checkout(name) })).id
}
const standing = async (name) => {
  const c = await combined()
  const e = c.environments.find((x) => x.name === name)
  return { live: e?.live === true, view: `${c.run}.${e?.generation}`, e }
}
must(await soon(async () => (await standing('fortyfive')).live && (await standing('twentytwo')).live, 30000), 'both machines are live')
const env = Object.fromEntries((await combined()).environments.map((e) => [e.name, e.id]))
const q = (name, id) => `${env[name]}.${id}`
const conv = async (name, id) => (await local(name, 'GET', '/api/state')).conversations.find((c) => c.id === id)
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c.state === 'running' && !c.turn_active && c.last_seq > 2)(await conv(name, id)))
const launch = async (name, where, prompt, title) => (await local(name, 'POST', `/api/projects/${project[where]}/conversations`, { harness: 'claude', prompt, name: title })).id
const c = {
  asker: await launch('fortyfive', 'inside', 'ask', 'asker'),
  idle: await launch('fortyfive', 'inside', 'echo\nready on fortyfive', 'resting'),
  worker: await launch('fortyfive', 'outside', 'tool 600000', 'worker'),
  theirs: await launch('twentytwo', 'other', 'ask', 'theirs'),
  chat: await launch('twentytwo', 'other', 'echo\nready on twentytwo', 'chat'),
}
await rest('fortyfive', c.idle)
await rest('twentytwo', c.chat)
await until('the requests to wait and the work to run', async () => (await conv('fortyfive', c.asker)).pending.length === 1 && (await conv('twentytwo', c.theirs)).pending.length === 1 && (await conv('fortyfive', c.worker)).turn_active)
const hq = await ask('POST', '/api/workspaces', { name: 'hq' })
for (const [name, where] of [['inside', 'fortyfive'], ['other', 'twentytwo']]) await ask('PUT', `/api/workspaces/${hq.id}/projects/${q(where, project[name])}`)
must(await soon(async () => (await combined()).workspaces.find((w) => w.id === hq.id)?.members.length === 2), 'hq holds inside, on fortyfive, and other, on twentytwo')

const go = (hash) => a.evaluate((h) => (window.location.hash = h), hash)
// a machine on the grid, and its own page, which holds its controls.
const cellOf = (name) => a.getByRole('list', { name: 'Environments' }).getByRole('link', { name, exact: true })
const open = async (name) => {
  await go(`#/environments/${env[name]}`)
  await a.getByRole('heading', { level: 1, name, exact: true }).waitFor()
}
const gateOf = (name) => a.getByRole('status', { name: `Shutdown of ${name}` })
// how it stands, on whichever of the two is shown.
const standingOf = (name) => a.locator('.machine, .machine-page').filter({ hasText: name }).locator('.environment-standing').first()
const armOn = (name) => a.getByRole('button', { name: `Shut down ${name} when every agent there is idle` })
const nowOn = (name) => a.getByRole('button', { name: `Shut down ${name} now` })
const cancelOn = (name) => a.getByRole('button', { name: `Cancel the shutdown of ${name}` })
const held = 'Waiting to shut down fortyfive once every agent there is idle; cancel the shutdown to start new work there'
const newConversation = a.locator('.project-actions button').filter({ hasText: 'New conversation' })
const sendButton = a.locator('.control-bar button[type=submit]')
const box = a.getByLabel('Reply', { exact: true })
const of = (method, tail) => sent.filter((r) => r.method === method && r.path.endsWith(tail))
const notesOf = () => a.evaluate(() => window.__notes)
const offline = (name) => soon(async () => (await standingOf(name).innerText()) === 'Offline', 60000)
const live = (name) => soon(async () => (await standingOf(name).innerText()) === 'Live', 60000)
// holdStates holds the page's state reads from now, each sent on only once
// released, so what the page shows meanwhile is what it already had. with
// failFirst the first is failed instead, as a read that never reached
// central, and those after it are held.
const holdStates = async ({ failFirst = false } = {}) => {
  let free = null
  const freed = new Promise((r) => (free = r))
  let failed = 0
  let held = 0
  let pending = 0
  const handler = async (route) => {
    if (failFirst && failed === 0) {
      failed++
      await route.abort()
      return
    }
    held++
    pending++
    await freed
    await route.continue()
    pending--
  }
  await a.route('**/api/state', handler)
  return {
    held: () => held,
    failed: () => failed,
    release: async () => {
      free()
      await until('the held reads to go on', async () => pending === 0)
      await a.unroute('**/api/state', handler)
    },
  }
}

await a.goto(`${origin}/?workspace=${hq.id}#/environments`)
must((await live('fortyfive')) && (await live('twentytwo')), 'the tab, on hq, shows both machines live')
await open('twentytwo')
const theirs = await armOn('twentytwo').isEnabled()
await open('fortyfive')
check(theirs && (await armOn('fortyfive').isEnabled()) && (await armOn('twentytwo').count()) === 0, 'each machine’s page offers its own shutdown, named for it')

// armed from central: the gate names what it waits for in hq, counts what
// waits outside it on fortyfive alone, and holds new work there.
await armOn('fortyfive').click()
must(await soon(() => gateOf('fortyfive').isVisible()), 'arming shows fortyfive’s gate on its page')
const armed = of('POST', `/api/environments/${env.fortyfive}/shutdown/arm`)
check(armed.length === 1 && armed[0].view === (await standing('fortyfive')).view, `arming went to fortyfive with its view (${armed[0]?.view})`)
const head = await gateOf('fortyfive').locator('strong').first().innerText()
check(head === 'Waiting to shut down fortyfive: 1 request for you to answer · 1 turn in flight', `it counts what fortyfive waits for, and nothing of twentytwo's: "${head}"`)
const lines = await gateOf('fortyfive').locator('ul.gate-blockers li').allInnerTexts()
check(lines.length === 2 && lines[0].startsWith('asker') && lines[0].includes('a request for you to answer') && lines[1] === 'and 1 more in other workspaces', `it names asker, in hq, and counts worker, outside it: ${JSON.stringify(lines)}`)
await t.shot(a, 'armed')
await go('#/environments')
check(await soon(async () => (await cellOf('fortyfive').locator('.machine-gate').innerText()) === head), 'the page left, the grid says the same of fortyfive, by count alone')
check((await cellOf('twentytwo').locator('.machine-gate').count()) === 0, 'and nothing of twentytwo')
await t.shot(a, 'armed-grid')
await open('twentytwo')
check((await gateOf('twentytwo').count()) === 0 && (await armOn('twentytwo').isEnabled()), 'twentytwo is not held, and still offers its own')
await go('#/environments')
await cellOf('fortyfive').click()
check(await soon(async () => (await gateOf('fortyfive').locator('strong').first().innerText()) === head && (await cancelOn('fortyfive').isEnabled())), 'and its place on the grid opens fortyfive’s page on the same shutdown')
const lp = await t.page()
await lp.goto(fortyfive.url)
const banner = lp.locator('section.gate-banner[aria-label=Shutdown]')
check(await soon(() => banner.isVisible()), 'fortyfive’s own page shows the gate armed from central')

await go(`#/c/${q('fortyfive', c.idle)}`)
check(await soon(async () => (await sendButton.getAttribute('aria-label')) === held && (await sendButton.isDisabled())), 'Send on fortyfive waits, with the machine named in why')
await box.fill('echo\nheld by the keyboard')
await a.keyboard.press('Control+Enter')
await new Promise((r) => setTimeout(r, 1000))
const keyed = (await local('fortyfive', 'GET', `/api/conversations/${c.idle}/events?turns=200`)).events.filter((e) => e.kind === 'user' && e.text === 'echo\nheld by the keyboard').length
check(of('POST', `/api/conversations/${q('fortyfive', c.idle)}/prompt`).length === 0 && keyed === 0 && (await box.inputValue()) === 'echo\nheld by the keyboard', 'and so does Ctrl+Enter: nothing is sent, and the draft stays')
await box.fill('')
await go(`#/p/${q('fortyfive', project.inside)}`)
check(await soon(async () => (await newConversation.getAttribute('aria-label')) === held && (await newConversation.isDisabled())), 'and New conversation on its project in hq')
await go(`#/p/${q('twentytwo', project.other)}`)
check(await soon(async () => (await newConversation.getAttribute('aria-label')) === 'New conversation' && (await newConversation.isEnabled())), 'twentytwo’s project offers New conversation')
await go(`#/c/${q('twentytwo', c.chat)}`)
await box.waitFor()
await box.fill('echo\ntwentytwo works on')
await a.keyboard.press('Control+Enter')
check(await soon(() => a.locator('.message.assistant').getByText('twentytwo works on').isVisible()), 'and a prompt to twentytwo is answered')
const all = await t.page({ beside: a, init: notes })
await all.goto(`${origin}/#/p/${q('fortyfive', project.outside)}`)
const elsewhere = all.locator('.project-actions button').filter({ hasText: 'New conversation' })
check(await soon(async () => (await elsewhere.getAttribute('aria-label')) === held && (await elsewhere.isDisabled())), 'fortyfive’s project outside hq waits too, in a tab on all projects')

// the one gate from either page.
await open('fortyfive')
await banner.getByRole('button', { name: 'Cancel the shutdown' }).click()
check(await soon(async () => (await gateOf('fortyfive').count()) === 0 && (await armOn('fortyfive').isEnabled())), 'cancelled on fortyfive’s own page, central’s shows it gone')
check(await soon(async () => (await elsewhere.getAttribute('aria-label')) === 'New conversation'), 'and new work is offered there again')
await lp.getByRole('button', { name: 'Shut down when every agent is idle' }).first().click()
check(await soon(() => gateOf('fortyfive').isVisible()), 'armed on fortyfive’s own page, central’s shows it')
await cancelOn('fortyfive').click()
check(await soon(async () => (await banner.count()) === 0 && (await gateOf('fortyfive').count()) === 0), 'cancelled from central, fortyfive’s own page shows it gone')

// armed again and brought to idle on the machine: nothing is done for it.
await armOn('fortyfive').click()
await gateOf('fortyfive').waitFor()
check((await notesOf()).length === 0, 'nothing is announced while fortyfive waits')
for (const id of [c.asker, c.worker]) await local('fortyfive', 'POST', `/api/conversations/${id}/interrupt`)
check(await soon(async () => (await gateOf('fortyfive').locator('strong').first().innerText()) === 'Every agent on fortyfive is idle' && (await nowOn('fortyfive').isEnabled())), 'at idle the gate says so and offers Shut down, named for fortyfive')
const announced = await notesOf()
check(announced.length === 1 && announced[0].title === 'mega · fortyfive' && announced[0].body.startsWith('Every agent on fortyfive is idle'), `once, by name: ${JSON.stringify(announced)}`)
// cancelled and armed again between two of the page's reads: another arming,
// announced again.
const firstArming = (await standing('fortyfive')).e.shutdown.armed_at
const quiet = await holdStates()
await local('fortyfive', 'POST', '/api/shutdown/cancel')
await local('fortyfive', 'POST', '/api/shutdown/arm')
must(await soon(async () => ((e) => e.shutdown.armed && e.shutdown.idle && e.shutdown.armed_at !== firstArming)((await standing('fortyfive')).e)), 'fortyfive is cancelled and armed again on the machine, the page’s reads held')
await quiet.release()
check(await soon(async () => (await notesOf()).length === 2), `the new arming, idle in the page's next read as the last was, is announced again (${(await notesOf()).length})`)
check(!(await a.title()).includes('shut down'), `the tab's title says nothing of it (${await a.title()})`)
await t.shot(a, 'idle')

// a confirmation of a gate since cancelled and armed again on the machine is
// refused there, and nothing stops.
const shutdownPath = `**/api/environments/${env.fortyfive}/shutdown`
let reached = null
const arrived = new Promise((r) => (reached = r))
await a.route(shutdownPath, (route) => reached(route))
const confirmedAt = (await standing('fortyfive')).e.shutdown.armed_at
await nowOn('fortyfive').click()
const holding = await arrived
await local('fortyfive', 'POST', '/api/shutdown/cancel')
await local('fortyfive', 'POST', '/api/shutdown/arm')
must(await soon(async () => ((s) => s.e.shutdown.armed && s.e.shutdown.armed_at !== confirmedAt)(await standing('fortyfive'))), 'meanwhile fortyfive’s gate is cancelled and armed again on the machine')
await holding.continue()
await a.unroute(shutdownPath)
const confirming = of('POST', `/api/environments/${env.fortyfive}/shutdown`)
check(confirming.length === 1 && JSON.parse(confirming[0].body).armed_at === confirmedAt && confirming[0].view !== undefined, 'the shutdown named the gate it was confirmed under, with the view')
check(await soon(() => a.getByRole('alert').getByText(/^Asking to shut down fortyfive failed: .*armed again/).isVisible()), 'fortyfive refuses it, and the page says so')
check(await soon(async () => (await live('fortyfive')) && (await nowOn('fortyfive').isEnabled())), 'fortyfive is live again, its new gate idle and on offer')
check((await local('fortyfive', 'GET', '/api/state')).shutdown.armed, 'and is still running, its gate armed')
await t.shot(a, 'refused')

// a success other than central's 200 is no confirmation: not known, until a
// state read sent after it, and applied, finds fortyfive live.
const noted = (await notesOf()).length
const blind = await holdStates({ failFirst: true })
await a.route(shutdownPath, (route) => route.fulfill({ status: 204 }))
await nowOn('fortyfive').click()
check(await soon(() => gateOf('fortyfive').getByText(/Whether it happened is not known: what came back was not its answer\./).isVisible()), 'a 204 in place of central’s 200 is not known')
await a.unroute(shutdownPath)
check((await soon(() => blind.failed() === 1 && blind.held() > 0)) && (await gateOf('fortyfive').getByText(/is not known/).isVisible()), 'and stays so when the read asked after it fails, and while the next is held')
await blind.release()
check(await soon(async () => (await nowOn('fortyfive').isEnabled()) && (await gateOf('fortyfive').getByText(/is not known/).count()) === 0), 'once a read lands with fortyfive live, it goes, and Shut down is offered again')
check((await notesOf()).length === noted, `the same arming back is not announced again (${noted}, then ${(await notesOf()).length})`)

// the answer lost on its way to the page, after central had it: not known,
// and the hold stays until fortyfive is back.
await a.route(shutdownPath, async (route) => {
  await route.fetch()
  await route.abort()
})
await nowOn('fortyfive').click()
check(await soon(() => gateOf('fortyfive').getByText(/^A shutdown of fortyfive was asked for from this page at .*Whether it happened is not known: the connection to the page was lost before the answer came\./).isVisible(), 60000), 'a lost answer is shown as not known, naming fortyfive')
await a.unroute(shutdownPath)
check((await fortyfive.ended()) === 0, 'fortyfive did stop, with status 0')
check(await offline('fortyfive'), 'and is offline')
await t.shot(a, 'unknown')
await go(`#/p/${q('fortyfive', project.inside)}`)
check(await soon(async () => /^A shutdown of fortyfive was asked for from this page and whether it happened is not known/.test(await newConversation.getAttribute('aria-label'))), 'new work on it waits, saying so')
await fortyfive.start()
await open('fortyfive')
check((await live('fortyfive')) && (await soon(async () => (await gateOf('fortyfive').count()) === 0 && (await armOn('fortyfive').isEnabled()))), 'started again, fortyfive is live, the note gone and its gate unarmed')
const back = await combined()
check(back.workspaces.find((w) => w.id === hq.id).members.some((m) => m.project_id === q('fortyfive', project.inside)) && back.projects.some((p) => p.id === q('fortyfive', project.inside)), 'inside is in hq still')

// confirmed: fortyfive is offline before central's answer reaches the page,
// which says it was shut down once it does. twentytwo works on meanwhile.
let release = null
const released = new Promise((r) => (release = r))
let fetched = false
await a.route(shutdownPath, async (route) => {
  const response = await route.fetch()
  fetched = true
  await released
  await route.fulfill({ response })
})
await armOn('fortyfive').click()
check(await soon(() => nowOn('fortyfive').isEnabled()), 'armed again, fortyfive is idle at once')
await nowOn('fortyfive').click()
must(await soon(() => fetched, 60000), 'central answered the shutdown, its answer held from the page')
check((await fortyfive.ended()) === 0, 'fortyfive stopped, with status 0')
check((await offline('fortyfive')) && (await gateOf('fortyfive').getByText(/^A shutdown of fortyfive was asked for from this page at \d{1,2}:\d{2}[^,]*, waiting for central's answer\./).isVisible()), 'the page shows it offline, and its shutdown still asked')
await t.shot(a, 'asking')
await go('#/environments')
check((await cellOf('fortyfive').locator('.machine-gate').innerText()) === `A shutdown of fortyfive was asked for from this page, waiting for central's answer`, 'and the grid says no more than that')
await go(`#/c/${q('twentytwo', c.chat)}`)
await box.waitFor()
await box.fill('echo\ntwentytwo meanwhile')
await a.keyboard.press('Control+Enter')
check(await soon(() => a.locator('.message.assistant').getByText('twentytwo meanwhile').isVisible()), 'twentytwo answers through central meanwhile')
await open('fortyfive')
release()
check(await soon(() => gateOf('fortyfive').getByText(/^fortyfive was shut down from this page\. It comes back/).isVisible()), 'central’s answer, coming after the offline report, is taken: fortyfive was shut down')
await a.unroute(shutdownPath)
const gone = (await standing('fortyfive')).e
check(!gone.connected && !gone.live && !gone.stopping, 'central has fortyfive offline, no longer stopping')
await t.shot(a, 'shut-down')

// central restarted while fortyfive is down: twentytwo works on its own page,
// and fortyfive comes back where it was.
await under.stop()
const own = await t.page()
await own.goto(`${twentytwo.url}/#/c/${c.chat}`)
const ownBox = own.getByLabel('Reply', { exact: true })
await ownBox.waitFor()
await ownBox.fill('echo\ntwentytwo on its own')
await own.keyboard.press('Control+Enter')
check(await soon(() => own.locator('.message.assistant').getByText('twentytwo on its own').isVisible()), 'with central stopped, twentytwo works on its own page')
await go('#/environments')
check((await cellOf('fortyfive').locator('.machine-gate').innerText()) === 'fortyfive was shut down from this page', 'the grid still says fortyfive was shut down')
await under.start()
await fortyfive.start()
check((await live('fortyfive')) && (await live('twentytwo')), 'central and fortyfive started again, both are live')
check(await soon(async () => (await cellOf('fortyfive').locator('.machine-gate').count()) === 0), 'and the grid’s note of it is gone')
await open('fortyfive')
check(await soon(async () => (await gateOf('fortyfive').count()) === 0), 'the note that fortyfive was shut down is gone')
await go(`#/p/${q('fortyfive', project.inside)}`)
check(await soon(async () => (await newConversation.getAttribute('aria-label')) === 'New conversation' && (await a.locator('nav.sidebar').getByText('inside').first().isVisible())), 'inside is in hq, on the tab, and new work is offered on it')

// back before central's answer reaches the page: the answer is taken, and
// nothing is held for it.
let late = null
const lateHeld = new Promise((r) => (late = r))
let answered = false
let delivered = false
await a.route(shutdownPath, async (route) => {
  const response = await route.fetch()
  answered = true
  await lateHeld
  await route.fulfill({ response })
  delivered = true
})
await open('fortyfive')
await armOn('fortyfive').click()
check(await soon(() => nowOn('fortyfive').isEnabled()), 'armed once more, fortyfive is idle')
await nowOn('fortyfive').click()
must(await soon(() => answered, 60000), 'central answered, its answer held from the page')
check((await fortyfive.ended()) === 0, 'fortyfive stopped')
await fortyfive.start()
check((await live('fortyfive')) && (await soon(async () => (await standing('fortyfive')).live)), 'and is live again before the answer reaches the page')
// the page's reads are held from here, so what it shows once the answer
// lands is that answer weighed against the machine as it already stands.
check(await soon(async () => (await gateOf('fortyfive').getByText(/waiting for central's answer/).isVisible()) && (await armOn('fortyfive').isDisabled())), 'the page shows fortyfive live, its shutdown still asked')
const still = await holdStates()
late()
must(await soon(() => delivered), 'central’s answer reaches the page')
check(await soon(async () => (await gateOf('fortyfive').count()) === 0 && (await armOn('fortyfive').isEnabled()), 1000), 'once it does, with no state read since, its page shows no shutdown, its gate unarmed')
await still.release()
await a.unroute(shutdownPath)
check(of('POST', `/api/environments/${env.fortyfive}/shutdown`).length === 5, 'each shutdown was asked once')
await go(`#/p/${q('fortyfive', project.inside)}`)
check(await soon(async () => (await newConversation.getAttribute('aria-label')) === 'New conversation'), 'and new work on fortyfive is offered')

await fortyfive.stop()
await twentytwo.stop()
await under.stop()
proxy.close()
await t.done()
