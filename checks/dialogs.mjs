// browser check: register, new conversation and adopt, against the fakes.
//
//   make checks SUITE=dialogs
//
// the register dialog's folder picker, over a projects root in the scratch
// HOME (projects_root ~/Repos): the field starting at the root and
// completing as it is typed, Tab completing; folders only, a git checkout
// marked, a dot-folder, a file and a link leading out of the root left out;
// clicking in and going up, the way up stopping at the root; a folder outside
// the root listing nothing; a registered folder marked, not entered, and
// refused when named; the name following the folder until it is changed; the
// keyboard; a folder picked and registered; and a path outside the root typed
// in full still registered.
//
// the opening prompt's @ list, from the checkout and a named directory:
// picking by key and by press, Escape, a change of harness and a launch.
//
// the adopt dialog: sessions for each harness's fake, made by launching
// conversations and removing them, which leaves their native sessions for
// discovery, and one still held by a conversation. at three widths, narrow,
// 1280 and wide: the dialog's size, every row laid out the same (the choice,
// the first prompt on up to two lines, how long ago with the exact time as
// its title, the id small on one line), newest first; each harness's count
// on its control and the held one counted; the filter; the look at a picked
// session for each harness, beside the list; the terminal warning, pi's
// saying it has no lock; and adopting. then a checkout with more sessions
// than a page of codex's list and more than fifty, seeded into the fakes'
// stores: every one listed, the filter by id and by first prompt, and the
// oldest of each adopted. it saves shots/register.png and
// shots/adopt-{narrow,1280,wide}.png.
import { mkdirSync, realpathSync, symlinkSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { seedThreads } from '../internal/harness/codex/fake/threads.mjs'
import { seedSessions } from '../internal/harness/pi/fake/sessions.mjs'
import { roomOK, rowRoom, suite } from './lib/mega.mjs'

const t = await suite('dialogs', { projectsRoot: '~/Repos', searchDirs: ['~/Screenshots'] })
const { url, check, until, api, convOf, readState } = t
const home = join(t.dir, 'home')
const text = async (loc) => ((await loc.textContent()) ?? '').replace(/\s+/g, ' ').trim()

// ---- the register dialog's picker ----
for (const dir of ['Repos/alpha/.git', 'Repos/alpha/inner', 'Repos/beta/.git', 'Repos/gamma', 'Repos/.hidden', 'Private/secret']) {
  mkdirSync(join(home, dir), { recursive: true })
}
writeFileSync(join(home, 'Repos', 'notes.txt'), 'a file, not a folder')
symlinkSync(join(home, 'Private'), join(home, 'Repos', 'link-out'))
check((await api('POST', '/api/projects', { name: 'Beta', checkout: join(home, 'Repos', 'beta') })).status === 201, 'beta is registered beforehand')

const page = await t.page({ width: 1280, height: 900 })
await page.goto(url)
// it waits for any register dialog still closing to be gone first: the
// service can confirm a registration before the page has closed the dialog
// that asked, and the next steps would find that one. it then waits for the
// field to hold the projects root, which the dialog fills in when its first
// listing arrives: if that lands between a fill's select-all of the empty
// field and its insert, the typed path is appended to the root, as
// "~/Repos//…/secret", which the service refuses.
const openRegister = async () => {
  await until('no register dialog open', async () => (await page.locator('dialog[open].register-dialog').count()) === 0)
  await page.getByRole('button', { name: 'Register a project' }).click()
  const dialog = page.locator('dialog[open].register-dialog')
  await dialog.waitFor()
  await until('the field at the projects root', async () => (await dialog.getByRole('textbox', { name: 'Checkout' }).inputValue()) === '~/Repos/')
  return dialog
}
let dialog = await openRegister()
const field = dialog.getByRole('textbox', { name: 'Checkout' })
const nameField = dialog.getByRole('textbox', { name: 'Name' })
const rows = () => dialog.locator('.folder-list [role=option]')
// a folder's note: none, looking, empty, or why nothing is listed.
const names = () => dialog.locator('.folder-list .folder-name').allTextContents()
const at = () => text(dialog.locator('.folder-at'))
const up = dialog.getByRole('button', { name: /^Up a folder/ })
await until('the root listed', async () => (await rows().count()) > 0)
check((await field.inputValue()) === '~/Repos/' && (await at()) === '~/Repos', `the field starts at the projects root: "${await field.inputValue()}"`)
check(
  JSON.stringify(await names()) === JSON.stringify(['alpha', 'beta', 'gamma']) && (await rows().nth(0).locator('.tag').textContent()) === 'git' && (await rows().nth(2).locator('.tag').count()) === 0,
  `folders only, a git checkout marked, no dot-folder, file or link leading out: ${JSON.stringify(await names())}`,
)
const beta = rows().nth(1)
check((await beta.getAttribute('aria-disabled')) === 'true' && (await text(beta)).includes('registered as Beta'), `a registered folder says so: "${await text(beta)}"`)
check(await up.isDisabled(), 'at the root, there is no way up')
await dialog.screenshot({ path: join(t.dir, 'shots', 'register.png') })

// completion as it is typed, and Tab.
await field.fill('~/Repos/ga')
await until('the completion', async () => JSON.stringify(await names()) === '["gamma"]')
check(true, 'typing completes from the service: only the folders that start that way')
await field.press('Tab')
await until('gamma completed', async () => (await field.inputValue()) === '~/Repos/gamma/')
check((await nameField.inputValue()) === 'gamma', `Tab completes the folder, and the name follows it: "${await nameField.inputValue()}"`)

// clicking in, going up, and the root not left.
await up.click()
await until('back at the root', async () => (await field.inputValue()) === '~/Repos/' && (await rows().count()) === 3)
await rows().filter({ hasText: 'alpha' }).click()
await until('inside alpha', async () => (await field.inputValue()) === '~/Repos/alpha/' && JSON.stringify(await names()) === '["inner"]')
check((await at()) === '~/Repos/alpha' && !(await up.isDisabled()), 'a click goes into a folder, and the way up is offered')
await up.click()
await until('up again', async () => (await field.inputValue()) === '~/Repos/')
await beta.click({ force: true })
check((await field.inputValue()) === '~/Repos/', 'a registered folder is not gone into')
await field.fill('~/')
await until('outside the root', async () => (await text(dialog.locator('.folder-note').first())).includes('outside the projects root'))
check(
  (await text(dialog.locator('.folder-note').first())).includes('outside the projects root') && (await rows().count()) === 0 && (await up.isDisabled()),
  `a folder outside the root lists nothing: "${await text(dialog.locator('.folder-note').first())}"`,
)
await field.fill('~/Repos/beta')
await until('beta named', async () => (await dialog.locator('p.error').count()) === 1)
check(
  (await text(dialog.locator('p.error'))) === 'This folder is already registered as Beta. Find that project in Search, where a suspended one is listed too.' && (await dialog.getByRole('button', { name: 'Register' }).isDisabled()),
  'naming a registered folder says so, and Register waits',
)

// the keyboard: Down into the list, arrows, Enter in, Left up.
await field.fill('~/Repos/')
await until('the root again', async () => (await rows().count()) === 3)
await field.press('ArrowDown')
await page.keyboard.press('ArrowDown')
await page.keyboard.press('ArrowDown')
const keyed = await dialog.locator('.folder-list [aria-selected=true] .folder-name').textContent()
await page.keyboard.press('Enter')
await until('in by Enter', async () => (await field.inputValue()) === '~/Repos/gamma/' && (await text(dialog.locator('.folder-note').first())) === 'No folders here.')
await page.keyboard.press('ArrowLeft')
check(keyed === 'gamma', 'arrows move through the folders')
await until('up by Left', async () => (await field.inputValue()) === '~/Repos/')
check(true, 'Enter goes into the folder, and Left comes back up')

// the name, changed by hand, stays; a folder picked is registered.
await rows().filter({ hasText: 'gamma' }).click()
await until('gamma picked', async () => (await field.inputValue()) === '~/Repos/gamma/')
await nameField.fill('the gamma project')
await up.click()
await rows().filter({ hasText: 'gamma' }).click()
check((await nameField.inputValue()) === 'the gamma project', 'a name changed by hand stays as the folder changes')
await dialog.getByRole('button', { name: 'Register' }).click()
await until('gamma registered', async () => (await readState()).projects.some((p) => p.name === 'the gamma project' && p.checkout === join(home, 'Repos', 'gamma')))
check(true, 'the folder picked is registered, with its name')

// a path outside the root, typed in full, is still registered.
dialog = await openRegister()
await dialog.getByRole('textbox', { name: 'Checkout' }).fill(join(home, 'Private', 'secret'))
await dialog.getByRole('button', { name: 'Register' }).click()
await until('secret registered', async () => (await readState()).projects.some((p) => p.checkout === join(home, 'Private', 'secret')))
check(true, 'a path outside the root typed in full is registered')
await page.close()

// ---- the opening prompt ----
const checkout = t.checkout('paths', { git: true })
for (let i = 10; i < 30; i++) writeFileSync(join(checkout, `notes ${i}.md`), '')
mkdirSync(join(home, 'Screenshots'))
const shot = join(home, 'Screenshots', 'first look.png')
writeFileSync(shot, '')
const paths = await t.register('paths', checkout)
const launch = await t.page({ width: 1280, height: 900 })
await launch.goto(`${url}/#/p/${paths.id}`)
const open = launch.getByRole('button', { name: 'New conversation' })
const d = launch.locator('dialog[open]')
const box = d.getByRole('textbox', { name: 'Opening prompt', exact: true })
const list = d.getByRole('listbox', { name: 'Paths in the checkout' })
const focus = () => box.evaluate((b) => b === document.activeElement)
// Make the model list land while the path list is open. The line saying
// the harness was asked goes away, moving the prompt up under the list.
let models
await launch.route((u) => u.pathname === `/api/projects/${paths.id}/models`, (route) => { models = route }, { times: 1 })
await open.click()
await box.fill('Read @notes')
await until('twenty paths in the checkout', async () => (await list.getByRole('option').count()) === 20)
await until('the held model request', () => models)
// Keep any premature launch from closing the dialog under the test.
const launches = `**/api/projects/${paths.id}/conversations`
let earlyLaunch = false
await launch.route(launches, (route) => {
  earlyLaunch = true
  return route.abort()
})
const waiting = await d.getByRole('button', { name: 'Waiting for the harness to list its models' }).isDisabled()
await box.press('Control+Enter')
await models.continue()
await until('the model list arrived', async () => (await d.getByRole('combobox', { name: 'Model' }).isEnabled()))
await launch.unroute(launches)
check(waiting && !earlyLaunch && await list.isVisible() && (await box.inputValue()) === 'Read @notes',
  'while Launch waits for models, Ctrl+Enter sends no request and leaves the list and prompt alone')
const fits = () => d.evaluate((dialog) => {
  const panel = dialog.querySelector('.path-list').getBoundingClientRect()
  const inside = dialog.getBoundingClientRect()
  const pick = dialog.querySelector('[aria-selected=true]').getBoundingClientRect()
  const prompt = dialog.querySelector('textarea').getBoundingClientRect()
  return panel.top >= inside.top && panel.bottom <= prompt.top && panel.left >= inside.left && panel.right <= inside.right
    && pick.top >= panel.top && pick.bottom <= panel.bottom
})
check(await fits(), 'when the model list arrives the path list stays above the prompt, with the first pick in view')
await d.screenshot({ path: join(t.dir, 'shots', 'opening-paths.png') })
await box.press('ArrowUp')
const last = list.getByRole('option', { selected: true })
check((await text(last)) === 'notes 29.md' && (await box.getAttribute('aria-activedescendant')) === (await last.getAttribute('id')) && await fits(),
  'Up wraps to the last path, in view and named by the prompt')
const pathRooms = await Promise.all((await list.getByRole('option').all()).map(rowRoom))
check(pathRooms.every((r) => roomOK(r) && r.scrolls), `the scrolling path list gives each row's highlight 10px either side, its scroll bar at the edge: ${JSON.stringify(pathRooms[0])}`)
await box.press('Enter')
const first = 'Read @"notes 29.md" '
check((await box.inputValue()) === first && await focus() && !(await list.isVisible()), 'Enter picks for Claude, quoting whitespace and keeping focus')
await launch.keyboard.type('and @notes')
await list.waitFor()
await box.press('Escape')
check(!(await list.isVisible()) && await focus() && (await box.inputValue()) === first + 'and @notes', 'Escape leaves the dialog open and the prompt alone')
await box.press('Escape')
await d.waitFor({ state: 'detached' })
check(true, 'a second Escape closes the dialog')

await launch.setViewportSize({ width: 360, height: 540 })
await open.click()
await box.fill('Read @notes')
await list.waitFor()
check(await fits(), 'the list fits in a narrow, scrolling dialog')
await list.getByRole('option', { name: 'notes 10.md' }).click()
const kept = 'Read @"notes 10.md" '
await d.getByRole('combobox', { name: 'Harness' }).selectOption('codex')
check((await box.inputValue()) === kept, 'switching harness leaves the earlier pick alone')
await box.press('End')
await launch.keyboard.type('and @~/Screenshots/')
await d.getByRole('option', { name: '~/Screenshots/first look.png' }).click()
check((await box.inputValue()) === kept + 'and ' + shot + ' ' && await focus(), 'pressing a named path inserts its bare absolute path for Codex')
await launch.keyboard.type('then @notes')
await list.waitFor()
const sent = kept + 'and ' + shot + ' then @notes'
await d.getByRole('button', { name: 'Launch', exact: true }).waitFor()
await box.press('Control+Enter')
await launch.waitForURL(/#\/c\//)
const launched = launch.url().split('/').at(-1)
await t.idle(launched)
const events = (await api('GET', `/api/conversations/${launched}/events?turns=1`)).body.events
check((await convOf(launched)).harness === 'codex' && events.find((ev) => ev.kind === 'user')?.text === sent,
  'Ctrl+Enter launches with the prompt as typed even with the list open')
await launch.close()

// ---- the adopt dialog ----
const P = await t.register('sessions', t.checkout('sessions', { git: true }))
const prompts = {
  claude: [
    'Refactor the event log index so a read by turns never splits a tool call from its result, and add a test that covers a turn imported from a terminal, where the prompt has no turn_end before it and a tool call waits for its result.',
    'Why does the activity line say "Working" after the turn ended?',
    'short one',
  ],
  codex: ['Profile the history read on a twenty thousand event log and report where the time goes, with numbers.', 'tidy the Makefile'],
  pi: ["Summarise this week's notes into a short changelog entry, newest first.", 'echo hello'],
}
const leave = async (harness, prompt) => {
  const id = (await t.launch(P.id, harness, prompt)).id
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/release`)
  await until(`${harness} released`, async () => (await convOf(id)).state === 'none')
  const removed = await api('DELETE', `/api/conversations/${id}`)
  if (removed.status !== 204) throw new Error(`removing: ${removed.status}`)
}
for (const [harness, list] of Object.entries(prompts)) {
  for (const prompt of list) {
    await leave(harness, prompt)
    // a moment apart, so newest first is an order.
    await new Promise((r) => setTimeout(r, 1100))
  }
}
// one held by a conversation: discovery leaves it out and counts it.
const held = (await t.launch(P.id, 'claude', 'a session a conversation still holds')).id
await t.idle(held)

const widths = [
  ['narrow', 700],
  ['1280', 1280],
  ['wide', 1920],
]
for (const [label, width] of widths) {
  const p = await t.page({ width, height: 900 })
  await p.goto(`${url}/#/p/${P.id}`)
  await p.getByRole('button', { name: /Adopt a session/ }).click()
  const d = p.locator('dialog[open].adopt-dialog')
  await d.waitFor()
  const choice = (h) => d.locator('.harness-choice', { hasText: h })
  await until(`the counts at ${label}`, async () => (await text(choice('Claude Code').locator('.count'))) === '3' && (await text(choice('Codex').locator('.count'))) === '2' && (await text(choice('pi').locator('.count'))) === '2')
  check(true, `${label}: each harness's control shows its mark and its count: Claude Code 3, Codex 2, pi 2`)
  const box = await d.boundingBox()
  check(
    box.width >= Math.min(1120, width - 32) - 8 && box.height >= Math.min(880, 900 - 32) - 8,
    `${label}: the dialog is wide and most of the window's height: ${Math.round(box.width)}×${Math.round(box.height)}`,
  )
  const counts = await text(d.locator('[data-counts]'))
  check(counts.includes('3 sessions no conversation holds') && counts.includes('1 left out because a conversation already holds it'), `${label}: the held session is counted: "${counts}"`)
  const layout = await d.locator('label.session-row').evaluateAll((labels) =>
    labels.map((l) => {
      const lines = (e) => e.getClientRects().length
      const height = (e) => Math.round(e.getBoundingClientRect().height)
      const lh = parseFloat(getComputedStyle(l.querySelector('.session-preview')).lineHeight)
      return {
        preview: l.querySelector('.session-preview').textContent,
        previewLines: Math.round(height(l.querySelector('.session-preview')) / lh),
        agoLines: lines(l.querySelector('.session-ago')),
        agoTitle: l.querySelector('.session-ago').getAttribute('title') ?? '',
        idLines: lines(l.querySelector('.session-id')),
        radio: Math.round(l.querySelector('input').getBoundingClientRect().width),
      }
    }),
  )
  t.say(`  ${label}: ${JSON.stringify(layout.map(({ preview, ...rest }) => rest))}`)
  check(
    layout.length === 3 && layout.every((r) => r.previewLines >= 1 && r.previewLines <= 2 && r.agoLines === 1 && r.idLines === 1 && r.radio > 0 && r.agoTitle !== ''),
    `${label}: every row lays out the same: the first prompt on up to two lines, how long ago on one with the exact time as its title, the id on one`,
  )
  check(
    JSON.stringify(layout.map((r) => r.preview)) === JSON.stringify([...prompts.claude].reverse()),
    `${label}: newest first`,
  )
  // the filter.
  await d.getByRole('searchbox', { name: /Filter the sessions/ }).fill('event log')
  await until(`${label}: filtered`, async () => (await d.locator('label.session-row').count()) === 1)
  check((await text(d.locator('[data-counts]'))).includes('1 matching'), `${label}: the filter narrows the rows by first prompt`)
  await d.getByRole('searchbox', { name: /Filter the sessions/ }).fill('')
  // the look, for each harness's fake.
  for (const [harnessLabel, harness] of [
    ['Claude Code', 'claude'],
    ['Codex', 'codex'],
    ['pi', 'pi'],
  ]) {
    await choice(harnessLabel).click()
    const row = d.locator('label.session-row').last()
    await until(`${label}: ${harness}'s rows`, async () => (await d.locator('label.session-row').count()) === prompts[harness].length)
    await row.click()
    const look = d.locator('.session-look')
    await until(`${label}: ${harness}'s look`, async () => (await look.locator('h3').count()) > 0)
    const said = await text(look)
    check(said.startsWith('Began with') && said.includes(prompts[harness][0].slice(0, 40)), `${label}: ${harness}: picking a row shows how it began`)
    const warning = await text(d.locator('.adopt-foot p.muted'))
    check(harness === 'pi' ? warning.startsWith('pi has no lock') : warning.startsWith('Close any terminal'), `${label}: ${harness}: the terminal warning${harness === 'pi' ? ', saying pi has no lock' : ''}`)
    if (harness === 'claude') {
      const beside = await p.evaluate(() => {
        const list = document.querySelector('.session-list').getBoundingClientRect()
        const lookBox = document.querySelector('.session-look').getBoundingClientRect()
        return lookBox.left >= list.right - 1 ? 'beside' : lookBox.top >= list.bottom - 1 ? 'below' : 'overlapping'
      })
      check(beside === (width < 760 ? 'below' : 'beside'), `${label}: the look is ${beside} the list`)
      await p.screenshot({ path: join(t.dir, 'shots', `adopt-${label}.png`) })
    }
  }
  await p.close()
}

// adopting: the picked session becomes a conversation.
const ap = await t.page({ width: 1280, height: 900 })
await ap.goto(`${url}/#/p/${P.id}`)
await ap.getByRole('button', { name: /Adopt a session/ }).click()
const ad = ap.locator('dialog[open].adopt-dialog')
await until('the sessions to adopt', async () => (await ad.locator('label.session-row').count()) === 3)
await ad.locator('label.session-row', { hasText: 'short one' }).click()
await ad.getByRole('textbox', { name: 'Name' }).fill('adopted from the dialog')
await ad.getByRole('button', { name: 'Adopt' }).click()
await until('adopted', async () => (await readState()).conversations.some((c) => c.name === 'adopted from the dialog' && c.harness === 'claude'))
check(true, 'adopting binds the picked session to a new conversation')

// a checkout with more sessions than a page of codex's list, and more than
// the fifty mega used to keep: each harness's fake store is seeded directly,
// by the helper beside its fake, the oldest first. codex's threads are
// created three to a second, the newest two alone in theirs, so the first
// page of 100 ends inside a second, and a list read by creation time loses a
// thread there, as codex's does.
const manyPath = t.checkout('many', { git: true })
const M = await t.register('many', manyPath)
const base = Math.floor(Date.now() / 1000) - 86400 * 30
const codexIDs = seedThreads(
  home,
  realpathSync(manyPath),
  Array.from({ length: 130 }, (_, i) => ({ preview: `codex thread ${i}`, createdAt: base + Math.floor((i + 1) / 3), updatedAt: base + i * 60 })),
)
const piIDs = seedSessions(
  home,
  manyPath,
  Array.from({ length: 120 }, (_, i) => ({ prompt: `pi session ${i}`, at: new Date((base + i * 60) * 1000) })),
)
const mp = await t.page({ width: 1280, height: 900 })
await mp.goto(`${url}/#/p/${M.id}`)
await mp.getByRole('button', { name: /Adopt a session/ }).click()
const md = mp.locator('dialog[open].adopt-dialog')
const mchoice = (h) => md.locator('.harness-choice', { hasText: h })
await until('the many sessions counted', async () => (await text(mchoice('Codex').locator('.count'))) === '130' && (await text(mchoice('pi').locator('.count'))) === '120')
check(true, 'a checkout past one page of codex’s list and past fifty sessions lists every one: Codex 130, pi 120')
const filter = md.getByRole('searchbox', { name: 'Filter the sessions by their first prompt or id' })
check((await filter.getAttribute('placeholder')) === 'Filter by first prompt or id', 'the filter says it matches a first prompt or an id')
for (const [label, harness, ids, prefix] of [
  ['Codex', 'codex', codexIDs, 'codex thread'],
  ['pi', 'pi', piIDs, 'pi session'],
]) {
  await mchoice(label).click()
  await until(`${harness}'s rows`, async () => (await md.locator('label.session-row').count()) === ids.length)
  const last = await text(md.locator('label.session-row').last().locator('.session-preview'))
  check(last === `${prefix} 0`, `${harness}: the oldest session is listed, last: "${last}"`)
  // an id pasted whole, as copied from a conversation's header.
  await filter.fill(ids[57])
  await until(`${harness}: filtered by id`, async () => (await md.locator('label.session-row').count()) === 1)
  check((await text(md.locator('label.session-row .session-id'))) === ids[57] && (await text(md.locator('[data-counts]'))).includes('1 matching'), `${harness}: an id typed into the filter leaves that session’s row`)
  await filter.fill(`${prefix} 11`)
  await until(`${harness}: filtered by prompt`, async () => (await md.locator('label.session-row').count()) === 11)
  check(true, `${harness}: a first prompt still filters: "${prefix} 11" leaves 11 and 110 to 119`)
  await filter.fill('no such session anywhere')
  await until(`${harness}: nothing matching`, async () => (await md.locator('label.session-row').count()) === 0)
  check((await text(md.locator('.session-list'))).includes('No session’s first prompt or id matches.'), `${harness}: with nothing matching, the empty line names a first prompt or an id`)
  await filter.fill('')
  // the oldest, adopted.
  await until(`${harness}'s rows again`, async () => (await md.locator('label.session-row').count()) === ids.length)
  await md.locator('label.session-row').last().click()
  await md.getByRole('textbox', { name: 'Name' }).fill(`the oldest ${harness} session`)
  await md.getByRole('button', { name: 'Adopt' }).click()
  await until(`${harness}: the oldest adopted`, async () => (await readState()).conversations.some((c) => c.name === `the oldest ${harness} session` && c.harness === harness && c.native_id === ids[0]))
  check(true, `${harness}: the oldest session in the checkout is adopted`)
  if (harness === 'codex') {
    await mp.goto(`${url}/#/p/${M.id}`)
    await mp.getByRole('button', { name: /Adopt a session/ }).click()
    await until('pi offered again', async () => (await mchoice('pi').count()) === 1)
  }
}
await mp.close()

await t.done()
