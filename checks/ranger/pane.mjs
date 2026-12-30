// browser check: a project's Ranger in mega's main pane, with the real
// Ranger (stage 3 of the ranger-in-mega card).
//
//   RANGER_BIN=<ranger> [RANGER_BIN_B=<another build>] node checks/ranger/pane.mjs
//
// RANGER_BIN names a built Ranger; without it the sibling Ranger checkout's
// HEAD (RANGER_SRC, default ../ranger beside mega) is exported into scratch
// with that checkout's built ui/dist and built there, as transport.mjs does.
// RANGER_BIN_B names a second build, which Restart Ranger installs on
// fortyfive; without it the same binary is restarted. nothing is installed
// and no checkout is changed. make checks never runs this: it lives below
// checks/ and needs a real Ranger.
//
// a central of its own, behind its HTTPS front end, and three machines:
// fortyfive and twentytwo run Ranger, each with a v2 project called shared in
// a checkout of its own, fortyfive also a v1 board and a checkout with no
// roadmap; eleven has Ranger off. twentytwo reaches central through a relay
// that can be cut. the suite's own mega runs Ranger too, over a v2 project of
// its own. everything happens on mega's own page, its navigator and its main
// pane, with Ranger's module loaded through the production transport.
//
// it checks the glyph where Ranger is enabled and nowhere else, with no
// Ranger read to draw the navigator; the heading, its faces, its place over
// Ranger's controls and lanes, its project link and a narrow pane; a saved
// filter, an item edited, Ctrl+/ to answer a request on the other machine
// and the glyph back, with the edit, its cursor, focus and scroll; Save
// returning to the same filtered roadmap on the right machine alone;
// a conflict; a reply half written and a
// conversation scrolled up, kept through a visit to Ranger while more
// output arrives unread, and one at the bottom that follows on return; Back,
// Forward, a reload and an item link opened in another tab; no Ranger reads
// while another view is shown; both palettes and both rail positions; the
// v1 board; a disabled machine, a checkout with no roadmap, a stopped Ranger
// with Retry and a broken link, with the first read's retry and a save from
// a stale view refused and resumed by hand, never repeated; Restart Ranger
// on fortyfive, its binoculars then mounting its new build, while
// twentytwo's edit stays open, and again with its answer slow and the pane open
// before it comes; a project suspended from another tab, the refusal leaving
// an edit open and the suspension closing its pane, shown or hidden, with a
// bookmark and Resume bringing none back; and
// the standalone mega's own page. shots/ holds the screens.
//
// RANGER_PANE_FIREFOX names a Firefox build Playwright drives (Gecko, as the
// operator's LibreWolf is), to run the pages there instead of in the suite's
// Chromium; probes/ranger/README.md says how to get one into scratch.
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, readFileSync, renameSync, symlinkSync, writeFileSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

process.env.MEGA_CHECK_PORT ??= '18660'
process.env.MEGA_CHECKS_DIR ??= join(tmpdir(), 'mega-ranger-checks')

const { central, username } = await import('../lib/central.mjs')
const { front, relay } = await import('../lib/front.mjs')
const { checkPort, requireScratchPort, suite, until } = await import('../lib/mega.mjs')

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4, 5, 6]) await requireScratchPort(at(n))

const gecko = process.env.RANGER_PANE_FIREFOX
const t = await suite(`ranger-pane${gecko ? '-firefox' : ''}`, { ranger: true })
const { check, must } = t
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms))

// the real Ranger, built from the sibling checkout's HEAD unless named.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
let real = process.env.RANGER_BIN
if (!real) {
  const src = resolve(process.env.RANGER_SRC || join(repo, '../ranger'))
  if (!existsSync(join(src, 'ui/dist/embed/manifest.json'))) {
    console.error(`cannot run: no built ui/dist with its embed/ in '${src}'; build Ranger's UI there first, or name a binary in RANGER_BIN`)
    process.exit(3)
  }
  const built = join(t.dir, 'ranger-src')
  mkdirSync(built)
  execFileSync('sh', ['-c', `git -C "$1" archive HEAD | tar -x -C "$2"`, 'sh', src, built])
  cpSync(join(src, 'ui/dist'), join(built, 'ui/dist'), { recursive: true })
  real = join(t.dir, 'ranger-bin/ranger')
  execFileSync('go', ['build', '-o', real, './cmd/ranger'], { cwd: built, stdio: 'inherit' })
}
const realB = process.env.RANGER_BIN_B || real
// each mega finds Ranger at a path of its own, which a step can replace.
const rangerAt = (path) => {
  mkdirSync(dirname(path), { recursive: true })
  symlinkSync(real, path)
  return path
}
const replaceRanger = (path, { script, binary = real } = {}) => {
  if (script) {
    writeFileSync(`${path}.new`, script)
    chmodSync(`${path}.new`, 0o755)
  } else {
    symlinkSync(binary, `${path}.new`)
  }
  renameSync(`${path}.new`, path)
}

// fixtures: a v2 project called shared on each machine, the same slugs with
// each machine's own words. all 40 notes mention lantern, half have the
// beacon tag. Compass rose has the tag alone. long bodies scroll the editor.
const git = (root, ...args) => execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@invalid', ...args], { cwd: root, encoding: 'utf8' })
const write = (root, rel, content) => {
  mkdirSync(dirname(join(root, rel)), { recursive: true })
  writeFileSync(join(root, rel), content)
}
const read = (root, rel) => readFileSync(join(root, rel), 'utf8')
const created = '2026-12-21'
const v2 = (title, state, body, tags = 'spike') => `---\ntitle: ${title}\nstate: ${state}\ncreated: ${created}\nsince: ${created}\ntags: [story, ${tags}]\nsubsystem: [ui]\n---\n\n${body}\n`
const v1 = (title, state, body) => `---\ntitle: ${title}\nstate: ${state}\ncreated: ${created}\n---\n\n${body}\n`
const shared = (machine, at_ = `${machine}/shared`) => {
  const root = t.checkout(at_, { git: true })
  const slugs = ['the-shared-card', 'compass-rose']
  write(root, 'docs/future/the-shared-card/index.md', v2('The shared card', 'pending', `This card lives on ${machine}.`))
  write(root, 'docs/future/compass-rose/index.md', v2('Compass rose', 'horizon', `No light here, on ${machine}.`, 'beacon'))
  for (let i = 1; i <= 40; i++) {
    const n = String(i).padStart(2, '0')
    const tags = i % 2 === 0 ? 'harbor' : 'beacon, harbor'
    const more = Array.from({ length: 30 }, (_, k) => `Paragraph ${k + 1}. ${'A sentence that makes the body longer. '.repeat(4)}`).join('\n\n')
    write(root, `docs/future/note-${n}/index.md`, v2(`Note ${n}`, 'pending', `The lantern swings over the quay. Note ${n} of ${machine}.\n\n${more}`, tags))
    slugs.push(`note-${n}`)
  }
  write(root, 'docs/future/.ranger/version.yaml', 'version: 2\n')
  write(root, 'docs/future/.ranger/metadata.yaml', 'slots:\n  subsystem:\n    many: [ui]\n')
  write(root, 'docs/future/.ranger/order.yaml', slugs.map((s) => `- ${s}\n`).join(''))
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'fixture')
  return root
}
const checkouts = { fortyfive: shared('fortyfive'), twentytwo: shared('twentytwo') }
const board = (() => {
  const root = t.checkout('fortyfive/board', { git: true })
  write(root, 'docs/future/roadmap/board-lantern.md', v1('Board lantern', 'horizon', 'A lantern on the board.'))
  write(root, 'docs/future/roadmap/board-map.md', v1('Board map', 'inbox', 'A map on the board.'))
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'fixture')
  return root
})()
const bare = (() => {
  const root = t.checkout('fortyfive/bare', { git: true })
  write(root, 'README.md', 'No roadmap here.\n')
  git(root, 'add', '-A')
  git(root, 'commit', '-qm', 'fixture')
  return root
})()

// central and the machines, as transport's.
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const wire = await relay({ port: at(5), to: at(1) })
process.on('exit', () => wire.close())
const rangers = { fortyfive: rangerAt(join(t.dir, 'rangers/fortyfive/ranger')), twentytwo: rangerAt(join(t.dir, 'rangers/twentytwo/ranger')) }
const machines = {
  fortyfive: under.machine('fortyfive', at(3), { ranger: rangers.fortyfive }),
  twentytwo: under.machine('twentytwo', at(4), { ranger: rangers.twentytwo }),
  eleven: under.machine('eleven', at(6)),
}
{
  const settings = join(t.dir, 'eleven/mega.yaml')
  writeFileSync(settings, readFileSync(settings, 'utf8').replace(/^ranger:\n {2}enabled: true\n {2}binary: .*\n/m, ''))
  must(!readFileSync(settings, 'utf8').includes('ranger:'), 'eleven’s config has no Ranger')
}

// pages: the suite's Chromium, or a Firefox. every page's errors are kept.
const pageErrors = []
let open = async (o) => {
  const p = await t.page(o)
  p.on('pageerror', (e) => pageErrors.push(String(e)))
  return p
}
if (gecko) {
  const { firefox } = await import('playwright')
  const browser = await firefox.launch({ executablePath: gecko })
  process.on('exit', () => browser.close().catch(() => {}))
  open = async ({ fixtureTLS = false, beside } = {}) => {
    const ctx = beside ? beside.context() : await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: fixtureTLS })
    const p = await ctx.newPage()
    p.on('pageerror', (e) => pageErrors.push(String(e)))
    return p
  }
}
const a = await open({ fixtureTLS: true })
const asked = []
a.on('request', (r) => asked.push({ url: r.url(), method: r.method(), at: Date.now() }))
// each press of the next-waiting key as mega's own handlers hear it.
await a.context().addInitScript(() => {
  window.addEventListener('keydown', (e) => e.ctrlKey && e.code === 'Slash' && (window.__slash = (window.__slash ?? 0) + 1), true)
})
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'central opens signed in')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = (method, path, data) => a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data, failOnStatusCode: false })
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
project.fortyfive = (await post('fortyfive', '/api/projects', { name: 'shared', checkout: checkouts.fortyfive })).id
project.board = (await post('fortyfive', '/api/projects', { name: 'board', checkout: board })).id
project.bare = (await post('fortyfive', '/api/projects', { name: 'bare', checkout: bare })).id
project.twentytwo = (await post('twentytwo', '/api/projects', { name: 'shared', checkout: checkouts.twentytwo })).id
project.eleven = (await post('eleven', '/api/projects', { name: 'quiet', checkout: t.checkout('eleven/quiet', { git: true }) })).id

const combined = async () => (await ask('GET', '/api/state')).json()
const local = async (name, path) => (await fetch(`${machines[name].url}${path}`)).json()
const live = async (name) => (await combined()).environments.find((e) => e.name === name)?.live === true
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo')) && (await live('eleven'))), 'the three machines are live')
const env = {}
for (const e of (await combined()).environments) env[e.name] = e.id
const P = {
  fortyfive: `${env.fortyfive}.${project.fortyfive}`,
  board: `${env.fortyfive}.${project.board}`,
  bare: `${env.fortyfive}.${project.bare}`,
  twentytwo: `${env.twentytwo}.${project.twentytwo}`,
  eleven: `${env.eleven}.${project.eleven}`,
}
const rangerOn = async (name) => (await local(name, '/api/version')).ranger
must(await soon(async () => (await rangerOn('fortyfive'))?.state === 'running' && (await rangerOn('twentytwo'))?.state === 'running', 30000), 'both Rangers run')

// the state names each project's Ranger name where its machine runs Ranger.
{
  const projects = (await combined()).projects
  const name = (id) => projects.find((p) => p.id === id)?.ranger_project
  check(
    name(P.fortyfive) === project.fortyfive && name(P.twentytwo) === project.twentytwo && name(P.bare) === project.bare && name(P.eleven) === undefined,
    `central’s state carries each machine’s own Ranger name, beside the qualified id, and none for eleven (${name(P.fortyfive)}, ${name(P.twentytwo)}, ${name(P.eleven)})`,
  )
}

// conversations: on twentytwo one with a long history, to read; on
// fortyfive one asking for an answer.
const launch = async (name, prompt) => (await post(name, `/api/projects/${project[name]}/conversations`, { harness: 'claude', prompt })).id
const conv = async (name, id) => (await local(name, '/api/state')).conversations.find((c) => c.id === id)
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c && c.state === 'running' && !c.turn_active && c.last_seq > 2)(await conv(name, id)))
const c = {}
c.reading = await launch('twentytwo', 'burst 40')
c.asking = await launch('fortyfive', 'ask')
await rest('twentytwo', c.reading)
must(await soon(async () => (await conv('fortyfive', c.asking))?.pending.length === 1), 'fortyfive’s conversation asks')
const Q = { reading: `${env.twentytwo}.${c.reading}`, asking: `${env.fortyfive}.${c.asking}` }

// the parts of the page.
const nav = () => a.locator('nav.sidebar')
const projectRow = (machine, name = 'shared') =>
  nav()
    .locator('.project-row')
    .filter({ has: a.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
    .filter({ has: a.locator('.owner-name', { hasText: machine }) })
const glyph = (machine, name) => projectRow(machine, name).getByRole('button', { name: 'Ranger', exact: true })
const pane = (id) => a.locator(`[data-ranger-pane="${id}"]`)
const R = (id) => pane(id).locator('.ranger-host')
const hash = () => new URL(a.url()).hash
const openAt = (h) => a.evaluate((x) => (window.location.hash = x), h)
const box = a.getByLabel('Reply', { exact: true })
const rangerReads = (since, id) => asked.filter((r) => r.at >= since && r.url.includes(`/api/projects/${id}/ranger/api/`)).length
const hasKeys = (locator) => locator.evaluate((el) => el.getRootNode().activeElement === el && document.activeElement === el.getRootNode().host)
const slashes = () => a.evaluate(() => window.__slash ?? 0)
const scrollerTop = (locator) => locator.evaluate((e) => e.scrollTop)
// a pane's heading as drawn: how far in from the pane's edges it stands, its
// faces, and where first, Ranger's own first control or lane, begins.
const headingOf = async (paneAt, ...firsts) => {
  const drawn = await paneAt.evaluate((el) => {
    const edge = el.getBoundingClientRect()
    const head = el.querySelector('.ranger-head')
    const name = head.querySelector('.head-project')
    const mark = head.querySelector('.ranger-mark')
    const machine = head.querySelector('.owner-name')
    const face = (e) => ((s) => `${s.fontSize} ${s.fontWeight} ${s.fontFamily.split(',')[0].replace(/["']/g, '')}`)(getComputedStyle(e))
    const box = (e) => ((b) => ({ left: b.left - edge.left, right: edge.right - b.right, top: b.top, bottom: b.bottom }))(e.getBoundingClientRect())
    return {
      name: { ...box(name), face: face(name), lines: Math.round(name.getBoundingClientRect().height / 25) },
      machine: machine && { ...box(machine), face: face(machine), text: machine.innerText, whole: machine.scrollWidth <= machine.clientWidth },
      mark: { ...box(mark), text: mark.innerText.trim(), glyph: mark.querySelectorAll('svg').length, controls: mark.querySelectorAll('a, button').length + (mark.closest('a, button') ? 1 : 0), muted: getComputedStyle(mark).color === getComputedStyle(head.querySelector('.owner-name') ?? mark).color },
      line: getComputedStyle(head).borderBottomWidth,
      height: head.getBoundingClientRect().height,
      fits: head.scrollWidth <= head.clientWidth,
      edge: edge.left,
    }
  })
  drawn.firsts = []
  for (const first of firsts) drawn.firsts.push(Math.round((await first.boundingBox()).x - drawn.edge))
  return drawn
}

// 1. the navigator: the glyph wherever Ranger is enabled, and drawing it
// asks Ranger nothing.
must(await soon(async () => (await projectRow('twentytwo').count()) === 1 && (await projectRow('fortyfive').count()) === 1 && (await projectRow('eleven', 'quiet').count()) === 1), 'the tree lists every project')
check(
  (await glyph('fortyfive').count()) === 1 && (await glyph('twentytwo').count()) === 1 && (await glyph('fortyfive', 'bare').count()) === 1 && (await glyph('eleven', 'quiet').count()) === 0,
  'the binoculars are on every project of a machine running Ranger, the one with no roadmap too, and on none of eleven’s',
)
check(asked.every((r) => !r.url.includes('/ranger/')), `drawing the navigator asked Ranger nothing (${asked.filter((r) => r.url.includes('/ranger/')).length} requests)`)
await t.shot(a, 'navigator')

// 2. read twentytwo's conversation at its newest output, so nothing waits
// there, then open twentytwo's Ranger.
await openAt(`#/c/${Q.reading}`)
must(await soon(async () => (await conv('twentytwo', c.reading)).read_seq === (await conv('twentytwo', c.reading)).last_seq), 'twentytwo’s conversation is read at its newest output')
let since = Date.now()
await glyph('twentytwo').click()
const T = R(P.twentytwo)
must(await soon(async () => (await T.locator('.surface-nav').count()) === 1, 30000), `the glyph opens twentytwo’s Ranger in the main pane (${hash()})`)
const roadmapHash = `#/r/${P.twentytwo}?filter=`
check(await soon(() => hash() === roadmapHash), `at the project’s roadmap with an empty filter (${hash()})`)
check(
  (await pane(P.twentytwo).locator('.ranger-head .head-project').innerText()) === 'shared' && (await pane(P.twentytwo).locator('.ranger-head .owner-name').innerText()) === 'twentytwo',
  'the heading above Ranger names the project and its machine',
)
{
  const h = await headingOf(pane(P.twentytwo), T.locator('.surface-nav a').first(), T.locator('.lane').first())
  check(h.name.face === '20px 600 Source Serif 4 Variable' && h.machine.face === '12px 400 Nordwand Mono', `the project is set as a project page's heading, its machine in the small mono (${h.name.face}; ${h.machine.face})`)
  check(Math.round(h.name.left) === 16 && h.firsts.every((x) => x === 16), `the heading, Ranger's controls and its first lane all begin 16px in (${Math.round(h.name.left)}, ${h.firsts.join(', ')})`)
  check(Math.round(h.mark.right) === 16 && h.mark.text === 'Ranger' && h.mark.glyph === 1 && h.mark.controls === 0 && h.mark.muted, `the binoculars and “Ranger” stand at the right, muted, and are no control (${JSON.stringify(h.mark)})`)
  check(h.line === '0px' && h.height <= 40, `with no line under them, in ${h.height}px`)
  await t.shot(a, 'roadmap')
  await pane(P.twentytwo).locator('.ranger-head .head-project').click()
  check(await soon(async () => hash() === `#/p/${P.twentytwo}` && (await a.locator('.project-head h1').innerText()) === 'shared'), `the project's name opens its page (${hash()})`)
  await glyph('twentytwo').click()
  check(await soon(async () => hash() === roadmapHash && (await T.locator('.surface-nav').isVisible())), 'and the binoculars return to its Ranger')
}
check(asked.filter((r) => r.at >= since && r.url.includes('/ranger/')).every((r) => r.url.startsWith(`${origin}/api/projects/${P.twentytwo}/ranger/`)), 'everything the pane asked went to central, under twentytwo’s project')
check((await glyph('twentytwo').getAttribute('aria-current')) === 'true' && (await glyph('fortyfive').getAttribute('aria-current')) === null, 'the binoculars of the project shown are current')
check(await soon(async () => /mega/.test(await a.title()) && !/ranger/i.test(await a.title())), `the tab’s title is mega’s (${await a.title()})`)
{
  const main = await a.locator('main.main').boundingBox()
  const host = await pane(P.twentytwo).boundingBox()
  check(Math.abs(main.width - host.width) < 1 && Math.abs(main.height - host.height) < 1, `the pane takes the whole main column (${Math.round(host.width)}x${Math.round(host.height)} of ${Math.round(main.width)}x${Math.round(main.height)})`)
}

// save a filter, clear it and choose it again from the roadmap.
// the saved selection goes in brackets. the field list stays on the line.
const selection = 'lantern tag:beacon'
const fields = '| subsystem tags'
const expression = `${selection} ${fields}`
const filterHash = `#/r/${P.twentytwo}?${new URLSearchParams({ filter: expression })}`
const filters = 'docs/future/.ranger/filters.yaml'
const results = T.locator('.v2-card')
const matches = async () => (await results.count()) === 20 && (await T.locator('.view-filter .count').innerText()) === '20 of 42'
const filterBox = T.getByRole('combobox', { name: 'filter the roadmap' })
await filterBox.fill(expression)
must(await soon(matches), 'filtering by word and tag leaves 20 of 42 cards')
await T.getByRole('button', { name: 'save', exact: true }).click()
await T.getByLabel('save this filter as').fill('Lantern beacons')
await T.locator('.name-form').getByRole('button', { name: 'save', exact: true }).click()
check(await soon(() => existsSync(join(checkouts.twentytwo, filters)) && read(checkouts.twentytwo, filters).includes(`Lantern beacons: '${expression}'`)), 'the name and expression are saved in twentytwo’s filters.yaml')
check(!existsSync(join(checkouts.fortyfive, filters)), 'and not in fortyfive’s checkout')
const saved = T.getByRole('navigation', { name: 'saved filters' })
await saved.getByRole('button', { name: 'Everything' }).click()
must(await soon(async () => hash() === roadmapHash && (await results.count()) === 42), 'Everything brings back all 42 cards')
await saved.getByRole('button', { name: 'Lantern beacons', exact: true }).click()
const filtered = async () =>
  (await matches()) &&
  (await T.getByLabel('Lantern beacons, its expression').inputValue()) === selection &&
  (await filterBox.inputValue()) === ` ${fields}` &&
  (await results.first().locator('.card-fields .slot-value, .card-fields .tag-pill').allTextContents()).join(' ') === 'ui beacon harbor story'
must(await soon(filtered), 'choosing the saved filter restores its expression, its fields and 20 cards')
check(hash() === filterHash, `the roadmap address carries the expression under twentytwo’s project (${hash()})`)
await t.shot(a, 'filtered')

// an item from the results, edited.
const target = results.nth(9).locator('.card-link')
const title = await target.innerText()
await target.click()
must(await soon(async () => (await T.locator('.item-page h2').first().innerText()) === title), `the result opens its item (${title})`)
const itemHash = hash()
const slug = decodeURIComponent(itemHash.split('/i/')[1] ?? '')
check((await a.evaluate(() => history.state?.returnTo)) !== undefined, `the item’s history entry holds Ranger’s way back (${await a.evaluate(() => JSON.stringify(history.state))})`)
// a shorter window, so the item page scrolls with the editor open.
await a.setViewportSize({ width: 1280, height: 480 })
await T.getByRole('button', { name: 'edit', exact: true }).click()
const body = T.locator('#editor-body')
await body.waitFor()
const typed = ' Half written in mega.'
await body.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length))
await body.focus()
await a.keyboard.type(typed)
const draft = await body.inputValue()
must(draft.endsWith(typed), 'an edit is left half written')
const cursor = draft.length - 7
await body.evaluate((el, x) => el.setSelectionRange(x, x), cursor)
const itemScroll = await T.locator('.v2-body').evaluate((e) => ((e.scrollTop = 140), e.scrollTop))
const editScroll = await body.evaluate((e) => ((e.scrollTop = 260), e.scrollTop))
check(itemScroll > 0 && editScroll > 0, `the item page and the editor scroll (${itemScroll}, ${editScroll})`)
check(await hasKeys(body), 'the editor has the keys')

// Ctrl+/ from the edit, to fortyfive's request, answered.
const pressed = await slashes()
await a.keyboard.press('Control+Slash')
check(await soon(() => hash() === `#/c/${Q.asking}`), `Ctrl+/ in Ranger’s editor opens the request waiting on fortyfive (${hash()})`)
check((await slashes()) === pressed + 1, `mega heard the key once (${(await slashes()) - pressed})`)
const card = a.locator('.request-card')
await card.waitFor()
const pending = (await conv('fortyfive', c.asking)).pending
must(pending.length === 1 && pending[0].kind === 'permission' && pending[0].payload.tool === 'Bash' && pending[0].payload.input?.command === 'echo fake', 'the request is the fake’s Bash call, echo fake')
await card.locator('button[data-answer="allow"]').click()
check(await soon(async () => (await conv('fortyfive', c.asking)).pending.length === 0), 'the request is answered on fortyfive')
check((await pane(P.twentytwo).count()) === 1 && !(await pane(P.twentytwo).isVisible()), 'twentytwo’s Ranger stays mounted, hidden')
since = Date.now()
await pause(5000)
check(rangerReads(since, P.twentytwo) === 0, `while a conversation is shown, Ranger reads nothing (${rangerReads(since, P.twentytwo)} in 5 s)`)

// back by the glyph: the edit, its cursor, focus and scroll.
await glyph('twentytwo').click()
check(await soon(async () => (await pane(P.twentytwo).isVisible()) && (await body.isVisible())), 'the glyph returns to Ranger with the editor open')
check(hash() === itemHash, `at the item’s own address (${hash()})`)
check((await body.inputValue()) === draft, 'the half-written edit is there')
check(JSON.stringify(await body.evaluate((el) => [el.selectionStart, el.selectionEnd])) === JSON.stringify([cursor, cursor]), 'with its cursor where it was')
check(await soon(() => hasKeys(body)), 'and the keys')
check((await scrollerTop(T.locator('.v2-body'))) === itemScroll && (await scrollerTop(body)) === editScroll, `the item page and the editor are scrolled where they were (${await scrollerTop(T.locator('.v2-body'))}, ${await scrollerTop(body)})`)
since = Date.now()
await pause(4500)
check(rangerReads(since, P.twentytwo) > 0, `shown again, Ranger reads again (${rangerReads(since, P.twentytwo)} in 4.5 s)`)
await t.shot(a, 'edit-returned')
await a.setViewportSize({ width: 1280, height: 900 })

// Save: twentytwo's checkout alone, and back to the same filtered roadmap.
await T.getByRole('button', { name: 'save', exact: true }).click()
check(await soon(() => read(checkouts.twentytwo, `docs/future/${slug}/index.md`).includes('Half written in mega.')), `Save changes twentytwo’s ${slug}`)
check(!read(checkouts.fortyfive, `docs/future/${slug}/index.md`).includes('Half written in mega.'), 'and not fortyfive’s of the same name')
check(await soon(() => hash() === filterHash), `Save returns to the filtered roadmap (${hash()})`)
check(await soon(filtered), 'with the saved selection, its fields and 20 cards')

// a save over an edit made elsewhere is Ranger's conflict.
await results.nth(3).locator('.card-link').click()
await T.locator('.item-page').waitFor()
const conflictSlug = decodeURIComponent(hash().split('/i/')[1] ?? '')
await T.getByRole('button', { name: 'edit', exact: true }).click()
await body.fill('Changed in the pane.')
const elsewhere = v2('Changed elsewhere', 'pending', 'Changed by another hand on twentytwo.', 'beacon, harbor')
write(checkouts.twentytwo, `docs/future/${conflictSlug}/index.md`, elsewhere)
await T.getByRole('button', { name: 'save', exact: true }).click()
check(await soon(() => T.getByText('The file changed on disk. Your unsaved draft is still open.').isVisible()), 'a save over an edit made elsewhere is Ranger’s conflict, with the draft open')
check(read(checkouts.twentytwo, `docs/future/${conflictSlug}/index.md`) === elsewhere, 'and the other hand’s bytes stay')
await T.getByRole('button', { name: 'cancel', exact: true }).click()

// 3. the other shared, on fortyfive: its own place, its own checkout.
await glyph('fortyfive').click()
const F = R(P.fortyfive)
must(await soon(async () => (await F.locator('.surface-nav').count()) === 1, 30000), 'fortyfive’s binoculars open fortyfive’s Ranger')
await F.locator('.v2-card', { hasText: 'The shared card' }).locator('.card-link').click()
check(await soon(() => F.getByText('This card lives on fortyfive.').isVisible()), 'fortyfive’s shared answers from fortyfive’s checkout')
check((await a.locator('[data-ranger-pane]').count()) === 2 && !(await pane(P.twentytwo).isVisible()), 'each project has its own pane')
await glyph('twentytwo').click()
check(await soon(async () => hash().startsWith(`#/r/${P.twentytwo}/i/`) && (await body.count()) === 0), `twentytwo’s binoculars return to twentytwo’s own place (${hash()})`)

// 4. the reading position: a reply half written in a conversation scrolled
// up, a visit to Ranger while more output arrives, and back.
await openAt(`#/c/${Q.reading}`)
await box.waitFor()
const reply = 'a reply half written'
await box.fill(reply)
await a.locator('main.main').hover()
await a.mouse.wheel(0, -1600)
await pause(300)
const anchor = () =>
  a.evaluate(() => {
    const s = document.querySelector('main.main')
    const top = s.getBoundingClientRect().top
    const row = [...document.querySelectorAll('.conversation .events [data-seq]')].find((r) => r.getBoundingClientRect().bottom > top)
    return row ? { seq: row.dataset.seq, offset: Math.round(row.getBoundingClientRect().top - top) } : null
  })
const left = await anchor()
must(left !== null && (await a.locator('main.main').evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight)) > 400, `the conversation is scrolled up (at row ${left?.seq})`)
await glyph('twentytwo').click()
await pane(P.twentytwo).waitFor()
const readBefore = (await conv('twentytwo', c.reading)).read_seq
await post('twentytwo', `/api/conversations/${c.reading}/prompt`, { text: 'echo\nNewer output while Ranger is open.' })
await rest('twentytwo', c.reading)
must(await soon(async () => (await conv('twentytwo', c.reading)).last_seq > readBefore), 'more output arrives while Ranger is shown')
await pause(2500)
check((await conv('twentytwo', c.reading)).read_seq === readBefore, 'with Ranger shown it stays unread')
await a.goBack()
check(await soon(async () => hash() === `#/c/${Q.reading}` && (await box.inputValue()) === reply), 'Back returns to the conversation with the reply draft')
const back = await soon(async () => {
  const now = await anchor()
  return now?.seq === left.seq && Math.abs(now.offset - left.offset) <= 2
})
check(back, `at the same passage (row ${left.seq} at ${left.offset} px; now ${JSON.stringify(await anchor())})`)
check(await soon(() => a.getByRole('button', { name: 'Newer activity below' }).isVisible()), 'with the newer output below it')
await pause(2000)
check((await conv('twentytwo', c.reading)).read_seq === readBefore, 'still unread while the reader is up the page')
await a.getByRole('button', { name: 'Newer activity below' }).click()
const newest = (await conv('twentytwo', c.reading)).last_seq
check(await soon(async () => (await conv('twentytwo', c.reading)).read_seq === newest), 'and read once they go to it')

// the same by way of another conversation, whose history replaces this one's,
// so it loads again on return: nothing is read before the passage is back.
// the reply box is closed first, as Escape leaves it: a press outside an open
// box closes it, which moves the history to keep the line above the panel,
// and that is the passage left.
await box.focus()
await box.press('Escape')
await a.locator('main.main').hover()
await a.mouse.wheel(0, -1600)
await pause(300)
const up = await anchor()
must(up !== null && (await a.locator('main.main').evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight)) > 400, `scrolled up again (at row ${up?.seq})`)
await glyph('twentytwo').click()
await pane(P.twentytwo).waitFor()
const readThen = (await conv('twentytwo', c.reading)).read_seq
await post('twentytwo', `/api/conversations/${c.reading}/prompt`, { text: 'echo\nNewer output, read elsewhere.' })
await rest('twentytwo', c.reading)
must(await soon(async () => (await conv('twentytwo', c.reading)).last_seq > readThen), 'more output arrives while Ranger is shown')
await openAt(`#/c/${Q.asking}`)
must(await soon(() => a.locator('.conversation .events [data-seq]').first().isVisible()), 'fortyfive’s conversation opens between')
await openAt(`#/c/${Q.reading}`)
const again = await soon(async () => {
  const now = await anchor()
  return now?.seq === up.seq && Math.abs(now.offset - up.offset) <= 2
})
check(again, `by way of another conversation, back at the same passage (row ${up.seq} at ${up.offset} px; now ${JSON.stringify(await anchor())})`)
await pause(2000)
check((await conv('twentytwo', c.reading)).read_seq === readThen, 'and nothing read on the way')
check(await soon(() => a.getByRole('button', { name: 'Newer activity below' }).isVisible()), 'with the newer output below it again')
await a.getByRole('button', { name: 'Newer activity below' }).click()
const newer = (await conv('twentytwo', c.reading)).last_seq
check(await soon(async () => (await conv('twentytwo', c.reading)).read_seq === newer), 'read once the reader goes to it')

// at the bottom it follows on return.
await glyph('twentytwo').click()
await pane(P.twentytwo).waitFor()
await post('twentytwo', `/api/conversations/${c.reading}/prompt`, { text: 'echo\nMore again.' })
await rest('twentytwo', c.reading)
const last = (await conv('twentytwo', c.reading)).last_seq
await a.goBack()
check(
  await soon(async () => hash() === `#/c/${Q.reading}` && (await a.locator('main.main').evaluate((e) => e.scrollHeight - e.scrollTop - e.clientHeight)) < 40),
  'a conversation left at its newest output is at its newest output on return',
)
check(await soon(async () => (await conv('twentytwo', c.reading)).read_seq === last), 'and is read there')
check((await box.inputValue()) === reply, 'the reply draft is still there')

// 5. Back and Forward walk both, and Ranger's own history.
await a.goForward()
check(await soon(async () => hash().startsWith(`#/r/${P.twentytwo}`) && (await pane(P.twentytwo).isVisible())), `Forward returns to Ranger (${hash()})`)
await openAt(`#/r/${P.twentytwo}/i/the-shared-card`)
check(await soon(() => T.getByText('This card lives on twentytwo.').isVisible()), 'an item address opens that item, on its own machine')
await a.goBack()
check(await soon(() => hash() !== `#/r/${P.twentytwo}/i/the-shared-card`), `Back leaves it (${hash()})`)
await a.goForward()
check(await soon(() => T.getByText('This card lives on twentytwo.').isVisible()), 'Forward opens it again')

// a reload of an item address, and an item link opened in another tab.
await a.reload()
check(await soon(() => R(P.twentytwo).getByText('This card lives on twentytwo.').isVisible(), 30000), 'a reload reopens the item on twentytwo')
const link = await R(P.twentytwo).locator('.surface-nav').getByRole('link', { name: 'roadmap' }).getAttribute('href')
check(link.startsWith('/#/r/') || link.startsWith(`/?`) || link.startsWith('/'), `Ranger’s links are mega addresses (${link})`)
{
  const tab = await open({ fixtureTLS: true, beside: a })
  await tab.goto(`${origin}/#/r/${P.twentytwo}/i/compass-rose`)
  check(await soon(() => tab.locator(`[data-ranger-pane="${P.twentytwo}"] .ranger-host`).getByText('No light here, on twentytwo.').isVisible(), 30000), 'an item link opened in another tab reaches the item on twentytwo')
  await tab.close()
}

// 6. palettes and the rail, with an item open.
const colours = async () => ({
  mega: await a.evaluate(() => getComputedStyle(document.body).backgroundColor),
  ranger: await R(P.twentytwo).locator('.embedded').evaluate((e) => getComputedStyle(e).backgroundColor),
  megaText: await a.evaluate(() => getComputedStyle(document.body).color),
  rangerText: await R(P.twentytwo).locator('.embedded').evaluate((e) => getComputedStyle(e).color),
})
const light = await colours()
await t.shot(a, 'item-light')
await nav().getByRole('button', { name: 'Switch to the dark palette' }).click()
check(await soon(async () => (await a.locator('html').getAttribute('data-palette')) === 'dark'), 'mega switches to the dark palette with Ranger shown')
const dark = await colours()
await t.shot(a, 'item-dark')
check(light.ranger === light.mega && light.rangerText === light.megaText, `light: Ranger’s background and text are mega’s (${light.ranger} ${light.rangerText})`)
check(dark.ranger === dark.mega && dark.rangerText === dark.megaText && dark.mega !== light.mega, `dark: Ranger follows mega’s palette (${dark.ranger} ${dark.rangerText})`)
await R(P.twentytwo).locator('.surface-nav').getByRole('link', { name: 'roadmap' }).focus()
await a.keyboard.press('Control+Quote')
check(await soon(() => a.locator('nav.rail').isVisible()), 'Ctrl+’ from inside Ranger folds the side panel to the rail')
{
  const main = await a.locator('main.main').boundingBox()
  const host = await pane(P.twentytwo).boundingBox()
  check(Math.abs(main.width - host.width) < 1, `folded, Ranger takes the wider pane (${Math.round(host.width)} of ${Math.round(main.width)})`)
}
check((await pane(P.twentytwo).locator('.ranger-head').innerText()).includes('twentytwo'), 'folded, the heading still names the project and machine')
await t.shot(a, 'rail-dark')
// the ring of fortyfive's shared: its pop-out's binoculars.
const rings = await a.locator('nav.rail .rail-mark').count()
let opened = false
for (let i = 0; i < rings && !opened; i++) {
  await a.locator('nav.rail .rail-mark').nth(i).click()
  const panel = a.locator('.ring-pop-out .pop-out-panel')
  await panel.waitFor()
  const head = await panel.locator('.pop-out-head').innerText()
  if (head.includes('shared') && head.includes('fortyfive')) {
    await panel.getByRole('button', { name: 'Ranger', exact: true }).click()
    opened = true
  } else {
    await a.keyboard.press('Escape')
  }
}
check(opened && (await soon(async () => (await pane(P.fortyfive).isVisible()) && (await a.locator('.ring-pop-out .pop-out-panel').count()) === 0)), 'the binoculars in a ring’s pop-out open that project’s Ranger and close the pop-out')
check(await a.locator('nav.rail').isVisible(), 'and the rail stays folded')
await a.locator('nav.rail').getByRole('button', { name: 'Switch to the light palette' }).click()
await a.keyboard.press('Control+Quote')
check(await soon(() => nav().isVisible()), 'the side panel opens again')

// 7. the v1 board through central, with a card open through a switch.
await glyph('fortyfive', 'board').click()
const B = R(P.board)
must(await soon(async () => (await B.locator('.board').count()) === 1, 30000), 'the v1 project opens Ranger’s board')
await B.locator('.card', { hasText: 'Board lantern' }).click()
await B.locator('.modal-item').waitFor()
await openAt(`#/c/${Q.reading}`)
await box.waitFor()
await glyph('fortyfive', 'board').click()
check(await soon(() => B.locator('.modal-item').isVisible()), 'the board’s open card survives a switch to a conversation and back')
await a.keyboard.press('Escape')
{
  const h = await headingOf(pane(P.board), B.locator('header .search-box'), B.locator('.lane').first())
  check(Math.round(h.name.left) === 16 && h.firsts.every((x) => x === 16), `over the board too, the heading begins with Ranger's search and first lane (${Math.round(h.name.left)}, ${h.firsts.join(', ')})`)
}
await t.shot(a, 'board')
// the board in the other palette, folded and narrow, for the eye.
await nav().getByRole('button', { name: 'Switch to the dark palette' }).click()
await a.keyboard.press('Control+Quote')
await a.locator('nav.rail').waitFor()
await t.shot(a, 'board-rail-dark')
await a.setViewportSize({ width: 420, height: 720 })
{
  const h = await headingOf(pane(P.board))
  check(h.fits && h.machine.whole && Math.round(h.mark.right) === 16, `in a narrow pane the machine is named whole and the mark stays at the right (${JSON.stringify(h.machine)})`)
}
await t.shot(a, 'board-narrow')
await a.setViewportSize({ width: 1280, height: 900 })
await a.locator('nav.rail').getByRole('button', { name: 'Switch to the light palette' }).click()
await a.keyboard.press('Control+Quote')
await nav().waitFor()

// 8. a machine with Ranger off, and a checkout with no roadmap.
since = Date.now()
await openAt(`#/r/${P.eleven}`)
check(await soon(() => a.getByRole('heading', { name: 'Ranger is not enabled' }).isVisible()), 'an address for a Ranger on eleven says it is not enabled there')
check(asked.filter((r) => r.at >= since && r.url.includes('/ranger/')).length === 0, 'and asks nothing')
await glyph('fortyfive', 'bare').click()
const N = R(P.bare)
const missing = N.locator('.board-error').first()
check(await soon(async () => /roadmap/.test((await missing.innerText().catch(() => '')) ?? ''), 30000), `a checkout with no roadmap shows Ranger’s explanation (${(await missing.innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 160)})`)
await t.shot(a, 'no-roadmap')
check(git(bare, 'status', '--porcelain') === '' && !existsSync(join(bare, 'docs')), 'and leaves the checkout alone')

// 9. a Ranger that is not running: the pane says why and offers Retry,
// and the navigator works meanwhile.
const restartOn = async (name) => {
  await openAt(`#/environments/${env[name]}`)
  const row = a.getByLabel(`Version on ${name}`).locator('dd[data-ranger]')
  await row.waitFor()
  await a.getByRole('button', { name: `Restart Ranger on ${name}`, exact: true }).click()
  await soon(async () => (await a.getByRole('button', { name: new RegExp(`(Restart|Start) Ranger on ${name}`) }).isEnabled().catch(() => false)), 30000)
  return row.innerText()
}
replaceRanger(rangers.fortyfive, { script: '#!/bin/sh\necho "error: this Ranger is broken for the check" >&2\nexit 1\n' })
check(/broken for the check/.test(await restartOn('fortyfive')), 'Restart Ranger on fortyfive with a broken binary says why it is not running')
check(await soon(async () => (await a.locator('[data-ranger-pane]').count()) === 1), `fortyfive’s hidden panes are discarded by the restart (${await a.locator('[data-ranger-pane]').count()} left)`)
await glyph('fortyfive').click()
const retry = pane(P.fortyfive).getByRole('button', { name: 'Try opening Ranger again' })
check(await soon(() => retry.isVisible()), 'fortyfive’s Ranger, not running, offers Retry')
check(/not running/.test(await pane(P.fortyfive).locator('.ranger-failed').innerText()), `and says why (${await pane(P.fortyfive).locator('.ranger-failed').innerText()})`)
await t.shot(a, 'not-running')
await openAt(`#/c/${Q.reading}`)
check(await soon(() => box.isVisible()), 'the navigator and conversations work meanwhile')
// Recover on the original build. The successful Restart in step 11
// is where we install the second build.
replaceRanger(rangers.fortyfive)
await fetch(`${machines.fortyfive.url}/api/ranger/start`, { method: 'POST' })
must(await soon(async () => (await rangerOn('fortyfive'))?.state === 'running', 30000), 'fortyfive’s Ranger is started again')
await glyph('fortyfive').click()
await retry.click()
check(await soon(async () => (await F.locator('.surface-nav').count()) === 1, 30000), 'Retry opens fortyfive’s Ranger')

// 10. twentytwo cut with an edit open: the draft is kept, a save from the
// view before the break is refused and reaches nothing, and the operator
// resumes on the live view and saves again. nothing is asked twice.
await glyph('twentytwo').click()
await T.locator('.surface-nav').getByRole('link', { name: 'roadmap' }).click()
await T.locator('.v2-card', { hasText: 'Compass rose' }).locator('.card-link').click()
await T.locator('.item-page').waitFor()
await T.getByRole('button', { name: 'edit', exact: true }).click()
await body.fill('Saved across a break.')
const before = read(checkouts.twentytwo, 'docs/future/compass-rose/index.md')
wire.lose()
must(await soon(async () => !(await live('twentytwo')), 60000), 'twentytwo’s link lost, and central says so')
check(await soon(() => pane(P.twentytwo).locator('.ranger-notice').getByText(/can't be reached now/).isVisible()), 'the pane says twentytwo is out of reach, edits kept')
check(await pane(P.twentytwo).locator('.ranger-head .owner-away .icon').isVisible(), 'and the heading marks its machine')
await t.shot(a, 'cut')
wire.restore()
must(await soon(() => live('twentytwo'), 60000), 'twentytwo’s link back')
const resume = pane(P.twentytwo).getByRole('button', { name: 'Resume on the current view' })
check(await soon(() => resume.isVisible(), 20000), 'back, the pane offers Resume')
check((await body.inputValue()) === 'Saved across a break.', 'with the draft open')
const savesBefore = asked.filter((r) => r.method !== 'GET' && r.url.includes(`/api/projects/${P.twentytwo}/ranger/`)).length
await T.getByRole('button', { name: 'save', exact: true }).click()
check(await soon(() => T.getByText(/out of date/).isVisible()), 'a save from the view before the break is refused as stale')
check(read(checkouts.twentytwo, 'docs/future/compass-rose/index.md') === before && (await body.inputValue()) === 'Saved across a break.', 'nothing reached twentytwo, and the draft is open')
await t.shot(a, 'stale')
await resume.click()
check(await soon(async () => (await pane(P.twentytwo).locator('.ranger-notice').count()) === 0), 'Resume takes the live view')
await pause(3000)
check(asked.filter((r) => r.method !== 'GET' && r.url.includes(`/api/projects/${P.twentytwo}/ranger/`)).length === savesBefore + 1, 'and nothing was asked again on its own')
await T.getByRole('button', { name: 'save', exact: true }).click()
check(await soon(() => read(checkouts.twentytwo, 'docs/future/compass-rose/index.md').includes('Saved across a break.')), 'saved again by hand, it reaches twentytwo')

// the first read's retry: a project read held until the link is cut.
{
  await T.locator('.surface-nav').getByRole('link', { name: 'roadmap' }).waitFor()
  const tab = await open({ fixtureTLS: true, beside: a })
  const read_ = `**/api/projects/${P.twentytwo}/ranger/api/v1/projects/${project.twentytwo}/v2/project`
  let held = null
  await tab.route(read_, (route) => {
    if (held === null) held = route
    else route.continue()
  })
  await tab.goto(`${origin}/#/r/${P.twentytwo}`)
  must(await soon(() => held !== null, 30000), 'in a new tab, the module loads and its first project read is held')
  wire.lose()
  must(await soon(async () => !(await live('twentytwo')), 60000), 'twentytwo cut again')
  await held.continue()
  const retryRead = tab.locator(`[data-ranger-pane="${P.twentytwo}"] .ranger-host`).getByRole('button', { name: 'retry' })
  check(await soon(() => retryRead.isVisible()), 'the first read, answered while twentytwo is away, shows Ranger’s retry')
  wire.restore()
  must(await soon(() => live('twentytwo'), 60000), 'twentytwo back')
  await retryRead.click()
  check(await soon(() => tab.locator(`[data-ranger-pane="${P.twentytwo}"] .ranger-host .surface-nav`).isVisible(), 30000), 'retry once twentytwo is back opens the v2 shell')
  await tab.close()
}

// 11. Restart Ranger on fortyfive, from its page, discards
// fortyfive's pane, and its binoculars mount the new build afresh;
// twentytwo's edit stays open.
await T.locator('.surface-nav').getByRole('link', { name: 'roadmap' }).click()
await T.locator('.v2-card', { hasText: 'Note 05' }).locator('.card-link').click()
await T.getByRole('button', { name: 'edit', exact: true }).click()
await body.fill('Kept through fortyfive’s restart.')
await glyph('fortyfive').click()
await F.locator('.surface-nav').waitFor()
await F.locator('.embedded').evaluate((e) => (e.dataset.checkMark = 'before'))
const previous = await rangerOn('fortyfive')
replaceRanger(rangers.fortyfive, { binary: realB })
const said = await restartOn('fortyfive')
const restarted = await rangerOn('fortyfive')
check(restarted.state === 'running' && said.includes(restarted.build), `Restart Ranger on fortyfive reports the running build (${previous.build} → ${restarted.build})`)
await glyph('fortyfive').click()
const fresh = await soon(async () => (await F.locator('.surface-nav').count()) === 1 && (await F.locator('.embedded').getAttribute('data-check-mark')) === null, 30000)
const manifest = await local('fortyfive', `/api/projects/${project.fortyfive}/ranger/embed/manifest.json`)
const entry = manifest['src/embed.tsx'].file
check(fresh && asked.some((r) => new URL(r.url).pathname === `/api/projects/${P.fortyfive}/ranger/embed/${entry}`), `fortyfive’s Ranger is mounted afresh with the running build’s module (${entry})`)
await glyph('twentytwo').click()
check(await soon(async () => (await body.count()) === 1 && (await body.inputValue()) === 'Kept through fortyfive’s restart.'), 'twentytwo’s edit is still open')

// and restarted again with its answer slow, fortyfive's pane open again
// before it comes: that pane alone is discarded once it does.
await glyph('fortyfive').click()
await F.locator('.surface-nav').waitFor()
await F.locator('.embedded').evaluate((e) => (e.dataset.checkMark = 'before'))
await openAt(`#/environments/${env.fortyfive}`)
{
  let answer = null
  await a.route('**/ranger/restart', async (route) => {
    const response = await route.fetch()
    await new Promise((r) => (answer = r))
    await route.fulfill({ response })
  })
  await a.getByRole('button', { name: 'Restart Ranger on fortyfive', exact: true }).click()
  await until('the restart to be done, its answer held', () => answer !== null)
  await glyph('fortyfive').click()
  await F.locator('.embedded').waitFor()
  const kept = await F.locator('.embedded').getAttribute('data-check-mark')
  answer()
  check(
    kept === 'before' && (await soon(async () => (await F.locator('.surface-nav').count()) === 1 && (await F.locator('.embedded').getAttribute('data-check-mark')) === null, 30000)),
    'with the restart’s answer still to come, fortyfive’s open pane stands, and is mounted afresh once it does',
  )
  await a.unroute('**/ranger/restart')
}
await glyph('twentytwo').click()
check((await body.count()) === 1 && (await body.inputValue()) === 'Kept through fortyfive’s restart.', 'and twentytwo’s edit is open through that too')
await T.getByRole('button', { name: 'cancel', exact: true }).click()

// 12. twentytwo's project suspended from another tab with an edit open here:
// refused, the edit stands; done, the pane goes, edits and all, and the
// address is the project's page. nothing brings Ranger back but the glyph.
{
  const other = await open({ fixtureTLS: true, beside: a })
  await other.goto(`${origin}/#/p/${P.twentytwo}`)
  const suspend = other.getByRole('button', { name: 'Suspend project', exact: true })
  const resume = other.getByRole('button', { name: 'Resume project', exact: true })
  const suspension = async () => (await local('twentytwo', '/api/state')).projects.find((p) => p.id === project.twentytwo).suspension
  const editing = async (text) => {
    await T.getByRole('button', { name: 'edit', exact: true }).click()
    await body.fill(text)
  }
  const item = 'docs/future/compass-rose/index.md'
  await T.locator('.surface-nav').getByRole('link', { name: 'roadmap' }).click()
  await T.locator('.v2-card', { hasText: 'Compass rose' }).locator('.card-link').click()
  await T.locator('.item-page').waitFor()
  await editing('Never saved.')
  const saved = read(checkouts.twentytwo, item)
  await suspend.waitFor()
  check((await other.locator('.project-suspend').innerText()).includes('Save Ranger edits first. Suspending closes this project\'s Ranger panes and discards unsaved edits.'), 'beside Suspend, the page says to save Ranger edits first')
  const holding = await launch('twentytwo', 'ask')
  must(await soon(async () => (await conv('twentytwo', holding))?.pending.length === 1), 'a conversation on twentytwo asks')
  await suspend.click()
  check(
    (await soon(async () => (await other.locator('.project-suspend .error').innerText()).includes('pending request'))) && (await suspension()) === 'active' && (await body.isVisible()) && (await body.inputValue()) === 'Never saved.',
    'a refused Suspend leaves the edit open in the other tab',
  )
  await post('twentytwo', `/api/conversations/${holding}/answer`, { request_id: (await conv('twentytwo', holding)).pending[0].id, decision: 'allow' })
  await rest('twentytwo', holding)
  await suspend.click()
  await resume.waitFor()
  check(
    (await soon(async () => (await pane(P.twentytwo).count()) === 0 && hash() === `#/p/${P.twentytwo}`)) && (await a.locator('.project-suspended').isVisible()) && read(checkouts.twentytwo, item) === saved,
    `suspended, the pane is gone, the address is the project’s page and the file is as it was (${hash()})`,
  )
  await t.shot(a, 'suspended')
  const bookmark = await open({ fixtureTLS: true, beside: a })
  const reads = []
  bookmark.on('request', (r) => r.url().includes('/ranger/') && reads.push(r.url()))
  await bookmark.goto(`${origin}/#/r/${P.twentytwo}/i/compass-rose`)
  check((await soon(() => bookmark.locator('.project-suspended').isVisible())) && new URL(bookmark.url()).hash === `#/p/${P.twentytwo}` && reads.length === 0, `a Ranger bookmark opens the project’s page and asks Ranger nothing (${reads.length})`)
  await bookmark.close()
  const from = Date.now()
  await resume.click()
  await suspend.waitFor()
  await pause(6000)
  const quiet = asked.filter((r) => r.at >= from && r.url.includes(`/api/projects/${P.twentytwo}/ranger/`)).length
  check((await suspension()) === 'active' && quiet === 0 && (await pane(P.twentytwo).count()) === 0 && hash() === `#/p/${P.twentytwo}`, `resumed in the other tab, this one stays on the page and asks Ranger nothing (${quiet})`)

  // a pane kept hidden behind a conversation goes the same way.
  await glyph('twentytwo').click()
  await T.locator('.surface-nav').waitFor({ timeout: 30000 })
  check(await soon(async () => (await T.locator('.item-page').innerText()).includes('Saved across a break.') && (await body.count()) === 0), 'the glyph opens Ranger again, on what is saved')
  await editing('Never saved either.')
  await openAt(`#/c/${Q.asking}`)
  must(await soon(async () => (await pane(P.twentytwo).count()) === 1 && !(await pane(P.twentytwo).isVisible())), 'its pane is kept behind a conversation')
  const hidden = Date.now()
  await suspend.click()
  await resume.waitFor()
  check((await soon(async () => (await pane(P.twentytwo).count()) === 0)) && hash() === `#/c/${Q.asking}` && (await pane(P.fortyfive).count()) === 1, 'suspended, the hidden pane goes, with the conversation and fortyfive’s pane left as they are')
  await pause(6000)
  await resume.click()
  await suspend.waitFor()
  await pause(6000)
  const late = asked.filter((r) => r.at >= hidden && r.url.includes(`/api/projects/${P.twentytwo}/ranger/`)).length
  check(late === 0 && read(checkouts.twentytwo, item) === saved, `and nothing is read or written for it, suspended or resumed (${late})`)
  await other.close()
}

// 13. the standalone mega's own page.
{
  rangerAt(join(t.dir, 'ranger/bin/ranger'))
  const root = shared('standalone', 'standalone/shared')
  const long = 'shared-with-a-name-long-enough-to-wrap-in-a-narrow-pane'
  const own = await t.register(long, root, { override: false })
  must(await soon(async () => (await t.api('GET', '/api/version')).body.ranger?.state === 'running', 30000), 'the suite’s own mega runs its Ranger')
  const p = await open()
  await p.goto(t.url)
  const row = p.locator('nav.sidebar .project-row').filter({ hasText: 'shared' })
  await row.getByRole('button', { name: 'Ranger', exact: true }).click()
  const S = p.locator(`[data-ranger-pane="${own.id}"] .ranger-host`)
  check(await soon(async () => (await S.locator('.surface-nav').count()) === 1, 30000), 'on a standalone mega the binoculars open its own Ranger')
  check((await p.locator(`[data-ranger-pane="${own.id}"] .ranger-head .owner-name`).count()) === 0, 'with no machine named')
  await S.locator('.v2-card', { hasText: 'Compass rose' }).locator('.card-link').click()
  await S.getByRole('button', { name: 'edit', exact: true }).click()
  await S.locator('#editor-body').fill('Saved on the standalone page.')
  await S.getByRole('button', { name: 'save', exact: true }).click()
  check(await soon(() => read(root, 'docs/future/compass-rose/index.md').includes('Saved on the standalone page.')), 'and a save there reaches its checkout')
  await t.shot(p, 'standalone')
  await p.setViewportSize({ width: 420, height: 720 })
  await p.getByRole('button', { name: /^Collapse/ }).click()
  await p.locator('nav.rail').waitFor()
  const h = await headingOf(p.locator(`[data-ranger-pane="${own.id}"]`))
  check(h.fits && h.name.lines > 1 && Math.round(h.name.left) === 16 && Math.round(h.mark.right) === 16 && h.name.bottom > h.mark.bottom, `in a narrow pane a long name wraps beside the mark, which stays at the right (${h.name.lines} lines)`)
  await t.shot(p, 'narrow')
  await p.close()
}

check(pageErrors.length === 0, `no page errors${pageErrors.length ? `: ${pageErrors.join('; ')}` : ''}`)
for (const name of ['fortyfive', 'twentytwo', 'eleven']) await machines[name].stop()
await under.stop()
await t.done()
