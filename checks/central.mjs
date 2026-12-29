// browser check: central's page, from signing in to signing out, behind an
// HTTPS front end, and two machines enrolling with it.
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
// - two megas of the suite's own enrolling with the page's tokens and 'mega
//   enroll', one while it runs and one before it starts, with a connection
//   lost while a token is up; a name refused, a machine renamed, and central
//   restarted with both coming back;
// - central shut down from its page, after a confirmation and an answer that
//   never comes, and another build started in its place: a clean exit, the
//   machines working on, the same tab under the same sign-in, both machines
//   back and the new build shown, with how long ago it was made;
// - a machine stopped, revoked while away and turned away on its return, and
//   one revoked while connected, its own page still working. a machine of
//   another protocol is shown from a state read made up for it;
// - the suite's standalone mega, never enrolled, having dialed nothing;
// - central's log, a file of its own, holding no password, username, cookie
//   or token;
// - no page errors and nothing fetched off loopback.
//
// it saves shots/{login,login-dark,refused,environments,environments-dark,
// add,token,joined,two,two-dark,last-known,shut-down-central,central-down,
// next-build,revoke,mismatched}.png.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, repo, requireScratchPort, suite, until } from './lib/mega.mjs'

const centralPort = checkPort() + 1
const frontPort = checkPort() + 2
const machinePorts = { fortyfive: checkPort() + 3, twentytwo: checkPort() + 4 }
for (const port of [centralPort, frontPort, ...Object.values(machinePorts)]) await requireScratchPort(port)

const t = await suite('central')
const { check, must } = t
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

// the central under test.
const under = central(t, { port: centralPort, frontPort })
const { origin, key, cert, config, record, env, setPassword, start, stop } = under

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
const live = async (page) => (await heading(page, 'Environments').isVisible()) && (await page.locator('.side-foot .stream-connected').isVisible())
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
const words = (page) => page.locator('.central-page header button .word').count()
check((await a.locator('.central-page header').innerText()).trim() === 'Environments' && (await words(a)) === 0, 'its heading says nothing of the link while it is up, and its controls are glyphs')
check((await a.getByRole('button', { name: 'Add an environment' }).innerText()).trim() === 'Add environment', 'with nothing there yet, adding one is in words')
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
check(/^\{"run":"[0-9a-f]+","session":"[0-9a-f]+"\}\s*$/.test(String(seen.sockets[0]?.frames[0])), "the socket's first message names the session and this run of central")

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

const dialog = a.getByRole('dialog')
const row = (page, name) => page.getByRole('list', { name: 'Environments' }).getByRole('listitem').filter({ hasText: name })
const shows = (page, name, standing) => soon(() => row(page, name).getByText(standing, { exact: true }).isVisible(), 30000)
const tokens = []
const add = async (name) => {
  await a.getByRole('button', { name: 'Add an environment' }).click()
  await dialog.getByLabel('Name').fill(name)
  if (tokens.length === 0) await t.shot(a, 'add')
  await dialog.getByRole('button', { name: 'Get a token' }).click()
  await dialog.locator('.enroll-line').first().waitFor()
  const [command, token] = await dialog.locator('.enroll-line code').allTextContents()
  tokens.push(token)
  return { command, token }
}
// the machines' page has its own address from here: once they hold projects it
// is no longer the page an empty central opens on.
await a.getByRole('button', { name: 'Environments', exact: true }).click()
check(new URL(a.url()).hash === '#/environments', 'the machines have a page of their own, in the side panel’s foot')
const beside = await t.page({ beside: a })
await beside.goto(`${origin}/#/environments`)
must(await soon(() => live(beside)), 'a second tab is open on the Environments page')

const fortyfive = under.machine('fortyfive', machinePorts.fortyfive)
const twentytwo = under.machine('twentytwo', machinePorts.twentytwo)
await fortyfive.start()
let given = await add('fortyfive')
check(given.command === `mega enroll localhost:${centralPort}` && /^[0-9a-f]{64}$/.test(given.token), `adding a machine shows the command to run there (${given.command}) and a token`)
await t.shot(a, 'token')
const said = fortyfive.enroll(given.command, given.token)
must(said.status === 0, `mega enroll takes the token${said.status === 0 ? '' : `: ${said.stdout}${said.stderr}`}`)
check(said.stdout.includes("enrolled as 'fortyfive'") && said.stdout.includes('the running mega has the credential'), 'and the mega running there takes the enrollment up')
check(await soon(() => dialog.getByText('fortyfive has joined.').isVisible()), 'the dialog says the machine has joined, its token gone')
await t.shot(a, 'joined')
await dialog.getByRole('button', { name: 'Close' }).click()
check((await shows(a, 'fortyfive', 'Live')) && (await shows(beside, 'fortyfive', 'Live')), 'and both tabs show it connected')
const used = twentytwo.enroll(given.command, given.token)
check(used.status === 1 && `${used.stdout}${used.stderr}`.includes('has been used'), 'the token is refused a second time')

await a.getByRole('button', { name: 'Add an environment' }).click()
await dialog.getByLabel('Name').fill('FortyFive')
await dialog.getByRole('button', { name: 'Get a token' }).click()
check(await soon(() => dialog.getByRole('alert').getByText("There is already an environment named 'fortyfive'.").isVisible()), 'a name in use is refused in words')
await dialog.getByRole('button', { name: 'Close' }).click()
given = await add('twentytwo')
await mark(a)
proxy.lose()
check(await soon(() => dialog.getByText('Showing last known status.').isVisible()), 'with the connection lost, the open dialog says so')
proxy.restore()
check((await soon(async () => (await live(a)) && !(await dialog.getByText('Showing last known status.').isVisible()), 20000)) && (await same(a)) && (await dialog.getByText(given.token).isVisible()), 'and once it is back the page is where it was, the token still up')
const unstarted = twentytwo.enroll(given.command, given.token)
check(unstarted.status === 0 && unstarted.stdout.includes('when it next starts'), 'a machine whose mega is stopped enrolls, to connect when it starts')
await soon(() => dialog.getByText('twentytwo has joined.').isVisible())
await dialog.getByRole('button', { name: 'Close' }).click()
check(await shows(a, 'twentytwo', 'Offline'), 'and is offline until then')
await twentytwo.start()
check((await shows(a, 'twentytwo', 'Live')) && (await shows(a, 'fortyfive', 'Live')), 'two machines are connected')
await t.shot(a, 'two')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'two-dark')
await a.emulateMedia({ colorScheme: 'light' })

// both machines work in the one folder, and central shows each as its own.
// the combined suite checks what the page makes of it.
const shared = t.checkout('shared')
const read = async (path) => {
  const response = await a.context().request.get(`${origin}${path}`)
  return { status: response.status(), build: response.headers()['mega-interface-build'], body: await response.json() }
}
const combined = async () => (await read('/api/state')).body
const named = (state, name) => state.environments.find((e) => e.name === name)
const post = async (m, path, body) => (await fetch(`${m.url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).json()
const work = {}
for (const [name, m] of Object.entries({ fortyfive, twentytwo })) {
  const project = await post(m, '/api/projects', { name: 'shared', checkout: shared })
  const conversation = await post(m, `/api/projects/${project.id}/conversations`, { harness: 'codex', prompt: `hello from ${name}`, name })
  work[name] = { project: project.id, conversation: conversation.id }
}
check(await soon(async () => (await combined()).needs_you.length === 2), 'a reply on each machine puts both conversations in central’s one list')
let all = await combined()
const ids = Object.fromEntries(['fortyfive', 'twentytwo'].map((name) => [name, `${named(all, name).id}.${work[name].conversation}`]))
check(named(all, 'fortyfive').live && named(all, 'twentytwo').live && JSON.stringify(all.needs_you) === JSON.stringify([ids.fortyfive, ids.twentytwo]), 'both machines are live, and the older reply comes first')
check(all.projects.length === 2 && all.projects.every((p) => p.checkout === shared && p.id === `${p.owner}.${work[all.environments.find((e) => e.id === p.owner).name].project}`), 'one folder on two machines is two projects, each named with its machine')
for (const name of ['fortyfive', 'twentytwo']) {
  const { status, body } = await read(`/api/conversations/${ids[name]}/events`)
  check(status === 200 && body.events.some((e) => e.kind === 'user' && e.text === `hello from ${name}`), `the history of ${name}'s conversation comes from ${name}`)
}
const version = await read('/api/version')
check(version.status === 200 && version.body.log_file.endsWith('central.log') && (await read(`/api/environments/${named(all, 'twentytwo').id}/version`)).body.name === 'twentytwo' && (await read('/api/state')).build === version.body.interface, 'central and a machine each answer for their own build')
check(seen.sockets.at(-1).frames.map((f) => JSON.parse(f)).some((f) => f.event && f.conversation_id === ids.twentytwo && f.owner === named(all, 'twentytwo').id && f.generation === named(all, 'twentytwo').generation), 'the open page heard it happen, as that machine’s')

const stored = await a.evaluate(() => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, location.href]))
check(tokens.every((token) => !stored.includes(token)), 'no token is kept in browser storage or the address')

// a machine's own page, opened from its place in the list, has its controls.
const openMachine = async (name) => {
  await row(a, name).getByRole('link').click()
  await a.getByRole('heading', { level: 1, name, exact: true }).waitFor()
}
await openMachine('twentytwo')
const address = a.url()
check(address.endsWith(`#/environments/${named(all, 'twentytwo').id}`), 'a machine’s page is at its enrollment’s address')
await a.getByRole('button', { name: 'Rename twentytwo' }).click()
await a.getByLabel('Environment name').fill('the other desk')
await a.getByRole('button', { name: 'Rename twentytwo' }).click()
check((await soon(() => a.getByRole('heading', { level: 1, name: 'the other desk' }).isVisible())) && a.url() === address, 'renamed, its page is at the same address')
await a.getByRole('link', { name: 'Environments', exact: true }).click()
check((await shows(a, 'the other desk', 'Live')) && (await shows(beside, 'the other desk', 'Live')), 'a machine is renamed in both tabs, still connected')
await stop()
check((await soon(() => a.locator('.stale-bar').getByText('Showing last known status.').isVisible())) && (await row(a, 'fortyfive').getByText(/^Last known: /).isVisible()), 'with central stopped, the page says it is last known, and so does each machine')
await t.shot(a, 'last-known')
await start()
check((await shows(a, 'fortyfive', 'Live')) && (await shows(a, 'the other desk', 'Live')), 'central restarted, both machines come back by themselves')

// central shut down from its page, and another build of it started in its
// place, as its service manager starts whatever is installed. the build says
// it was made three days ago.
check((await a.getByRole('button', { name: 'Add an environment' }).innerText()).trim() === '', 'with machines there, adding another is a glyph')
const next = join(t.dir, 'next-mega')
const stamp = 'github.com/michaelquigley/push/build'
const made = new Date(Date.now() - 3 * 86400000).toISOString().replace(/\.\d+Z$/, 'Z')
execFileSync('go', ['build', '-ldflags', `-X ${stamp}.Version=v9.9.9 -X ${stamp}.Hash=abcdef0123456789 -X ${stamp}.Date=${made}`, '-o', next, './cmd/mega'], { cwd: repo, stdio: 'inherit' })
const down = a.getByRole('button', { name: 'Shut down Central', exact: true })
const confirm = dialog.getByRole('button', { name: 'Shut down Central now' })
const runOf = async () => (await combined()).run
const firstRun = await runOf()
await mark(a)
await down.click()
await t.shot(a, 'shut-down-central')
check((await confirm.innerText()).trim() === 'Shut down', 'Shut down Central asks first, its confirmation in words')
await dialog.getByRole('button', { name: 'Close' }).click()
check((await runOf()) === firstRun && (await live(a)), 'closed, it does nothing')
await a.route('**/api/shutdown', (route) => route.abort())
await down.click()
await confirm.click()
check(await soon(() => a.getByText(/^Whether Central is shutting down is not known: /).isVisible()), 'an answer that never comes is said to be unknown')
check((await runOf()) === firstRun && (await down.isEnabled()), 'and nothing is asked again but by the operator')
await a.unroute('**/api/shutdown')
await a.route('**/api/shutdown', (route) => route.fulfill({ status: 200, body: '' }))
await down.click()
await confirm.click()
check((await soon(() => a.getByText(/^Whether Central is shutting down is not known: what came back was not its answer/).isVisible())) && (await runOf()) === firstRun, 'nor is a success that is not central’s own taken for one')
await a.unroute('**/api/shutdown')
await down.click()
await confirm.click()
check((await under.ended()) === 0, 'confirmed, central exits cleanly')
check(await soon(async () => (await a.getByText(/^Central was asked to shut down at /).isVisible()) && (await a.getByText('Reconnecting').isVisible()) && (await down.isDisabled())) && (await a.locator('.main-error').count()) === 0, 'the page says it asked and waits for it, with no error for what was meant')
await t.shot(a, 'central-down')
const told = await fetch(`${fortyfive.url}/api/conversations/${work.fortyfive.conversation}/prompt`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: 'while central is away' }) })
const meanwhile = async () => (await (await fetch(`${fortyfive.url}/api/conversations/${work.fortyfive.conversation}/events`)).json()).events
check(told.ok && (await soon(async () => ((events) => events.slice(events.findIndex((e) => e.text === 'while central is away')).some((e) => e.kind === 'assistant'))(await meanwhile()))), 'an agent works on meanwhile')
await start(next)
check((await soon(() => live(a), 20000)) && (await same(a)), 'started again, the tab is live under the same sign-in, the same page')
check((await shows(a, 'fortyfive', 'Live')) && (await shows(a, 'the other desk', 'Live')) && (await runOf()) !== firstRun, 'both machines reconnect to the new run')
check(await soon(async () => (await a.getByText(/^Central was asked to shut down at /).count()) === 0), 'and the note of the shutdown goes')
check(await soon(async () => (await a.locator('.side-foot .version-label').innerText()) === 'v9.9.9'), 'the version shown is the new build’s')
await a.locator('.side-foot .version-label').click()
await dialog.locator('.about').waitFor()
const built = dialog.locator('dd[data-built]')
check((await built.innerText()) === '3 days ago' && ((await built.locator('time').getAttribute('title')) ?? '').includes(String(new Date(made).getFullYear())), 'which says how long ago it was built, with the time in its title')
check(!(await dialog.innerText()).includes('This page') && !(await dialog.innerText()).includes('is writing to it'), 'and nothing of a page that is current, or a log that is being written')
await t.shot(a, 'next-build')
await dialog.getByRole('button', { name: 'Close' }).click()

// revoked while away, and while connected.
await twentytwo.stop()
check(await shows(a, 'the other desk', 'Offline'), 'a machine whose mega stops is offline')
all = await combined()
check(!named(all, 'the other desk').live && named(all, 'fortyfive').live && all.projects.length === 2 && JSON.stringify(all.needs_you) === JSON.stringify([ids.fortyfive]), 'what it last reported is still there, and nothing on it waits for the operator')
const away = await read(`/api/conversations/${ids.twentytwo}/events`)
check(away.status === 503 && away.body.code === 'environment_not_live', 'its history is not to be had until it is back')
await openMachine('the other desk')
await a.getByRole('button', { name: 'Revoke the enrollment of the other desk' }).click()
await t.shot(a, 'revoke')
await a.getByRole('button', { name: 'Revoke the other desk' }).click()
check(await soon(() => new URL(a.url()).hash === '#/environments'), 'revoking it returns to the list')
check(await soon(async () => (await row(a, 'the other desk').count()) === 0 && (await row(beside, 'the other desk').count()) === 0), 'revoked while offline, it is gone from both tabs')
await twentytwo.start()
check(await soon(() => twentytwo.log().includes('it was revoked there')), 'and is turned away when it returns')
const credentials = { 'a credential': fortyfive.credential(), "a revoked machine's credential": twentytwo.credential() }
await a.goto(address)
check(await soon(() => a.getByRole('heading', { name: 'Environment unavailable' }).isVisible()), 'and its old address says there is no such machine, not another in its place')
await a.getByRole('link', { name: 'See every environment' }).click()
await openMachine('fortyfive')
await a.getByRole('button', { name: 'Revoke the enrollment of fortyfive' }).click()
await a.getByRole('button', { name: 'Revoke fortyfive' }).click()
check(await soon(() => a.getByText('No environments yet.').isVisible()), 'a connected machine is revoked too')
check(await soon(() => fortyfive.log().includes('it was revoked there')), 'and learns of it')
const own = await t.page()
await own.goto(fortyfive.url)
check(await soon(() => own.getByRole('button', { name: 'shared', exact: false }).first().isVisible()), 'its own page still works, with its work on it')
check([fortyfive, twentytwo].every((m) => [...tokens, ...Object.values(credentials)].every((secret) => !m.log().includes(secret))), "neither machine's log holds a token or a credential")

// a machine of another protocol, which no build here is.
const out = { connected: false, live: false, generation: 0, types: [] }
await beside.route('**/api/state', async (route) => {
  const response = await route.fetch()
  const environments = [{ id: 'a', name: 'fortyfive', mismatched: 3, ...out }, { id: 'b', name: 'twentytwo', mismatched: 1, ...out }]
  await route.fulfill({ response, json: { ...(await response.json()), protocol: 2, environments } })
})
await beside.reload()
check(await shows(beside, 'fortyfive', 'Not connected. It speaks protocol 3 and central speaks 2. Update central.'), 'a machine ahead of central is shown with central to update')
check(await shows(beside, 'twentytwo', 'Not connected. It speaks protocol 1 and central speaks 2. Update mega on twentytwo.'), 'and one behind with itself')
await t.shot(beside, 'mismatched')
await fortyfive.stop()
await twentytwo.stop()
check(!readFileSync(join(t.dir, 'xdg/state/mega/mega.log'), 'utf8').includes('central at') && fortyfive.log().includes('central at'), "the suite's standalone mega, never enrolled, has tried no central")

// what central logged.
const log = earlyLog()
const last = (await a.context().cookies())[0].value
const token = (await (await a.context().request.get(`${origin}/api/session`)).json()).csrf
const secrets = { password, 'the new password': 'another check password', username, 'a cookie': cookie.value, 'the last cookie': last, 'a token': token, ...Object.fromEntries(tokens.map((value, i) => [`enrollment token ${i + 1}`, value])), ...credentials }
const logged = Object.entries(secrets).filter(([, value]) => !value || log.includes(value)).map(([what]) => what)
check(log.includes('signed in') && logged.length === 0, `central's log has its sign-ins and none of their secrets${logged.length ? `: ${logged.join(', ')}` : ''}`)
check(existsSync(join(t.dir, 'xdg/state/mega/mega.log')), "beside the standalone mega's own")

await local.reload()
check(await soon(() => local.getByText('mega runs Claude Code, Codex and pi').isVisible()), 'the standalone page still opens directly')

await stop()
proxy.close()
await t.done()
