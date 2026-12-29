// browser check: Search, finding a project and coming back to the search.
//
//   make checks SUITE=search
//
// the first half is a standalone mega. the workspace music holds atlas, with
// two conversations, and Black Forest and one of a very long path, with none;
// bare holds nothing; loose is in neither. the second half is central's page,
// with Black Forest at one path on two machines, fortyfive's alone in
// central's music.
//
// README.md says what each part checks. it saves shots/{search,search-dark,
// search-rail,search-narrow,search-none,central,central-dark,last-known,
// unreported}.png.
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, reconnectable, requireScratchPort, suite, until } from './lib/mega.mjs'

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
const scope = (p) => p.locator('.search-scope label:has(input:checked)').innerText()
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
check((await scope(page)) === 'music' && same(await page.locator('.search-scope label').allInnerTexts(), ['music', 'All projects']) && (await said(page)) === '3 projects in music', `it starts in the tab’s workspace, with All projects beside it (${await said(page)})`)
const drawn = await button(page).evaluate((b) => ({ current: b.getAttribute('aria-current'), fill: getComputedStyle(b).backgroundColor }))
check(drawn.current === 'true' && drawn.fill !== 'rgba(0, 0, 0, 0)', `its button is drawn as selected (${JSON.stringify(drawn)})`)
await t.shot(page, 'search-rail')

const steps = await page.evaluate(() => window.history.length)
await field(page).pressSequentially('PRODUCTIONS  black')
check(await shows(page, ['Black Forest']), 'part of a path and part of a name, in another case, find the one project, which has no conversation')
check((await page.evaluate(() => window.history.length)) === steps, 'typing adds no step for Back')
// by the keyboard alone: past the scope, which is one stop, to the result.
await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
check((await focused(page)) === forest.id, 'Tab goes from the field past the scope to the result')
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
await page.close()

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
