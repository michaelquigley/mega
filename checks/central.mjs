// browser check: central's page, from signing in to signing out, behind an
// HTTPS front end.
//
//   make checks SUITE=central
//
// a central of the suite's own runs beside its standalone mega, with a config,
// data and ports of its own, and the front end (lib/front.mjs) stands where
// nginx would, with a certificate made for this run.
//
// what it checks:
// - the standalone mega's page opens directly, unmarked, and never asks who
//   is signed in;
// - central refusing to start with no login, and with the login set from the
//   command line, starting;
// - a signed-out browser shown the login, light and dark, having read only the
//   page and the session's status: no state read and no socket. a wrong
//   password is refused in words;
// - signing in: the empty Environments page, live, and a cookie held to this
//   host that page script cannot read. a second tab is signed in as it opens;
// - the connection lost and back, central restarted, and a status read whose
//   body never comes, given up after 20 seconds: the same page, still up, live
//   again under the same sign-in;
// - signing out in one tab: both show the login, with a fresh page and nothing
//   kept for the tab;
// - signing out in one tab while the other reconnects, its upgrade held on
//   its way: that socket never hears a message, and the tab shows the login;
// - another sign-in in the same browser: the tab left behind starts a fresh
//   page under it, both when its socket is closed and when it finds out from
//   its new socket's first message;
// - a session running out while its page is open: the login;
// - a password change from the command line, refused while central runs; once
//   made, the page signed in before shows the login, the old password is
//   refused and the new one taken;
// - central's log, a file of its own, holding no password, username, cookie
//   or token;
// - no page errors and nothing fetched off loopback.
//
// it saves shots/{login,login-dark,refused,environments,environments-dark}.png.
import { spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { certificate, front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const centralPort = checkPort() + 1
const frontPort = checkPort() + 2
await requireScratchPort(centralPort)
await requireScratchPort(frontPort)

const t = await suite('central')
const { check, must } = t
const origin = `https://localhost:${frontPort}`
const username = 'the-operator'
const password = 'a long check password'

// soon is a bounded wait that answers instead of throwing.
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// the central under test, run as the suite's mega is: scratch HOME and XDG.
const dir = join(t.dir, 'central')
mkdirSync(dir)
const { key, cert } = certificate(dir)
const config = join(dir, 'central.yaml')
const record = join(dir, 'data/record.yaml')
writeFileSync(
  config,
  [`origin: ${origin}`, `listen: 127.0.0.1:${centralPort}`, `data: ${join(dir, 'data')}`, 'quic:', `  listen: 127.0.0.1:${centralPort}`, `  certificate: ${cert}`, `  key: ${key}`, ''].join('\n'),
)
const env = {
  ...process.env,
  HOME: join(t.dir, 'home'),
  XDG_STATE_HOME: join(t.dir, 'xdg/state'),
  XDG_CONFIG_HOME: join(t.dir, 'xdg/config'),
  XDG_DATA_HOME: join(t.dir, 'xdg/data'),
}
const setPassword = (to, name = username) =>
  spawnSync(t.bin, ['central', 'password', '--config', config], { env, input: `${name}\n${to}\n${to}\n`, encoding: 'utf8' })

let central = null
const out = openSync(join(dir, 'central.out'), 'a')
const start = async () => {
  central = spawn(t.bin, ['central', '--config', config], { env, stdio: ['ignore', out, out] })
  const running = central
  await until('central to answer', async () => {
    if (running.exitCode !== null) throw new Error(`central exited ${running.exitCode}; see ${dir}/central.out`)
    // any answer will do: it refuses a request that did not come by the front.
    return (await fetch(`http://127.0.0.1:${centralPort}/api/session`).catch(() => null)) !== null
  })
}
const stop = async () => {
  const running = central
  central = null
  const gone = new Promise((r) => running.once('exit', (code) => r(code)))
  running.kill('SIGINT')
  return gone
}
process.on('exit', () => central?.kill('SIGKILL'))

// the standalone page first: it must not have learned to ask for a login.
const local = await t.page()
const localAsked = []
local.on('request', (r) => localAsked.push(new URL(r.url()).pathname))
await local.goto(t.url)
check(await soon(() => local.getByText('mega runs Claude Code, Codex and pi').isVisible()), 'the standalone mega opens directly')
check((await local.locator('meta[name="mega-central"]').count()) === 0 && !localAsked.includes('/api/session'), 'its page is unmarked and asks for no session')

const early = spawnSync(t.bin, ['central', '--config', config], { env, encoding: 'utf8', timeout: 10000 })
const earlyLog = () => readFileSync(join(t.dir, 'xdg/state/mega/central.log'), 'utf8')
check(early.status === 1 && earlyLog().includes('mega central password'), 'central with no login refuses to start and names the command that sets one')
const first = setPassword(password)
must(first.status === 0, `the login is set from the command line${first.status === 0 ? '' : `: ${first.stdout}${first.stderr}`}`)
check(!first.stdout.includes(password), 'the command does not print the password')
await start()
const proxy = await front({ key, cert, port: frontPort, to: centralPort })

// watch records what a tab asks for and every socket it opens.
const watch = (page) => {
  const seen = { paths: [], sockets: [] }
  page.on('request', (r) => seen.paths.push(new URL(r.url()).pathname))
  page.on('websocket', (ws) => {
    const socket = { frames: [] }
    seen.sockets.push(socket)
    ws.on('framereceived', (f) => socket.frames.push(f.payload))
  })
  return seen
}
const heading = (page, name) => page.getByRole('heading', { name, exact: true })
const atLogin = (page) => page.getByRole('button', { name: 'Sign in' }).isVisible()
const live = async (page) => (await heading(page, 'Environments').isVisible()) && (await page.getByText('Connected to central').isVisible())
const signIn = async (page, pass = password) => {
  await page.getByLabel('Username').fill(username)
  await page.getByLabel('Password').fill(pass)
  await page.getByRole('button', { name: 'Sign in' }).click()
}
// a page is marked so that a later look can tell it from a fresh one. what it
// keeps for the tab is marked as well.
const mark = (page) =>
  page.evaluate(() => {
    window.sameStill = true
    sessionStorage.setItem('mega.check', 'kept')
  })
const same = (page) => page.evaluate(() => window.sameStill === true)
const kept = (page) => page.evaluate(() => sessionStorage.getItem('mega.check'))

// signed out.
const a = await t.page({ fixtureTLS: true })
const seen = watch(a)
await a.goto(origin)
must(await soon(() => atLogin(a)), 'a signed-out browser is shown the login')
await t.shot(a, 'login')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'login-dark')
await a.emulateMedia({ colorScheme: 'light' })
await signIn(a, 'not the password')
check(await soon(() => a.getByRole('alert').getByText('The username or the password is wrong.').isVisible()), 'a wrong password is refused in words')
await t.shot(a, 'refused')
const asked = [...new Set(seen.paths.filter((p) => p.startsWith('/api/')))]
check(asked.length === 1 && asked[0] === '/api/session' && seen.sockets.length === 0, `signed out, it asked for nothing but the session (${asked.join(', ')}; ${seen.sockets.length} sockets)`)

// signed in.
await signIn(a)
must(await soon(() => live(a)), 'signing in shows the Environments page, live')
check(await a.getByText('No environments yet.').isVisible(), 'which has no environments')
await t.shot(a, 'environments')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'environments-dark')
await a.emulateMedia({ colorScheme: 'light' })
const cookies = await a.context().cookies()
const cookie = cookies.find((c) => c.name === '__Host-mega')
check(
  cookies.length === 1 && cookie?.secure && cookie.httpOnly && cookie.sameSite === 'Strict' && cookie.path === '/' && cookie.domain === 'localhost' && (await a.evaluate(() => document.cookie)) === '',
  'the cookie is secure, strict, held to this host and unreadable to script',
)
const left = cookie.expires - Date.now() / 1000
check(left > 6.9 * 86400 && left <= 7 * 86400, 'and lasts seven days')
check(/^\{"session":"[0-9a-f]+"\}\s*$/.test(String(seen.sockets[0]?.frames[0])), "the socket's first message names the session")

const b = await t.page({ beside: a })
await b.goto(origin)
must(await soon(() => live(b)), 'a second tab is signed in as it opens')

// the same sign-in across a lost connection.
await mark(a)
await mark(b)
proxy.lose()
check(await soon(async () => (await a.getByText('Reconnecting').isVisible()) && (await b.getByText('Reconnecting').isVisible())), 'with the connection lost, both tabs say they are reconnecting')
proxy.restore()
check((await soon(async () => (await live(a)) && (await live(b)), 20000)) && (await same(a)) && (await same(b)), 'and come back live, the same pages')
check((await stop()) === 0, 'central stops on request')
check(await soon(() => a.getByText('Reconnecting').isVisible()), 'with central stopped, the page stays up, reconnecting')
await start()
check((await soon(async () => (await live(a)) && (await live(b)), 20000)) && (await same(a)) && (await same(b)), 'central restarted, the same pages are live under the same sign-in')

// a status read whose body never comes. one tab, so the held read is its own.
await b.close()
const stalled = proxy.holdStatus()
proxy.lose()
proxy.restore()
await stalled.arrived
const reads = () => seen.paths.filter((p) => p === '/api/session').length
const before = reads()
const since = Date.now()
check(await soon(() => reads() > before, 30000), 'a status read whose body never comes is given up and made again')
const waited = (Date.now() - since) / 1000
check(waited > 18 && waited < 25, `after about 20 seconds (${waited.toFixed(1)})`)
check((await soon(() => live(a))) && (await same(a)), 'and the page, never taken down, is live again')
stalled.release()

// signing out.
const c = await t.page({ beside: a })
await c.goto(origin)
must(await soon(() => live(c)), 'another tab joins')
await mark(a)
await mark(c)
await c.getByRole('button', { name: 'Sign out' }).click()
check(await soon(async () => (await atLogin(a)) && (await atLogin(c))), 'signing out in one tab shows the login in both')
check(!(await same(a)) && !(await same(c)) && (await kept(a)) === null && (await kept(c)) === null, 'each a fresh page, with nothing kept for the tab')
check((await a.context().cookies()).length === 0, 'and the cookie is gone')
check(await soon(() => proxy.streams() === 0), 'and no socket is left open')

// signing out while the other tab reconnects.
await signIn(a)
must(await soon(() => live(a)), 'signed in again')
await c.goto(origin)
must(await soon(() => live(c)), 'in both tabs')
await c.evaluate(() => (window.WebSocket = class { close() {} })) // this tab stays off the line from here
const held = proxy.holdUpgrade()
const earlier = seen.sockets.length
proxy.lose()
proxy.restore()
await held.arrived
await c.getByRole('button', { name: 'Sign out' }).click()
check(await soon(() => atLogin(c)), 'the other tab signs out while this one reconnects')
held.release()
check(await soon(() => atLogin(a)), 'and this one shows the login')
const reconnects = seen.sockets.slice(earlier)
check(reconnects.length === 1 && reconnects[0].frames.length === 0, `its socket never having heard a message (${reconnects.length} opened, ${reconnects.flatMap((s) => s.frames).length} messages)`)

// another sign-in takes this one's place, made beside the page with its
// browser's cookies, as another tab's would be.
const replace = async () => {
  const r = await a.context().request.post(`${origin}/api/session`, { headers: { Origin: origin }, data: { username, password } })
  return (await r.json()).id
}
const namedIn = (socket) => JSON.parse(String(socket?.frames[0] ?? '{}')).session
await signIn(a)
must(await soon(() => live(a)), 'signed in once more')
await mark(a)
let replacement = await replace()
check(await soon(async () => !(await same(a)) && (await live(a))), 'a page whose sign-in was replaced starts fresh under the new one, with no login')
check(namedIn(seen.sockets.at(-1)) === replacement, 'its socket naming the new one')
await mark(a)
// central's answer, that this sign-in still stands, is kept back while the
// sign-in is replaced, so only the new socket's first message can tell.
const late = proxy.holdStatus()
proxy.lose()
proxy.restore()
await late.arrived
const sockets = seen.sockets.length
replacement = await replace()
late.release()
check(await soon(async () => !(await same(a)) && (await live(a))), 'so does one that learns of it from its new socket')
const after = seen.sockets.slice(sockets)
check(after.length === 2 && after.every((s) => namedIn(s) === replacement) && (await soon(() => proxy.streams() === 1)), 'which it closed, opening another from the fresh page')

// the session running out, its end brought near in the record while central
// is stopped.
await stop()
const ends = new Date(Date.now() + 12000)
writeFileSync(record, readFileSync(record, 'utf8').replace(/expires: .*/g, `expires: ${ends.toISOString().slice(0, 19)}Z`))
await start()
check(await soon(() => live(a), 10000), 'the page is live under a session about to run out')
check((await soon(() => atLogin(a))) && Date.now() >= ends.getTime() - 1000, 'and shows the login when it does')

// a new password.
await signIn(a)
must(await soon(() => live(a)), 'signed in before the password changes')
const refused = setPassword('another check password')
check(refused.status === 1 && `${refused.stdout}${refused.stderr}`.includes('already running'), 'the password command refuses while central runs')
await stop()
check(setPassword('another check password', '').status === 0, 'and changes it once central is stopped, keeping the username')
await start()
check(await soon(() => atLogin(a), 20000), 'the page signed in before shows the login')
await signIn(a)
check(await soon(() => a.getByRole('alert').isVisible()), 'the old password is refused')
await signIn(a, 'another check password')
check(await soon(() => live(a)), 'the new one is taken')

// what central logged.
const log = earlyLog()
const last = (await a.context().cookies())[0].value
const token = (await (await a.context().request.get(`${origin}/api/session`)).json()).csrf
const secrets = { password, 'the new password': 'another check password', username, 'a cookie': cookie.value, 'the last cookie': last, 'a token': token }
const logged = Object.entries(secrets).filter(([, value]) => !value || log.includes(value)).map(([what]) => what)
check(log.includes('signed in') && logged.length === 0, `central's log has its sign-ins and none of their secrets${logged.length ? `: ${logged.join(', ')}` : ''}`)
check(existsSync(join(t.dir, 'xdg/state/mega/mega.log')), "beside the standalone mega's own")

await local.reload()
check(await soon(() => local.getByText('mega runs Claude Code, Codex and pi').isVisible()), 'the standalone page still opens directly')

await stop()
proxy.close()
await t.done()
