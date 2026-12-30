// browser check: a project's page, busy and small, against the fakes.
//
//   make checks SUITE=project
//
// what it checks: the page's head, with the name and star at the left, Adopt
// and New conversation at the right in words, and the checkout under them;
// the active conversations grouped as the side tree groups them, those with
// no working context first, then a heading for each context in the order the
// project's conversations first name them, with the Guide beside its rows; a
// conversation on two contexts under both, opening the same conversation
// from either row and counted once in the total; the marks, the types and the
// names aligned down the page, whatever the group, and a long name wrapping
// under the name; the harness at the right; the side tree drawing the same
// groups; and the archive, Environment and Project settings each a
// disclosure, closed at first, the archive newest first with Re-activate, the
// environment saying where it comes from while closed, and the settings
// holding rename, the workspaces and removal, a rename leaving them open. and a
// project whose environment refuses work: the refusal above the list, the
// actions disabled with it as their reason, a way straight to the details,
// a refusal lifted while the page is open taking the notice with it. and on
// the busy project's conversations, the header: the project, which opens its
// page, and the harness; the title and its one glyph, wrapping, with the
// state at the right of its first line, archived saying when; the contexts
// the title does not say; and the session's details, closed at first, the id
// selecting whole with one click. and the two wider dialogs, New
// conversation, its harness and mode on one row and its model and effort on
// another, the harness alone with no mode, and This mega, each at 720px and
// at 360px, where their fields stack. and Suspend, at the foot of the busy
// page: its progress, its refusal and the suspended project in view in the tab
// that pressed, and a reader in another tab left in place.
//
// what it saves, for an eye to judge, in shots/, each {light,dark}:
//   project-busy-*.png              the busy project, its whole page
//   project-middle-*.png            halfway down it, at the window's size
//   project-open-*.png              its disclosures open
//   project-small-*.png             a small project
//   project-blocked-*.png           an environment that refuses work
//   project-blocked-details-*.png   and its details, opened from the notice
//   project-tree-*.png              the side tree of the busy project, at 2x
//   head-*.png                      a header, its session details open
//   dialog-{new,about}-{1440,360}-*.png  the two wider dialogs
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { suite } from './lib/mega.mjs'

const t = await suite('project', { types: ['design', 'planning', 'implementation', 'review'] })
const { url, check, must, until, api, convOf, readState } = t

const relay = await t.register('relay', t.checkout('relay'))
const atlas = await t.register('atlas', t.checkout('atlas'))
// a project whose repository's environment file is not approved, so it
// refuses work.
const beaconPath = t.checkout('beacon')
mkdirSync(join(beaconPath, '.mega'))
writeFileSync(join(beaconPath, '.mega/environment.yaml'), 'activate: export BEACON=1\n')
const beacon = await t.register('beacon', beaconPath, { override: false })
await api('PATCH', `/api/projects/${relay.id}`, { starred: true })
const tools = await api('POST', '/api/workspaces', { name: 'tools' })
must(tools.status === 201, `the tools workspace: ${tools.status} ${JSON.stringify(tools.body)}`)
await api('PUT', `/api/workspaces/${tools.body.id}/projects/${relay.id}`)

const launch = async (p, harness, name, types, working_contexts, prompt = harness === 'pi' ? 'echo hello' : harness === 'codex' ? 'hello' : 'echo\nhello') =>
  (await t.launch(p.id, harness, prompt, { name, types, working_contexts })).id

// the busy project, in launch order: a few with no working context, several
// agents on one context, one on two, long names, rows with glyphs alone, and
// three of each harness.
const D = 'design'
const P = 'planning'
const I = 'implementation'
const R = 'review'
const scene = [
  ['notes', 'claude', 'release notes', [], []],
  ['roadmap', 'pi', 'roadmap tidy', [D], []],
  ['retry', 'claude', 'retry policy', [D, P], ['sync', 'storage']],
  ['resume', 'codex', 'resume uploads', [I], ['sync']],
  ['e2e', 'claude', 'end-to-end pass', [P, D, I], ['sync']],
  ['checksums', 'codex', '', [I], ['sync']],
  ['cache', 'claude', 'cache limits', [D], ['storage']],
  ['eviction', 'pi', 'eviction tests', [P], ['storage']],
  ['evictImpl', 'codex', '', [I, R], ['storage']],
  ['first', 'claude', 'first launch walkthrough copy for someone who has never opened a terminal before, needs every step spelled out, and will read each word of it twice before pressing anything at all', [D], ['onboarding']],
  ['firstImpl', 'codex', 'welcome screen', [I], ['onboarding']],
  ['sampleData', 'pi', '', [P], ['onboarding']],
  ['telemetryDesign', 'claude', '', [D, P], ['telemetry-and-crash-reporting-pipeline']],
  ['telemetryPlan', 'codex', 'sampling budget', [P], ['telemetry-and-crash-reporting-pipeline']],
  ['telemetryImpl', 'pi', 'stage-2', [I], ['telemetry-and-crash-reporting-pipeline']],
  ['telemetryReview', 'claude', 'stage-2 review', [R], ['telemetry-and-crash-reporting-pipeline']],
  ['triage', 'codex', 'flaky upload test triage', [I], []],
  ['docs', 'claude', 'api reference', [D], ['docs']],
  ['compaction', 'claude', 'log compaction', [D, P, I], ['storage', 'compaction']],
  ['compactionImpl', 'codex', 'stage-1', [I], ['compaction']],
  ['compactionTests', 'pi', 'stage-1 tests', [I, R], ['compaction']],
  ['compactionBench', 'claude', 'benchmarks', [], ['compaction']],
  ['auth', 'claude', 'token refresh', [D], ['auth']],
  ['authPlan', 'codex', '', [P, D], ['auth']],
  ['authImpl', 'claude', 'stage-1', [I], ['auth']],
  ['authImpl2', 'pi', 'stage-2', [I], ['auth']],
  ['authReview', 'codex', 'stage-2 review', [R], ['auth']],
  ['deps', 'pi', 'dependency bumps', [I], []],
  ['ci', 'claude', 'ci cache', [], ['build-pipeline']],
  ['ciImpl', 'codex', 'runner images', [I], ['build-pipeline']],
  ['old1', 'claude', 'first pass', [D], ['storage']],
  ['old2', 'codex', 'early tests', [I], ['sync']],
  ['old3', 'pi', 'spike: resumable uploads over websockets', [D, P], []],
]
const ids = {}
for (const [key, harness, name, types, contexts] of scene) ids[key] = await launch(relay, harness, name, types, contexts)
const small = {
  a: await launch(atlas, 'claude', 'map tiles', [D, P], ['tiles']),
  b: await launch(atlas, 'codex', '', [I], ['tiles']),
  c: await launch(atlas, 'claude', 'readme', [], []),
}
const every = [...Object.values(ids), ...Object.values(small)]
for (const id of every) await t.idle(id)
for (const id of every) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
// three archived, a few released, one waiting on a question, one working and
// one with unread output.
for (const key of ['old1', 'old2', 'old3', 'notes', 'cache', 'telemetryReview', 'first']) await api('POST', `/api/conversations/${ids[key]}/release`)
await until('released', async () => (await Promise.all(['old1', 'old2', 'old3'].map((k) => convOf(ids[k])))).every((c) => c.state === 'none'))
for (const key of ['old2', 'old1', 'old3']) {
  const r = await api('POST', `/api/conversations/${ids[key]}/archive`)
  must(r.status === 204, `archiving ${key}: ${r.status} ${JSON.stringify(r.body)}`)
  // a moment apart, so each has a time of its own to be ordered by.
  await new Promise((done) => setTimeout(done, 20))
}
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  must(r.status === 202, `prompting ${id}: ${r.status}`)
}
await prompt(ids.retry, 'ask')
await prompt(ids.e2e, 'tool 600000')
await prompt(ids.resume, 'hello')
await until('the states', async () => {
  const [a, b, c] = await Promise.all([ids.retry, ids.e2e, ids.resume].map(convOf))
  return a.attention === 'request' && b.attention === 'running' && c.attention === 'unread'
})

const open = async (p, path) => {
  await p.goto(`${url}${path}`)
  // attached, not visible: at 360px the page's head is squeezed beside the
  // side panel, where the browser may draw it too narrow to count as shown.
  await p.locator('article.detail h1').waitFor({ state: 'attached' })
  await p.locator('.project-conversations h2').waitFor({ state: 'attached' })
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const key = Object.fromEntries(Object.entries(ids).map(([k, id]) => [id, k]))
const named = (list) => list.map(([heading, rows]) => [heading, rows.map((id) => key[id] ?? id)])

// the groups as the side tree draws them, from the conversations the service
// holds: those with no working context, then each context in the order the
// project's conversations first name it, with those that hold it, all in the
// project's order. worked out here, apart from the page's own code.
const active = (await readState()).conversations.filter((c) => c.project_id === relay.id && !c.archived_at)
const headings = []
for (const c of active) for (const context of c.working_contexts) if (!headings.includes(context)) headings.push(context)
const expected = [[null, active.filter((c) => c.working_contexts.length === 0).map((c) => c.id)], ...headings.map((h) => [h, active.filter((c) => c.working_contexts.includes(h)).map((c) => c.id)])]
must(active.length === 30 && expected.slice(1).reduce((n, [, rows]) => n + rows.length, expected[0][1].length) === 32, `the busy project holds 30 active conversations in 32 rows: ${active.length}`)

// the page's groups, and the tree's, as drawn: a heading, or null for the
// rows with none, and its rows, each as its conversation's id.
const pageGroups = (p) =>
  p.evaluate(() => {
    const section = document.querySelector('.project-conversations')
    const ids = (list) => (list ? [...list.querySelectorAll(':scope > li')].map((li) => li.dataset.conversation) : [])
    return [
      [null, ids(section.querySelector(':scope > ul.conversation-list:not(.page-contexts)'))],
      ...[...section.querySelectorAll('.page-contexts > li')].map((li) => [li.querySelector('.context-heading').textContent, ids(li.querySelector('.page-group'))]),
    ]
  })
const treeGroups = (p) =>
  p.evaluate(() => {
    const item = [...document.querySelectorAll('.projects .project-row')].find((r) => r.querySelector('.tree-label').textContent === 'relay').parentElement
    const ids = (list) => (list ? [...list.querySelectorAll(':scope > li')].map((li) => li.dataset.conversation) : [])
    return [
      [null, ids(item.querySelector(':scope > .tree-children'))],
      ...[...item.querySelectorAll(':scope > .tree-contexts > li')].map((li) => [li.querySelector('.context-heading').textContent, ids(li.querySelector('.tree-children'))]),
    ]
  })

{
  const p = await t.page({ width: 1440, height: 900 })
  await open(p, `/#/p/${relay.id}`)

  // the head: the name and its star at the left, Adopt and New conversation
  // at the right, each with its word, on the name's line, and the checkout
  // under them.
  const head = await p.evaluate(() => {
    const box = (e) => e.getBoundingClientRect()
    const h1 = box(document.querySelector('.project-head h1'))
    const star = document.querySelector('.project-title .star')
    const actions = [...document.querySelectorAll('.project-actions button')]
    const checkout = document.querySelector('.project-checkout')
    return {
      starBeside: box(star).left > h1.right - 1 && box(star).top < h1.bottom,
      words: actions.map((b) => b.querySelector('.word')?.textContent),
      actionsRight: actions.every((b) => box(b).left > box(star).right + 200 && box(b).top < h1.bottom && box(b).bottom > h1.top),
      checkout: checkout.textContent,
      checkoutUnder: box(checkout).top >= h1.bottom - 1 && near(box(checkout).left, h1.left),
    }
    function near(a, b) {
      return Math.abs(a - b) < 1
    }
  })
  check(head.starBeside && same(head.words, ['Adopt', undefined]) && head.actionsRight && head.checkout === t.checkout('relay') && head.checkoutUnder, `the head: the name and star at the left, Adopt in words and New conversation’s glyph at the right, the checkout under them: ${JSON.stringify(head)}`)
  check((await p.locator('.held-reason').count()) === 0, 'with nothing holding work, nothing is said by the actions')

  // the groups: the tree's, in the tree's order, and the tree draws the same.
  const drawn = await pageGroups(p)
  check(same(drawn, expected), `the page groups the active conversations as the tree does, those with none first, then each context in the order first named: ${JSON.stringify(named(drawn))}`)
  check(same(await treeGroups(p), expected), 'the side tree draws the same groups')
  check(
    same(drawn.slice(1).filter(([, rows]) => rows.includes(ids.retry)).map(([h]) => h), ['sync', 'storage']) &&
      same(drawn.slice(1).filter(([, rows]) => rows.includes(ids.compaction)).map(([h]) => h), ['storage', 'compaction']),
    'a conversation on two contexts is under both of them',
  )
  check(!drawn.some(([, rows]) => rows.some((id) => [ids.old1, ids.old2, ids.old3].includes(id))), 'no archived conversation is in the list')
  const total = await p.locator('.project-conversations h2 .count').textContent()
  const rows = await p.locator('.project-conversations .page-row').count()
  check(total === '30' && rows === 32, `the total counts each conversation once, however many rows it has: ${total} for ${rows} rows`)

  // each row: its mark, its types, its name, and the harness at the right,
  // all aligned down the page whatever group the row is in; a long name
  // wraps, its next line under the name; a heading is a label and no control.
  const layout = await p.evaluate(() => {
    const rows = [...document.querySelectorAll('.project-conversations .page-row')]
    const left = (e) => Math.round(e.getBoundingClientRect().left * 10) / 10
    const right = (e) => Math.round(e.getBoundingClientRect().right * 10) / 10
    const set = (list) => [...new Set(list)]
    return {
      marks: set(rows.map((r) => left(r.querySelector('.row-mark > *')))),
      types: set(rows.map((r) => left(r.querySelector('.row-types')))),
      names: set(rows.map((r) => left(r.querySelector('.row-name')))),
      harnesses: set(rows.map((r) => right(r.querySelector('.row-harness')))),
      rowRight: set(rows.map((r) => right(r))),
      headingsArePlain: [...document.querySelectorAll('.page-contexts .context-heading')].every((h) => h.tagName === 'DIV' && !h.closest('button') && h.tabIndex < 0),
    }
  })
  check(layout.marks.length === 1 && layout.types.length === 1 && layout.names.length === 1, `the marks, the types and the names each start at one place down the page: ${JSON.stringify(layout)}`)
  check(layout.harnesses.length === 1 && layout.rowRight.length === 1 && layout.rowRight[0] - layout.harnesses[0] < 12, 'the harness is at the right of every row')
  check(layout.headingsArePlain, 'a heading is a plain label')
  const harnessOf = { claude: 'Claude Code', codex: 'Codex', pi: 'pi' }
  const said = await p.locator('.project-conversations [data-conversation] .row-harness').allTextContents()
  const sayable = expected.flatMap(([, list]) => list).map((id) => harnessOf[active.find((c) => c.id === id).harness])
  check(same(said, sayable), 'each row names its harness in words')
  const wrapped = await p.locator(`.project-conversations [data-conversation="${ids.first}"]`).evaluate((li) => {
    const name = li.querySelector('.row-name').getBoundingClientRect()
    const lines = [...li.querySelector('.tree-label').getClientRects()]
    return { lines: lines.length, under: lines.every((line) => Math.abs(line.left - name.left) < 1) }
  })
  check(wrapped.lines >= 2 && wrapped.under, `a long name wraps, each line starting under the name: ${JSON.stringify(wrapped)}`)
  const glyphs = await p.locator(`.project-conversations [data-conversation="${ids.e2e}"] .types [role="img"]`).evaluateAll((all) => all.map((e) => e.getAttribute('aria-label')))
  check(same(glyphs, ['planning, design and implementation']), `all three types are one glyph, named by each: ${JSON.stringify(glyphs)}`)
  const unnamed = await p.locator(`.project-conversations [data-conversation="${ids.checksums}"] .page-row`)
  check((await unnamed.locator('.tree-label').count()) === 0 && (await unnamed.getAttribute('title')) === 'implementation', 'a row with types alone has no words, and its title says them')
  check((await p.locator('.project-conversations .last-instructed').count()) === 0, 'the last-instructed arrow stays in the tree')

  // the Guide: a fine line beside each heading's rows, from the first to the
  // last, a group of one included, which takes no clicks; and in the tree.
  const guides = await p.evaluate(() =>
    [...document.querySelectorAll('.page-group, .tree-contexts .tree-children')].map((list) => {
      const line = getComputedStyle(list, '::before')
      const rows = list.querySelectorAll(':scope > li')
      const top = list.getBoundingClientRect().top
      const lastBottom = rows[rows.length - 1].getBoundingClientRect().bottom
      return {
        where: list.matches('.page-group') ? 'page' : 'tree',
        rows: rows.length,
        width: line.width,
        clicks: line.pointerEvents,
        spans: Math.abs(parseFloat(line.height) - (lastBottom - top)) < 1,
      }
    }),
  )
  check(
    guides.filter((g) => g.where === 'page').length === headings.length &&
      guides.filter((g) => g.where === 'tree').length === headings.length &&
      guides.some((g) => g.rows === 1) &&
      guides.every((g) => g.width === '1px' && g.clicks === 'none' && g.spans),
    `a fine line beside every heading's rows, on the page and in the tree, from the first row to the last, a group of one included, taking no clicks: ${JSON.stringify(guides)}`,
  )

  // a shared conversation opens the same conversation from either row.
  for (const n of [0, 1]) {
    await p.locator(`.project-conversations [data-conversation="${ids.retry}"] .page-row`).nth(n).click()
    await until(`the shared conversation, from row ${n + 1}`, async () => p.url().endsWith(`#/c/${ids.retry}`) && (await p.locator('.conversation-head h1').textContent()) === 'sync · retry policy')
    await open(p, `/#/p/${relay.id}`)
  }
  check(true, 'either row of the shared conversation opens it')

  // the parts below the list, each closed at first, each saying what it
  // holds while closed.
  const parts = await p.locator('.project-parts > details').evaluateAll((all) =>
    all.map((d) => ({ name: d.querySelector('.disclosure-label').textContent, open: d.open, says: d.querySelector('.disclosure-summary')?.textContent ?? '' })),
  )
  check(
    same(parts, [
      { name: 'Archived', open: false, says: '3' },
      { name: 'Environment', open: false, says: 'your local override' },
      { name: 'Project settings', open: false, says: 'tools' },
    ]),
    `the archive, the environment and the settings, closed, each saying what it holds: ${JSON.stringify(parts)}`,
  )

  // the archive, newest archived first, one row each, with Re-activate.
  await p.locator('.disclosure.archived > summary').click()
  const archive = await p.locator('.archived-list > li').evaluateAll((all) =>
    all.map((li) => ({ title: li.querySelector('.tree-label').textContent, side: li.querySelector('.row-harness').textContent, reactivate: li.querySelector('button[aria-label^="Re-activate"]')?.textContent })),
  )
  check(
    same(archive.map((a) => a.title), ['spike: resumable uploads over websockets', 'storage · first pass', 'sync · early tests']) &&
      archive.every((a) => /^(Claude Code|Codex|pi) · archived /.test(a.side) && a.reactivate === ''),
    `the archive, newest archived first, each with its harness, when, and Re-activate’s glyph: ${JSON.stringify(archive)}`,
  )
  await p.locator('.archived-list > li', { hasText: 'early tests' }).locator('button[aria-label^="Re-activate"]').click()
  await until('early tests back under sync', async () => {
    const groups = await pageGroups(p)
    return groups.find(([h]) => h === 'sync')?.[1].includes(ids.old2) && (await p.locator('.archived-list > li').count()) === 2
  })
  check(
    (await p.locator('.project-conversations h2 .count').textContent()) === '31' && (await p.locator('.disclosure.archived').evaluate((d) => d.open)),
    'Re-activate puts it back in its group, the total follows, and the archive stays open',
  )
  await api('POST', `/api/conversations/${ids.old2}/archive`)
  await until('archived again', async () => (await p.locator('.archived-list > li').count()) === 3)

  // the environment, and the settings: rename, the workspaces and removal, a rename
  // leaving them open.
  await p.locator('.environment-disclosure > summary').click()
  check((await p.locator('.environment-disclosure section.environment').isVisible()) && (await p.locator('.environment-disclosure').textContent()).includes('A local activation, your override'), 'opened, the environment shows its section')
  await open(p, `/#/p/${atlas.id}`)
  await p.locator('.disclosure.settings > summary').click()
  const settings = p.locator('.disclosure.settings')
  check(
    (await settings.locator('#project-name').isVisible()) && (await settings.getByRole('group', { name: 'Workspaces' }).getByRole('checkbox', { name: 'tools' }).isVisible()) && (await settings.getByRole('button', { name: 'Remove from mega' }).isVisible()),
    'the settings hold the name, a box for each named workspace and Remove from mega',
  )
  await settings.locator('#project-name').fill('atlas maps')
  await settings.getByRole('button', { name: 'Rename the project' }).click()
  await until('renamed', async () => (await p.locator('article.detail h1').textContent()) === 'atlas maps')
  check((await settings.evaluate((d) => d.open)) && (await settings.locator('#project-name').inputValue()) === 'atlas maps', 'a rename leaves the settings open, holding the new name')
  await api('PATCH', `/api/projects/${atlas.id}`, { name: 'atlas' })

  // a project whose environment refuses work: the refusal above the list,
  // the actions disabled with it as their reason, and a way straight to the
  // details. then the file approved while the page is open: the notice goes
  // and the actions come back, the summary following.
  await open(p, `/#/p/${beacon.id}`)
  const refusal = (await t.projectOf(beacon.id)).environment.refusal.message
  const notice = p.locator('.env-notice')
  const noticeBox = await notice.boundingBox()
  const listBox = await p.locator('.project-conversations').boundingBox()
  check((await notice.textContent()).includes(refusal) && noticeBox.y < listBox.y, `the refusal is said above the list: ${refusal}`)
  const held = p.locator(`.project-actions button[aria-label="${refusal}"]`)
  check((await held.count()) === 2 && (await held.nth(0).isDisabled()) && (await held.nth(1).isDisabled()) && (await p.locator('.held-reason').count()) === 0, 'Adopt and New conversation carry it as their reason, disabled, and it is not said twice')
  check((await p.locator('.environment-disclosure .disclosure-summary').textContent()) === '.mega/environment.yaml · not approved', 'closed, the environment says where it comes from and that it is not approved')
  await notice.getByRole('button', { name: 'Environment details' }).click()
  await until('the details open, the focus on them', async () =>
    (await p.locator('.environment-disclosure').evaluate((d) => d.open && document.activeElement === d.querySelector('summary'))),
  )
  check(true, 'Environment details opens the environment and puts the focus on it')
  for (const colorScheme of ['light', 'dark']) {
    const shown = await t.page({ width: 1440, height: 900, colorScheme })
    await open(shown, `/#/p/${beacon.id}`)
    await t.shot(shown, `project-blocked-${colorScheme}`)
    await shown.locator('.env-notice-show').click()
    await shown.waitForTimeout(500)
    await shown.screenshot({ path: `${t.dir}/shots/project-blocked-details-${colorScheme}.png` })
    await shown.close()
  }
  const digest = (await t.projectOf(beacon.id)).environment.file.digest
  const approved = await api('POST', `/api/projects/${beacon.id}/environment/approve`, { digest })
  must(approved.status === 200, `approving beacon's file: ${approved.status}`)
  await until('the page follows the approval', async () => (await notice.count()) === 0 && (await p.locator('.project-actions button[aria-label="New conversation"]').isEnabled()))
  check((await p.locator('.environment-disclosure .disclosure-summary').textContent()).startsWith('.mega/environment.yaml · approved'), 'an environment changed while the page is open: the notice goes, the actions come back and the summary follows')

  // a conversation's header: the project, which opens its page, and the
  // harness and version; the title and its types, the state at the right of
  // the first line; the contexts the title does not say; and the session's
  // details, closed at first, the id selecting whole with one click.
  await p.goto(`${url}/#/c/${ids.retry}`)
  await p.locator('.conversation-head h1').waitFor()
  const strip = await p.evaluate(() => {
    const project = document.querySelector('.head-project')
    const facts = document.querySelector('.head-strip .facts')
    return { project: project.textContent, href: project.getAttribute('href'), facts: facts.textContent, order: project.getBoundingClientRect().right < facts.getBoundingClientRect().left }
  })
  check(strip.project === 'relay' && strip.href === `#/p/${relay.id}` && /^Claude Code · v/.test(strip.facts) && strip.order, `the project at the left, the harness and version at the right: ${JSON.stringify(strip)}`)
  check(
    same(await p.locator('.conversation-head .title-row .types [role="img"]').evaluateAll((all) => all.map((e) => e.getAttribute('aria-label'))), ['design and planning']) &&
      same(await p.locator('.conversation-head .also-on .working-context').allTextContents(), ['storage']),
    'the title has its one glyph for design and planning, and the context it does not say below it',
  )
  const details = p.locator('.conversation-head .session-details')
  check(!(await details.evaluate((d) => d.open)), 'the session details are closed at first')
  await details.locator('summary').click()
  const native = (await convOf(ids.retry)).native_id
  const fingerprint = (await convOf(ids.retry)).environment?.fingerprint
  const listed = await details.locator('dl').evaluate((dl) => Object.fromEntries([...dl.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent])))
  check(listed.Checkout === t.checkout('relay') && listed['Session ID'] === native && listed.Environment?.startsWith(fingerprint) && listed.Environment.includes('CLAUDE_CONFIG_DIR'), `open, they give the checkout, the session's id and the environment: ${JSON.stringify(listed)}`)
  await details.locator('.native-id').click()
  check((await p.evaluate(() => window.getSelection().toString())) === native, 'one click selects the whole session id')
  await p.locator('.head-project').click()
  await until('the project link opens the project', async () => p.url().endsWith(`#/p/${relay.id}`) && (await p.locator('article.detail h1').textContent()) === 'relay')
  check(true, 'the project in the header opens its page')
  await p.goto(`${url}/#/c/${ids.first}`)
  await p.locator('.conversation-head h1').waitFor()
  const long = await p.evaluate(() => {
    const lines = [...document.querySelector('.conversation-head h1').getClientRects()]
    const state = document.querySelector('.conversation-head .title-row .state').getBoundingClientRect()
    const head = document.querySelector('.conversation-head').getBoundingClientRect()
    return { lines: lines.length, stateOnFirst: state.top < lines[0].bottom && state.bottom > lines[0].top, stateRight: Math.abs(state.right - head.right) < 2, noOverflow: document.querySelector('.conversation-head').scrollWidth <= head.width + 1 }
  })
  check(long.lines >= 2 && long.stateOnFirst && long.stateRight && long.noOverflow, `a long title wraps, the state staying at the right of its first line: ${JSON.stringify(long)}`)
  check((await p.locator('.conversation-head .also-on').count()) === 0, 'one context: nothing below the title')
  await p.goto(`${url}/#/c/${ids.old3}`)
  await p.locator('.conversation-head h1').waitFor()
  check(/^Archived /.test(await p.locator('.conversation-head .title-row .state').textContent()), 'an archived conversation says when, in place of its state')

  // the two wider dialogs: 720px, the harness and its mode on one row and the
  // model and effort on another, the second of each narrower and the model
  // the wider; the harness alone for one with no mode; and at 360px, each
  // control under the one before, nothing running past the dialog.
  for (const width of [1440, 360]) {
    await p.setViewportSize({ width, height: 900 })
    await open(p, `/#/p/${relay.id}`)
    await p.locator('.project-actions button[aria-label="New conversation"]').click()
    const dialog = p.locator('dialog[open]')
    await dialog.waitFor()
    await until('the models listed', async () => (await dialog.locator('.model-row label').count()) === 2)
    const fields = async () =>
      dialog.evaluate((d) => {
        const box = (text) => {
          const label = [...d.querySelectorAll('label')].find((l) => l.firstChild?.textContent?.trim() === text)
          if (!label) return null
          const r = label.getBoundingClientRect()
          return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) }
        }
        return { dialog: Math.round(d.getBoundingClientRect().width), fits: d.scrollWidth <= d.clientWidth, harness: box('Harness'), mode: box('Permission mode'), model: box('Model'), effort: box('Effort'), prompt: box('Opening prompt') }
      })
    const f = await fields()
    if (width === 1440) {
      check(
        f.dialog === 720 && f.fits && f.harness.y === f.mode.y && f.mode.w > f.harness.w && f.model.y === f.effort.y && f.model.w > 2 * f.effort.w && f.prompt.w >= f.harness.w + f.mode.w,
        `New conversation is 720px: the harness and its mode on one row, the model and its effort on another, the model the wider, the prompt the full width: ${JSON.stringify(f)}`,
      )
    } else {
      check(
        f.dialog <= 328 && f.fits && f.mode.y > f.harness.y && f.effort.y > f.model.y && [f.mode, f.model, f.effort, f.prompt].every((b) => b.w === f.harness.w),
        `at 360px each control is under the one before, at the dialog's width, and nothing runs past it: ${JSON.stringify(f)}`,
      )
    }
    await dialog.locator('select').first().selectOption('codex')
    await until('the codex models listed', async () => (await dialog.locator('label', { hasText: 'Permission mode' }).count()) === 0 && (await dialog.locator('.model-row label').count()) === 2)
    const c = await fields()
    check(c.mode === null && c.harness.w === c.prompt.w, `with no permission mode, the harness has its row: ${JSON.stringify(c)}`)
    await p.keyboard.press('Escape')
    await p.locator('.version-label').click()
    const about = p.locator('dialog[open]')
    await about.waitFor()
    const a = await about.evaluate((d) => {
      const dt = [...d.querySelectorAll('.about dt')].find((e) => e.textContent === 'Log file')
      const dd = dt.nextElementSibling
      // the lines the path's text takes: a range over it gives a box for
      // each line it sits on. the code element itself is a flex item, one
      // box however its text wraps.
      const path = document.createRange()
      path.selectNodeContents(dd.querySelector('code'))
      const pathLines = new Set([...path.getClientRects()].map((r) => Math.round(r.top))).size
      return { dialog: Math.round(d.getBoundingClientRect().width), fits: d.scrollWidth <= d.clientWidth, stacked: Math.abs(dt.getBoundingClientRect().left - dd.getBoundingClientRect().left) < 1, pathLines }
    })
    check(
      width === 1440 ? a.dialog === 720 && a.fits && !a.stacked && a.pathLines === 1 : a.dialog <= 328 && a.fits && a.stacked,
      `This mega at ${width}px: ${width === 1440 ? '720px, the log file on one line beside its name' : 'each value under its name, nothing running past the dialog'}: ${JSON.stringify(a)}`,
    )
    await p.keyboard.press('Escape')
  }
  await p.close()
}

// what it saves, in each palette.
for (const colorScheme of ['light', 'dark']) {
  const p = await t.page({ width: 1440, height: 900, colorScheme })
  await open(p, `/#/p/${relay.id}`)
  await p.waitForTimeout(300)
  await t.shot(p, `project-busy-${colorScheme}`)
  // halfway down: the page is taller than the window, and the shot is of
  // the window scrolled to its middle, the head out of sight.
  const middle = await p.locator('.main').evaluate((m) => {
    m.scrollTo(0, (m.scrollHeight - m.clientHeight) / 2)
    return { scrolled: m.scrollTop, tall: m.scrollHeight, seen: m.clientHeight }
  })
  await p.waitForTimeout(100)
  const headGone = (await p.locator('article.detail h1').boundingBox()).y < 0
  check(middle.tall > middle.seen * 1.4 && middle.scrolled > 200 && headGone, `${colorScheme}: the busy project is taller than the window, and halfway down its head is out of sight: ${JSON.stringify(middle)}`)
  await p.screenshot({ path: `${t.dir}/shots/project-middle-${colorScheme}.png` })
  for (const summary of await p.locator('.disclosure > summary').all()) await summary.click()
  await p.waitForTimeout(200)
  await t.shot(p, `project-open-${colorScheme}`)
  const close = await t.page({ width: 1100, height: 760, colorScheme, scale: 2 })
  await open(close, `/#/p/${relay.id}`)
  await close.locator('.side').screenshot({ path: `${t.dir}/shots/project-tree-${colorScheme}.png` })
  await close.close()
  await open(p, `/#/p/${atlas.id}`)
  await t.shot(p, `project-small-${colorScheme}`)
  await p.goto(`${url}/#/c/${ids.retry}`)
  await p.locator('.conversation-head h1').waitFor()
  await p.locator('.session-details > summary').click()
  await p.locator('.conversation-head').screenshot({ path: `${t.dir}/shots/head-${colorScheme}.png` })
  for (const width of [1440, 360]) {
    await p.setViewportSize({ width, height: 900 })
    await open(p, `/#/p/${relay.id}`)
    await p.locator('.project-actions button[aria-label="New conversation"]').click()
    await p.locator('dialog[open]').waitFor()
    await p.waitForTimeout(400)
    await p.screenshot({ path: `${t.dir}/shots/dialog-new-${width}-${colorScheme}.png` })
    await p.keyboard.press('Escape')
    await p.locator('.version-label').click()
    await p.locator('dialog[open]').waitFor()
    await p.screenshot({ path: `${t.dir}/shots/dialog-about-${width}-${colorScheme}.png` })
    await p.keyboard.press('Escape')
  }
  await p.close()
}

// Suspend is at the foot of a page taller than the window. what comes of it is
// in view in the tab that pressed, and moves nobody in another.
{
  const presser = await t.page({ width: 1280, height: 720 })
  const reader = await t.page({ width: 1280, height: 720 })
  for (const p of [presser, reader]) await open(p, `/#/p/${relay.id}`)
  const suspend = (p) => p.getByRole('button', { name: 'Suspend project', exact: true })
  const scrollTo = (p, part) => p.locator('.main').evaluate((m, to) => m.scrollTo(0, (m.scrollHeight - m.clientHeight) * to), part)
  // how much of it the window leaves out, in pixels.
  const outOfView = async (p, selector) => {
    await p.locator(selector).waitFor()
    await p.waitForTimeout(300)
    const { y, height } = await p.locator(selector).boundingBox()
    return Math.round(Math.max(0, -y, y + height - 720))
  }
  // the row in the middle of a reader's window, and where it is now.
  const middleRow = (p) => p.locator('.project-conversations [data-conversation]').evaluateAll((rows) => rows.findIndex((r) => r.getBoundingClientRect().top > 330))
  const at = (p, row) => p.locator('.project-conversations [data-conversation]').nth(row).evaluate((r) => r.getBoundingClientRect().top)

  // the reader has been refused once itself, and has gone back to reading.
  await scrollTo(reader, 1)
  await suspend(reader).click()
  await reader.locator('.project-suspend [role="alert"]').waitFor()
  await scrollTo(reader, 0.5)
  const row = await middleRow(reader)
  const before = await at(reader, row)
  const stayed = async () => {
    await reader.waitForTimeout(300)
    return Math.abs((await at(reader, row)) - before) <= 1
  }

  const held = Promise.withResolvers()
  await presser.route('**/suspend', async (route) => {
    await held.promise
    await route.continue()
  }, { times: 1 })
  await scrollTo(presser, 1)
  await suspend(presser).click()
  const waiting = await outOfView(presser, '.project-suspend [role="status"]')
  check(waiting === 0, `pressed at the foot of a long page, what it is waiting for is in view (${waiting}px out)`)
  await scrollTo(presser, 0)
  held.resolve()
  const refusal = await outOfView(presser, '.project-suspend [role="alert"]')
  check(refusal === 0, `refused, the page shows why, from wherever it was scrolled meanwhile (${refusal}px out)`)

  // left and come back to before the answer.
  const again = Promise.withResolvers()
  await presser.route('**/suspend', async (route) => {
    await again.promise
    await route.continue()
  }, { times: 1 })
  await suspend(presser).click()
  await presser.locator('nav.sidebar .tree-item', { hasText: 'atlas' }).first().click()
  await until('atlas', async () => (await presser.locator('.main h1').first().innerText()) === 'atlas')
  await presser.goBack()
  await presser.locator('.project-suspend [role="status"]').waitFor()
  again.resolve()
  const late = await outOfView(presser, '.project-suspend [role="alert"]')
  check(late === 0, `and when the page was left and come back to (${late}px out)`)

  const request_id = (await convOf(ids.retry)).pending[0].id
  must((await api('POST', `/api/conversations/${ids.retry}/answer`, { request_id, decision: 'allow' })).status < 300, 'the request answered')
  must((await api('POST', `/api/conversations/${ids.e2e}/interrupt`)).status < 300, 'the work interrupted')
  for (const id of [ids.retry, ids.e2e]) await t.idle(id)
  await scrollTo(presser, 1)
  await suspend(presser).click()
  const done = await outOfView(presser, '.project-suspended')
  check(done === 0 && (await presser.locator('.project-head h1').boundingBox()).y >= 0, `suspended, the page shows it under the project's name (${done}px out)`)
  await reader.locator('.project-suspended').waitFor({ state: 'attached' })
  check(await stayed(), `a reader in another tab, refused once before, has not been moved (${before}, ${await at(reader, row)})`)
  await presser.getByRole('button', { name: 'Resume project', exact: true }).click()
  await suspend(reader).waitFor({ state: 'attached' })
  check(await stayed(), `nor by the project being resumed (${before}, ${await at(reader, row)})`)
  await presser.close()
  await reader.close()
}

await t.done()
