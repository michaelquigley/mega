// browser check: the installation rehearsed, with a real nginx in front of
// central running the server block docs/current/mega.md gives the operator
// ("Installing central"), and two machines enrolled as the guide says.
//
//   make checks SUITE=rehearsal
//
// the nginx is the machine's own, else the distribution's package unpacked
// into the checks' scratch (lib/nginx.mjs); one that cannot be had is a check
// that cannot run. the certificates come from a certificate authority made for
// the run, which the machines trust, as an operator's machines trust the CA
// that issues central's. twentytwo's datagrams go through a relay that can be
// cut. a test peer (testdata/peer), built here, stands in for a machine of the
// next protocol.
//
// what it checks:
// - the login set with 'mega central password', and nginx serving the
//   documented block: the sign-in, the page and its stream through it;
// - two machines enrolled with the page's command and token, one while it
//   runs and one before it starts, and both projects in one of central's
//   workspaces;
// - the whole circuit: reading Claude on fortyfive, answering Codex on
//   twentytwo, back to Claude; twentytwo cut off, fortyfive's work finished,
//   a request answered on twentytwo's own page, and once it is back the
//   answer seen once at central; central restarted with neither agent lost
//   and the workspace as it was;
// - the certificate replaced in place, nginx reloaded and central restarted
//   with twentytwo away: the same sign-in, fortyfive's work running on,
//   twentytwo's projects in the workspace still, and both back;
// - a machine of the next protocol turned away and shown so, by central's
//   new certificate, while fortyfive works through central;
// - a 64 KB prompt, larger than nginx's client body buffer, and a large
//   history read slowly, each through whole, with no file in nginx's client
//   body or proxy temporary directories at any time;
// - Show all left partway through nginx: ended in the browser and on the
//   machine, the conversation moved to hearing its events on the same stream;
// - no page errors and nothing fetched off loopback.
//
// it saves shots/{circuit,mismatched}.png.
import { execFileSync, spawn } from 'node:child_process'
import { dirname, join } from 'node:path'
import { central, username } from './lib/central.mjs'
import { relay } from './lib/front.mjs'
import { authority, findNginx, nginx } from './lib/nginx.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('rehearsal')
const { check, must } = t
const bin = findNginx(dirname(t.dir))
const peer = join(t.dir, 'peer')
execFileSync('go', ['build', '-o', peer, './checks/testdata/peer'], { cwd: t.repo, stdio: 'inherit' })

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// central, as the guide installs it: its login from the command line, then
// nginx in front, both with a certificate the run's authority issued.
const ca = authority(join(t.dir, 'ca'))
const key = join(t.dir, 'tls/key.pem')
const cert = join(t.dir, 'tls/cert.pem')
const first = ca.leaf(key, cert)
const under = central(t, { port: at(1), frontPort: at(2), tls: { key, cert, trust: ca.cert } })
const { origin } = under
const password = 'a long rehearsal password'
const set = under.setPassword(password)
must(set.status === 0 && set.stdout.includes('the login is set'), `'mega central password' sets the login${set.status ? `: ${set.stderr}` : ''}`)
await under.start()
const front = await nginx(t, { bin, port: at(2), key, cert, to: at(1) })
check((await front.served()) === first.fingerprint, 'nginx takes the documented server block, and serves the certificate')
const wire = await relay({ port: at(5), to: at(1) })

// the operator's tab, and every stream it opens.
const a = await t.page({ fixtureTLS: true })
const streams = []
a.on('websocket', (ws) => streams.push(ws))
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'signed in through nginx, an empty central opens on its machines’ page')
check(streams.length === 1 && streams[0].url() === `wss://localhost:${at(2)}/api/stream`, 'its stream is upgraded through nginx')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => {
  const r = await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })
  if (!r.ok()) throw new Error(`${method} ${path}: ${r.status()} ${await r.text()}`)
  return r.status() === 204 ? null : r.json()
}
const combined = () => ask('GET', '/api/state')
const standing = async (name) => (await combined()).environments.find((e) => e.name === name)
const live = async (name) => (await standing(name))?.live === true

// two machines, enrolled from the page.
const dialog = a.getByRole('dialog')
const add = async (name) => {
  await a.getByRole('button', { name: 'Add an environment' }).click()
  await dialog.getByLabel('Name').fill(name)
  await dialog.getByRole('button', { name: 'Get a token' }).click()
  await dialog.locator('.enroll-line').first().waitFor()
  const [command, token] = await dialog.locator('.enroll-line code').allTextContents()
  return { command, token }
}
const fortyfive = under.machine('fortyfive', at(3))
const twentytwo = under.machine('twentytwo', at(4))
const machines = { fortyfive, twentytwo }
await fortyfive.start()
let given = await add('fortyfive')
check(given.command === `mega enroll localhost:${at(1)}`, `the page gives the command to run on the machine (${given.command})`)
const firstEnrolled = fortyfive.enroll(given.command, given.token)
must(firstEnrolled.status === 0 && firstEnrolled.stdout.includes('the running mega has the credential'), `the first machine enrolls while it runs, and takes it up at once${firstEnrolled.status ? `: ${firstEnrolled.stderr}` : ''}`)
must(await soon(() => dialog.getByText('fortyfive has joined.').isVisible()), 'and the page says it has joined')
await dialog.getByRole('button', { name: 'Close' }).click()
given = await add('twentytwo')
const secondEnrolled = twentytwo.enroll(given.command, given.token)
must(secondEnrolled.status === 0, `the second enrolls before it starts${secondEnrolled.status ? `: ${secondEnrolled.stderr}` : ''}`)
twentytwo.through(at(5))
await twentytwo.start()
must(await soon(() => dialog.getByText('twentytwo has joined.').isVisible()), 'and joins when it starts')
await dialog.getByRole('button', { name: 'Close' }).click()
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo'))), 'both machines are live')

// each with a project called mega, and work in it.
const post = async (name, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const local = async (name, path) => (await fetch(`${machines[name].url}${path}`)).json()
const project = {}
for (const name of ['fortyfive', 'twentytwo']) project[name] = (await post(name, '/api/projects', { name: 'mega', checkout: t.checkout(`mega-${name}`) })).id
const env = {}
for (const e of (await combined()).environments) env[e.name] = e.id
const q = (name, id) => `${env[name]}.${id}`
const launch = async (name, harness, prompt) => (await post(name, `/api/projects/${project[name]}/conversations`, { harness, prompt })).id
const conv = async (name, id) => (await local(name, '/api/state')).conversations.find((c) => c.id === id)
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c?.state === 'running' && !c.turn_active && c.last_seq > 2)(await conv(name, id)))
const c = {
  claude: await launch('fortyfive', 'claude', 'echo\nThe retry loop backs off now.'),
  codex: await launch('twentytwo', 'codex', 'mcp from-central'),
  away: await launch('twentytwo', 'claude', 'ask'),
}
await rest('fortyfive', c.claude)

// central's workspace, with both, made through nginx; the tab opens on it.
must(await soon(async () => (await combined()).projects.length === 2), 'central has both projects')
const hq = await ask('POST', '/api/workspaces', { name: 'hq' })
for (const name of ['fortyfive', 'twentytwo']) await ask('PUT', `/api/workspaces/${hq.id}/projects/${q(name, project[name])}`)
const members = async () =>
  ((await combined()).workspaces.find((w) => w.id === hq.id)?.members ?? [])
    .map((m) => m.project_id)
    .sort()
    .join()
const arranged = [q('fortyfive', project.fortyfive), q('twentytwo', project.twentytwo)].sort().join()
must((await members()) === arranged, 'both projects are in hq')
await a.goto(`${origin}/?workspace=${hq.id}`)
const nav = a.locator('nav.sidebar')
const projectRow = (name) => nav.locator('.project-row').filter({ has: a.locator('.owner-name', { hasText: name }) })
const both = async () => (await projectRow('fortyfive').count()) === 1 && (await projectRow('twentytwo').count()) === 1
must(await soon(both), 'the tab opens on hq, with the project on each machine')

const openAt = async (name, id) => {
  await a.evaluate((hash) => (window.location.hash = hash), `#/c/${q(name, id)}`)
  await a.locator('.conversation').waitFor()
}
const replies = (page, text) => page.locator('.events .message.assistant', { hasText: text })
const docked = (page) => page.locator('.panel-cluster .docked section.request-card')
const box = a.getByLabel('Reply', { exact: true })
// say sends a prompt from the tab to fortyfive's Claude, once it is at rest
// and the tab is live, with nothing holding its commands.
const say = async (text) => {
  await rest('fortyfive', c.claude)
  await until('the tab to be live', async () => (await a.locator('.stale-bar').count()) === 0 && (await a.locator('.panel-cluster .waits').count()) === 0)
  await box.fill(text)
  await a.keyboard.press('Control+Enter')
}

// the circuit: reading Claude on one, answering Codex on the other, and back.
await openAt('fortyfive', c.claude)
check(await soon(() => replies(a, 'The retry loop backs off now.').isVisible()), 'reading Claude on fortyfive')
await openAt('twentytwo', c.codex)
must(await soon(() => docked(a).first().isVisible()), 'Codex on twentytwo asks to run its tool')
await docked(a).first().getByRole('button', { name: 'Allow', exact: true }).click()
check(await soon(async () => (await docked(a).count()) === 0 && (await replies(a, 'echo: from-central').count()) === 1), 'answered from central, the tool runs')
await openAt('fortyfive', c.claude)
await say('echo\nback on fortyfive')
check(await soon(async () => (await replies(a, 'back on fortyfive').count()) === 1), 'back on Claude, a prompt sent from central is answered')
await t.shot(a, 'circuit')

// twentytwo cut off from central, with a request waiting on it.
const waitingOn = async (id) => (await combined()).needs_you.includes(q('twentytwo', id))
must(await soon(() => waitingOn(c.away)), 'twentytwo’s Claude waits for an answer, at central')
wire.lose()
must(await soon(async () => !(await live('twentytwo')), 45000), 'twentytwo, cut off, is no longer live at central')
await rest('fortyfive', c.claude)
await say('echo\nfinished while twentytwo is away')
check(await soon(async () => (await replies(a, 'finished while twentytwo is away').count()) === 1), 'fortyfive’s work goes on through central')
const own = await t.page()
await own.goto(`${twentytwo.url}/#/c/${c.away}`)
must(await soon(() => docked(own).first().isVisible()), 'twentytwo’s own page has the request')
await docked(own).first().getByRole('button', { name: 'Allow', exact: true }).click()
check(await soon(async () => (await replies(own, 'Answered: allow').count()) === 1), 'answered there, the turn goes on')
await own.close()
wire.restore()
must(await soon(() => live('twentytwo'), 45000), 'twentytwo is live again')
await openAt('twentytwo', c.away)
check(await soon(async () => (await replies(a, 'Answered: allow').count()) === 1), 'and central shows the answer')
check((await replies(a, 'Answered: allow').count()) === 1 && (await docked(a).count()) === 0 && !(await waitingOn(c.away)), 'once, with nothing left to answer')

// central restarted: both agents and the arrangement are as they were.
const running = async () => {
  const states = await Promise.all([conv('fortyfive', c.claude), conv('twentytwo', c.codex), conv('twentytwo', c.away)])
  return states.every((s) => s?.state === 'running')
}
must(await running(), 'every agent is running')
await under.stop()
await under.start()
const login = () => a.getByLabel('Password').isVisible()
check(await soon(async () => (await live('fortyfive')) && (await live('twentytwo')), 30000), 'central restarted, both machines connect again')
check((await running()) && (await members()) === arranged && !(await login()) && (await soon(both)) && new URL(a.url()).search === `?workspace=${hq.id}`, 'neither agent was lost, the tab is still signed in on hq, and hq holds both')

// a renewed certificate, put in place as the guide says: the files replaced,
// nginx reloaded and central restarted, here with twentytwo away.
const second = ca.leaf(key, cert)
front.reload()
check(await soon(async () => (await front.served()) === second.fingerprint), 'reloaded, nginx serves the new certificate')
await twentytwo.stop()
await under.stop()
await under.start()
check(await soon(() => live('fortyfive'), 30000), 'central restarted on it, fortyfive connects again')
check(!(await live('twentytwo')) && (await standing('twentytwo'))?.name === 'twentytwo' && (await members()) === arranged, 'twentytwo, away, is listed by name and keeps its place in hq')
await openAt('fortyfive', c.claude)
await say('echo\nafter the new certificate')
check(await soon(async () => (await replies(a, 'after the new certificate').count()) === 1) && !(await login()), 'the tab, still signed in, works fortyfive’s running Claude')
await twentytwo.start()
check(await soon(() => live('twentytwo'), 30000) && (await members()) === arranged && (await soon(both)), 'twentytwo back, hq shows both again')

// a machine of the next protocol, for twentytwo, while fortyfive works.
// the peer runs beside the suite, never blocking it: the relay twentytwo's
// datagrams go through is the suite's own.
const run = (command, args, env) =>
  new Promise((r) => {
    const p = spawn(command, args, { env })
    let stdout = ''
    let stderr = ''
    p.stdout.on('data', (d) => (stdout += d))
    p.stderr.on('data', (d) => (stderr += d))
    p.on('exit', (status) => r({ status, stdout, stderr }))
  })
await twentytwo.stop()
const turned = await run(peer, [twentytwo.enrollment], twentytwo.env)
check(turned.status === 0 && turned.stdout.includes('this machine speaks protocol 2 and central speaks 1; update central'), `central turns away a machine of the next protocol (${turned.stdout.trim()}${turned.stderr.trim()})`)
check(turned.stdout.includes(`serial ${second.serial}\n`), 'and shows it the new certificate')
await a.getByRole('button', { name: 'Environments', exact: true }).click()
const row = (name) => a.getByRole('list', { name: 'Environments' }).getByRole('listitem').filter({ hasText: name })
check(await soon(() => row('twentytwo').getByText('Not connected. It speaks protocol 2 and central speaks 1. Update central.', { exact: true }).isVisible()), 'the Environments page says which side to update')
await t.shot(a, 'mismatched')
await openAt('fortyfive', c.claude)
await say('echo\nwhile twentytwo is ahead')
check(await soon(async () => (await replies(a, 'while twentytwo is ahead').count()) === 1), 'fortyfive works through central meanwhile')
await twentytwo.start()
check(await soon(() => live('twentytwo'), 30000) && !(await standing('twentytwo')).mismatched, 'twentytwo, of central’s protocol again, is live')

// bodies through nginx, none of them on its disk. a prompt larger than the
// client body buffer, 16 KB here, and within mega's 1 MiB.
const large = `echo\n${'sixty-four kilobytes of prompt '.repeat(2200)}END-OF-PROMPT`
await rest('fortyfive', c.claude)
await say(large)
check(await soon(async () => (await replies(a, 'END-OF-PROMPT').count()) === 1, 30000), `a ${large.length}-byte prompt reaches the machine whole and is answered`)
const sent = (await local('fortyfive', `/api/conversations/${c.claude}/events?turns=1`)).events.filter((e) => e.kind === 'user').map((e) => e.text)
check(sent.includes(large), 'the machine has it as it was typed')

// two histories on fortyfive: one of a few megabytes, to read through slowly,
// and one far larger than everything between the machine and the browser can
// hold, so that a Show all left partway cannot have been written whole.
const history = async (first, turns, size) => {
  const id = await launch('fortyfive', 'claude', `echo\n${first}`)
  await rest('fortyfive', id)
  for (let i = 0; i < turns; i++) {
    await post('fortyfive', `/api/conversations/${id}/prompt`, { text: `echo\nreply ${i} ${'and more of it '.repeat(size)}` })
    await until('the turn to end', async () => (await local('fortyfive', `/api/conversations/${id}/events?turns=1`)).events.some((e) => e.kind === 'assistant' && e.text.startsWith(`reply ${i} `)))
    await rest('fortyfive', id)
  }
  return id
}
const long = await history('a long reply '.repeat(4000), 12, 6000)
const huge = await history('a huge history', 24, 40000)
const cdp = await a.context().newCDPSession(a)
await cdp.send('Network.enable')
const throttle = (bytes) => cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: bytes, uploadThroughput: -1 })
const everything = (id) => (r) => r.url().includes(`${q('fortyfive', id)}/events?before`)
// the machine's account of a Show all, from its slow-request line.
const written = (id) =>
  fortyfive
    .log()
    .split('\n')
    .map((line) => new RegExp(`slow request: 'GET' '(/api/conversations/${id}/events\\?before[^']*)' took [^,]+, (\\d+) bytes`).exec(line))
    .filter(Boolean)
    .map((m) => ({ path: m[1], bytes: Number(m[2]) }))
const size = async (path) => (await (await fetch(`${fortyfive.url}${path}`)).arrayBuffer()).byteLength
const showAll = a.getByRole('button', { name: 'Show the whole history' })

// Show all, left partway: ended in the browser and back to the machine's
// writer, and the conversation moved to hears its events on the same stream.
await openAt('fortyfive', huge)
await showAll.waitFor()
await throttle(64 * 1024)
const opened = streams.length
const answered = a.waitForResponse(everything(huge))
const dropped = a.waitForEvent('requestfailed', everything(huge))
await showAll.click()
await answered
await sleep(1500)
await openAt('fortyfive', c.claude)
check((await dropped).failure().errorText.includes('ABORTED'), 'leaving a large Show all ends it in the browser')
await throttle(-1)
// a writer that finishes within a second leaves no line: it was never held.
check(await soon(async () => written(huge).length === 1, 20000), 'and the machine stops writing it')
const [cut] = written(huge)
const all = cut ? await size(cut.path) : 0
check(cut?.bytes < all, `partway: ${cut?.bytes} of ${all} bytes written`)
await rest('fortyfive', c.claude)
await post('fortyfive', `/api/conversations/${c.claude}/prompt`, { text: 'echo\nheard on the same stream' })
check(await soon(async () => (await replies(a, 'heard on the same stream').count()) === 1), 'the conversation moved to hears its events')
check(streams.length === opened && !streams.at(-1).isClosed(), 'on the stream it had')

// Show all read through to its end, slowly.
await openAt('fortyfive', long)
await showAll.waitFor()
await throttle(128 * 1024)
const finished = a.waitForEvent('requestfinished', everything(long))
const began = Date.now()
await showAll.click()
const done = await finished
const took = Date.now() - began
await throttle(-1)
// central gives the events with its own IDs, so they are compared, not bytes.
const read = new URL(done.url())
const mine = await (await fetch(`${fortyfive.url}${read.pathname.replace(q('fortyfive', long), long)}${read.search}`)).json()
const theirs = JSON.parse(await (await done.response()).text())
const seqs = (r) => r.events.map((e) => e.seq).join()
check(theirs.events.length === mine.events.length && seqs(theirs) === seqs(mine) && took > 2000, `a history of ${(await done.sizes()).responseBodySize} bytes, read slowly, comes whole: ${theirs.events.length} events in ${took} ms`)
check(await soon(() => replies(a, 'a long reply').first().isVisible()), 'and shows from its first turn')

// nothing was ever written to nginx's temporary directories.
await sleep(500)
check(front.created().length === 0, `nginx wrote no temporary body file${front.created().length ? `: ${front.created().join(', ')}` : ''}`)
check(!/buffered to a temporary file/.test(front.errors()), 'nor says it buffered one')

await front.stop()
wire.close()
for (const m of [fortyfive, twentytwo]) await m.stop()
await under.stop()
await t.done()
