// browser check: the Ranger each mega runs, in its version dialog.
//
//   make checks SUITE=ranger
//
// the suite's own mega, and two machines enrolled at a central of the
// suite's own (lib/central.mjs, lib/front.mjs), each enable Ranger with a
// fake of their own (lib/ranger.mjs), which announces the build it was
// installed with. installing another build replaces the file, as the
// operator's installing one does.
//
// README.md says what it checks. it saves shots/{ranger-idle,ranger-running,
// ranger-running-dark,ranger-failed,ranger-unread,ranger-unknown,
// environment-ranger,environment-ranger-dark,environment-ranger-restarted}.png.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'
import { alive, installRanger, rangerPid } from './lib/ranger.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('ranger', { ranger: true })
const { check, must } = t
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}
const pauseFor = (ms) => new Promise((r) => setTimeout(r, ms))
const titled = (page, title) => page.locator('dialog[open]').filter({ has: page.locator('.dialog-head h2').getByText(title, { exact: true }) })
const rangerOf = async () => (await t.api('GET', '/api/version')).body.ranger

// the suite's own mega, on its own page.
const local = join(t.dir, 'ranger/bin/ranger')
const p = await t.page()
const restarts = []
p.on('request', (r) => {
  if (r.url().endsWith('/api/ranger/restart') || r.url().endsWith('/api/ranger/start')) restarts.push(new URL(r.url()).pathname)
})
await p.goto(t.url)
const about = titled(p, 'This mega')
const row = about.locator('dd[data-ranger]')
// the dialog shows the page's own version read until its read as it opens
// lands, so a step reads the row only after that.
const openAbout = async () => {
  const read = p.waitForResponse((r) => new URL(r.url()).pathname === '/api/version')
  await p.locator('.side-foot .version-label, nav.rail .rail-version').first().click()
  await about.waitFor()
  await read
}
const closeAbout = async () => {
  await about.getByRole('button', { name: 'Close' }).click()
  await about.waitFor({ state: 'detached' })
}
const rowSays = async () => ((await row.textContent()) ?? '').trim()

// enabled, with no project: nothing runs, and the row says when it will.
check((await rangerOf())?.state === 'idle' && rangerPid(local) === null, 'an enabled mega with no project runs no Ranger, and says it is idle')
installRanger(local, 'v0.1.x [build A]')
await openAbout()
check(
  (await rowSays()) === 'Starts when a project is registered.' && (await row.getByRole('button').count()) === 0,
  `This mega’s Ranger row waits for a project, with nothing to press: "${await rowSays()}"`,
)
await t.shot(p, 'ranger-idle')
await closeAbout()

// the first project starts it, with a config of mega's own.
const alpha = await t.register('alpha', t.checkout('alpha'))
must(await soon(async () => (await rangerOf())?.state === 'running'), 'registering the first project starts Ranger')
const first = rangerPid(local)
const generated = readFileSync(join(t.dir, 'data/ranger/ranger.yaml'), 'utf8')
check(generated.includes(`root: ${join(t.dir, 'checkouts/alpha')}`) && generated.includes(`name: ${alpha.id}`), 'its config, under mega’s data, names the project by its id at its checkout')
const beta = await t.register('beta', t.checkout('beta'))
check(
  await soon(async () => readFileSync(join(t.dir, 'data/ranger/ranger.yaml'), 'utf8').includes(`name: ${beta.id}`)),
  'a second project is written into the config',
)
check(rangerPid(local) === first && alive(first), 'without restarting Ranger')
await openAbout()
const restart = about.getByRole('button', { name: 'Restart Ranger', exact: true })
check(
  (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build A]' &&
    (await restart.isEnabled()) &&
    (await row.getByText('Save any Ranger edits on mega-check before restarting.').isVisible()),
  `the row shows the build the running Ranger announced, Restart Ranger and the reminder: "${await rowSays()}"`,
)
check((await about.locator('.uptime').count()) === 0, 'and no uptime, which only central’s pages give')
await t.shot(p, 'ranger-running')
await p.emulateMedia({ colorScheme: 'dark' })
await t.shot(p, 'ranger-running-dark')
await p.emulateMedia({ colorScheme: 'light' })

// a new build installed, and restarted.
installRanger(local, 'v0.1.x [build B]')
check((await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build A]', 'installing a new build leaves the shown build alone')
await restart.click()
check(await soon(async () => (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build B]'), 'Restart Ranger shows the replacement’s build')
const second = rangerPid(local)
check(second !== first && !alive(first) && alive(second), 'the old Ranger is gone, and the new one runs')

// a build that cannot start says why, and offers Start.
installRanger(local, 'v0.1.x [build broken]', { fail: 'the config could not be read' })
await restart.click()
const start = about.getByRole('button', { name: 'Start Ranger', exact: true })
check(await soon(async () => (await start.count()) === 1), 'a Ranger that fails to restart offers Start Ranger')
check(
  (await rowSays()).startsWith('Not running. Ranger exited before announcing its address (exit status 1): error: the config could not be read.') &&
    (await row.getByText(/Save any Ranger edits/).count()) === 0,
  `with the reason, and no reminder: "${await rowSays()}"`,
)
check((await t.api('GET', '/api/state')).status === 200 && (await rangerOf())?.state === 'failed', 'mega works on, and its version read says the same')
await t.shot(p, 'ranger-failed')
installRanger(local, 'v0.1.x [build C]')
await start.click()
check(await soon(async () => (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build C]'), 'Start Ranger starts the build installed now')

// a restart that is answered, with the version read after it failing, leaves
// the build shown last known and Restart Ranger waiting, for this one failed.
// neither the command nor the read is made again until the operator asks.
installRanger(local, 'v0.1.x [build broken]', { fail: 'the config could not be read' })
const lastKnown = about.locator('p.muted', { hasText: 'Showing last known status.' })
const again = about.getByRole('button', { name: 'Read the version on this mega again', exact: true })
const asks = restarts.length
let unread = 0
await p.route('**/api/version', (route) => {
  unread++
  return route.fulfill({ status: 500, body: '' })
})
await restart.click()
check(
  (await soon(() => again.isVisible())) && (await about.getByRole('alert').textContent()).startsWith('The version on this mega could not be read.') && (await rangerOf())?.state === 'failed',
  `a restart answered, with the version not read after it, says only that: "${await about.getByRole('alert').textContent().catch(() => '')}"`,
)
check((await lastKnown.isVisible()) && (await restart.isDisabled()), 'the build from before is last known, and Restart Ranger waits')
await t.shot(p, 'ranger-unread')
await new Promise((r) => setTimeout(r, 4500))
check(unread === 1 && restarts.length === asks + 1, `nothing is asked again by itself (${unread} read, ${restarts.length - asks} restart)`)
await again.click()
check((await soon(async () => unread === 2)) && (await soon(() => again.isVisible())) && (await restart.isDisabled()), 'Try again reads it once more, and offers itself again when that fails')
await p.unroute('**/api/version')
await again.click()
check((await soon(async () => (await start.count()) === 1 && (await start.isEnabled()))) && (await lastKnown.count()) === 0 && (await about.getByRole('alert').count()) === 0 && restarts.length === asks + 1, 'and once it answers, the failure is shown, current, with Start Ranger to press')
installRanger(local, 'v0.1.x [build C]')
await start.click()
must(await soon(async () => (await row.locator('[data-ranger-build]').count()) === 1), 'and Start Ranger starts it')
await closeAbout()

// a Ranger that exits by itself is reported, and left stopped.
const third = rangerPid(local)
process.kill(third, 'SIGKILL')
check(await soon(async () => (await rangerOf())?.state === 'failed'), 'a Ranger killed from outside is reported failed')
await new Promise((r) => setTimeout(r, 1500))
check(rangerPid(local) === third && (await rangerOf())?.state === 'failed', 'and mega does not start it again by itself')
await openAbout()
check(
  await soon(async () => (await rowSays()).startsWith('Not running. Ranger stopped unexpectedly (signal: killed); mega\'s log has what it said.') && (await start.isEnabled())),
  `the dialog says it stopped, and offers Start Ranger: "${await rowSays()}"`,
)
await start.click()
check(await soon(async () => (await row.locator('[data-ranger-build]').count()) === 1), 'which starts it')

// a restart whose answer is lost is never asked again: Ranger's status is
// read again instead.
const before = restarts.length
const fourth = rangerPid(local)
installRanger(local, 'v0.1.x [build D]')
await p.route('**/api/ranger/restart', async (route) => {
  await route.fetch()
  await route.abort('failed')
})
await restart.click()
const unknown = about.getByRole('alert')
check(
  await soon(async () => (await unknown.count()) === 1 && (await unknown.textContent()).startsWith('Whether Ranger restarted is not known')),
  `a lost answer says whether it restarted is not known: "${await unknown.textContent().catch(() => '')}"`,
)
check(
  (await soon(async () => (await unknown.textContent()).endsWith('Its status was read again.'))) && (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]',
  'and shows the status read again, the replacement running',
)
check(restarts.length === before + 1 && !alive(fourth), `the restart was asked once (${restarts.slice(before).join(', ')})`)
await t.shot(p, 'ranger-unknown')
await p.unroute('**/api/ranger/restart')
await closeAbout()

// a page that has lost its mega asks nothing of Ranger, and once it is back,
// asks only of the Ranger a version read made since shows: the one the mega
// that came back runs. the page and the open dialog each read it on coming
// back, and both reads are held until the step says.
await openAbout()
// the dialog's own read as it opens lands before any read is held.
check(
  await soon(async () => (await row.locator('[data-ranger-build]').count()) === 1 && (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]' && (await restart.isEnabled())),
  'the dialog opens on the running build',
)
const notice = about.locator('p[role="status"]')
const held = []
await p.route('**/api/version', (route) => held.push(route))
const gone = (await t.api('GET', '/api/version')).body
installRanger(local, 'v0.1.x [build E]')
await t.stop()
check(
  (await soon(async () => (await restart.isDisabled()) && (await notice.getAttribute('class')) === 'notice')) &&
    (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]',
  'with its mega gone, the dialog says it is last known and Restart Ranger waits',
)
await t.start()
check(await soon(async () => (await rangerOf())?.build === 'v0.1.x [build E]'), 'the mega that came back runs the build installed since')
check(
  (await soon(async () => (await notice.getAttribute('class')) === 'visually-hidden' && held.length === 2)) &&
    (await lastKnown.isVisible()) &&
    (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]' &&
    (await restart.isDisabled()),
  'back and current, with the version read on reconnecting still to come, Restart Ranger still waits on the old status',
)
// lost and back again before those are answered: answered late, with the gone
// mega's version, they are not taken over the reads the second return made.
const late = held.splice(0)
installRanger(local, 'v0.1.x [build F]')
await t.stop()
await t.start()
check(
  await soon(async () => (await rangerOf())?.build === 'v0.1.x [build F]' && held.length === 2 && (await notice.getAttribute('class')) === 'visually-hidden'),
  `lost and back again, with both returns' reads still to come (${held.length})`,
)
for (const route of held.splice(0)) await route.continue()
check(
  await soon(async () => (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build F]' && (await restart.isEnabled())),
  'the reads on the last return bring the running build, and Restart Ranger with it',
)
for (const route of late) await route.fulfill({ json: gone })
await new Promise((r) => setTimeout(r, 500))
check(
  (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build F]' && (await restart.isEnabled()),
  'the first return’s reads, answered late with the gone mega’s version, are not taken',
)
await p.unroute('**/api/version')
await closeAbout()

// the last project removed stops it; mega's stop stops it.
await t.api('DELETE', `/api/projects/${alpha.id}`)
await t.api('DELETE', `/api/projects/${beta.id}`)
const fifth = rangerPid(local)
check(await soon(async () => (await rangerOf())?.state === 'idle' && !alive(fifth)), 'removing the last project stops Ranger')
await t.register('gamma', t.checkout('gamma'))
check(await soon(async () => (await rangerOf())?.state === 'running'), 'and the next first project starts it again')
const sixth = rangerPid(local)
await t.stop()
check(!alive(sixth), 'mega’s orderly stop stops its Ranger')
await t.start()
check(await soon(async () => (await rangerOf())?.state === 'running' && rangerPid(local) !== sixth), 'a mega with a project starts Ranger as it starts')

// two machines at central, each with a Ranger of its own.
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
const proxy = await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const binaries = { fortyfive: join(t.dir, 'rangers/fortyfive/ranger'), twentytwo: join(t.dir, 'rangers/twentytwo/ranger') }
installRanger(binaries.fortyfive, 'v0.1.x [fortyfive A]')
installRanger(binaries.twentytwo, 'v0.1.x [twentytwo A]')
const a = await t.page({ fixtureTLS: true })
const asked = []
a.on('request', (r) => asked.push(`${r.method()} ${new URL(r.url()).pathname} ${r.headers()['mega-generation'] ?? ''}`))
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'an empty central opens on its machines’ page')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => (await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })).json()
const machines = {
  fortyfive: under.machine('fortyfive', at(3), { ranger: binaries.fortyfive }),
  twentytwo: under.machine('twentytwo', at(4), { ranger: binaries.twentytwo }),
}
const post = async (name, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const machineRanger = async (name) => (await (await fetch(`${machines[name].url}/api/version`)).json()).ranger
const project = {}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await ask('POST', '/api/environments', { name })
  const enrolled = m.enroll(`mega enroll localhost:${at(1)}`, token)
  must(enrolled.status === 0, `${name} enrolls${enrolled.status ? `: ${enrolled.stdout}${enrolled.stderr}` : ''}`)
  await m.start()
  project[name] = (await post(name, '/api/projects', { name: 'shared', checkout: t.checkout(`shared-${name}`) })).id
}
must(await soon(async () => (await machineRanger('fortyfive'))?.state === 'running' && (await machineRanger('twentytwo'))?.state === 'running'), 'each machine starts its own Ranger')
const pids = { fortyfive: rangerPid(binaries.fortyfive), twentytwo: rangerPid(binaries.twentytwo) }
check(pids.fortyfive !== pids.twentytwo && alive(pids.fortyfive) && alive(pids.twentytwo), 'two Ranger processes, one for each machine')
const live = async (name) => (await ask('GET', '/api/state')).environments.find((e) => e.name === name)?.live === true
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo'))), 'both machines are live')
const env = Object.fromEntries((await ask('GET', '/api/state')).environments.map((e) => [e.name, e.id]))

// a conversation on fortyfive, open with a draft, through the restart.
const conversation = (await post('fortyfive', `/api/projects/${project.fortyfive}/conversations`, { harness: 'claude', prompt: 'echo\nbefore the restart' })).id
const localState = async (name) => (await (await fetch(`${machines[name].url}/api/state`)).json())
const rested = (id) => until(`${id} to rest`, async () => ((c) => c?.state === 'running' && !c.turn_active && c.last_seq > 2)((await localState('fortyfive')).conversations.find((c) => c.id === id)))
await rested(conversation)
await a.evaluate((hash) => (window.location.hash = hash), `#/c/${env.fortyfive}.${conversation}`)
await a.locator('.conversation').waitFor()
const box = a.getByLabel('Reply', { exact: true })
await box.fill('echo\nafter the restart')
const reading = a.url()

// each machine's Ranger on its own page.
const openMachine = async (page, name) => {
  await page.evaluate((hash) => (window.location.hash = hash), `#/environments/${env[name]}`)
  await page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
}
const rowOn = (name, page = a) => page.getByLabel(`Version on ${name}`).locator('dd[data-ranger]')
const buildOn = (name, page = a) => rowOn(name, page).locator('[data-ranger-build]').textContent()
const restartOn = (name, page = a) => page.getByRole('button', { name: `Restart Ranger on ${name}`, exact: true })
for (const name of ['twentytwo', 'fortyfive']) {
  await openMachine(a, name)
  await rowOn(name).waitFor()
  check(
    (await buildOn(name)) === `v0.1.x [${name} A]` &&
      (await restartOn(name).isEnabled()) &&
      (await restartOn(name).getAttribute('title')) === `Restart Ranger on ${name}` &&
      (await rowOn(name).getByText(`Save any Ranger edits on ${name} before restarting.`).isVisible()),
    `${name}’s page shows its own Ranger, with Restart Ranger and the reminder naming ${name}`,
  )
}
await rowOn('fortyfive').scrollIntoViewIfNeeded()
await t.shot(a, 'environment-ranger')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'environment-ranger-dark')
await a.emulateMedia({ colorScheme: 'light' })

// a new build on fortyfive, restarted from central: twentytwo's Ranger and
// fortyfive's agent are left alone.
const runtime = (await localState('fortyfive')).conversations.find((c) => c.id === conversation)
installRanger(binaries.fortyfive, 'v0.1.x [fortyfive B]')
await restartOn('fortyfive').click()
check(
  await soon(async () => (await buildOn('fortyfive')) === 'v0.1.x [fortyfive B]'),
  'Restart Ranger on fortyfive shows the replacement’s build',
)
const sent = asked.filter((r) => r.startsWith('POST /api/environments/') && r.includes('/ranger/'))
check(sent.length === 1 && sent[0].startsWith(`POST /api/environments/${env.fortyfive}/ranger/restart `) && /\S+\.\d+$/.test(sent[0]), `it was asked of fortyfive alone, once, with the view it was opened from (${sent.join(' | ')})`)
check(!alive(pids.fortyfive) && alive(rangerPid(binaries.fortyfive)), 'fortyfive’s old Ranger is gone, and the new one runs')
check(rangerPid(binaries.twentytwo) === pids.twentytwo && alive(pids.twentytwo) && (await machineRanger('twentytwo')).build === 'v0.1.x [twentytwo A]', 'twentytwo’s Ranger runs on, on its own build')
await t.shot(a, 'environment-ranger-restarted')
const after = (await localState('fortyfive')).conversations.find((c) => c.id === conversation)
check(after.state === 'running' && after.state === runtime.state && (await live('fortyfive')) && (await live('twentytwo')), 'fortyfive’s agent and both machines are as they were')
await a.goto(reading)
await a.locator('.conversation').waitFor()
check((await box.inputValue()) === 'echo\nafter the restart', 'the conversation’s draft is kept')
await a.getByRole('button', { name: 'Send (Ctrl+Enter)' }).click()
check(
  await soon(async () => (await a.locator('.conversation').getByText('after the restart', { exact: true }).count()) > 0 && (await box.inputValue()) === ''),
  'and sent, the agent answers it',
)

// the same build again: its age tells the replacement from the one before,
// once the machine has reported it, and its mega and its link count on.
const ages = async (page = a) => {
  const [link, mega, ranger = ''] = (await page.locator('.machine-page .uptime').allInnerTexts()).map((text) => text.trim())
  return { link, mega, ranger }
}
const seconds = (text) => [...text.matchAll(/(\d+)([dhms])/g)].reduce((sum, [, n, unit]) => sum + n * { d: 86400, h: 3600, m: 60, s: 1 }[unit], 0)
const agesOn = async (name, page = a, holds = () => true) => {
  let now = {}
  // a machine reports a restart of its Ranger with its next heartbeat.
  must(await soon(async () => ((now = await ages(page)), /^Ranger up /.test(now.ranger) && /^mega up /.test(now.mega) && /^link up /.test(now.link) && holds(now)), 45000), `${name}’s page says how long its link, its mega and its Ranger have been up (${JSON.stringify(now)})`)
  return Object.fromEntries(Object.entries(now).map(([what, text]) => [what, seconds(text)]))
}
{
  await openMachine(a, 'fortyfive')
  const before = await agesOn('fortyfive')
  await pauseFor(2000)
  const old = rangerPid(binaries.fortyfive)
  await restartOn('fortyfive').click()
  must(await soon(async () => rangerPid(binaries.fortyfive) !== old && (await restartOn('fortyfive').isEnabled())), 'the same build is restarted')
  check((await buildOn('fortyfive')) === 'v0.1.x [fortyfive B]' && (await ages()).ranger === '', 'the build says nothing of it, and the age is gone until the machine reports the replacement')
  const now = await agesOn('fortyfive')
  check(now.mega - now.ranger > before.mega - before.ranger + 1 && now.mega > before.mega && now.link > before.link, `the replacement counts from its start, and its mega and its link go on (${JSON.stringify(before)} to ${JSON.stringify(now)})`)
}

// a failed start through central, and Start.
installRanger(binaries.twentytwo, 'v0.1.x [twentytwo broken]', { fail: 'no such project root' })
await openMachine(a, 'twentytwo')
await rowOn('twentytwo').waitFor()
await restartOn('twentytwo').click()
const startOn = a.getByRole('button', { name: 'Start Ranger on twentytwo', exact: true })
check(
  (await soon(async () => (await startOn.count()) === 1)) && ((await rowOn('twentytwo').textContent()) ?? '').includes('error: no such project root'),
  `a failed restart on twentytwo says why, and offers Start Ranger: "${await rowOn('twentytwo').textContent()}"`,
)
installRanger(binaries.twentytwo, 'v0.1.x [twentytwo B]')
await startOn.click()
check(await soon(async () => (await buildOn('twentytwo')) === 'v0.1.x [twentytwo B]'), 'Start Ranger through central starts the build installed now')

// a restart whose answer is slow, with the page left and opened again before
// it comes: the page picks up the Ranger that runs then, and reads no more.
{
  installRanger(binaries.fortyfive, 'v0.1.x [fortyfive C]')
  await openMachine(a, 'fortyfive')
  await restartOn('fortyfive').waitFor()
  const already = asked.filter((r) => r.includes('/ranger/restart')).length
  let answer = null
  await a.route('**/ranger/restart', async (route) => {
    const response = await route.fetch()
    await new Promise((r) => (answer = r))
    await route.fulfill({ response })
  })
  await restartOn('fortyfive').click()
  await openMachine(a, 'twentytwo')
  await until('the restart to be done, its answer held', () => answer !== null)
  await openMachine(a, 'fortyfive')
  await rowOn('fortyfive').waitFor()
  answer()
  check(await soon(async () => (await buildOn('fortyfive')) === 'v0.1.x [fortyfive C]' && (await restartOn('fortyfive').isEnabled())), 'fortyfive’s page, left and opened again during a restart, shows the Ranger that runs after it')
  await a.unroute('**/ranger/restart')
  await new Promise((r) => setTimeout(r, 500))
  const reads = () => asked.filter((r) => r.startsWith(`GET /api/environments/${env.fortyfive}/version`)).length
  const settled = reads()
  await new Promise((r) => setTimeout(r, 4500))
  check(reads() === settled, 'and reads the version no more once it has settled')
  check(asked.filter((r) => r.includes('/ranger/restart')).length === already + 1, 'with the one restart asked')
}

// while Ranger says it is starting the version is read again, and what a
// machine's service says after decides when to stop.
{
  let said = 'starting'
  let reads = 0
  await a.route(`**/api/environments/${env.twentytwo}/version`, async (route) => {
    reads++
    const response = await route.fetch()
    const about = await response.json()
    await route.fulfill({ response, json: said === 'starting' ? { ...about, ranger: { state: 'starting' } } : about })
  })
  await openMachine(a, 'twentytwo')
  check(await soon(async () => (await rowOn('twentytwo').textContent()).includes('Starting…') && reads >= 2), 'a Ranger that is starting is read again')
  said = 'as it is'
  check(await soon(async () => (await buildOn('twentytwo').catch(() => '')) === 'v0.1.x [twentytwo B]'), 'until it runs')
  await a.unroute(`**/api/environments/${env.twentytwo}/version`)
}

// a machine's version read that answers only after the machine came back is
// of the earlier report, and changes nothing: the page reads it again in the
// live one, which the commands then carry.
{
  const late = await t.page({ beside: a })
  await late.goto(origin)
  const reads = []
  await late.route('**/api/environments/*/version', (route) => (reads.length === 0 ? reads.push(route) : route.continue()))
  await openMachine(late, 'twentytwo')
  await until('the read to be held', () => reads.length > 0)
  await machines.twentytwo.stop()
  installRanger(binaries.twentytwo, 'v0.1.x [twentytwo C]')
  await machines.twentytwo.start()
  must(await soon(async () => (await live('twentytwo')) && (await machineRanger('twentytwo'))?.state === 'running'), 'twentytwo is back, under a new report, with its Ranger running')
  check(await soon(async () => (await buildOn('twentytwo', late).catch(() => '')) === 'v0.1.x [twentytwo C]' && (await restartOn('twentytwo', late).isEnabled())), 'its page reads the version again by itself, and offers Restart Ranger')
  {
    const now = await agesOn('twentytwo', late)
    check(now.mega < 60 && now.link <= now.mega && now.ranger <= now.mega, `and, left open, says how long the mega that came back, its link and its Ranger have been up (${JSON.stringify(now)})`)
  }
  await reads[0].fulfill({ json: { ...(await (await fetch(`${machines.twentytwo.url}/api/version`)).json()), ranger: { state: 'failed', reason: 'long ago' } } }).catch(() => {})
  await new Promise((r) => setTimeout(r, 500))
  check((await buildOn('twentytwo', late)) === 'v0.1.x [twentytwo C]', 'and the read from before, answered late, changes nothing')
  // back again with the new view's read held: what is shown is of the view
  // before, and says so.
  const section = late.getByRole('region', { name: 'Environment', exact: true })
  let next = null
  await late.unroute('**/api/environments/*/version')
  await late.route('**/api/environments/*/version', (route) => (next === null ? (next = route) : route.continue()))
  await machines.twentytwo.stop()
  await machines.twentytwo.start()
  await until('the new view’s read to be held', () => next !== null)
  check((await section.getByText('Showing last known status.').isVisible()) && (await restartOn('twentytwo', late).isDisabled()), 'back once more, the version shown is last known until it is read again')
  await next.continue()
  check(await soon(async () => (await section.getByText('Showing last known status.').count()) === 0 && (await buildOn('twentytwo', late)) === 'v0.1.x [twentytwo C]'), 'and then current')

  // a command whose answer comes only after the machine left and came back
  // ends with the version read in the view current then, whatever the answer
  // was. Start's changes no pane, so nothing else reads the version again.
  const commands = []
  late.on('request', (r) => {
    if (r.url().includes('/ranger/')) commands.push(new URL(r.url()).pathname.split('/').at(-1))
  })
  const lateStart = late.getByRole('button', { name: 'Start Ranger on twentytwo', exact: true })
  const answers = {
    'its answer lost': { status: 502, json: { code: 'outcome_unknown', message: 'the connection was lost' } },
    'answering with the status of the view before': { json: { state: 'failed', reason: 'long ago' } },
  }
  let build = 'C'
  for (const [how, answer] of Object.entries(answers)) {
    installRanger(binaries.twentytwo, 'v0.1.x [twentytwo broken]', { fail: 'not yet' })
    await restartOn('twentytwo', late).click()
    must(await soon(async () => (await lateStart.count()) === 1 && (await lateStart.isEnabled())), 'a failed restart offers Start Ranger')
    commands.length = 0
    let start = null
    await late.route('**/ranger/start', (route) => (start = route))
    await lateStart.click()
    await until('Start to be held', () => start !== null)
    build = String.fromCharCode(build.charCodeAt(0) + 1)
    await machines.twentytwo.stop()
    installRanger(binaries.twentytwo, `v0.1.x [twentytwo ${build}]`)
    await machines.twentytwo.start()
    must(await soon(async () => (await buildOn('twentytwo', late).catch(() => '')) === `v0.1.x [twentytwo ${build}]`), `twentytwo leaves and comes back with Start still out, running build ${build}`)
    await start.fulfill(answer)
    check(
      (await soon(async () => await restartOn('twentytwo', late).isEnabled())) && (await buildOn('twentytwo', late)) === `v0.1.x [twentytwo ${build}]` && (await section.getByText('Showing last known status.').count()) === 0,
      `Start, ${how}, ends on the Ranger that runs now, current, with Restart Ranger to press`,
    )
    check(commands.join() === 'start', `and was asked once (${commands.join(', ')})`)
    await late.unroute('**/ranger/start')
  }

  // the browser alone loses central, and twentytwo's Ranger is replaced
  // meanwhile. twentytwo never left, so its view is the same as before, and
  // what was read of it is still last known until it is read again.
  const refusal = { status: 502, json: { code: 'not_live', message: 'the machine did not answer' } }
  const retry = late.getByRole('button', { name: 'Read the version on twentytwo again', exact: true })
  const lastKnown = section.getByText('Showing last known status.')
  const viewed = async () => (await ask('GET', '/api/state')).environments.find((e) => e.name === 'twentytwo').generation
  const generation = await viewed()
  const waiting = []
  await late.route('**/api/environments/*/version', (route) => waiting.push(route))
  proxy.lose()
  must(await soon(() => late.locator('.stale-bar').isVisible()), 'the browser loses central')
  installRanger(binaries.twentytwo, 'v0.1.x [twentytwo F]')
  await post('twentytwo', '/api/ranger/restart', {})
  proxy.restore()
  must(await soon(async () => waiting.length === 1 && (await late.locator('.stale-bar').count()) === 0, 30000), 'and has it back, with the version read held')
  check(
    (await viewed()) === generation && (await lastKnown.isVisible()) && (await buildOn('twentytwo', late)) === `v0.1.x [twentytwo ${build}]` && (await restartOn('twentytwo', late).isDisabled()),
    'twentytwo never left, and its version is last known all the same, with Restart Ranger waiting',
  )
  await waiting[0].fulfill(refusal)
  check((await soon(() => retry.isVisible())) && (await lastKnown.isVisible()) && (await restartOn('twentytwo', late).isDisabled()), 'a read that fails leaves it so, and offers Try again')
  await new Promise((r) => setTimeout(r, 4500))
  check(waiting.length === 1, 'and is not made again by itself')
  await late.unroute('**/api/environments/*/version')
  await retry.click()
  check((await soon(async () => (await buildOn('twentytwo', late)) === 'v0.1.x [twentytwo F]' && (await restartOn('twentytwo', late).isEnabled()))) && (await lastKnown.count()) === 0 && (await retry.count()) === 0, 'Try again reads the Ranger that runs now, current, with Restart Ranger to press')
  await late.close()
}

// each machine's orderly stop stops its own Ranger.
const last = { fortyfive: rangerPid(binaries.fortyfive), twentytwo: rangerPid(binaries.twentytwo) }
await machines.fortyfive.stop()
check(!alive(last.fortyfive) && alive(last.twentytwo), 'stopping fortyfive stops its Ranger alone')
await machines.twentytwo.stop()
check(!alive(last.twentytwo), 'and stopping twentytwo stops its own')
await under.stop()

await t.done()
