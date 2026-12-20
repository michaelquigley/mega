// browser check: workspaces, against the fakes.
//
//   make checks SUITE=workspaces
//
// three named workspaces, music, hq and demo, over five projects: atlas in
// music and hq, starred only in music; tune in music alone; memo in hq
// alone; stage in demo alone; and loose, in none, which only all projects
// shows. chorus, in tune, and notes, in memo, wait on a request each.
//
// it covers the switcher on the panel and beside the rail, its order, its
// check and its links, its squares for the workspaces that need the
// operator, only while it is open and whatever the option, its rows' room
// and its two glyphs, an ordinary press switching in place and a modified
// one opening the workspace in a new tab with nothing selected, Back
// following the address; folds kept by workspace, all projects and a fresh
// tab apart, a link revealing its project only where it opens; each
// workspace's last conversation in the tab, reopened by a switch with its
// draft and its tree left alone, from the panel and the rail, after a
// reload, all projects apart, and nothing when it has left the workspace;
// Ctrl+| from the page, the reply box and the rail,
// again to close, and nothing in a dialog; the panel and the rail showing
// the workspace's projects with their stars there, the rail falling back to
// every project while none is starred; what waits, inside and outside, with
// "Show activity outside this workspace" on and off, in the needs-you list,
// the switcher's square, title and name on the panel and the rail, Ctrl+/,
// the rail's count, the tab's title and mark, a shared project counted as
// the workspace's own, the colour of the switcher's squares and the rail's
// count, a request's while any in its scope asks and unread's while all is
// output (the card's worked example, through each change), and an armed
// shutdown waiting on a project outside; the management page, membership, stars and the
// option saved at once, all projects' stars alone changeable, a rename and a
// delete; a new workspace, blank, and its empty displays; registration into
// the tab's workspace and into all projects; Project settings' Workspaces
// boxes and its star; a second browser following each change; nothing
// carried over a switch, a shared conversation included, an excluded one
// leaving the pane, output on it left unread, and verse opened by a switch
// only where the tab last showed it; a draft kept in its tab while another tab
// opens demo; demo's first paint showing nothing outside it; a bookmark
// after a rename and after a delete; and the switcher at 200px.
//
// what it saves, for an eye to judge, in shots/:
//   workspace-manage-{light,dark}.png     music's management page
//   workspace-panel-{light,dark}.png      the side panel on music, the
//                                         switcher marked for notes, outside
//   workspace-switcher-{light,dark}.png   the switcher open on the panel
//   workspace-rail-{light,dark}.png       the rail on music, marked the same
//   workspace-rail-switcher-{light,dark}.png  the switcher open beside it
//   workspace-rail-unread-{light,dark}.png  the rail on music with two
//                                         unread there, a blue count, and a
//                                         request outside
//   workspace-rail-outside-unread.png     the same with only output outside
//   workspace-200.png                     the switcher at 200px, a long name
import { roomOK, rowRoom, suite } from './lib/mega.mjs'

const t = await suite('workspaces', { megaName: 'workspaces-check' })
const { url, check, must, until, api, convOf, readState } = t

const reg = async (name) => t.register(name, t.checkout(name))
const atlas = await reg('atlas')
const tune = await reg('tune')
const memo = await reg('memo')
const stage = await reg('stage')
const loose = await reg('loose')

const made = async (name) => {
  const r = await api('POST', '/api/workspaces', { name })
  must(r.status === 201, `${name} made: ${r.status} ${JSON.stringify(r.body)}`)
  return r.body
}
const music = await made('music')
const hq = await made('hq')
const demo = await made('demo')
const join = async (w, p) => must((await api('PUT', `/api/workspaces/${w.id}/projects/${p.id}`)).status === 200, `${p.name} joins ${w.name}`)
await join(music, atlas)
await join(music, tune)
await join(hq, atlas)
await join(hq, memo)
await join(demo, stage)
must((await api('PATCH', `/api/workspaces/${music.id}/projects/${atlas.id}`, { starred: true })).status === 200, 'atlas starred in music')

const conversation = async (p, name) => {
  const c = await t.launch(p.id, 'claude', 'echo\nhello', { name })
  await t.idle(c.id)
  await api('POST', `/api/conversations/${c.id}/read`, { seq: (await convOf(c.id)).last_seq })
  return c.id
}
const maps = await conversation(atlas, 'maps')
const legend = await conversation(atlas, 'legend')
const chorus = await conversation(tune, 'chorus')
const verse = await conversation(tune, 'verse')
const notes = await conversation(memo, 'notes')
const rehearsal = await conversation(stage, 'rehearsal')
const odds = await conversation(loose, 'odds')
const prompt = async (id, text) => must((await api('POST', `/api/conversations/${id}/prompt`, { text })).status === 202, `prompting ${id} with ${JSON.stringify(text)}`)
await prompt(chorus, 'ask')
await prompt(notes, 'ask')
await until('chorus and notes waiting', async () => (await convOf(chorus)).pending.length === 1 && (await convOf(notes)).pending.length === 1)

const at = (id, hash = '') => (id === null ? `${url}/${hash}` : `${url}/?workspace=${id}${hash}`)
const open = async (p, address) => {
  await p.goto(address)
  await p.locator('.side-foot .stream-connected').waitFor()
}
const settle = (p) => p.waitForTimeout(250)
const shownProjects = (p) => p.locator('.projects .project-item .tree-label').allTextContents()
const starredShown = (p) => p.locator('.projects .starred-group .project-item .tree-label').allTextContents()
const face = (p) => p.locator('.workspace-line .workspace-switch')
const faceName = (p) => p.locator('.workspace-line .workspace-switch-name').textContent()
const pop = (p) => p.getByRole('dialog', { name: 'Workspaces' })
const choicesOf = (p) =>
  pop(p)
    .locator('.workspace-choice')
    .evaluateAll((as) => as.map((a) => ({ name: a.querySelector('.workspace-choice-name').textContent, current: a.getAttribute('aria-current') === 'true', href: a.getAttribute('href') })))
const choice = (p, name) => pop(p).locator('.workspace-choice', { has: p.locator('.workspace-choice-name', { hasText: new RegExp(`^${name}$`) }) })
const switchKey = (p) => p.keyboard.press('Control+Shift+Backslash')
const head = (p) => p.locator('.conversation-head h1')
const waitingNames = (p) => p.locator('.needs-you > ul .tree-label').allTextContents()
// whether the needs-you list says anything of what waits elsewhere; the
// switcher's square says it now, and the list holds the workspace's alone.
const elsewhere = async (p) => (await p.locator('.needs-you', { hasText: 'elsewhere' }).count()) > 0
const rail = (p) => p.locator('nav.rail')
const railNow = (p) =>
  rail(p).evaluate((r) => ({
    marks: [...r.querySelectorAll('.rail-mark')].map((m) => m.getAttribute('aria-label').split(/[:,.]/)[0]),
    count: r.querySelector('.rail-count')?.textContent ?? null,
    plus: /\+\d/.test(r.innerText),
    title: r.querySelector('.rail-count')?.getAttribute('title') ?? null,
  }))
const collapse = async (p) => {
  await p.keyboard.press('Control+Quote')
  await rail(p).waitFor()
}
const expand = async (p) => {
  await p.keyboard.press('Control+Quote')
  await p.locator('nav.sidebar').waitFor()
}
const memberOf = async (w, p) => (await readState()).workspaces.find((x) => x.id === w.id)?.members.find((m) => m.project_id === p.id)
const needsYouMark = 'data:image/svg+xml,' + encodeURIComponent(await (await fetch(`${url}/favicon-needs-you.svg`)).text())
// the colour of a mark, from one made for the purpose: a request's square,
// the colour for waiting, or unread's dot, the accent.
const markColour = (p, kind) =>
  p.evaluate((kind) => {
    const s = document.createElement('span')
    s.className = `mark mark-${kind}`
    document.body.append(s)
    const colour = getComputedStyle(s).backgroundColor
    s.remove()
    return colour
  }, kind)
const waitingColour = (p) => markColour(p, 'request')
// which mark's colour a colour is: request, unread, or the colour itself.
const kindOf = async (p, colour) => (colour === (await markColour(p, 'request')) ? 'request' : colour === (await markColour(p, 'unread')) ? 'unread' : colour)
// the switcher's face, on the panel or the rail, as it shows: the square for
// what waits outside, its size, corners and colour, where it sits against
// the layers glyph's upper right, and the face's title and accessible name.
const switcherNow = (p) =>
  p.locator('.workspace-switch').evaluate((b) => {
    const m = b.querySelector('.workspace-glyph .workspace-outside-mark')
    const g = b.querySelector('.workspace-glyph .icon').getBoundingClientRect()
    const r = m?.getBoundingClientRect()
    const css = m && getComputedStyle(m)
    return {
      square: !!m,
      look: m ? [css.width, css.height, css.borderRadius, css.backgroundColor] : null,
      at: r ? [Math.round(r.right - g.right), Math.round(r.top - g.top)] : null,
      title: b.getAttribute('title'),
      label: b.getAttribute('aria-label'),
    }
  })
// whether the switcher says what waits outside as it should: with n waiting
// there, a 7px square with 1px corners, in the colour of a request's mark
// while one of them asks and of unread's while all is output, 3px past the
// glyph's right and 2px above it, and the count after its name and key in
// both title and accessible name; with none, no square and no count.
const switcherSays = async (p, name, n, kind = 'request') => {
  const s = await switcherNow(p)
  const label = `${name}. Switch workspace (Ctrl+|)${n > 0 ? `. ${n} waiting outside this workspace` : ''}`
  const look = n > 0 ? JSON.stringify(s.look) === JSON.stringify(['7px', '7px', '1px', await markColour(p, kind)]) && JSON.stringify(s.at) === '[3,-2]' : s.look === null
  return { ok: s.square === n > 0 && look && s.title === label && s.label === label, said: s }
}
// the open list as it shows: each row's name, its square and what it says,
// where the name and the square sit, its check, the room either side of its
// highlight, and the two glyphs under the divider; and the colours of a
// request's mark and of unread's.
const menuNow = async (p) => {
  const rows = await pop(p)
    .locator('.workspace-choice')
    .evaluateAll((as) =>
      as.map((a) => {
        const square = a.querySelector('.workspace-needs .mark-needs-you')
        const name = a.querySelector('.workspace-choice-name')
        return {
          name: name.textContent,
          square: !!square,
          title: square?.getAttribute('title') ?? null,
          description: a.getAttribute('aria-description'),
          colour: square ? getComputedStyle(square).backgroundColor : null,
          checked: !!a.querySelector('.workspace-choice-name ~ .icon'),
          current: a.getAttribute('aria-current') === 'true',
          nameX: Math.round(name.getBoundingClientRect().left),
          slotX: Math.round(a.querySelector('.workspace-needs').getBoundingClientRect().left),
        }
      }),
    )
  const rooms = await Promise.all((await pop(p).locator('.workspace-choice').all()).map(rowRoom))
  const actions = await pop(p)
    .locator('.workspace-actions button')
    .evaluateAll((bs) => {
      const line = bs[0].parentElement.getBoundingClientRect()
      return bs.map((b) => {
        const r = b.getBoundingClientRect()
        return { name: b.getAttribute('aria-label'), title: b.getAttribute('title'), words: b.innerText.trim(), top: Math.round(r.top), left: r.left - line.left, right: line.right - r.right }
      })
    })
  return { rows, rooms, actions, waiting: await waitingColour(p), unread: await markColour(p, 'unread') }
}
const marked = (menu) => menu.rows.filter((r) => r.square).map((r) => r.name)
// the marked rows, each with what its square's colour says waits there.
const markedAs = (menu) => menu.rows.filter((r) => r.square).map((r) => `${r.name}: ${r.colour === menu.waiting ? 'request' : r.colour === menu.unread ? 'unread' : r.colour}`)
// the list's look, whatever is marked: the names and the squares' places
// each in one line, a square only where its row says "Needs you", in the
// colour of a request's mark or unread's, the current one alone checked, 10px either side of
// every highlight, and Manage and New as two glyphs, named and titled,
// side by side and centred.
const menuLooks = (menu, current) =>
  new Set(menu.rows.map((r) => r.nameX)).size === 1 &&
  new Set(menu.rows.map((r) => r.slotX)).size === 1 &&
  menu.rows.every((r) => (r.square ? r.title === 'Needs you' && r.description === 'Needs you' && (r.colour === menu.waiting || r.colour === menu.unread) : r.description === null)) &&
  JSON.stringify(menu.rows.filter((r) => r.checked || r.current).map((r) => r.name)) === JSON.stringify([current]) &&
  menu.rows.find((r) => r.name === current).checked &&
  menu.rooms.every(roomOK) &&
  JSON.stringify(menu.actions.map((a) => [a.name, a.title, a.words])) === '[["Manage workspace","Manage workspace",""],["New workspace","New workspace",""]]' &&
  menu.actions[0].top === menu.actions[1].top &&
  Math.abs(menu.actions[0].left - menu.actions[1].right) <= 1
const tabNow = (p) => p.evaluate(() => ({ title: document.title, icon: document.querySelector('link[rel="icon"]').getAttribute('href') }))

// the screenshots, each palette: the management page, the panel, the
// switcher open on it, the rail, and the switcher beside the rail.
const menus = []
for (const colorScheme of ['light', 'dark']) {
  const p = await t.page({ width: 1280, height: 760, colorScheme })
  await open(p, at(music.id, '#/w'))
  await p.locator('.workspace-page h1', { hasText: /^music$/ }).waitFor()
  await p.locator('.projects .project-item').first().waitFor()
  await p.screenshot({ path: `${t.dir}/shots/workspace-manage-${colorScheme}.png` })
  await p.goto(at(music.id, `#/c/${maps}`))
  await head(p).waitFor()
  await p.locator('.side').screenshot({ path: `${t.dir}/shots/workspace-panel-${colorScheme}.png` })
  await switchKey(p)
  await pop(p).waitFor()
  menus.push({ where: `panel, ${colorScheme}`, menu: await menuNow(p) })
  await p.screenshot({ path: `${t.dir}/shots/workspace-switcher-${colorScheme}.png`, clip: { x: 0, y: 0, width: 640, height: 440 } })
  await p.keyboard.press('Escape')
  await collapse(p)
  await p.screenshot({ path: `${t.dir}/shots/workspace-rail-${colorScheme}.png`, clip: { x: 0, y: 0, width: 480, height: 440 } })
  await rail(p).locator('.rail-switch').click()
  await pop(p).waitFor()
  menus.push({ where: `rail, ${colorScheme}`, menu: await menuNow(p) })
  await p.screenshot({ path: `${t.dir}/shots/workspace-rail-switcher-${colorScheme}.png`, clip: { x: 0, y: 0, width: 480, height: 440 } })
  await p.keyboard.press('Escape')
  await expand(p)
  await p.close()
}
check(true, 'the management page, the panel, the rail and the switcher on each saved in both palettes')
// chorus waits in music and notes in hq, each on a request: their rows and
// all projects are marked in a request's colour, demo is not, on the panel
// and beside the rail, in each palette.
for (const { where, menu } of menus) {
  check(
    JSON.stringify(markedAs(menu)) === '["all projects: request","hq: request","music: request"]' && menuLooks(menu, 'music'),
    `${where}: all projects, hq and music marked for a request, demo not; names and squares aligned, music checked, 10px either side, Manage and New as two glyphs: ${JSON.stringify(menu)}`,
  )
}

const page = await t.page({ width: 1280, height: 900 })

// music: its projects, atlas starred there, and what waits in it and
// outside it.
await open(page, at(music.id))
await until('music shown', async () => JSON.stringify(await shownProjects(page)) === '["atlas","tune"]')
check(JSON.stringify(await starredShown(page)) === '["atlas"]' && (await faceName(page)) === 'music', 'music shows atlas and tune, atlas starred there, and the switcher names music')
const musicFace = await switcherSays(page, 'music', 1)
check(
  JSON.stringify(await waitingNames(page)) === '["chorus"]' && !(await elsewhere(page)) && musicFace.ok,
  `the needs-you list holds chorus alone, with no line for notes, waiting outside; a square at the switcher's layers glyph marks it, counted in its title and name: ${JSON.stringify([await waitingNames(page), musicFace.said])}`,
)
check((await page.locator('.workspace-page').count()) === 0 && (await head(page).count()) === 0, 'an address naming only the workspace selects nothing')
await until('the tab title', async () => (await tabNow(page)).title.startsWith('music · '))
const tab = await tabNow(page)
check(tab.title === 'music · (2) mega · workspaces-check' && tab.icon === needsYouMark, `the tab's title leads with music and counts everything waiting, outside too, with the gold mark: "${tab.title}"`)

// the switcher: all projects first, the named by name, music checked, each a
// link to its address; then Manage and New.
await face(page).click()
await pop(page).waitFor()
const listed = await choicesOf(page)
check(
  JSON.stringify(listed.map((c) => c.name)) === '["all projects","demo","hq","music"]' && JSON.stringify(listed.map((c) => c.current)) === '[false,false,false,true]',
  `the switcher lists all projects, then demo, hq and music by name, music checked: ${JSON.stringify(listed)}`,
)
check(
  JSON.stringify(listed.map((c) => c.href)) === JSON.stringify(['/', `/?workspace=${demo.id}`, `/?workspace=${hq.id}`, `/?workspace=${music.id}`]),
  `each choice links to its workspace's address, with nothing selected: ${JSON.stringify(listed.map((c) => c.href))}`,
)
// its two glyphs act, each closing the list: Manage on music's own page, New
// on the page that makes one.
await pop(page).getByRole('button', { name: 'Manage workspace' }).click()
await until("music's page", async () => page.url() === at(music.id, '#/w') && (await pop(page).count()) === 0)
await face(page).click()
await pop(page).getByRole('button', { name: 'New workspace' }).click()
await until('the page that makes one', async () => page.url() === at(music.id, '#/w/new') && (await pop(page).count()) === 0)
check(true, "after the list, Manage workspace opens music's page and New workspace the page that makes one, each closing the list")

// a modified press opens the workspace in a new tab, with nothing selected,
// and this tab stays where it was.
await page.goto(at(music.id, `#/c/${maps}`))
await head(page).waitFor()
await face(page).click()
const [opened] = await Promise.all([page.context().waitForEvent('page'), choice(page, 'demo').click({ modifiers: ['Control'] })])
await opened.waitForLoadState()
await opened.locator('.side-foot .stream-connected').waitFor()
await until('demo in the new tab', async () => JSON.stringify(await shownProjects(opened)) === '["stage"]')
check(new URL(opened.url()).search === `?workspace=${demo.id}` && new URL(opened.url()).hash === '' && (await head(opened).count()) === 0, `a Ctrl+press opens demo in a new tab with nothing selected: ${opened.url()}`)
check(page.url() === at(music.id, `#/c/${maps}`) && (await faceName(page)) === 'music', 'and this tab stays on music, maps open')
await opened.close()
await page.keyboard.press('Escape')

// an ordinary press switches in place. nothing carries over: maps, in
// atlas, is in hq too, but hq has shown nothing in this tab, so the pane
// clears.
await face(page).click()
await choice(page, 'hq').click()
await until('hq', async () => (await faceName(page)) === 'hq')
check(page.url() === at(hq.id) && (await head(page).count()) === 0 && (await pop(page).count()) === 0, `switching to hq in place clears the pane, though maps is in both, and closes the list: ${page.url()}`)
await until('hq shown', async () => JSON.stringify(await shownProjects(page)) === '["atlas","memo"]')
check((await starredShown(page)).length === 0, 'hq shows atlas and memo, neither starred there')
const hqFace = await switcherSays(page, 'hq', 1)
check(JSON.stringify(await waitingNames(page)) === '["notes"]' && !(await elsewhere(page)) && hqFace.ok, `its needs-you list holds notes, and the switcher's square and count say chorus waits outside: ${JSON.stringify(hqFace.said)}`)

// the rail on hq, which stars none: a ring for every project.
await collapse(page)
const hqRail = await railNow(page)
const hqRailFace = await switcherSays(page, 'hq', 1)
check(
  JSON.stringify(hqRail.marks) === '["atlas","memo"]' && hqRail.count === '1' && !hqRail.plus && hqRail.title === '1 conversation needs you. Open the next (Ctrl+/)' && hqRailFace.ok,
  `on the rail, with nothing starred in hq, a ring for each of its projects, its count and title hq's alone, and the switcher's square and count for chorus: ${JSON.stringify([hqRail, hqRailFace.said])}`,
)
await rail(page).locator('.rail-switch').click()
await pop(page).waitFor()
await choice(page, 'music').click()
await until('music from the rail', async () => new URL(page.url()).search === `?workspace=${music.id}`)
const musicRail = await railNow(page)
check(
  (await rail(page).count()) === 1 && JSON.stringify(musicRail.marks) === '["atlas"]' && page.url() === at(music.id, `#/c/${maps}`) && (await head(page).textContent()) === 'maps',
  `from the rail's switcher, music, the rail still collapsed, its one starred project ringed, and maps, its last, open again: ${JSON.stringify(musicRail)} ${page.url()}`,
)
await expand(page)

// Back follows the address, to hq and back.
await page.goBack()
await until('back to hq', async () => (await faceName(page)) === 'hq' && JSON.stringify(await shownProjects(page)) === '["atlas","memo"]')
check(page.url() === at(hq.id) && (await head(page).count()) === 0, `Back returns to hq, nothing open: ${page.url()}`)
await page.goForward()
await until('forward to music', async () => (await faceName(page)) === 'music' && (await head(page).count()) === 1)
check(page.url() === at(music.id, `#/c/${maps}`), `and Forward to music, maps open: ${page.url()}`)

// folds, by workspace, in a tab of their own: atlas folded in music, where
// its star unfolds it, and unfolded in hq, where it is folded, each kept on
// return and after a reload; all projects and a fresh tab apart from both.
const fp = await t.page({ width: 1280, height: 900 })
const foldRecord = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('mega.projectFolds') ?? '{}'))
const atlasRow = (p) => p.locator('.projects .project-row', { has: p.locator('.tree-label', { hasText: /^atlas$/ }) })
const atlasNow = async (p) => ((await atlasRow(p).locator('.fold').getAttribute('aria-expanded')) === 'true' ? 'open' : 'folded')
const switchTo = async (p, name) => {
  await face(p).click()
  await choice(p, name).click()
  await until(`${name} in the tab`, async () => (await faceName(p)) === name && (await atlasRow(p).count()) === 1)
}
await open(fp, at(music.id))
await until('atlas in music', async () => (await atlasRow(fp).count()) === 1)
must((await atlasNow(fp)) === 'open', 'atlas, starred in music, starts unfolded there')
await atlasRow(fp).locator('.fold').click()
await until('atlas folded in music', async () => (await atlasNow(fp)) === 'folded')
await switchTo(fp, 'hq')
check((await atlasNow(fp)) === 'folded', 'a fold in music leaves atlas in hq at its own default, folded')
await atlasRow(fp).locator('.fold').click()
await until('atlas unfolded in hq', async () => (await atlasNow(fp)) === 'open')
const both = await foldRecord(fp)
check(both[music.id]?.[atlas.id] === 'folded' && both[hq.id]?.[atlas.id] === 'unfolded', `each choice is recorded for its workspace: ${JSON.stringify(both)}`)
await switchTo(fp, 'music')
check((await atlasNow(fp)) === 'folded', 'back in music, atlas is folded as it was left')
await switchTo(fp, 'hq')
check((await atlasNow(fp)) === 'open', 'back in hq, atlas is unfolded as it was left')
await fp.reload()
await fp.locator('.side-foot .stream-connected').waitFor()
await until('hq after the reload', async () => (await atlasRow(fp).count()) === 1)
check(!new URL(fp.url()).hash && (await atlasNow(fp)) === 'open', 'after a reload, with nothing selected, atlas is unfolded in hq')
await switchTo(fp, 'music')
check((await atlasNow(fp)) === 'folded', 'and folded in music')
await switchTo(fp, 'all projects')
check((await atlasNow(fp)) === 'folded', 'all projects shows atlas at its own default, folded, apart from both')
await atlasRow(fp).locator('.fold').click()
await until('atlas unfolded in all projects', async () => (await atlasNow(fp)) === 'open')
await switchTo(fp, 'music')
check((await atlasNow(fp)) === 'folded' && (await foldRecord(fp))['']?.[atlas.id] === 'unfolded', 'a choice in all projects is its own: music keeps atlas folded')
const fresh = await t.page({ width: 1280, height: 900 })
await open(fresh, at(music.id))
await until('atlas in a fresh tab', async () => (await atlasRow(fresh).count()) === 1)
await settle(fresh)
check((await atlasNow(fresh)) === 'open' && JSON.stringify(await foldRecord(fresh)) === '{}', 'a fresh tab starts from the stars: atlas unfolded in music, and no choice')
await switchTo(fresh, 'hq')
check((await atlasNow(fresh)) === 'folded', 'and folded in hq')
await fresh.close()

// each workspace's last conversation in the tab, with atlas folded in music
// and in hq: the first switch to hq clears the pane, though atlas is in
// both; legend opened there, with a draft; atlas's page and hq's own page
// leave legend its last; each switch reopens the destination's last, its
// draft kept and its tree left alone, from the panel, from the rail and
// after a reload; all projects keeps its own; and a conversation that leaves
// the workspace opens nothing.
const lastRecord = (p) => p.evaluate(() => JSON.parse(sessionStorage.getItem('mega.lastConversations') ?? '{}'))
const rowOf = (p, name) => p.locator('.projects .project-row', { has: p.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) })
// pick opens a conversation from the tree, as the operator does: its project
// unfolded for the press, if folded, and folded again after, its choice
// folded as before.
const pick = async (p, project, name) => {
  const fold = rowOf(p, project).locator('.fold')
  const wasFolded = (await fold.getAttribute('aria-expanded')) !== 'true'
  if (wasFolded) {
    await fold.click()
  }
  await p.locator('.projects .tree-item', { has: p.locator('.tree-label', { hasText: new RegExp(`^${name}$`) }) }).click()
  await until(`${name} picked`, async () => (await head(p).textContent().catch(() => '')) === name)
  if (wasFolded) {
    await fold.click()
    await until(`${project} folded again`, async () => (await fold.getAttribute('aria-expanded')) !== 'true')
  }
}
const fpReply = fp.getByRole('textbox', { name: 'Reply' })
await switchTo(fp, 'hq')
await atlasRow(fp).locator('.fold').click()
await until('atlas folded in hq', async () => (await atlasNow(fp)) === 'folded')
await switchTo(fp, 'music')
await pick(fp, 'atlas', 'maps')
check((await atlasNow(fp)) === 'folded' && (await lastRecord(fp))[music.id] === maps, "maps opened in music, atlas folded again, and recorded as music's last")
await switchTo(fp, 'hq')
await settle(fp)
check(fp.url() === at(hq.id) && (await head(fp).count()) === 0 && (await atlasNow(fp)) === 'folded', `the first switch to hq clears the pane, though atlas, holding maps, is in both: ${fp.url()}`)
await pick(fp, 'atlas', 'legend')
await fpReply.fill('a draft for legend')
await atlasRow(fp).locator('.project-item').click()
await until("atlas's page in hq", async () => fp.url() === at(hq.id, `#/p/${atlas.id}`))
await face(fp).click()
await pop(fp).getByRole('button', { name: 'Manage workspace' }).click()
await until("hq's page", async () => fp.url() === at(hq.id, '#/w'))
check((await lastRecord(fp))[hq.id] === legend, `atlas's page and hq's own page leave legend as hq's last: ${JSON.stringify(await lastRecord(fp))}`)
await switchTo(fp, 'music')
await settle(fp)
check(
  fp.url() === at(music.id, `#/c/${maps}`) && (await head(fp).textContent()) === 'maps' && (await atlasNow(fp)) === 'folded',
  `from hq's page, switching to music reopens maps, and atlas stays folded there: ${fp.url()}`,
)
await switchTo(fp, 'hq')
await settle(fp)
check(
  fp.url() === at(hq.id, `#/c/${legend}`) && (await head(fp).textContent()) === 'legend' && (await fpReply.inputValue()) === 'a draft for legend' && (await atlasNow(fp)) === 'folded',
  `and back to hq reopens legend with its draft, atlas still folded: ${fp.url()}`,
)
await fpReply.fill('')
await switchTo(fp, 'music')
await fp.reload()
await fp.locator('.side-foot .stream-connected').waitFor()
await until('maps after the reload', async () => (await head(fp).textContent().catch(() => '')) === 'maps')
await switchTo(fp, 'hq')
await settle(fp)
check(fp.url() === at(hq.id, `#/c/${legend}`) && (await atlasNow(fp)) === 'folded', `a reload keeps the record: hq reopens legend after it, atlas still folded: ${fp.url()}`)
await switchTo(fp, 'all projects')
await settle(fp)
check(fp.url() === at(null) && (await head(fp).count()) === 0, `all projects, with nothing shown in it yet, opens nothing: ${fp.url()}`)
await pick(fp, 'loose', 'odds')
await switchTo(fp, 'music')
await switchTo(fp, 'all projects')
await settle(fp)
check(fp.url() === at(null, `#/c/${odds}`) && (await head(fp).textContent()) === 'odds', `all projects keeps its own: odds, opened there, reopens after music: ${fp.url()}`)
await switchTo(fp, 'music')
await collapse(fp)
await rail(fp).locator('.rail-switch').click()
await pop(fp).waitFor()
await choice(fp, 'hq').click()
await until('hq from the rail', async () => new URL(fp.url()).search === `?workspace=${hq.id}`)
await expand(fp)
await until('the tree on hq', async () => (await atlasRow(fp).count()) === 1)
await settle(fp)
check(
  fp.url() === at(hq.id, `#/c/${legend}`) && (await head(fp).textContent()) === 'legend' && (await atlasNow(fp)) === 'folded',
  'switched to hq from the rail and then expanded, legend reopens and atlas stays folded in hq',
)
// atlas taken out of hq while legend is open there: legend leaves the pane,
// and a switch back to hq opens nothing, though legend is still its last.
must((await api('DELETE', `/api/workspaces/${hq.id}/projects/${atlas.id}`)).status === 200, 'atlas leaves hq')
await until('legend leaves the pane', async () => (await head(fp).count()) === 0 && JSON.stringify(await shownProjects(fp)) === '["memo"]')
await switchTo(fp, 'music')
await face(fp).click()
await choice(fp, 'hq').click()
await until('hq without atlas', async () => (await faceName(fp)) === 'hq' && JSON.stringify(await shownProjects(fp)) === '["memo"]')
await settle(fp)
check(
  fp.url() === at(hq.id) && (await head(fp).count()) === 0 && (await lastRecord(fp))[hq.id] === legend,
  `with atlas out of hq, the switch to hq opens nothing, legend still recorded: ${fp.url()}`,
)
await join(hq, atlas)
await until('atlas back in hq', async () => (await atlasRow(fp).count()) === 1)
// a link is a page of its own: from hq's address, only the hash would change.
await fp.goto('about:blank')
await open(fp, at(hq.id, `#/c/${maps}`))
await until('maps by a link in hq', async () => (await head(fp).textContent()) === 'maps' && (await atlasNow(fp)) === 'open')
await switchTo(fp, 'music')
await settle(fp)
check(
  (await head(fp).textContent()) === 'maps' && (await atlasNow(fp)) === 'folded',
  'a link to maps in hq reveals atlas in hq alone: in music, which reopens maps, atlas stays folded by its choice',
)
await fp.close()

// Ctrl+|: from the page, again to close, from the reply box with a draft,
// and from the rail; nothing in a dialog.
await head(page).click()
await switchKey(page)
await pop(page).waitFor()
await until('focus in the switcher', async () => page.evaluate(() => !!document.activeElement?.closest('[role="dialog"][aria-label="Workspaces"]')))
check(true, 'Ctrl+| from the page opens the switcher with the focus in it')
await switchKey(page)
await until('closed by the key', async () => (await pop(page).count()) === 0)
check(await page.evaluate(() => document.activeElement?.classList.contains('workspace-switch')), 'pressed again, it closes and gives the focus back to the switcher')
const reply = page.getByRole('textbox', { name: 'Reply' })
await reply.click()
await reply.fill('a draft in music')
await switchKey(page)
await pop(page).waitFor()
check((await reply.inputValue()) === 'a draft in music', 'from the reply box it opens too, and types nothing into the draft')
await page.keyboard.press('Escape')
await reply.fill('')
await collapse(page)
await switchKey(page)
await pop(page).waitFor()
check((await rail(page).count()) === 1, 'from the rail it opens the list beside the rail, which stays collapsed')
await page.keyboard.press('Escape')
await expand(page)
await page.getByRole('button', { name: 'More', exact: true }).click()
await page.getByRole('menuitem', { name: 'Name, types and contexts' }).click()
const dialog = page.locator('dialog[open]')
await dialog.waitFor()
await switchKey(page)
await settle(page)
check((await pop(page).count()) === 0 && (await dialog.count()) === 1, 'with a dialog open, Ctrl+| does nothing')
await dialog.getByRole('button', { name: 'Close' }).click()

// Ctrl+/ walks only what the workspace's list shows.
await page.goto(at(music.id, `#/c/${maps}`))
await head(page).waitFor()
await head(page).click()
await page.keyboard.press('Control+Slash')
await until('chorus by Ctrl+/', async () => page.url().endsWith(`#/c/${chorus}`))
await page.keyboard.press('Control+Slash')
await settle(page)
check(page.url().endsWith(`#/c/${chorus}`), 'Ctrl+/ walks only music’s list: from chorus, back to chorus, never notes')

// an excluded conversation leaves the pane on a switch, and its new output
// stays unread there.
await page.goto(at(music.id, `#/c/${verse}`))
await until('verse open', async () => (await head(page).textContent()) === 'verse')
await face(page).click()
await choice(page, 'hq').click()
await until('the pane cleared', async () => (await head(page).count()) === 0 && (await faceName(page)) === 'hq')
check(page.url() === at(hq.id), `switching to hq, where verse is not, clears the pane and the address's selection: ${page.url()}`)
await prompt(verse, 'echo\nmore output')
await t.idle(verse)
await settle(page)
const verseNow = await convOf(verse)
check(verseNow.read_seq < verseNow.last_seq, `verse's new output stays unread while the tab is on hq: read ${verseNow.read_seq} of ${verseNow.last_seq}`)
await page.goto(at(hq.id, `#/c/${verse}`))
await settle(page)
check((await head(page).count()) === 0 && (await convOf(verse)).read_seq < (await convOf(verse)).last_seq, 'an address naming verse in hq shows nothing and reads nothing')
// in a fresh tab, the same address, then a switch to music, which holds
// verse: music has shown nothing in that tab, so nothing opens and verse
// stays unread.
const verseTab = await t.page({ width: 1280, height: 900 })
await open(verseTab, at(hq.id, `#/c/${verse}`))
await until('hq in the fresh tab', async () => JSON.stringify(await shownProjects(verseTab)) === '["atlas","memo"]')
check((await head(verseTab).count()) === 0, 'in a fresh tab, a link to verse in hq shows nothing')
await face(verseTab).click()
await choice(verseTab, 'music').click()
await until('music in the fresh tab', async () => (await faceName(verseTab)) === 'music')
await settle(verseTab)
const verseAfter = await convOf(verse)
check(
  verseTab.url() === at(music.id) && (await head(verseTab).count()) === 0 && verseAfter.read_seq < verseAfter.last_seq,
  `switching from it to music, which holds verse, opens nothing, and verse stays unread: ${verseTab.url()}, read ${verseAfter.read_seq} of ${verseAfter.last_seq}`,
)
await verseTab.close()
// this tab last showed verse in music: returning there reopens it, and it
// is read as any open conversation is.
await face(page).click()
await choice(page, 'music').click()
await until('verse reopened in music', async () => (await faceName(page)) === 'music' && (await head(page).textContent().catch(() => '')) === 'verse')
check(page.url() === at(music.id, `#/c/${verse}`), `in the tab that last showed verse in music, returning there reopens it: ${page.url()}`)
await until('verse read', async () => {
  const c = await convOf(verse)
  return c.read_seq === c.last_seq
})
check(true, 'and its output is read, as on any open conversation')

// a draft kept in its tab: one in hq, demo opened and reloaded in another
// tab, and this one moved to demo and back.
await page.goto(at(hq.id, `#/c/${maps}`))
await head(page).waitFor()
await reply.fill('a draft in hq')
const other = await t.page({ width: 1280, height: 900 })
await open(other, at(demo.id))
await other.reload()
await other.locator('.side-foot .stream-connected').waitFor()
await until('demo in the other tab', async () => JSON.stringify(await shownProjects(other)) === '["stage"]')
check((await reply.inputValue()) === 'a draft in hq' && (await faceName(page)) === 'hq', 'demo opened and reloaded in another tab leaves this tab on hq, its draft as it was')
await face(page).click()
await choice(page, 'demo').click()
await until('this tab on demo', async () => JSON.stringify(await shownProjects(page)) === '["stage"]' && (await head(page).count()) === 0)
check(true, 'this tab switched to demo too: maps is not there, and the pane clears')
await page.goBack()
await until('back to maps in hq', async () => (await head(page).count()) === 1 && (await faceName(page)) === 'hq')
check((await reply.inputValue()) === 'a draft in hq', 'back on hq, maps holds its draft')
await reply.fill('')
await other.close()

// demo's first paint: nothing outside demo is ever drawn, from the first
// frame, while the state is read.
const watched = await t.page({
  width: 1280,
  height: 900,
  init: () => {
    window.__seen = new Set()
    new MutationObserver(() => {
      for (const e of document.querySelectorAll('.tree-label, .rail-mark, .workspace-choice-name, .needs-you li, .waiting-project')) window.__seen.add(e.textContent)
    }).observe(document, { subtree: true, childList: true, characterData: true })
  },
})
await open(watched, at(demo.id))
await until('demo painted', async () => JSON.stringify(await shownProjects(watched)) === '["stage"]')
await collapse(watched)
await settle(watched)
const seen = await watched.evaluate(() => [...window.__seen])
check(
  !seen.some((s) => /atlas|tune|memo|loose|maps|legend|chorus|verse|notes|odds/.test(s)) && seen.some((s) => s.includes('stage')),
  `from the first paint to settled, demo draws only its own project, in the panel and on the rail: ${JSON.stringify(seen)}`,
)
const demoTab = await tabNow(watched)
check(demoTab.title === 'demo · (2) mega · workspaces-check', `demo's tab title leads with it: "${demoTab.title}"`)
await watched.close()

// the option off, set from another tab: no square and no count on the
// switcher, and the tab counts the workspace alone; a second browser
// follows.
const watcher = await t.page({ width: 1280, height: 900 })
await open(watcher, at(music.id))
await until('the watcher on music', async () => JSON.stringify(await shownProjects(watcher)) === '["atlas","tune"]')
await page.goto(at(music.id, '#/w'))
const outsideBox = page.getByRole('checkbox', { name: /Show activity outside this workspace/ })
await outsideBox.waitFor()
check(await outsideBox.isChecked(), 'a new workspace shows activity outside it')
await outsideBox.click()
await until('saved off', async () => (await readState()).workspaces.find((w) => w.id === music.id).show_outside === false)
await until('the watcher drops the square', async () => !(await switcherNow(watcher)).square)
const offFace = await switcherSays(watcher, 'music', 0)
const offTab = await tabNow(watcher)
check(offFace.ok && offTab.title === 'music · (1) mega · workspaces-check', `with it off, in a second browser, the square goes and the switcher's title and name drop the count, and the tab counts music alone: ${JSON.stringify([offFace.said, offTab.title])}`)

// the only request outside: chorus answered, notes waiting in hq.
const answer = async (id) => {
  const c = await convOf(id)
  must((await api('POST', `/api/conversations/${id}/answer`, { request_id: c.pending[0].id, decision: 'deny' })).status < 300, `answering ${id}`)
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
}
await answer(chorus)
await until('only notes waits', async () => JSON.stringify((await readState()).needs_you) === JSON.stringify([notes]))
await until('nothing waiting in music', async () => (await watcher.locator('.needs-you').getByText('nothing waiting.').count()) === 1)
const quietTab = await tabNow(watcher)
const quietFace = await switcherSays(watcher, 'music', 0)
check(
  quietTab.title === 'music · mega · workspaces-check' && quietTab.icon !== needsYouMark && quietFace.ok,
  `off, with notes the only request, music says nothing waiting, the switcher has no square or count, and the tab neither counts it nor turns gold: ${JSON.stringify([quietFace.said, quietTab.title])}`,
)
await collapse(watcher)
const offRail = await railNow(watcher)
const offRailFace = await switcherSays(watcher, 'music', 0)
check(offRail.count === '0' && !offRail.plus && offRail.title === 'Nothing needs you' && offRailFace.ok, `and the rail counts nothing, its switcher with no square or count: ${JSON.stringify([offRail, offRailFace.said])}`)
await outsideBox.click()
await until('saved on', async () => (await readState()).workspaces.find((w) => w.id === music.id).show_outside === true)
await until("the rail's switcher marks it", async () => (await switcherNow(watcher)).square)
const onRail = await railNow(watcher)
const onRailFace = await switcherSays(watcher, 'music', 1)
check(
  onRail.count === '0' && !onRail.plus && onRail.title === 'Nothing needs you' && onRailFace.ok,
  `on again from another tab, with only notes waiting, outside: the rail's count and title are music's alone, and its switcher has the square, the count in its title and name: ${JSON.stringify([onRail, onRailFace.said])}`,
)
await expand(watcher)
const onFace = await switcherSays(watcher, 'music', 1)
check(
  onFace.ok && !(await elsewhere(watcher)) && (await watcher.locator('.needs-you').getByText('nothing waiting.').count()) === 1,
  `the panel says nothing waiting, and its switcher has the square and the count: ${JSON.stringify(onFace.said)}`,
)
const onTab = await tabNow(watcher)
check(onTab.title === 'music · (1) mega · workspaces-check' && onTab.icon === needsYouMark, `and the tab counts it, gold: "${onTab.title}"`)
await watcher.locator('.needs-you h2').click()
const before = watcher.url()
await watcher.keyboard.press('Control+Slash')
await settle(watcher)
check(watcher.url() === before, 'Ctrl+/ opens nothing: notes is outside music')

// shutdown, armed, waits on notes, outside: named nowhere in music, counted.
must((await api('POST', '/api/shutdown/arm')).status < 300, 'shutdown armed')
const banner = watcher.locator('section.gate-banner[aria-label=Shutdown]')
await banner.waitFor()
const bannerSays = { head: await banner.locator('strong').textContent(), items: await banner.locator('ul.gate-blockers li').allTextContents() }
check(
  bannerSays.head === 'Waiting to shut down: 1 request for you to answer' && JSON.stringify(bannerSays.items) === '["1 conversation in another workspace"]',
  `armed, music's banner counts the request across this mega, names nothing and says one waits in another workspace: ${JSON.stringify(bannerSays)}`,
)
await collapse(watcher)
const railGate = watcher.locator('nav.rail .rail-gate')
await railGate.waitFor()
const gateTitle = await railGate.getAttribute('title')
check(gateTitle.includes('1 conversation in another workspace') && !gateTitle.includes('notes'), `the rail's gate says the same: "${gateTitle}"`)
await expand(watcher)
await watcher.goto(at(hq.id))
await banner.waitFor()
await until('hq names notes', async () => JSON.stringify(await banner.locator('ul.gate-blockers li a').allTextContents()) === '["notes"]')
check(true, 'on hq, the banner names notes')
must((await api('POST', '/api/shutdown/cancel')).status < 300, 'shutdown cancelled')
await until('the banner gone', async () => (await banner.count()) === 0)

// the open list asks about every workspace, in a tab on demo with its
// option off: with nothing waiting, no square; maps' unread output marks
// music and hq, which share atlas, and all projects, while it stays open,
// and read in another tab, the squares go; a request in loose, in no named
// workspace, marks all projects alone. closed, the switcher, the panel and
// the rail say nothing of any of it: demo hides what waits outside it, so
// its switcher has no square and no count.
must((await api('PATCH', `/api/workspaces/${demo.id}`, { show_outside: false })).status === 200, 'demo shows nothing outside it')
await answer(notes)
await until('nothing waits', async () => (await readState()).needs_you.length === 0)
const ap = await t.page({ width: 1280, height: 900 })
await open(ap, at(demo.id))
await until('demo in its tab', async () => JSON.stringify(await shownProjects(ap)) === '["stage"]')
await face(ap).click()
await pop(ap).waitFor()
const quiet = await menuNow(ap)
check(marked(quiet).length === 0 && menuLooks(quiet, 'demo'), `with nothing waiting, no row is marked, and the names still line up: ${JSON.stringify(quiet.rows)}`)
await prompt(maps, 'echo\nnew output in atlas')
await t.idle(maps)
await until('maps unread marks music, hq and all projects', async () => JSON.stringify(marked(await menuNow(ap))) === '["all projects","hq","music"]')
const lit = await menuNow(ap)
check(
  JSON.stringify(markedAs(lit)) === '["all projects: unread","hq: unread","music: unread"]' && menuLooks(lit, 'demo') && !(await elsewhere(ap)) && (await ap.locator('.needs-you').getByText('nothing waiting.').count()) === 1,
  `with demo's option off, the open list marks music and hq, which share atlas, and all projects, in unread's colour for maps' unread output; the panel still shows demo alone: ${JSON.stringify(lit.rows)}`,
)
// with only that shared project waiting, hq, which shows activity outside
// it, holds maps itself: its switcher has no square and no count.
await until('the watcher on hq holds maps', async () => JSON.stringify(await waitingNames(watcher)) === '["maps"]')
const sharedFace = await switcherSays(watcher, 'hq', 0)
check(sharedFace.ok, `with only maps waiting, in atlas, which hq shares, hq counts it as its own: no square on its switcher and no count: ${JSON.stringify(sharedFace.said)}`)
const reader = await t.page({ width: 1280, height: 900 })
await open(reader, at(music.id, `#/c/${maps}`))
await until('maps read in the other tab', async () => (await readState()).needs_you.length === 0)
await until('the squares go', async () => marked(await menuNow(ap)).length === 0)
check((await pop(ap).count()) === 1, 'read in another tab, the squares go while the list stays open')
await reader.close()
await prompt(odds, 'ask')
await until('odds waiting', async () => (await convOf(odds)).pending.length === 1)
await until('all projects alone marked', async () => JSON.stringify(marked(await menuNow(ap))) === '["all projects"]')
check(JSON.stringify(markedAs(await menuNow(ap))) === '["all projects: request"]', 'a request in loose, in no named workspace, marks all projects alone, in its colour')
await ap.keyboard.press('Escape')
await until('the list closed', async () => (await pop(ap).count()) === 0)
const closedSays = async () => ({
  marks: await ap.locator('.workspace-line :is(.mark, .workspace-outside-mark), .workspace-line [aria-description], nav.rail .rail-switch :is(.mark, .workspace-outside-mark)').count(),
  elsewhere: await elsewhere(ap),
  face: (await switcherSays(ap, 'demo', 0)).ok,
  title: (await tabNow(ap)).title,
})
const closedPanel = await closedSays()
await collapse(ap)
const closedRail = { ...(await closedSays()), rail: await railNow(ap) }
check(
  closedPanel.marks === 0 && !closedPanel.elsewhere && closedPanel.face && closedPanel.title === 'demo · mega · workspaces-check' && closedRail.marks === 0 && closedRail.face && closedRail.rail.count === '0' && !closedRail.rail.plus,
  `closed, the switcher gives nothing away, on the panel or the rail, its title and name included, nor do the needs-you list, the rail's count or the tab: ${JSON.stringify([closedPanel, closedRail])}`,
)
await ap.close()
await answer(odds)

// the card's worked example (needs-you-indicator-color): each indicator in
// the colour of what waits in its own scope, a request's while any there
// asks and unread's while all of it is output. maps and verse, in music,
// reply unread, and notes, in hq, asks: music's rail counts a blue 2, its
// switcher's outside square, on the rail and the panel, is a request's, and
// the open list marks all projects and hq, which holds notes and shares
// maps, for the request and music for output. chorus asking in music turns
// the rail; answered, it turns back while the replies stay unread. notes
// answered and replying unread turns the outside square; all read, nothing
// is marked; chorus asking alone, the rail is a request's again, with
// nothing outside.
await until('nothing waits before the example', async () => (await readState()).needs_you.length === 0)
const ex = await t.page({ width: 1280, height: 900 })
await open(ex, at(music.id))
await collapse(ex)
const replies = async (id, text) => {
  await prompt(id, `echo\n${text}`)
  await t.idle(id)
}
const readTo = async (id) => must((await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })).status < 300, `reading ${id}`)
const asks = async (id) => {
  await prompt(id, 'ask')
  await until(`${id} asking`, async () => (await convOf(id)).pending.length === 1)
}
// contrast of two computed rgb colours, as WCAG reckons it.
const contrast = (a, b) => {
  const lum = (c) => {
    const [r, g, bl] = c.match(/\d+/g).slice(0, 3).map((v) => {
      const x = Number(v) / 255
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl
  }
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
// the rail as the example reads it: the count, quiet or in a mark's colour,
// with its figure's contrast against it, and the outside square's colour,
// or null with none.
const exRail = async (p) => {
  const c = await rail(p)
    .locator('.rail-count')
    .evaluate((e) => ({ text: e.textContent, control: e.tagName === 'BUTTON', title: e.getAttribute('title'), background: getComputedStyle(e).backgroundColor, figure: getComputedStyle(e).color }))
  const s = await switcherNow(p)
  return {
    count: c.text,
    rail: c.control ? await kindOf(p, c.background) : 'quiet',
    readable: !c.control || contrast(c.background, c.figure) >= 4.5,
    title: c.title,
    outside: s.look ? await kindOf(p, s.look[3]) : null,
  }
}
const exMenu = async (p) => {
  await rail(p).locator('.rail-switch').click()
  await pop(p).waitFor()
  const menu = await menuNow(p)
  await p.keyboard.press('Escape')
  await until('the list closed', async () => (await pop(p).count()) === 0)
  return { marks: markedAs(menu), looks: menuLooks(menu, 'music') }
}
// waits for the rail to show want, then reads the open list.
const example = async (what, want, menu) => {
  const pick = (r) => JSON.stringify({ count: r.count, rail: r.rail, outside: r.outside, readable: r.readable })
  await until(what, async () => pick(await exRail(ex)) === JSON.stringify({ ...want, readable: true }))
  const m = await exMenu(ex)
  check(m.looks && JSON.stringify(m.marks) === JSON.stringify(menu), `${what}: the rail counts ${want.count} (${want.rail}), outside ${want.outside}, and the open list marks ${JSON.stringify(m.marks)}`)
}

await replies(maps, 'a reply in music')
await replies(verse, 'another reply in music')
await asks(notes)
await example('two unread in music and a request in hq', { count: '2', rail: 'unread', outside: 'request' }, ['all projects: request', 'hq: request', 'music: unread'])
const exTitle = (await exRail(ex)).title
check(exTitle === '2 conversations need you. Open the next (Ctrl+/)', `the count's title is unchanged: "${exTitle}"`)
await expand(ex)
const exPanelFace = await switcherSays(ex, 'music', 1, 'request')
check(exPanelFace.ok, `on the panel, the switcher's outside square is a request's too: ${JSON.stringify(exPanelFace.said)}`)
await collapse(ex)
await ex.screenshot({ path: `${t.dir}/shots/workspace-rail-unread-light.png`, clip: { x: 0, y: 0, width: 480, height: 300 } })
const exDark = await t.page({ width: 1280, height: 900, colorScheme: 'dark' })
await open(exDark, at(music.id))
await collapse(exDark)
const darkRail = await exRail(exDark)
check(darkRail.count === '2' && darkRail.rail === 'unread' && darkRail.outside === 'request' && darkRail.readable, `the same in the dark palette, the blue count readable: ${JSON.stringify(darkRail)}`)
await exDark.screenshot({ path: `${t.dir}/shots/workspace-rail-unread-dark.png`, clip: { x: 0, y: 0, width: 480, height: 300 } })
await exDark.close()

await asks(chorus)
await example('a request arrives in music', { count: '3', rail: 'request', outside: 'request' }, ['all projects: request', 'hq: request', 'music: request'])
await answer(chorus)
await example('the last request in music answered, the replies unread', { count: '2', rail: 'unread', outside: 'request' }, ['all projects: request', 'hq: request', 'music: unread'])
await answer(notes)
await replies(notes, 'a reply in hq')
await example('only output, in music and outside', { count: '2', rail: 'unread', outside: 'unread' }, ['all projects: unread', 'hq: unread', 'music: unread'])
await ex.screenshot({ path: `${t.dir}/shots/workspace-rail-outside-unread.png`, clip: { x: 0, y: 0, width: 480, height: 300 } })
await readTo(maps)
await readTo(verse)
await readTo(notes)
await example('everything read', { count: '0', rail: 'quiet', outside: null }, [])
await asks(chorus)
await example('a request in music alone', { count: '1', rail: 'request', outside: null }, ['all projects: request', 'music: request'])
await answer(chorus)
await until('nothing waits after the example', async () => (await readState()).needs_you.length === 0)
await ex.close()
await prompt(notes, 'ask')
await until('notes waiting again', async () => JSON.stringify((await readState()).needs_you) === JSON.stringify([notes]))
must((await api('PATCH', `/api/workspaces/${demo.id}`, { show_outside: true })).status === 200, 'demo shows what waits outside it again')

// management: hq's page, every project by name with its checkout, two of
// five; a box joins and leaves, a star only beside a member, each saved at
// once and followed by a second browser.
await page.goto(at(hq.id, '#/w'))
await page.locator('.workspace-page h1', { hasText: /^hq$/ }).waitFor()
const rows = () =>
  page.locator('.workspace-list li').evaluateAll((ls) =>
    ls.map((l) => ({ name: l.querySelector('.workspace-project-name').textContent, member: l.querySelector('input').checked, star: l.querySelector('.star')?.getAttribute('aria-pressed') ?? null, checkout: l.querySelector('.workspace-project-checkout').textContent })),
  )
const r1 = await rows()
check(
  JSON.stringify(r1.map((r) => [r.name, r.member, r.star])) === JSON.stringify([['atlas', true, 'false'], ['loose', false, null], ['memo', true, 'false'], ['stage', false, null], ['tune', false, null]]) &&
    r1.every((r) => r.checkout.endsWith(`/checkouts/${r.name}`)) &&
    (await page.locator('.workspace-projects-head .muted').textContent()) === '2 of 5',
  `hq's page lists every project by name with its checkout, its members checked and starrable, "2 of 5": ${JSON.stringify(r1)}`,
)
await watcher.goto(at(hq.id))
await until('the watcher on hq', async () => JSON.stringify(await shownProjects(watcher)) === '["atlas","memo"]')
await page.getByRole('checkbox', { name: 'Include loose' }).click()
await until('loose joins', async () => (await memberOf(hq, loose)) !== undefined)
await until('the watcher shows loose', async () => JSON.stringify(await shownProjects(watcher)) === '["atlas","loose","memo"]')
await until('its star offered', async () => (await page.getByRole('button', { name: 'Star loose in hq' }).count()) === 1)
check(JSON.stringify((await rows()).map((r) => r.name)) === '["atlas","loose","memo","stage","tune"]', 'a box checked joins loose at once, the rows stay in place, a star is offered beside it, and a second browser shows it')
await page.getByRole('button', { name: 'Star loose in hq' }).click()
await until('loose starred in hq', async () => (await memberOf(hq, loose))?.starred === true)
await until('the watcher stars it', async () => JSON.stringify(await starredShown(watcher)) === '["loose"]')
check(!(await readState()).projects.find((p) => p.id === loose.id).starred, 'its star is hq’s alone, not all projects’, and the watcher shows it starred')
await page.getByRole('checkbox', { name: 'Include loose' }).click()
await until('loose leaves', async () => (await memberOf(hq, loose)) === undefined)
await until('the watcher drops loose', async () => JSON.stringify(await shownProjects(watcher)) === '["atlas","memo"]')
await until('its star gone', async () => (await page.getByRole('button', { name: /^(Star|Unstar) loose in hq$/ }).count()) === 0)
check(true, 'unchecked, loose leaves, its star goes with it, and the watcher drops it')

// all projects' page: membership fixed, its stars the projects' own.
await page.goto(at(null, '#/w'))
await page.locator('.workspace-page h1', { hasText: /^all projects$/ }).waitFor()
const allBoxes = await page.locator('.workspace-list input[type=checkbox]').evaluateAll((bs) => bs.map((b) => b.checked && b.disabled))
check(allBoxes.length === 5 && allBoxes.every(Boolean) && (await page.getByText('Every registered project appears here.').count()) === 1 && (await page.getByRole('button', { name: 'Delete workspace' }).count()) === 0, 'all projects’ page holds every project, its boxes fixed, with no option and no delete')
await page.getByRole('button', { name: 'Star stage in all projects' }).click()
await until('stage starred', async () => (await readState()).projects.find((p) => p.id === stage.id).starred === true)
check((await memberOf(demo, stage)).starred === false, 'a star there is the project’s own, and demo’s stays as it was')
await page.getByRole('button', { name: 'Unstar stage in all projects' }).click()
await until('stage unstarred', async () => (await readState()).projects.find((p) => p.id === stage.id).starred === false)

// Project settings: a box for each named workspace, and the page's star
// is the tab's workspace's.
await page.goto(at(hq.id, `#/p/${atlas.id}`))
await page.locator('.detail .disclosure.settings > summary').click()
const group = page.getByRole('group', { name: 'Workspaces' })
await group.waitFor()
const boxes = await group.locator('label').evaluateAll((ls) => ls.map((l) => [l.textContent, l.querySelector('input').checked]))
check(JSON.stringify(boxes) === '[["demo",false],["hq",true],["music",true]]', `atlas's settings hold a box for each named workspace, by name, hq and music checked: ${JSON.stringify(boxes)}`)
await group.getByRole('checkbox', { name: 'demo' }).click()
await until('atlas in demo', async () => (await memberOf(demo, atlas)) !== undefined)
await group.getByRole('checkbox', { name: 'demo' }).click()
await until('atlas out of demo', async () => (await memberOf(demo, atlas)) === undefined)
check(true, 'a box there joins and leaves at once')
await page.getByRole('button', { name: 'Star atlas in hq' }).click()
await until('atlas starred in hq', async () => (await memberOf(hq, atlas)).starred === true)
check((await memberOf(music, atlas)).starred === true && !(await readState()).projects.find((p) => p.id === atlas.id).starred, 'the page’s star is hq’s: music’s and all projects’ stay as they were')
await page.getByRole('button', { name: 'Unstar atlas in hq' }).click()
await until('atlas unstarred in hq', async () => (await memberOf(hq, atlas)).starred === false)

// registration: into the tab's workspace, and into all projects alone.
const registerInto = async (name) => {
  await page.getByRole('button', { name: 'Register a project' }).click()
  const d = page.locator('dialog[open].register-dialog')
  await d.waitFor()
  const field = d.getByRole('textbox', { name: 'Checkout' })
  await until('the field filled in', async () => (await field.inputValue()) !== '')
  await field.fill(t.checkout(name))
  await d.getByRole('textbox', { name: 'Name' }).fill(name)
  const note = (await d.locator('.register-joins').count()) === 1 ? await d.locator('.register-joins').textContent() : null
  await d.getByRole('button', { name: 'Register', exact: true }).click()
  await until(`${name} registered`, async () => (await readState()).projects.some((p) => p.name === name))
  await until('the dialog closed', async () => (await d.count()) === 0)
  return { note, project: (await readState()).projects.find((p) => p.name === name) }
}
await page.goto(at(demo.id))
const props = await registerInto('props')
await until('props in demo', async () => JSON.stringify(await shownProjects(page)) === '["props","stage"]')
check(props.note === 'The project joins demo and all projects.' && (await memberOf(demo, props.project)) !== undefined, `registered on demo, the dialog says it joins demo and all projects, and it does: "${props.note}"`)
await page.goto(at(null))
const spare = await registerInto('spare')
check(spare.note === null && (await readState()).workspaces.every((w) => !w.members.some((m) => m.project_id === spare.project.id)), 'registered on all projects, it says nothing of a workspace and joins none')
// the dialog keeps the workspace it opened with: deleted from elsewhere
// while it is open, Register is refused and nothing is registered, never a
// registration into all projects alone.
const fleeting = await made('fleeting')
await page.goto(at(fleeting.id))
await until('on fleeting', async () => (await faceName(page)) === 'fleeting')
await page.getByRole('button', { name: 'Register a project' }).click()
const orphanDialog = page.locator('dialog[open].register-dialog')
await orphanDialog.waitFor()
const orphanField = orphanDialog.getByRole('textbox', { name: 'Checkout' })
await until('the field filled in', async () => (await orphanField.inputValue()) !== '')
await orphanField.fill(t.checkout('orphan'))
await orphanDialog.getByRole('textbox', { name: 'Name' }).fill('orphan')
must((await api('DELETE', `/api/workspaces/${fleeting.id}`)).status === 204, 'fleeting deleted from elsewhere')
await until('the tab finds it unavailable', async () => (await faceName(page)) === 'Workspace unavailable')
const orphanNote = orphanDialog.locator('.register-joins')
check((await orphanNote.count()) === 1 && (await orphanNote.textContent()) === 'The project joins fleeting and all projects.', 'the open dialog still says the workspace it opened with')
await orphanDialog.getByRole('button', { name: 'Register', exact: true }).click()
await until('the dialog answered', async () => (await orphanDialog.count()) === 0 || (await orphanDialog.locator('.error').count()) === 1)
check(
  !(await readState()).projects.some((p) => p.name === 'orphan') && (await orphanDialog.count()) === 1,
  `Register is refused, said in the dialog, and nothing is registered: "${(await orphanDialog.count()) === 1 ? await orphanDialog.locator('.error').textContent() : 'the dialog closed'}"`,
)
if ((await orphanDialog.count()) === 1) await orphanDialog.getByRole('button', { name: 'Cancel' }).click()
await until('the dialog closed', async () => (await orphanDialog.count()) === 0)

// a new workspace, blank: its page first, then its empty displays; the rail
// with nothing; then deleted, a second tab on it left unavailable.
await page.goto(at(music.id))
await face(page).click()
await pop(page).getByRole('button', { name: 'New workspace' }).click()
const nameBox = page.getByRole('textbox', { name: 'Workspace name' })
await nameBox.fill('Music')
await page.getByRole('button', { name: 'Create the workspace' }).click()
await until('the refusal', async () => (await page.locator('.workspace-page .error').count()) === 1)
check((await page.locator('.workspace-page .error').textContent()).length > 0 && (await readState()).workspaces.length === 3, `a name taken in another case is refused, and said: "${await page.locator('.workspace-page .error').textContent()}"`)
// made while every read of mega's state fails, the coalesced follow-ups
// included: the form goes, the page says it was made and cannot be opened
// yet, and nothing shows it unavailable; caught up, the switcher lists it.
const failState = (route) => route.abort('connectionrefused')
await page.route('**/api/state', failState)
await nameBox.fill('stalled')
await page.getByRole('button', { name: 'Create the workspace' }).click()
await until('the creation said', async () => (await page.locator('.workspace-created').count()) === 1)
await settle(page)
const stalled = (await readState()).workspaces.find((w) => w.name === 'stalled')
check(
  stalled !== undefined &&
    page.url() === at(music.id, '#/w/new') &&
    (await page.locator('.workspace-empty').count()) === 0 &&
    (await page.getByRole('button', { name: 'Create the workspace' }).count()) === 0 &&
    (await page.getByRole('textbox', { name: 'Workspace name' }).count()) === 0 &&
    (await page.locator('.workspace-created').textContent()).startsWith('Created stalled, but mega’s state could not be read'),
  `with every state read failing, the workspace is made, the tab stays put with no form, never unavailable, and says so: "${await page.locator('.workspace-created').textContent()}"`,
)
await page.unroute('**/api/state', failState)
await face(page).click()
await until('the switcher lists stalled', async () => (await choice(page, 'stalled').count()) === 1)
check(true, 'once the page has caught up, the switcher lists it')
await page.keyboard.press('Escape')
await page.locator('.workspace-page').getByRole('button', { name: 'Close' }).click()
await until('back on music', async () => page.url() === at(music.id) && (await faceName(page)) === 'music')
must((await api('DELETE', `/api/workspaces/${stalled.id}`)).status === 204, 'stalled deleted')
await face(page).click()
await pop(page).getByRole('button', { name: 'New workspace' }).click()
await nameBox.fill('blank')
await page.getByRole('button', { name: 'Create the workspace' }).click()
await until('blank made', async () => (await readState()).workspaces.some((w) => w.name === 'blank'))
const blank = (await readState()).workspaces.find((w) => w.name === 'blank')
await until('its page', async () => page.url() === at(blank.id, '#/w') && (await page.locator('.workspace-page h1').textContent()) === 'blank')
check((await faceName(page)) === 'blank' && (await page.locator('.projects').getByText('no projects here.').count()) === 1, 'created, the tab opens blank’s page, and the panel says it has no projects')
check((await page.locator('.workspace-projects-head .muted').textContent()) === '0 of 7', 'its page lists every project, none checked')
await page.goto(at(blank.id))
await page.locator('.workspace-empty h1', { hasText: /^blank$/ }).waitFor()
check((await page.locator('.workspace-empty').textContent()).includes('No projects here yet.'), 'with nothing selected, the main column says blank has no projects yet')
await collapse(page)
const blankRail = await railNow(page)
check(blankRail.marks.length === 0 && blankRail.count === '0', `the rail holds no rings: ${JSON.stringify(blankRail)}`)
await expand(page)
await watcher.goto(at(blank.id))
await until('the watcher on blank', async () => (await faceName(watcher)) === 'blank')
await page.getByRole('button', { name: 'Manage workspace' }).click()
await page.getByRole('button', { name: 'Delete workspace' }).click()
check((await page.locator('.workspace-page .danger').textContent()).includes('Its projects and their conversations stay in mega.'), 'Delete asks first')
await page.getByRole('button', { name: 'Delete the workspace' }).click()
await until('blank gone', async () => !(await readState()).workspaces.some((w) => w.id === blank.id))
await until('this tab on all projects', async () => page.url() === at(null) && (await faceName(page)) === 'all projects')
check(true, 'confirmed, blank is deleted and the deleting tab returns to all projects')
await until('the watcher unavailable', async () => (await watcher.locator('.workspace-empty h1').textContent().catch(() => '')) === 'Workspace unavailable')
check((await shownProjects(watcher)).length === 0 && (await faceName(watcher)) === 'Workspace unavailable', 'a second tab on it says Workspace unavailable, and shows no project')

// bookmarks: after a rename, the same address opens the renamed workspace;
// after a delete, unavailable, never all projects.
await page.goto(at(music.id, '#/w'))
await page.getByRole('button', { name: 'Rename the workspace' }).first().click()
await page.getByRole('textbox', { name: 'Workspace name' }).fill('studio')
await page.getByRole('button', { name: 'Rename the workspace' }).click()
await until('renamed', async () => (await readState()).workspaces.find((w) => w.id === music.id).name === 'studio')
await watcher.goto(at(music.id))
await until('the bookmark after a rename', async () => (await faceName(watcher)) === 'studio' && JSON.stringify(await shownProjects(watcher)) === '["atlas","tune"]')
check(true, 'after a rename, the bookmark opens the renamed workspace')
must((await api('PATCH', `/api/workspaces/${music.id}`, { name: 'music' })).status === 200, 'renamed back')
await watcher.goto(at(blank.id, `#/c/${maps}`))
await watcher.locator('.workspace-empty h1', { hasText: /^Workspace unavailable$/ }).waitFor()
check((await shownProjects(watcher)).length === 0 && (await head(watcher).count()) === 0 && (await watcher.locator('.needs-you > ul').count()) === 0, 'after a delete, the bookmark says Workspace unavailable, with no project, conversation or waiting row')
await watcher.getByRole('button', { name: /^Choose a workspace/ }).click()
await pop(watcher).waitFor()
check((await pop(watcher).getByRole('button', { name: 'Manage workspace' }).count()) === 0 && JSON.stringify((await choicesOf(watcher)).map((c) => c.current)) === '[false,false,false,false]', 'Choose a workspace opens the switcher, with nothing checked and no Manage')
await watcher.keyboard.press('Escape')
const unavailableRegister = watcher.getByRole('button', { name: 'Register a project (this workspace is unavailable)' })
check((await unavailableRegister.count()) === 1 && (await unavailableRegister.isDisabled()), 'an unavailable workspace offers Register disabled, saying why, so nothing registers into all projects alone from it')

// a membership removed from another browser takes an open conversation out
// of the pane, and its new output stays unread.
await watcher.goto(at(demo.id, `#/c/${rehearsal}`))
await until('rehearsal open', async () => (await head(watcher).textContent().catch(() => '')) === 'rehearsal')
must((await api('DELETE', `/api/workspaces/${demo.id}/projects/${stage.id}`)).status < 300, 'stage leaves demo')
await until('rehearsal leaves the pane', async () => (await head(watcher).count()) === 0)
await prompt(rehearsal, 'echo\nafter')
await t.idle(rehearsal)
await settle(watcher)
const rNow = await convOf(rehearsal)
check(rNow.read_seq < rNow.last_seq, `stage taken out of demo by another browser, rehearsal leaves the pane, and its new output stays unread: ${rNow.read_seq} of ${rNow.last_seq}`)
await join(demo, stage)
await watcher.close()

// at 200px: the switcher's line inside the panel with a long name given way,
// and its list inside the window.
const long = await made('a workspace with a very long name for the narrow panel')
const narrow = await t.page({ width: 1280, height: 900 })
await open(narrow, at(long.id))
const handle = narrow.getByRole('separator', { name: 'Resize the side panel' })
await handle.focus()
for (let i = 0; i < 30; i++) await handle.press('ArrowLeft')
await until('200px', async () => Math.round((await narrow.locator('.side').boundingBox()).width) === 200)
const line = await narrow.evaluate(() => {
  const side = document.querySelector('.side').getBoundingClientRect()
  const b = document.querySelector('.workspace-line .workspace-switch')
  const bb = b.getBoundingClientRect()
  const glyphs = [...b.querySelectorAll('svg')].map((s) => s.getBoundingClientRect())
  const name = b.querySelector('.workspace-switch-name')
  return {
    inside: bb.left >= side.left && bb.right <= side.right + 0.5,
    oneLine: bb.height < 40,
    glyphs: glyphs.length === 2 && glyphs.every((g) => g.width > 0 && g.right <= bb.right + 0.5),
    gaveWay: name.scrollWidth > name.clientWidth,
  }
})
check(line.inside && line.oneLine && line.glyphs && line.gaveWay, `at 200px the switcher's line stays inside the panel on one line, both glyphs whole, the long name given way: ${JSON.stringify(line)}`)
await face(narrow).click()
await pop(narrow).waitFor()
const popBox = await pop(narrow).boundingBox()
check(popBox.x >= 0 && popBox.y >= 0 && popBox.x + popBox.width <= 1280 && popBox.y + popBox.height <= 900, `its list opens inside the window: ${JSON.stringify(popBox)}`)
await narrow.screenshot({ path: `${t.dir}/shots/workspace-200.png`, clip: { x: 0, y: 0, width: 320, height: 360 } })
await narrow.close()

await t.done()
