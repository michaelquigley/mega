// probe: central shut down from its page and brought back by systemd on
// whatever build is installed by then, as the guide's unit has it
// (docs/current/mega.md, Installing central).
//
//   OTHER=/path/to/another/mega MEGA_CHECK_BIN=/path/to/mega \
//     MEGA_CHECKS_DIR=/tmp/scratch node probes/central/restart.mjs
//
// the browser suites start the next build themselves (checks/central.mjs).
// here systemd does, in a transient unit of the user's manager with
// Restart=always and RestartSec=10, collected once stopped, so nothing is
// installed. central, its front end and two machines are the suites' own, on
// scratch ports with scratch data. OTHER replaces the binary the unit runs
// while the first still runs, and should be stamped with a version of its own.
// it needs the checks' dependencies and browser, and systemd.
import { execFileSync, spawnSync } from 'node:child_process'
import { copyFileSync, renameSync } from 'node:fs'
import { join } from 'node:path'
import { central, username } from '../../checks/lib/central.mjs'
import { front } from '../../checks/lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from '../../checks/lib/mega.mjs'

const other = process.env.OTHER
if (!other) {
  console.error('name another build of mega in OTHER')
  process.exit(2)
}
const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))
const t = await suite('central-restart')
const { check, must, say } = t
const soon = (pred, ms = 15000) => until('a step', pred, ms).then(() => true, () => false)
const versionOf = (bin) => /^version:\s+(.*)$/m.exec(execFileSync(bin, ['version'], { encoding: 'utf8' }))[1]

const under = central(t, { port: at(1), frontPort: at(2) })
must(under.setPassword('a long check password').status === 0, 'central has a login')
const installed = join(t.dir, 'installed-mega')
copyFileSync(t.bin, installed)
const unit = `mega-probe-central-${process.pid}`
const systemctl = (...args) => spawnSync('systemctl', ['--user', ...args], { encoding: 'utf8' }).stdout.trim()
process.on('exit', () => systemctl('stop', unit))
const scratch = ['HOME', 'XDG_STATE_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_HOME'].map((name) => `--setenv=${name}=${under.env[name]}`)
execFileSync('systemd-run', ['--user', '--quiet', '--collect', `--unit=${unit}`, '--property=Restart=always', '--property=RestartSec=10', ...scratch, installed, 'central', '--config', under.config])
await until('central to answer', () => fetch(`http://127.0.0.1:${at(1)}/api/session`).then(() => true, () => false))
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })

const a = await t.page({ fixtureTLS: true })
await a.goto(under.origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill('a long check password')
await a.getByRole('button', { name: 'Sign in' }).click()
await a.getByText('No environments yet.').waitFor()
const { csrf, id: session } = await (await a.context().request.get(`${under.origin}/api/session`)).json()
const state = async () => (await a.context().request.get(`${under.origin}/api/state`)).json()
for (const [i, name] of ['fortyfive', 'twentytwo'].entries()) {
  const m = under.machine(name, at(3 + i))
  await m.start()
  const { token } = await (await a.context().request.post(`${under.origin}/api/environments`, { headers: { Origin: under.origin, 'Mega-CSRF': csrf }, data: { name } })).json()
  must(m.enroll(`mega enroll localhost:${at(1)}`, token).status === 0, `${name} enrolls`)
}
const bothLive = async () => (await a.locator('.environment-standing').allInnerTexts()).filter((text) => text.trim() === 'Live').length === 2
must(await soon(bothLive), 'both machines are live')
await a.evaluate(() => (window.sameStill = true))
const label = a.locator('.side-foot .version-label')
const [before, run] = [await label.innerText(), (await state()).run]

// another build is installed over the running one, as push puts it there.
copyFileSync(other, `${installed}.new`)
renameSync(`${installed}.new`, installed)
const pid = systemctl('show', unit, '--property=MainPID', '--value')
await a.getByRole('button', { name: 'Shut down Central', exact: true }).click()
await a.getByRole('dialog').getByRole('button', { name: 'Shut down Central now' }).click()
const asked = Date.now()
check(await soon(async () => systemctl('show', unit, '--property=SubState', '--value') === 'auto-restart', 9000), 'central exits, and systemd waits to start it again')
check(systemctl('show', unit, '--property=Result', '--value') === 'success' && systemctl('show', unit, '--property=ExecMainStatus', '--value') === '0', 'having exited cleanly')
await t.shot(a, 'away')
check(await soon(async () => (await bothLive()) && (await label.innerText()) !== before, 60000), 'systemd starts it, and both machines are live again')
const took = (Date.now() - asked) / 1000
const now = systemctl('show', unit, '--property=MainPID', '--value')
check(now !== pid && now !== '0' && (await state()).run !== run, `another process and another run of central, ${took.toFixed(1)} s after the press`)
check((await a.evaluate(() => window.sameStill === true)) && (await (await a.context().request.get(`${under.origin}/api/session`)).json()).id === session, 'the tab is the same page under the same sign-in')
check(versionOf(other).startsWith(await label.innerText()), `the version shown is the build installed: ${before}, then ${await label.innerText()}`)
await label.click()
await a.getByRole('dialog').locator('.about').waitFor()
say(`the version panel: ${(await a.getByRole('dialog').innerText()).replace(/\s+/g, ' ')}`)
await t.shot(a, 'back')
systemctl('stop', unit)
await t.done()
