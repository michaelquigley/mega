// browser check: the side panel and the rail, against the fakes.
//
//   make checks SUITE=side
//
// rebuilt from what the journals recorded of the lost side, indicators,
// background and project-remove scripts and from docs/current. what it
// checks: projects sorted by name ignoring case, the id breaking a tie,
// starred first in their own group; project rows bolder than conversations;
// a fold hiding conversations and keeping the rollup mark; stars, set by
// the toggle on a project's page and absent from the tree, moving a project
// to its group, seen in a second page's tree and rail from the stream alone,
// and a refused star said on the page; the panel's width resized within its
// bounds and kept; a removed project's fold forgotten; the rail: the count,
// a ring for each starred project in tree order, or for every project while
// none is starred, the working segment, its width, kept across a reload, and
// a ring's pop-out opening its project's page from its heading with the
// panel left collapsed; a missing
// checkout's mark in the tree and on the rail, lifting when it is back; project removal refused while a runtime
// lives and naming it, then deleting the project's logs; the shortcuts,
// Ctrl+/ for the next waiting conversation and Ctrl+' for the panel, from
// anywhere, and no bare n; folds, by default from the star, by choice kept in
// the browser, and by navigation recording nothing, with the old folded list
// carried over; the build's label and panel, with each harness's tested
// range and the version found, and when the newest configuration snapshot
// was taken and where, and a page older than the
// service saying so without reloading; and every control named. and where
// the operator left off: the glyph on the conversation last instructed among
// each project's conversations with no working context, moved by a prompt
// and by an answered question and by nothing an agent does, titled with its
// group and when, never on the project page, whose list has no headings to
// say what it compares, nor on the rail, and passed on when its conversation
// is removed; saved as shots/last-instructed.png. the arrow within working
// contexts is the tree suite's. and the
// mega's name: in the tab title, the footer beside the connection status,
// the rail's title and the version panel, first as the config names it,
// side-check, then by default, the machine's hostname, which the steps
// compare without printing it and with no screenshot taken. and the plan
// limits: the foot's item and its pop-out, a section for claude code and for
// codex saying none has reported, then each window, how full, when it
// resets and when the report came, the newest from whichever conversation,
// a bar for each current figure following it, an empty track at 0%, one past
// its reset saying so and one with no figure, each with no bar, focus,
// Escape, a press outside, and from the rail; saved as shots/plan-limits.png.
// and the keyboard shortcuts beside them, in the footer and on the rail, its
// entries by where the keys work; saved as shots/shortcuts.png. and the order
// of a project's conversations: a row dragged past a sibling, shown in the
// tree, the project page and a second browser, the selection kept, Escape,
// a refusal, the needs-you list's own order, and the order after a restart.
// and the live dot: an idle conversation whose harness is running, its
// project's dot folded and on the rail, a higher mark winning, last known on
// disconnect, and grey once released. and the palette: a fresh browser in
// each system palette, the footer's toggle, the choice kept across a reload,
// the panel's icons in a tone of their own, and every footer control in
// reach at the panel's 200px. and the connection glyphs in both layouts,
// with the exact state, mega's name when known, and details of any wait. and archive: a conversation at rest leaving the tree,
// the needs-you list and the rail in a second browser from the stream alone,
// listed on its project's page under Archived, closed and counted, with when, and Re-activate
// there bringing it back to its place. and types and working contexts: the
// launch dialog's toggles and contexts field, the rows at 200px, the header
// and the project's page, grouped as the tree is, with its archived list, the change dialog seen in a
// second browser, and a registry's label read as its one type. and the
// filter: what is typed, a project's name among what it matches, and the
// types pressed narrowing the projects, never
// the needs-you list, a folded project's match shown without its fold
// recorded, no drag while it is on, kept for the tab, a hidden selection not
// scrolled back to, Ctrl+` from the reply box and the rail, Escape, nothing
// in a dialog, and the box in reach at 200px. and project tags: the Tags
// field in the project page's settings, saved at once and followed by a second browser, a
// refusal shown; the control on the needs-you heading's line, absent until a
// project holds a tag; the tags pressed narrowing the projects, each fold as
// it was, a row dragged, the filter within them and blind to tags; the
// needs-you list narrowed with its line for what waits elsewhere, opened and
// closed, alone with nothing inside, and gone with nothing anywhere; Ctrl+/
// over the list as shown; the tab's title, count and mark; the rail's rings,
// count and "+N"; kept for the tab, a reload, a second page, and a tag no
// project holds dropped; Ctrl+| from the page, the reply box and the rail,
// again to close, and nothing in a dialog or with no control; and at 200px,
// with one tag and two; saved as shots/tags-200.png.
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { hostname } from 'node:os'
import { join } from 'node:path'
import { checkFootStatus, footStatus, reconnectable, suite, tested } from './lib/mega.mjs'

const t = await suite('side', { megaName: 'side-check', types: ['design', 'planning', 'implementation', 'review'] })
const { url, check, must, until, api, convOf, workspace } = t

// projects whose names test the order: two that differ only in case, and one
// whose checkout goes missing.
const reg = async (name) => t.register(name, t.checkout(name.toLowerCase() + '-' + Math.random().toString(16).slice(2, 6)))
const Alpha = await reg('Alpha')
const alpha = await reg('alpha')
const beta = await reg('beta')
const Delta = await reg('Delta')
const gamma = await reg('gamma')
const roamerPath = t.checkout('roamer')
const roamer = await t.register('roamer', roamerPath)

const launch = async (p, name, prompt) => (await t.launch(p.id, 'claude', prompt, { name })).id
const I = await launch(Alpha, 'idler', 'echo\nhello')
const R = await launch(beta, 'asker', 'echo\nhello')
const U = await launch(Delta, 'unread', 'echo\nhello')
const W = await launch(gamma, 'worker', 'echo\nhello')
const M = await launch(roamer, 'roaming', 'echo\nhello')
for (const id of [I, R, U, W, M]) await t.idle(id)
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  if (r.status !== 202) throw new Error(`prompting: ${r.status} ${JSON.stringify(r.body)}`)
}
// I, M and W read, so only R and U, each with a request, need the operator:
// two that stay waiting however often they are opened.
for (const id of [I, M, W]) {
  const c = await convOf(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
}
await api('POST', `/api/conversations/${M}/release`)
await prompt(R, 'ask')
await prompt(U, 'ask')
await prompt(W, 'tool 600000')
await until('R and U waiting, W working', async () => {
  const [r, w, u] = await Promise.all([convOf(R), convOf(W), convOf(U)])
  return r.attention === 'request' && w.attention === 'running' && u.attention === 'request'
})

const page = await t.page({ width: 1280, height: 900 })
await page.goto(`${url}/`)
await page.locator('.side-foot .stream-connected').waitFor()
const names = () => page.locator('.projects .project-item .tree-label').allTextContents()
const row = (name) => page.locator('.projects .project-row', { has: page.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
const children = (name) => row(name).locator('xpath=..').locator('.tree-children .tree-item')

// sorting: by name ignoring case, the id breaking a tie.
const [first, second] = Alpha.id < alpha.id ? ['Alpha', 'alpha'] : ['alpha', 'Alpha']
await until('the tree', async () => (await names()).length === 6)
check(JSON.stringify(await names()) === JSON.stringify([first, second, 'beta', 'Delta', 'gamma', 'roamer']), `projects sort by name ignoring case, the id breaking a tie: ${JSON.stringify(await names())}`)

// folding, by default: with nothing starred and no choice made, every
// project is folded, each showing its rollup mark.
const choices = (p = page) => p.evaluate(() => JSON.parse(localStorage.getItem('mega.projectFolds') ?? '{}'))
const folded = async (name) => (await row(name).locator('.fold').getAttribute('aria-expanded')) === 'false' && (await children(name).count()) === 0
const allFolded = async () => (await Promise.all(['beta', 'Delta', 'gamma', 'roamer'].map(folded))).every(Boolean)
check(await allFolded(), 'an unstarred project with no choice is folded')
check((await row('beta').locator('.mark').getAttribute('title')) === '1 waiting for your answer' && (await row('gamma').locator('.mark').getAttribute('title')) === '1 working', 'a folded project keeps its rollup mark')

// the operator's fold or unfold is a choice, kept in this browser.
await row('beta').getByRole('button', { name: 'Show the conversations in beta' }).click()
await until('beta unfolded', async () => (await children('beta').count()) === 1)
check((await choices())[beta.id] === 'unfolded', 'unfolding records the choice "unfolded"')
const weight = (loc) => loc.evaluate((e) => getComputedStyle(e).fontWeight)
check((await weight(row('beta').locator('.tree-label'))) === '600' && (await weight(children('beta').first().locator('.tree-label'))) === '400', 'project rows are bolder than their conversations')
await row('beta').getByRole('button', { name: 'Hide the conversations in beta' }).click()
await until('beta folded', async () => folded('beta'))
check((await choices())[beta.id] === 'folded', 'folding records the choice "folded"')

// navigation never lands on something hidden, and records nothing: the
// needs-you list, and Ctrl+/, each unfold the project of what they open.
const needs = page.locator('.needs-you .tree-item')
await needs.filter({ hasText: 'asker' }).click()
await until('beta unfolded by the needs-you list', async () => (await children('beta').count()) === 1)
check(page.url().endsWith(`#/c/${R}`) && (await choices())[beta.id] === 'folded', 'the needs-you list opens the conversation and unfolds its project, recording no choice')
// the URL changes before the page has handled the hash, so each press waits
// for the conversation it opened to be shown.
const heading = () => page.locator('.conversation-head h1').textContent()
await page.keyboard.press('Control+Slash')
await until('Ctrl+/ on unread', async () => (await heading()) === 'unread' && (await children('Delta').count()) === 1)
check(!((Delta.id) in (await choices())), 'Ctrl+/ opens the next waiting conversation and unfolds its project, recording no choice')

// a bare n does nothing now: pressed outside any field, then Ctrl+/, and
// the selection has moved one step, not two (two would be back on unread).
await page.locator('.conversation-head h1').click()
await page.keyboard.press('n')
await page.keyboard.press('Control+Slash')
await until('Ctrl+/ back on asker', async () => (await heading()) === 'asker')
check(true, 'a bare n is no longer a shortcut: Ctrl+/ alone moved the selection')
// Ctrl+/ from the reply box types nothing.
const box = page.getByRole('textbox', { name: 'Reply' })
await box.click()
await box.fill('a draft')
await box.press('Control+Slash')
await until('Ctrl+/ from the reply box', async () => (await heading()) === 'unread')
check((await page.locator('.needs-you .section-head').textContent()) === 'Needs you (2)', 'Ctrl+/ works from the reply box, and the "Needs you" heading carries no hint now, only its count: the keyboard shortcuts list it')

// Ctrl+' shows and hides the side panel, from anywhere, the reply box too.
const rail = page.locator('nav.rail')
const collapseButton = page.getByRole('button', { name: "Collapse the side panel (Ctrl+')" })
check((await collapseButton.getAttribute('title')) === "Collapse the side panel (Ctrl+')", "the collapse control names Ctrl+'")
await box.click()
await box.fill('another draft')
await box.press("Control+Quote")
await rail.waitFor()
check((await box.inputValue()) === 'another draft' && (await page.getByRole('button', { name: "Expand the side panel (Ctrl+')" }).getAttribute('title')) === "Expand the side panel (Ctrl+')", "Ctrl+' from the reply box collapses the panel to the rail, typing nothing; the expand control names it")
// with no project starred, every project has a ring; its title is what the
// ring shows.
const alphaMark = rail.locator('.rail-mark[aria-label^="Alpha:"]')
const railCount = rail.locator('.rail-count')
// the idler's harness is still running between turns.
const alphaIdle = 'Alpha: 1 idle with the harness running'
await until('the idler has no unread output', async () => (await alphaMark.getAttribute('title')) === alphaIdle)
const beforeOutput = Number(await railCount.textContent())
await prompt(I, 'echo\nnew output while the rail is open')
await until('unread output on the rail', async () => (await alphaMark.getAttribute('title')) === 'Alpha: 1 unread' && Number(await railCount.textContent()) === beforeOutput + 1)
check(page.url().endsWith(`#/c/${U}`), 'a reply in an unopened conversation adds its unread mark and count to the rail')
await api('POST', `/api/conversations/${I}/read`, { seq: (await convOf(I)).last_seq })
await until('the idler is read', async () => (await alphaMark.getAttribute('title')) === alphaIdle && Number(await railCount.textContent()) === beforeOutput)
await page.locator('.conversation-head h1').click()
await page.keyboard.press('Control+Quote')
await until('the panel back', async () => (await rail.count()) === 0 && (await page.locator('nav.sidebar').count()) === 1)
check(true, "Ctrl+' from the page shows the panel again")
await box.fill('')

// the choices outlast a reload; what navigation unfolded does not.
await page.goto(`${url}/#/p/${roamer.id}`)
await page.reload()
await page.locator('.side-foot .stream-connected').waitFor()
await until('the tree again', async () => (await names()).length === 6)
check((await folded('beta')) && (await folded('Delta')), 'after a reload, the choice stands and what navigation unfolded is folded again')

// stars: set on the project's page, by its name, and nowhere in the tree. a
// starred project moves to its own group at the top, unfolded unless a
// choice says otherwise, and a second page sees it, in the tree and on the
// rail, from the stream.
const other = await t.page()
await other.goto(`${url}/`)
await other.locator('.side-foot .stream-connected').waitFor()
const otherRail = other.locator('nav.rail')
const starredNames = (p) => p.locator('ul[aria-label="Starred projects"] .project-item .tree-label').allTextContents()
const otherRings = () => otherRail.locator('.rail-mark').evaluateAll((ms) => ms.map((m) => m.getAttribute('aria-label').split(':')[0]))
const pageStar = () => page.locator('.detail .project-title .star')
// the toggle on a project's page, reached from its row in the tree; the
// name says which way it goes, and so does aria-pressed.
const pressStar = async (name, label) => {
  await row(name).locator('.project-item').click()
  await until(`${name}'s page`, async () => (await page.locator('.detail h1').textContent()) === name)
  await page.locator('.detail .project-title').getByRole('button', { name: `${label} ${name}` }).click()
}
const treeStars = (p) => p.locator('nav.sidebar .projects').getByRole('button', { name: /^(Un)?star / }).count()
await row('gamma').hover()
check((await treeStars(page)) === 0 && (await page.locator('nav.sidebar .star').count()) === 0, 'the tree has no star, not even under the pointer')
await pressStar('gamma', 'Star')
await until('gamma starred', async () => JSON.stringify(await starredNames(page)) === '["gamma"]')
await until('gamma unfolded', async () => (await children('gamma').count()) === 1)
check((await names())[0] === 'gamma' && !((gamma.id) in (await choices())), 'a star on the page moves the project to the starred group, first, and with no choice it is unfolded')
check((await pageStar().getAttribute('aria-pressed')) === 'true' && (await pageStar().getAttribute('aria-label')) === 'Unstar gamma', 'the page\'s toggle shows it pressed, and offers the unstar')
await row('gamma').hover()
check((await treeStars(page)) === 0 && (await page.locator('nav.sidebar .star').count()) === 0, 'a starred project\'s row has no star either, and nor does any other')
await until('the other page sees it', async () => JSON.stringify(await starredNames(other)) === '["gamma"]')
check(true, 'a second page sees the star in its tree from the stream alone')
await pressStar('beta', 'Star')
await until('two starred', async () => JSON.stringify(await starredNames(page)) === '["beta","gamma"]')
check((await folded('beta')) && (await page.locator('ul[aria-label="Other projects"]').count()) === 1, 'two starred sort by name; a star leaves a project folded by choice folded')
await other.getByRole('button', { name: /^Collapse the side panel/ }).click()
await otherRail.waitFor()
await until('the other rail', async () => JSON.stringify(await otherRings()) === '["beta","gamma"]')
check(true, 'and its rail holds their rings')
// a choice to unfold outlasts an unstar.
await row('gamma').getByRole('button', { name: 'Hide the conversations in gamma' }).click()
await row('gamma').getByRole('button', { name: 'Show the conversations in gamma' }).click()
await until('gamma unfolded by choice', async () => (await choices())[gamma.id] === 'unfolded')
await pressStar('gamma', 'Unstar')
await until('gamma unstarred', async () => JSON.stringify(await starredNames(page)) === '["beta"]')
check((await children('gamma').count()) === 1 && (await pageStar().getAttribute('aria-pressed')) === 'false', 'an unstar on the page leaves a project unfolded by choice unfolded, and the toggle released')
await until('the other rail follows', async () => JSON.stringify(await otherRings()) === '["beta"]')
check(true, "a second page's rail follows the unstar from the stream alone")
// a refused star: the service refuses a change that names nothing, and the
// page says so; the toggle keeps the confirmed state.
await page.route('**/api/projects/*', (route) => (route.request().method() === 'PATCH' ? route.continue({ postData: '{}' }) : route.continue()), { times: 1 })
await page.locator('.detail .project-title').getByRole('button', { name: 'Star gamma' }).click()
const starRefusal = page.locator('.detail > .error')
await until('the star refused', async () => (await starRefusal.count()) === 1)
check(
  (await starRefusal.textContent()).includes('nothing to change') && (await pageStar().getAttribute('aria-pressed')) === 'false' && JSON.stringify(await starredNames(page)) === '["beta"]',
  `a refused star is said on the page, and the star and the groups keep the confirmed state: "${await starRefusal.textContent()}"`,
)
await pressStar('gamma', 'Star')
await until('gamma starred again', async () => JSON.stringify(await starredNames(page)) === '["beta","gamma"]')
check((await starRefusal.count()) === 0, 'a star that is saved clears the refusal')
await other.close()

// the folded list kept before choices were carries over as folded choices,
// once: gamma, starred, stays folded; beta, starred with no choice there, is
// unfolded.
const carried = await t.page({
  init: (id) => {
    if (localStorage.getItem('mega.projectFolds') === null && localStorage.getItem('mega.foldedProjects') === null) {
      localStorage.setItem('mega.foldedProjects', JSON.stringify([id]))
    }
  },
  initArg: gamma.id,
})
await carried.goto(`${url}/#/p/${roamer.id}`)
await carried.locator('.side-foot .stream-connected').waitFor()
const carriedRow = (name) => carried.locator('.projects .project-row', { has: carried.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
await until('the carried tree', async () => (await carried.locator('.projects .project-item').count()) === 6)
const carriedChoices = await choices(carried)
check(
  (await carriedRow('gamma').locator('.fold').getAttribute('aria-expanded')) === 'false' &&
    (await carriedRow('beta').locator('.fold').getAttribute('aria-expanded')) === 'true' &&
    JSON.stringify(carriedChoices) === JSON.stringify({ [gamma.id]: 'folded' }) &&
    (await carried.evaluate(() => localStorage.getItem('mega.foldedProjects'))) === null,
  `the old folded list carries over as folded choices, and is gone: ${JSON.stringify(carriedChoices)}`,
)
await carried.close()

// the panel's width: resized from its handle within 200 to 480, and kept.
const side = page.locator('.side')
const width = async () => Math.round((await side.boundingBox()).width)
const handle = page.getByRole('separator', { name: 'Resize the side panel' })
await handle.focus()
for (let i = 0; i < 20; i++) await handle.press('ArrowRight')
await until('the widest', async () => (await width()) === 480)
for (let i = 0; i < 30; i++) await handle.press('ArrowLeft')
await until('the narrowest', async () => (await width()) === 200)
for (let i = 0; i < 5; i++) await handle.press('ArrowRight')
await until('280', async () => (await width()) === 280)
await page.reload()
await page.locator('.side-foot .stream-connected').waitFor()
check((await width()) === 280, 'the width is resized within 200 and 480, and kept across a reload')

// a removed project's choice is forgotten. alpha has no conversations, so
// nothing stands in the way of removing it.
await row('alpha').getByRole('button', { name: 'Show the conversations in alpha' }).click()
await until('the choice kept', async () => alpha.id in (await choices()))
check((await api('DELETE', `/api/projects/${alpha.id}`)).status === 204, 'alpha removed through the API')
await until('its choice forgotten', async () => !(alpha.id in (await choices())))
check(true, "a removed project's choice is forgotten")

// the rail: the count, a ring for each starred project in tree order, the
// working segment, and a ring pressed opening its pop-out, whose heading
// opens its project's page with the panel left collapsed.
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
const count = rail.locator('.rail-count')
const needing = (await workspace()).needs_you.length
check(needing === 2 && (await count.textContent()) === '2' && (await count.getAttribute('class')).includes('waiting') && (await count.getAttribute('title')) === '2 conversations need you. Open the next (Ctrl+/)', `the rail counts what needs you: "${await count.getAttribute('title')}"`)
const railNames = await rail.locator('.rail-mark').evaluateAll((ms) => ms.map((m) => m.getAttribute('aria-label').split(':')[0]))
check(JSON.stringify(railNames) === JSON.stringify(['beta', 'gamma']), `a ring for each starred project, in tree order, and none for the rest: ${JSON.stringify(railNames)}`)
check((await rail.locator('.rail-mark[aria-label^="gamma:"] .ring-working').count()) === 1 && (await rail.locator('.rail-mark[aria-label^="gamma:"]').getAttribute('title')) === 'gamma: 1 working', "gamma's ring is one working segment")
check(Math.round((await rail.boundingBox()).width) <= 46, `the rail is at most 46px wide: ${Math.round((await rail.boundingBox()).width)}`)
await page.reload()
await rail.waitFor()
check(true, 'the collapse is kept across a reload')
await rail.locator('.rail-mark[aria-label^="beta:"]').click()
await page.getByRole('dialog', { name: 'Conversations in beta' }).getByRole('link', { name: 'beta' }).click()
await until("beta's page", async () => page.url().endsWith(`#/p/${beta.id}`))
check((await rail.count()) === 1 && (await page.locator('nav.sidebar').count()) === 0, 'a ring pressed opens its pop-out, whose heading opens the project’s page, leaving the panel collapsed')
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
await until('the panel open on beta', async () => (await row('beta').getAttribute('class')).includes('selected'))

// a missing checkout: its mark in the tree and, starred, on its ring on the
// rail, lifted once back.
await api('PATCH', `/api/projects/${roamer.id}`, { starred: true })
renameSync(roamerPath, `${roamerPath}-away`)
await page.reload()
const missing = `The checkout is missing: '${roamerPath}' (does not exist)`
const treeMissing = row('roamer').locator('.checkout-missing-mark')
await until('the tree mark', async () => (await treeMissing.count()) === 1)
check((await treeMissing.getAttribute('title')) === missing, `the tree marks the project: "${await treeMissing.getAttribute('title')}"`)
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
const railMissing = rail.locator('.rail-mark.checkout-missing')
await railMissing.waitFor()
check((await railMissing.getAttribute('title')) === `roamer: 1 idle. ${missing}` && (await railMissing.locator('.rail-missing .icon').count()) === 1, `and so does its ring on the rail, with the tree's glyph and the reason in its title: "${await railMissing.getAttribute('title')}"`)
renameSync(`${roamerPath}-away`, roamerPath)
await page.reload()
await rail.waitFor()
await until('the rail mark lifted', async () => (await rail.locator('.rail-mark.checkout-missing').count()) === 0)
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
await until('the tree mark lifted', async () => (await row('roamer').locator('.checkout-missing-mark').count()) === 0)
check(true, 'back in place, both marks lift at the next read')
await api('PATCH', `/api/projects/${roamer.id}`, { starred: false })

// project removal: refused while a runtime lives, naming it; then the
// project and its logs go.
await row('Delta').locator('.project-item').click()
await page.locator('.detail .disclosure.settings > summary').click()
await page.getByRole('button', { name: 'Remove from workspace' }).click()
const removeIt = page.getByRole('button', { name: 'Remove the project from the workspace' })
check((await removeIt.isDisabled()) && (await page.locator('.danger').textContent()).includes('Release or resume first: unread') && (await page.locator('.danger').textContent()).includes('The checkout and the native sessions stay untouched'), 'removal waits for the runtime, names it, and says what is kept')
const refused = await api('DELETE', `/api/projects/${Delta.id}`)
check(refused.status === 409 && refused.body.code === 'conflict', `the service refuses it too: ${refused.status} ${refused.body.code}`)
await api('POST', `/api/conversations/${U}/release`)
await until('Remove enabled', async () => removeIt.isEnabled())
await removeIt.click()
await until('Delta gone', async () => !(await names()).includes('Delta'))
check(!existsSync(join(t.dir, 'data', 'conversations', U)) && !(await workspace()).conversations.some((c) => c.id === U), 'removed, the project leaves the tree and its logs are deleted')

// the build: a label beside the connection status, and a control on the
// rail titled with it, each opening what the service says of its build.
const about = (await api('GET', '/api/version')).body
const sdk = JSON.parse(readFileSync(join(t.repo, 'shim/claude/node_modules/@anthropic-ai/claude-agent-sdk/package.json'), 'utf8')).version
const pageBuild = await page.evaluate(() =>
  [...document.querySelectorAll('script[src], link[href]')]
    .map((e) => e.getAttribute('src') ?? e.getAttribute('href'))
    .filter((r) => r.startsWith('/assets/'))
    .sort()
    .join(' '),
)
check(about.developer === true && about.claude_sdk === sdk && about.interface !== '' && about.interface === pageBuild, `the service answers for its build, and its interface is this page's: ${about.version}, sdk ${about.claude_sdk}, "${about.interface}"`)
const label = page.locator('.side-foot .version-label')
const buildTitle = `mega side-check, ${about.version}, a developer build: show the build`
// the name the config gives it, wherever a page says which mega it is.
const megaName = page.locator('.side-foot .mega-name')
check(about.name === 'side-check' && about.name_from === 'config', `the service says what it is called, as the config names it: ${about.name}, from ${about.name_from}`)
check(/^(\(\d+\) )?mega · side-check$/.test(await page.title()), `the tab title carries it: "${await page.title()}"`)
check(
  (await megaName.textContent()) === 'side-check' &&
    (await page.locator('.side-foot .side-foot-status').evaluate((row) => {
      const parts = [...row.children].map((e) => e.className)
      return parts.indexOf('mega-name') === parts.findIndex((c) => c.startsWith('stream')) + 1
    })),
  `the footer shows it beside the connection status: "${await megaName.textContent()}"`,
)
check((await label.textContent()) === about.version && (await label.getAttribute('title')) === buildTitle, `the footer shows the version: "${await label.textContent()}"`)
await label.click()
const panel = page.locator('dialog[open]')
await panel.waitFor()
const said = await panel.textContent()
const logFile = join(t.dir, 'xdg/state/mega/mega.log')
check(
  said.includes('side-check') && ((await panel.locator('dd[data-name]').textContent()) ?? '').includes('Set as name in the config file.'),
  'its panel gives the name and that the config set it',
)
check(
  said.includes(`${about.version} (developer build)`) && said.includes(about.go) && said.includes(about.target) && said.includes(logFile) && said.includes('This mega is writing to it.') && said.includes(sdk) && said.includes('Running the interface this mega serves.'),
  `its panel gives the version, Go, the target, the log file, the Claude Agent SDK and this page's standing`,
)
// and each harness: its tested range and the version found. the fake codex
// says one inside its range; the stand-in claude code, /bin/false, says
// none, so it is unknown, which is said and not marked as outside.
const codexSaid = ((await panel.locator('dd[data-harness="codex"]').textContent()) ?? '').trim()
const claudeSaid = ((await panel.locator('dd[data-harness="claude"]').textContent()) ?? '').trim()
t.say(`  the panel on Codex: "${codexSaid}"`)
t.say(`  the panel on Claude Code: "${claudeSaid}"`)
check(about.tested?.codex === tested('codex') && codexSaid === `Version 0.166.0; tested ${tested('codex')}.`, 'its panel gives Codex’s version found and its tested range')
check(
  claudeSaid.startsWith(`Version unknown; tested ${about.tested?.claude}.`) && claudeSaid.includes('could not be read') && (await panel.locator('dd[data-harness="claude"] .notice-text').count()) === 1,
  'and Claude Code’s, whose version could not be read, saying so',
)
// and where the configuration snapshots are and when the newest was taken,
// by name and time: the scratch HOME's made-up Claude settings were taken
// at start-up.
const snapshotsSaid = ((await panel.locator('dd[data-snapshots]').textContent()) ?? '').trim()
t.say(`  the panel on the snapshots: "${snapshotsSaid}"`)
const snapshotsDir = join(t.dir, 'data', 'snapshots')
const freshAbout = (await api('GET', '/api/version')).body
if (process.env.MEGA_CHECK_DISABLE_SNAPSHOTS === '1') {
  check(!freshAbout.snapshots && snapshotsSaid === 'None are taken (snapshots.keep is 0).', 'the scratch service and panel confirm that snapshots are disabled')
  await panel.getByRole('button', { name: 'Close' }).click()
  await until('the panel closed', async () => (await panel.count()) === 0)
  await page.route('**/api/version', async (route) => {
    await route.fulfill({ json: { ...freshAbout, snapshots: { dir: snapshotsDir, count: 1, newest: { reason: 'start-up', taken: '2026-11-21T12:00:00Z' } } } })
  }, { times: 1 })
  await page.getByRole('button', { name: buildTitle }).click()
  await until('the snapshot summary to be rendered', async () => (await panel.locator('dd[data-snapshots]').textContent())?.includes('at start-up'))
  const summary = (await panel.locator('dd[data-snapshots]').textContent()).trim()
  check(summary.startsWith('Newest ') && summary.endsWith(`kept, in ${snapshotsDir}`), 'its panel renders the time and directory of a snapshot summary')
} else {
  check(
    freshAbout.snapshots?.dir === snapshotsDir && freshAbout.snapshots?.count >= 1 && freshAbout.snapshots?.newest?.reason === 'start-up' && snapshotsSaid.startsWith('Newest ') && snapshotsSaid.includes('at start-up') && snapshotsSaid.endsWith(`kept, in ${snapshotsDir}`),
    'its panel says when the newest configuration snapshot was taken and where the snapshots are',
  )
}
check(!snapshotsSaid.includes('effortLevel'), 'and shows nothing of what a snapshot holds')
await panel.getByRole('button', { name: 'Close' }).click()
await until('the panel closed', async () => (await panel.count()) === 0)
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
const railBuild = rail.getByRole('button', { name: buildTitle })
await railBuild.click()
await panel.waitFor()
check((await railBuild.getAttribute('title')) === buildTitle && (await panel.textContent()).includes(logFile), 'the rail carries the name and the build as a title, and opens the same panel')
await panel.getByRole('button', { name: 'Close' }).click()
await until('the panel closed again', async () => (await panel.count()) === 0)

// a page older than the service says so where the connection status is, and
// never reloads itself. the check stands in for a rebuilt service by giving
// this page's workspace reads another interface's identity.
await page.evaluate(() => {
  window.__stayed = true
})
await page.route('**/api/workspace', async (route) => {
  const response = await route.fetch()
  await route.fulfill({ response, headers: { ...response.headers(), 'mega-interface-build': '/assets/index-newer.js /assets/index-newer.css' } })
})
const newer = 'A newer mega is running; reload this page'
await api('PATCH', `/api/projects/${Alpha.id}`, { starred: true })
await checkFootStatus(t, page, newer, 'filled/refresh', 'light-dark(#765715, #d9b75b)', { name: 'side-check' })
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
check((await page.evaluate(() => window.__stayed)) === true, 'the page showing the newer build has not reloaded')
await page.unroute('**/api/workspace')
await api('PATCH', `/api/projects/${Alpha.id}`, { starred: false })
await until('Live again', async () => (await footStatus(page)) === 'Live')
check(true, 'a read with the same interface as the page says Live again')

// where the operator left off: in each project, the conversation he last
// instructed among those with no working context, which all of these are,
// carries a small muted glyph after its title. a prompt moves it; an agent's
// own reply and a denied approval do not. its tooltip names the group and
// says when, in the service's zone. it is not on the project page, nor on the
// rail, which is attention only. when the marked conversation is removed,
// the next most recently instructed one in its group takes it.
if ((await rail.count()) === 1) await page.getByRole('button', { name: /^Expand the side panel/ }).click()
const one = await reg('left-off-one')
const two = await reg('left-off-two')
const asker = (await t.launch(one.id, 'claude', 'ask', { name: 'planner' })).id
const helper = (await t.launch(one.id, 'claude', 'echo\nhello', { name: 'helper' })).id
const waker = (await t.launch(one.id, 'claude', 'background 1 6000', { name: 'implementer' })).id
const reviewer = (await t.launch(two.id, 'claude', 'echo\nhello', { name: 'reviewer' })).id
await until('the four launched', async () => (await convOf(asker)).pending.length === 1)
for (const id of [helper, waker, reviewer]) await t.idle(id)
// where the implementer's history stood before its background job wakes it.
const wakerBefore = (await convOf(waker)).last_seq
for (const name of ['left-off-one', 'left-off-two']) {
  if ((await row(name).locator('.fold').getAttribute('aria-expanded')) === 'false') await row(name).locator('.fold').click()
}
const marked = async (name) => children(name).filter({ has: page.locator('.last-instructed') }).locator('.tree-label').allTextContents()
// a project with one conversation has no marker, which would say nothing;
// with a second, the one last instructed has it.
await until('the marker', async () => (await marked('left-off-one')).length === 1)
await until('its only row', async () => (await children('left-off-two').count()) === 1)
check((await convOf(reviewer)).instructed_at !== undefined && (await marked('left-off-two')).length === 0, "a project's only conversation has no marker, though it was instructed")
const auditor = (await t.launch(two.id, 'claude', 'echo\nhello', { name: 'auditor' })).id
await t.idle(auditor)
await until('a marker in each', async () => (await marked('left-off-two')).join() === 'auditor')
check((await api('POST', `/api/conversations/${reviewer}/prompt`, { text: 'echo\nagain' })).status === 202, 'the first of the two is prompted')
await until('the markers', async () => (await marked('left-off-two')).join() === 'reviewer')
check(
  (await marked('left-off-one')).join() === 'implementer' && (await marked('left-off-two')).join() === 'reviewer',
  `one marker in each project, on the conversation last instructed: ${JSON.stringify([await marked('left-off-one'), await marked('left-off-two')])}`,
)
const helperRow = children('left-off-one').filter({ hasText: 'helper' })
check((await api('POST', `/api/conversations/${helper}/prompt`, { text: 'echo\nagain' })).status === 202, 'another conversation in the project is prompted')
await until('the marker moved', async () => (await marked('left-off-one')).join() === 'helper')
check((await marked('left-off-two')).join() === 'reviewer', 'the marker moves to it, and the other project keeps its own')
const glyph = helperRow.locator('.last-instructed')
const order = await helperRow.evaluate((r) => [...r.children].map((e) => e.className.split(' ')[0]))
check(order.indexOf('last-instructed') === order.indexOf('tree-label') + 1, `the glyph follows the title: ${JSON.stringify(order)}`)
// an agent's own turn, nobody's prompt: the implementer's background job
// finishes and wakes it; and the planner's request answered. neither moves
// the marker. the request is denied: allowing it is not what this is about.
await until('the implementer woke on its own', async () => (await convOf(waker)).last_seq > wakerBefore && !(await convOf(waker)).turn_active, 20000)
const plannerAsk = (await convOf(asker)).pending[0]
must(plannerAsk.kind === 'permission' && plannerAsk.payload.tool === 'Bash' && plannerAsk.payload.input?.command === 'echo fake', 'the planner waits on the fake\'s Bash call')
await api('POST', `/api/conversations/${asker}/answer`, { request_id: plannerAsk.id, decision: 'deny' })
await until('the planner answered', async () => (await convOf(asker)).pending.length === 0)
await page.waitForTimeout(500)
check((await marked('left-off-one')).join() === 'helper', 'an agent\'s own turn and a denied approval leave the marker where it was')
const ws = await workspace()
const helperAt = (await convOf(helper)).instructed_at
const want = await page.evaluate(([at, zone]) => new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(new Date(at)), [helperAt, ws.time_zone])
check(
  (await glyph.getAttribute('title')) === `Of the conversations in left-off-one with no working context, you last instructed this one, at ${want}` &&
    (await glyph.getAttribute('aria-label')) === (await glyph.getAttribute('title')),
  `its title names its group and says when, in the service's zone: "${await glyph.getAttribute('title')}"`,
)
await row('left-off-one').locator('xpath=..').screenshot({ path: `${t.dir}/shots/last-instructed.png` })
// the project's page has no marker: its flat list has no headings to say
// which conversations one would compare. the tree keeps its own meanwhile.
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, one.id)
const listed = page.locator('.conversation-list .tree-item')
await until('the project page', async () => (await listed.locator('.tree-label').allTextContents()).sort().join() === 'helper,implementer,planner')
check(
  (await page.locator('.conversation-list .last-instructed').count()) === 0 && (await marked('left-off-one')).join() === 'helper',
  "the project page's list has no marker, while the project's tree row has one",
)
// not on the rail.
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
check((await rail.locator('.last-instructed').count()) === 0, 'the rail shows no marker: it is attention only')
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
// the marked conversation removed: the next most recently instructed one
// in the project, the implementer, takes the marker.
await api('POST', `/api/conversations/${helper}/release`)
await until('the helper released', async () => (await convOf(helper)).state === 'none')
check((await api('DELETE', `/api/conversations/${helper}`)).status === 204, 'the marked conversation is removed')
await until('the marker passed on', async () => (await marked('left-off-one')).join() === 'implementer')
check(true, 'the next most recently instructed conversation in the project takes the marker')
// a question answered instructs, as a prompt does: the planner asks one, the
// implementer is prompted after it and takes the marker, and answering the
// planner's question moves the marker back to the planner, at the answer's
// time.
await t.idle(asker)
check((await api('POST', `/api/conversations/${asker}/prompt`, { text: 'askq' })).status === 202, 'the planner is prompted to ask a question')
await until('the planner asks', async () => (await convOf(asker)).pending.length === 1)
check((await api('POST', `/api/conversations/${waker}/prompt`, { text: 'echo\nonce more' })).status === 202, 'the implementer is prompted after it')
await until('the marker on the implementer', async () => (await marked('left-off-one')).join() === 'implementer')
await t.idle(waker)
const question = (await convOf(asker)).pending[0]
must(
  question.kind === 'question' && question.payload.tool === 'AskUserQuestion' && question.payload.questions?.length === 1 && question.payload.questions[0].question === 'Which color do you prefer?',
  'the planner waits on the fake’s own AskUserQuestion',
)
const implementerAt = (await convOf(waker)).instructed_at
await api('POST', `/api/conversations/${asker}/answer`, { request_id: question.id, answers: { 'Which color do you prefer?': 'Blue' } })
await until('the marker moved by the answer', async () => (await marked('left-off-one')).join() === 'planner')
const plannerAt = (await convOf(asker)).instructed_at
const resolvedAt = (await api('GET', `/api/conversations/${asker}/events?since=0`)).body.events.findLast((ev) => ev.kind === 'request_resolved' && ev.req?.id === question.id)?.at
check(
  Date.parse(plannerAt) > Date.parse(implementerAt) && Date.parse(plannerAt) === Date.parse(resolvedAt),
  `answering the planner's question moves the marker to it, at the answer's time: ${plannerAt}`,
)

// the plan limits: an item at the side panel's foot opens a pop-out, with a
// section for each harness that reports them, Claude Code and Codex, and
// none for pi. each window as the harness last reported it, from whichever
// of its conversations ran, with when it resets and when the report came; a
// harness with no report since mega started says so. the pop-out is no
// modal dialog: it takes focus, and gives it back on Escape, closes on a
// press outside it, and follows the workspace while open. from the rail it
// opens beside the rail. the fakes' figures are made up: the fake claude
// sends its rate_limit_event on a limits turn only, as claude sends one only
// when the figure changes, and the fake codex with every completed turn.
const limitsItem = page.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Plan limits', exact: true })
const popOut = page.getByRole('dialog', { name: 'Plan limits' })
const limitsOf = (label) => popOut.locator('section.limits-harness', { has: page.locator('h3', { hasText: new RegExp(`^${label}$`) }) })
// a window's row, by the name the pop-out shows for it, never the adapter's id.
const windowOf = (label, name) => limitsOf(label).locator('li.limit', { has: page.locator('.limit-label', { hasText: new RegExp(`^${name}$`) }) })
const partOf = async (line, part) => (await line.locator(`.limit-${part}`).count()) === 1 ? await line.locator(`.limit-${part}`).textContent() : null
// barOf is a window's bar as drawn: the share of its track filled, to the
// hundredth, or null where it has none.
const barOf = async (line) => {
  if ((await line.locator('.limit-bar').count()) === 0) return null
  return line.locator('.limit-bar').evaluate((bar) => {
    const used = bar.querySelector('.limit-bar-used').getBoundingClientRect().width
    return Math.round((used / bar.getBoundingClientRect().width) * 100) / 100
  })
}
await limitsItem.click()
await popOut.waitFor()
check(
  (await popOut.locator('section.limits-harness h3').allTextContents()).join() === 'Claude Code,Codex' &&
    (await limitsOf('Claude Code').textContent()).includes('No report since mega started.') &&
    (await limitsOf('Codex').textContent()).includes('No report since mega started.'),
  'the foot item opens a pop-out with a section for Claude Code and for Codex, none for pi, each saying no report has come since mega started',
)
check(
  (await page.locator('dialog[open]').count()) === 0 && (await popOut.evaluate((p) => p.contains(document.activeElement))) && (await limitsItem.getAttribute('aria-expanded')) === 'true',
  'it is no modal dialog, it takes focus, and its item says it is open',
)
await page.keyboard.press('Escape')
await until('the pop-out closed by Escape', async () => (await popOut.count()) === 0)
check((await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Plan limits', 'Escape closes it and gives focus back to its item')
const limited = (await t.launch(one.id, 'claude', 'limits 41', { name: 'limits' })).id
await t.idle(limited)
await limitsItem.click()
await popOut.waitFor()
const claudeWeek = windowOf('Claude Code', 'Weekly')
await until('claude\'s weekly window', async () => (await claudeWeek.count()) === 1)
const claudeTimes = (await partOf(claudeWeek, 'times')) ?? ''
check(
  (await partOf(claudeWeek, 'label')) === 'Weekly' && (await partOf(claudeWeek, 'figure')) === '41% used' && /^resets .+ · reported \S+/.test(claudeTimes) && (await partOf(claudeWeek, 'status')) === null,
  `a claude conversation's report: its weekly window, how full, when it resets and when it was reported: "${await claudeWeek.textContent()}"`,
)
check((await barOf(claudeWeek)) === 0.41 && (await claudeWeek.locator('.limit-bar').getAttribute('aria-hidden')) === 'true', `beside its figure, a bar 41% filled, hidden from assistive technology since the figure says it: ${await barOf(claudeWeek)}`)
check((await limitsOf('Codex').textContent()).includes('No report since mega started.'), 'codex still has none')
const coder = (await t.launch(two.id, 'codex', 'hello', { name: 'codex limits' })).id
const codexWeek = windowOf('Codex', 'Weekly')
await until('codex\'s weekly window, while the pop-out is open', async () => (await codexWeek.count()) === 1, 30000)
check((await partOf(codexWeek, 'label')) === 'Weekly' && (await partOf(codexWeek, 'figure')) === '12% used' && (await barOf(codexWeek)) === 0.12, `a codex conversation's push shows in the open pop-out, its bar 12% filled: "${await codexWeek.textContent()}", ${await barOf(codexWeek)}`)
await t.idle(coder)
await popOut.screenshot({ path: `${t.dir}/shots/plan-limits.png` })
check((await api('POST', `/api/conversations/${reviewer}/prompt`, { text: 'limits 63' })).status === 202, 'another claude conversation reports a newer figure')
await until('the newest report held', async () => (await partOf(claudeWeek, 'figure')) === '63% used')
await until('the bar following it', async () => (await barOf(claudeWeek)) === 0.63)
check(true, 'the window shows the newest report, from whichever conversation brought it, and its bar follows the fresh figure while the pop-out is open')
await t.idle(reviewer)
check((await api('POST', `/api/conversations/${reviewer}/prompt`, { text: 'limits 0' })).status === 202, 'a report of 0%')
await until('the window at 0%', async () => (await partOf(claudeWeek, 'figure')) === '0% used')
await until('an empty track', async () => (await barOf(claudeWeek)) === 0)
check((await claudeWeek.locator('.limit-bar').isVisible()) && (await claudeWeek.locator('.limit-bar').evaluate((b) => b.getBoundingClientRect().width)) > 100, 'a reported 0% shows an empty track, not no bar')
await t.idle(reviewer)
check((await api('POST', `/api/conversations/${limited}/prompt`, { text: 'limits 70 past' })).status === 202, 'a report whose reset has already passed')
await until('the window past its reset', async () => ((await partOf(claudeWeek, 'figure')) ?? '').startsWith('reset at '))
const pastFigure = await partOf(claudeWeek, 'figure')
check(
  /^reset at \S.*, not reported since$/.test(pastFigure) && !(await claudeWeek.textContent()).includes('70%') && (await claudeWeek.locator('.limit-figure.stale').count()) === 1 && !((await partOf(claudeWeek, 'times')) ?? '').includes('resets'),
  `a window past its reset says when it reset and that nothing has come since, not its old figure: "${pastFigure}"`,
)
check((await barOf(claudeWeek)) === null, 'and has no bar')
check((await api('POST', `/api/conversations/${limited}/prompt`, { text: 'limits bare' })).status === 202, 'an event with no windows')
await until('the window with no figure', async () => (await partOf(claudeWeek, 'figure')) === 'no figure reported')
check((await partOf(claudeWeek, 'status')) === 'near the limit' && (await claudeWeek.locator('.limit-figure.stale').count()) === 1 && (await barOf(claudeWeek)) === null, `with no figure, the status claude gives, and no bar: "${await claudeWeek.textContent()}"`)
await page.mouse.click(700, 300)
await until('the pop-out closed by a press outside', async () => (await popOut.count()) === 0)
check(true, 'a press outside it closes it')
const railBefore = await rail.count()
if (railBefore === 0) await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
await rail.getByRole('button', { name: 'Plan limits', exact: true }).click()
await popOut.waitFor()
const railBox = await rail.boundingBox()
const popBox = await popOut.boundingBox()
check(popBox.x >= railBox.x + railBox.width && (await windowOf('Codex', 'Weekly').count()) === 1, `from the rail, the pop-out opens beside it, with the same windows: rail ${JSON.stringify(railBox)}, pop-out ${JSON.stringify(popBox)}`)
await popOut.getByRole('button', { name: 'Close plan limits' }).click()
await until('the pop-out closed by its button', async () => (await popOut.count()) === 0)

// the keyboard shortcuts: an item beside the plan limits, in the footer and
// on the rail, opening a reference to the keys mega already handles, grouped
// by where they work. it is the same pop-out, so it is no modal dialog, and
// Escape closes it and gives focus back to its item.
const keysPop = page.getByRole('dialog', { name: 'Keyboard shortcuts' })
const keysRead = () =>
  keysPop.evaluate((p) =>
    [...p.querySelectorAll('section.shortcuts-group')].map((g) => ({
      where: g.querySelector('h3').textContent,
      note: g.querySelector('.shortcuts-note')?.textContent ?? null,
      keys: [...g.querySelectorAll('.shortcut-entry')].map((e) => `${e.querySelector('dt').textContent}: ${e.querySelector('dd').textContent}`),
    })),
  )
const keysWanted = [
  {
    where: 'Anywhere',
    note: null,
    keys: [
      'Ctrl+/: Open the next conversation the needs-you list shows, except in a dialog',
      "Ctrl+': Show or hide the side panel",
      'Ctrl+`: Put the cursor in the side panel’s filter, opening the panel first, except in a dialog; Escape there clears the filter',
      'Ctrl+|: Open or close the side panel’s tags, opening the panel first, except in a dialog or while no project holds a tag',
      'Ctrl+Space: Put the cursor in the open conversation’s reply box, except in a dialog',
    ],
  },
  {
    where: 'In the side panel',
    note: 'With the focus on a row of the projects or the needs-you list, which Tab reaches. Moving opens nothing.',
    keys: [
      'Up / Down: Move to the row above or below',
      'Home / End: Move to the first row or the last',
      'Right: Unfold a project, or move to its first conversation',
      'Left: Move from a conversation to its project, or fold a project',
      'Enter / Space: Open the row',
    ],
  },
  {
    where: 'While writing',
    note: null,
    keys: [
      'Ctrl+Enter: Send the draft in the reply box, or start a new conversation from its opening prompt',
      'Escape: Leave the reply box for the history, so the arrow and page keys scroll it; with the @ list open, close the list first',
    ],
  },
  {
    where: 'Approvals',
    note: 'With the reply box empty, from the box or the history, and no dialog open.',
    keys: ['Ctrl+Enter: Allow the oldest docked approval', 'Ctrl+Shift+Enter: Allow its tool for the session, where offered'],
  },
]
const railKeys = rail.getByRole('button', { name: 'Keyboard shortcuts', exact: true })
const railItems = await rail.evaluate((r) => [...r.querySelectorAll('.side-foot .pop-out > button')].map((b) => b.getAttribute('aria-label')))
check(JSON.stringify(railItems) === '["Plan limits","Keyboard shortcuts"]', `on the rail, the keyboard shortcuts sit beside the plan limits: ${JSON.stringify(railItems)}`)
await railKeys.click()
await keysPop.waitFor()
const railKeysBox = await keysPop.boundingBox()
check(railKeysBox.x >= railBox.x + railBox.width && railKeysBox.y >= 0 && JSON.stringify(await keysRead()) === JSON.stringify(keysWanted), `from the rail, it opens beside the rail, inside the window, with the same entries: ${JSON.stringify(railKeysBox)}`)
await page.keyboard.press('Escape')
await until('closed by Escape on the rail', async () => (await keysPop.count()) === 0)
check((await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Keyboard shortcuts', 'Escape closes it there and gives focus back to its rail item')
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
const footKeys = page.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Keyboard shortcuts', exact: true })
const footItems = await page.locator('nav.sidebar .side-foot-actions').evaluate((a) => [...a.querySelectorAll(':scope > button, :scope > .pop-out > button')].map((b) => b.getAttribute('aria-label')))
check(footItems.indexOf('Keyboard shortcuts') === footItems.indexOf('Plan limits') + 1, `in the footer, the keyboard shortcuts sit beside the plan limits: ${JSON.stringify(footItems)}`)
await footKeys.click()
await keysPop.waitFor()
const keysGot = await keysRead()
check(JSON.stringify(keysGot) === JSON.stringify(keysWanted), `the footer item opens the reference, grouped by where the keys work: ${JSON.stringify(keysGot)}`)
check(
  (await page.locator('dialog[open]').count()) === 0 && (await keysPop.evaluate((p) => p.contains(document.activeElement))) && (await footKeys.getAttribute('aria-expanded')) === 'true' && (await keysPop.locator('kbd').count()) === 14,
  'it is no modal dialog, takes focus, its item says it is open, and each key is in its own box',
)
await keysPop.screenshot({ path: `${t.dir}/shots/shortcuts.png` })
await page.keyboard.press('Escape')
await until('the reference closed by Escape', async () => (await keysPop.count()) === 0)
check((await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'Keyboard shortcuts', 'Escape closes it and gives focus back to its item')

// the order of conversations in a project: a row dragged past a sibling sets
// the project's order everywhere, the tree, the project page and a second
// browser, from the confirmed order the stream brings. the selection stays
// where it was, another project's rows keep theirs, Escape abandons a drag,
// a click still opens a row, a refused move leaves the confirmed order, and
// the needs-you list keeps its own order.
if ((await rail.count()) === 1) await page.getByRole('button', { name: /^Expand the side panel/ }).click()
const ordered = await reg('order')
const otherOrdered = await reg('order-other')
const o1 = await launch(ordered, 'first', 'echo\nhello')
const o2 = await launch(ordered, 'second', 'echo\nhello')
const o3 = await launch(ordered, 'third', 'echo\nhello')
const p1 = await launch(otherOrdered, 'one-a', 'echo\nhello')
const p2 = await launch(otherOrdered, 'one-b', 'echo\nhello')
for (const id of [o1, o2, o3, p1, p2]) {
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
}
for (const name of ['order', 'order-other']) {
  if ((await row(name).locator('.fold').getAttribute('aria-expanded')) === 'false') await row(name).locator('.fold').click()
}
const rowsOf = (name, p = page) =>
  p.locator('.projects .project-row', { has: p.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) }).locator('xpath=..').locator('.tree-children .tree-item .tree-label').allTextContents()
const rowOf = (name, label) => children(name).filter({ has: page.locator('.tree-label', { hasText: new RegExp(`^${label}$`) }) })
const orderOf = async (projectId) => (await workspace()).conversations.filter((c) => c.project_id === projectId).map((c) => c.name).join()
await until('the two projects unfolded', async () => (await rowsOf('order')).length === 3 && (await rowsOf('order-other')).length === 2)
// drag drags the row labelled from to land before or after the row labelled
// to, pressing, travelling in steps and releasing as a hand would; during is
// run while the row is held over its landing, and abandon presses Escape
// there. both rows are brought into view first, since the projects scroll
// beneath the filter.
const drag = async (project, from, to, where, { during, abandon = false } = {}) => {
  await rowOf(project, to).scrollIntoViewIfNeeded()
  await rowOf(project, from).scrollIntoViewIfNeeded()
  const a = await rowOf(project, from).boundingBox()
  const b = await rowOf(project, to).boundingBox()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2, where === 'before' ? b.y + b.height * 0.25 : b.y + b.height * 0.75, { steps: 8 })
  if (during) await during()
  if (abandon) await page.keyboard.press('Escape')
  await page.mouse.up()
}
// a second browser, on the project's page, before the move.
const secondPage = await t.page()
await secondPage.goto(`${url}/#/p/${ordered.id}`)
await secondPage.locator('.side-foot .stream-connected').waitFor()
const projectList = (p) => p.locator('.conversation-list .tree-label').allTextContents()
await until('the second page lists the project', async () => (await projectList(secondPage)).join() === 'first,second,third')
await rowOf('order', 'first').click()
await until('first selected', async () => page.url().endsWith(`#/c/${o1}`))
check(JSON.stringify(await rowsOf('order')) === '["first","second","third"]', `a project's conversations start in the order they were added: ${JSON.stringify(await rowsOf('order'))}`)
let shown = {}
await drag('order', 'third', 'first', 'before', {
  during: async () => {
    shown = await page.evaluate(() => ({
      dragging: [...document.querySelectorAll('.tree-children li.dragging')].map((li) => li.textContent),
      before: [...document.querySelectorAll('.tree-children li.drop-before')].map((li) => li.textContent),
      after: document.querySelectorAll('.tree-children li.drop-after').length,
    }))
    await row('order').locator('xpath=..').screenshot({ path: `${t.dir}/shots/reorder-drop.png` })
  },
})
check(shown.dragging?.length === 1 && shown.dragging[0].startsWith('third') && shown.before?.length === 1 && shown.before[0].startsWith('first') && shown.after === 0, `while dragged, the row moving is marked and a line shows where it will land: ${JSON.stringify(shown)}`)
await until('the new order in the tree', async () => JSON.stringify(await rowsOf('order')) === '["third","first","second"]')
check((await orderOf(ordered.id)) === 'third,first,second', 'dragging a row past a sibling moves it in the tree and in the workspace the service keeps')
check(page.url().endsWith(`#/c/${o1}`) && (await rowOf('order', 'first').getAttribute('class')).includes('selected') && (await page.locator('.conversation-head h1').textContent()) === 'first', 'the drop keeps the selection where it was')
check(JSON.stringify(await rowsOf('order-other')) === '["one-a","one-b"]' && (await orderOf(otherOrdered.id)) === 'one-a,one-b', "another project's rows keep their order")
await until('the second page follows', async () => (await projectList(secondPage)).join() === 'third,first,second')
check(true, 'a second browser, on the project page, shows the new order from the stream alone')
await secondPage.locator('.projects .project-row', { has: secondPage.locator('.tree-label', { hasText: /^order$/ }) }).getByRole('button', { name: 'Show the conversations in order' }).click()
await until('the second tree', async () => (await rowsOf('order', secondPage)).join() === 'third,first,second')
check(true, "and its tree shows the project's new order too")
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, ordered.id)
await until('this page lists the project', async () => (await projectList(page)).join() === 'third,first,second')
check(true, "the project page lists the project's new order")
// Escape abandons a drag, and the release opens nothing; a click still opens
// a row.
await rowOf('order', 'second').click()
await until('second selected', async () => page.url().endsWith(`#/c/${o2}`))
await drag('order', 'first', 'third', 'before', { abandon: true })
await page.waitForTimeout(500)
check(JSON.stringify(await rowsOf('order')) === '["third","first","second"]' && (await page.locator('.tree-children li.dragging, .tree-children li.drop-before, .tree-children li.drop-after').count()) === 0 && page.url().endsWith(`#/c/${o2}`), 'Escape abandons a drag: nothing moves and nothing opens')
// a row taken out into the main pane and released level with a sibling lands
// nowhere: the line goes as the pointer leaves the list, and no move is sent.
const moves = []
const countMove = (request) => {
  if (request.url().includes('/move')) moves.push(request.url())
}
page.on('request', countMove)
{
  const a = await rowOf('order', 'first').boundingBox()
  const b = await rowOf('order', 'third').boundingBox()
  const pane = await page.locator('.main').boundingBox()
  const level = b.y + b.height * 0.25
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2, level, { steps: 8 })
  await until('the line over third', async () => (await page.locator(`.tree-children li.drop-before[data-conversation="${o3}"]`).count()) === 1)
  await page.mouse.move(pane.x + pane.width / 2, level, { steps: 8 })
  const lineInPane = await page.locator('.tree-children li.drop-before, .tree-children li.drop-after').count()
  await page.mouse.up()
  await page.waitForTimeout(500)
  check(
    lineInPane === 0 && moves.length === 0 && JSON.stringify(await rowsOf('order')) === '["third","first","second"]' && (await orderOf(ordered.id)) === 'third,first,second' && page.url().endsWith(`#/c/${o2}`),
    `a row released in the main pane, level with a sibling, lands nowhere: the line gone, no move sent, the order kept: ${JSON.stringify({ lineInPane, moves: moves.length })}`,
  )
}
page.off('request', countMove)
// a refused move: the page's move is sent naming a sibling in another
// project, which the service refuses; the tree keeps the confirmed order.
await page.route('**/api/conversations/*/move', (route) => route.continue({ postData: JSON.stringify({ before: p1 }) }), { times: 1 })
await drag('order', 'second', 'third', 'before')
const refusal = page.locator('.projects > .error')
await until('the refusal', async () => (await refusal.count()) === 1)
await page.waitForTimeout(300)
check(
  (await refusal.textContent()).includes('another project') && JSON.stringify(await rowsOf('order')) === '["third","first","second"]' && (await orderOf(ordered.id)) === 'third,first,second' && (await orderOf(otherOrdered.id)) === 'one-a,one-b',
  `a refused move says why and leaves the confirmed order: "${await refusal.textContent()}"`,
)
// moving a conversation leaves the needs-you list and Ctrl+/ in their
// existing attention order.
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, ordered.id)
await until('the project page', async () => (await projectList(page)).length === 3)
await prompt(o3, 'echo\nthird has news')
await t.idle(o3)
await prompt(o2, 'echo\nsecond has news')
await t.idle(o2)
const needsNames = () => page.locator('.needs-you .tree-label').allTextContents()
await until('both waiting', async () => (await needsNames()).includes('third') && (await needsNames()).includes('second'))
const needsBefore = await needsNames()
await drag('order', 'second', 'third', 'before')
await until('second moved first', async () => JSON.stringify(await rowsOf('order')) === '["second","third","first"]')
check((await refusal.count()) === 0 && JSON.stringify(await needsNames()) === JSON.stringify(needsBefore) && JSON.stringify((await workspace()).needs_you.filter((id) => id === o2 || id === o3)) === JSON.stringify([o3, o2]), `a move clears the refusal, and the needs-you list keeps its order: ${JSON.stringify(needsBefore)}`)
for (const id of [o2, o3]) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
// a row held while the projects scroll: the line follows the sibling that
// passes under a still pointer, and the release lands where the line says.
// the window is made short, so the projects have room to scroll.
{
  await page.setViewportSize({ width: 1280, height: 420 })
  const sidebar = page.locator('nav.sidebar .project-scroll')
  await rowOf('order', 'first').evaluate((e) => e.scrollIntoView({ block: 'end' }))
  // second, third, first: second is held, the pointer goes after first, and
  // the panel scrolls third under it. the order it leaves, third, second,
  // first, is not the order they were added in, so the restart below shows
  // a move kept.
  const a = await rowOf('order', 'second').boundingBox()
  const b = await rowOf('order', 'first').boundingBox()
  const c = await rowOf('order', 'third').boundingBox()
  const step = Math.round(b.y - c.y)
  const top = await sidebar.evaluate((e) => e.scrollTop)
  must(top >= step, `the projects can scroll a row back: ${top}px of room, a row is ${step}px`)
  const lineOn = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.tree-children li.drop-before, .tree-children li.drop-after')]
        .map((li) => `${li.classList.contains('drop-before') ? 'before' : 'after'} ${li.querySelector('.tree-label').textContent}`)
        .join(),
    )
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.75, { steps: 8 })
  await until('the line after first', async () => (await lineOn()) === 'after first')
  await page.mouse.wheel(0, -step)
  await until('the projects scrolled a row', async () => (await sidebar.evaluate((e) => e.scrollTop)) <= top - step + 1)
  await until('the line after third', async () => (await lineOn()) === 'after third')
  check(true, 'held while the projects scroll a row under the still pointer, the line moves to the sibling now under it')
  // first is now hidden below the projects' region; the pointer moved down
  // over it, between the region and the footer, lands on nothing, and back
  // over third the line returns.
  const shownBottom = await sidebar.evaluate((e) => e.getBoundingClientRect().bottom)
  const hiddenFirst = await rowOf('order', 'first').boundingBox()
  must(hiddenFirst.y + hiddenFirst.height / 2 > shownBottom, `first is hidden below the region: its middle at ${Math.round(hiddenFirst.y + hiddenFirst.height / 2)}, the region ending at ${Math.round(shownBottom)}`)
  await page.mouse.move(b.x + b.width / 2, shownBottom + 6, { steps: 4 })
  await until('no line below the region', async () => (await lineOn()) === '')
  check(true, 'held below the projects\' region, over a row hidden there, the line goes: nothing lands on a row that is not shown')
  // the region scrolled so first is cut off at its edge, its lower half
  // partly shown: the pointer on that shown part would land after first,
  // whose line is drawn on its hidden bottom edge, so there is no line. the
  // region goes back after.
  const backTo = await sidebar.evaluate((e) => e.scrollTop)
  const cutFirst = await rowOf('order', 'first').boundingBox()
  await sidebar.evaluate((e, by) => {
    e.scrollTop += by
  }, Math.round(cutFirst.y + cutFirst.height / 2 - shownBottom + 6))
  const cut = await rowOf('order', 'first').boundingBox()
  must(cut.y + cut.height / 2 < shownBottom - 2 && cut.y + cut.height > shownBottom, `first is cut off at the region's edge, its middle shown: ${Math.round(cut.y)} to ${Math.round(cut.y + cut.height)}, the region ending at ${Math.round(shownBottom)}`)
  await page.mouse.move(b.x + b.width / 2, shownBottom - 2, { steps: 4 })
  await page.waitForTimeout(300)
  check((await lineOn()) === '', `held on the shown part of a row cut off at the region's edge, where its line would be hidden, there is no line: "${await lineOn()}"`)
  await sidebar.evaluate((e, top) => {
    e.scrollTop = top
  }, backTo)
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.75, { steps: 4 })
  await until('the line after third again', async () => (await lineOn()) === 'after third')
  await page.mouse.up()
  await until('the order settled', async () => (await orderOf(ordered.id)) !== 'second,third,first')
  await until('the tree confirms it', async () => (await rowsOf('order')).join() === (await orderOf(ordered.id)))
  check((await orderOf(ordered.id)) === 'third,second,first' && (await lineOn()) === '', `released there, the row lands where the line said, and the order is confirmed: ${await orderOf(ordered.id)}`)
  await page.setViewportSize({ width: 1280, height: 900 })
}
await secondPage.close()

// a harness running between turns: an idle conversation whose runtime is
// running has the idle dot in the live colour, titled so, and a stopped one
// the grey dot; its project's idle dot takes the colour too, folded and on
// the rail. a higher mark still wins, a disconnected page says it is only
// last known, and once released both go grey.
const live = await reg('live')
const held = await launch(live, 'held', 'echo\nhello')
const letGo = await launch(live, 'let go', 'echo\nhello')
for (const id of [held, letGo]) {
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
}
await api('POST', `/api/conversations/${letGo}/release`)
await until('let go released', async () => (await convOf(letGo)).state === 'none' && (await convOf(held)).state === 'running')
if ((await row('live').locator('.fold').getAttribute('aria-expanded')) === 'false') await row('live').locator('.fold').click()
const heldMark = rowOf('live', 'held').locator('.mark')
const letGoMark = rowOf('live', 'let go').locator('.mark')
const liveMark = row('live').locator('.mark')
const markOf = async (loc) => ({ cls: await loc.getAttribute('class'), title: await loc.getAttribute('title'), label: await loc.getAttribute('aria-label') })
await until('the live dot', async () => (await markOf(heldMark)).cls.includes('mark-live'))
const heldNow = await markOf(heldMark)
const letGoNow = await markOf(letGoMark)
check(heldNow.cls.includes('mark-idle') && heldNow.title === 'Harness running, idle' && heldNow.label === 'Harness running, idle', `an idle conversation whose harness is running has the live dot: ${JSON.stringify(heldNow)}`)
check(letGoNow.cls.includes('mark-idle') && !letGoNow.cls.includes('mark-live') && letGoNow.title === 'Nothing waiting', `one whose runtime is stopped has the grey dot: ${JSON.stringify(letGoNow)}`)
check((await markOf(liveMark)).cls.includes('mark-live') && (await liveMark.getAttribute('title')) === '2 idle, 1 with the harness running', `the idle project's dot takes the live colour: "${await liveMark.getAttribute('title')}"`)
await row('live').locator('xpath=..').screenshot({ path: `${t.dir}/shots/live-idle.png` })
// a higher mark wins: unread output in the held conversation.
await prompt(held, 'echo\nunread news')
await until('held unread', async () => (await markOf(heldMark)).cls.includes('mark-unread'))
check(!(await markOf(heldMark)).cls.includes('mark-live') && (await liveMark.getAttribute('title')) === '1 unread' && !(await markOf(liveMark)).cls.includes('mark-live'), 'unread output still shows as unread, on the row and the project')
await api('POST', `/api/conversations/${held}/read`, { seq: (await convOf(held)).last_seq })
await until('held live again', async () => (await markOf(heldMark)).cls.includes('mark-live'))
// folded, and on the rail.
await row('live').getByRole('button', { name: 'Hide the conversations in live' }).click()
await until('live folded', async () => (await children('live').count()) === 0)
check((await markOf(liveMark)).cls.includes('mark-live'), "a folded project keeps the live dot")
await api('PATCH', `/api/projects/${live.id}`, { starred: true })
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
const liveRail = rail.locator('.rail-mark[aria-label^="live:"]')
await until('live on the rail', async () => (await liveRail.count()) === 1)
check((await liveRail.locator('.ring-live').count()) === 1 && (await liveRail.getAttribute('title')) === 'live: 1 idle with the harness running', `and, starred, its ring on the rail has a live segment: "${await liveRail.getAttribute('title')}"`)
await api('PATCH', `/api/projects/${live.id}`, { starred: false })
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
await row('live').getByRole('button', { name: 'Show the conversations in live' }).click()
// on disconnect, only last known.
const lp = await t.page()
const lpStream = await reconnectable(lp)
await lp.goto(`${url}/#/p/${live.id}`)
await lp.locator('.side-foot .stream-connected').waitFor()
const lpHeld = lp.locator('.conversation-list .tree-item', { hasText: 'held' }).locator('.mark')
await until('the live dot on the project page', async () => ((await lpHeld.getAttribute('class')) ?? '').includes('mark-live'))
// The jobs' unread announcement gives their conversation a row in both lists.
const jobsID = await launch(live, 'two jobs', 'background 2 60000')
await lp.getByRole('button', { name: 'Show the conversations in live', exact: true }).click()
const jobsRows = [lp.locator(`.tree-children [data-conversation="${jobsID}"]`), lp.locator('.needs-you .tree-item', { hasText: 'two jobs' })]
const badgesShow = async (stale) => {
  const title = stale ? 'Last known: 2 background jobs running' : '2 background jobs running'
  for (const row of jobsRows) {
    const badge = row.getByRole('img', { name: title, exact: true }).and(row.locator('.bg-label'))
    if (await badge.count() !== 1 || await badge.getAttribute('title') !== title) return false
    if ((await badge.evaluate((el) => Number(getComputedStyle(el).opacity)) < 1) !== stale) return false
  }
  return true
}
await until('both current background badges', () => badgesShow(false))
await lpStream.drop()
await until('last known', async () => (await lpHeld.getAttribute('title')) === 'Last known: harness running, idle')
check((await lpHeld.getAttribute('class')).includes('mark-stale') && (await lpHeld.getAttribute('class')).includes('mark-live'), 'on disconnect, the live dot is dimmed and titled as last known')
await until('both last-known background badges', () => badgesShow(true))
await lpStream.catchUp()
await until('both background badges current again', () => badgesShow(false))
check(true, 'the tree and needs-you background badges dim and say last known in their titles and accessible names on disconnect, then return to current on reconnect')
// Open Release after the stream drops. The workspace has already read the
// conversation, so it has left needs-you before the disconnect.
await jobsRows[0].click()
await until('the jobs conversation open and read', async () => lp.url().endsWith(`#/c/${jobsID}`) && (await jobsRows[1].count()) === 0)
await lpStream.drop()
await until('the page disconnected', async () => (await lp.locator('.side-foot .stream-connected').count()) === 0)
await lp.getByRole('button', { name: 'More', exact: true }).click()
await lp.getByRole('menuitem', { name: 'Release' }).click()
const releaseOpen = lp.locator('dialog[open]')
await releaseOpen.waitFor()
const staleNotice = releaseOpen.getByRole('status').filter({ hasText: 'Everything shown is last known.' })
const words = async (loc) => (await loc.textContent()).replace(/\s+/g, ' ').trim()
await until('the dialog says last known', async () => (await staleNotice.count()) === 1)
check(
  (await words(staleNotice)) === 'Everything shown is last known.' &&
    (await releaseOpen.locator('.dialog-head + .notice').count()) === 1 &&
    (await releaseOpen.getByText(/last known/i).count()) === 1 &&
    (await words(releaseOpen.locator('.release-background > p').first())) === '2 background jobs are running:' &&
    (await releaseOpen.getByRole('button', { name: 'Release', exact: true }).isEnabled()),
  `the Release dialog opened on a disconnected page says at its head that it is only last known, and Release can still be pressed: "${await words(staleNotice)}"`,
)
await releaseOpen.screenshot({ path: `${t.dir}/shots/release-stale.png` })
const dialogBar = lp.locator('.stale-bar')
await dialogBar.waitFor()
const barBounds = await dialogBar.boundingBox()
const releaseBounds = await releaseOpen.boundingBox()
check(barBounds.y + barBounds.height <= releaseBounds.y, 'the workspace bar sits above the open Release dialog, behind its backdrop')
await t.shot(lp, 'stale-release-dialog')
await lpStream.catchUp()
await until('the notice gone', async () => (await staleNotice.count()) === 0 && (await lp.locator('.side-foot .stream-connected').count()) === 1)
check((await words(releaseOpen.locator('.release-background > p').first())) === '2 background jobs are running:', 'once the page catches up with the dialog open, the notice is gone and the jobs are still listed')
await lp.keyboard.press('Escape')
await releaseOpen.waitFor({ state: 'detached' })

// The native dialogs with their own shells get the same notice while stale.
await lp.evaluate((id) => { location.hash = `#/p/${id}` }, live.id)
await lp.getByRole('button', { name: 'New conversation', exact: true }).waitFor()
await lpStream.drop()
await lp.locator('.app.page-stale').waitFor()
for (const title of ['Register a project', 'Adopt a session', 'New conversation']) {
  await lp.getByRole('button', { name: title, exact: true }).click()
  const dialog = lp.locator('dialog[open]')
  const notice = dialog.getByRole('status').filter({ hasText: 'Everything shown is last known.' })
  await notice.waitFor()
  check((await notice.count()) === 1 && (await dialog.locator('.dialog-head + .notice').count()) === 1,
    `${title}, opened while stale, has one last-known notice at its head`)
  await lp.keyboard.press('Escape')
  await dialog.waitFor({ state: 'detached' })
}
await lp.close()
await api('POST', `/api/conversations/${jobsID}/release`)
await until('the jobs runtime released', async () => (await convOf(jobsID)).state === 'none')
await api('DELETE', `/api/conversations/${jobsID}`)

// the palette: a fresh browser follows its system's palette until the
// operator switches with the footer's toggle; the choice is kept in that
// browser across a reload, and native controls follow it. the live and idle
// dots differ in both palettes.
const BG = { light: 'rgb(250, 249, 247)', dark: 'rgb(27, 28, 30)' }
const LIVE = { light: 'rgb(15, 109, 48)', dark: 'rgb(70, 217, 122)' }
const GREY = { light: 'rgba(97, 95, 88, 0.55)', dark: 'rgba(155, 153, 143, 0.45)' }
const MUTED = { light: 'rgb(97, 95, 88)', dark: 'rgb(155, 153, 143)' }
const LINE = { light: 'rgb(209, 206, 197)', dark: 'rgb(56, 57, 61)' }
const TEXT = { light: 'rgb(36, 35, 31)', dark: 'rgb(230, 228, 222)' }
const ICON = { light: 'rgb(66, 65, 60)', dark: 'rgb(192, 190, 182)' }
const WAITING = { light: 'rgb(214, 51, 108)', dark: 'rgb(247, 131, 172)' }
const NOTICE = { light: 'rgb(217, 183, 91)', dark: 'rgb(138, 116, 51)' }
// contrast between two colours, by the WCAG formula; a colour with alpha is
// laid over the second first.
const parse = (c) => c.match(/[\d.]+/g).map(Number)
const over = (fg, bg) => {
  const [r, g, b, a = 1] = parse(fg)
  const [R, G, B] = parse(bg)
  return [r * a + R * (1 - a), g * a + G * (1 - a), b * a + B * (1 - a)]
}
const luminance = ([r, g, b]) => {
  const f = (c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b)
}
const contrast = (fg, bg) => {
  const [a, b] = [luminance(over(fg, bg)), luminance(parse(bg))]
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
// the side panel's signals against its own background, in each palette.
const signals = {}
const ACCENT = { light: 'rgb(31, 95, 139)', dark: 'rgb(122, 179, 217)' }
for (const system of ['light', 'dark']) {
  const other = system === 'light' ? 'dark' : 'light'
  const pp = await t.page({ colorScheme: system })
  await pp.goto(`${url}/#/p/${live.id}`)
  await pp.locator('.side-foot .stream-connected').waitFor()
  const look = () =>
    pp.evaluate(() => ({
      bg: getComputedStyle(document.body).backgroundColor,
      scheme: getComputedStyle(document.documentElement).colorScheme,
      field: getComputedStyle(document.querySelector('#project-name')).colorScheme,
      chosen: document.documentElement.dataset.palette ?? null,
      stored: localStorage.getItem('mega.palette'),
    }))
  const toggle = pp.locator('nav.sidebar .side-foot .palette-toggle')
  const dots = async () => ({
    held: await pp.locator('.conversation-list .tree-item', { hasText: 'held' }).locator('.mark').evaluate((m) => getComputedStyle(m).backgroundImage),
    letGo: await pp.locator('.conversation-list .tree-item', { hasText: 'let go' }).locator('.mark').evaluate((m) => getComputedStyle(m).backgroundImage),
  })
  await until('the dots', async () => (await pp.locator('.conversation-list .mark-live').count()) === 1)
  const fresh = await look()
  check(fresh.bg === BG[system] && fresh.chosen === null && fresh.stored === null && (await toggle.getAttribute('title')) === `Switch to the ${other} palette` && (await toggle.getAttribute('aria-label')) === `Switch to the ${other} palette`, `a fresh browser with a ${system} system shows the ${system} palette, and the toggle offers the ${other}: ${JSON.stringify(fresh)}`)
  const d = await dots()
  check(d.held.includes(LIVE[system]) && d.letGo.includes(GREY[system]) && d.held !== d.letGo, `in the ${system} palette, the live dot and the grey dot differ: ${JSON.stringify(d)}`)
  await pp.locator('.conversation-list').screenshot({ path: `${t.dir}/shots/live-idle-${system}.png` })
  // the panel's colours, each read from the page through an element of its
  // own, so light-dark() is resolved as the panel resolves it.
  const read = await pp.evaluate(() => {
    const probe = (v) => {
      const e = document.createElement('span')
      e.style.color = `var(${v})`
      document.querySelector('nav.sidebar').append(e)
      const c = getComputedStyle(e).color
      e.remove()
      return c
    }
    return {
      panel: getComputedStyle(document.querySelector('nav.sidebar')).backgroundColor,
      page: getComputedStyle(document.body).backgroundColor,
      selected: probe('--selected'),
      muted: probe('--muted'),
      line: probe('--line'),
      idle: probe('--idle'),
      live: probe('--live'),
      waiting: probe('--waiting'),
      icon: probe('--icon'),
      notice: probe('--notice-line'),
    }
  })
  signals[system] = Object.fromEntries(['selected', 'muted', 'line', 'idle', 'live', 'waiting', 'icon'].map((k) => [k, contrast(read[k], read.panel)]))
  signals[system].page = contrast(read.panel, read.page)
  check(read.waiting === WAITING[system] && read.notice === NOTICE[system], `in the ${system} palette, waiting on the operator has its own colour, and the notices keep theirs: ${read.waiting}, ${read.notice}`)
  // icons in a tone of their own, between the muted grey and the text: the
  // fold control, a filter toggle and its glyph, and the left-off arrow.
  await pp.getByRole('button', { name: 'Show the conversations in left-off-one' }).click()
  await pp.locator('nav.sidebar .last-instructed').first().waitFor()
  const icons = await pp.evaluate(() => {
    const colour = (sel) => {
      const e = document.querySelector(sel)
      return e ? getComputedStyle(e).color : null
    }
    return {
      fold: colour('nav.sidebar .project-row .fold'),
      toggle: colour('nav.sidebar .filter-type'),
      glyph: colour('nav.sidebar .filter-type .type-glyph'),
      arrow: colour('nav.sidebar .last-instructed'),
    }
  })
  check(
    Object.values(icons).every((c) => c === ICON[system]) && ICON[system] !== MUTED[system] && ICON[system] !== TEXT[system],
    `in the ${system} palette, the panel's icons are in their own tone, neither the muted grey nor the text: ${JSON.stringify(icons)}`,
  )
  // the panel's controls are flat: no border and no fill at rest, a wash
  // under the pointer, and one that is pressed told from one that is not.
  await pp.mouse.move(900, 500)
  const drawn = (loc) =>
    loc.evaluateAll((es) =>
      es.map((e) => {
        const style = getComputedStyle(e)
        return { name: e.getAttribute('aria-label'), border: style.borderTopColor, fill: style.backgroundColor, cursor: style.cursor }
      }),
    )
  const CLEAR = 'rgba(0, 0, 0, 0)'
  const isFlat = (c) => c.border === CLEAR && c.fill === CLEAR && c.cursor === 'default'
  const panelControls = pp.locator('nav.sidebar :is(.section-head, .filter-types, .side-foot-actions) button')
  const atRest = await drawn(panelControls)
  check(atRest.length >= 10 && atRest.every(isFlat), `in the ${system} palette, every control in the panel is flat at rest, with the arrow: ${JSON.stringify(atRest.filter((c) => !isFlat(c)))} of ${atRest.length}`)
  const oneType = pp.locator('nav.sidebar .filter-type').first()
  const released = pp.locator('nav.sidebar .filter-type').nth(1)
  await oneType.hover()
  const [hovered] = await drawn(oneType)
  await oneType.click()
  await pp.mouse.move(900, 500)
  const [pressedType] = await drawn(oneType)
  const [releasedType] = await drawn(released)
  check(
    hovered.fill !== CLEAR && pressedType.fill === read.selected && pressedType.border === ACCENT[system] && pressedType.fill !== hovered.fill && isFlat(releasedType),
    `in the ${system} palette, a control takes a wash under the pointer, and a type pressed is told from one that is not: ${JSON.stringify({ hovered, pressedType, releasedType })}`,
  )
  await oneType.click()
  await pp.mouse.move(900, 500)
  const field = await pp.getByRole('textbox', { name: 'Filter the conversations' }).boundingBox()
  check(field.height === 24, `the filter's box is a row's height: ${field.height}px`)
  // a drag across the tree selects no text; what is typed in the filter does.
  const dragOver = async (a, b) => {
    await pp.mouse.move(a.x + 60, a.y + a.height / 2)
    await pp.mouse.down()
    await pp.mouse.move(b.x + b.width - 20, b.y + b.height / 2, { steps: 8 })
    await pp.mouse.up()
    return pp.evaluate(() => getSelection().toString())
  }
  const treeRows = pp.locator('.project-scroll .project-item')
  const headingBox = await pp.locator('.projects h2').boundingBox()
  const dragged = [await dragOver(await treeRows.first().boundingBox(), await treeRows.nth(3).boundingBox()), await dragOver(headingBox, await treeRows.nth(2).boundingBox())]
  await pp.locator('.projects h2').dblclick()
  dragged.push(await pp.evaluate(() => getSelection().toString()))
  const filterField = pp.getByRole('textbox', { name: 'Filter the conversations' })
  await filterField.fill('live')
  await filterField.dblclick()
  const typedText = await filterField.evaluate((e) => e.value.slice(e.selectionStart, e.selectionEnd))
  check(dragged.every((text) => text === '') && typedText === 'live', `a drag across the tree, or a double click on a heading, selects no text, and what is typed in the filter still selects: ${JSON.stringify([...dragged, typedText])}`)
  await filterField.fill('')
  await pp.goto(`${url}/#/p/${live.id}`)
  await until("still on live's page", async () => (await pp.locator('.detail h1').textContent()) === 'live')
  // the projects' scroll bar at the panel's right edge, thin and faded.
  const bar = await pp.evaluate(() => {
    const region = document.querySelector('nav.sidebar .project-scroll')
    const panel = document.querySelector('nav.sidebar')
    const style = getComputedStyle(region)
    return { gap: Math.round(panel.getBoundingClientRect().right - parseFloat(getComputedStyle(panel).borderRightWidth) - region.getBoundingClientRect().right), width: style.scrollbarWidth, colour: style.scrollbarColor }
  })
  check(Math.abs(bar.gap) <= 2 && bar.width === 'thin' && /(transparent|rgba\(0, 0, 0, 0\))$/.test(bar.colour), `in the ${system} palette, the projects' scroll bar is at the panel's right edge, thin, on no track: ${JSON.stringify(bar)}`)
  // the star on a project's page, outlined and then filled, in the icons'
  // tone; the tree and the page saved in each palette to be looked at, one
  // project not starred and one starred.
  const pageStarOf = pp.locator('.detail .project-title .star')
  const unstarredStar = await pageStarOf.evaluate((e) => ({ colour: getComputedStyle(e).color, pressed: e.getAttribute('aria-pressed') }))
  await pp.screenshot({ path: `${t.dir}/shots/star-unstarred-${system}.png` })
  await pp.goto(`${url}/#/p/${beta.id}`)
  await until("beta's page", async () => (await pp.locator('.detail h1').textContent()) === 'beta')
  const starredStar = await pageStarOf.evaluate((e) => ({ colour: getComputedStyle(e).color, pressed: e.getAttribute('aria-pressed') }))
  await pp.screenshot({ path: `${t.dir}/shots/star-starred-${system}.png` })
  check(
    unstarredStar.colour === ICON[system] && unstarredStar.pressed === 'false' && starredStar.colour === ICON[system] && starredStar.pressed === 'true',
    `in the ${system} palette, the page's star is in the icons' tone, released and pressed: ${JSON.stringify({ unstarredStar, starredStar })}`,
  )
  await pp.goto(`${url}/#/p/${live.id}`)
  await until('back on live', async () => (await pp.locator('.detail h1').textContent()) === 'live')
  // the footer's glyph and the two pop-outs, saved in each palette to be
  // looked at: the glyph in the muted tone, the bars on their track.
  const ppGlyph = pp.locator('.side-foot').getByRole('img', { name: 'Live', exact: true })
  const glyphColour = await ppGlyph.evaluate((g) => getComputedStyle(g).color)
  check(glyphColour === MUTED[system], `in the ${system} palette, the connection glyph is in the muted tone: ${glyphColour}`)
  await pp.locator('.side-foot').screenshot({ path: `${t.dir}/shots/foot-live-${system}.png` })
  await pp.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Plan limits', exact: true }).click()
  const ppLimits = pp.getByRole('dialog', { name: 'Plan limits' })
  await ppLimits.waitFor()
  const track = await ppLimits.locator('.limit-bar').first().evaluate((b) => ({ track: getComputedStyle(b).backgroundColor, used: getComputedStyle(b.firstElementChild).backgroundColor }))
  check(track.track === LINE[system] && track.used === ACCENT[system], `in the ${system} palette, a bar is the accent on the line colour's track: ${JSON.stringify(track)}`)
  await ppLimits.screenshot({ path: `${t.dir}/shots/plan-limits-${system}.png` })
  await pp.keyboard.press('Escape')
  await pp.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click()
  const ppKeys = pp.getByRole('dialog', { name: 'Keyboard shortcuts' })
  await ppKeys.waitFor()
  await ppKeys.screenshot({ path: `${t.dir}/shots/shortcuts-${system}.png` })
  await pp.keyboard.press('Escape')
  await until('the reference closed', async () => (await ppKeys.count()) === 0)
  await toggle.click()
  await until('switched', async () => (await look()).bg === BG[other])
  const switched = await look()
  check(switched.scheme === other && switched.field === other && switched.chosen === other && switched.stored === other && (await toggle.getAttribute('title')) === `Switch to the ${system} palette`, `the toggle switches to the ${other} palette, native controls with it, and the choice is kept: ${JSON.stringify(switched)}`)
  await pp.reload()
  await pp.locator('.side-foot .stream-connected').waitFor()
  const reloaded = await look()
  check(reloaded.bg === BG[other] && reloaded.chosen === other && (await toggle.getAttribute('title')) === `Switch to the ${system} palette`, `after a reload, the chosen ${other} palette holds over the ${system} system: ${JSON.stringify(reloaded)}`)
  await pp.close()
}
// in the light palette, each signal has at least the contrast against its
// panel that it has in the dark: the selected row, the muted grey, borders,
// the idle dot, the icons, and the panel against the page. the live green stops at
// 5.56 by the operator's leave, since the rule would make it near black, and
// the colour for waiting is as picked by eye.
const short = Object.fromEntries(Object.entries(signals).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).map(([n, c]) => [n, Number(c.toFixed(2))]))]))
check(
  ['selected', 'muted', 'line', 'idle', 'icon', 'page'].every((k) => signals.light[k] >= signals.dark[k] - 0.005) && Math.abs(signals.light.live - 5.56) < 0.02 && Math.abs(signals.light.waiting - 3.97) < 0.02,
  `the light palette's signals are at least as strong as the dark's, the live green and the waiting magenta as named: ${JSON.stringify(short)}`,
)
// at the panel's narrowest, 200px, every footer control is still in the
// panel and can be pressed, the toggle with them.
await handle.focus()
for (let i = 0; i < 30; i++) await handle.press('ArrowLeft')
await until('the narrowest again', async () => (await width()) === 200)
const footControls = () =>
  page.evaluate(() => {
    const side = document.querySelector('.side').getBoundingClientRect()
    return [...document.querySelectorAll('nav.sidebar .side-foot button')].map((b) => {
      const r = b.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { name: b.getAttribute('aria-label'), left: Math.round(r.left), right: Math.round(r.right), reachable: r.width >= 8 && r.left >= side.left && r.right <= side.right && (hit === b || b.contains(hit)) }
    })
  })
const narrow = await footControls()
const collapseAt = await page.getByRole('button', { name: /^Collapse the side panel/ }).boundingBox()
// the three rows, each centred in the panel: the controls, the status and the
// name, and the version.
const footRows = () =>
  page.locator('nav.sidebar .side-foot').evaluate((foot) => {
    const of = foot.getBoundingClientRect()
    return [['.side-foot-actions'], ['.stream', '.mega-name'], ['.version-label']].map((sels) => {
      const boxes = sels.map((sel) => foot.querySelector(sel).getBoundingClientRect())
      return { top: Math.min(...boxes.map((b) => b.top)), bottom: Math.max(...boxes.map((b) => b.bottom)), off: Math.abs((boxes[0].left + boxes.at(-1).right) / 2 - (of.left + of.right) / 2) }
    })
  })
const threeRows = (rows) => rows.every((r, i) => r.off <= 1 && (i === 0 || r.top >= rows[i - 1].bottom - 0.5))
const rowsAt200 = await footRows()
check(threeRows(rowsAt200), `at 200px the footer is three rows, each centred, the controls, the status and the name, and the version: ${JSON.stringify(rowsAt200)}`)
check(
  narrow.length === 6 && narrow.every((c) => c.reachable) && narrow.some((c) => c.name === 'Keyboard shortcuts') && Math.round(collapseAt.y) === Math.round(rowsAt200[0].top) && Math.round(collapseAt.x + collapseAt.width) === Math.max(...narrow.map((c) => c.right)),
  `at 200px every footer control, the keyboard shortcuts with them, is in the panel and can be pressed, the collapse control last in its row: ${JSON.stringify(narrow)}`,
)
await page.locator('nav.sidebar .side-foot').screenshot({ path: `${t.dir}/shots/foot-narrow.png` })
await page.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Keyboard shortcuts', exact: true }).click()
await keysPop.waitFor()
const narrowKeys = await keysPop.boundingBox()
const viewport = page.viewportSize()
check(narrowKeys.x >= 0 && narrowKeys.y >= 0 && narrowKeys.x + narrowKeys.width <= viewport.width && narrowKeys.y + narrowKeys.height <= viewport.height, `and the reference opens from it inside the window: ${JSON.stringify(narrowKeys)}`)
await page.keyboard.press('Escape')
await until('the reference closed at 200px', async () => (await keysPop.count()) === 0)
const narrowToggle = page.locator('nav.sidebar .side-foot .palette-toggle')
await narrowToggle.click()
await until('dark at 200px', async () => (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === BG.dark)
await narrowToggle.click()
await until('light again', async () => (await page.evaluate(() => getComputedStyle(document.body).backgroundColor)) === BG.light)
check(true, 'and the toggle works there, both ways')
for (let i = 0; i < 5; i++) await handle.press('ArrowRight')
await until('280 again', async () => (await width()) === 280)
const rowsAt280 = await footRows()
check(threeRows(rowsAt280), `and at 280px: ${JSON.stringify(rowsAt280)}`)

// released, the held conversation's dot and its project's go grey.
await api('POST', `/api/conversations/${held}/release`)
await until('held grey', async () => !(await markOf(heldMark)).cls.includes('mark-live') && (await heldMark.getAttribute('title')) === 'Nothing waiting')
check(!(await markOf(liveMark)).cls.includes('mark-live') && (await liveMark.getAttribute('title')) === '2 idle', 'released, the conversation and its project go back to the grey dot')

// the panel's layout: the needs-you list at the top and the footer at the
// foot stay where they are, and the projects scroll between them. in a short
// window, with more waiting than fit, the needs-you list keeps to about a
// third of the panel and scrolls within itself, its heading counting what
// waits; Ctrl+/ to a row out of view brings it into view, in the list and in
// the tree; and with nothing waiting the heading carries no count.
{
  const crowd = await reg('crowd')
  const asks = []
  for (let i = 1; i <= 10; i++) asks.push((await t.launch(crowd.id, 'claude', 'ask', { name: `waiting-${String(i).padStart(2, '0')}` })).id)
  await until('the crowd waiting', async () => (await Promise.all(asks.map(convOf))).every((c) => c.pending.length === 1))
  // what is only unread is read, so the list holds requests alone, which
  // opening a conversation does not take off it, and its order holds.
  await until('only requests waiting', async () => {
    let only = true
    for (const id of (await workspace()).needs_you) {
      const c = await convOf(id)
      if (c.pending.length > 0) continue
      only = false
      if (!c.turn_active) await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
    }
    return only
  })
  await page.setViewportSize({ width: 1280, height: 420 })
  const needsHeading = page.locator('.needs-you h2')
  const waitingRows = page.locator('.needs-you .tree-item')
  await until('the crowd listed', async () => (await waitingRows.count()) === (await workspace()).needs_you.length && (await waitingRows.count()) >= asks.length)
  const many = await waitingRows.count()
  check((await needsHeading.textContent()) === `Needs you (${many})`, `with ${many} waiting, the heading counts them: "${await needsHeading.textContent()}"`)
  // where each part of the panel is, and what scrolls.
  const layout = () =>
    page.evaluate(() => {
      const box = (sel) => {
        const r = document.querySelector(sel).getBoundingClientRect()
        return { top: Math.round(r.top), bottom: Math.round(r.bottom), height: Math.round(r.height) }
      }
      const nav = document.querySelector('nav.sidebar')
      const list = document.querySelector('.needs-you > ul')
      const tree = document.querySelector('.project-scroll')
      const treeBox = tree.getBoundingClientRect()
      const projectRows = [...tree.querySelectorAll('.project-row')].filter((r) => {
        const b = r.getBoundingClientRect()
        return b.top >= treeBox.top - 1 && b.bottom <= treeBox.bottom + 1
      }).length
      return {
        window: innerHeight,
        nav: box('nav.sidebar'),
        navScrolls: nav.scrollHeight > nav.clientHeight,
        needs: box('.needs-you'),
        heading: box('.needs-you h2'),
        projectsHead: box('.projects .section-head'),
        foot: box('nav.sidebar .side-foot'),
        listScrolls: list.scrollHeight > list.clientHeight,
        treeScrolls: tree.scrollHeight > tree.clientHeight,
        projectRows,
      }
    })
  const at = await layout()
  const inWindow = (b) => b.top >= 0 && b.bottom <= at.window
  check(
    !at.navScrolls && at.treeScrolls && inWindow(at.heading) && inWindow(at.projectsHead) && inWindow(at.foot) && at.foot.bottom >= at.nav.bottom - 20,
    `at 420px tall with a tree long enough to scroll, the panel does not scroll; the needs-you heading, the projects' heading and the footer are in view, the footer at the foot, and the projects scroll between them: ${JSON.stringify(at)}`,
  )
  check(at.needs.height <= Math.ceil(at.nav.height / 3) && at.listScrolls, `the needs-you list is no taller than a third of the panel, ${at.needs.height}px of ${at.nav.height}px, and scrolls within itself`)
  // scrolling the projects to their end moves nothing that stays.
  await page.locator('.project-scroll').evaluate((e) => {
    e.scrollTop = e.scrollHeight
  })
  await page.locator('.needs-you > ul').evaluate((e) => {
    e.scrollTop = 0
  })
  const scrolled = await layout()
  check(
    JSON.stringify([scrolled.heading, scrolled.projectsHead, scrolled.foot]) === JSON.stringify([at.heading, at.projectsHead, at.foot]),
    'scrolled to the end of the projects, the headings and the footer have not moved',
  )
  await page.locator('.side').screenshot({ path: `${t.dir}/shots/side-layout.png` })
  // Ctrl+/ walks the list from the top: a row below the list's fold, and the
  // same conversation's row in the tree, are brought into view.
  // the page has handled a selection once its conversation is shown, so each
  // press waits for that, as the shortcut steps above do.
  const ws = await workspace()
  const ids = ws.needs_you
  const nameOf = new Map(ws.conversations.map((c) => [c.id, c.name]))
  const opened = () => page.locator('.conversation-head h1').textContent()
  await page.evaluate((id) => {
    location.hash = `#/c/${id}`
  }, ids[0])
  await until('the first shown', async () => (await opened()) === nameOf.get(ids[0]))
  const shown = (region, sel) =>
    page.evaluate(
      ([region, sel]) => {
        const box = document.querySelector(region).getBoundingClientRect()
        const row = document.querySelector(sel)
        if (!row) return false
        const r = row.getBoundingClientRect()
        return r.top >= box.top - 1 && r.bottom <= box.bottom + 1
      },
      [region, sel],
    )
  const listRow = (id) => `.needs-you li:nth-child(${ids.indexOf(id) + 1}) .tree-item`
  const treeRow = (id) => `.project-scroll li[data-conversation="${id}"] .tree-item`
  let hidden = null
  for (let i = 1; i < ids.length && !hidden; i++) {
    if (!(await shown('.needs-you > ul', listRow(ids[i])))) hidden = ids[i]
    await page.keyboard.press('Control+Slash')
    await until(`the next shown (${i})`, async () => page.url().endsWith(`#/c/${ids[i]}`) && (await opened()) === nameOf.get(ids[i]))
  }
  must(hidden !== null, 'a row in the needs-you list starts out of view')
  await until('the row brought into view', async () => (await shown('.needs-you > ul', listRow(hidden))) && (await shown('.project-scroll', treeRow(hidden))))
  check(true, 'Ctrl+/ to a waiting row out of view brings it into view in the needs-you list, and its row in the tree into view among the projects')
  // a project folded by the operator since the last selection in it opens
  // again when Ctrl+/ moves to another of its conversations, recording no
  // choice, and that row is brought into view.
  await page.evaluate((id) => {
    location.hash = `#/c/${id}`
  }, asks[0])
  await until('the first of the crowd shown', async () => (await opened()) === nameOf.get(asks[0]))
  await row('crowd').getByRole('button', { name: 'Hide the conversations in crowd' }).click()
  await until('crowd folded', async () => folded('crowd'))
  const after = ids[ids.indexOf(asks[0]) + 1]
  must(asks.includes(after), 'Ctrl+/ from the first of the crowd moves to another of its conversations')
  await page.keyboard.press('Control+Slash')
  await until('the next of the crowd shown', async () => (await opened()) === nameOf.get(after))
  await until('crowd open again, the row in view', async () => !(await folded('crowd')) && (await shown('.project-scroll', treeRow(after))))
  check((await choices())[crowd.id] === 'folded', 'a project folded since the last selection in it opens again when Ctrl+/ moves to another of its conversations, the row in view, and the folded choice is kept')
  // the same layout in each palette, saved to be looked at.
  for (const system of ['light', 'dark']) {
    const sp = await t.page({ width: 1280, height: 420, colorScheme: system })
    await sp.goto(`${url}/#/c/${hidden}`)
    await sp.locator('.side-foot .stream-connected').waitFor()
    await until(`the ${system} crowd`, async () => (await sp.locator('.needs-you .tree-item').count()) === many)
    await sp.locator('.side').screenshot({ path: `${t.dir}/shots/side-layout-${system}.png` })
    await sp.close()
  }
  // with nothing waiting, the heading carries no count. a denied turn runs
  // on and its reply makes it unread, so the list is empty only once those
  // turns have ended and their replies are read.
  const denied = new Set()
  await until('nothing waiting', async () => {
    const w = await workspace()
    for (const id of w.needs_you) {
      const c = await convOf(id)
      if (c.pending.length > 0) {
        denied.add(id)
        await api('POST', `/api/conversations/${id}/answer`, { request_id: c.pending[0].id, decision: 'deny' })
      } else if (!c.turn_active) await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
    }
    const running = (await Promise.all([...denied].map(convOf))).some((c) => c.turn_active)
    return !running && (await workspace()).needs_you.length === 0
  }, 60000)
  await until('the heading uncounted', async () => (await needsHeading.textContent()) === 'Needs you')
  check((await page.locator('.needs-you').getByText('nothing waiting.').count()) === 1, 'with nothing waiting, the heading reads "Needs you" with no count')
  await page.setViewportSize({ width: 1280, height: 900 })
}

// every control in the panel and on the rail, past the tree's own rows,
// names itself in a title and a label.
const unnamed = async () =>
  page.evaluate(() =>
    [...document.querySelectorAll('nav.sidebar button:not(.tree-item), nav.sidebar [role=separator], nav.rail button, .side-handle')]
      .filter((e) => !e.getAttribute('title') || !e.getAttribute('aria-label'))
      .map((e) => e.outerHTML.slice(0, 80)),
  )
const openUnnamed = await unnamed()
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
const railUnnamed = await unnamed()
check(openUnnamed.length === 0 && railUnnamed.length === 0, `every control has a title and a label${openUnnamed.length + railUnnamed.length ? `: ${JSON.stringify([...openUnnamed, ...railUnnamed])}` : ''}`)

// While the first workspace read is held, the connected stream still
// cannot show Live. Check the host and the outstanding read in both layouts.
const cp = await t.page({ width: 1280, height: 900 })
const cpStream = await reconnectable(cp)
await cpStream.hold()
await cp.goto(url)
const cpBar = cp.locator('.stale-bar')
const cpStatus = cp.locator('.side-foot .stream')
const namedHost = { name: 'side-check' }
await cp.locator('.side-foot .mega-name').waitFor()
await until('the first read held', async () => cpStream.held() > 0)
await checkFootStatus(t, cp, 'Connecting', 'outlined/hourglass_empty', 'var(--muted)', { ...namedHost, wait: [/GET \/api\/workspace · \d+s/] })
const cpArm = cp.getByRole('button', { name: 'Shut down when every agent is idle' })
const expandedArmDisabled = await cpArm.isDisabled()
await cp.keyboard.press('Control+Quote')
await cp.locator('nav.rail .side-foot').waitFor()
check(expandedArmDisabled && await cpArm.isDisabled(), 'both footers disable shutdown until the first workspace read lands')
await cp.keyboard.press('Control+Quote')
check((await cpBar.count()) === 0, 'there is no last-known bar before the first workspace read')
await cpStream.catchUp()
await checkFootStatus(t, cp, 'Live', 'outlined/link', 'var(--muted)', namedHost)
check((await cpBar.count()) === 0, 'there is no last-known bar on a live page')
// Watch the full interval, including any bar that disappears before Live.
await cp.evaluate(() => {
  const app = document.querySelector('.app')
  const result = { since: null, elapsed: null, shown: false }
  window.shortReconnect = result
  const monitor = new MutationObserver(() => {
    result.shown ||= app.querySelector('.stale-bar') !== null
    if (app.classList.contains('page-stale')) {
      result.since ??= performance.now()
    } else if (result.since !== null) {
      result.elapsed = Math.round(performance.now() - result.since)
      monitor.disconnect()
    }
  })
  monitor.observe(app, { attributes: true, attributeFilter: ['class'], subtree: true })
})
await cpStream.drop()
await cpStream.catchUp()
await cp.waitForFunction(() => window.shortReconnect.elapsed !== null)
const brief = await cp.evaluate(() => window.shortReconnect)
check(brief.elapsed < 1000 && !brief.shown, `a ${brief.elapsed}ms reconnect never shows the bar`)
await cpStream.drop()
await until('the reconnect read held', async () => cpStream.held() > 0)
await checkFootStatus(t, cp, 'Catching up', 'outlined/sync', 'var(--muted)', namedHost)
await cp.keyboard.press('Control+Quote')
// a change announced while that read is out queues another: the page is
// caught up only once a read lands with none queued after it.
check((await api('PATCH', `/api/projects/${Alpha.id}`, { starred: true })).status === 200, 'a change is announced while the read is held')
await cp.waitForTimeout(500)
await cpStream.releaseOne()
await until('the first read landed and the queued one sent', async () => cpStream.held() === 1)
await cp.waitForTimeout(300)
check((await footStatus(cp)) === 'Catching up', 'the rail still says Catching up while a second read is queued')
await cpBar.waitFor()
const barAnnouncement = await cpBar.getByRole('status').ariaSnapshot()
check(barAnnouncement.includes('Everything shown is last known.') && (await cpBar.locator('span').textContent()) === 'Catching up', `the last-known bar announces the loss in one status region and says Catching up: ${barAnnouncement}`)
await cpStream.catchUp()
await api('PATCH', `/api/projects/${Alpha.id}`, { starred: false })
await until('the rail live', async () => (await footStatus(cp)) === 'Live')
check((await cpBar.count()) === 0, 'the last-known bar disappears once the workspace catches up')
await cp.keyboard.press('Control+Quote')

// The stream can reconnect while the separate workspace request fails.
const failedWorkspace = (route) => route.abort('connectionrefused')
await cp.route('**/api/workspace', failedWorkspace)
await cpStream.drop()
await cpStream.catchUp()
await cpBar.getByText('Read failed, retrying', { exact: true }).waitFor()
check((await footStatus(cp)) === 'Catching up' && (await cpStatus.getAttribute('title')).includes('last error:'), 'the footer keeps Catching up after a failed catch-up read and reports the error in its tooltip')
await cp.unroute('**/api/workspace', failedWorkspace)
await until('the failed workspace read retried', async () => (await footStatus(cp)) === 'Live')
await cp.close()

// Before the first successful read, failure to reach the service and a
// read the service explicitly refused have distinct glyphs and retry details.
const unreachable = await t.page()
await unreachable.route('**/api/version', (route) => route.abort('connectionrefused'))
await unreachable.route('**/api/workspace', (route) => route.abort('connectionrefused'))
await unreachable.routeWebSocket('**/api/stream', (ws) => ws.close({ code: 4000, reason: 'dropped by the check' }))
await unreachable.goto(url)
await until('unreachable stream retried', async () => (await unreachable.locator('.side-foot .stream').getAttribute('title')).includes('attempt 2'))
await checkFootStatus(t, unreachable, 'Unreachable, retrying', 'outlined/link_off', 'var(--error)', {
  wait: [/the stream at ws:\/\//, /attempt [2-9]/, /last error: the connection closed/],
})
await unreachable.close()

const unreadable = await t.page()
await unreadable.route('**/api/workspace', (route) => route.fulfill({ status: 500, json: { code: 'internal', message: 'read refused by the check' } }))
await unreadable.goto(url)
await unreadable.locator('.side-foot .mega-name').waitFor()
await until('unreadable workspace retried', async () => (await unreadable.locator('.side-foot .stream').getAttribute('title')).includes('attempt 2'))
await checkFootStatus(t, unreadable, 'Read failed, retrying', 'outlined/sync_problem', 'var(--error)', {
  ...namedHost, wait: [/GET \/api\/workspace · \d+s/, /attempt [2-9]/, /last error: read refused by the check/],
})
await unreadable.close()

// archive: a conversation at rest leaves the tree, the needs-you list and
// the rail, in a second browser from the stream alone, and its project's
// page lists it under "Archived" with when; Re-activate there brings it back
// to its place. three conversations at rest, the middle one unread.
const parking = await t.register('parking', t.checkout('parking'))
const keepOne = await launch(parking, 'keep-one', 'echo\nhello')
const parked = await launch(parking, 'parked', 'echo\nhello')
const keepTwo = await launch(parking, 'keep-two', 'echo\nhello')
for (const id of [keepOne, parked, keepTwo]) await t.idle(id)
for (const id of [keepOne, keepTwo]) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
for (const id of [keepOne, parked, keepTwo]) await api('POST', `/api/conversations/${id}/release`)
await until('the three released', async () => (await Promise.all([keepOne, parked, keepTwo].map(convOf))).every((c) => c.state === 'none'))
must((await convOf(parked)).attention === 'unread', 'parked is unread')

const ap = await t.page({ width: 1280, height: 900 })
await ap.goto(`${url}/`)
await ap.locator('.side-foot .stream-connected').waitFor()
const apRow = (name) => ap.locator('.projects .project-row', { has: ap.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
await apRow('parking').getByRole('button', { name: 'Show the conversations in parking' }).click()
const apChildren = () => apRow('parking').locator('xpath=..').locator('.tree-children .tree-label').allTextContents()
await until('the parking tree', async () => (await apChildren()).length === 3)
const apNeeds = ap.locator('.needs-you')
check(
  JSON.stringify(await apChildren()) === '["keep-one","parked","keep-two"]' &&
    (await apNeeds.locator('.section-head').textContent()) === 'Needs you (1)' &&
    (await apNeeds.locator('.tree-item .tree-label').allTextContents()).join() === 'parked',
  'before the archive, a second browser shows parked in the tree and, unread, in the needs-you list with its count',
)
await api('PATCH', `/api/projects/${parking.id}`, { starred: true })
const rp = await t.page({ width: 1280, height: 900 })
await rp.goto(`${url}/`)
await rp.locator('.side-foot .stream-connected').waitFor()
await rp.getByRole('button', { name: /^Collapse the side panel/ }).click()
const rpRail = rp.locator('nav.rail')
await rpRail.waitFor()
const rpMark = rpRail.locator('.rail-mark[aria-label^="parking:"]')
await until('parking on the rail', async () => (await rpMark.count()) === 1)
check((await rpRail.locator('.rail-count').textContent()) === '1' && (await rpMark.getAttribute('title')) === 'parking: 1 unread', 'and a third, collapsed to the rail, counts it and marks its project unread on its ring')

const archived = await api('POST', `/api/conversations/${parked}/archive`)
check(archived.status === 204 && typeof (await convOf(parked)).archived_at === 'string', `the archive answers 204 and the workspace read carries archived_at: ${archived.status}`)
await until('the tree without parked', async () => JSON.stringify(await apChildren()) === '["keep-one","keep-two"]')
await until('needs-you empty', async () => (await apNeeds.getByText('nothing waiting.').count()) === 1)
check((await apNeeds.locator('.section-head').textContent()) === 'Needs you', 'the second browser, from the stream alone, drops parked from the tree and the needs-you list, whose heading loses its count')
await until('the rail without it', async () => (await rpRail.locator('.rail-count').textContent()) === '0')
check((await rpMark.getAttribute('title')) === 'parking: 2 idle' && (await rpMark.locator('.ring-idle').count()) === 1 && (await rpRail.locator('.rail-count').evaluate((e) => e.tagName)) === 'SPAN', `and the rail's count and its project's ring lose it, and at zero the count is not a control: "${await rpMark.getAttribute('title')}"`)
check((await convOf(parked)).attention === 'idle' && (await workspace()).needs_you.length === 0, 'an archived conversation raises no attention, unread as its log is')

// the project's page: the active ones, and under them "Archived", with when.
await ap.goto(`${url}/#/p/${parking.id}`)
const archivedSection = ap.locator('.detail .disclosure.archived')
await archivedSection.waitFor()
const archivedClosed = (await archivedSection.getAttribute('open')) === null && (await archivedSection.locator('summary .count').textContent()) === '1'
await archivedSection.locator('summary').click()
const activeNames = await ap.locator('.detail .project-conversations .tree-label').allTextContents()
const archivedRow = archivedSection.locator('li', { hasText: 'parked' })
const when = archivedRow.locator('.archived-at')
const archivedAt = new Date((await convOf(parked)).archived_at)
check(
  JSON.stringify(activeNames) === '["keep-one","keep-two"]' &&
    archivedClosed &&
    (await archivedSection.locator('summary .disclosure-label').textContent()) === 'Archived' &&
    /^archived \d{1,2}:\d\d( [AP]M)?$/.test(await when.textContent()) &&
    ((await when.getAttribute('title')) ?? '').startsWith('Archived ') &&
    (await archivedRow.locator('.row-harness').textContent()).startsWith('Claude Code · archived '),
  `the project's page lists parked under "Archived", closed and counted until opened, with its harness and when: "${await when.textContent()}", titled "${await when.getAttribute('title')}"`,
)
check(Math.abs(Date.now() - archivedAt.getTime()) < 120000, 'archived_at is the time of the archive')
await ap.screenshot({ path: `${t.dir}/shots/archived-project.png` })

// Re-activate on its row: back in its place in the tree, in both browsers.
await archivedRow.getByRole('button', { name: 'Re-activate parked' }).click()
await until('the archived section gone', async () => (await archivedSection.count()) === 0)
await until('parked back in its place', async () => JSON.stringify(await apChildren()) === '["keep-one","parked","keep-two"]')
await until('the rail counting it again', async () => (await rpRail.locator('.rail-count').textContent()) === '1')
check(!('archived_at' in (await convOf(parked))) && (await rpMark.getAttribute('title')) === 'parking: 1 unread', 'Re-activate on its row brings it back to its place in the tree, unread again, and the rail counts it again')
await ap.close()
await rp.close()
await api('PATCH', `/api/projects/${parking.id}`, { starred: false })

// types and working contexts (types-and-working-contexts): the launch
// dialog's two fields, the rows at the panel's narrowest, the header and the
// project's page with its archived list, the change dialog seen in a second
// browser from the stream alone, and a registry's label read as its one type.
// the suite's config names a type of its own, review.
{
  const naming = await reg('naming')
  const launched = async (name, extra) => {
    const c = await t.launch(naming.id, 'claude', 'echo\nhello', { name, ...extra })
    await t.idle(c.id)
    await api('POST', `/api/conversations/${c.id}/read`, { seq: (await convOf(c.id)).last_seq })
    return c.id
  }
  const ideas = await launched('what would search index?', { types: ['design'], working_contexts: ['search'] })
  const np = await t.page({ width: 1280, height: 900 })
  await np.goto(`${url}/#/p/${naming.id}`)
  await np.locator('.side-foot .stream-connected').waitFor()
  const newConv = np.locator('.section-actions button[aria-label="New conversation"]')
  const glyphs = (loc) => loc.locator('.types [role="img"]').evaluateAll((es) => es.map((e) => e.getAttribute('aria-label')))

  // the launch dialog: a toggle for each type the config names, with its glyph
  // or, for review, its letter; Enter adding a context and never launching.
  await newConv.click()
  const nd = np.locator('dialog[open]')
  await nd.waitFor()
  const toggles = await nd.locator('.type-toggle').evaluateAll((bs) => bs.map((b) => ({ name: b.lastElementChild.textContent, glyph: !!b.querySelector('svg'), letter: b.querySelector('.type-letter')?.textContent ?? null })))
  check(
    JSON.stringify(toggles) === JSON.stringify([
      { name: 'design', glyph: true, letter: null },
      { name: 'planning', glyph: true, letter: null },
      { name: 'implementation', glyph: true, letter: null },
      { name: 'review', glyph: false, letter: 'r' },
    ]),
    `the launch dialog offers the config's types, each a toggle with its glyph, and review, the suite's own, with its first letter: ${JSON.stringify(toggles)}`,
  )
  const ctxInput = nd.getByRole('textbox', { name: 'Working contexts' })
  const chips = () => nd.locator('.context-chip .working-context').allTextContents()
  const heldButtons = () => nd.locator('.held-context').allTextContents()
  check(JSON.stringify(await heldButtons()) === '["search"]', `the contexts the project's conversations hold are offered under the input: ${JSON.stringify(await heldButtons())}`)
  await ctxInput.press('Enter')
  check((await nd.count()) === 1 && (await chips()).length === 0, 'Enter in the empty contexts input does nothing, and launches nothing')
  await nd.locator('.held-context', { hasText: 'search' }).click()
  check(JSON.stringify(await chips()) === '["search"]' && (await heldButtons()).length === 0, 'pressing a held context adds it as a chip, and it leaves the row')
  await nd.getByRole('button', { name: 'Take off search' }).click()
  check((await chips()).length === 0 && JSON.stringify(await heldButtons()) === '["search"]', 'taking the chip off offers it again')
  await ctxInput.fill('types-and-working-contexts')
  await ctxInput.press('Enter')
  check((await nd.count()) === 1 && JSON.stringify(await chips()) === '["types-and-working-contexts"]' && (await ctxInput.inputValue()) === '', 'Enter adds what is typed as a chip and empties the input, and the dialog stays open')
  await nd.getByRole('button', { name: 'implementation' }).click()
  check((await nd.getByRole('button', { name: 'implementation' }).getAttribute('aria-pressed')) === 'true', 'a type toggle is pressed once chosen')
  check((await nd.getByRole('textbox', { name: 'Name' }).getAttribute('placeholder')) === 'Optional', 'the name says it is optional')
  await nd.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nhello')
  await nd.screenshot({ path: `${t.dir}/shots/types-launch.png` })
  await nd.getByRole('button', { name: 'Launch' }).click()
  await until('the first implementer', async () => (await workspace()).conversations.some((c) => c.title === 'types-and-working-contexts'))
  const implOne = (await workspace()).conversations.find((c) => c.title === 'types-and-working-contexts')
  check(implOne.name === '' && JSON.stringify(implOne.types) === '["implementation"]' && JSON.stringify(implOne.working_contexts) === '["types-and-working-contexts"]', `launched with no name, it stores none and is called by its context, with its type: ${JSON.stringify([implOne.name, implOne.types, implOne.working_contexts])}`)
  await t.idle(implOne.id)

  // a launch with a context and no name (a-name-is-optional): called by the
  // context in the needs-you list, the header, and the tree, and its name
  // empty in the change dialog.
  // the launch opened it, so it was read; a turn ended while the page is
  // elsewhere puts it in the needs-you list.
  await np.goto(`${url}/#/p/${naming.id}`)
  must((await api('POST', `/api/conversations/${implOne.id}/prompt`, { text: 'echo\nagain' })).status < 300, 'a second prompt to the implementer')
  await t.idle(implOne.id)
  const needsOne = np.locator('.needs-you .tree-label', { hasText: /^types-and-working-contexts$/ })
  await until('the unnamed implementer in the needs-you list', async () => (await needsOne.count()) === 1)
  check(true, 'the needs-you list calls it by its context')
  await np.goto(`${url}/#/c/${implOne.id}`)
  await until('its header', async () => (await np.locator('.conversation-head h1').textContent()) === 'types-and-working-contexts')
  check((await np.locator('.conversation-head .working-context').count()) === 0, 'its header calls it by its context, and shows no context after the title, which says its one')
  await np.getByRole('button', { name: 'More', exact: true }).click()
  await np.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  const od = np.locator('dialog[open]')
  await od.waitFor()
  const odName = od.getByRole('textbox', { name: 'Name' })
  check((await odName.inputValue()) === '' && (await odName.getAttribute('placeholder')) === 'Optional', 'its change dialog shows its name empty, and optional')
  await od.getByRole('button', { name: 'Close' }).click()
  await api('POST', `/api/conversations/${implOne.id}/read`, { seq: (await convOf(implOne.id)).last_seq })

  // a second implementer, its context typed and never entered: it is taken.
  await np.goto(`${url}/#/p/${naming.id}`)
  await newConv.click()
  await nd.waitFor()
  await nd.getByRole('button', { name: 'implementation' }).click()
  await ctxInput.fill('archive-a-conversation')
  await nd.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nhello')
  await nd.getByRole('button', { name: 'Launch' }).click()
  await until('the second implementer', async () => (await workspace()).conversations.some((c) => c.title === 'archive-a-conversation'))
  const implTwo = (await workspace()).conversations.find((c) => c.title === 'archive-a-conversation')
  check(implTwo.name === '' && JSON.stringify(implTwo.working_contexts) === '["archive-a-conversation"]', 'a context typed and not entered is taken at launch, and the conversation is called by it')
  await t.idle(implTwo.id)
  await api('POST', `/api/conversations/${implTwo.id}/read`, { seq: (await convOf(implTwo.id)).last_seq })
  const designer = await launched('mega design', { types: ['design', 'planning'], working_contexts: ['conversation-metadata', 'archive-a-conversation'] })
  await launched('reviewer', { types: ['review'] })
  // types and no context: called by its types in words.
  const wordy = await launched('', { types: ['design', 'planning'] })
  check((await convOf(wordy)).name === '' && (await convOf(wordy)).title === 'design · planning', `with types and no context, it is called by its types in words: "${(await convOf(wordy)).title}"`)

  // the rows at 200px, the panel's narrowest.
  await np.goto(`${url}/#/p/${naming.id}`)
  const nHandle = np.getByRole('separator', { name: 'Resize the side panel' })
  await nHandle.focus()
  for (let i = 0; i < 30; i++) await nHandle.press('ArrowLeft')
  await until('200px', async () => Math.round((await np.locator('.side').boundingBox()).width) === 200)
  const nRow = np.locator('.projects .project-row', { has: np.locator('.tree-label', { hasText: /^naming$/ }) })
  if ((await nRow.locator('.fold').getAttribute('aria-expanded')) === 'false') await nRow.locator('.fold').click()
  const nRows = nRow.locator('xpath=..').locator('.tree-children .tree-item')
  // seven rows of six conversations: the designer's two contexts give it two.
  await until('the naming rows', async () => (await nRows.count()) === 7)
  // a type glyph sits on its row's centre: within a pixel of its name's, or
  // of the row's own where it has none, at 200px and at 280px. the offset of
  // each glyph's centre from that, and of the span around it, which says why
  // when it does not.
  const glyphOffsets = () =>
    nRows.evaluateAll((rows) =>
      rows.flatMap((r) =>
        [...r.querySelectorAll('.types .type-glyph:not(.type-letter)')].map((span) => {
          const centre = (e) => {
            const b = e.getBoundingClientRect()
            return b.top + b.height / 2
          }
          const name = centre(r.querySelector('.tree-label') ?? r)
          return { glyph: Number((centre(span.querySelector('svg')) - name).toFixed(1)), span: Number((centre(span) - name).toFixed(1)), height: Math.round(span.getBoundingClientRect().height) }
        }),
      ),
    )
  const at200 = await glyphOffsets()
  for (let i = 0; i < 30 && Math.round((await np.locator('.side').boundingBox()).width) < 280; i++) await nHandle.press('ArrowRight')
  const at280 = await glyphOffsets()
  t.say(`  glyph centres against their names' at 200px ${JSON.stringify(at200)} and ${Math.round((await np.locator('.side').boundingBox()).width)}px ${JSON.stringify(at280)}`)
  check(at200.length >= 4 && [...at200, ...at280].every((o) => Math.abs(o.glyph) <= 1), 'a type glyph’s centre is within a pixel of its name’s, at 200px and at 280px')
  await nHandle.focus()
  for (let i = 0; i < 30; i++) await nHandle.press('ArrowLeft')
  await until('200px again', async () => Math.round((await np.locator('.side').boundingBox()).width) === 200)
  const rowFacts = await nRows.evaluateAll((rows) => {
    const side = document.querySelector('.side').getBoundingClientRect()
    return rows.map((r) => {
      const box = (sel) => r.querySelector(sel)?.getBoundingClientRect()
      const types = box('.types')
      const mark = box('.mark')
      return {
        id: r.closest('li').dataset.conversation,
        under: r.closest('ul').getAttribute('aria-label'),
        name: r.querySelector('.tree-label')?.textContent ?? null,
        shown: Math.round(box('.tree-label')?.width ?? 0),
        types: [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')),
        letter: r.querySelector('.type-letter')?.textContent ?? null,
        inside: (!types || (types.left >= side.left && types.right <= side.right)) && mark.left >= side.left && mark.width > 0,
      }
    })
  })
  t.say(`  rows at 200px: ${JSON.stringify(rowFacts)}`)
  const rowsFor = (id) => rowFacts.filter((r) => r.id === id).map(({ under, name, types }) => [under, name, types.join()])
  check(
    JSON.stringify([rowsFor(implOne.id), rowsFor(implTwo.id)]) === '[[["types-and-working-contexts",null,"implementation"]],[["archive-a-conversation",null,"implementation"]]]',
    `two implementers on different contexts are told apart by the headings over them, each a row of its glyph: ${JSON.stringify([rowsFor(implOne.id), rowsFor(implTwo.id)])}`,
  )
  check(
    JSON.stringify(rowsFor(designer)) === '[["archive-a-conversation","mega design","design and planning"],["conversation-metadata","mega design","design and planning"]]',
    `a conversation holding two contexts and a name is under both, by its name: ${JSON.stringify(rowsFor(designer))}`,
  )
  check(JSON.stringify(rowsFor(ideas)) === '[["search","what would search index?","design"]]', 'and one on one context under that, by its name')
  check(rowFacts.find((r) => r.name === 'reviewer')?.letter === 'r' && JSON.stringify(rowFacts.find((r) => r.name === 'reviewer').types) === '["review"]', 'a type of the operator’s own shows its first letter, named for the type')
  check(JSON.stringify(rowsFor(wordy)) === '[[null,null,"design and planning"]]', 'the row with types and no context or name is its glyphs, under no heading')
  check(
    rowFacts.every((r) => r.inside && (r.name === null || r.shown >= 30)),
    'at 200px every row keeps its mark, its types inside the panel, and some of its name',
  )
  await nRow.locator('xpath=..').screenshot({ path: `${t.dir}/shots/types-rows-200.png` })

  // the header and the project's page: the same glyphs and names. the page
  // groups as the tree does, so its rows are read as the tree's are: the
  // heading over each, its name, and its glyphs.
  const pageRows = (p, id) =>
    p
      .locator(`.detail .project-conversations [data-conversation="${id}"]`)
      .evaluateAll((lis) =>
        lis
          .map((li) => [li.closest('ul').getAttribute('aria-label'), li.querySelector('.tree-label')?.textContent ?? null, [...li.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')).join()])
          .sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
      )
  await np.goto(`${url}/#/c/${designer}`)
  await np.locator('.conversation-head h1', { hasText: 'mega design' }).waitFor()
  const head = np.locator('.conversation-head')
  check(
    JSON.stringify(await glyphs(head)) === '["design and planning"]' && (await head.locator('h1').textContent()) === 'conversation-metadata · mega design' && JSON.stringify(await head.locator('.working-context').allTextContents()) === '["archive-a-conversation"]',
    'the header calls it by its first context and then its name, and shows its types and the context after the first',
  )
  await np.goto(`${url}/#/p/${naming.id}`)
  await until("the designer on the project's page", async () => (await pageRows(np, designer)).length === 2)
  check(
    JSON.stringify(await pageRows(np, designer)) === '[["archive-a-conversation","mega design","design and planning"],["conversation-metadata","mega design","design and planning"]]',
    `the project's page shows it as the tree does, under both its contexts by its name: ${JSON.stringify(await pageRows(np, designer))}`,
  )
  await api('POST', `/api/conversations/${ideas}/release`)
  await until('ideas released', async () => (await convOf(ideas)).state === 'none')
  const parkedIdeas = await api('POST', `/api/conversations/${ideas}/archive`)
  must(parkedIdeas.status === 204, `archiving ideas: ${parkedIdeas.status}`)
  const archivedIdeas = np.locator('.detail .disclosure.archived li', { hasText: 'what would search index?' })
  await archivedIdeas.waitFor({ state: 'attached' })
  await np.locator('.detail .disclosure.archived > summary').click()
  check(JSON.stringify(await glyphs(archivedIdeas)) === '["design"]' && (await archivedIdeas.locator('.tree-label').textContent()) === 'search · what would search index?' && (await archivedIdeas.locator('.working-context').count()) === 0, 'and its archived list the same, its one context in what it is called and not again after it')
  await np.screenshot({ path: `${t.dir}/shots/types-project.png` })

  // the change dialog: a type taken off and a context added, seen in a second
  // browser from the stream alone.
  const sp = await t.page({ width: 1280, height: 900 })
  await sp.goto(`${url}/#/p/${naming.id}`)
  await sp.locator('.side-foot .stream-connected').waitFor()
  await until("the designer on the second browser's page", async () => (await pageRows(sp, designer)).length === 2)
  await np.goto(`${url}/#/c/${designer}`)
  await np.locator('.conversation-head h1', { hasText: 'mega design' }).waitFor()
  await np.getByRole('button', { name: 'More', exact: true }).click()
  await np.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  const cd = np.locator('dialog[open]')
  await cd.waitFor()
  check(JSON.stringify(await cd.locator('.context-chip .working-context').allTextContents()) === '["conversation-metadata","archive-a-conversation"]', 'the change dialog opens on the contexts held, in order')
  await cd.getByRole('button', { name: 'planning' }).click()
  const cdInput = cd.getByRole('textbox', { name: 'Working contexts' })
  await cdInput.fill('filter')
  await cdInput.press('Enter')
  check((await cd.count()) === 1, 'Enter in the change dialog adds and saves nothing')
  await cd.getByRole('button', { name: 'Save' }).click()
  await until('the second browser', async () => (await pageRows(sp, designer)).length === 3)
  check(
    JSON.stringify(await pageRows(sp, designer)) === '[["archive-a-conversation","mega design","design"],["conversation-metadata","mega design","design"],["filter","mega design","design"]]' && (await convOf(designer)).title === 'filter · mega design' && (await convOf(designer)).name === 'mega design',
    'the second browser, from the stream alone, shows planning taken off and filter added, under which the page now lists it too: it is called by filter, and the name is unchanged',
  )

  // a named conversation's name emptied: it is called by its first context
  // alone, and its rows in the tree are its glyphs.
  const spRows = (id) =>
    sp.locator(`.tree-children [data-conversation="${id}"]`).evaluateAll((lis) => lis.map((li) => [li.closest('ul').getAttribute('aria-label'), li.querySelector('.tree-label')?.textContent ?? null]))
  const spProject = sp.locator('.projects .project-row', { has: sp.locator('.tree-label', { hasText: /^naming$/ }) })
  if ((await spProject.locator('.fold').getAttribute('aria-expanded')) === 'false') await spProject.locator('.fold').click()
  await np.getByRole('button', { name: 'More', exact: true }).click()
  await np.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  await cd.waitFor()
  await cd.getByRole('textbox', { name: 'Name' }).fill('')
  await cd.getByRole('button', { name: 'Save' }).click()
  await until('the header falling to its context', async () => (await np.locator('.conversation-head h1').textContent()) === 'filter')
  await until('the second browser following', async () => (await pageRows(sp, designer)).every(([, name]) => name === null))
  const emptied = await convOf(designer)
  await until('its rows in the second browser', async () => (await spRows(designer)).every(([, name]) => name === null))
  const designerRows = (await spRows(designer)).map(([under]) => under).sort()
  check(
    emptied.name === '' && emptied.title === 'filter' && JSON.stringify(designerRows) === '["archive-a-conversation","conversation-metadata","filter"]',
    `a name emptied leaves its first context, in its header and in a second browser, whose tree has it under each of its three, the new one among them: ${JSON.stringify(designerRows)}`,
  )
  const headContexts = await np.locator('.conversation-head .working-context').allTextContents()
  const pageUnder = (await pageRows(sp, designer)).map(([under]) => under)
  check(
    JSON.stringify(headContexts) === '["conversation-metadata","archive-a-conversation"]' && JSON.stringify(pageUnder) === JSON.stringify(designerRows),
    `its header shows every context after the title and not the one the title says, and the project's page in the second browser lists it as its tree does, as its glyphs under each: ${JSON.stringify([headContexts, pageUnder])}`,
  )

  // a second context added to the unnamed implementer goes first, and the
  // one that was first is made first again (featured-conversational-context):
  // the first chip has no control for it and says what being first means, the
  // order alone wakes Save, and every place follows, in the second browser
  // from the stream alone.
  await sp.goto(`${url}/#/c/${implOne.id}`)
  await until('the implementer open in the second browser', async () => (await sp.locator('.conversation-head h1').textContent()) === 'types-and-working-contexts')
  await np.goto(`${url}/#/c/${implOne.id}`)
  await until('the implementer open', async () => (await np.locator('.conversation-head h1').textContent()) === 'types-and-working-contexts')
  const openNaming = async () => {
    await np.getByRole('button', { name: 'More', exact: true }).click()
    await np.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
    await cd.waitFor()
  }
  await openNaming()
  await cdInput.fill('a-name-is-optional')
  await cdInput.press('Enter')
  await cd.getByRole('button', { name: 'Save' }).click()
  await until('the second context saved', async () => JSON.stringify((await convOf(implOne.id)).working_contexts) === '["a-name-is-optional","types-and-working-contexts"]')
  await until('the second browser’s header, called by it', async () => (await sp.locator('.conversation-head h1').textContent()) === 'a-name-is-optional')
  check(true, 'a context added goes first, and the conversation is called by it in the second browser from the stream alone')
  await cd.waitFor({ state: 'detached' })
  await openNaming()
  const firstChip = cd.locator('.context-chip').first()
  check(
    (await cd.getByRole('button', { name: 'Make a-name-is-optional first' }).count()) === 0 &&
      (await cd.getByRole('button', { name: 'Make types-and-working-contexts first' }).count()) === 1 &&
      (await firstChip.getAttribute('title')) === 'First: what the conversation is called by, with its name after it when it has one',
    `the first chip has no control to make it first, and its title says what being first means; the second has the control: ${await firstChip.getAttribute('title')}`,
  )
  const saveButton = cd.getByRole('button', { name: 'Save' })
  check(await saveButton.isDisabled(), 'Save waits while nothing has changed')
  await cd.getByRole('button', { name: 'Make types-and-working-contexts first' }).click()
  check(
    JSON.stringify(await cd.locator('.context-chip .working-context').allTextContents()) === '["types-and-working-contexts","a-name-is-optional"]' && (await saveButton.isEnabled()),
    'pressing it puts that context first and the rest after it, and the order alone wakes Save',
  )
  await saveButton.click()
  await until('the second browser’s header', async () => (await sp.locator('.conversation-head h1').textContent()) === 'types-and-working-contexts')
  const spHeadContexts = await sp.locator('.conversation-head .working-context').allTextContents()
  check(JSON.stringify(spHeadContexts) === '["a-name-is-optional"]', `with two contexts and no name, its header shows the second after the title, and not the first: ${JSON.stringify(spHeadContexts)}`)
  await until('its rows in the second browser', async () => (await spRows(implOne.id)).length === 2)
  check(
    (await convOf(implOne.id)).title === 'types-and-working-contexts' && JSON.stringify((await spRows(implOne.id)).map(([under]) => under).sort()) === '["a-name-is-optional","types-and-working-contexts"]',
    'a context made first: the second browser’s header follows it from the stream alone, and its tree has the conversation under both',
  )
  await sp.screenshot({ path: `${t.dir}/shots/unnamed-second-browser.png` })
  await sp.close()

  // a registry with a label: read as that one type. combined is no type the
  // config names, so the change dialog offers it on that conversation alone.
  const old = await launched('old-labelled', {})
  await api('POST', `/api/conversations/${old}/release`)
  await until('old released', async () => (await convOf(old)).state === 'none')
  await t.stop()
  const registryPath = join(t.dir, 'data/registry.yaml')
  const before = readFileSync(registryPath, 'utf8')
  const seeded = before.replace(new RegExp(`(id: ${old}\\n)(\\s+)`), `$1$2label: combined\n$2`)
  must(seeded !== before, 'the label seeded into the registry')
  writeFileSync(registryPath, seeded)
  await t.start()
  check(JSON.stringify((await convOf(old)).types) === '["combined"]', `a registry holding a label is read as that one type: ${JSON.stringify((await convOf(old)).types)}`)
  await np.goto(`${url}/#/p/${naming.id}`)
  await np.locator('.side-foot .stream-connected').waitFor()
  const oldRow = np.locator(`.detail .project-conversations [data-conversation="${old}"]`)
  await oldRow.waitFor()
  check(JSON.stringify(await glyphs(oldRow)) === '["combined"]' && (await oldRow.locator('.type-letter').textContent()) === 'c', 'and shown as that type, by its first letter')
  await newConv.click()
  await nd.waitFor()
  check((await nd.getByRole('button', { name: 'combined' }).count()) === 0, 'the launch dialog does not offer it')
  await nd.getByRole('button', { name: 'Cancel' }).click()
  await np.goto(`${url}/#/c/${old}`)
  await np.locator('.conversation-head h1', { hasText: 'old-labelled' }).waitFor()
  await np.getByRole('button', { name: 'More', exact: true }).click()
  await np.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  await cd.waitFor()
  const combined = cd.getByRole('button', { name: 'combined' })
  check((await combined.getAttribute('aria-pressed')) === 'true', 'its change dialog offers it, chosen, so it can be taken off')
  await combined.click()
  await cd.getByRole('button', { name: 'Save' }).click()
  await until('combined taken off', async () => (await convOf(old)).types.length === 0)
  check(!/\blabel:/.test(readFileSync(registryPath, 'utf8')), 'the registry is written with no label')
  await np.close()

  // the launch dialog makes a context first too, and a launch with no name is
  // called by it. the window is narrow, so the dialog is at its narrowest,
  // and both controls on a long context's chip are still in reach.
  const lp = await t.page({ width: 360, height: 800 })
  await lp.goto(`${url}/#/p/${naming.id}`)
  await lp.locator('.side-foot .stream-connected').waitFor()
  await lp.locator('.section-actions button[aria-label="New conversation"]').click()
  const ld = lp.locator('dialog[open]')
  await ld.waitFor()
  const later = 'featured-context-launched-second-with-a-name-long-enough-to-be-cut'
  const lInput = ld.getByRole('textbox', { name: 'Working contexts' })
  for (const ctx of [later, 'featured-first-at-launch']) {
    await lInput.fill(ctx)
    await lInput.press('Enter')
  }
  const added = await ld.locator('.context-chip .working-context').allTextContents()
  check(JSON.stringify(added) === JSON.stringify(['featured-first-at-launch', later]), `in the launch dialog each context added goes first: ${JSON.stringify(added)}`)
  const reach = await ld.evaluate((dialog, name) => {
    const box = dialog.getBoundingClientRect()
    return [`Make ${name} first`, `Take off ${name}`].map((label) => {
      const e = dialog.querySelector(`button[aria-label="${label}"]`)
      e.scrollIntoView({ block: 'nearest' })
      const r = e.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { label, width: Math.round(r.width), inside: r.left >= box.left && r.right <= box.right, reached: e === hit || e.contains(hit) }
    })
  }, later)
  const ldWidth = Math.round((await ld.boundingBox()).width)
  check(
    ldWidth <= 328 && reach.every((c) => c.inside && c.reached && c.width > 0),
    `at the dialog's narrowest, ${ldWidth}px, a long context's chip keeps both its controls inside the dialog and in reach: ${JSON.stringify(reach)}`,
  )
  await ld.screenshot({ path: `${t.dir}/shots/contexts-narrow.png` })
  await ld.getByRole('button', { name: `Make ${later} first` }).click()
  check(
    JSON.stringify(await ld.locator('.context-chip .working-context').allTextContents()) === JSON.stringify([later, 'featured-first-at-launch']) &&
      (await ld.getByRole('button', { name: `Make ${later} first` }).count()) === 0 &&
      (await ld.getByRole('button', { name: 'Make featured-first-at-launch first' }).count()) === 1,
    'in the launch dialog, the control puts that context first, and the one that was first gains it',
  )
  await ld.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nhello')
  await ld.getByRole('button', { name: 'Launch', exact: true }).click()
  await until('the launch named for the context made first', async () => (await workspace()).conversations.some((c) => c.title === later))
  const madeFirst = (await workspace()).conversations.find((c) => c.title === later)
  check(
    madeFirst.name === '' && JSON.stringify(madeFirst.working_contexts) === JSON.stringify([later, 'featured-first-at-launch']),
    `a launch with no name is called by the context made first, with the other after it: ${JSON.stringify([madeFirst.name, madeFirst.working_contexts])}`,
  )
  await t.idle(madeFirst.id)
  await lp.close()
}

// the filter (a-filter-in-the-side-panel): at the head of the projects, it
// narrows them to the conversations whose title, types or working contexts
// match what is typed, and that hold a type pressed; the needs-you list is
// never filtered. a project's name is matched too, and a project whose name
// holds every word typed is shown with no conversation kept, while no type is
// pressed. four projects of its own, one with no conversations, each folded
// but the first, and one conversation waiting.
{
  const fOne = await reg('filter-one')
  const fTwo = await reg('filter-two')
  const fThree = await reg('filter-three')
  await reg('filter-empty')
  const fLaunch = async (p, name, extra) => {
    const c = await t.launch(p.id, 'claude', 'echo\nhello', { name, ...extra })
    await t.idle(c.id)
    await api('POST', `/api/conversations/${c.id}/read`, { seq: (await convOf(c.id)).last_seq })
    return c.id
  }
  const quiet = await fLaunch(fOne, 'quiet', { types: ['implementation'], working_contexts: ['kestrel-route'] })
  await fLaunch(fOne, 'loud', { types: ['design'], working_contexts: ['osprey-nest'] })
  await fLaunch(fOne, 'calm', { types: ['implementation'], working_contexts: ['osprey-nest'] })
  await fLaunch(fTwo, '', { types: ['planning'], working_contexts: ['kestrel-route'] })
  const harrier = await fLaunch(fTwo, 'harrier', { types: ['review'] })
  await fLaunch(fThree, 'lonely', { types: ['design'] })
  await prompt(harrier, 'ask')
  await until('harrier waiting', async () => (await convOf(harrier)).pending.length === 1)

  const fp = await t.page({ width: 1280, height: 900 })
  await fp.goto(`${url}/`)
  await fp.locator('.side-foot .stream-connected').waitFor()
  const shown = () => fp.locator('.projects .project-item .tree-label').allTextContents()
  const pRow = (name) => fp.locator('.projects .project-row', { has: fp.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
  // a row by its name, or by its types where it has none.
  const rowsIn = (name) =>
    pRow(name).locator('xpath=..').locator('.tree-children .tree-item').evaluateAll((rs) =>
      rs.map((r) => r.querySelector('.tree-label')?.textContent ?? [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')).join(' · ')),
    )
  const treeRow = (name, label) => pRow(name).locator('xpath=..').locator('.tree-children .tree-item', { has: fp.locator('.tree-label', { hasText: new RegExp(`^${label}$`) }) })
  const expanded = () =>
    fp.locator('.projects .project-row').evaluateAll((rs) => Object.fromEntries(rs.map((r) => [r.querySelector('.project-item .tree-label').textContent, r.querySelector('.fold').getAttribute('aria-expanded')])))
  const fbox = fp.getByRole('textbox', { name: 'Filter the conversations' })
  const sf = fp.locator('.side-filter')
  const toggle = (type) => sf.getByRole('button', { name: type, exact: true })
  const clearControl = fp.getByRole('button', { name: 'Clear the filter' })
  const needsNow = async () => ({ head: await fp.locator('.needs-you h2').textContent(), names: await fp.locator('.needs-you .tree-label').allTextContents() })
  const twoMark = () => pRow('filter-two').locator('.mark').getAttribute('title')
  const storedFolds = () => fp.evaluate(() => localStorage.getItem('mega.projectFolds'))
  const active = () => fp.evaluate(() => {
    const e = document.activeElement
    return { label: e?.getAttribute('aria-label') ?? null, start: e?.selectionStart ?? null, end: e?.selectionEnd ?? null, inDialog: !!e?.closest('dialog[open]') }
  })

  await until('the filter projects', async () => (await shown()).includes('filter-three'))
  await pRow('filter-one').getByRole('button', { name: 'Show the conversations in filter-one' }).click()
  await until('filter-one unfolded', async () => (await rowsIn('filter-one')).length === 3)
  const everything = await shown()
  const foldsBefore = await expanded()
  const foldsStored = await storedFolds()
  const needsBefore = await needsNow()
  const twoMarkBefore = await twoMark()
  must(needsBefore.names.includes('harrier') && foldsBefore['filter-two'] === 'false' && foldsBefore['filter-three'] === 'false', `harrier waits, and filter-two and filter-three are folded: ${JSON.stringify([needsBefore, foldsBefore])}`)
  const needsSame = async () => JSON.stringify(await needsNow()) === JSON.stringify(needsBefore)

  check((await fbox.inputValue()) === '' && (await clearControl.count()) === 0, 'the filter starts off: its box empty, and no clear control')
  check((await fbox.getAttribute('title')).includes('Ctrl+`'), `the box's title names its key: "${await fbox.getAttribute('title')}"`)
  const toggleFacts = await sf.locator('.filter-type').evaluateAll((bs) =>
    bs.map((b) => ({ name: b.getAttribute('title'), glyph: !!b.querySelector('svg'), letter: b.querySelector('.type-letter')?.textContent ?? null, pressed: b.getAttribute('aria-pressed') })),
  )
  check(
    JSON.stringify(toggleFacts) ===
      JSON.stringify([
        { name: 'design', glyph: true, letter: null, pressed: 'false' },
        { name: 'planning', glyph: true, letter: null, pressed: 'false' },
        { name: 'implementation', glyph: true, letter: null, pressed: 'false' },
        { name: 'review', glyph: false, letter: 'r', pressed: 'false' },
      ]),
    `beside the box, a toggle for each of the config's types, its glyph, or for review, the suite's own, its letter, named in its title: ${JSON.stringify(toggleFacts)}`,
  )

  // a working context typed: its conversations shown, a folded project with
  // a match showing it, and the projects with none gone.
  await fbox.fill('kestrel')
  await until('kestrel', async () => JSON.stringify(await shown()) === '["filter-one","filter-two"]')
  check(
    JSON.stringify(await rowsIn('filter-one')) === '["quiet"]' && JSON.stringify(await rowsIn('filter-two')) === '["planning"]',
    'typing a working context shows the conversations holding it, filter-two, folded, among them, and no project without one',
  )
  check((await pRow('filter-two').locator('.fold').isDisabled()) && (await storedFolds()) === foldsStored, 'the fold is not changed or recorded, and its control waits while the filter is on')
  check((await twoMark()) === twoMarkBefore, `filter-two's mark still says all its conversations, harrier waiting among them: "${twoMarkBefore}"`)
  check((await clearControl.count()) === 1, 'while the filter is on, the box shows a control that clears it')
  check(await needsSame(), 'the needs-you list and its count are unchanged, harrier, which the filter hides, still in it')
  await fp.locator('.side').screenshot({ path: `${t.dir}/shots/filter.png` })

  // two words, each found in a different thing, and in another case.
  await fbox.fill('kestrel quiet')
  await until('kestrel quiet', async () => JSON.stringify(await shown()) === '["filter-one"]')
  check(JSON.stringify(await rowsIn('filter-one')) === '["quiet"]', 'two words, one in a working context and one in the name, keep only the conversation holding both')
  await fbox.fill('KESTREL Impl')
  await until('KESTREL Impl', async () => JSON.stringify(await shown()) === '["filter-one"]')
  check(JSON.stringify(await rowsIn('filter-one')) === '["quiet"]', 'a word in another case matches, and a word matches a type by its name')

  // a project's name: alone, with a second word, and a project with no
  // conversations found by it.
  await fbox.fill('filter-two')
  await until('a project by its name', async () => JSON.stringify(await shown()) === '["filter-two"]')
  check(JSON.stringify(await rowsIn('filter-two')) === '["harrier","planning"]', `a project's name alone shows the project with every conversation in it: ${JSON.stringify(await rowsIn('filter-two'))}`)
  await fbox.fill('filter loud')
  await until('a project name and a second word', async () => JSON.stringify(await shown()) === '["filter-one"]')
  check(JSON.stringify(await rowsIn('filter-one')) === '["loud"]', 'a project’s name with a second word keeps only its conversation holding both')
  await fbox.fill('filter-empty')
  await until('the empty project', async () => JSON.stringify(await shown()) === '["filter-empty"]')
  check((await rowsIn('filter-empty')).length === 0 && (await fp.locator('.filter-none').count()) === 0, 'a project with no conversations is found by its name, with no rows and no line saying nothing matches')

  // types pressed: alone, two together, and with a word.
  await fbox.fill('')
  await toggle('design').click()
  await until('design pressed', async () => JSON.stringify(await rowsIn('filter-one')) === '["loud"]' && JSON.stringify(await rowsIn('filter-three')) === '["lonely"]')
  check(!(await shown()).includes('filter-two') && (await toggle('design').getAttribute('aria-pressed')) === 'true', 'a type pressed alone keeps the conversations holding it')
  await toggle('planning').click()
  await until('design and planning', async () => JSON.stringify(await rowsIn('filter-two')) === '["planning"]')
  check(JSON.stringify(await rowsIn('filter-one')) === '["loud"]' && JSON.stringify(await rowsIn('filter-three')) === '["lonely"]', 'two pressed keep a conversation holding either')
  await fbox.fill('kestrel')
  await until('a word and two types', async () => JSON.stringify(await shown()) === '["filter-two"]')
  check(JSON.stringify(await rowsIn('filter-two')) === '["planning"]', 'a word typed with types pressed keeps only what holds both')
  await toggle('planning').click()
  await fbox.fill('filter-')
  await until('a project name with a type pressed', async () => JSON.stringify(await shown()) === '["filter-one","filter-three"]')
  check(
    JSON.stringify(await rowsIn('filter-one')) === '["loud"]' && JSON.stringify(await rowsIn('filter-three')) === '["lonely"]',
    'a project’s name with a type pressed keeps only its conversations of that type, and a project with none of that type, filter-empty and filter-two, is not shown',
  )
  await toggle('planning').click()
  await toggle('design').click()
  await toggle('planning').click()
  await fbox.fill('')
  await toggle('review').click()
  await until('review by its letter', async () => JSON.stringify(await rowsIn('filter-two')) === '["harrier"]')
  check(!(await shown()).includes('filter-one'), 'review, the suite’s own type, pressed by its letter, keeps harrier')

  // nothing matching: the line, and the control that clears.
  await fbox.fill('no-such-thing')
  await until('nothing matching', async () => (await shown()).length === 0)
  check((await fp.locator('.filter-none').textContent()) === 'no conversation matches the filter.' && (await clearControl.count()) === 1, 'with nothing matching, a line says so, and the clear control is there')
  check(await needsSame(), 'the needs-you list is unchanged with nothing matching')
  await clearControl.click()
  await until('cleared', async () => JSON.stringify(await shown()) === JSON.stringify(everything))
  check(JSON.stringify(await expanded()) === JSON.stringify(foldsBefore) && (await storedFolds()) === foldsStored, `cleared, every project is back with the fold it had: ${JSON.stringify(await expanded())}`)
  check(
    (await fbox.inputValue()) === '' && (await sf.locator('.filter-type[aria-pressed="true"]').count()) === 0 && (await clearControl.count()) === 0 && (await fp.locator('.filter-none').count()) === 0,
    'the clear control empties the box and lets go every type',
  )

  // no drag while the filter is on, and a drag again once it is cleared.
  const dragCalm = async () => {
    const a = await treeRow('filter-one', 'calm').boundingBox()
    const b = await treeRow('filter-one', 'loud').boundingBox()
    await fp.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
    await fp.mouse.down()
    await fp.mouse.move(a.x + a.width / 2, b.y + b.height * 0.25, { steps: 8 })
    const during = await fp.evaluate(() => ({ reordering: !!document.querySelector('.sidebar.reordering'), dragging: document.querySelectorAll('.tree-children li.dragging').length }))
    await fp.mouse.up()
    return during
  }
  await toggle('design').click()
  await toggle('implementation').click()
  await until('all in filter-one', async () => JSON.stringify(await rowsIn('filter-one')) === '["quiet","loud","calm"]')
  const heldOn = await dragCalm()
  await fp.waitForTimeout(300)
  check(!heldOn.reordering && heldOn.dragging === 0 && (await orderOf(fOne.id)) === 'quiet,loud,calm', `no row is dragged while the filter is on: ${JSON.stringify(heldOn)}`)
  await clearControl.click()
  await until('cleared for the drag', async () => JSON.stringify(await shown()) === JSON.stringify(everything))
  const heldOff = await dragCalm()
  await until('calm moved', async () => (await orderOf(fOne.id)) === 'quiet,calm,loud')
  check(heldOff.dragging === 1, 'once cleared, a row is dragged again')

  // kept for the tab: a reload keeps it, a new tab starts with none, and a
  // pressed type the config no longer names is dropped.
  await fbox.fill('kestrel')
  await toggle('planning').click()
  await fp.evaluate(() => {
    const kept = JSON.parse(sessionStorage.getItem('mega.sidePanelFilter'))
    sessionStorage.setItem('mega.sidePanelFilter', JSON.stringify({ ...kept, types: [...kept.types, 'gone'] }))
  })
  await fp.reload()
  await fp.locator('.side-foot .stream-connected').waitFor()
  await until('the filter after a reload', async () => JSON.stringify(await shown()) === '["filter-two"]')
  check((await fbox.inputValue()) === 'kestrel' && (await toggle('planning').getAttribute('aria-pressed')) === 'true', 'a reload keeps what was typed and pressed')
  const keptTypes = await fp.evaluate(() => JSON.parse(sessionStorage.getItem('mega.sidePanelFilter')).types)
  check(JSON.stringify(keptTypes) === '["planning"]', `a pressed type the config no longer names is dropped once read: ${JSON.stringify(keptTypes)}`)
  const tab = await fp.context().newPage()
  await tab.goto(`${url}/`)
  await tab.locator('.side-foot .stream-connected').waitFor()
  await until('the second tab', async () => (await tab.locator('.projects .project-item').count()) === everything.length)
  check(
    (await tab.getByRole('textbox', { name: 'Filter the conversations' }).inputValue()) === '' && (await tab.locator('.side-filter .filter-type[aria-pressed="true"]').count()) === 0,
    'a second tab in the same browser starts with no filter',
  )
  await tab.close()

  // a waiting conversation the filter hides opens from the needs-you list,
  // stays open, and the panel does not scroll back for it once the filter is
  // cleared. the window is short, so its row would be out of view.
  await toggle('planning').click()
  await fbox.fill('kestrel')
  await fp.setViewportSize({ width: 1280, height: 420 })
  await fp.locator('.needs-you .tree-item', { hasText: 'harrier' }).click()
  await until('harrier open', async () => (await fp.locator('.conversation-head h1').textContent()) === 'harrier')
  check((await treeRow('filter-two', 'harrier').count()) === 0 && JSON.stringify(await rowsIn('filter-two')) === '["planning"]', 'opened from the needs-you list, harrier is open and has no row while the filter hides it')
  await fbox.fill('kestrel-r')
  await until('filter changed', async () => (await fbox.inputValue()) === 'kestrel-r')
  check((await fp.locator('.conversation-head h1').textContent()) === 'harrier', 'it stays open as the filter changes')
  const scroller = fp.locator('.project-scroll')
  await scroller.evaluate((e) => (e.scrollTop = 0))
  await clearControl.click()
  await until('harrier back in the tree', async () => (await treeRow('filter-two', 'harrier').count()) === 1)
  await fp.waitForTimeout(300)
  const reveal = await fp.evaluate(() => {
    const s = document.querySelector('.project-scroll')
    const r = document.querySelector('.project-scroll [aria-current="true"]')
    return { scrollTop: s.scrollTop, below: r.getBoundingClientRect().top >= s.getBoundingClientRect().bottom }
  })
  check(reveal.scrollTop === 0 && reveal.below, `cleared, the panel does not scroll back to the row the filter hid: ${JSON.stringify(reveal)}`)
  await fp.setViewportSize({ width: 1280, height: 900 })

  // the key: from the reply box, Escape, from the rail, and not in a dialog.
  await treeRow('filter-one', 'quiet').click()
  await until('quiet open', async () => fp.url().endsWith(`#/c/${quiet}`))
  await fbox.fill('kest')
  const reply = fp.getByRole('textbox', { name: 'Reply' })
  await reply.click()
  await reply.fill('a draft')
  await reply.press('Control+Backquote')
  await until('the box focused', async () => (await active()).label === 'Filter the conversations')
  const focused = await active()
  check(focused.start === 0 && focused.end === 4 && (await reply.inputValue()) === 'a draft', `Ctrl+\` from the reply box puts the cursor in the filter, what it holds selected, and types nothing: ${JSON.stringify(focused)}`)
  await fp.keyboard.press('Escape')
  await until('Escape', async () => (await fbox.inputValue()) === '')
  check((await active()).label !== 'Filter the conversations' && (await clearControl.count()) === 0 && JSON.stringify(await shown()) === JSON.stringify(everything), 'Escape in the box clears the filter and leaves the box')
  await reply.fill('')
  await fp.locator('.conversation-head h1').click()
  await fp.keyboard.press('Control+Quote')
  await fp.locator('nav.rail').waitFor()
  await fp.keyboard.press('Control+Backquote')
  await until('the panel open on the box', async () => (await fp.locator('nav.sidebar').count()) === 1 && (await active()).label === 'Filter the conversations')
  check(true, 'from the rail, Ctrl+` opens the side panel and puts the cursor in the filter')
  await fp.getByRole('button', { name: 'More', exact: true }).click()
  await fp.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  const fd = fp.locator('dialog[open]')
  await fd.waitFor()
  await fp.keyboard.press('Control+Backquote')
  await fp.waitForTimeout(200)
  const inDialog = await active()
  check(inDialog.inDialog && inDialog.label !== 'Filter the conversations' && (await fd.count()) === 1, `with a dialog open, Ctrl+\` does nothing: ${JSON.stringify(inDialog)}`)
  await fd.getByRole('button', { name: 'Close' }).click()

  // at the panel's narrowest, the box, the toggles and the clear control are
  // all in reach.
  const fHandle = fp.getByRole('separator', { name: 'Resize the side panel' })
  await fHandle.focus()
  for (let i = 0; i < 30; i++) await fHandle.press('ArrowLeft')
  await until('200px', async () => Math.round((await fp.locator('.side').boundingBox()).width) === 200)
  await fbox.fill('k')
  await clearControl.waitFor()
  const narrow = await fp.evaluate(() => {
    const side = document.querySelector('.side').getBoundingClientRect()
    const parts = [document.querySelector('.filter-field input'), document.querySelector('.filter-clear'), ...document.querySelectorAll('.filter-type')]
    return parts.map((e) => {
      const r = e.getBoundingClientRect()
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
      return { part: e.getAttribute('aria-label'), width: Math.round(r.width), inside: r.left >= side.left && r.right <= side.right, reached: e === hit || e.contains(hit) }
    })
  })
  check(narrow.every((p) => p.inside && p.reached && p.width > 0) && narrow.find((p) => p.part === 'Filter the conversations').width >= 80, `at 200px the box, its clear control and every toggle are in the panel and can be pressed: ${JSON.stringify(narrow)}`)
  await fp.locator('.side').screenshot({ path: `${t.dir}/shots/filter-200.png` })
  await clearControl.click()
  await until('cleared at 200px', async () => (await fbox.inputValue()) === '')
  await fp.close()
}

// project tags (project-tags): given on a project's page, and pressed in a
// control on the needs-you heading's line, they narrow the panel to the
// projects holding one, and the needs-you list to theirs, with a line for
// what waits elsewhere; the tab's count and mark stay whole, and its title
// leads with them. kept for the tab. four projects of their own, tag-both
// starred, with tune and memo waiting in them and the steps above's
// conversations waiting elsewhere.
{
  const tp = await t.page({ width: 1280, height: 900 })
  await tp.goto(`${url}/`)
  await tp.locator('.side-foot .stream-connected').waitFor()
  const control = (p = tp) => p.locator('.needs-you > .section-head .tags-control > button')
  const pop = (p = tp) => p.getByRole('dialog', { name: 'Tags' })
  const tagKey = (p = tp) => p.keyboard.press('Control+Shift+Backslash')
  const toggleTag = (name, p = tp) => pop(p).getByRole('button', { name, exact: true })
  const shownProjects = (p = tp) => p.locator('.projects .project-item .tree-label').allTextContents()
  const starredShown = (p = tp) => p.locator('.projects .starred-group .project-item .tree-label').allTextContents()
  const pRow = (name, p = tp) => p.locator('.projects .project-row', { has: p.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
  const needsNow = async (p = tp) => ({ head: await p.locator('.needs-you > .section-head > h2').textContent(), names: await p.locator('.needs-you > ul .tree-label').allTextContents() })
  const line = (p = tp) => p.locator('.needs-you .waiting-elsewhere')
  const nothingLine = (p = tp) => p.locator('.needs-you').getByText('nothing waiting.')
  const stored = (p = tp) => p.evaluate(() => JSON.parse(sessionStorage.getItem('mega.sidePanelTags') ?? 'null'))
  const focusInPop = (p = tp) => p.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-label="Tags"]'))
  const settle = (p = tp) => p.waitForTimeout(250)
  const openPop = async (p = tp) => {
    if ((await pop(p).count()) === 0) await control(p).click()
    await pop(p).waitFor()
  }
  const closePop = async (p = tp) => {
    if ((await pop(p).count()) === 1) await p.keyboard.press('Escape')
    await until('the tags closed', async () => (await pop(p).count()) === 0)
  }

  // before any project holds a tag: no control, and the key does nothing,
  // now or once one does.
  await until('the tree', async () => (await tp.locator('.projects .project-item').count()) > 0)
  check((await control().count()) === 0, 'while no project holds a tag, the needs-you heading has no tags control')
  await tagKey()
  await settle()
  check((await pop().count()) === 0, 'and Ctrl+| does nothing')

  const tMusic = await reg('tag-music')
  const tBoth = await reg('tag-both')
  const tHq = await reg('tag-hq')
  const tQuiet = await reg('tag-quiet')
  const tLaunch = async (p, name) => {
    const c = await t.launch(p.id, 'claude', 'echo\nhello', { name })
    await t.idle(c.id)
    await api('POST', `/api/conversations/${c.id}/read`, { seq: (await convOf(c.id)).last_seq })
    return c.id
  }
  const tune = await tLaunch(tMusic, 'tune')
  const drum = await tLaunch(tMusic, 'drum')
  await tLaunch(tMusic, 'bass')
  await tLaunch(tBoth, 'mix')
  const memo = await tLaunch(tHq, 'memo')
  await tLaunch(tQuiet, 'hush')
  await prompt(tune, 'ask')
  await prompt(memo, 'ask')
  await until('tune and memo waiting', async () => (await convOf(tune)).pending.length === 1 && (await convOf(memo)).pending.length === 1)
  await api('PATCH', `/api/projects/${tBoth.id}`, { starred: true })
  const tagIds = new Set([tMusic.id, tBoth.id, tHq.id, tQuiet.id])

  // the Tags field in the project page's settings, followed by a second
  // browser from the stream alone. the settings start closed on each page.
  const openSettings = async () => {
    const settings = tp.locator('.detail .disclosure.settings')
    await settings.waitFor({ state: 'attached' })
    if ((await settings.getAttribute('open')) === null) await settings.locator('> summary').click()
  }
  const watcher = await t.page({ width: 1280, height: 900 })
  await watcher.goto(`${url}/#/p/${tMusic.id}`)
  await watcher.locator('.side-foot .stream-connected').waitFor()
  const chips = (p) => p.locator('.tags-field .context-chip .working-context').allTextContents()
  const tagsOf = async (id) => (await workspace()).projects.find((p) => p.id === id).tags
  await tp.goto(`${url}/#/p/${tMusic.id}`)
  await openSettings()
  const field = tp.getByRole('textbox', { name: 'Tags' })
  await field.waitFor()
  check((await chips(tp)).length === 0 && (await tp.locator('.tags-field .held-context').count()) === 0, 'a project with no tags, among projects with none, has an empty Tags field and nothing offered')
  await field.fill('  music  ')
  await field.press('Enter')
  await until('music saved', async () => JSON.stringify(await tagsOf(tMusic.id)) === '["music"]')
  check((await field.inputValue()) === '', 'a tag typed with spaces around it is added by Enter, trimmed, saved at once with no Save, and the input emptied')
  await until('the watcher follows', async () => JSON.stringify(await chips(watcher)) === '["music"]')
  check(true, 'a second browser on the page shows the chip from the stream alone')
  await control().waitFor()
  await settle()
  check((await pop().count()) === 0, 'the control is there once a project holds a tag, and Ctrl+| pressed before it was left nothing waiting to open it')
  await field.fill('music')
  await field.press('Enter')
  await field.fill('extra')
  await field.press('Enter')
  await until('extra saved', async () => JSON.stringify(await tagsOf(tMusic.id)) === '["music","extra"]')
  await until('extra shown', async () => JSON.stringify(await chips(tp)) === '["music","extra"]')
  check(true, 'a tag typed twice is kept once, and another follows it in order')
  await tp.getByRole('button', { name: 'Take off extra' }).click()
  await until('extra taken off', async () => JSON.stringify(await tagsOf(tMusic.id)) === '["music"]')
  await until('the watcher drops it', async () => JSON.stringify(await chips(watcher)) === '["music"]')
  check(true, 'a tag taken off by its chip is saved at once, and the second browser follows')
  await tp.goto(`${url}/#/p/${tBoth.id}`)
  await openSettings()
  await tp.locator('.tags-field').waitFor()
  check(JSON.stringify(await tp.locator('.tags-field .held-context').allTextContents()) === '["music"]', 'another project is offered the tags other projects hold')
  await tp.locator('.tags-field .held-context', { hasText: /^music$/ }).click()
  await until('music on tag-both', async () => JSON.stringify(await tagsOf(tBoth.id)) === '["music"]')
  await until('music leaves the offered row', async () => (await tp.locator('.tags-field .held-context').count()) === 0)
  check(true, 'a tag added from an offered button is saved, and leaves the offered row')
  await field.fill('hq')
  await field.press('Enter')
  await until('hq on tag-both', async () => JSON.stringify(await tagsOf(tBoth.id)) === '["music","hq"]')
  await api('PATCH', `/api/projects/${tHq.id}`, { add_tags: ['hq'] })
  // two offered tags pressed one straight after the other, in one tick,
  // before the stream brings the first: each sends its own tag, so both land.
  await tp.goto(`${url}/#/p/${tQuiet.id}`)
  await openSettings()
  await until('two offered', async () => JSON.stringify(await tp.locator('.tags-field .held-context').allTextContents()) === '["hq","music"]')
  await tp.evaluate(() => document.querySelectorAll('.tags-field .held-context').forEach((b) => b.click()))
  await until('both on tag-quiet', async () => JSON.stringify(await tagsOf(tQuiet.id)) === '["hq","music"]')
  await until('both shown', async () => JSON.stringify(await chips(tp)) === '["hq","music"]')
  check(true, 'two offered tags pressed one straight after the other are both kept')
  await api('PATCH', `/api/projects/${tQuiet.id}`, { remove_tags: ['hq', 'music'], add_tags: ['quiet'] })
  await until('tag-quiet holds quiet', async () => JSON.stringify(await tagsOf(tQuiet.id)) === '["quiet"]')
  await tp.goto(`${url}/#/p/${tBoth.id}`)
  await openSettings()
  await field.waitFor()
  // a refused change, shown in the page's error line; the chips stay as
  // the project is.
  await tp.route('**/api/projects/*', (route) =>
    route.request().method() === 'PATCH' ? route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ code: 'invalid', message: 'refused for the check' }) }) : route.fallback(),
  )
  await field.fill('nope')
  await field.press('Enter')
  await until('the refusal shown', async () => (await tp.locator('.detail .error').count()) === 1)
  check((await tp.locator('.detail .error').textContent()).includes('refused for the check') && JSON.stringify(await chips(tp)) === '["music","hq"]', 'a refused change is said in the page’s error line, and the chips stay as the project is')
  await tp.unroute('**/api/projects/*')
  await watcher.close()

  // the control, closed: its glyph alone, titled with its key.
  await tp.goto(`${url}/#/c/${drum}`)
  const reply = tp.getByRole('textbox', { name: 'Reply' })
  await reply.waitFor()
  const before = { projects: await shownProjects(), needs: await needsNow() }
  const folds = () =>
    tp.locator('.projects .project-row').evaluateAll((rs) => Object.fromEntries(rs.map((r) => [r.querySelector('.project-item .tree-label').textContent, { open: r.querySelector('.fold').getAttribute('aria-expanded'), live: !r.querySelector('.fold').disabled }])))
  const foldsBefore = await folds()
  check(
    (await control().locator('.word').count()) === 0 && !(await control().getAttribute('class')).includes('pressed') && (await control().getAttribute('title')).includes('Ctrl+|'),
    `closed, with nothing pressed, the control is its glyph alone, not pressed, titled with its key: "${await control().getAttribute('title')}"`,
  )

  // Ctrl+|: from the page, again to close it, and from the reply box.
  await tp.locator('.conversation-head h1').click()
  await tagKey()
  await pop().waitFor()
  await until('focus in the tags', focusInPop)
  const offered = await pop().locator('.tag-toggle').allTextContents()
  check(JSON.stringify(offered) === '["hq","music","quiet"]' && (await tp.locator('dialog[open]').count()) === 0, `Ctrl+| from the page opens the tags and puts the cursor in them, listing every tag held, by name, as no modal dialog: ${JSON.stringify(offered)}`)
  await tagKey()
  await until('closed by the key', async () => (await pop().count()) === 0)
  check((await tp.evaluate(() => document.activeElement?.closest('.tags-control') !== null)), 'pressed again, it closes them and gives the cursor back to the control')
  await reply.click()
  await reply.fill('a draft')
  await tagKey()
  await pop().waitFor()
  await until('focus in the tags from the reply box', focusInPop)
  check((await reply.inputValue()) === 'a draft', 'from the reply box, Ctrl+| opens them too and types nothing into the draft')
  await closePop()
  await reply.fill('')

  // one tag pressed: only its projects, the starred group, each fold as it
  // was with its control live, and the needs-you list narrowed.
  await openPop()
  await toggleTag('music').click()
  await until('music pressed', async () => JSON.stringify(await shownProjects()) === '["tag-both","tag-music"]')
  check((await pop().count()) === 1 && (await toggleTag('music').getAttribute('aria-pressed')) === 'true', 'pressing a tag leaves the pop-out open, the tag pressed')
  check(JSON.stringify(await starredShown()) === '["tag-both"]', 'only the projects holding music show, the starred one in the starred group')
  const foldsNow = await folds()
  check(
    ['tag-both', 'tag-music'].every((n) => foldsNow[n].open === foldsBefore[n].open && foldsNow[n].live),
    `each fold is as it was, and its control live: ${JSON.stringify(foldsNow)}`,
  )
  // what waits, read live: inside the projects holding any of pressed, and
  // elsewhere.
  const waitingFor = async (pressed) => {
    const w = await workspace()
    const holders = new Set(w.projects.filter((p) => p.tags.some((tag) => pressed.includes(tag))).map((p) => p.id))
    const projectOf = new Map(w.conversations.map((c) => [c.id, c.project_id]))
    return { all: w.needs_you, inside: w.needs_you.filter((id) => holders.has(projectOf.get(id))), elsewhere: w.needs_you.filter((id) => !holders.has(projectOf.get(id))) }
  }
  const ws = await workspace()
  const names = new Map(ws.conversations.map((c) => [c.id, c.title]))
  const projectOf = new Map(ws.conversations.map((c) => [c.id, c.project_id]))
  must(ws.needs_you.includes(tune) && ws.needs_you.includes(memo) && ws.needs_you.some((id) => !tagIds.has(projectOf.get(id))), `tune and memo wait, and something waits outside the tag projects: ${ws.needs_you.length}`)
  const elsewhereMusic = (await waitingFor(['music'])).elsewhere
  await until('the list narrowed', async () => JSON.stringify(await needsNow()) === JSON.stringify({ head: 'Needs you (1)', names: ['tune'] }))
  check(true, 'the needs-you list shows only tune, waiting in a project holding music, and its heading counts it')
  check((await line().textContent()) === `${elsewhereMusic.length} more outside music` && (await line().getAttribute('aria-expanded')) === 'false', `one line says how many wait elsewhere: "${await line().textContent()}"`)
  const head = await control().evaluate((b) => ({ word: b.querySelector('.word')?.textContent ?? null, pressed: b.classList.contains('pressed'), title: b.getAttribute('title') }))
  check(head.word === 'music' && head.pressed && head.title === 'Pressed tags: music (Ctrl+|)', `closed, the control says the pressed tag, shows as pressed, and its title names it: ${JSON.stringify(head)}`)
  await pRow('tag-music').locator('.fold').click()
  await until('tag-music folded by its control', async () => (await pRow('tag-music').locator('.fold').getAttribute('aria-expanded')) === 'false')
  await pRow('tag-music').locator('.fold').click()
  await until('tag-music unfolded again', async () => (await pRow('tag-music').locator('.fold').getAttribute('aria-expanded')) === 'true')
  check(true, 'a fold control works while a tag is pressed')

  // two pressed: the projects holding either. the fold's press, outside the
  // pop-out, closed it.
  check((await pop().count()) === 0, 'a press outside the pop-out closes it, the tag still pressed')
  await openPop()
  await toggleTag('hq').click()
  await until('either', async () => JSON.stringify(await shownProjects()) === '["tag-both","tag-hq","tag-music"]')
  const either = await waitingFor(['music', 'hq'])
  check(JSON.stringify(await needsNow()) === JSON.stringify({ head: 'Needs you (2)', names: either.inside.map((id) => names.get(id)) }), 'two pressed: the projects holding either, and the waiting conversations in them, in the service’s order')
  const two = await control().evaluate((b) => ({ word: b.querySelector('.word')?.textContent, title: b.getAttribute('title') }))
  check(two.word === 'hq +1' && two.title === 'Pressed tags: hq, music (Ctrl+|)', `closed, it says the first and how many more, every pressed tag in its title: ${JSON.stringify(two)}`)
  check((await line().textContent()) === `${either.elsewhere.length} more outside hq +1`, `the line names them as the control does: "${await line().textContent()}"`)
  await toggleTag('hq').click()
  await closePop()

  // a row dragged within a project while a tag is pressed.
  const rowIn = (project, label) => pRow(project).locator('xpath=..').locator('.tree-children .tree-item', { has: tp.locator('.tree-label', { hasText: new RegExp(`^${label}$`) }) })
  await rowIn('tag-music', 'bass').scrollIntoViewIfNeeded()
  const a = await rowIn('tag-music', 'bass').boundingBox()
  const b = await rowIn('tag-music', 'tune').boundingBox()
  await tp.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await tp.mouse.down()
  await tp.mouse.move(a.x + a.width / 2, b.y + b.height * 0.25, { steps: 8 })
  await tp.mouse.up()
  await until('the drag landed', async () => (await orderOf(tMusic.id)) === 'bass,tune,drum' && JSON.stringify(await rowsOf('tag-music', tp)) === '["bass","tune","drum"]')
  check(true, 'a row dragged within a project while a tag is pressed moves as it always does')

  // the filter within the pressed tags: Escape leaves the tag, and the box
  // does not read tags.
  const fbox = tp.getByRole('textbox', { name: 'Filter the conversations' })
  await fbox.fill('mix')
  await until('mix', async () => JSON.stringify(await shownProjects()) === '["tag-both"]')
  check(true, 'the filter works within the projects the tag shows')
  await fbox.fill('memo')
  await until('memo hidden', async () => (await shownProjects()).length === 0)
  check((await tp.locator('.filter-none').count()) === 1, 'a conversation outside them is not found by the filter while the tag is pressed')
  // tag-both holds hq, and neither its name nor its conversation says it.
  await fbox.fill('hq')
  await until('hq typed', async () => (await shownProjects()).length === 0)
  check(true, 'a tag’s name typed in the box finds nothing by it: tag-both, which holds hq, is not shown')
  await fbox.press('Escape')
  await until('the filter cleared', async () => (await fbox.inputValue()) === '' && JSON.stringify(await shownProjects()) === '["tag-both","tag-music"]')
  check(JSON.stringify(await stored()) === '["music"]', 'Escape in the box clears the filter and leaves the tag pressed')

  // the tab: its title leads with the tag, its count and mark whole.
  const needsYouMark = 'data:image/svg+xml,' + encodeURIComponent(await (await fetch(`${url}/favicon-needs-you.svg`)).text())
  const tabNow = () => tp.evaluate(() => ({ title: document.title, icon: document.querySelector('link[rel="icon"]').getAttribute('href') }))
  await until('the tab title', async () => (await tabNow()).title.startsWith('music · '))
  const tab = await tabNow()
  check(tab.title === `music · (${(await waitingFor([])).all.length}) mega · side-check` && tab.icon === needsYouMark, `the tab's title leads with the pressed tag, its count is of everything waiting, and its mark is gold: "${tab.title}"`)

  // Ctrl+/ walks the list as shown: tune alone, and with the line open the
  // others after it.
  await tp.locator('.conversation-head h1').click()
  await tp.keyboard.press('Control+Slash')
  await until('tune by Ctrl+/', async () => tp.url().endsWith(`#/c/${tune}`))
  await tp.keyboard.press('Control+Slash')
  await settle()
  check(tp.url().endsWith(`#/c/${tune}`), 'Ctrl+/ walks only what the list shows: from tune, back to tune')
  await line().click()
  await until('the line open', async () => (await needsNow()).names.length === 1 + elsewhereMusic.length)
  check(
    JSON.stringify((await needsNow()).names) === JSON.stringify([tune, ...elsewhereMusic].map((id) => names.get(id))) && (await needsNow()).head === 'Needs you (1)' && (await line().getAttribute('aria-expanded')) === 'true',
    'pressing the line lists the conversations waiting elsewhere after the others, the heading still counting those inside',
  )
  await tp.keyboard.press('Control+Slash')
  await until('the next by Ctrl+/', async () => tp.url().endsWith(`#/c/${elsewhereMusic[0]}`))
  check(true, 'with the line open, Ctrl+/ walks on to the conversations waiting elsewhere')
  await until('its header', async () => (await tp.locator('.conversation-head h1').textContent()) === names.get(elsewhereMusic[0]))
  const hidden = await tp.evaluate(() => ({ head: document.querySelector('.conversation-head h1')?.textContent ?? null, row: document.querySelectorAll('.project-scroll [aria-current="true"]').length, scrollTop: document.querySelector('.project-scroll').scrollTop }))
  check(hidden.head === names.get(elsewhereMusic[0]) && hidden.row === 0 && hidden.scrollTop === 0, `a conversation in a project the tag hides opens, with no row in the tree and the panel not scrolled to look for it: ${JSON.stringify(hidden)}`)
  await line().click()
  await until('the line closed', async () => JSON.stringify((await needsNow()).names) === '["tune"]')
  check(tp.url().endsWith(`#/c/${elsewhereMusic[0]}`), 'pressing the line again hides them, and what is open stays open')

  // the rail: a ring for each starred project holding the tag, its count,
  // "+N" and its title; with the line open, everything, and no "+N". Ctrl+|
  // from it opens the panel first.
  await tp.keyboard.press('Control+Quote')
  const tRail = tp.locator('nav.rail')
  await tRail.waitFor()
  const railNow = () =>
    tRail.evaluate((r) => ({ marks: [...r.querySelectorAll('.rail-mark')].map((m) => m.getAttribute('aria-label').split(':')[0]), count: r.querySelector('.rail-count').textContent, more: r.querySelector('.rail-more')?.textContent ?? null, title: r.querySelector('.rail-count').getAttribute('title') }))
  const r1 = await railNow()
  const railOut = (await waitingFor(['music'])).elsewhere.length
  check(
    JSON.stringify(r1.marks) === '["tag-both"]' && r1.count === '1' && r1.more === `+${railOut}` && r1.title === `1 conversation needs you in music; ${railOut} more ${railOut === 1 ? 'waits' : 'wait'} outside. Open the next (Ctrl+/)`,
    `on the rail, a ring for each starred project holding music, the count of what waits in them, "+N" beneath it, and both numbers in its title: ${JSON.stringify(r1)}`,
  )
  await tagKey()
  await tp.locator('nav.sidebar').waitFor()
  await pop().waitFor()
  check(true, 'from the rail, Ctrl+| opens the side panel and the tags')
  await closePop()
  await line().click()
  await until('the line open again', async () => (await line().getAttribute('aria-expanded')) === 'true')
  await tp.keyboard.press('Control+Quote')
  await tRail.waitFor()
  const r2 = await railNow()
  check(r2.count === String((await waitingFor([])).all.length) && r2.more === null, `with the line open, the rail counts everything and shows no "+N": ${JSON.stringify(r2)}`)
  await tp.keyboard.press('Control+Quote')
  await tp.locator('nav.sidebar').waitFor()

  // a reload keeps the tag and closes the line.
  await tp.reload()
  await tp.locator('.side-foot .stream-connected').waitFor()
  await until('after the reload', async () => JSON.stringify(await shownProjects()) === '["tag-both","tag-music"]')
  check((await line().getAttribute('aria-expanded')) === 'false' && JSON.stringify((await needsNow()).names) === '["tune"]', 'a reload keeps the pressed tag and closes the line')

  // a second page starts with none, and each keeps its own.
  const tp2 = await t.page({ width: 1280, height: 900 })
  await tp2.goto(`${url}/`)
  await tp2.locator('.side-foot .stream-connected').waitFor()
  await control(tp2).waitFor()
  check((await control(tp2).locator('.word').count()) === 0 && (await shownProjects(tp2)).length > 4, 'a second page starts with no tag pressed, and the panel whole')
  await openPop(tp2)
  await toggleTag('quiet', tp2).click()
  await until('quiet pressed', async () => JSON.stringify(await shownProjects(tp2)) === '["tag-quiet"]')
  await closePop(tp2)
  // nothing waiting inside: the line alone, with no "nothing waiting.", the
  // tab's mark still gold.
  const quietNeeds = await needsNow(tp2)
  check(
    quietNeeds.head === 'Needs you' && quietNeeds.names.length === 0 && (await nothingLine(tp2).count()) === 0 && (await line(tp2).textContent()) === `${(await waitingFor([])).all.length} more outside quiet`,
    `with nothing waiting inside, the line stands alone and "nothing waiting." is not shown: ${JSON.stringify(quietNeeds)}`,
  )
  await until('the second tab title', async () => (await tp2.title()).startsWith('quiet · '))
  const tab2 = await tp2.evaluate(() => ({ title: document.title, icon: document.querySelector('link[rel="icon"]').getAttribute('href') }))
  check(tab2.title === `quiet · (${(await waitingFor([])).all.length}) mega · side-check` && tab2.icon === needsYouMark, `the tab's mark is gold with something waiting only elsewhere, and its count whole: "${tab2.title}"`)
  await tp.reload()
  await tp2.reload()
  await tp2.locator('.side-foot .stream-connected').waitFor()
  await until('each kept its own', async () => JSON.stringify(await shownProjects()) === '["tag-both","tag-music"]' && JSON.stringify(await shownProjects(tp2)) === '["tag-quiet"]')
  check(true, 'two pages keep their own pressed tags across a reload')

  // a pressed tag taken off its last project from another browser: dropped,
  // and the panel whole.
  await api('PATCH', `/api/projects/${tQuiet.id}`, { remove_tags: ['quiet'] })
  await until('quiet dropped', async () => JSON.stringify(await stored(tp2)) === '[]')
  check((await shownProjects(tp2)).length > 4 && (await control(tp2).locator('.word').count()) === 0 && (await line(tp2).count()) === 0, 'a pressed tag no project holds any more is dropped, and the panel is whole')
  await tp2.close()

  // nothing in a dialog.
  await tp.goto(`${url}/#/c/${drum}`)
  await reply.waitFor()
  await tp.getByRole('button', { name: 'More', exact: true }).click()
  await tp.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
  const dlg = tp.locator('dialog[open]')
  await dlg.waitFor()
  await tagKey()
  await settle()
  check((await pop().count()) === 0 && (await dlg.count()) === 1, 'with a dialog open, Ctrl+| does nothing')
  await dlg.getByRole('button', { name: 'Close' }).click()

  // at 200px, with one tag pressed and with two: the heading and the control
  // on one line, the glyph and the "+1" whole, the name given way; the
  // pop-out inside the window; and the line.
  const tHandle = tp.getByRole('separator', { name: 'Resize the side panel' })
  await tHandle.focus()
  for (let i = 0; i < 30; i++) await tHandle.press('ArrowLeft')
  await until('200px', async () => Math.round((await tp.locator('.side').boundingBox()).width) === 200)
  const firstLine = () =>
    tp.evaluate(() => {
      const side = document.querySelector('.side').getBoundingClientRect()
      const h2 = document.querySelector('.needs-you > .section-head > h2').getBoundingClientRect()
      const button = document.querySelector('.tags-control > button')
      const bb = button.getBoundingClientRect()
      const glyph = button.querySelector('svg').getBoundingClientRect()
      const name = button.querySelector('.pressed-name')
      const more = button.querySelector('.pressed-more')
      const lh = parseFloat(getComputedStyle(document.querySelector('.needs-you > .section-head > h2')).lineHeight)
      const ln = document.querySelector('.needs-you .waiting-elsewhere')?.getBoundingClientRect()
      return {
        heading: document.querySelector('.needs-you > .section-head > h2').textContent,
        word: button.querySelector('.word').textContent,
        headingOneLine: Math.round(h2.height) <= Math.ceil(lh),
        oneLine: Math.abs(h2.top + h2.height / 2 - (bb.top + bb.height / 2)) < 4,
        inside: bb.right <= side.right + 0.5,
        glyph: glyph.width > 0 && glyph.right <= bb.right,
        more: more ? more.scrollWidth <= more.clientWidth + 0.5 && more.getBoundingClientRect().right <= bb.right : null,
        name: { shown: Math.round(name.clientWidth), needs: name.scrollWidth },
        line: ln ? ln.right <= side.right + 0.5 && ln.width > 0 : null,
      }
    })
  const one = await firstLine()
  await tp.screenshot({ path: `${t.dir}/shots/tags-200-one.png`, clip: { x: 0, y: 0, width: 220, height: 120 } })
  check(
    one.headingOneLine && one.oneLine && one.inside && one.glyph && one.line && one.name.shown >= one.name.needs,
    `at 200px with one short tag pressed, the heading and the control share one line inside the panel, the glyph and the name whole, and the line inside it: ${JSON.stringify(one)}`,
  )
  await openPop()
  await toggleTag('hq').click()
  await closePop()
  const twoAt = await firstLine()
  check(twoAt.headingOneLine && twoAt.oneLine && twoAt.inside && twoAt.glyph && twoAt.more && twoAt.line, `with two, the heading and the control share one line, the glyph and the "+1" whole: ${JSON.stringify(twoAt)}`)
  // a first tag too long for the room: its name gives way, and nothing else.
  await api('PATCH', `/api/projects/${tHq.id}`, { add_tags: ['a-very-long-tag-name'] })
  await openPop()
  await toggleTag('a-very-long-tag-name').click()
  await toggleTag('hq').click()
  await closePop()
  const longAt = await firstLine()
  check(
    longAt.word === 'a-very-long-tag-name +1' && longAt.headingOneLine && longAt.oneLine && longAt.inside && longAt.glyph && longAt.more && longAt.line && longAt.name.shown < longAt.name.needs,
    `with a long first tag, its name shortens with an ellipsis, and the heading, the glyph and the "+1" are whole: ${JSON.stringify(longAt)}`,
  )
  await openPop()
  const popBox = await pop().boundingBox()
  check(popBox.x >= 0 && popBox.y >= 0 && popBox.x + popBox.width <= 1280 && popBox.y + popBox.height <= 900, `the pop-out opens inside the window: ${JSON.stringify(popBox)}`)
  await tp.screenshot({ path: `${t.dir}/shots/tags-200.png`, clip: { x: 0, y: 0, width: 320, height: 420 } })
  await closePop()

  // nothing waiting anywhere: "nothing waiting." and no line.
  await until('nothing waiting at all', async () => {
    const w = await workspace()
    for (const id of w.needs_you) {
      const c = await convOf(id)
      if (c.pending.length > 0) await api('POST', `/api/conversations/${id}/answer`, { request_id: c.pending[0].id, decision: 'deny' })
      else if (!c.turn_active) await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
    }
    return (await workspace()).needs_you.length === 0
  }, 60000)
  await until('the list empty', async () => (await nothingLine().count()) === 1)
  check((await line().count()) === 0, 'with nothing waiting anywhere, "nothing waiting." shows, and no line')
  await tp.close()
}

// with no name in the config, the machine's hostname, up to its first dot.
// it is compared, never printed, and nothing from here on is saved.
await t.stop()
writeFileSync(t.config, readFileSync(t.config, 'utf8').replace(/^name: .*\n/m, ''))
await t.start()
await page.reload()
const host = hostname().split('.')[0]
const defaultAbout = (await api('GET', '/api/version')).body
await until('the default name', async () => (await page.locator('.side-foot .mega-name').count()) === 1 || (await rail.count()) === 1)
if ((await rail.count()) === 1) await page.getByRole('button', { name: /^Expand the side panel/ }).click()
await until('the footer name', async () => (await page.locator('.side-foot .mega-name').count()) === 1)
check(defaultAbout.name === host && defaultAbout.name_from === 'hostname', 'by default, the service is called by the machine’s hostname (not printed here)')
check(JSON.stringify(await rowsOf('order')) === '["third","second","first"]' && (await orderOf(ordered.id)) === 'third,second,first' && (await orderOf(otherOrdered.id)) === 'one-a,one-b', "after a restart, the moved project shows its order as it was moved, not the order it was made in, and the other keeps its own")
check((await page.title()).endsWith(`mega · ${host}`), 'the tab title carries the hostname')
check((await page.locator('.side-foot .mega-name').textContent()) === host, 'and so does the footer')
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await rail.waitFor()
check(((await rail.locator('.rail-version').getAttribute('title')) ?? '').startsWith(`mega ${host}, `), 'and the rail’s title')
await rail.locator('.rail-version').click()
await page.locator('dialog[open]').waitFor()
check(((await page.locator('dialog[open] dd[data-name]').textContent()) ?? '').includes('The machine’s hostname'), 'and the version panel, saying it is the hostname')
await page.locator('dialog[open]').getByRole('button', { name: 'Close' }).click()

await t.done()
