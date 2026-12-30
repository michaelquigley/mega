// browser check: Search, finding a project and coming back to the search, and
// a project suspended, found there and resumed.
//
//   make checks SUITE=search
//
// the first half is a standalone mega. the workspace music holds atlas, with
// two conversations, and Black Forest and one of a very long path, with none;
// bare holds nothing; loose is in neither. night-drive joins later, in studio
// and solo, and is put away and taken up again there. the second half is
// central's page, with Black Forest at one path on two machines, fortyfive's
// alone in central's music, and suspended and resumed from both pages.
//
// README.md says what each part checks and names its screenshots.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, footStatus, reconnectable, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('search')
const { url, check, must, api, convOf } = t

const soon = async (pred, ms = 10000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// Search as a page shows it.
const field = (p) => p.getByRole('searchbox', { name: /^Find a project by name/ })
const results = (p) => p.locator('.search-results a')
const names = (p) => p.locator('.search-results .search-name').allTextContents()
const said = (p) => p.locator('.search-said').innerText()
const scopes = (p) => p.getByRole('radiogroup', { name: 'Scope' }).getByRole('radio')
const scope = (p) => p.getByRole('radiogroup', { name: 'Scope' }).locator('label:has(input:checked)').innerText()
const shows = (p, wanted) => soon(async () => same(await names(p), wanted))
const focused = (p) => p.evaluate(() => (document.activeElement?.matches('.search-field input') ? 'the field' : (document.activeElement?.dataset?.project ?? document.activeElement?.tagName)))
const button = (p) => p.locator('.side-foot').getByRole('button', { name: /^Search \(/ })
const searchKey = (p) => p.keyboard.press('Control+Shift+Space')
const reply = (p) => p.getByRole('textbox', { name: 'Reply', exact: true })
const heading = (p) => p.locator('.main h1').first().innerText()
const settle = (p) => p.waitForTimeout(250)
// how far the page's own column runs past its room.
const over = (p) => p.locator('.main').evaluate((m) => m.scrollWidth - m.clientWidth)

const atlas = await t.register('atlas', t.checkout('atlas'))
const forest = await t.register('Black Forest', t.checkout('productions/black-forest'))
const long = await t.register('a long way down', t.checkout(`${'a-directory-with-quite-a-long-name/'.repeat(6)}work`))
const loose = await t.register('loose', t.checkout('loose'))
const workspace = async (name, ...projects) => {
  const r = await api('POST', '/api/workspaces', { name })
  must(r.status === 201, `${name} made`)
  for (const p of projects) must((await api('PUT', `/api/workspaces/${r.body.id}/projects/${p.id}`)).status === 200, `${p.name} joins ${name}`)
  return r.body.id
}
const music = await workspace('music', atlas, forest, long)
const bare = await workspace('bare')
const maps = (await t.launch(atlas.id, 'claude', 'echo\nthe maps', { name: 'maps' })).id
const legend = (await t.launch(atlas.id, 'claude', 'echo\nthe legend', { name: 'legend' })).id
for (const id of [maps, legend]) await t.idle(id)

const page = await t.page()
const asked = []
page.on('request', (r) => asked.push(`${r.method()} ${new URL(r.url()).pathname}`))
await page.goto(`${url}/?workspace=${music}#/c/${maps}`)
await reply(page).waitFor()
await until('maps read', async () => ((c) => c.read_seq === c.last_seq)(await convOf(maps)))
await reply(page).fill('a draft kept through a search')
await page.getByRole('textbox', { name: 'Filter the conversations' }).fill('maps')

// from the rail, over a draft and a filter.
await page.keyboard.press('Control+Quote')
await page.locator('nav.rail').waitFor()
const unread = (await convOf(legend)).read_seq
asked.length = 0
await button(page).click()
const all = ['a long way down', 'atlas', 'Black Forest']
check((await shows(page, all)) && (await focused(page)) === 'the field' && (await field(page).inputValue()) === '', 'Search opens from the rail, blank, with the cursor in its field and the workspace’s projects by name')
check((await scope(page)) === 'music' && same(await page.getByRole('radiogroup', { name: 'Scope' }).locator('label').allInnerTexts(), ['music', 'All projects']) && (await said(page)) === '3 projects in music', `it starts in the tab’s workspace, with All projects beside it (${await said(page)})`)
const drawn = await button(page).evaluate((b) => ({ current: b.getAttribute('aria-current'), fill: getComputedStyle(b).backgroundColor }))
check(drawn.current === 'true' && drawn.fill !== 'rgba(0, 0, 0, 0)', `its button is drawn as selected (${JSON.stringify(drawn)})`)
await t.shot(page, 'search-rail')

const steps = await page.evaluate(() => window.history.length)
await field(page).pressSequentially('PRODUCTIONS  black')
check(await shows(page, ['Black Forest']), 'part of a path and part of a name, in another case, find the one project, which has no conversation')
check((await page.evaluate(() => window.history.length)) === steps, 'typing adds no step for Back')
// by the keyboard alone: past the scope and which projects, a stop each, to
// the result.
await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
check((await focused(page)) === forest.id, 'Tab goes from the field past the scope and which projects to the result')
await page.keyboard.press('Enter')
check((await soon(async () => (await heading(page)) === 'Black Forest')) && page.url().endsWith(`/?workspace=${music}#/p/${forest.id}`), 'Enter opens its page in the workspace')
check(!asked.some((r) => r.startsWith('POST') || r.includes('/events') || r.includes('/environment')) && (await convOf(legend)).read_seq === unread, `searching and opening it asked nothing of the project and read nothing (${asked.join(', ')})`)
await page.goBack()
check((await shows(page, ['Black Forest'])) && (await field(page).inputValue()) === 'PRODUCTIONS  black' && (await focused(page)) === forest.id, 'Back finds the search as it was, with the focus on the result opened')
await page.goForward()
await until('the project again', async () => (await heading(page)) === 'Black Forest')
await page.goBack()
await shows(page, ['Black Forest'])

// nothing matches, and nothing is widened for it.
await field(page).fill('loose')
check((await soon(async () => (await said(page)) === 'No project in music matches “loose”.')) && (await results(page).count()) === 0 && (await scope(page)) === 'music', 'a project outside the workspace is not found there, and the scope stays')
await t.shot(page, 'search-none')
await field(page).fill('')
check(await shows(page, all), 'clearing the field lists the workspace again')
await page.goBack()
check((await soon(async () => (await reply(page).inputValue()) === 'a draft kept through a search')) && (await heading(page)) === 'maps', 'Back once more is the conversation, with its draft')
await page.keyboard.press('Control+Quote')
check((await page.getByRole('textbox', { name: 'Filter the conversations' }).inputValue()) === 'maps', 'and the side panel’s filter is as it was')

// the key.
await reply(page).focus()
await page.keyboard.press('Control+Space')
await settle(page)
check((await field(page).count()) === 0, 'Ctrl+Space stays the reply box’s')
await page.evaluate(() => {
  const press = (extra) => new KeyboardEvent('keydown', { code: 'Space', key: ' ', ctrlKey: true, shiftKey: true, bubbles: true, cancelable: true, ...extra })
  window.__taken = [{ isComposing: true }, { altKey: true }, { metaKey: true }].map((extra) => !document.activeElement.dispatchEvent(press(extra)))
})
await settle(page)
check(same(await page.evaluate(() => window.__taken), [false, false, false]) && (await field(page).count()) === 0, 'the key is left alone while text is composed, and with Alt or Meta')
await page.getByRole('button', { name: 'Register a project', exact: true }).click()
await page.locator('dialog[open]').waitFor()
await searchKey(page)
await settle(page)
check((await field(page).count()) === 0 && (await page.locator('dialog[open]').count()) === 1, 'behind a dialog it does nothing')
await page.keyboard.press('Escape')
await page.locator('dialog[open]').waitFor({ state: 'detached' })
await reply(page).focus()
await searchKey(page)
check((await shows(page, all)) && (await focused(page)) === 'the field', 'from the reply box it opens Search in its field')
await field(page).fill('atlas')
await page.locator('nav.sidebar .palette-toggle').focus()
await page.keyboard.press('Tab')
check(await button(page).evaluate((b) => b === document.activeElement), 'Tab goes from the palette toggle straight to Search in the panel')
await searchKey(page)
const chosen = await field(page).evaluate((f) => [f.selectionStart, f.selectionEnd])
check((await focused(page)) === 'the field' && (await field(page).inputValue()) === 'atlas' && same(chosen, [0, 5]), 'pressed again there, it puts the cursor back in the field with the text selected')

// two entries with one address: each keeps its own search.
await results(page).first().click()
await until('atlas', async () => (await heading(page)) === 'atlas')
await button(page).click()
check((await shows(page, all)) && (await field(page).inputValue()) === '' && (await scope(page)) === 'music', 'a search opened afresh is blank and in the workspace')
await field(page).fill('forest')
await scopes(page).first().focus()
await page.keyboard.press('ArrowRight')
check((await soon(async () => (await scope(page)) === 'All projects')) && (await field(page).inputValue()) === 'forest' && (await said(page)) === '1 of 4 projects', `the arrow keys choose the scope, and the text stays (${await said(page)})`)
await page.evaluate(() => window.history.go(-2))
check((await shows(page, ['atlas'])) && (await field(page).inputValue()) === 'atlas' && (await scope(page)) === 'music' && (await focused(page)) === atlas.id, 'going back two steps, from one search to another, shows the other’s text, scope and result')
await page.evaluate(() => window.history.go(2))
check((await shows(page, ['Black Forest'])) && (await scope(page)) === 'All projects', 'and forward again shows this one’s')

// a result outside the workspace, in a new tab and then in this one.
await field(page).fill('loose')
check((await shows(page, ['loose'])) && (await results(page).innerText()).includes('Opens in All projects'), 'broadened, a project outside says where it opens')
await page.evaluate(() => (window.__document = 'the same'))
const opening = page.context().waitForEvent('page')
await results(page).first().click({ modifiers: ['ControlOrMeta'] })
const other = await opening
await other.locator('.project-page h1').waitFor()
check(other.url() === `${url}/#/p/${loose.id}` && (await field(page).inputValue()) === 'loose' && page.url().endsWith(`?workspace=${music}#/search`), 'a modified click opens it in another tab, and this one stays')
await other.close()
await page.bringToFront()
await results(page).first().click()
check((await soon(async () => (await heading(page)) === 'loose')) && page.url() === `${url}/#/p/${loose.id}` && (await page.evaluate(() => window.__document)) === 'the same', 'an ordinary one opens it in All projects in the same document')
const members = (await t.readState()).workspaces.find((w) => w.id === music).members.map((m) => m.project_id)
check(!members.includes(loose.id) && (await t.projectOf(loose.id)).starred === false, 'joining and starring nothing')
await page.goBack()
check((await shows(page, ['loose'])) && (await scope(page)) === 'All projects' && (await focused(page)) === loose.id && page.url().endsWith(`?workspace=${music}#/search`), 'Back is music’s search, still broadened, on that result')
// renamed while its page is open, it is no longer there to go back to.
await page.goForward()
await until('loose', async () => (await heading(page)) === 'loose')
await api('PATCH', `/api/projects/${loose.id}`, { name: 'tight' })
await until('the new name', async () => (await heading(page)) === 'tight')
await page.goBack()
check((await shows(page, ['tight'])) && (await focused(page)) === loose.id, 'a rename shows in the results, and its path still finds it')
await field(page).fill('tight')
await results(page).first().click()
await until('tight', async () => (await heading(page)) === 'tight')
await api('PATCH', `/api/projects/${loose.id}`, { name: 'loose' })
await until('the old name', async () => (await heading(page)) === 'loose')
await page.goBack()
check((await soon(async () => (await said(page)) === 'No project matches “tight”.')) && (await focused(page)) === 'the field', 'one no longer found leaves the focus in the field')
await page.reload()
check((await soon(async () => (await field(page).inputValue()) === 'tight')) && (await scope(page)) === 'All projects', 'a reload keeps the search')

// addresses: a workspace still resolving, one that is gone, one with nothing.
const slow = await t.page()
const wire = await reconnectable(slow)
wire.hold()
await slow.goto(`${url}/?workspace=${music}#/search`)
await until('the state read held', () => wire.held() > 0)
check((await heading(slow)) === 'Connecting' && (await results(slow).count()) === 0, 'while the workspace resolves, no project is listed')
await wire.catchUp()
check((await shows(slow, all)) && (await scope(slow)) === 'music' && (await focused(slow)) === 'the field', 'then its own are')
await slow.goto(`${url}/?workspace=gone#/search`)
await slow.locator('.workspace-empty').waitFor()
check((await heading(slow)) === 'Workspace unavailable' && (await field(slow).count()) === 0 && (await slow.getByRole('button', { name: 'Search (this workspace is unavailable)' }).isDisabled()), 'a workspace that is gone is said to be, with nothing to search')
await searchKey(slow)
await settle(slow)
check((await heading(slow)) === 'Workspace unavailable', 'nor by the key')
await slow.goto(`${url}/?workspace=${bare}#/search`)
check((await soon(async () => (await said(slow)) === 'No projects in bare yet.')) && (await results(slow).count()) === 0, 'an empty workspace says it has no projects')
await field(slow).fill('atlas')
check((await said(slow)) === 'No projects in bare yet.' && (await scope(slow)) === 'bare', 'whatever is typed')
await slow.goto(`${url}/#/search`)
check((await soon(async () => (await names(slow)).length === 4)) && (await scopes(slow).count()) === 0, 'in all projects there is no scope to choose')
await slow.close()

// how it looks: at its width, and narrow, with a long path.
await page.goto(`${url}/?workspace=${music}#/search`)
await page.reload()
await scopes(page).last().check()
await field(page).fill('')
await until('all four', async () => (await names(page)).length === 4)
await t.shot(page, 'search')
await page.emulateMedia({ colorScheme: 'dark' })
await t.shot(page, 'search-dark')
await page.emulateMedia({ colorScheme: 'light' })
const wide = await over(page)
await page.keyboard.press('Control+Quote')
await page.setViewportSize({ width: 380, height: 700 })
check(wide <= 0 && (await over(page)) <= 0 && (await field(page).boundingBox()).width > 200, `a long path stays inside the column at both widths (${wide}, ${await over(page)})`)
await t.shot(page, 'search-narrow')

// a project put away and taken up again: the whole trip, in two tabs, with a
// launch and an adoption left open in two more. night-drive is an ordinary
// directory, and the one starred in studio, beside atlas; solo holds it alone.
// its approved activation leaves a line each time it runs, so a look into the
// checkout that nobody asked for is seen.
{
  const receipts = join(t.dir, 'fakeshim/receipts.jsonl')
  const marker = join(t.dir, 'activated')
  writeFileSync(receipts, '')
  writeFileSync(marker, '')
  const received = () => readFileSync(receipts, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
  const activations = () => readFileSync(marker, 'utf8').split('\n').filter(Boolean).length

  const path = t.checkout('productions/night-drive')
  mkdirSync(join(path, '.mega'))
  writeFileSync(join(path, '.mega/environment.yaml'), `activate: echo ran >> ${marker}; export CLAUDE_CONFIG_DIR=${join(t.dir, 'claudecfg')}\n`)
  const drive = await t.register('Night Drive', path, { override: false })
  const digest = (await t.projectOf(drive.id)).environment.file.digest
  must((await api('POST', `/api/projects/${drive.id}/environment/approve`, { digest })).status === 200, 'night-drive’s activation is approved')
  const studio = await workspace('studio', atlas, drive)
  const solo = await workspace('solo', drive)
  await api('PATCH', `/api/workspaces/${studio}/projects/${drive.id}`, { starred: true })
  await page.goto('about:blank')
  for (const id of [maps, legend]) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })

  const mixing = (await t.launch(drive.id, 'claude', 'burst 60', { name: 'mixing' })).id
  const takes = (await t.launch(drive.id, 'claude', 'echo\nold takes', { name: 'takes' })).id
  for (const id of [mixing, takes]) await t.idle(id)
  must((await api('POST', `/api/conversations/${takes}/archive`)).status < 300, 'takes is archived')
  const mastering = (await t.launch(drive.id, 'claude', 'ask', { name: 'mastering' })).id
  await until('its request', async () => (await convOf(mastering)).pending.length === 1)
  const project = async () => t.projectOf(drive.id)

  const one = await t.page()
  const two = await t.page()
  const launching = await t.page()
  const adopting = await t.page()
  // what a tab asks of the project beyond its state, its history and what it
  // is told to do.
  const helpers = /\/(models|paths|discover|look|environment\/approved|environment\/resolve|mcp)$/
  const calls = []
  for (const [name, p] of Object.entries({ one, two, launching, adopting })) {
    p.on('request', (r) => {
      const { pathname } = new URL(r.url())
      if (helpers.test(pathname) || (r.method() !== 'GET' && !pathname.endsWith('/read'))) calls.push(`${name}: ${r.method()} ${pathname.replace(drive.id, 'P')}`)
    })
  }
  const switchTo = async (p, name) => {
    await p.keyboard.press('Control+Shift+Backslash')
    await p.locator('.workspace-choice', { hasText: name }).click()
  }
  const suspend = (p) => p.getByRole('button', { name: 'Suspend project', exact: true })
  const resume = (p) => p.getByRole('button', { name: 'Resume project', exact: true })
  const suspended = (p) => p.locator('.project-suspended')
  const bar = (p) => p.locator('.suspended-bar')

  // one remembers a conversation in each workspace.
  await one.goto(`${url}/#/c/${maps}`)
  await reply(one).waitFor()
  await switchTo(one, 'studio')
  await one.locator('nav.sidebar .tree-item', { hasText: 'mixing' }).first().click()
  await reply(one).waitFor()
  await until('mixing read', async () => ((c) => c.read_seq === c.last_seq)(await convOf(mixing)))

  // two reads an earlier passage, with a draft.
  await two.goto(`${url}/?workspace=${studio}#/c/${mixing}`)
  await reply(two).fill('bring the pads down')
  const rows = two.locator('.events [data-seq]')
  await until('its history', async () => (await rows.count()) > 40)
  await two.locator('main.main').hover()
  await two.mouse.wheel(0, -1500)
  await settle(two)
  const passage = await rows.evaluateAll((all) => all.find((e) => e.getBoundingClientRect().top > 100).dataset.seq)
  const where = () => two.locator(`.events [data-seq="${passage}"]`).evaluate((e) => Math.round(e.getBoundingClientRect().top))

  await launching.goto(`${url}/?workspace=${studio}#/p/${drive.id}`)
  await launching.getByRole('button', { name: 'New conversation', exact: true }).click()
  const launch = launching.locator('dialog[open]')
  await launch.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nnever sent')
  await until('it can launch', () => launch.getByRole('button', { name: 'Launch', exact: true }).isEnabled())
  await adopting.goto(`${url}/?workspace=${studio}#/p/${drive.id}`)
  await adopting.getByRole('button', { name: 'Adopt a session', exact: true }).click()
  const adopt = adopting.locator('dialog[open]')
  await adopt.getByText(/no conversation holds/).waitFor()

  // refused while a request waits.
  await one.locator('.head-project').click()
  await suspend(one).waitFor()
  check((await suspended(one).count()) === 0 && (await resume(one).count()) === 0 && (await one.locator('.project-suspend').innerText()).includes('across every workspace') && !(await one.locator('.project-suspend').innerText()).includes('Ranger'), 'an active project’s page offers Suspend at its foot, saying what it releases, and nothing of Ranger where there is none')
  await suspend(one).click()
  const refused = one.locator('.project-suspend .error')
  check((await soon(async () => (await refused.innerText()).includes("'mastering' has a pending request"))) && (await convOf(mixing)).state === 'running' && (await project()).suspension === 'active', `with a request waiting it is refused, naming the conversation, and nothing is stopped (${await refused.innerText().catch(() => '')})`)
  await t.shot(one, 'suspend-refused')
  const asking = (await convOf(mastering)).pending[0].id
  await api('POST', `/api/conversations/${mastering}/answer`, { request_id: asking, decision: 'allow' })
  await t.idle(mastering)
  check((await convOf(mastering)).attention === 'unread', 'the request settled, mastering’s output is unread')

  // and done, asked once, whatever the page does while it waits.
  const ran = activations()
  const sent = received().length
  calls.length = 0
  let go = null
  let answer = null
  await one.route('**/suspend', async (route) => {
    await new Promise((r) => (go = r))
    const response = await route.fetch()
    await new Promise((r) => (answer = r))
    await route.fulfill({ response })
  })
  await suspend(one).click()
  await until('it to be asked', () => go !== null)
  check((await suspend(one).isDisabled()) && (await one.locator('.project-suspend [role="status"]').innerText()).startsWith('Suspending') && (await refused.count()) === 0, 'while it is on its way the page says so, and Suspend waits')
  // left and come back to, it is still on its way.
  await one.locator('nav.sidebar .tree-item', { hasText: 'atlas' }).first().click()
  await until('atlas', async () => (await heading(one)) === 'atlas')
  await one.goBack()
  await suspend(one).waitFor()
  check(await suspend(one).isDisabled(), 'the page left and come back to, it still waits')
  const before = await where()
  go()
  await suspended(one).waitFor()
  await until('the answer to be held', () => answer !== null)
  check((await resume(one).isDisabled()) && !(await suspended(one).innerText()).includes('Resuming'), 'suspended before the answer comes, the page holds Resume and does not say it is resuming')
  answer()
  await until('Resume to be offered', () => resume(one).isEnabled())
  await one.unroute('**/suspend')
  check(same(calls, ['one: POST /api/projects/P/suspend']) && (await project()).suspension === 'suspended' && (await Promise.all([mixing, takes, mastering].map(convOf))).every((c) => c.state === 'none'), `asked once, it is suspended and its agents have stopped (${calls.join(', ')})`)
  check((await heading(one)) === 'Night Drive' && one.url().endsWith(`#/p/${drive.id}`) && (await suspended(one).locator('h2').textContent()) === 'Suspended' && (await suspended(one).innerText()).includes('detached jobs') && (await one.locator('.project-checkout').innerText()).includes(path) && (await resume(one).isEnabled()), 'the page stays, marked Suspended, with its path, what to check before the checkout goes, and Resume')
  check((await one.locator('.project-actions').count()) === 0 && (await suspend(one).count()) === 0 && !(await one.locator('.environment-disclosure').isVisible()) && (await one.locator('details.settings').isVisible()), 'and nothing on it launches, adopts or looks into the environment, with its settings in reach')
  await t.shot(one, 'suspended-project')

  // it is out of the navigator, and asks for nothing anywhere.
  await switchTo(one, 'studio').catch(() => undefined)
  await one.keyboard.press('Escape')
  const tree = one.locator('nav.sidebar')
  const quiet = async (p) => (await p.locator('nav.sidebar .project-row').allInnerTexts()).every((x) => !x.includes('Night Drive')) && !(await p.locator('nav.sidebar').innerText()).includes('mastering')
  check((await quiet(one)) && (await tree.innerText()).includes('atlas') && !/^\(/.test(await one.title()) && (await t.readState()).needs_you.length === 0, `it has left the side panel, its unread output with it, and the tab counts nothing (${await one.title()})`)
  await one.keyboard.press('Control+Slash')
  await settle(one)
  check(one.url().endsWith(`#/p/${drive.id}`), 'the next-waiting key goes nowhere')
  await one.getByRole('textbox', { name: 'Filter the conversations' }).fill('mixing')
  check(await soon(() => one.locator('.filter-none').isVisible()), 'and the side panel’s filter does not find it')
  await one.getByRole('textbox', { name: 'Filter the conversations' }).fill('')
  await one.keyboard.press('Control+Shift+Backslash')
  await one.locator('.workspace-choice').first().waitFor()
  check((await one.locator('.workspace-choice .mark').count()) === 0 && (await one.locator('.workspace-outside-mark').count()) === 0, 'no workspace is marked in the switcher')
  await one.keyboard.press('Escape')
  await one.keyboard.press('Control+Quote')
  const rings = one.locator('nav.rail .rail-mark')
  check((await soon(async () => (await rings.count()) === 1)) && (await rings.first().getAttribute('aria-label')).includes('atlas'), 'on the rail, with the only starred project away, the active one without a star has its ring')
  await one.setViewportSize({ width: 380, height: 700 })
  check((await over(one)) <= 0, 'the page fits a narrow window with the panel folded')
  await t.shot(one, 'suspended-project-narrow')
  await one.emulateMedia({ colorScheme: 'dark' })
  await t.shot(one, 'suspended-project-narrow-dark')
  await one.setViewportSize({ width: 1280, height: 900 })
  await one.keyboard.press('Control+Quote')
  await t.shot(one, 'suspended-project-dark')
  await one.emulateMedia({ colorScheme: 'light' })

  // the other tab's conversation is history, where it was being read.
  await bar(two).waitFor()
  check((await reply(two).count()) === 0 && (await two.locator('.control-bar').count()) === 0 && (await bar(two).innerText()).includes('is suspended') && (await bar(two).innerText()).includes('Your draft reply is kept'), 'a conversation open in another tab says its project is suspended where its reply box was')
  check(Math.abs((await where()) - before) <= 1, `and the passage being read has not moved (${before}, ${await where()})`)
  await two.keyboard.press('Control+Enter')
  await two.keyboard.press('Control+Space')
  await bar(two).getByRole('button', { name: 'More', exact: true }).click()
  const items = await two.locator('.menu .menu-item').allInnerTexts()
  check(!items.some((x) => /Start|Release|Resume|MCP/.test(x)) && items.some((x) => x.includes('Name, types')) && items.some((x) => x.includes('Archive')) && items.some((x) => x.includes('Remove')), `its menu keeps naming, archiving and removing, and starts nothing (${items.join(', ').replace(/\s+/g, ' ')})`)
  await two.keyboard.press('Escape')
  await t.shot(two, 'suspended-conversation')

  // the dialogs left open keep what was typed and ask nothing.
  check((await launch.getByRole('status').innerText()).includes('suspended while this was open') && (await launch.getByRole('textbox', { name: 'Opening prompt' }).inputValue()) === 'echo\nnever sent' && (await launch.getByRole('button', { name: 'Launch', exact: true }).isDisabled()), 'a launch left open says the project was suspended, keeps its prompt and holds Launch')
  await launch.getByRole('textbox', { name: 'Opening prompt' }).press('Control+Enter')
  await launch.getByRole('textbox', { name: 'Opening prompt' }).press('End')
  await launch.getByRole('textbox', { name: 'Opening prompt' }).pressSequentially(' @mix')
  await launch.getByRole('combobox', { name: 'Harness' }).selectOption('codex')
  await launch.getByRole('combobox', { name: 'Harness' }).selectOption('claude')
  await settle(launching)
  await t.shot(launching, 'suspended-launch')
  check((await adopt.getByRole('status').innerText()).includes('suspended while this was open') && (await adopt.getByRole('button', { name: 'Adopt', exact: true }).isDisabled()), 'an adoption left open says the same')

  // the switcher leaves a suspended conversation where it is, and restores an
  // active one.
  await switchTo(one, 'all projects')
  check(await soon(async () => (await heading(one)) === 'maps'), 'switched to all projects, its last conversation, in an active project, is restored')
  await switchTo(one, 'studio')
  check((await soon(() => one.getByText('Select a project or a conversation.').isVisible())) && (await one.locator('.conversation').count()) === 0, 'back in studio, the suspended one is not')
  check(same(calls, ['one: POST /api/projects/P/suspend']) && activations() === ran && received().length === sent, `through all of that nothing was asked of the checkout or an agent (${calls.join(', ')}; ${activations() - ran} activations)`)

  // the directory goes, and mega is started again.
  const away = `${path}-checked-in`
  renameSync(path, away)
  await t.stop()
  await t.start()
  must((await project()).checkout_missing === 'does not exist', 'mega is started again with the directory gone')
  for (const p of [one, two, launching, adopting]) await until('the page back in touch', async () => (await footStatus(p)) === 'Live')
  await switchTo(one, 'solo')
  check((await soon(async () => (await heading(one)) === 'No active projects')) && (await one.locator('nav.sidebar').innerText()).includes('no active projects') && (await one.getByRole('button', { name: 'Register a project', exact: true }).isVisible()), 'a workspace of suspended projects alone says it has no active ones, with Register in reach')
  await t.shot(one, 'no-active')
  await one.locator('main').getByRole('link', { name: 'Find suspended projects' }).click()
  const which = (p) => p.getByRole('radiogroup', { name: 'Projects' })
  check((await shows(one, ['Night Drive'])) && (await which(one).getByRole('radio', { name: 'Suspended' }).isChecked()) && (await field(one).inputValue()) === '' && (await said(one)) === '1 suspended project in solo', `its link opens Search on the suspended ones, with nothing typed (${await said(one)})`)
  await switchTo(one, 'studio')
  await searchKey(one)
  check((await shows(one, ['atlas', 'Night Drive'])) && (await which(one).getByRole('radio', { name: 'All' }).isChecked()) && same(await results(one).evaluateAll((as) => as.map((x) => x.innerText.includes('Suspended'))), [false, true]), 'a fresh search lists every project, the suspended one marked')
  await which(one).getByRole('radio', { name: 'Active' }).check()
  check(await shows(one, ['atlas']), 'Active leaves it out')
  await which(one).getByRole('radio', { name: 'Suspended' }).check()
  await field(one).fill('drive')
  await scopes(one).last().check()
  check((await shows(one, ['Night Drive'])) && (await which(one).getByRole('radio', { name: 'Suspended' }).isChecked()) && (await said(one)) === '1 of 1 suspended project', `the choice stays through an edit and a change of scope (${await said(one)})`)
  await t.shot(one, 'search-suspended')
  await one.emulateMedia({ colorScheme: 'dark' })
  await t.shot(one, 'search-suspended-dark')
  await one.emulateMedia({ colorScheme: 'light' })
  await one.keyboard.press('Control+Quote')
  await one.setViewportSize({ width: 380, height: 700 })
  check((await over(one)) <= 0, 'and Search fits a narrow window')
  await t.shot(one, 'search-suspended-narrow')
  await one.setViewportSize({ width: 1280, height: 900 })
  await one.keyboard.press('Control+Quote')
  await results(one).first().click()
  await suspended(one).waitFor()
  await one.goBack()
  check((await shows(one, ['Night Drive'])) && (await which(one).getByRole('radio', { name: 'Suspended' }).isChecked()) && (await scope(one)) === 'All projects' && (await focused(one)) === drive.id, 'and through the trip to the result and back')
  await one.goForward()
  await suspended(one).waitFor()
  check((await one.locator('.checkout-missing-notice, .env-notice').count()) === 0, 'with its checkout gone, the suspended project’s page raises no alarm')

  // its history, from its page and from an old link.
  await one.locator('details.archived > summary').click()
  await one.locator('.archived-list .page-row', { hasText: 'takes' }).click()
  await bar(one).waitFor()
  check((await soon(async () => (await one.locator('.events').innerText()).includes('old takes'))) && (await bar(one).innerText()).includes('Archived') && (await one.locator('.state-archived').count()) === 1, 'an archived conversation opens to its history, archived still')
  const link = await t.page()
  await link.goto(`${url}/#/c/${mixing}`)
  await bar(link).waitFor()
  check((await link.locator('.events [data-seq]').count()) > 40 && (await reply(link).count()) === 0, 'and an old link opens the other’s')
  await t.shot(link, 'suspended-history')
  await link.emulateMedia({ colorScheme: 'dark' })
  await t.shot(link, 'suspended-history-dark')
  await link.emulateMedia({ colorScheme: 'light' })
  await link.keyboard.press('Control+Quote')
  await link.setViewportSize({ width: 380, height: 700 })
  check((await over(link)) <= 0, 'which fits a narrow window')
  await t.shot(link, 'suspended-history-narrow')
  await link.close()

  // Resume looks at that moment.
  await one.goto(`${url}/?workspace=${studio}#/c/${mixing}`)
  await bar(one).locator('a').click()
  await resume(one).click()
  const why = suspended(one).locator('.error')
  check((await soon(async () => (await why.innerText()).includes(path))) && (await project()).suspension === 'suspended' && (await resume(one).isEnabled()), `with the checkout away Resume names its path and why, and can be tried again (${await why.innerText().catch(() => '')})`)
  await t.shot(one, 'resume-refused')
  renameSync(away, path)
  await until('the checkout seen', async () => (await project()).checkout_missing === undefined)
  await one.reload()
  await resume(one).waitFor()
  check((await project()).suspension === 'suspended' && (await why.count()) === 0, 'the directory back, the project stays suspended')
  calls.length = 0
  await two.bringToFront()
  await until('two caught up', async () => (await bar(two).innerText()).includes('is suspended'))
  const held = await where()
  await resume(one).click()
  await suspend(one).waitFor()
  check((await project()).suspension === 'active' && (await heading(one)) === 'Night Drive' && (await Promise.all([mixing, takes, mastering].map(convOf))).every((c) => c.state === 'none') && (await suspended(one).count()) === 0, 'resumed by hand it is active, its page still open and its conversations stopped')

  // nothing left open goes back to work on its own.
  await bar(two).getByRole('button', { name: 'Open conversation', exact: true }).waitFor()
  await settle(launching)
  await launch.getByRole('textbox', { name: 'Opening prompt' }).press('Control+Enter')
  await two.waitForTimeout(1500)
  check((await launch.getByRole('button', { name: 'Launch', exact: true }).isDisabled()) && (await adopt.getByRole('button', { name: 'Adopt', exact: true }).isDisabled()) && (await reply(two).count()) === 0 && Math.abs((await where()) - held) <= 1, 'the dialogs and the history left open wait for the operator, the passage where it was')
  check(same(calls, ['one: POST /api/projects/P/resume']) && activations() === ran && received().length === sent, `and neither they nor Resume looked into the checkout (${calls.join(', ')}; ${activations() - ran} activations)`)
  await t.shot(two, 'resumed-conversation')

  // everything is where it was.
  const state = await t.readState()
  const member = state.workspaces.find((w) => w.id === studio).members.find((m) => m.project_id === drive.id)
  check(member?.starred === true && same(state.needs_you, [mastering]) && !!(await convOf(takes)).archived_at && (await soon(async () => (await one.locator('nav.sidebar').innerText()).includes('Night Drive'))), 'its star, its workspace, its unread output and its archive are as they were')
  await switchTo(one, 'all projects')
  await until('all projects', async () => (await one.locator('.workspace-switch-name').innerText()) === 'all projects')
  await switchTo(one, 'studio')
  check(await soon(async () => (await heading(one)) === 'mixing' && (await reply(one).isVisible())), 'and the switcher restores its conversation again')

  // back to work, by hand and once.
  await bar(two).getByRole('button', { name: 'Open conversation', exact: true }).click()
  await reply(two).waitFor()
  check((await reply(two).inputValue()) === 'bring the pads down' && (await focused(two)) === 'TEXTAREA', 'Open conversation brings the reply box back, with its draft and the cursor')
  const native = (await convOf(mixing)).native_id
  await reply(two).fill('echo\nthe pads are down')
  await two.keyboard.press('Control+Enter')
  await until('the reply', async () => (await two.locator('.events').innerText()).includes('the pads are down') && (await convOf(mixing)).state === 'running')
  await t.idle(mixing)
  const after = received().slice(sent)
  check(after.length === 1 && after[0].session === native && (await convOf(mixing)).native_id === native, `its prompt reaches the same session once (${after.map((r) => r.text).join(', ')})`)

  // a project whose directory never leaves is put away and taken up the same.
  // two is left on its conversation.
  await two.goto(`${url}/#/c/${maps}`)
  await reply(two).waitFor()
  await one.locator('nav.sidebar .tree-item', { hasText: 'atlas' }).first().click()
  await suspend(one).click()
  await suspended(one).waitFor()
  await resume(one).click()
  await suspend(one).waitFor()
  check((await t.projectOf(atlas.id)).suspension === 'active' && (await convOf(maps)).state === 'none', 'a project whose directory never left is suspended and resumed the same')

  // work started elsewhere asks for something: the history says so, and the
  // request comes with the controls.
  await bar(two).getByRole('button', { name: 'Open conversation', exact: true }).waitFor()
  must((await api('POST', `/api/conversations/${maps}/prompt`, { text: 'ask' })).status < 300, 'maps is prompted from elsewhere')
  const card = two.locator('.docked .request-card')
  check((await soon(async () => (await bar(two).innerText()).includes('waiting for you'))) && (await card.count()) === 0, 'a history left open says its conversation is waiting, once the project is resumed and its agent asks')
  await bar(two).getByRole('button', { name: 'Open conversation', exact: true }).click()
  check((await card.isVisible()) && (await two.locator('.control-bar').isVisible()), 'opened, the request is there to answer with the controls about it')
  await card.getByRole('button', { name: 'Allow', exact: true }).click()
  await t.idle(maps)
  for (const p of [page, one, two, launching, adopting]) await p.close()
}

// central's page, with a production's two copies.
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const a = await t.page({ fixtureTLS: true })
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
await a.getByText('No environments yet.').waitFor()
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => {
  const r = await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })
  if (!r.ok()) throw new Error(`${method} ${path} at central: ${r.status()}`)
  const text = await r.text()
  return text ? JSON.parse(text) : null
}
const checkout = t.checkout('music/productions/black-forest')
const machines = { fortyfive: under.machine('fortyfive', at(3)), twentytwo: under.machine('twentytwo', at(4)) }
const local = async (name, method, path, body) => (await fetch(`${machines[name].url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })).json()
const copy = {}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await ask('POST', '/api/environments', { name })
  must(m.enroll(`mega enroll localhost:${at(1)}`, token).status === 0, `${name} enrolls`)
  await m.start()
  copy[name] = (await local(name, 'POST', '/api/projects', { name: 'Black Forest', checkout })).id
}
const mixing = (await local('fortyfive', 'POST', `/api/projects/${copy.fortyfive}/conversations`, { harness: 'claude', prompt: 'echo\nmixed', name: 'mixing' })).id
await until('both machines’ projects', async () => (await ask('GET', '/api/state')).projects.length === 2)
for (const e of (await ask('GET', '/api/state')).environments) copy[e.name] = `${e.id}.${copy[e.name]}`
const studio = (await ask('POST', '/api/workspaces', { name: 'Music' })).id
await ask('PUT', `/api/workspaces/${studio}/projects/${copy.fortyfive}`)
const owners = (p) => p.locator('.search-results .owner-name').allInnerTexts()

await a.goto(`${origin}/?workspace=${studio}#/c/${copy.fortyfive.split('.')[0]}.${mixing}`)
await reply(a).fill('unsent, in Music')
await a.evaluate(() => (window.__document = 'the same'))
await searchKey(a)
await field(a).fill('black forest')
check((await soon(async () => same(await owners(a), ['fortyfive']))) && (await said(a)) === '1 of 1 project in Music', 'in Music, only the copy on fortyfive is found')
await scopes(a).last().check()
check((await soon(async () => same(await owners(a), ['fortyfive', 'twentytwo']))) && (await field(a).inputValue()) === 'black forest', 'broadened with the text kept, both are, each with its machine')
check(same(await results(a).evaluateAll((as) => as.map((x) => x.innerText.includes('Opens in All projects'))), [false, true]), 'and only twentytwo’s says it opens in All projects')
await t.shot(a, 'central')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'central-dark')
await a.emulateMedia({ colorScheme: 'light' })
await field(a).fill('twenty FOREST')
check(await soon(async () => same(await owners(a), ['twentytwo'])), 'a machine’s name is matched with the project’s')
await field(a).fill('black forest')
await until('both again', async () => (await results(a).count()) === 2)
await results(a).last().focus()
await a.keyboard.press('Enter')
check((await soon(async () => (await a.locator('.project-head .owner-name').innerText()) === 'twentytwo')) && a.url() === `${origin}/#/p/${copy.twentytwo}` && (await a.evaluate(() => window.__document)) === 'the same', 'twentytwo’s opens in All projects, in the same document')
check(same((await ask('GET', '/api/state')).workspaces.find((w) => w.id === studio).members.map((m) => m.project_id), [copy.fortyfive]), 'and Music’s membership is as it was')
await a.goBack()
check((await soon(async () => same(await owners(a), ['fortyfive', 'twentytwo']))) && (await scope(a)) === 'All projects' && (await focused(a)) === copy.twentytwo && (await a.locator('.workspace-switch-name').innerText()) === 'Music', 'Back is the broadened search in Music, on twentytwo’s result and not its namesake')

// the production goes from one studio to the other: put away at fortyfive's own
// page, seen at central, and taken up again from there. twentytwo's copy, at
// the same path and with the same name, hears nothing of it.
{
  const [env, id] = copy.fortyfive.split('.')
  const desk = await t.page()
  await desk.goto(`${machines.fortyfive.url}/#/p/${id}`)
  const b = await t.page({ fixtureTLS: true, beside: a })
  await b.goto(`${origin}/#/search`)
  await field(b).fill('black forest')
  const which = (name) => b.getByRole('radiogroup', { name: 'Projects' }).getByRole('radio', { name })
  const marked = () => results(b).evaluateAll((as) => as.map((x) => x.querySelector('.search-standing')?.textContent ?? ''))
  const at45 = async () => (await local('fortyfive', 'GET', '/api/state')).projects.find((x) => x.id === id).suspension
  const at22 = async () => (await local('twentytwo', 'GET', '/api/state')).projects[0].suspension
  const suspend = (p) => p.getByRole('button', { name: 'Suspend project', exact: true })
  const resume = (p) => p.getByRole('button', { name: 'Resume project', exact: true })
  await until('mixing at rest', async () => ((c) => c.state === 'running' && !c.turn_active)((await local('fortyfive', 'GET', '/api/state')).conversations.find((c) => c.id === mixing)))
  await suspend(desk).click()
  await resume(desk).waitFor()
  check((await soon(async () => same(await marked(), ['Suspended', '']))) && same(await owners(b), ['fortyfive', 'twentytwo']), 'suspended at fortyfive’s own page, its copy alone is marked at central')
  await which('Suspended').check()
  check(await soon(async () => same(await owners(b), ['fortyfive'])), 'and is the one Suspended finds')
  await t.shot(b, 'central-suspended')
  await results(b).first().click()
  await resume(b).waitFor()
  check((await b.locator('.project-suspended').innerText()).includes('on fortyfive') && (await b.locator('.project-checkout .owner-name').innerText()) === 'fortyfive', 'its page at central names the machine')
  await resume(b).click()
  await suspend(b).waitFor()
  check((await at45()) === 'active' && (await soon(() => suspend(desk).isVisible())) && (await at22()) === 'active', 'resumed through central, it is active at fortyfive’s page too')

  // an answer lost: before it reached the machine, and after.
  const presses = []
  b.on('request', (r) => {
    if (r.method() === 'POST' && /\/(suspend|resume)$/.test(r.url())) presses.push(new URL(r.url()).pathname.split('/').pop())
  })
  await b.route('**/suspend', (route) => route.abort())
  await suspend(b).click()
  const unknown = b.locator('.project-suspend .error')
  check((await soon(async () => (await unknown.innerText()).startsWith('Not known whether fortyfive suspended this project'))) && (await suspend(b).isEnabled()), `an answer that never came is said to be unknown (${await unknown.innerText().catch(() => '')})`)
  await t.shot(b, 'central-lost')
  await b.waitForTimeout(1500)
  check(same(presses, ['suspend']) && (await at45()) === 'active', 'and it is not asked again')
  await b.unroute('**/suspend')
  await b.route('**/suspend', async (route) => {
    await route.fetch()
    await route.abort()
  })
  await suspend(b).click()
  await resume(b).waitFor()
  await settle(b)
  check((await b.locator('.project-suspended .error').count()) === 0 && same(presses, ['suspend', 'suspend']) && (await at45()) === 'suspended', 'one done and lost on the way back shows as the machine reports it')

  // out of reach, it is last known and offers nothing.
  await machines.fortyfive.stop()
  check((await soon(async () => (await b.locator('.project-suspended h2').textContent()) === 'Suspended (last known)')) && (await b.locator('.project-suspended button').isDisabled()), 'with fortyfive out of reach, Suspended is last known and Resume waits')
  await b.goBack()
  check(await soon(async () => same(await marked(), ['Suspended, last known'])), `and so does its result (${await marked()})`)
  await machines.fortyfive.start()
  await b.goForward()
  await until('fortyfive back', () => resume(b).isEnabled())
  check((await at45()) === 'suspended', 'back, it is suspended still')
  await resume(b).click()
  await suspend(b).waitFor()
  await desk.close()
  await b.close()
  check((await at22()) === 'active' && !/suspend|resume/.test(machines.twentytwo.log()) && env !== copy.twentytwo.split('.')[0], 'twentytwo was asked nothing')
}

// a machine out of reach, and one central has not heard from.
await machines.twentytwo.stop()
check((await soon(() => a.getByText('What is shown of twentytwo is last known.').isVisible())) && (await results(a).last().locator('.owner-name [role="img"]').count()) === 1 && (await results(a).first().locator('.owner-name [role="img"]').count()) === 0, 'a machine out of reach keeps its result, marked last known')
await t.shot(a, 'last-known')
await results(a).last().click()
check(await soon(async () => (await heading(a)) === 'Black Forest' && (await a.locator('.project-head .owner-name').innerText()).startsWith('twentytwo')), 'which still opens')
await a.goBack()
await until('the search', async () => (await results(a).count()) === 2)
await a.goBack()
check((await soon(async () => (await reply(a).inputValue()) === 'unsent, in Music')) && (await heading(a)) === 'mixing', 'and Back once more is the conversation in Music, its reply unsent')
await under.stop()
await under.start()
await a.goForward()
check((await soon(() => a.locator('.search-page').getByText('twentytwo hasn\'t reported yet.').isVisible(), 45000)) && (await soon(async () => same(await owners(a), ['fortyfive']), 45000)), 'after central restarts, a machine that has yet to report is named, and lists nothing')
await t.shot(a, 'unreported')
await machines.fortyfive.stop()
await under.stop()

await t.done()
