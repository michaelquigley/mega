// browser check: the conversation switcher on the rail, against the fakes.
//
//   make checks SUITE=switcher
//
// what it checks: a ring pressed on the rail opens a pop-out beside it, its
// heading the project's name, a link to the project's page, over the
// project's active conversations as the unfolded tree shows them with no
// filter: those with no working context, then each context's under its
// heading with the Guide, those at rest too, and the tree's left-off arrows. the
// selected conversation is highlighted, and every row's highlight has 10px
// from either inside edge, scrolling too. the panel stays collapsed and the
// selection and a draft stay as they were until a row is pressed; a row
// pressed closes the pop-out and opens its conversation, one the expanded
// panel's filter hides included. a conversation on two contexts has a row
// under each, opening the same conversation. another ring pressed switches
// projects in one press; the same ring, Escape, the close button and a press
// outside each close it, and Escape gives the focus back to the ring. the
// keys reach it and move through its rows, and a row opened by them puts
// the cursor in its reply box, as opening a conversation does. output that
// arrives behind it is not read while it is open: closed, the read is
// posted; left for another conversation, the one left keeps it unread. an empty project's pop-out has
// its link and says so. the ring of the project the page is in has the
// selection's fill, with an active conversation of it open or its own page,
// never an archived one, and so has a ring whose pop-out is open, so two are filled
// while another project's is open. a long list on a short window scrolls under the
// heading. New conversation, the glyph beside Close, there in an empty
// project's pop-out too, closes it and opens the launch dialog for that
// project, named under its heading, with the panel still collapsed: Cancel
// leaves the conversation and its draft, a launch opens the new
// conversation, and a project whose checkout is missing holds it disabled
// with the reason its page gives.
//
// what it saves, for an eye to judge, in shots/:
//   switcher-{light,dark}.png        a project of five, beside the rail
//   switcher-busy-{light,dark}.png   a busier project
//   switcher-empty-{light,dark}.png  a project with none
//   switcher-launch-{light,dark}.png the launch dialog opened from it
//   switcher-rail-{light,dark}.png   the rail alone, the open one's ring filled
//   switcher-short.png               the busier one on a short window
import { renameSync } from 'node:fs'
import { ringPlaced, ringPlaces, roomOK, rowRoom, suite } from './lib/mega.mjs'

const t = await suite('switcher', { types: ['design', 'planning', 'implementation', 'review'] })
const { url, check, until, api, convOf } = t

const D = 'design'
const P = 'planning'
const I = 'implementation'
const R = 'review'
const rand = () => Math.random().toString(16).slice(2, 6)
const reg = async (name) => {
  const p = await t.register(name, t.checkout(`${name}-${rand()}`))
  await api('PATCH', `/api/projects/${p.id}`, { starred: true })
  return p
}
const grimoire = await reg('grimoire')
const mega = await reg('mega')
const quiet = await reg('quiet')
const ranger = await reg('ranger')

const launch = async (p, name, types, working_contexts, prompt = 'echo\nhello') => (await t.launch(p.id, 'claude', prompt, { name, types, working_contexts })).id
const readOf = async (id) => {
  const c = await convOf(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
}

// mega, a project of five: one with no context, a working context of two,
// one on two contexts, and one at rest.
const mTriage = await launch(mega, 'triage', [D, P], [])
const mBuild = await launch(mega, 'rail switcher', [I], ['rail-switcher'], 'tool 600000')
const mPlan = await launch(mega, 'switcher plan', [D, P], ['rail-switcher', 'polish'])
const mReview = await launch(mega, 'terminus pass', [I, R], ['polish'], 'ask')
const mSpike = await launch(mega, 'old spike', [I], [])
// ranger, busier: twelve across three contexts and none, a background job,
// an error, one at rest and a row of glyphs alone.
const rNotes = await launch(ranger, 'field notes', [D], [])
const rCards = await launch(ranger, 'card schema', [D, P], ['cards'], 'tool 600000')
await launch(ranger, 'card import', [I], ['cards'], 'background 1 600000')
const rLint = await launch(ranger, '', [I], ['cards'])
const rStudy = await launch(ranger, 'study protocol', [D, P, I], ['study', 'cards'], 'ask')
const rExport = await launch(ranger, 'export to the grimoire', [I], ['study'])
const rCrash = await launch(ranger, 'crash on resume', [I], ['study'], 'die\nbye')
const rSync = await launch(ranger, 'sync design', [D], ['sync'])
const rSyncImpl = await launch(ranger, 'sync implementation with a name long enough to be cut short', [I], ['sync'], 'tool 600000')
const rSyncTest = await launch(ranger, 'sync tests', [I, R], ['sync'])
const rOld = await launch(ranger, 'old benchmark', [I], ['sync'])
const rTodo = await launch(ranger, 'todo sweep', [P], [])
// grimoire, two.
const gWrite = await launch(grimoire, 'voice guide', [D], [])
await launch(grimoire, 'steward pass', [I], [], 'tool 600000')

for (const id of [mTriage, mPlan, mSpike, rNotes, rLint, rExport, rSync, rSyncTest, rOld, rTodo, gWrite]) await t.idle(id)
// read: triage and the lint row idle with their harness running, the rest
// at rest once released; the plan, sync design and the notes left unread.
for (const id of [mTriage, mSpike, rLint, rExport, rSyncTest, rOld, rTodo, gWrite]) await readOf(id)
for (const id of [mSpike, rOld, rTodo]) await api('POST', `/api/conversations/${id}/release`)
await until(
  'each state',
  async () => {
    const [b, pl, rv, sp, cr, st] = await Promise.all([mBuild, mPlan, mReview, mSpike, rCrash, rStudy].map(convOf))
    return b.attention === 'running' && pl.attention === 'unread' && rv.attention === 'request' && sp.state === 'none' && cr.attention === 'error' && st.attention === 'request'
  },
  60000,
)

// the projects whose rings have the selection's fill, a hover's wash not
// counted, and those marked as where the page is.
const railMarks = (rail) =>
  rail.evaluate((r) => {
    const probe = document.createElement('span')
    probe.style.background = 'var(--selected)'
    r.append(probe)
    const fill = getComputedStyle(probe).backgroundColor
    probe.remove()
    const marks = [...r.querySelectorAll('.rail-mark')]
    const names = (held) => marks.filter(held).map((m) => m.getAttribute('aria-label').split(':')[0]).join()
    return { filled: names((m) => getComputedStyle(m).backgroundColor === fill), current: names((m) => m.getAttribute('aria-current') === 'true') }
  })
const collapsed = () => localStorage.setItem('mega.panelCollapsed', 'true')
const shots = `${t.dir}/shots`

for (const scheme of ['light', 'dark']) {
  const p = await t.page({ colorScheme: scheme, width: 1280, height: 800, init: collapsed })
  await p.goto(`${url}/#/c/${mBuild}`)
  const rail = p.locator('nav.rail')
  const ring = (name) => rail.locator(`.rail-mark[aria-label^="${name}:"]`)
  const popOut = p.getByRole('dialog')
  await ring('mega').waitFor()
  await p.locator('.conversation-head h1').waitFor()
  const clip = async () => {
    const box = await popOut.boundingBox()
    return { x: 0, y: 0, width: Math.ceil(box.x + box.width + 16), height: Math.max(360, Math.ceil(box.y + box.height + 16)) }
  }

  const closed = await railMarks(rail)
  check(closed.filled === 'mega' && closed.current === 'mega', `${scheme}: the open conversation's project has the only filled ring: ${JSON.stringify(closed)}`)
  const pair = await ringPlaces(ring('grimoire'))
  check(pair.length === 2 && ringPlaced(pair), `${scheme}: two segments are left and right, the first on the left: ${JSON.stringify(pair)}`)
  await rail.screenshot({ path: `${shots}/switcher-rail-${scheme}.png` })

  await ring('mega').click()
  await popOut.waitFor()
  await p.waitForTimeout(200)
  const own = await railMarks(rail)
  check(own.filled === 'mega' && own.current === 'mega', `${scheme}: its own pop-out open changes nothing on the rail: ${JSON.stringify(own)}`)
  // every row's highlight, the selected one's shown, has 10px either side.
  const rooms = await Promise.all((await popOut.locator('.ring-rows .tree-item').all()).map(rowRoom))
  check(rooms.length > 0 && rooms.every(roomOK) && (await popOut.locator('.ring-rows .tree-item[aria-current="true"]').count()) === 1, `${scheme}: each row's highlight has 10px either side, the selected one's shown: ${JSON.stringify(rooms)}`)
  await p.screenshot({ path: `${shots}/switcher-${scheme}.png`, clip: await clip() })
  await ring('ranger').click()
  await popOut.getByRole('link', { name: 'ranger' }).waitFor()
  await p.waitForTimeout(200)
  const both = await railMarks(rail)
  check(both.filled === 'mega,ranger' && both.current === 'mega', `${scheme}: another project's pop-out open fills its ring too, the open conversation's still filled: ${JSON.stringify(both)}`)
  await p.screenshot({ path: `${shots}/switcher-busy-${scheme}.png`, clip: await clip() })
  await ring('quiet').click()
  await popOut.getByRole('link', { name: 'quiet' }).waitFor()
  await p.waitForTimeout(200)
  // New conversation, its glyph alone, between the heading and Close, on
  // the heading's line.
  const head = await popOut.locator('.pop-out-head').evaluate((h) => {
    const [title, glyph, close] = h.children
    const mid = (e) => e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2
    return {
      order: [...h.children].map((e) => e.tagName === 'H2' ? 'heading' : e.getAttribute('aria-label')).join(),
      glyph: glyph.querySelector('svg') !== null && glyph.textContent.trim() === '' && glyph.title === 'New conversation',
      level: Math.abs(mid(title) - mid(glyph)) <= 1 && Math.abs(mid(glyph) - mid(close)) <= 1,
      right: close.getBoundingClientRect().left - glyph.getBoundingClientRect().right,
    }
  })
  check(head.order === 'heading,New conversation,Close conversations in quiet' && head.glyph && head.level && head.right >= 0, `${scheme}: New conversation is a glyph alone, between the heading and Close, on its line: ${JSON.stringify(head)}`)
  await p.screenshot({ path: `${shots}/switcher-empty-${scheme}.png`, clip: await clip() })
  await popOut.getByRole('button', { name: 'New conversation' }).click()
  const launching = p.locator('dialog[open]')
  await launching.getByRole('button', { name: 'Launch', exact: true }).waitFor()
  check((await launching.locator('.launch-destination').innerText()) === 'quiet', `${scheme}: the launch dialog names the project under its heading`)
  await launching.screenshot({ path: `${shots}/switcher-launch-${scheme}.png` })
  await p.keyboard.press('Escape')
  await launching.waitFor({ state: 'detached' })
  await p.close()
}

// the grouping the pop-out should show, worked out here from mega’s state
// read: those with no working context, then each context in the order the
// project's conversations first name it, with those that hold it.
const groupsOf = async (project) => {
  const active = (await t.readState()).conversations.filter((c) => c.project_id === project.id && !c.archived_at)
  const headings = []
  for (const c of active) for (const context of c.working_contexts) if (!headings.includes(context)) headings.push(context)
  return [[null, active.filter((c) => c.working_contexts.length === 0).map((c) => c.id)], ...headings.map((h) => [h, active.filter((c) => c.working_contexts.includes(h)).map((c) => c.id)])].filter(
    ([, ids]) => ids.length > 0,
  )
}

const page = await t.page({ width: 1280, height: 800, init: collapsed })
await page.goto(`${url}/#/c/${mBuild}`)
const rail = page.locator('nav.rail')
const ring = (name) => rail.locator(`.rail-mark[aria-label^="${name}:"]`)
const popOut = page.locator('.ring-pop-out [role="dialog"]')
const shown = async () => (await popOut.count()) === 1
const rowsOf = (id) => popOut.locator(`[data-conversation="${id}"] .tree-item`)
const shownGroups = () =>
  popOut.locator('.ring-rows').evaluate((rows) => {
    const out = []
    const unheaded = rows.querySelector(':scope > .tree-children')
    if (unheaded) out.push([null, [...unheaded.children].map((li) => li.dataset.conversation)])
    for (const li of rows.querySelectorAll(':scope > .tree-contexts > li')) {
      out.push([li.querySelector('.context-heading').textContent, [...li.querySelectorAll('.tree-children > li')].map((row) => row.dataset.conversation)])
    }
    return out
  })
const box = page.getByRole('textbox', { name: 'Reply' })
await box.waitFor()
await box.fill('half a thought')
const intact = async () => page.url().endsWith(`#/c/${mBuild}`) && (await box.inputValue()) === 'half a thought' && (await rail.count()) === 1

// hover does nothing; a press opens the pop-out beside the ring, its
// heading level with it, and leaves the selection, the draft and the rail.
await ring('ranger').hover()
await page.waitForTimeout(300)
check(!(await shown()), 'hovering a ring opens nothing')
await ring('ranger').click()
await popOut.waitFor()
const named = await popOut.getAttribute('aria-label')
check(named === 'Conversations in ranger' && (await ring('ranger').getAttribute('aria-expanded')) === 'true' && (await intact()), `a ring pressed opens its pop-out, "${named}", and leaves the selection, the draft and the collapsed panel`)
const ringBox = await ring('ranger').boundingBox()
const headBox = await popOut.locator('.pop-out-head').boundingBox()
const railBox = await rail.boundingBox()
const panelBox = await popOut.boundingBox()
check(
  Math.abs(ringBox.y + ringBox.height / 2 - (headBox.y + headBox.height / 2)) <= 1 && panelBox.x >= railBox.x + railBox.width,
  `it opens beside the rail, its heading level with the ring: ring middle ${ringBox.y + ringBox.height / 2}, heading middle ${headBox.y + headBox.height / 2}`,
)
check((await ring('ranger').getAttribute('title')) === (await ring('ranger').getAttribute('aria-label')) && (await ring('ranger').getAttribute('aria-label')).startsWith('ranger: '), "the ring keeps its title and accessible name")
const want = await groupsOf(ranger)
const got = await shownGroups()
check(JSON.stringify(got) === JSON.stringify(want), `its rows are the tree's, unfolded and unfiltered, those at rest included: ${JSON.stringify(got.map(([h, ids]) => [h, ids.length]))}`)
const atRest = async (id) => (await convOf(id)).state === 'none' && (await rowsOf(id).count()) === 1 && (await rowsOf(id).locator('.mark.mark-idle:not(.mark-live)').count()) === 1
check((await atRest(rOld)) && (await atRest(rTodo)), 'each conversation at rest has its row, marked idle with no harness running')
check((await popOut.locator('.tree-contexts .tree-children').first().evaluate((ul) => getComputedStyle(ul, '::before').width)) === '1px', 'the Guide is drawn beside a context’s rows')
check((await rowsOf(rLint).getAttribute('title')) === 'implementation', 'a row of glyphs alone says its types in its title')
const link = popOut.getByRole('link', { name: 'ranger' })
check((await link.getAttribute('href')) === `#/p/${ranger.id}`, 'the heading is the project’s name, a link to its page')

// a press outside closes it, and nothing else has moved.
await page.locator('.conversation-head h1').click()
await until('closed by a press outside', async () => !(await shown()))
check((await intact()) && (await ring('ranger').getAttribute('aria-expanded')) === 'false', 'a press outside closes it, the selection, the draft and the collapsed panel as they were')

// the same ring, the close button and Escape close it, and another ring
// switches in one press.
await ring('ranger').click()
await popOut.waitFor()
await ring('ranger').click()
await until('closed by its ring', async () => !(await shown()))
check(await intact(), 'the same ring pressed again closes it')
await ring('ranger').click()
await popOut.getByRole('button', { name: 'Close conversations in ranger' }).click()
await until('closed by its button', async () => !(await shown()))
check(await intact(), 'its close button closes it')
await ring('ranger').click()
await popOut.waitFor()
await page.keyboard.press('Escape')
await until('closed by Escape', async () => !(await shown()))
check((await ring('ranger').evaluate((r) => r === document.activeElement)) && (await intact()), 'Escape closes it and gives the focus back to the ring')
await ring('ranger').click()
await popOut.waitFor()
await ring('mega').click()
await until('mega open', async () => (await popOut.getAttribute('aria-label').catch(() => null)) === 'Conversations in mega')
check((await popOut.count()) === 1 && (await ring('ranger').getAttribute('aria-expanded')) === 'false' && (await intact()), 'another ring pressed switches to its project in one press, one pop-out open')

// the current conversation is highlighted; a conversation on two contexts
// has a row under each, and either opens it.
check((await rowsOf(mBuild).getAttribute('aria-current')) === 'true' && (await rowsOf(mBuild).getAttribute('class')).includes('selected'), 'the current conversation is highlighted')
check(JSON.stringify(await shownGroups()) === JSON.stringify(await groupsOf(mega)), 'mega’s rows are its tree’s')
const shared = rowsOf(mPlan)
check((await shared.count()) === 2, 'a conversation on two contexts has a row under each')
// The plan was launched after the build but before the review, so it
// carries the arrow under rail-switcher alone. The spike came after triage.
const under = (heading, id) => popOut.getByRole('list', { name: heading, exact: true }).locator(`[data-conversation="${id}"] .tree-item`)
const marked = (row, group) =>
  row.getByRole('img', { name: new RegExp(`^Of the conversations ${group}, you last instructed this one, at `) }).isVisible()
check(
  (await popOut.locator('.last-instructed').count()) === 3 &&
    (await marked(rowsOf(mSpike), 'in mega with no working context')) &&
    (await marked(under('rail-switcher', mPlan), 'on rail-switcher in mega')) &&
    (await under('polish', mPlan).isVisible()) &&
    (await under('polish', mPlan).locator('.last-instructed').count()) === 0 &&
    (await marked(under('polish', mReview), 'on polish in mega')),
  'the unheaded pair and each context have their own arrow, the plan marked only under rail-switcher',
)
await shared.nth(1).click()
await until('the shared conversation from its second row', async () => page.url().endsWith(`#/c/${mPlan}`) && !(await shown()))
check((await rail.count()) === 1, 'a row pressed closes the pop-out and opens its conversation, the panel left collapsed')
await page.goto(`${url}/#/c/${mBuild}`)
await ring('mega').click()
await shared.first().click()
await until('the shared conversation from its first row', async () => page.url().endsWith(`#/c/${mPlan}`) && !(await shown()))
check(true, 'and its other row opens the same conversation')

// the heading opens the project's page.
await ring('mega').click()
await popOut.getByRole('link', { name: 'mega' }).click()
await until("mega's page", async () => page.url().endsWith(`#/p/${mega.id}`) && !(await shown()))
check((await rail.count()) === 1 && (await page.locator('.project-page h1').textContent()) === 'mega', 'the heading opens the project’s page and leaves the panel collapsed')
const onPage = await railMarks(rail)
check(onPage.filled === 'mega' && onPage.current === 'mega', `a project's own page fills its ring, with no conversation open: ${JSON.stringify(onPage)}`)
await page.goto(`${url}/#/p/${quiet.id}`)
await until("quiet's page", async () => (await page.locator('.project-page h1').textContent()) === 'quiet')
const onQuiet = await railMarks(rail)
check(onQuiet.filled === 'quiet' && onQuiet.current === 'quiet', `and the fill follows to another's, an idle dot's included: ${JSON.stringify(onQuiet)}`)
await ring('quiet').focus()
await page.keyboard.press('Tab')
await page.keyboard.press('Shift+Tab')
check((await ring('quiet').evaluate((r) => r.matches(':focus-visible'))) && (await railMarks(rail)).filled === 'quiet', 'the fill holds with the keys on the ring')
await page.goto(`${url}/#/w`)
await until('no project open', async () => (await page.locator('.project-page').count()) === 0 && (await page.locator('.conversation-head').count()) === 0)
await page.locator('main, .main').first().hover()
const nowhere = await railMarks(rail)
check(nowhere.filled === '' && nowhere.current === '', `with neither a conversation nor a project's page open, no ring is filled: ${JSON.stringify(nowhere)}`)
await page.goto(`${url}/#/p/${mega.id}`)
await until("mega's page again", async () => (await page.locator('.project-page h1').textContent()) === 'mega')

// an empty project has its link, and says so.
await ring('quiet').click()
await popOut.waitFor()
check((await popOut.locator('.ring-none').textContent()) === 'No active conversations' && (await popOut.getByRole('link', { name: 'quiet' }).count()) === 1, 'an empty project’s pop-out has its link and says “No active conversations”')
await page.keyboard.press('Escape')

// the keys: Enter on a ring opens it, Tab reaches the link, the close
// button and the rows, one stop, at the current conversation; the arrows
// move between rows, and Enter opens one, the cursor in its reply box.
await page.goto(`${url}/#/c/${rCards}`)
await page.locator('.conversation-head h1').waitFor()
await ring('ranger').focus()
await page.keyboard.press('Enter')
await popOut.waitFor()
await until('the focus in the pop-out', () => popOut.evaluate((p) => p === document.activeElement))
const focused = () => page.evaluate(() => document.activeElement?.closest('[data-conversation]')?.dataset.conversation ?? document.activeElement?.textContent ?? null)
await page.keyboard.press('Tab')
check((await focused()) === 'ranger', 'Tab reaches the heading’s link first')
await page.keyboard.press('Tab')
check((await page.evaluate(() => document.activeElement?.getAttribute('aria-label'))) === 'New conversation', 'then New conversation')
await page.keyboard.press('Tab')
await page.keyboard.press('Tab')
check((await focused()) === rCards, 'then, past the close button, the rows, at the current conversation')
await page.keyboard.press('ArrowDown')
const next = (await groupsOf(ranger)).flatMap(([, ids]) => ids)
check((await focused()) === next[next.indexOf(rCards) + 1], 'Down moves to the next row')
await page.keyboard.press('End')
check((await focused()) === next.at(-1), 'End moves to the last row')
const stops = await popOut.locator('.tree-item').evaluateAll((rows) => rows.filter((row) => row.tabIndex === 0).length)
check(stops === 1, `the rows are one stop for Tab: ${stops}`)
await page.keyboard.press('Enter')
await until('the last row opened', async () => page.url().endsWith(`#/c/${next.at(-1)}`) && !(await shown()))
await until('the cursor in its reply box', () => page.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Reply'))
check(true, 'Enter on a row opens it, as opening a conversation does, with the cursor in its reply box')

// the filter, in the expanded panel, hides a conversation; the pop-out
// still offers it, and opens it with the panel collapsed.
await page.getByRole('button', { name: /^Expand the side panel/ }).click()
const filterBox = page.getByRole('textbox', { name: 'Filter the conversations' })
await filterBox.fill('sync')
await until('the filter on', async () => (await page.locator(`.projects [data-conversation="${rTodo}"]`).count()) === 0)
await page.getByRole('button', { name: /^Collapse the side panel/ }).click()
await ring('ranger').click()
await rowsOf(rTodo).waitFor()
check(await marked(rowsOf(rTodo), 'in ranger with no working context'), 'a row hidden by the tree filter keeps its arrow in the pop-out')
await rowsOf(rTodo).click()
await until('the hidden conversation opened', async () => page.url().endsWith(`#/c/${rTodo}`) && !(await shown()))
check((await rail.count()) === 1, 'a conversation the expanded panel’s filter hides opens from the pop-out, the panel left collapsed')

// output that arrives behind a pop-out is not read while it is open. closed
// with the conversation still open and following its newest output, the
// read held is posted; left for another conversation by a row, the
// conversation left keeps it unread, though the pop-out closes before the
// page hears the new address.
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  if (r.status !== 202) throw new Error(`prompting: ${r.status} ${JSON.stringify(r.body)}`)
}
const unreadBehind = async (text) => {
  await prompt(mTriage, `echo\n${text}`)
  await page.locator('.events').getByText(text, { exact: true }).waitFor()
  await t.idle(mTriage)
  await page.waitForTimeout(1500)
  const c = await convOf(mTriage)
  return c.attention === 'unread' && c.read_seq < c.last_seq
}
await page.goto(`${url}/#/c/${mTriage}`)
await until('triage read', async () => (await convOf(mTriage)).attention === 'idle')
await ring('ranger').click()
await popOut.waitFor()
check(await unreadBehind('held behind the pop-out'), 'output that arrives behind an open pop-out is not read while it is open')
await page.keyboard.press('Escape')
await until('read once closed', async () => {
  const c = await convOf(mTriage)
  return c.attention === 'idle' && c.read_seq === c.last_seq
})
check(page.url().endsWith(`#/c/${mTriage}`), 'closed with the conversation still open, the read it held is posted')
await ring('grimoire').click()
await popOut.waitFor()
check(await unreadBehind('never seen behind the pop-out'), 'and again, held while a pop-out is open')
await rowsOf(gWrite).click()
await until('voice guide opened', async () => page.url().endsWith(`#/c/${gWrite}`) && (await page.locator('.conversation-head h1').textContent()).includes('voice guide'))
await page.waitForTimeout(1500)
const left = await convOf(mTriage)
check(left.attention === 'unread' && left.read_seq < left.last_seq, `left for another conversation by a row, the conversation left keeps its output unread: ${left.attention}, read ${left.read_seq} of ${left.last_seq}`)

// New conversation in a pop-out opens the launch dialog for its project
// with the panel collapsed; Cancel leaves the conversation and its draft.
const launching = page.locator('dialog[open]')
const reading = page.url()
await box.fill('a draft kept across the launch dialog')
const kept = async () => page.url() === reading && (await box.inputValue()) === 'a draft kept across the launch dialog' && (await rail.count()) === 1
await ring('mega').click()
await popOut.getByRole('button', { name: 'New conversation' }).click()
await launching.waitFor()
const opened = { popOut: await shown(), heading: await launching.locator('h2').textContent(), destination: await launching.locator('.launch-destination').innerText(), kept: await kept() }
check(!opened.popOut && opened.heading === 'New conversation' && opened.destination === 'mega' && opened.kept, `New conversation closes the pop-out and opens the launch dialog for its project, named under the heading, the panel collapsed: ${JSON.stringify(opened)}`)
await until('the cursor in the opening prompt', () => page.evaluate(() => document.activeElement?.tagName === 'TEXTAREA' && document.activeElement.closest('dialog') !== null))
await launching.getByRole('button', { name: 'Cancel' }).click()
await launching.waitFor({ state: 'detached' })
check(await kept(), 'Cancel leaves the conversation and its draft as they were, the panel collapsed')

// an empty project's pop-out has it too, and a launch opens the new
// conversation there, the panel still collapsed.
await ring('quiet').click()
await popOut.locator('.ring-none').waitFor()
await popOut.getByRole('button', { name: 'New conversation' }).click()
await launching.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nstarted from the rail')
await launching.getByRole('button', { name: 'Launch', exact: true }).click()
await until('the new conversation open', async () => page.url() !== reading && /#\/c\//.test(page.url()) && (await launching.count()) === 0)
const started = await convOf(page.url().split('/').at(-1))
check(started.project_id === quiet.id && (await rail.count()) === 1, 'a launch from an empty project’s pop-out opens the new conversation in that project, the panel collapsed')
await page.goto(reading)
await box.waitFor()
check((await box.inputValue()) === 'a draft kept across the launch dialog', 'and the draft left behind is kept')
await box.fill('')

// a project whose checkout is missing holds New conversation disabled, with
// the reason its page gives.
renameSync(quiet.checkout, `${quiet.checkout}-away`)
await page.reload()
await ring('quiet').click()
const held = popOut.locator('.pop-out-head button:not([aria-label^="Close"])')
await until('the missing checkout seen', async () => (await held.getAttribute('aria-label')).startsWith('The checkout is missing'))
const heldFor = await held.getAttribute('aria-label')
check((await held.isDisabled()) && (await held.getAttribute('title')) === heldFor, `a missing checkout holds it disabled, its reason as its name: "${heldFor}"`)
await page.keyboard.press('Escape')
await page.goto(`${url}/#/p/${quiet.id}`)
await page.locator('.project-page').waitFor()
check((await page.locator(`.project-actions button[aria-label="${heldFor}"]:disabled`).count()) === 2, 'the same reason as the project page’s New conversation and Adopt')
renameSync(`${quiet.checkout}-away`, quiet.checkout)
await page.close()

const sp = await t.page({ width: 1280, height: 420, init: collapsed })
await sp.goto(`${url}/#/c/${rCards}`)
await sp.locator('nav.rail .rail-mark[aria-label^="ranger:"]').click()
const short = sp.locator('.ring-pop-out [role="dialog"]')
await short.waitFor()
await sp.waitForTimeout(200)
await sp.screenshot({ path: `${t.dir}/shots/switcher-short.png` })
// a long list on a short window: the pop-out stays inside the window, and
// its rows scroll under the heading, the last reachable.
const list = short.locator('.ring-rows')
const shortBox = await short.boundingBox()
check(shortBox.y >= 0 && shortBox.y + shortBox.height <= 420 && (await list.evaluate((l) => l.scrollHeight > l.clientHeight)), `on a short window the pop-out stays inside it and its rows scroll: ${JSON.stringify(shortBox)}`)
const shortRooms = await Promise.all((await short.locator('.ring-rows .tree-item').all()).map(rowRoom))
check(shortRooms.every((r) => roomOK(r) && r.scrolls), `scrolling, each row still has 10px either side, inside what scrolls, its scroll bar at the edge: ${JSON.stringify(shortRooms[0])}`)
const headTop = (await short.locator('.pop-out-head').boundingBox()).y
await short.locator('.tree-item').last().scrollIntoViewIfNeeded()
const lastRow = await short.locator('.tree-item').last().boundingBox()
const listBox = await list.boundingBox()
check(
  (await list.evaluate((l) => l.scrollTop > 0)) && (await short.locator('.pop-out-head').boundingBox()).y === headTop && lastRow.y + lastRow.height <= listBox.y + listBox.height + 1,
  'the last row scrolls into view with the heading in place',
)
await sp.close()

// an archived conversation is outside the side panel and the rail, so one
// open fills no ring.
const ap = await t.page({ width: 1280, height: 800, init: collapsed })
const archived = await api('POST', `/api/conversations/${rOld}/archive`)
if (archived.status !== 204) throw new Error(`archiving: ${archived.status} ${JSON.stringify(archived.body)}`)
await ap.goto(`${url}/#/c/${rOld}`)
await ap.locator('.archived-bar').waitFor()
const onArchived = await railMarks(ap.locator('nav.rail'))
check(onArchived.filled === '' && onArchived.current === '', `an archived conversation open fills no ring: ${JSON.stringify(onArchived)}`)
await ap.close()

await t.done()
