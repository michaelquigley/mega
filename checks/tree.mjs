// browser check: the side panel's tree, project, working context and
// conversation, and what a conversation is called, against the fakes.
//
//   make checks SUITE=tree
//
// what it checks: under a project, the conversations with no working context
// first, then a heading for each context, in the order the project's
// conversations first name them, with those that hold it beneath, all in the
// project's order; a conversation on two contexts under both headings, its
// mark and its selection in each, and the first of them brought into view; a
// row with types and a name, with types alone, its title saying them, and
// with neither, saying its harness; a heading that is no control; a drag
// within a heading's list moving the conversation in its project, with the
// headings following the order it leaves, and none across lists; the filter,
// a kept conversation under the headings whose names hold a word typed, or
// under all of its own where none does; two unnamed conversations waiting on
// one context, told apart by their glyphs in the needs-you list, where a
// project's name gives way before the title, and the row's own title says it;
// a type's letter in a thin box; every row 24px; the tree at 200px; and the keys: the tree and the needs-you list each
// one stop for Tab, the arrow keys, Home and End moving over the rows and
// never a heading, moving opening nothing, and Enter and Space opening. and
// where the operator left off within working contexts: an arrow for each
// heading's group and for the conversations with none, a conversation on two
// contexts leading in both and then in one, none on a group of one or an
// untouched group, each titled with its group and when, and a filter hiding
// an arrow without passing it on. and the combined glyphs: design with
// planning one brain and all three one Godzilla, in any order, named by every
// type in them; any other set, a type of the operator's own among them, a
// glyph each; the filter's toggles and the dialog's still each type alone, a
// pressed type matching whatever the glyph, and a type added in the dialog
// turning the brain into Godzilla. the Guide is the project suite's. what a
// conversation is called in its header and on its project's page, and the
// dialogs' contexts, are the side suite's.
//
// what it saves, for an eye to judge, in shots/:
//   tree-{light,dark}-{280,200}.png   the side panel, at each width
//   tree-filter-{light,dark}.png      the filter, by a working context
//   tree-keys-{light,dark}.png        the keys on a row that is not selected
//   tree-controls-{light,dark}-{280,200}.png  a type and a tag pressed, and
//                                     the pointer over Register
//   tree-tags-{light,dark}.png        the tags open
//   tree-rail-{light,dark}.png        the rail
//   tree-empty-{light,dark}.png       no project yet
//   tree-left-off.png                 a project's arrows, one per group
import { suite } from './lib/mega.mjs'

const t = await suite('tree', { types: ['design', 'planning', 'implementation', 'review'] })
const { url, check, must, until, api, convOf, workspace } = t

const dense = 'a-denser-side-panel'
const once = 'a-stale-page-says-so-once'
const editor = 'structured-editor'

// the panel with no project yet, where Register says its name in a word.
for (const colorScheme of ['light', 'dark']) {
  const p = await t.page({ width: 1100, height: 420, colorScheme, scale: 2 })
  await p.goto(`${url}/`)
  await p.getByText('no projects yet.').waitFor()
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-empty-${colorScheme}.png` })
  await p.close()
}

const mega = await t.register('mega', t.checkout('mega'))
const ranger = await t.register('ranger', t.checkout('ranger'))
const grimoire = await t.register('grimoire', t.checkout('grimoire'))
for (const p of [mega, ranger]) await api('PATCH', `/api/projects/${p.id}`, { starred: true })
const tagged = await api('PATCH', `/api/projects/${mega.id}`, { add_tags: ['tools'] })
must(tagged.status === 200, `mega tagged: ${tagged.status} ${JSON.stringify(tagged.body)}`)

const launch = async (p, name, types, working_contexts, prompt = 'echo\nhello') =>
  (await t.launch(p.id, 'claude', prompt, { name, types, working_contexts })).id
// in this order, so the project's order is not the tree's: the headings are
// first named by the second and third, and two with no context come after.
const notes = await launch(mega, 'roadmap notes', [], [])
const designer = await launch(mega, '', ['design', 'planning'], [dense, once])
const stage = await launch(mega, 'stage-3', ['implementation'], [dense])
const look = await launch(mega, 'look', ['review'], [])
const impl = await launch(mega, '', ['implementation'], [once])
const bare = await launch(mega, '', [], [once])
const wordless = await launch(mega, '', ['design'], [])
const rDesign = await launch(ranger, '', ['design', 'planning'], [editor])
const rImpl = await launch(ranger, '', ['implementation'], [editor])
const rStage = await launch(ranger, 'stage-3', ['implementation'], [editor], 'background 2 600000')
const steward = await launch(grimoire, 'steward', [], [])
const all = [notes, designer, stage, look, impl, bare, wordless, rDesign, rImpl, rStage, steward]
for (const id of all) await t.idle(id)
for (const id of all) if (id !== impl) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
for (const id of [notes, bare, steward, look]) await api('POST', `/api/conversations/${id}/release`)
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  must(r.status === 202, `prompting ${id}: ${r.status}`)
}
await prompt(rDesign, 'ask')
await prompt(rImpl, 'ask')
await prompt(stage, 'tool 600000')
await until('the states', async () => {
  const [a, b, c, d] = await Promise.all([rDesign, rImpl, stage, impl].map(convOf))
  return a.attention === 'request' && b.attention === 'request' && c.attention === 'running' && d.attention === 'unread'
})

const open = async (p, path = '/') => {
  await p.goto(`${url}${path}`)
  await p.locator('.side-foot .stream-connected').waitFor()
}
const widen = async (p, px) => {
  const handle = p.getByRole('separator', { name: 'Resize the side panel' })
  await handle.focus()
  const width = async () => Math.round((await p.locator('.side').boundingBox()).width)
  for (let i = 0; i < 40 && (await width()) !== px; i++) await handle.press((await width()) > px ? 'ArrowLeft' : 'ArrowRight')
  await until(`${px}px`, async () => (await width()) === px)
  await handle.evaluate((e) => e.blur())
}
// the tree of one project, as drawn: the rows under no heading, then each
// heading with its rows, a row as its conversation's id.
const treeOf = (p, name) =>
  p.evaluate((project) => {
    const item = [...document.querySelectorAll('.projects .project-row')].find((r) => r.querySelector('.tree-label').textContent === project).parentElement
    const ids = (list) => (list ? [...list.querySelectorAll(':scope > li')].map((li) => li.dataset.conversation) : [])
    return [
      [null, ids(item.querySelector(':scope > .tree-children'))],
      ...[...item.querySelectorAll(':scope > .tree-contexts > li')].map((li) => [li.querySelector('.context-heading').textContent, ids(li.querySelector('.tree-children'))]),
    ]
  }, name)
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const rowsOf = (p, id) => p.locator(`.tree-children [data-conversation="${id}"] .tree-item`)
const rowUnder = (p, context, id) => p.locator(`.tree-children[aria-label="${context}"] [data-conversation="${id}"] .tree-item`)

// the pictures, first, so they can be looked at before the rest is trusted.
for (const colorScheme of ['light', 'dark']) {
  const p = await t.page({ width: 1100, height: 860, colorScheme, scale: 2 })
  // the working mark held as its infinity, wherever its turn is.
  await p.emulateMedia({ reducedMotion: 'reduce' })
  await open(p, `/#/c/${designer}`)
  await until('the tree drawn', async () => (await rowsOf(p, designer).count()) === 2)
  for (const px of [280, 200]) {
    await widen(p, px)
    await p.mouse.move(900, 400)
    await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-${colorScheme}-${px}.png` })
  }
  await widen(p, 280)
  // where the keys are, on a row that is not the selected one.
  await rowsOf(p, impl).focus()
  await p.keyboard.press('ArrowUp')
  await p.keyboard.press('ArrowDown')
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-keys-${colorScheme}.png` })
  await rowsOf(p, impl).evaluate((e) => e.blur())
  // the controls: a type and a tag pressed, the pointer over Register.
  await p.locator('.side-filter').getByRole('button', { name: 'implementation', exact: true }).click()
  await p.locator('.tags-control > button').click()
  await p.getByRole('dialog', { name: 'Tags' }).getByRole('button', { name: 'tools', exact: true }).click()
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-tags-${colorScheme}.png` })
  await p.keyboard.press('Escape')
  await p.getByRole('button', { name: 'Register a project' }).hover()
  for (const px of [280, 200]) {
    await widen(p, px)
    await p.getByRole('button', { name: 'Register a project' }).hover()
    await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-controls-${colorScheme}-${px}.png` })
  }
  await widen(p, 280)
  await p.evaluate(() => sessionStorage.clear())
  await p.reload()
  await p.locator('.side-foot .stream-connected').waitFor()
  await p.getByRole('button', { name: /^Collapse the side panel/ }).click()
  await p.mouse.move(900, 400)
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-rail-${colorScheme}.png` })
  await p.getByRole('button', { name: /^Expand the side panel/ }).click()
  await p.getByRole('textbox', { name: 'Filter the conversations' }).fill('denser')
  await until('filtered', async () => (await p.locator('.projects .project-row').count()) === 1)
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/tree-filter-${colorScheme}.png` })
  await p.close()
}
check(true, 'the tree saved in both palettes, at 280px and 200px')

const page = await t.page({ width: 1280, height: 900 })
await open(page, `/#/p/${mega.id}`)
await until('the tree', async () => (await rowsOf(page, designer).count()) === 2)

// the order.
const expected = [
  [null, [notes, look, wordless]],
  [dense, [designer, stage]],
  [once, [designer, impl, bare]],
]
check(same(await treeOf(page, 'mega'), expected), `under a project, its conversations with no working context, then each context in the order first named, with those that hold it: ${JSON.stringify(await treeOf(page, 'mega'))}`)

// a row's one line: types then a name, types alone, and neither.
const facts = (loc) =>
  loc.evaluate((r) => ({
    parts: [...r.children].map((e) => e.className.split(' ')[0]),
    types: [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')),
    name: r.querySelector('.tree-label')?.textContent ?? null,
    title: r.getAttribute('title'),
    height: Math.round(r.getBoundingClientRect().height),
  }))
const named = await facts(rowsOf(page, look))
const typed = await facts(rowsOf(page, wordless))
const plain = await facts(rowsOf(page, bare))
check(same(named.parts.slice(0, 3), ['mark', 'types', 'tree-label']) && named.name === 'look' && same(named.types, ['review']), `a row with a type and a name is its mark, its type and its name: ${JSON.stringify(named)}`)
check(typed.name === null && same(typed.types, ['design']) && typed.title === 'design', `a row with types alone has no words, and its title says them: ${JSON.stringify(typed)}`)
check(plain.name === 'claude session' && plain.types.length === 0, `a row with neither says its harness: ${JSON.stringify(plain)}`)
const heights = await page.locator('.sidebar').evaluate((panel) => {
  const of = (sel) => [...new Set([...panel.querySelectorAll(sel)].map((e) => e.getBoundingClientRect().height))]
  return { conversations: of('.tree-children .tree-item'), projects: of('.project-row'), waiting: of('.needs-you .tree-item'), headings: of('.context-heading') }
})
check(
  same([heights.conversations, heights.projects, heights.waiting], [[24], [24], [24]]) && heights.headings.every((h) => h <= 24),
  `every row is 24px, whatever it holds, and a heading is no taller: ${JSON.stringify(heights)}`,
)

// a type with no glyph is its letter in a thin box, about a glyph's size, in
// the filter's toggle and on a row.
const letters = await page.locator('.side-filter .type-letter, .tree-children .type-letter').evaluateAll((es) =>
  es.map((e) => {
    const style = getComputedStyle(e)
    const box = e.getBoundingClientRect()
    return { letter: e.textContent, on: e.closest('.side-filter') ? 'toggle' : 'row', border: `${style.borderTopWidth} ${style.borderTopStyle}`, own: style.borderTopColor === style.color, width: box.width, height: box.height }
  }),
)
check(
  same(letters.map((l) => l.on), ['toggle', 'row']) && letters.every((l) => l.letter === 'r' && l.border === '1px solid' && l.own && l.width === 13 && l.height === 13),
  `a type with no glyph is its letter in a thin box, in the filter and on a row: ${JSON.stringify(letters)}`,
)

// one conversation under two headings, selected in both, its mark in both.
await rowUnder(page, once, designer).click()
await until('the designer open', async () => page.url().endsWith(`#/c/${designer}`))
await until('selected in both', async () => (await page.locator('.tree-children [aria-current="true"]').count()) === 2)
const marks = await rowsOf(page, designer).locator('.mark').evaluateAll((ms) => ms.map((m) => m.className))
check(marks.length === 2 && marks[0] === marks[1], `a conversation on two contexts is a row under each, selected in both, with its mark in both: ${JSON.stringify(marks)}`)

// a heading is no control: nothing to press or focus, and a click on one
// moves nothing.
const headingText = page.locator('.context-heading', { hasText: once })
const beforePress = [page.url(), JSON.stringify(await treeOf(page, 'mega'))]
await headingText.click()
const asControl = await headingText.evaluate((e) => ({ tag: e.tagName, inButton: e.closest('button, a') !== null, tabIndex: e.tabIndex, role: e.getAttribute('role') }))
check(
  asControl.tag === 'DIV' && !asControl.inButton && asControl.tabIndex === -1 && asControl.role === null && same([page.url(), JSON.stringify(await treeOf(page, 'mega'))], beforePress),
  `a heading is no control, and a press on one does nothing: ${JSON.stringify(asControl)}`,
)

// the first of a selected conversation's rows is the one brought into view:
// in a short window, opened on a link, its first is shown and its second is
// below.
await page.setViewportSize({ width: 1280, height: 420 })
await open(page, '/#/')
await open(page, `/#/c/${designer}`)
await page.reload()
await page.locator('.side-foot .stream-connected').waitFor()
await until('its rows', async () => (await page.locator('.project-scroll [aria-current="true"]').count()) === 2)
const seen = () =>
  page.evaluate(() => {
    const region = document.querySelector('.project-scroll').getBoundingClientRect()
    return [...document.querySelectorAll('.project-scroll [aria-current="true"]')].map((r) => {
      const box = r.getBoundingClientRect()
      return box.top >= region.top - 1 && box.bottom <= region.bottom + 1
    })
  })
await until('the first in view', async () => (await seen())[0] === true)
check(same(await seen(), [true, false]), `the panel brings the first of its rows into view: ${JSON.stringify(await seen())}`)
await page.setViewportSize({ width: 1280, height: 900 })

// the filter: a kept conversation shows under the headings whose names hold
// a word typed, and under all of its own where none does, as when it is kept
// for its name, a type or its project.
const box = page.getByRole('textbox', { name: 'Filter the conversations' })
const naming = { types: ['design', 'planning'], working_contexts: [dense, once] }
must((await api('PATCH', `/api/conversations/${designer}`, { name: 'lead', ...naming })).status === 200, 'the designer named')
const filtered = async (text, want, what) => {
  await box.fill(text)
  await until(`filtered by "${text}"`, async () => same(await treeOf(page, 'mega'), want)).catch(() => undefined)
  check(same(await treeOf(page, 'mega'), want), `${what}: ${JSON.stringify(await treeOf(page, 'mega'))}`)
}
const designerUnderBoth = [
  [null, []],
  [dense, [designer]],
  [once, [designer]],
]
await filtered('denser', [[null, []], [dense, [designer, stage]]], 'a conversation on two contexts, found by the first, shows under that alone')
await filtered('STALE', [[null, []], [once, [designer, impl, bare]]], 'found by the second, in another case, under that alone')
await filtered('lead', designerUnderBoth, 'found by its name, under both')
await filtered('planning', designerUnderBoth, 'found by a type, under both')
await filtered('denser lead', [[null, []], [dense, [designer]]], 'found by a context and its name together, under that context alone')
await filtered('mega', expected, 'found by its project, every conversation under all its headings')
await box.fill('')
const toggle = page.locator('.side-filter').getByRole('button', { name: 'planning', exact: true })
await toggle.click()
await filtered('', designerUnderBoth, 'found by a type pressed, with nothing typed, under both')
await filtered('denser', [[null, []], [dense, [designer]]], 'and with a context typed as well, under that alone')
await page.getByRole('button', { name: 'Clear the filter' }).click()
must((await api('PATCH', `/api/conversations/${designer}`, { name: '', ...naming })).status === 200, 'the designer unnamed again')
await until('unfiltered', async () => same(await treeOf(page, 'mega'), expected) && (await rowsOf(page, designer).first().locator('.tree-label').count()) === 0)

// two unnamed conversations waiting on one context are told apart by their
// glyphs, and at 200px the project's name gives way before the title, the
// row's own title saying it.
const needs = () =>
  page.locator('.needs-you > ul .tree-item').evaluateAll((rows) =>
    rows.map((r) => {
      const label = r.querySelector('.tree-label')
      const project = r.querySelector('.waiting-project')
      return {
        title: label.textContent,
        said: r.getAttribute('title'),
        types: [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')).join(),
        shown: Math.round(label.getBoundingClientRect().width),
        cut: label.scrollWidth > label.clientWidth,
        project: project.textContent,
        projectShown: Math.round(project.getBoundingClientRect().width),
        projectCut: project.scrollWidth > project.clientWidth,
      }
    }),
  )
const waiting = (await needs()).filter((r) => r.title === editor).map((r) => r.types)
check(same(waiting, ['design and planning', 'implementation']), `two unnamed conversations waiting on one context are told apart by their glyphs, design with planning one glyph: ${JSON.stringify(waiting)}`)
await widen(page, 200)
const narrow = await needs()
check(
  narrow.length === 3 && narrow.every((r) => r.shown >= 60 && (!r.cut || r.projectShown === 0) && r.said === `${r.title}, in ${r.project}`),
  `at 200px a waiting row's title gives way only once its project's name has, and the row's own title says both: ${JSON.stringify(narrow)}`,
)

// the tree at 200px: nothing is pushed out of the panel, and what is cut is
// cut with an ellipsis.
const inside = await page.locator('.project-scroll').evaluate((scroll) => {
  const side = document.querySelector('.side').getBoundingClientRect()
  return {
    sideways: scroll.scrollWidth > scroll.clientWidth,
    out: [...scroll.querySelectorAll('.context-heading, .tree-children .tree-item > *')].filter((e) => e.getBoundingClientRect().right > side.right || e.getBoundingClientRect().width === 0).map((e) => e.className),
    headings: [...scroll.querySelectorAll('.context-heading')].every((h) => h.title === h.textContent && getComputedStyle(h).textOverflow === 'ellipsis'),
  }
})
check(!inside.sideways && inside.out.length === 0 && inside.headings, `at 200px every row and heading is inside the panel, a heading's title saying it whole: ${JSON.stringify(inside)}`)
await widen(page, 280)
const wide = await needs()
check(wide.some((r) => !r.cut && !r.projectCut), `at 280px a row with room shows both whole: ${JSON.stringify(wide)}`)

// the keys. a project's page is open, so no reply box takes the cursor.
await page.evaluate((id) => {
  location.hash = `#/p/${id}`
}, mega.id)
await until("mega's page", async () => (await page.locator('.project-row.selected .tree-label').textContent()) === 'mega')
const reads = []
page.on('request', (r) => {
  if (r.method() === 'POST' && r.url().endsWith('/read')) reads.push(r.url())
})
// where the focus is: which region, and which row of it, by its project's
// name, or its heading and its conversation's id; null off any row.
const at = () =>
  page.evaluate(() => {
    const e = document.activeElement
    const region = e.closest('.project-scroll') ? 'tree' : e.closest('.needs-you > ul') ? 'needs' : null
    if (!region) return { region, row: null }
    if (!e.classList.contains('tree-item')) return { region, row: `not a row: ${e.className}` }
    if (region === 'needs') return { region, row: [...document.querySelectorAll('.needs-you > ul .tree-item')].indexOf(e) }
    const li = e.closest('[data-conversation]')
    return { region, row: li ? `${li.parentElement.getAttribute('aria-label') ?? ''}/${li.dataset.conversation}` : e.querySelector('.tree-label').textContent }
  })
const key = async (k) => {
  await page.keyboard.press(k)
  return (await at()).row
}
// every stop Tab makes from the panel's head to its edge.
await page.locator('.tags-control > button').focus()
const stops = []
for (let i = 0; i < 40; i++) {
  await page.keyboard.press('Tab')
  if (await page.evaluate(() => document.activeElement.classList.contains('side-handle'))) break
  stops.push(await at())
}
check(
  same(stops.filter((s) => s.region !== null), [{ region: 'needs', row: 0 }, { region: 'tree', row: 'mega' }]),
  `Tab reaches the needs-you list once and the tree once, at the selected row: ${JSON.stringify(stops)}`,
)
// Down from the first row to the last and no further, a heading never a
// stop; Up the other way; Home and End.
const rowsInView = [
  'mega',
  ...[notes, look, wordless].map((id) => `/${id}`),
  ...[designer, stage].map((id) => `${dense}/${id}`),
  ...[designer, impl, bare].map((id) => `${once}/${id}`),
  'ranger',
  ...[rDesign, rImpl, rStage].map((id) => `${editor}/${id}`),
  'grimoire',
]
const before = page.url()
await page.locator('.project-item', { hasText: 'mega' }).focus()
const walked = ['mega']
for (let i = 0; i < rowsInView.length; i++) walked.push(await key('ArrowDown'))
check(same(walked, [...rowsInView, 'grimoire']), `Down goes over every row in view, across three projects, no heading a stop, and stays on the last: ${JSON.stringify(walked)}`)
const back = []
for (let i = 0; i < rowsInView.length; i++) back.push(await key('ArrowUp'))
check(same(back, [...rowsInView.slice(0, -1).reverse(), 'mega']), `and Up the same way back: ${JSON.stringify(back)}`)
check((await key('End')) === 'grimoire' && (await key('Home')) === 'mega', 'End goes to the last row and Home to the first')
// Right and Left.
check((await key('ArrowRight')) === `/${notes}`, 'Right on an unfolded project goes to its first conversation')
check((await key('ArrowRight')) === `/${notes}`, 'and on a conversation goes nowhere')
for (let i = 0; i < 7; i++) await key('ArrowDown')
check((await at()).row === `${once}/${bare}` && (await key('ArrowLeft')) === 'mega', 'Left on a conversation under a heading goes to its project')
const foldOf = (name) => page.locator('.project-row', { hasText: name }).locator('.fold').getAttribute('aria-expanded')
check((await key('ArrowLeft')) === 'mega' && (await foldOf('mega')) === 'false' && (await key('ArrowDown')) === 'ranger', 'Left on an unfolded project folds it, the focus staying, and Down goes past what it hides')
check((await key('ArrowUp')) === 'mega' && (await key('ArrowLeft')) === 'mega' && (await foldOf('mega')) === 'false', 'Left on a folded project does nothing')
check((await key('ArrowRight')) === 'mega' && (await foldOf('mega')) === 'true', 'and Right unfolds it')
check((await key('Alt+ArrowDown')) === 'mega' && (await key('Shift+End')) === 'mega', 'with a modifier held the keys are not the tree’s')
// Tab leaves the tree from wherever the keys are, and so does Shift+Tab.
await key('ArrowDown')
await page.keyboard.press('Tab')
const out = await at()
await page.keyboard.press('Shift+Tab')
const returned = await at()
check(out.region === null && same(returned, { region: 'tree', row: 'mega' }), `Tab leaves the tree from any row, and comes back to the selected one: ${JSON.stringify([out, returned])}`)
// while the filter is on it decides what shows, so Left folds nothing.
await box.fill('denser')
await until('filtered', async () => same(await treeOf(page, 'mega'), [[null, []], [dense, [designer, stage]]]))
await page.locator('.project-item', { hasText: 'mega' }).focus()
check((await key('ArrowLeft')) === 'mega' && (await key('ArrowDown')) === `${dense}/${designer}` && (await key('End')) === `${dense}/${stage}`, 'under the filter the keys go over what it shows, and Left folds nothing')
await box.fill('')
await until('unfiltered', async () => same(await treeOf(page, 'mega'), expected))
// the needs-you list, the same way.
await page.locator('.needs-you > ul .tree-item').first().focus()
const listed = [await key('ArrowDown'), await key('ArrowDown'), await key('ArrowDown'), await key('ArrowUp'), await key('Home'), await key('End'), await key('ArrowLeft'), await key('ArrowRight')]
check(same(listed, [1, 2, 2, 1, 0, 2, 2, 2]), `the needs-you list takes Up and Down, Home and End, and nothing of Left and Right: ${JSON.stringify(listed)}`)
check(page.url() === before && reads.length === 0 && (await convOf(impl)).attention === 'unread', `moving opened nothing and posted no read: ${JSON.stringify(reads)}`)
// Enter opens the row, which acknowledges it, and the reply box, which takes
// the cursor, gets no line of its own; Space opens one too.
await rowUnder(page, once, impl).focus()
await page.keyboard.press('Enter')
await until('the implementer open', async () => page.url().endsWith(`#/c/${impl}`) && reads.length > 0)
await until('read', async () => (await convOf(impl)).attention === 'idle')
check((await page.locator('.main textarea').inputValue()) === '', `Enter opens the row, its output is read, and nothing is typed: ${reads.length}`)
await page.locator('.needs-you > ul .tree-item').nth(1).focus()
await page.keyboard.press('Space')
await until('the second waiting open', async () => page.url().endsWith(`#/c/${rImpl}`))
check((await page.locator('.main textarea').inputValue()) === '', 'and so does Space, in the needs-you list')

// dragging: within a heading's list, which moves the conversation in its
// project; only the row pressed is dragged, though it has another; and into
// another list, which lands nowhere and sends nothing.
const moves = []
page.on('request', (r) => {
  if (r.url().includes('/move')) moves.push(r.postData())
})
// drag takes the row from over the row to, says what is drawn there, and
// drops it.
const drag = async (from, to, where) => {
  await to.scrollIntoViewIfNeeded()
  await from.scrollIntoViewIfNeeded()
  const a = await from.boundingBox()
  const b = await to.boundingBox()
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(b.x + b.width / 2, b.y + b.height * (where === 'before' ? 0.25 : 0.75), { steps: 8 })
  const drawn = await page.evaluate(() => {
    const at = (li) => `${li.closest('ul').getAttribute('aria-label') ?? 'none'}/${li.dataset.conversation}`
    return {
      dragging: [...document.querySelectorAll('li.dragging')].map(at),
      before: [...document.querySelectorAll('li.drop-before')].map(at),
      after: [...document.querySelectorAll('li.drop-after')].map(at),
    }
  })
  await page.mouse.up()
  return drawn
}
const across = [
  await drag(rowUnder(page, dense, designer), rowUnder(page, once, bare), 'after'),
  await drag(rowUnder(page, once, impl), rowUnder(page, dense, stage), 'before'),
  await drag(rowsOf(page, notes), rowUnder(page, dense, stage), 'after'),
  await drag(rowUnder(page, once, bare), rowsOf(page, look), 'before'),
]
await page.waitForTimeout(500)
check(
  across.every((d) => d.dragging.length === 1 && d.before.length === 0 && d.after.length === 0) && moves.length === 0 && same(await treeOf(page, 'mega'), expected),
  `a row taken into another list lands nowhere: no line, no move sent: ${JSON.stringify(across.map((d) => d.dragging))}`,
)
const within = await drag(rowUnder(page, once, bare), rowUnder(page, once, designer), 'before')
check(same(within, { dragging: [`${once}/${bare}`], before: [`${once}/${designer}`], after: [] }), `within a heading's list, the row moving and its landing are drawn in that list alone: ${JSON.stringify(within)}`)
const order = async () => (await workspace()).conversations.filter((c) => c.project_id === mega.id).map((c) => c.id)
await until('the move kept', async () => same(await order(), [notes, bare, designer, stage, look, impl, wordless]))
check(same(moves, [JSON.stringify({ before: designer })]), `and the drop moves the conversation in its project's order: ${JSON.stringify(moves)}`)
// the order first named is now the other way about, so the headings follow.
const after = [
  [null, [notes, look, wordless]],
  [once, [bare, designer, impl]],
  [dense, [designer, stage]],
]
await until('the headings follow', async () => same(await treeOf(page, 'mega'), after))
check(true, 'the headings are in the order the project now first names them')

// where the operator left off, within working contexts: each heading's
// conversations, and the project's with none, are a group of their own, and
// the one he last instructed in a group of two or more carries the arrow
// there. one on two contexts competes in each. a group of one has none, nor
// has a group where nothing was instructed: two adopted conversations, whose
// imported prompts instruct nothing.
const relay = await t.register('relay', t.checkout('relay'))
const [north, south, solo, quiet] = ['north-wing', 'south-wing', 'solo-wing', 'quiet-wing']
const adopted = []
for (const name of ['quiet-a', 'quiet-b']) {
  const gone = await launch(relay, '', [], [])
  await t.idle(gone)
  const nativeId = (await convOf(gone)).native_id
  await api('POST', `/api/conversations/${gone}/release`)
  await until('released', async () => (await convOf(gone)).state === 'none')
  must((await api('DELETE', `/api/conversations/${gone}`)).status === 204, 'a session left for adopting')
  const r = await api('POST', `/api/projects/${relay.id}/adopt`, { harness: 'claude', native_id: nativeId, name })
  must(r.status === 201, `adopting ${name}: ${r.status} ${JSON.stringify(r.body)}`)
  must((await api('PATCH', `/api/conversations/${r.body.id}`, { name, types: [], working_contexts: [quiet] })).status === 200, `${name} on ${quiet}`)
  adopted.push(r.body.id)
}
const northern = await launch(relay, 'northern', [], [north])
const southern = await launch(relay, 'southern', [], [south])
const looseA = await launch(relay, 'loose-a', [], [])
const looseB = await launch(relay, 'loose-b', [], [])
const lone = await launch(relay, 'lone', [], [solo])
const shared = await launch(relay, 'shared', [], [north, south])
for (const id of [northern, southern, looseA, looseB, lone, shared]) await t.idle(id)
for (const id of adopted) must((await convOf(id)).instructed_at === undefined, 'an adopted conversation has instructed nothing')
await open(page, `/#/p/${relay.id}`)
const relayFold = page.locator('.project-row', { hasText: 'relay' }).locator('.fold')
await relayFold.waitFor()
if ((await relayFold.getAttribute('aria-expanded')) === 'false') await relayFold.click()
// the arrows in one project, as drawn: for each group, the heading or null,
// and the rows carrying one, by id.
const arrowsOf = (name) =>
  page.evaluate((project) => {
    const item = [...document.querySelectorAll('.projects .project-row')].find((r) => r.querySelector('.tree-label').textContent === project).parentElement
    const marked = (list) => (list ? [...list.querySelectorAll(':scope > li')].filter((li) => li.querySelector('.last-instructed')).map((li) => li.dataset.conversation) : [])
    return [
      [null, marked(item.querySelector(':scope > .tree-children'))],
      ...[...item.querySelectorAll(':scope > .tree-contexts > li')].map((li) => [li.querySelector('.context-heading').textContent, marked(li.querySelector('.tree-children'))]),
    ]
  }, name)
const relayTree = [
  [null, [looseA, looseB]],
  [quiet, adopted],
  [north, [northern, shared]],
  [south, [southern, shared]],
  [solo, [lone]],
]
await until('the relay tree', async () => same(await treeOf(page, 'relay'), relayTree))
check(true, `the relay tree: the unheaded pair, two adopted on ${quiet}, ${north} and ${south} sharing one, and ${solo} alone`)
const arrowsAre = async (want, what) => {
  await until(what, async () => same(await arrowsOf('relay'), want)).catch(() => undefined)
  check(same(await arrowsOf('relay'), want), `${what}: ${JSON.stringify(await arrowsOf('relay'))}`)
}
// the shared conversation prompted: it leads in both its contexts.
await prompt(shared, 'echo\nboth')
await t.idle(shared)
const bothShared = [
  [null, [looseB]],
  [quiet, []],
  [north, [shared]],
  [south, [shared]],
  [solo, []],
]
await arrowsAre(bothShared, 'the shared conversation, prompted last, carries the arrow under both its headings; the unheaded pair has its own; a group of one and an untouched group have none')
// then one on a single context: the arrow moves under that heading alone.
await prompt(northern, 'echo\nnorth')
await t.idle(northern)
const northMoved = [
  [null, [looseB]],
  [quiet, []],
  [north, [northern]],
  [south, [shared]],
  [solo, []],
]
await arrowsAre(northMoved, `a conversation on ${north} alone prompted: the arrow moves under ${north} and stays under ${south}`)
// and one with no context: the unheaded pair's arrow moves, and no heading's.
await prompt(looseA, 'echo\nloose')
await t.idle(looseA)
const looseMoved = [
  [null, [looseA]],
  [quiet, []],
  [north, [northern]],
  [south, [shared]],
  [solo, []],
]
await arrowsAre(looseMoved, 'one with no context prompted: the unheaded pair keeps its own arrow, moved to it, and no heading’s moves')
// each arrow's title names its group and says when, in the service's zone.
const zone = (await workspace()).time_zone
const when = async (id) =>
  page.evaluate(([at, z]) => new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', timeZone: z }).format(new Date(at)), [(await convOf(id)).instructed_at, zone])
const said = async (loc) => [await loc.locator('.last-instructed').getAttribute('title'), await loc.locator('.last-instructed').getAttribute('aria-label')]
const looseSaid = await said(rowsOf(page, looseA))
const northSaid = await said(rowUnder(page, north, northern))
const southSaid = await said(rowUnder(page, south, shared))
check(
  same(looseSaid, Array(2).fill(`Of the conversations in relay with no working context, you last instructed this one, at ${await when(looseA)}`)) &&
    same(northSaid, Array(2).fill(`Of the conversations on ${north} in relay, you last instructed this one, at ${await when(northern)}`)) &&
    same(southSaid, Array(2).fill(`Of the conversations on ${south} in relay, you last instructed this one, at ${await when(shared)}`)),
  `each arrow's title and accessible name name its group and say when, in the service's zone: ${JSON.stringify([looseSaid[0], northSaid[0], southSaid[0]])}`,
)
await page.locator('.project-row', { hasText: 'relay' }).locator('xpath=..').screenshot({ path: `${t.dir}/shots/tree-left-off.png` })
// the filter can hide an arrow, never pass it on: the shared conversation,
// leading under south, hidden by a filter that keeps the other row there.
must(same((await arrowsOf('relay'))[0], [null, [looseA]]), 'loose-a carries the unheaded arrow before the filter')
await box.fill('southern')
await until('filtered to southern', async () => same(await treeOf(page, 'relay'), [[null, []], [south, [southern]]]))
check(same(await arrowsOf('relay'), [[null, []], [south, []]]), `a filter hiding the arrow's row gives the arrow to no other: ${JSON.stringify(await arrowsOf('relay'))}`)
// and the unheaded pair's winner, loose-a, kept alone: reckoned from the
// rows shown it would be a group of one, with no arrow; reckoned before the
// filter it keeps the arrow it earned.
await box.fill('loose-a')
await until('filtered to loose-a', async () => same(await treeOf(page, 'relay'), [[null, [looseA]]]))
check(
  same(await arrowsOf('relay'), [[null, [looseA]]]),
  `the winner kept alone in its group by a filter keeps its arrow, reckoned before the filter: ${JSON.stringify([await treeOf(page, 'relay'), await arrowsOf('relay')])}`,
)
await page.getByRole('button', { name: 'Clear the filter' }).click()
await arrowsAre(looseMoved, 'the filter cleared, every arrow is where it was')

// the combined glyphs: design with planning one brain and all three one
// Godzilla, in any order, each named by every type in it; any other set, a
// type of the operator's own among them, a glyph each. the filter and the
// dialogs still offer each type on its own, and a pressed type still matches
// a conversation on it.
const glyphsProject = await t.register('glyphs', t.checkout('glyphs'))
await api('PATCH', `/api/projects/${glyphsProject.id}`, { starred: true })
const gl = {
  dp: await launch(glyphsProject, 'brain one way', ['design', 'planning'], []),
  pd: await launch(glyphsProject, 'brain the other', ['planning', 'design'], []),
  dpi: await launch(glyphsProject, 'godzilla one way', ['design', 'planning', 'implementation'], []),
  idp: await launch(glyphsProject, 'godzilla another', ['implementation', 'design', 'planning'], []),
  dpr: await launch(glyphsProject, 'with a type of my own', ['design', 'planning', 'review'], []),
  di: await launch(glyphsProject, 'two that are not a set', ['design', 'implementation'], []),
}
for (const id of Object.values(gl)) await t.idle(id)
await page.goto(`${url}/#/p/${glyphsProject.id}`)
await page.locator('.project-row', { hasText: 'glyphs' }).waitFor()
const shownAs = async (id) =>
  rowsOf(page, id).first().evaluate((r) => ({
    names: [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('aria-label')),
    titles: [...r.querySelectorAll('.types [role="img"]')].map((e) => e.getAttribute('title')),
    drawn: [...r.querySelectorAll('.types [role="img"] svg')].map((svg) => svg.getAttribute('viewBox')),
  }))
const glyphRows = Object.fromEntries(await Promise.all(Object.entries(gl).map(async ([k, id]) => [k, await shownAs(id)])))
check(
  same(glyphRows.dp.names, ['design and planning']) && same(glyphRows.pd.names, ['planning and design']) && same(glyphRows.dp.titles, glyphRows.dp.names) && same(glyphRows.dp.drawn, glyphRows.pd.drawn) && glyphRows.dp.drawn.length === 1,
  `design with planning, either way round, is one glyph, its title and name saying both: ${JSON.stringify([glyphRows.dp, glyphRows.pd])}`,
)
check(
  same(glyphRows.dpi.names, ['design, planning and implementation']) && same(glyphRows.idp.names, ['implementation, design and planning']) && same(glyphRows.dpi.drawn, ['0 0 14 14']) && same(glyphRows.idp.drawn, ['0 0 14 14']),
  `all three, in any order, are one glyph, Godzilla, on its 14-pixel grid: ${JSON.stringify([glyphRows.dpi, glyphRows.idp])}`,
)
check(
  same(glyphRows.dpr.names, ['design', 'planning', 'review']) && same(glyphRows.di.names, ['design', 'implementation']),
  `any other set is a glyph each, a type of the operator's own among them: ${JSON.stringify([glyphRows.dpr, glyphRows.di])}`,
)
const toggles = await page.locator('.filter-types button').evaluateAll((all) => all.map((b) => b.getAttribute('aria-label')))
check(same(toggles, ['design', 'planning', 'implementation', 'review']), `the filter offers each type on its own: ${JSON.stringify(toggles)}`)
await page.locator('.filter-types button[aria-label="planning"]').click()
await until('filtered to planning', async () => same(await treeOf(page, 'glyphs'), [[null, [gl.dp, gl.pd, gl.dpi, gl.idp, gl.dpr]]]))
check(true, 'a pressed type keeps every conversation holding it, whatever its glyph')
await page.locator('.filter-types button[aria-label="planning"]').click()
await until('the filter off', async () => (await treeOf(page, 'glyphs'))[0][1].length === 6)
await page.goto(`${url}/#/c/${gl.dp}`)
await page.locator('.conversation-head h1', { hasText: 'brain one way' }).waitFor()
await page.getByRole('button', { name: 'More', exact: true }).click()
await page.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
const edit = page.locator('dialog[open]')
await edit.waitFor()
const offered = await edit.locator('.type-toggle').evaluateAll((all) => all.map((b) => [b.lastElementChild.textContent, b.getAttribute('aria-pressed')]))
check(
  same(offered, [['design', 'true'], ['planning', 'true'], ['implementation', 'false'], ['review', 'false']]),
  `the dialog offers each type on its own, design and planning pressed: ${JSON.stringify(offered)}`,
)
await edit.getByRole('button', { name: 'implementation' }).click()
await edit.getByRole('button', { name: 'Save' }).click()
await until('saved as all three', async () => (await convOf(gl.dp)).types.length === 3)
check(same((await shownAs(gl.dp)).names, ['design, planning and implementation']), 'a type added in the dialog turns the brain into Godzilla')

await t.done()
