// Search in a Firefox-family browser, through geckodriver and a headless
// browser on a scratch profile: typing, the scope, and Back and Forward,
// which rest on what the browser keeps with a history entry; and the key.
//
//   MEGA_CHECKS_DIR=SCRATCH MEGA_CHECK_BIN=MEGA MEGA_CHECK_GECKODRIVER=DRIVER \
//     MEGA_CHECK_GECKO_BINARY=/usr/bin/librewolf node probes/search/gecko.mjs
//
// it runs its own scratch mega with the fakes, as a suite in checks/ does,
// and walks twice: with LibreWolf's fingerprinting resistance as it ships,
// on, opening Search by its button, and with it off, by the key.
//
// seen in LibreWolf 162.0.1 on 2026-12-29: with resistance on, the page is
// told Ctrl+Space for Ctrl+Shift+Space. Shift is hidden on the space alone,
// not on a letter or a mark, and its own keydown never arrives, so a page
// cannot tell the two apart.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { writeFileSync } from 'node:fs'
import { suite } from '../../checks/lib/mega.mjs'

const t = await suite('search-gecko')
const { check, until, api } = t
const atlas = await t.register('atlas', t.checkout('atlas'))
const forest = await t.register('Black Forest', t.checkout('productions/black-forest'))
const loose = await t.register('loose', t.checkout('loose'))
const music = (await api('POST', '/api/workspaces', { name: 'music' })).body.id
for (const p of [atlas, forest]) await api('PUT', `/api/workspaces/${music}/projects/${p.id}`)
const maps = (await t.launch(atlas.id, 'claude', 'echo\nthe maps', { name: 'maps' })).id
await t.idle(maps)

const driver = spawn(process.env.MEGA_CHECK_GECKODRIVER, ['--port', '0', '--profile-root', t.dir], { env: { ...process.env, HOME: `${t.dir}/home`, TMPDIR: t.dir }, stdio: ['ignore', 'pipe', 'inherit'] })
const exited = once(driver, 'exit')
let address
driver.stdout.on('data', (chunk) => (address ??= /Listening on (127\.0\.0\.1:\d+)/.exec(chunk.toString())?.[1]))
await until('geckodriver listening', () => address)
const request = async (method, path, body) => {
  const response = await fetch(`http://${address}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const { value } = await response.json()
  if (!response.ok) throw new Error(value.message)
  return value
}
let sessionId
const session = (method, path, body) => request(method, `/session/${sessionId}${path}`, body)
const run = (script, ...args) => session('POST', '/execute/sync', { script, args })
// keys presses them together, and types what is left one at a time.
const keys = (held, typed) =>
  session('POST', '/actions', {
    actions: [{ type: 'key', id: 'keyboard', actions: [...held.map((value) => ({ type: 'keyDown', value })), ...[...typed].flatMap((value) => [{ type: 'keyDown', value }, { type: 'keyUp', value }]), ...held.toReversed().map((value) => ({ type: 'keyUp', value }))] }],
  })
const [CTRL, SHIFT, TAB, ENTER, RIGHT] = ['\uE009', '\uE008', '\uE004', '\uE007', '\uE014']
const now = () =>
  run(`
    const active = document.activeElement
    return {
      heading: document.querySelector('.main h1')?.textContent ?? null,
      text: document.querySelector('.search-field input')?.value ?? null,
      scope: document.querySelector('.search-scope label:has(input:checked)')?.innerText ?? null,
      names: [...document.querySelectorAll('.search-results .search-name')].map((n) => n.textContent),
      focus: active.matches('.search-field input') ? 'field' : (active.dataset.project ?? active.tagName),
      draft: document.querySelector('form.reply textarea')?.value ?? null,
      same: window.__document ?? null,
    }`)
const step = async (what, pred) => {
  let last
  const ok = await until(what, async () => pred((last = await now()))).then(
    () => true,
    () => false,
  )
  check(ok, `${what}${ok ? '' : `: ${JSON.stringify(last)}`}`)
}

// walk is the whole of it in a fresh profile, Search opened by open.
async function walk(how, prefs, open) {
  const opened = await request('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': { args: ['-headless'], binary: process.env.MEGA_CHECK_GECKO_BINARY, prefs } } } })
  sessionId = opened.sessionId
  t.say(`${opened.capabilities.browserName} ${opened.capabilities.browserVersion}, ${how}`)
  await session('POST', '/url', { url: `${t.url}/?workspace=${music}#/c/${maps}` })
  await until('the reply box', async () => (await now()).draft !== null)
  await run("window.__document = 'the same'; window.__keys = []; addEventListener('keydown', (e) => window.__keys.push(`${e.code} ${e.ctrlKey} ${e.shiftKey}`), true); document.querySelector('form.reply textarea').focus()")
  await keys([], 'a draft')
  await open()
  await step(`${how}: Search opens in its field, on the workspace`, (s) => s.focus === 'field' && s.scope === 'music' && s.names.join() === 'atlas,Black Forest')
  await keys([], 'black prod')
  await step('typing narrows it', (s) => s.text === 'black prod' && s.names.join() === 'Black Forest')
  await keys([], TAB + TAB + ENTER)
  await step('Tab and Enter open the result', (s) => s.heading === 'Black Forest' && s.text === null)
  await session('POST', '/back', {})
  await step('Back has the text, and the focus on the result', (s) => s.text === 'black prod' && s.focus === forest.id)
  await session('POST', '/forward', {})
  await step('Forward is the project', (s) => s.heading === 'Black Forest')
  await open()
  await step('a second search is blank', (s) => s.text === '' && s.focus === 'field')
  await keys([], 'loose')
  await keys([], TAB + RIGHT)
  await step('the arrow key broadens it', (s) => s.scope === 'All projects' && s.names.join() === 'loose')
  await run('window.history.go(-2)')
  await step('two entries at one address keep their own searches', (s) => s.text === 'black prod' && s.scope === 'music' && s.focus === forest.id)
  await run('window.history.go(2)')
  await step('both ways', (s) => s.text === 'loose' && s.scope === 'All projects')
  await until('the outside result', async () => (await now()).names.join() === 'loose')
  await run("document.querySelector('.search-results a').focus()")
  await keys([], ENTER)
  await step('a result outside opens in the same document', (s) => s.heading === 'loose' && s.same === 'the same')
  await session('POST', '/back', {})
  await step('and Back is the broadened search, on it', (s) => s.scope === 'All projects' && s.focus === loose.id && s.same === 'the same')
  writeFileSync(`${t.dir}/shots/search.png`, Buffer.from(await session('GET', '/screenshot'), 'base64'))
  await run('window.history.go(-3)')
  await step('the draft is still in the reply box', (s) => s.draft === 'a draft' && s.heading === 'maps')
}
const close = () => request('DELETE', `/session/${sessionId}`).catch(() => {})
const theKey = () => keys([CTRL, SHIFT], ' ')

try {
  await walk('resistance on, by the button', {}, () => run("document.querySelector('.side-foot-actions button[aria-label^=\"Search\"], .side-foot-actions button[title^=\"Search\"]').click()"))
  await run('window.__keys.length = 0')
  await theKey()
  const got = await run('return window.__keys.join()')
  check(got === 'Space true false', `resistance on, Ctrl+Shift+Space reaches the page without its Shift: ${got}`)
  await close()
  await walk('resistance off, by the key', { 'privacy.resistFingerprinting': false }, theKey)
} finally {
  await close()
  driver.kill()
  await exited
}
await t.done()
