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
// ranger-running-dark,ranger-failed,ranger-unknown,environment-ranger,
// environment-ranger-dark,environment-ranger-restarted}.png.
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
  (await unknown.textContent()).endsWith('Its status was read again.') && (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]',
  'and shows the status read again, the replacement running',
)
check(restarts.length === before + 1 && !alive(fourth), `the restart was asked once (${restarts.slice(before).join(', ')})`)
await t.shot(p, 'ranger-unknown')
await p.unroute('**/api/ranger/restart')
await closeAbout()

// a page that has lost its mega asks nothing of Ranger, and once it is back,
// asks only of the Ranger a version read made since shows: the one the mega
// that came back runs. the page's own read is held until the step says.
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
  (await soon(async () => (await notice.getAttribute('class')) === 'visually-hidden' && held.length > 0)) &&
    (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build D]' &&
    (await restart.isDisabled()),
  'back and current, with the version read on reconnecting still to come, Restart Ranger still waits on the old status',
)
// lost and back again before that read is answered: answered late, with the
// gone mega's version, it is not taken over the read the second return made.
installRanger(local, 'v0.1.x [build F]')
await t.stop()
await t.start()
check(
  await soon(async () => (await rangerOf())?.build === 'v0.1.x [build F]' && held.length >= 2 && (await notice.getAttribute('class')) === 'visually-hidden'),
  `lost and back again, with both returns' reads still to come (${held.length})`,
)
const late = held.shift()
for (const route of held.splice(0)) await route.continue()
check(
  await soon(async () => (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build F]' && (await restart.isEnabled())),
  'the read on the last return brings the running build, and Restart Ranger with it',
)
await late.fulfill({ json: gone })
await new Promise((r) => setTimeout(r, 500))
check(
  (await row.locator('[data-ranger-build]').textContent()) === 'v0.1.x [build F]' && (await restart.isEnabled()),
  'the first return\'s read, answered late with the gone mega\'s version, is not taken',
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
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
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

// each machine's Ranger on its own version dialog.
await a.getByRole('button', { name: 'Environments', exact: true }).click()
const versionOn = (name) => titled(a, `Version on ${name}`)
const rowOn = (name) => versionOn(name).locator('dd[data-ranger]')
for (const name of ['twentytwo', 'fortyfive']) {
  await a.getByRole('button', { name: `Version on ${name}` }).click()
  await rowOn(name).waitFor()
  check(
    (await rowOn(name).locator('[data-ranger-build]').textContent()) === `v0.1.x [${name} A]` &&
      (await versionOn(name).getByRole('button', { name: 'Restart Ranger', exact: true }).isEnabled()) &&
      (await rowOn(name).getByText(`Save any Ranger edits on ${name} before restarting.`).isVisible()),
    `Version on ${name} shows ${name}’s own Ranger, with Restart Ranger and the reminder naming ${name}`,
  )
  if (name === 'twentytwo') await versionOn(name).getByRole('button', { name: 'Close' }).click()
}
await t.shot(a, 'environment-ranger')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'environment-ranger-dark')
await a.emulateMedia({ colorScheme: 'light' })

// a new build on fortyfive, restarted from central: twentytwo's Ranger and
// fortyfive's agent are left alone.
const runtime = (await localState('fortyfive')).conversations.find((c) => c.id === conversation)
installRanger(binaries.fortyfive, 'v0.1.x [fortyfive B]')
await versionOn('fortyfive').getByRole('button', { name: 'Restart Ranger', exact: true }).click()
check(
  await soon(async () => (await rowOn('fortyfive').locator('[data-ranger-build]').textContent()) === 'v0.1.x [fortyfive B]'),
  'Restart Ranger on fortyfive shows the replacement’s build',
)
const sent = asked.filter((r) => r.startsWith('POST /api/environments/') && r.includes('/ranger/'))
check(sent.length === 1 && sent[0].startsWith(`POST /api/environments/${env.fortyfive}/ranger/restart `) && /\S+\.\d+$/.test(sent[0]), `it was asked of fortyfive alone, once, with the view it was opened from (${sent.join(' | ')})`)
check(!alive(pids.fortyfive) && alive(rangerPid(binaries.fortyfive)), 'fortyfive’s old Ranger is gone, and the new one runs')
check(rangerPid(binaries.twentytwo) === pids.twentytwo && alive(pids.twentytwo) && (await machineRanger('twentytwo')).build === 'v0.1.x [twentytwo A]', 'twentytwo’s Ranger runs on, on its own build')
await t.shot(a, 'environment-ranger-restarted')
await versionOn('fortyfive').getByRole('button', { name: 'Close' }).click()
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

// a failed start through central, and Start.
await a.getByRole('button', { name: 'Environments', exact: true }).click()
installRanger(binaries.twentytwo, 'v0.1.x [twentytwo broken]', { fail: 'no such project root' })
await a.getByRole('button', { name: 'Version on twentytwo' }).click()
await rowOn('twentytwo').waitFor()
await versionOn('twentytwo').getByRole('button', { name: 'Restart Ranger', exact: true }).click()
const startOn = versionOn('twentytwo').getByRole('button', { name: 'Start Ranger', exact: true })
check(
  (await soon(async () => (await startOn.count()) === 1)) && ((await rowOn('twentytwo').textContent()) ?? '').includes('error: no such project root'),
  `a failed restart on twentytwo says why, and offers Start Ranger: "${await rowOn('twentytwo').textContent()}"`,
)
installRanger(binaries.twentytwo, 'v0.1.x [twentytwo B]')
await startOn.click()
check(await soon(async () => (await rowOn('twentytwo').locator('[data-ranger-build]').textContent()) === 'v0.1.x [twentytwo B]'), 'Start Ranger through central starts the build installed now')
await versionOn('twentytwo').getByRole('button', { name: 'Close' }).click()

// a machine's version read that answers only after the machine came back
// is shown from the earlier report, as the dialog says, and its commands wait
// with the notice: Close, and open it again, to act.
{
  const late = await t.page({ beside: a })
  await late.goto(origin)
  await late.getByRole('button', { name: 'Environments', exact: true }).click()
  const reads = []
  await late.route('**/api/environments/*/version', (route) => reads.push(route))
  await late.getByRole('button', { name: 'Version on twentytwo' }).click()
  const dialog = titled(late, 'Version on twentytwo')
  await dialog.waitFor()
  await until('the read to be held', () => reads.length > 0)
  await machines.twentytwo.stop()
  await machines.twentytwo.start()
  must(await soon(async () => (await live('twentytwo')) && (await machineRanger('twentytwo'))?.state === 'running'), 'twentytwo is back, under a new report, with its Ranger running')
  for (const route of reads.splice(0)) await route.continue()
  const lateRow = dialog.locator('dd[data-ranger]')
  await lateRow.waitFor()
  check(
    ((await dialog.locator('p[role="status"]').textContent()) ?? '').includes('opened from an earlier report') &&
      (await dialog.getByRole('button', { name: /^(Restart|Start) Ranger$/ }).isDisabled()),
    'the dialog says it was opened from an earlier report, and Ranger’s command waits with it',
  )
  await late.unroute('**/api/environments/*/version')
  await dialog.getByRole('button', { name: 'Close' }).click()
  await late.getByRole('button', { name: 'Version on twentytwo' }).click()
  const fresh = titled(late, 'Version on twentytwo')
  check(await soon(async () => fresh.getByRole('button', { name: 'Restart Ranger', exact: true }).isEnabled()), 'opened again, it offers Restart Ranger')
  await fresh.getByRole('button', { name: 'Close' }).click()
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
