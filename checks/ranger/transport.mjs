// browser check: a project's Ranger through its environment, with the real
// Ranger (stage 2 of the ranger-in-mega card).
//
//   node checks/ranger/transport.mjs
//
// it exports the sibling Ranger checkout's HEAD (RANGER_SRC, default
// ../ranger beside mega) into scratch, with that checkout's built ui/dist,
// and builds it there; RANGER_BIN names a built binary instead. the
// checkout itself is only read and nothing is installed. make checks never
// runs this: it lives below checks/ and needs a real Ranger.
//
// a central of its own, behind its HTTPS front end, and three machines:
// fortyfive and twentytwo run the real Ranger, each with a v2 project called
// shared in a checkout of its own, and fortyfive also a v1 board (the
// default in its Ranger's config) and later a broken v2 checkout; eleven has
// Ranger off. twentytwo reaches central through a relay that can be cut. the
// suite's own mega has Ranger on, with no binary, so it is not running.
//
// a disposable host page stands in for mega's pane: Playwright serves it at
// /ranger-host.html on the page's own origin, the machine's or central's.
// it reads the manifest, imports Ranger's module from the project's
// namespace and mounts it with a fetch that adds central's token and the
// view it was opened from to a change, as mega's page does for an action.
//
// it checks reads, searches, edits, saves, moves and conflicts locally and
// through central; that each machine's project answers for its own
// checkout; that a mismatched inner project, the index and the standalone
// page never reach Ranger; disabled, not running and disconnected
// environments; a stale view and a lost answer, never repeated; and
// attachments shown in place and downloaded, with their bytes. it saves
// shots/{local-item,central-item,central-board,retry}.png.
//
// RANGER_TRANSPORT_FIREFOX names a Firefox build Playwright drives (Gecko, as
// the operator's LibreWolf is), to run the pages there instead of in the
// suite's Chromium; probes/ranger/README.md says how to get one into scratch.
import { execFileSync } from 'node:child_process'
import { chmodSync, cpSync, existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crc32, deflateSync } from 'node:zlib'

process.env.MEGA_CHECK_PORT ??= '18640'
process.env.MEGA_CHECKS_DIR ??= join(tmpdir(), 'mega-ranger-checks')

const { central, username } = await import('../lib/central.mjs')
const { front, relay } = await import('../lib/front.mjs')
const { checkPort, requireScratchPort, suite, until } = await import('../lib/mega.mjs')

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4, 5, 6]) await requireScratchPort(at(n))

const gecko = process.env.RANGER_TRANSPORT_FIREFOX
const t = await suite(`ranger-transport${gecko ? '-firefox' : ''}`, { ranger: true })
const { check, must } = t
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// the real Ranger, built from the sibling checkout's HEAD.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let real = process.env.RANGER_BIN
if (!real) {
  const src = resolve(process.env.RANGER_SRC || join(repo, '../ranger'))
  if (!existsSync(join(src, 'ui/dist/embed/manifest.json'))) {
    console.error(`cannot run: no built ui/dist with its embed/ in '${src}'; build Ranger's UI there first`)
    process.exit(3)
  }
  const built = join(t.dir, 'ranger-src')
  mkdirSync(built)
  execFileSync('sh', ['-c', `git -C "$1" archive HEAD | tar -x -C "$2"`, 'sh', src, built])
  cpSync(join(src, 'ui/dist'), join(built, 'ui/dist'), { recursive: true })
  real = join(t.dir, 'ranger-bin/ranger')
  execFileSync('go', ['build', '-o', real, './cmd/ranger'], { cwd: built, stdio: 'inherit' })
  t.say(`built Ranger ${execFileSync('git', ['-C', src, 'rev-parse', '--short=8', 'HEAD'], { encoding: 'utf8' }).trim()} into ${real}`)
}
// each machine finds Ranger at a path of its own, which a step can replace.
const rangerAt = (machine) => {
  const path = join(t.dir, 'rangers', machine, 'ranger')
  mkdirSync(dirname(path), { recursive: true })
  symlinkSync(real, path)
  return path
}
const replaceRanger = (path, script) => {
  if (script) {
    writeFileSync(`${path}.new`, script)
    chmodSync(`${path}.new`, 0o755)
  } else {
    symlinkSync(real, `${path}.new`)
  }
  renameSync(`${path}.new`, path)
}

// fixtures. a PNG of a size each machine has its own of, so an image shows
// which checkout it came from.
const png = (w, h, rgb) => {
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const len = Buffer.alloc(4)
    len.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(body))
    return Buffer.concat([len, body, crc])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(w, 0)
  head.writeUInt32BE(h, 4)
  head[8] = 8
  head[9] = 2
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w * 3 }, (_, i) => rgb[i % 3]))])
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array(h).fill(row)))), chunk('IEND', Buffer.alloc(0))])
}
const size = { fortyfive: [3, 2], twentytwo: [5, 4] }
const svgOf = (machine) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size[machine][0] * 10}" height="20"><script>parent.svgRan = "${machine}"</script><rect width="100%" height="100%" fill="teal"/></svg>\n`
const htmlOf = (machine) => `<!doctype html><title>page</title><script>window.opener && (window.opener.htmlRan = "${machine}")</script><p>${machine}</p>\n`
const dataOf = (machine) => Buffer.from([0, 1, 2, 255, ...Buffer.from(machine)])
const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@invalid', ...args], { cwd: root })
const write = (root, rel, content) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), content)
}
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')
const created = '2026-12-21'
const v2 = (title, state, body) => `---\ntitle: ${title}\nstate: ${state}\ncreated: ${created}\nsince: ${created}\ntags: [story, beacon]\n---\n\n${body}\n`
const v1 = (title, state, body) => `---\ntitle: ${title}\nstate: ${state}\ncreated: ${created}\n---\n\n${body}\n`

const shared = (machine) => {
  const root = t.checkout(`${machine}/shared`, { git: true })
  const slugs = ['the-shared-card', 'compass-rose', 'lantern-one', 'lantern-two']
  write(root, 'docs/future/.ranger/version.yaml', 'version: 2\n')
  write(root, 'docs/future/.ranger/order.yaml', slugs.map((s) => `- ${s}\n`).join(''))
  write(
    root,
    'docs/future/the-shared-card/index.md',
    v2(
      'The shared card',
      'pending',
      `This card lives on ${machine}.\n\n![the diagram](diagram.svg)\n\n[open the diagram](diagram.svg), [the page](page.html), [the data](data.bin) and [the notes](notes.md).`,
    ),
  )
  write(root, 'docs/future/the-shared-card/diagram.svg', svgOf(machine))
  write(root, 'docs/future/the-shared-card/page.html', htmlOf(machine))
  write(root, 'docs/future/the-shared-card/data.bin', dataOf(machine))
  write(root, 'docs/future/the-shared-card/notes.md', `# notes on ${machine}\n`)
  write(root, 'docs/future/the-shared-card/plan.md', '---\nstages:\n  - one\n---\n\nThe plan.\n')
  write(root, 'docs/future/the-shared-card/stages/one.md', `---\nstatus: built\n---\n\nStage one on ${machine}, with its screenshot:\n\n![the screenshot](shot.png)\n`)
  write(root, 'docs/future/the-shared-card/stages/shot.png', png(...size[machine], [200, 80, 20]))
  write(root, 'docs/future/compass-rose/index.md', v2('Compass rose', 'horizon', `No light here, on ${machine}.`))
  write(root, 'docs/future/lantern-one/index.md', v2('Lantern one', 'pending', 'The first lantern.'))
  write(root, 'docs/future/lantern-two/index.md', v2('Lantern two', 'pending', 'The second lantern.'))
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'fixture')
  return root
}
const board = (() => {
  const root = t.checkout('fortyfive/board', { git: true })
  write(root, 'docs/future/roadmap/board-lantern.md', v1('Board lantern', 'horizon', 'A lantern on the board.'))
  write(root, 'docs/future/roadmap/board-compass.md', v1('Board compass', 'horizon', 'A compass on the board.\n\n![the board diagram](images/diagram.svg)'))
  write(root, 'docs/future/roadmap/board-map.md', v1('Board map', 'inbox', 'A map on the board.'))
  write(root, 'docs/future/roadmap/images/diagram.svg', svgOf('fortyfive'))
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'fixture')
  return root
})()
const checkouts = { fortyfive: shared('fortyfive'), twentytwo: shared('twentytwo') }

// central and the machines, as combined's.
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const wire = await relay({ port: at(5), to: at(1) })
process.on('exit', () => wire.close())

const rangers = { fortyfive: rangerAt('fortyfive'), twentytwo: rangerAt('twentytwo') }
const machines = {
  fortyfive: under.machine('fortyfive', at(3), { ranger: rangers.fortyfive }),
  twentytwo: under.machine('twentytwo', at(4), { ranger: rangers.twentytwo }),
  eleven: under.machine('eleven', at(6)),
}
// eleven has Ranger off.
{
  const settings = join(t.dir, 'eleven/mega.yaml')
  writeFileSync(settings, readFileSync(settings, 'utf8').replace(/^ranger:\n {2}enabled: true\n {2}binary: .*\n/m, ''))
  must(!readFileSync(settings, 'utf8').includes('ranger:'), 'eleven’s config has no Ranger')
}

// pages: the suite's Chromium, or a Firefox.
let open = t.page
const geckoErrors = []
if (gecko) {
  const { firefox } = await import('playwright')
  const browser = await firefox.launch({ executablePath: gecko })
  process.on('exit', () => browser.close().catch(() => {}))
  open = async ({ fixtureTLS = false, beside } = {}) => {
    const ctx = beside ? beside.context() : await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: fixtureTLS })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => geckoErrors.push(String(e)))
    return p
  }
}
const browserPage = await open({ fixtureTLS: true })
await browserPage.goto(origin)
await browserPage.getByLabel('Username').fill(username)
await browserPage.getByLabel('Password').fill(password)
await browserPage.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => browserPage.getByText('No environments yet.').isVisible()), 'central opens signed in')
const signedIn = browserPage.context()
const { csrf } = await (await signedIn.request.get(`${origin}/api/session`)).json()
const ask = (method, path, data, headers = {}) => signedIn.request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf, ...headers }, data, failOnStatusCode: false })

const post = async (name, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const project = {}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await (await ask('POST', '/api/environments', { name })).json()
  must(m.enroll(`mega enroll localhost:${at(1)}`, token).status === 0, `${name} enrolls`)
  if (name === 'twentytwo') m.through(at(5))
  await m.start()
}
project.board = (await post('fortyfive', '/api/projects', { name: 'board', checkout: board })).id
project.fortyfive = (await post('fortyfive', '/api/projects', { name: 'shared', checkout: checkouts.fortyfive })).id
project.twentytwo = (await post('twentytwo', '/api/projects', { name: 'shared', checkout: checkouts.twentytwo })).id
project.eleven = (await post('eleven', '/api/projects', { name: 'quiet', checkout: t.checkout('eleven/quiet', { git: true }) })).id
const alone = await t.register('alone', t.checkout('alone', { git: true }), { override: false })

const combined = async () => (await ask('GET', '/api/state')).json()
const envOf = async (name) => (await combined()).environments.find((e) => e.name === name)
const live = async (name) => (await envOf(name))?.live === true
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo')) && (await live('eleven'))), 'the three machines are live')
const env = {}
for (const e of (await combined()).environments) env[e.name] = e.id
const outer = { board: `${env.fortyfive}.${project.board}`, fortyfive: `${env.fortyfive}.${project.fortyfive}`, twentytwo: `${env.twentytwo}.${project.twentytwo}`, eleven: `${env.eleven}.${project.eleven}` }
const rangerOn = async (name) => (await (await fetch(`${machines[name].url}/api/version`)).json()).ranger
must(await soon(async () => (await rangerOn('fortyfive'))?.state === 'running' && (await rangerOn('twentytwo'))?.state === 'running', 30000), 'both Rangers run')
must((await rangerOn('eleven')) === undefined, 'eleven runs no Ranger')

// the two ways in: a machine's own page, and central.
const local = (name, id, rest, init = {}) => fetch(`${machines[name].url}/api/projects/${id}/ranger/${rest}`, init)
const central_ = (id, rest) => ask('GET', `/api/projects/${id}/ranger/${rest}`)
const jsonOf = async (r) => (typeof r.json === 'function' ? r.json().catch(() => ({})) : {})

// 1. reads, without the module.
{
  const manifest = await local('fortyfive', project.fortyfive, 'embed/manifest.json')
  const entry = (await manifest.json())['src/embed.tsx']?.file
  const module = await local('fortyfive', project.fortyfive, `embed/${entry}`)
  check(manifest.ok && module.ok && /javascript/.test(module.headers.get('content-type')), `fortyfive’s own page reads the installed module (${entry}, ${module.headers.get('content-type')})`)
  const through = await central_(outer.twentytwo, `embed/${entry}`)
  check(through.ok() && /javascript/.test(through.headers()['content-type']), 'and central reads twentytwo’s, as a module')
}
for (const [where, read] of [
  ['locally', (name, id, rest) => local(name, id, rest)],
  ['through central', (name, id, rest) => central_(outer[name === 'fortyfive' && id === project.board ? 'board' : name], rest)],
]) {
  const v2read = await read('fortyfive', project.fortyfive, `api/v1/projects/${project.fortyfive}/v2/project`)
  const v1read = await read('fortyfive', project.board, `api/v1/projects/${project.board}/v2/project`)
  const status = (r) => (typeof r.status === 'function' ? r.status() : r.status)
  check(status(v2read) === 200 && status(v1read) === 400, `${where}: the convention read is Ranger’s 200 for v2 and 400 for v1 (${status(v2read)}, ${status(v1read)})`)
  const v1body = await jsonOf(v1read)
  check(v1body.code === undefined && JSON.stringify(v1body) !== '{}', `${where}: the 400 is Ranger’s own body: ${JSON.stringify(v1body)}`)
  const search = await read('fortyfive', project.board, `api/v1/projects/${project.board}/search?q=lantern`)
  const found = JSON.stringify(await jsonOf(search))
  check(status(search) === 200 && found.includes('board-lantern.md') && !found.includes('board-compass.md'), `${where}: a v1 search passes its query: ${found}`)
  const other = await read('fortyfive', project.fortyfive, `api/v1/projects/${project.board}/board`)
  const otherBody = await jsonOf(other)
  check(
    status(other) === 404 && otherBody.code === 'not_found' && /another project/.test(otherBody.message),
    `${where}: board’s project named under shared’s namespace is refused by mega before Ranger (${status(other)} ${otherBody.message})`,
  )
  for (const rest of ['api/v1/projects', 'index.html', 'p/' + project.fortyfive, `roadmap/${project.board}/board-map.md`]) {
    const r = await read('fortyfive', project.fortyfive, rest)
    check(status(r) === 404 && (await jsonOf(r)).code === 'not_found', `${where}: ${rest} is not passed (${status(r)})`)
  }
}
for (const name of ['fortyfive', 'twentytwo']) {
  const item = await central_(outer[name], `api/v1/projects/${project[name]}/v2/items/the-shared-card`)
  check(item.ok() && JSON.stringify(await item.json()).includes(`This card lives on ${name}.`), `through central, ${name}’s shared answers from ${name}’s checkout`)
}
{
  const off = await (await fetch(`${machines.eleven.url}/api/projects/${project.eleven}/ranger/embed/manifest.json`)).json()
  const offCentral = await (await central_(outer.eleven, 'embed/manifest.json')).json()
  check(off.code === 'ranger_disabled' && offCentral.code === 'ranger_disabled', `a machine with Ranger off says so, locally and through central (${off.code}, ${offCentral.code})`)
  const stopped = await fetch(`${t.url}/api/projects/${alone.id}/ranger/api/v1/projects/${alone.id}/v2/project`)
  const said = await stopped.json()
  check(stopped.status === 503 && said.code === 'ranger_unavailable' && /not running/.test(said.message), `a Ranger that is not running says why: ${stopped.status} ${said.message}`)
}

// a broken checkout beside a working one, repaired without a restart.
{
  const broken = t.checkout('fortyfive/broken', { git: true })
  write(broken, 'docs/future/.ranger/version.yaml', 'version: 99\n')
  write(broken, 'docs/future/an-item/index.md', v2('An item', 'inbox', 'Broken around it.'))
  project.broken = (await post('fortyfive', '/api/projects', { name: 'broken', checkout: broken })).id
  outer.broken = `${env.fortyfive}.${project.broken}`
  const build = (await rangerOn('fortyfive')).build
  let bad
  await soon(async () => (bad = await central_(outer.broken, `api/v1/projects/${project.broken}/v2/project`)).status() !== 404)
  const badBody = await jsonOf(bad)
  const good = await central_(outer.fortyfive, `api/v1/projects/${project.fortyfive}/v2/project`)
  check(bad.status() !== 200 && bad.status() !== 400 && good.ok(), `a broken checkout answers Ranger’s failure (${bad.status()} ${badBody.message}), and the one beside it answers`)
  write(broken, 'docs/future/.ranger/version.yaml', 'version: 2\n')
  const fixed = await central_(outer.broken, `api/v1/projects/${project.broken}/v2/project`)
  check(fixed.ok() && (await rangerOn('fortyfive')).build === build, 'repaired, it answers with the same Ranger')
}

// a slow checkout leaves the other usable: an item whose index.md is a FIFO
// holds its project's read until something writes it.
{
  const slow = t.checkout('twentytwo/slow', { git: true })
  write(slow, 'docs/future/.ranger/version.yaml', 'version: 2\n')
  write(slow, 'docs/future/.ranger/order.yaml', '- held\n')
  mkdirSync(join(slow, 'docs/future/held'), { recursive: true })
  execFileSync('mkfifo', [join(slow, 'docs/future/held/index.md')])
  project.slow = (await post('twentytwo', '/api/projects', { name: 'slow', checkout: slow })).id
  outer.slow = `${env.twentytwo}.${project.slow}`
  await new Promise((r) => setTimeout(r, 500))
  const held = central_(outer.slow, `api/v1/projects/${project.slow}/v2/project`)
  const begun = Date.now()
  await new Promise((r) => setTimeout(r, 300))
  const other = await central_(outer.twentytwo, `api/v1/projects/${project.twentytwo}/v2/project`)
  check(other.ok() && Date.now() - begun < 3000, `while slow’s read is held, shared on the same machine answers (${Date.now() - begun} ms)`)
  // the FIFO is written once, then a file takes its place for any later read.
  execFileSync('sh', ['-c', `printf '%s' "$1" > "$2"`, 'sh', v2('Held', 'horizon', 'Let go.'), join(slow, 'docs/future/held/index.md')], { timeout: 10000 })
  write(slow, 'docs/future/held/index.md.new', v2('Held', 'horizon', 'Let go.'))
  renameSync(join(slow, 'docs/future/held/index.md.new'), join(slow, 'docs/future/held/index.md'))
  const released = await held
  check(released.status() !== 0, `the held read finishes once its checkout answers (${released.status()})`)
}

// the host: Ranger's module mounted from the project's namespace.
const HOST = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>ranger transport host</title><link rel="icon" href="data:,">
<style>
:root { color-scheme: light; --bg: #fbfaf7; --panel: #efece4; --text: #1d1b16; --muted: #6b6658; --line: #d8d2c4; --accent: #8a4b08; --error: #b3261e; --serif: Georgia, serif; --mono: monospace; }
html, body { margin: 0; height: 100%; background: var(--bg); color: var(--text); }
#pane { height: 100vh; }
</style></head>
<body><div id="pane"></div>
<script type="module">
const asked = new URLSearchParams(location.search)
const id = asked.get('id'), project = asked.get('project'), owner = asked.get('owner')
const base = '/api/projects/' + id + '/ranger/'
const host = (window.host = { log: [], view: '', csrf: '' })
// the view a change is asked from is the one the host read when it opened,
// until it looks again, as a dialog's is.
host.look = async () => {
  if (!owner) return
  host.csrf = (await (await fetch('/api/session')).json()).csrf
  const state = await (await fetch('/api/state')).json()
  host.view = state.run + '.' + state.environments.find((e) => e.id === owner).generation
}
host.fetch = (request) => {
  const url = new URL(request.url)
  host.log.push({ method: request.method, path: url.pathname + url.search })
  if (!owner || request.method === 'GET' || request.method === 'HEAD') return fetch(request)
  const headers = new Headers(request.headers)
  headers.set('Mega-CSRF', host.csrf)
  headers.set('Mega-Generation', host.view)
  return fetch(new Request(request, { headers }))
}
host.load = async () => {
  await host.look()
  const manifest = await (await fetch(base + 'embed/manifest.json', { cache: 'no-store' })).json()
  host.module = await import(base + 'embed/' + manifest['src/embed.tsx'].file)
}
host.mount = async () => {
  const prefix = '#/r/' + id
  if (location.hash !== prefix && !location.hash.startsWith(prefix + '/')) location.hash = prefix
  host.view_ = await host.module.mount(document.getElementById('pane'), { project, hashPrefix: prefix, fetch: host.fetch })
}
</script></body></html>`
const hostOn = async (page) => page.context().route((url) => url.pathname === '/ranger-host.html', (route) => route.fulfill({ contentType: 'text/html; charset=utf-8', body: HOST }))
const opened = async (page, base, id, local, owner, { mount = true } = {}) => {
  const q = new URLSearchParams({ id, project: local, ...(owner ? { owner } : {}) })
  await page.goto(`${base}/ranger-host.html?${q}`)
  await page.waitForFunction(() => window.host)
  await page.evaluate(() => window.host.load())
  if (mount) await page.evaluate(() => window.host.mount())
}
const pane = (page) => page.locator('#pane')
const lane = (p, state) => p.locator('.lane', { has: p.page().locator('h2', { hasText: state }) })
async function drag(page, source, target, { before = false } = {}) {
  const copy = pane(page).locator('.card-overlay')
  const a = await source.boundingBox()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 8, a.y + a.height / 2 + 8, { steps: 4 })
  await copy.waitFor()
  const b = await target.boundingBox()
  await page.mouse.move(b.x + b.width / 2, b.y + (before ? b.height / 4 : Math.min(b.height / 2, 90)), { steps: 15 })
  await page.waitForTimeout(150)
  await page.mouse.up()
  // the copy takes pointer events until it finishes flying back to the card.
  await copy.waitFor({ state: 'detached' })
}
const imageWidth = (img) => img.evaluate((i) => (i.complete ? i.naturalWidth : 0)).catch(() => 0)
const downloaded = async (page, href, { wait = 10000 } = {}) => {
  const tab = await page.context().newPage()
  const [download] = await Promise.all([tab.waitForEvent('download', { timeout: wait }).catch(() => null), tab.goto(href).catch(() => null)])
  const shown = download ? null : await tab.evaluate(() => document.contentType).catch(() => null)
  const bytes = download ? readFileSync(await download.path()) : null
  await tab.close()
  return { download, bytes, shown }
}
const log = (page) => page.evaluate(() => window.host.log)

// 2. the v2 shell and its files, on each way in.
const v2Trip = async (page, where, machine, base, id, local, owner) => {
  await hostOn(page)
  await opened(page, base, id, local, owner)
  const p = pane(page)
  await p.locator('.v2-card', { hasText: 'The shared card' }).locator('.card-link').click()
  await p.getByText(`This card lives on ${machine}.`).waitFor()
  const diagram = p.locator('img[alt="the diagram"]')
  check(await soon(async () => (await imageWidth(diagram)) === size[machine][0] * 10), `${where}: the card’s SVG shows in place, from ${machine}’s checkout (${await imageWidth(diagram)} px)`)
  // the stage has an address of its own, under the plan.
  await p.getByRole('link', { name: 'plan', exact: true }).click()
  await p.locator('.stage-list').getByRole('link', { name: 'one' }).click()
  await p.getByText(`Stage one on ${machine}`).waitFor()
  const shot = p.locator('img[alt="the screenshot"]')
  check(
    (await soon(async () => (await imageWidth(shot)) === size[machine][0])) && new URL(page.url()).hash === `#/r/${id}/i/the-shared-card#stage-one`,
    `${where}: the stage’s PNG shows in place, at the stage’s address (${await imageWidth(shot)} px, ${page.url()})`,
  )
  await p.getByRole('link', { name: 'overview', exact: true }).click()
  await p.getByText(`This card lives on ${machine}.`).waitFor()
  check((await page.evaluate(() => window.svgRan ?? null)) === null, `${where}: the SVG shown as an image runs nothing`)
  await t.shot(page, `${where.replace(/ /g, '-')}-item`)
  const href = async (name) => new URL(await p.getByRole('link', { name, exact: true }).getAttribute('href'), page.url()).href
  for (const [name, file, bytes] of [
    ['open the diagram', 'diagram.svg', Buffer.from(svgOf(machine))],
    ['the page', 'page.html', Buffer.from(htmlOf(machine))],
    ['the data', 'data.bin', dataOf(machine)],
  ]) {
    const url = await href(name)
    const { download, bytes: got, shown } = await downloaded(page, url)
    check(
      download !== null && download.suggestedFilename() === file && got?.equals(bytes),
      `${where}: ${file} opened in a new tab downloads, whole (${download?.suggestedFilename() ?? `shown as ${shown}`}, ${got?.length ?? 0} of ${bytes.length} bytes)`,
    )
  }
  check((await page.evaluate(() => [window.svgRan ?? null, window.htmlRan ?? null])).every((x) => x === null), `${where}: no attachment ran`)
  const notes = await downloaded(page, await href('the notes'), { wait: 2000 })
  check(notes.download === null && notes.shown === 'text/plain', `${where}: Markdown opened directly is text (${notes.shown})`)
  check((await log(page)).some((e) => e.path.endsWith(`/future/${local}/the-shared-card/stages/one.md`)), `${where}: the stage text came through the host’s fetch`)

  const roadmap = () => p.getByRole('link', { name: 'roadmap', exact: true }).click()
  // an edit, saved.
  await roadmap()
  await p.locator('.v2-card', { hasText: 'Compass rose' }).locator('.card-link').click()
  await p.locator('.item-title-row h2', { hasText: 'Compass rose' }).waitFor()
  await p.getByRole('button', { name: 'edit', exact: true }).click()
  await p.locator('#editor-body').fill(`Edited ${where}.`)
  await p.getByRole('button', { name: 'save', exact: true }).click()
  check(await soon(() => read(checkouts[machine], 'docs/future/compass-rose/index.md').includes(`Edited ${where}.`)), `${where}: a save changes ${machine}’s checkout`)
  const otherMachine = machine === 'fortyfive' ? 'twentytwo' : 'fortyfive'
  check(!read(checkouts[otherMachine], 'docs/future/compass-rose/index.md').includes(`Edited ${where}.`), `${where}: and not ${otherMachine}’s, of the same name`)

  // a save over an edit made elsewhere.
  await roadmap()
  await p.locator('.v2-card', { hasText: 'Lantern one' }).locator('.card-link').click()
  await p.locator('.item-title-row h2', { hasText: 'Lantern one' }).waitFor()
  await p.getByRole('button', { name: 'edit', exact: true }).click()
  const elsewhere = v2('Lantern one', 'pending', `Changed by another hand on ${machine}.`)
  write(checkouts[machine], 'docs/future/lantern-one/index.md', elsewhere)
  await p.locator('#editor-body').fill('Changed in the embed.')
  await p.getByRole('button', { name: 'save', exact: true }).click()
  check(
    await soon(() => p.getByText('The file changed on disk. Your unsaved draft is still open.').isVisible()),
    `${where}: a save over an edit made elsewhere is Ranger’s conflict, with the draft open`,
  )
  check(read(checkouts[machine], 'docs/future/lantern-one/index.md') === elsewhere, `${where}: and the other hand’s bytes stay`)
  await p.getByRole('button', { name: 'cancel', exact: true }).click()
  await roadmap()

  // rank within pending, then change lanes.
  const lantern = p.locator('.v2-card', { hasText: 'Lantern two' })
  await lantern.waitFor()
  const order = 'docs/future/.ranger/order.yaml'
  const otherOrder = read(checkouts[otherMachine], order)
  await drag(page, lantern, p.locator('.v2-card', { hasText: 'Lantern one' }), { before: true })
  check(await soon(() => read(checkouts[machine], order).includes('- lantern-two\n- lantern-one\n')), `${where}: dragging Lantern two before Lantern one changes ${machine}’s order`)
  check((await log(page)).some((e) => e.method === 'POST' && e.path.endsWith(`/api/v1/projects/${local}/v2/order/place`)) && read(checkouts[otherMachine], order) === otherOrder, `${where}: the placement goes through the host and leaves ${otherMachine}’s order alone`)
  await drag(page, lantern, lane(p, 'horizon').locator('h2'))
  check(await soon(() => read(checkouts[machine], 'docs/future/lantern-two/index.md').includes('state: horizon')), `${where}: a card dragged to another lane moves in ${machine}’s checkout`)
}

const fortyfivePage = await open()
await v2Trip(fortyfivePage, 'local', 'fortyfive', machines.fortyfive.url, project.fortyfive, project.fortyfive, null)
const twentytwoPage = await open({ fixtureTLS: true, beside: browserPage })
await v2Trip(twentytwoPage, 'central', 'twentytwo', origin, outer.twentytwo, project.twentytwo, env.twentytwo)

// 3. the v1 board through central: search, a diagram, moves and a conflict.
{
  const page = await open({ fixtureTLS: true, beside: browserPage })
  await hostOn(page)
  await opened(page, origin, outer.board, project.board, env.fortyfive)
  const p = pane(page)
  await p.locator('.card', { hasText: 'Board lantern' }).waitFor()
  check((await p.locator('.board').count()) === 1, 'central: the v1 project opens Ranger’s board, from the convention read’s 400')
  await p.locator('.search-box').fill('lantern')
  await p.locator('.card', { hasText: 'Board compass' }).waitFor({ state: 'detached' })
  check((await log(page)).some((e) => e.path.endsWith(`/api/v1/projects/${project.board}/search?q=lantern`)), 'central: the board’s search passes its query')
  await p.locator('.search-box').press('Escape')
  await p.locator('.card', { hasText: 'Board compass' }).click()
  const svg = p.locator('.modal-item img[alt="the board diagram"]')
  check(await soon(async () => (await imageWidth(svg)) === 30), 'central: a v1 card’s SVG diagram shows in place')
  await t.shot(page, 'central-board')
  await page.keyboard.press('Escape')
  await p.locator('.modal-item').waitFor({ state: 'detached' })
  await drag(page, p.locator('.card', { hasText: 'Board map' }), lane(p, 'researching'))
  check(await soon(() => read(board, 'docs/future/roadmap/board-map.md').includes('state: researching')), 'central: a v1 card dragged to another lane moves')

  // a move from a read made before an edit elsewhere: Ranger's conflict.
  const boardRead = await page.evaluate(async (b) => (await window.host.fetch(new Request(b))).json(), `/api/projects/${outer.board}/ranger/api/v1/projects/${project.board}/board`)
  const card = boardRead.lanes.flatMap((l) => l.cards).find((c) => c.filename === 'board-lantern.md')
  write(board, 'docs/future/roadmap/board-lantern.md', v1('Board lantern', 'horizon', 'Edited elsewhere before the move.'))
  const moved = await page.evaluate(
    async ([url, body]) => {
      const r = await window.host.fetch(new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body }))
      return { status: r.status, body: await r.json() }
    },
    [`/api/projects/${outer.board}/ranger/api/v1/projects/${project.board}/items/board-lantern.md/state`, JSON.stringify({ state: 'researching', expectedHash: card.hash, expectedOrderVersion: boardRead.orderVersion })],
  )
  check(moved.status === 409 && moved.body.reason === 'item_conflict' && read(board, 'docs/future/roadmap/board-lantern.md').includes('state: horizon'), `central: a move over an edit made elsewhere is Ranger’s conflict (${moved.status} ${moved.body.reason})`)
  await page.close()
}

// 4. a lost answer: the move is made, and its answer is lost on the way
// back, which central answers as outcome_unknown. Ranger says so, and
// nothing asks it again.
{
  const page = twentytwoPage
  const p = pane(page)
  const path = `/api/projects/${outer.twentytwo}/ranger/api/v1/projects/${project.twentytwo}/v2/items/compass-rose/state`
  let reached = 0
  await page.route(`**${path}`, async (route) => {
    reached++
    await route.fetch()
    await route.fulfill({ status: 502, json: { code: 'outcome_unknown', message: 'the answer from the machine was lost, so whether it was done is not known; check before asking again' } })
  })
  await p.locator('.v2-card', { hasText: 'Compass rose' }).waitFor()
  await drag(page, p.locator('.v2-card', { hasText: 'Compass rose' }), lane(p, 'pending').locator('h2'))
  check(await soon(() => read(checkouts.twentytwo, 'docs/future/compass-rose/index.md').includes('state: pending')), 'a move whose answer is lost was made')
  check(await soon(() => p.getByText(/whether it was done is not known/).isVisible()), 'and Ranger shows central’s answer, that the outcome is not known')
  await page.waitForTimeout(5000)
  const sent = (await log(page)).filter((e) => e.method === 'POST' && e.path === path).length
  check(reached === 1 && sent === 1, `and was asked once, never again (${reached} reached central, ${sent} sent)`)
  await page.unroute(`**${path}`)
}

// 5. twentytwo cut: a read refused, fortyfive answering, an open draft asked
// from a view gone stale, and a convention read that waits for a retry.
{
  const page = twentytwoPage
  const p = pane(page)
  await p.locator('.v2-card', { hasText: 'Lantern two' }).locator('.card-link').click()
  await p.locator('.item-title-row h2', { hasText: 'Lantern two' }).waitFor()
  await p.getByRole('button', { name: 'edit', exact: true }).click()
  await p.locator('#editor-body').fill('Saved across a break.')
  const later = await open({ fixtureTLS: true, beside: browserPage })
  await opened(later, origin, outer.twentytwo, project.twentytwo, env.twentytwo, { mount: false })
  wire.lose()
  must(await soon(async () => !(await live('twentytwo')), 60000), 'twentytwo’s link lost, and central says so')
  const cut = await central_(outer.twentytwo, `api/v1/projects/${project.twentytwo}/v2/project`)
  check(cut.status() === 503 && (await jsonOf(cut)).code === 'environment_not_live', `a read on twentytwo is refused (${cut.status()})`)
  const still = await central_(outer.fortyfive, `api/v1/projects/${project.fortyfive}/v2/project`)
  check(still.ok(), 'and fortyfive’s still answers')
  await later.evaluate(() => window.host.mount())
  const retry = pane(later).getByRole('button', { name: 'retry' })
  check(await soon(() => retry.isVisible()), 'a convention read while twentytwo is away shows Ranger’s retry, and no shell')
  check((await pane(later).locator('.board, .v2-header').count()) === 0, 'neither convention is opened')
  await t.shot(later, 'retry')
  wire.restore()
  must(await soon(() => live('twentytwo'), 60000), 'twentytwo’s link back')
  const before = read(checkouts.twentytwo, 'docs/future/lantern-two/index.md')
  await p.getByRole('button', { name: 'save', exact: true }).click()
  check(await soon(() => p.getByText(/out of date/).isVisible()), 'a save asked from the view before the break is refused as stale, with the draft open')
  check(read(checkouts.twentytwo, 'docs/future/lantern-two/index.md') === before && (await p.locator('#editor-body').inputValue()) === 'Saved across a break.', 'and nothing reached twentytwo')
  await page.evaluate(() => window.host.look())
  await p.getByRole('button', { name: 'save', exact: true }).click()
  check(await soon(() => read(checkouts.twentytwo, 'docs/future/lantern-two/index.md').includes('Saved across a break.')), 'asked again from the live view, it saves')
  await retry.click()
  check(await soon(() => pane(later).locator('.v2-card', { hasText: 'The shared card' }).isVisible()), 'retry once twentytwo is back opens the v2 shell')
  await later.close()
}

// 6. fortyfive's Ranger stopped: a read says so, and its retry works once
// it is started again.
{
  replaceRanger(rangers.fortyfive, '#!/bin/sh\necho "error: this Ranger is broken for the check" >&2\nexit 1\n')
  const restarted = await (await fetch(`${machines.fortyfive.url}/api/ranger/restart`, { method: 'POST' })).json()
  const r = await central_(outer.fortyfive, `api/v1/projects/${project.fortyfive}/v2/project`)
  const said = await jsonOf(r)
  check(restarted.state === 'failed' && r.status() === 503 && said.code === 'ranger_unavailable' && /broken for the check/.test(said.message), `through central, a Ranger that failed says why (${r.status()} ${said.message})`)
  replaceRanger(rangers.fortyfive)
  const started = await (await fetch(`${machines.fortyfive.url}/api/ranger/start`, { method: 'POST' })).json()
  const back = await central_(outer.fortyfive, `api/v1/projects/${project.fortyfive}/v2/project`)
  check(started.state === 'running' && back.ok(), 'started again, it answers')
}

if (gecko) check(geckoErrors.length === 0, `no page errors in Firefox${geckoErrors.length ? `: ${geckoErrors.join('; ')}` : ''}`)
for (const name of ['fortyfive', 'twentytwo', 'eleven']) await machines[name].stop()
await under.stop()
await t.done()
