// browser check (spike): Ranger in mega, through central.
//
//   probes/ranger/build.sh                    the trial builds, once
//   node checks/ranger/embed.mjs module       or frame, or unscoped
//
// docs/research/ranger-in-mega.md is what it found. the trial builds are a
// mega and two Ranger builds (A, and B with a visible difference) made by
// probes/ranger/build.sh from committed revisions and its patches, into
// RANGER_SPIKE_BIN (default $TMPDIR/mega-ranger-spike/bin). make checks never
// runs this: it lives below checks/, and ordinary mega has no Ranger.
//
// a central, its front end and two machines, fortyfive and twentytwo, run as
// combined's do, each machine with a project called shared in a checkout of
// its own, and a loopback `ranger serve` on each checkout. each machine's
// trial route maps its checkout to its Ranger (MEGA_SPIKE_RANGER); the
// browser asks central alone.
//
// stage 1 reads Ranger's index, v2 project, one item and built files through
// central, from each machine, and cuts twentytwo's link. stage 2 opens
// fortyfive's Ranger in mega's main pane, loaded as the approach says, and
// runs the card's three scenarios: search, Back and a half-written edit;
// Ctrl+/ from the edit to twentytwo's request and back, with both drafts;
// Ranger on fortyfive replaced by build B while the tab stays open. scenario
// 1 runs first against fortyfive's standalone Ranger, as the baseline.
//
// the approach: module (Ranger's module entry in a shadow root of its own),
// frame (Ranger's frame page in an iframe), or unscoped (the module with its
// styles in mega's document, kept to show what that does; it stops after
// the first look). it saves shots/<approach>-*.png and prints observations
// (OBSERVED) beside its steps.
//
// RANGER_SPIKE_FIREFOX names a Firefox build Playwright drives (Gecko, as
// the operator's LibreWolf is), to run the pages there instead of in the
// suite's Chromium; probes/ranger/README.md says how to get one into
// scratch.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const approach = process.argv[2]
if (!['module', 'frame', 'unscoped'].includes(approach)) {
  console.error('usage: node checks/ranger/embed.mjs module|frame|unscoped')
  process.exit(2)
}
process.env.MEGA_CHECK_PORT ??= '18570'
process.env.MEGA_CHECKS_DIR ??= join(tmpdir(), 'mega-ranger-checks')
const bins = process.env.RANGER_SPIKE_BIN || join(tmpdir(), 'mega-ranger-spike/bin')
for (const b of ['mega', 'ranger-a', 'ranger-b']) {
  if (!existsSync(join(bins, b))) {
    console.error(`cannot run: no ${b} in ${bins}; run probes/ranger/build.sh`)
    process.exit(3)
  }
}
process.env.MEGA_CHECK_BIN = join(bins, 'mega')

const { central, username } = await import('../lib/central.mjs')
const { front, relay } = await import('../lib/front.mjs')
const { checkPort, requireScratchPort, suite, until } = await import('../lib/mega.mjs')

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4, 5, 6, 7]) await requireScratchPort(at(n))

const gecko = process.env.RANGER_SPIKE_FIREFOX
const t = await suite(`ranger-${approach}${gecko ? '-firefox' : ''}`)
const { check, must } = t
const observed = (what) => t.say(`OBSERVED ${what}`)
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// the two checkouts: a v2 project called shared on each, the same item
// slugs with each machine's own text. 40 notes, 20 of which hold the word
// lantern and the tag beacon, so a search's results scroll.
const fixture = (machine) => {
  const root = t.checkout(`${machine}/shared`, { git: true })
  const future = join(root, 'docs/future')
  mkdirSync(join(future, '.ranger'), { recursive: true })
  writeFileSync(join(future, '.ranger/version.yaml'), 'version: 2\n')
  const slugs = []
  const item = (slug, front, body) => {
    mkdirSync(join(future, slug))
    writeFileSync(join(future, slug, 'index.md'), `---\n${front}\n---\n\n${body}\n`)
    slugs.push(slug)
  }
  item('the-shared-card', 'title: the shared card\nkind: story\nstate: inbox\ncreated: 2026-12-20\ntags: [spike]', `This card lives on ${machine}. Its text says which checkout answered.`)
  for (let i = 1; i <= 40; i++) {
    const n = String(i).padStart(2, '0')
    const tags = i % 3 === 0 ? '[harbor]' : '[beacon, harbor]'
    const said = i % 4 === 0 ? 'A plain note.' : 'The lantern swings over the quay.'
    const more = Array.from({ length: 24 }, (_, k) => `Paragraph ${k + 1}. ${'A sentence that makes the body longer. '.repeat(4)}`).join('\n\n')
    item(`note-${n}`, `title: note ${n}\nkind: story\nstate: inbox\ncreated: 2026-12-20\ntags: ${tags}`, `${said} Note ${n} of ${machine}.\n\n${more}`)
  }
  writeFileSync(join(future, '.ranger/roadmap.yaml'), slugs.map((s) => `- ${s}`).join('\n') + '\n')
  const git = (...args) => execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@invalid', ...args], { cwd: root })
  git('add', '-A')
  git('commit', '-qm', 'fixture')
  return root
}
const checkouts = { fortyfive: fixture('fortyfive'), twentytwo: fixture('twentytwo') }

// one loopback Ranger per checkout, which the check can replace.
const rangerPort = { fortyfive: at(6), twentytwo: at(7) }
const rangers = {}
const startRanger = async (machine, build) => {
  const env = { ...process.env, HOME: join(t.dir, 'home'), XDG_STATE_HOME: join(t.dir, 'xdg/state'), XDG_CONFIG_HOME: join(t.dir, 'xdg/config'), XDG_DATA_HOME: join(t.dir, 'xdg/data') }
  const proc = spawn(join(bins, `ranger-${build}`), ['serve', '--port', String(rangerPort[machine])], { cwd: checkouts[machine], env, stdio: 'ignore' })
  proc.exited = new Promise((r) => proc.once('exit', r))
  rangers[machine] = proc
  await until(`${machine}'s Ranger (${build}) to answer`, async () => (await fetch(`http://127.0.0.1:${rangerPort[machine]}/api/v1/projects`).catch(() => null))?.ok)
}
const stopRanger = async (machine) => {
  const proc = rangers[machine]
  proc.kill('SIGINT')
  await proc.exited
}
process.on('exit', () => Object.values(rangers).forEach((p) => p.exitCode === null && p.kill('SIGKILL')))
await startRanger('fortyfive', 'a')
await startRanger('twentytwo', 'a')
process.env.MEGA_SPIKE_RANGER = Object.entries(checkouts).map(([m, c]) => `${c}=http://127.0.0.1:${rangerPort[m]}`).join(',')

// central and the machines, as combined's.
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const wire = await relay({ port: at(5), to: at(1) })

// pages: the suite's Chromium, or a Firefox with the same page-error and
// off-site watch.
let open = t.page
const geckoErrors = []
if (gecko) {
  const { firefox } = await import('playwright')
  const browser = await firefox.launch({ executablePath: gecko })
  process.on('exit', () => browser.close().catch(() => {}))
  open = async ({ fixtureTLS = false, init, initArg, beside } = {}) => {
    const ctx = beside ? beside.context() : await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: fixtureTLS })
    if (init) await ctx.addInitScript(init, initArg)
    const p = await ctx.newPage()
    p.on('pageerror', (e) => geckoErrors.push(String(e)))
    p.on('request', (r) => !/^(https|wss):\/\/localhost:|^https?:\/\/127\.0\.0\.1:|^data:/.test(r.url()) && geckoErrors.push(`off-site: ${r.url()}`))
    return p
  }
}
const a = await open({ fixtureTLS: true, init: (mode) => localStorage.setItem('mega-spike-ranger', mode), initArg: approach })
const asked = []
a.on('request', (r) => asked.push(r.url()))
// each press of the next-waiting key as mega's own handlers hear it.
await a.context().addInitScript(() => {
  window.addEventListener('keydown', (e) => e.ctrlKey && e.code === 'Slash' && window === window.top && (window.__slash = (window.__slash ?? 0) + 1), true)
})
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'central opens signed in')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })

const machines = {
  fortyfive: under.machine('fortyfive', at(3)),
  twentytwo: under.machine('twentytwo', at(4)),
}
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
  project[name] = (await post(name, '/api/projects', { name: 'shared', checkout: checkouts[name] })).id
}
const combined = async () => (await ask('GET', '/api/state')).json()
const live = async (name) => (await combined()).environments.find((e) => e.name === name)?.live === true
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo'))), 'both machines are live')
const env = {}
for (const e of (await combined()).environments) env[e.name] = e.id
const q = (name, id) => `${env[name]}.${id}`
const P = { fortyfive: q('fortyfive', project.fortyfive), twentytwo: q('twentytwo', project.twentytwo) }
const launch = async (name, harness, prompt, extra = {}) => (await post(name, `/api/projects/${project[name]}/conversations`, { harness, prompt, ...extra })).id
const local = async (name, path) => (await fetch(`${machines[name].url}${path}`)).json()
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c.state === 'running' && !c.turn_active && c.last_seq > 2)((await local(name, '/api/state')).conversations.find((c) => c.id === id)))
const c = {}
c.retry = await launch('fortyfive', 'claude', 'echo\nThe retry loop backs off now.')
c.cache = await launch('fortyfive', 'codex', 'limits 41', { name: 'cache notes' })
c.ask = await launch('twentytwo', 'claude', 'ask')
c.survey = await launch('twentytwo', 'codex', 'limits 73', { name: 'survey of logs' })
for (const id of [c.retry, c.cache]) await rest('fortyfive', id)
await rest('twentytwo', c.survey)

// stage 1: Ranger's reads through central, from the machine that owns each
// project, with nothing in the path but the project's id.
const through = (name, path) => ask('GET', `/api/projects/${P[name]}/ranger/${path}`)
for (const name of ['fortyfive', 'twentytwo']) {
  const index = await through(name, 'api/v1/projects')
  const projects = index.ok() ? (await index.json()).projects : []
  check(projects.length === 1 && projects[0].name === 'shared' && projects[0].convention === 2, `${name}: Ranger's project index through central holds its one v2 project (${index.status()})`)
  const v2 = await through(name, 'api/v1/projects/shared/v2/project')
  const items = v2.ok() ? Object.keys((await v2.json()).items) : []
  check(items.length === 41, `${name}: the v2 project through central, ${items.length} items`)
  const item = await through(name, 'api/v1/projects/shared/v2/items/the-shared-card')
  const content = item.ok() ? (await item.json()).content : ''
  check(content.includes(`This card lives on ${name}.`), `${name}: the shared card's text is ${name}'s own checkout's`)
  const manifest = await through(name, 'embed/manifest.json')
  const entry = manifest.ok() ? (await manifest.json())['src/embed.tsx'].file : null
  const module = entry ? await through(name, `embed/${entry}`) : null
  check(module?.ok() && module.headers()['content-type'].startsWith('text/javascript'), `${name}: Ranger's built module through central, as JavaScript (${module?.headers()['content-type']})`)
}
for (const [path, why] of [
  ['future/shared/the-shared-card/index.md', 'an attachment route'],
  ['roadmap/shared/x.png', 'the v1 attachment route'],
  ['api/v1/projects/shared/board', 'a read the trial does not pass'],
  ['embed/..%2f..%2fapi%2fv1%2fprojects', 'a path that climbs'],
]) {
  const r = await through('fortyfive', path)
  check(!r.ok() && !(await r.text()).includes('"projects"'), `${why} is refused (${path}: ${r.status()})`)
}
const written = await ask('POST', `/api/projects/${P.fortyfive}/ranger/api/v1/projects/shared/v2/items`, { title: 'x' })
check(written.status() === 404 || written.status() === 405, `a write is not passed (${written.status()})`)
const unknown = await ask('GET', `/api/projects/${env.fortyfive}.nope/ranger/api/v1/projects`)
check(unknown.status() === 404, `a project the machine does not have reaches no Ranger (${unknown.status()})`)

// cut twentytwo's link: a fresh read there fails once central knows, and
// fortyfive's still answers; back, twentytwo's answers again.
wire.lose()
must(await soon(async () => !(await live('twentytwo')), 60000), 'twentytwo’s link lost, central says so')
const lost = await through('twentytwo', 'api/v1/projects/shared/v2/items/the-shared-card')
const lostBody = await lost.json().catch(() => ({}))
check(!lost.ok() && lostBody.code === 'environment_not_live', `a fresh read on twentytwo fails (${lost.status()} ${lostBody.code})`)
const still = await through('fortyfive', 'api/v1/projects/shared/v2/items/the-shared-card')
check(still.ok() && (await still.json()).content.includes('This card lives on fortyfive.'), 'and fortyfive’s still answers')
wire.restore()
must(await soon(() => live('twentytwo'), 60000), 'twentytwo’s link back')
const back = await through('twentytwo', 'api/v1/projects/shared/v2/items/the-shared-card')
check(back.ok() && (await back.json()).content.includes('This card lives on twentytwo.'), 'twentytwo’s Ranger answers again')

// finish ends the run, with Firefox's page errors as steps of their own.
async function finish() {
  if (gecko) check(geckoErrors.length === 0, `no page errors in Firefox${geckoErrors.length ? `: ${geckoErrors.join('; ')}` : ''}`)
  await t.done()
}

// the parts of the page.
const nav = (page) => page.locator('nav.sidebar')
const projectRow = (name) => nav(a).locator('.project-row').filter({ has: a.locator('.owner-name', { hasText: name }) })
const glyph = (name) => projectRow(name).getByRole('button', { name: /^Ranger for / })
const openRangerFortyfive = async () => {
  await glyph('fortyfive').click()
  await until('fortyfive’s Ranger to show', () => pane('fortyfive').isVisible())
}
const pane = (name) => a.locator(`.ranger-pane[data-ranger="${P[name]}"]`)
// R is Ranger's view of a machine's project: in the frame, or in the host
// element, whose shadow root Playwright's locators enter.
const R = (name) => (approach === 'frame' ? pane(name).frameLocator('iframe') : pane(name).locator('.ranger-host'))
const box = a.getByLabel('Reply', { exact: true })
const waits = () => nav(a).locator('.needs-you .tree-item.waiting')
const hash = () => new URL(a.url()).hash
// openAt opens a conversation by its address, as a press in the panel does.
const openAt = (id) => a.evaluate((h) => (window.location.hash = h), `#/c/${id}`)
const scrolled = (view) => view.locator('.v2-body').evaluate((e) => e.scrollTop)
const results = (view) => view.locator('.search-results li')
// whether el has the keys: the focused element of its document or shadow
// root, with the host or frame focused in mega's document.
const hasKeys = (locator) =>
  locator.evaluate((el) => {
    const root = el.getRootNode()
    const top = window.top.document.activeElement
    return root.activeElement === el && (window === window.top ? root === document || top === root.host : top === window.frameElement)
  })

// scenario 1, the baseline: fortyfive's standalone Ranger in a tab of its
// own, the same search, item and Back.
const searchFlow = async (page, view, label) => {
  await view.locator('.surface-nav').getByRole('link', { name: 'search' }).click()
  await view.locator('#project-search-words').fill('lantern')
  await view.locator('#project-search-tag').selectOption('beacon')
  const counted = await soon(async () => (await view.locator('.search-count').innerText()) === '20 items')
  check(counted, `${label}: search by word and tag finds 20 items (${await view.locator('.search-count').innerText()})`)
  const room = await view.locator('.v2-body').evaluate((e) => ({ scroll: e.scrollHeight, client: e.clientHeight }))
  check(room.scroll > room.client * 1.5, `${label}: the results scroll (${room.scroll} in ${room.client})`)
  await view.locator('.v2-body').evaluate((e) => (e.scrollTop = 700))
  const before = await scrolled(view)
  const target = results(view).nth(12).locator('a').first()
  const title = await target.innerText()
  await target.click()
  check(await soon(async () => (await view.locator('.item-page h2').innerText()) === title), `${label}: the result opens its item (${title})`)
  await page.evaluate(() => history.back())
  const atSearch = await soon(async () => (await view.locator('.search-count').count()) === 1)
  const words = atSearch ? await view.locator('#project-search-words').inputValue() : null
  const tag = atSearch ? await view.locator('#project-search-tag').inputValue() : null
  const count = atSearch ? await view.locator('.search-count').innerText() : null
  check(atSearch && words === 'lantern' && tag === 'beacon' && count === '20 items', `${label}: Back once returns to the search with its words and tag (${words}, ${tag}, ${count})`)
  const after = atSearch ? await scrolled(view) : null
  observed(`${label}: the results list was at ${before}px when the item opened, and at ${after}px after Back`)
  return { title, before, after }
}
{
  const s = await open()
  await s.goto(`http://127.0.0.1:${rangerPort.fortyfive}/p/shared`)
  await s.locator('.surface-nav').waitFor()
  const baseline = await searchFlow(s, s.locator('body'), 'standalone')
  observed(`standalone: the address after Back is ${new URL(s.url()).pathname}${new URL(s.url()).search}`)
  await s.close()
  void baseline
}

// stage 2: fortyfive's Ranger in mega's main pane.
must(await soon(async () => (await projectRow('fortyfive').count()) === 1 && (await projectRow('twentytwo').count()) === 1), 'central’s page lists both projects')
check((await glyph('fortyfive').count()) === 1 && (await glyph('twentytwo').count()) === 1, 'each project row has the trial Ranger glyph')
const before = asked.length
await glyph('fortyfive').click()
const F = R('fortyfive')
must(await soon(async () => (await F.locator('.surface-nav').count()) === 1, 20000), `the glyph opens fortyfive's Ranger in the main pane (${hash()})`)
check(hash() === `#/r/${encodeURIComponent(P.fortyfive)}`, `the address names fortyfive's project (${hash()})`)
check(asked.slice(before).every((u) => u.startsWith(origin)), 'everything the view asked for went to central')
check((await F.locator('.mark').count()) === 0 && (await F.locator('.project-selector').count()) === 0, 'the view has no standalone mark or project selector')
check(await soon(async () => /mega/.test(await a.title()) && !/ranger/.test(await a.title())), `the tab's title is mega's (${await a.title()})`)

// what each application's styles do to the other's.
const megaLook = await a.evaluate(() => {
  const app = document.querySelector('.app')
  const s = getComputedStyle(document.documentElement)
  return { bg: s.getPropertyValue('--bg').trim(), scheme: s.colorScheme, appDisplay: app ? getComputedStyle(app).display : null, side: getComputedStyle(document.querySelector('nav.sidebar')).backgroundColor }
})
const rangerLook = await F.locator('.app').evaluate((app) => {
  const h2 = app.querySelector('h2')
  const s = getComputedStyle(app)
  return { bg: s.backgroundColor, color: s.color, font: s.fontFamily, size: s.fontSize, height: app.getBoundingClientRect().height, h2: h2 ? getComputedStyle(h2).textTransform : null }
})
observed(`mega with Ranger open: --bg ${megaLook.bg}, color-scheme ${megaLook.scheme}, the page's grid ${megaLook.appDisplay}, side panel ${megaLook.side}`)
observed(`Ranger's view: background ${rangerLook.bg}, text ${rangerLook.color}, ${rangerLook.size} ${rangerLook.font}, ${rangerLook.height}px tall`)
const mainBox = await a.locator('main.main').boundingBox()
const viewBox = await pane('fortyfive').boundingBox()
check(Math.abs(mainBox.width - viewBox.width) < 1 && Math.abs(mainBox.height - viewBox.height) < 1, `the view takes the whole main pane (${Math.round(viewBox.width)}x${Math.round(viewBox.height)} of ${Math.round(mainBox.width)}x${Math.round(mainBox.height)})`)
check(megaLook.appDisplay === 'grid' && megaLook.scheme === 'light dark', `mega's own layout and palette are untouched (${megaLook.appDisplay}, ${megaLook.scheme})`)
await t.shot(a, `${approach}-first`)
if (approach === 'unscoped') {
  // what it does to mega is the evidence; the scenarios are the others'.
  await finish()
}

// scenario 1 in mega.
const inMega = await searchFlow(a, F, approach)
const trail = [hash()]
await results(F).filter({ hasText: inMega.title }).locator('a').first().click()
await F.locator('.item-page').waitFor()
trail.push(hash())
await F.getByRole('button', { name: 'edit', exact: true }).click()
const body = F.locator('#editor-body')
await body.waitFor()
const typed = ' Half written in mega.'
await body.evaluate((el) => el.setSelectionRange(el.value.length, el.value.length))
await body.focus()
await a.keyboard.type(typed)
const draft = await body.inputValue()
check(draft.endsWith(typed), 'an edit is left half written in the item’s body')
const cursor = draft.length - 5
await body.evaluate((el, at) => el.setSelectionRange(at, at), cursor)
check(await hasKeys(body), 'the body has the keys')
const itemScroll = await F.locator('.v2-body').evaluate((e) => ((e.scrollTop = 120), e.scrollTop))
const editScroll = await body.evaluate((e) => ((e.scrollTop = 300), e.scrollTop))
observed(`the item page with the editor open scrolls by ${itemScroll}px, and the body's box by ${editScroll}px`)

// scenario 2: Ctrl+/ from the edit, the request on twentytwo, back and forth.
const slashes = () => a.evaluate(() => window.__slash ?? 0)
const pressed = await slashes()
await a.keyboard.press('Control+Slash')
const askId = q('twentytwo', c.ask)
check(await soon(() => hash() === `#/c/${askId}`), `Ctrl+/ in Ranger's editor opens the request waiting on twentytwo (${hash()})`)
check((await slashes()) === pressed + 1, `mega heard the key once (${(await slashes()) - pressed})`)
trail.push(hash())
const card = a.locator('.request-card')
await card.waitFor()
must((await card.innerText()).includes('echo fake') && (await card.locator('.owner-name').innerText()) === 'asked on twentytwo', 'the request is the fake shim’s echo on twentytwo')
await card.locator('button[data-answer="allow"]').click()
check(await soon(async () => (await local('twentytwo', '/api/state')).conversations.find((x) => x.id === c.ask).pending.length === 0), 'the request is answered on twentytwo')
const reply = 'a reply drafted on twentytwo'
await box.fill(reply)
await box.evaluate((el) => el.setSelectionRange(8, 8))
await glyph('fortyfive').click()
check(await soon(async () => (await pane('fortyfive').isVisible()) && (await body.isVisible())), `fortyfive's glyph returns to Ranger with the editor open (${hash()})`)
trail.push(hash())
check(hash() === trail[1], `at the item's own address (${hash()})`)
check((await body.inputValue()) === draft, 'the half-written edit is there')
const sel = await body.evaluate((el) => [el.selectionStart, el.selectionEnd])
check(sel[0] === cursor && sel[1] === cursor, `with its cursor where it was (${sel})`)
check(await soon(() => hasKeys(body)), 'and the keys')
const itemScrollBack = await F.locator('.v2-body').evaluate((e) => e.scrollTop)
check(itemScrollBack === itemScroll, `the item page is scrolled where it was (${itemScrollBack}, was ${itemScroll})`)
const editScrollBack = await body.evaluate((e) => e.scrollTop)
check(editScrollBack === editScroll, `the body's box is scrolled where it was (${editScrollBack}, was ${editScroll})`)
await openAt(askId)
check(await soon(async () => hash() === `#/c/${askId}` && (await box.inputValue()) === reply), 'switching back, the reply draft is there')
const boxSel = await box.evaluate((el) => [el.selectionStart, el.selectionEnd])
observed(`the reply box's cursor after the switch: ${boxSel} (left at 8,8); focused ${await box.evaluate((el) => document.activeElement === el)}`)
trail.push(hash())
observed(`the trail: ${trail.join(' → ')}`)

// Back after the switches.
await a.evaluate(() => history.back())
await a.waitForTimeout(300)
const back1 = { hash: hash(), ranger: await pane('fortyfive').isVisible(), editor: await body.isVisible().catch(() => false) }
await a.evaluate(() => history.back())
await a.waitForTimeout(300)
const back2 = { hash: hash(), ranger: await pane('fortyfive').isVisible(), conversation: await a.locator('.conversation').isVisible() }
observed(`Back from the conversation: ${back1.hash} (Ranger ${back1.ranger ? 'shown' : 'hidden'}, editor ${back1.editor ? 'open' : 'gone'}); Back again: ${back2.hash} (${back2.ranger ? 'Ranger' : back2.conversation ? 'the conversation' : 'neither'})`)
check(back1.hash === trail[3] && back1.ranger && back1.editor, 'Back from the conversation returns to Ranger with the edit open')
check(back2.hash === trail[2] && back2.conversation, 'and Back again to the request’s conversation')
await a.evaluate(() => history.forward())
check(await soon(async () => hash() === trail[3] && (await body.inputValue()) === draft), 'Forward to Ranger, the edit still there')

// title, palettes and the rail, with the editor open.
check(/mega/.test(await a.title()) && !/ranger/.test(await a.title()), `the tab's title is mega's with Ranger shown (${await a.title()})`)
const colours = async () => ({
  mega: await a.evaluate(() => getComputedStyle(document.body).backgroundColor),
  side: await a.locator('nav.sidebar').evaluate((e) => getComputedStyle(e).backgroundColor),
  ranger: await F.locator('.app').evaluate((e) => getComputedStyle(e).backgroundColor),
  rangerText: await F.locator('.app').evaluate((e) => getComputedStyle(e).color),
  megaText: await a.evaluate(() => getComputedStyle(document.body).color),
  lane: await F.locator('.editor-form, .item-page').first().evaluate((e) => getComputedStyle(e).backgroundColor),
})
const light = await colours()
await t.shot(a, `${approach}-edit-light`)
await nav(a).getByRole('button', { name: 'Switch to the dark palette' }).click()
check(await soon(async () => (await a.locator('html').getAttribute('data-palette')) === 'dark'), 'mega switches to the dark palette with Ranger open')
const dark = await colours()
await t.shot(a, `${approach}-edit-dark`)
observed(`light: mega ${light.mega} / ${light.megaText}, Ranger ${light.ranger} / ${light.rangerText}; dark: mega ${dark.mega} / ${dark.megaText}, Ranger ${dark.ranger} / ${dark.rangerText}`)
check(light.ranger === light.mega && light.rangerText === light.megaText, `light: Ranger's background and text are mega's (${light.ranger} ${light.rangerText})`)
check(dark.ranger === dark.mega && dark.rangerText === dark.megaText, `dark: Ranger follows mega's palette (${dark.ranger} ${dark.rangerText})`)
check((await body.inputValue()) === draft, 'the edit survives the palette switch')
observed(`after pressing mega's palette control, the keys are ${(await hasKeys(body)) ? 'still in the editor' : 'on the control'}`)
await body.focus()
await a.keyboard.press('Control+Quote')
check(await soon(() => a.locator('nav.rail').isVisible()), 'Ctrl+’ folds the side panel to the rail from inside Ranger’s editor')
const folded = { main: await a.locator('main.main').boundingBox(), view: await pane('fortyfive').boundingBox() }
check(Math.abs(folded.main.width - folded.view.width) < 1, `folded, the view takes the wider pane (${Math.round(folded.view.width)} of ${Math.round(folded.main.width)})`)
check((await body.inputValue()) === draft && (await hasKeys(body)), `folded, the edit and the keys are kept (focus ${await hasKeys(body)})`)
await t.shot(a, `${approach}-edit-dark-rail`)
await a.locator('nav.rail').getByRole('button', { name: 'Switch to the light palette' }).click()
check(await soon(async () => (await a.locator('html').getAttribute('data-palette')) === 'light'), 'and back to the light palette from the rail')
await t.shot(a, `${approach}-edit-light-rail`)
await a.keyboard.press('Control+Quote')
check(await soon(() => nav(a).isVisible()), 'and opens it again')

// Back further, into Ranger's own history, with the edit open: the trail
// is search, item, conversation, item (here), conversation.
const steps = []
for (let i = 0; i < 3; i++) {
  await a.evaluate(() => history.back())
  await a.waitForTimeout(400)
  const shown = (await pane('fortyfive').isVisible()) ? 'Ranger' : (await a.locator('.conversation').isVisible()) ? 'conversation' : 'other'
  steps.push(`${hash()} (${shown}${shown === 'Ranger' ? `, editor ${(await body.count()) ? 'open' : 'closed'}` : ''})`)
}
observed(`Back three times from the edit: ${steps.join(' → ')}`)
await a.evaluate(() => history.go(3))
await a.waitForTimeout(400)
observed(`Forward three times: ${hash()}, editor ${(await body.count()) ? `open, its draft ${(await body.inputValue()) === draft ? 'kept' : 'lost'}` : 'closed, its draft lost'}`)
await F.locator('.item-page').waitFor()

// the address: a second tab at this one opens the same place, as it does
// for anything else mega shows.
{
  const second = await open({ fixtureTLS: true, beside: a })
  await second.goto(a.url())
  const view = approach === 'frame' ? second.locator('.ranger-pane iframe').contentFrame() : second.locator('.ranger-pane .ranger-host')
  await view.locator('.surface-nav').waitFor({ timeout: 20000 })
  const place = (await view.locator('.item-page h2').count()) ? `the item ${await view.locator('.item-page h2').innerText()}` : `the ${(await view.locator('.surface-current').count()) ? await view.locator('.surface-current').innerText() : 'unknown'} surface`
  observed(`a second tab at ${hash()} opens ${place}`)
  check(place === `the item ${inMega.title}`, `a second tab at the same address opens the same place in Ranger (${place})`)
  await second.close()
}

// a link Ranger follows while it is hidden, as a save that finishes after
// the operator has switched away would: it should leave mega's history
// alone, so Back from the conversation still returns to Ranger.
{
  await openAt(askId)
  await a.locator('.conversation').waitFor()
  const at = hash()
  await F.locator('.surface-nav a', { hasText: 'queue' }).evaluate((el) => el.click())
  await a.waitForTimeout(300)
  const after = { hash: hash(), ranger: await pane('fortyfive').isVisible() }
  const reads = asked.length
  await a.waitForTimeout(4500)
  const hidden = asked.slice(reads).filter((u) => u.includes(`/api/projects/${encodeURIComponent(P.fortyfive)}/ranger/`)).length
  observed(`hidden, fortyfive's Ranger made ${hidden} reads through central in 4.5 s`)
  await a.evaluate(() => history.back())
  await a.waitForTimeout(400)
  const back = { hash: hash(), ranger: await pane('fortyfive').isVisible(), surface: (await F.locator('.surface-current').count()) ? await F.locator('.surface-current').innerText() : 'none' }
  observed(`a link followed while hidden: the address ${after.hash === at ? 'stayed' : `moved to ${after.hash}`}, Ranger ${after.ranger ? 'shown' : 'hidden'}; then Back: ${back.hash}, Ranger ${back.ranger ? 'shown' : 'hidden'}, its surface ${back.surface}`)
  check(after.hash === at && !after.ranger, 'a link Ranger follows while hidden leaves mega where it is')
  check(back.ranger, `and Back from the conversation still returns to Ranger (${back.hash})`)
  await openRangerFortyfive()
}

// scenario 3: Ranger on fortyfive replaced by build B, the tab left open.
if ((await body.count()) > 0) await F.getByRole('button', { name: 'cancel' }).click().catch(() => {})
const fortyfiveReads = () => asked.filter((u) => u.includes(`/api/projects/${encodeURIComponent(P.fortyfive)}/ranger/api/v1/projects/shared/v2/project`)).length
await stopRanger('fortyfive')
await startRanger('fortyfive', 'b')
await openAt(q('fortyfive', c.retry))
await a.locator('.conversation').waitFor()
await glyph('fortyfive').click()
check(await soon(async () => (await F.locator('.build-mark').count()) === 1, 20000), `reopened, fortyfive's view is build B (${hash()})`)
await F.locator('.surface-nav').getByRole('link', { name: 'search' }).click()
check((await F.locator('.surface-current').evaluate((e) => getComputedStyle(e).textDecorationStyle)) === 'wavy', 'with build B’s styles')
const readsAt = fortyfiveReads()
await a.waitForTimeout(4500)
observed(`fortyfive's v2 project was read ${fortyfiveReads() - readsAt} times in 4.5 s after the replacement`)
check(fortyfiveReads() - readsAt <= 3, `one view polls fortyfive's Ranger, not two (${fortyfiveReads() - readsAt} reads in 4.5 s)`)
await t.shot(a, `${approach}-build-b`)
await F.locator('#project-search-words').focus()
const pressedB = await slashes()
const firstWaiting = await waits().first().getAttribute('data-conversation').catch(() => null)
await a.keyboard.press('Control+Slash')
check((await slashes()) === pressedB + 1, `after the replacement, Ctrl+/ in Ranger reaches mega once (${(await slashes()) - pressedB})`)
check(await soon(() => hash().startsWith('#/c/')), `and opens the next waiting (${hash()}, first was ${firstWaiting})`)
await glyph('twentytwo').click()
const T = R('twentytwo')
check(await soon(async () => (await T.locator('.surface-nav').count()) === 1, 20000), 'twentytwo’s Ranger opens in the same tab')
check((await T.locator('.build-mark').count()) === 0 && (await T.locator('.surface-current').evaluate((e) => getComputedStyle(e).textDecorationStyle)) !== 'wavy', 'twentytwo’s is still build A, with A’s styles')
await T.locator('.surface-nav').getByRole('link', { name: 'roadmap' }).click()
await T.locator('a.v2-card', { hasText: 'the shared card' }).click()
check(await soon(async () => (await T.locator('.item-page').innerText()).includes('This card lives on twentytwo.')), 'and reads twentytwo’s own card')
await glyph('fortyfive').click()
check(await soon(async () => (await F.locator('.build-mark').count()) === 1 && (await F.locator('#project-search-words').count()) === 1), 'fortyfive’s view is where it was left, on build B')
await t.shot(a, `${approach}-both`)

await finish()
