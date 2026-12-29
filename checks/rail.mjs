// browser check: the rail's rings and the working mark, against the fakes.
//
//   make checks SUITE=rail
//
// what it checks, in each palette: the rail holds a ring for each starred
// project, in tree order, and none for a project that is not starred; a
// ring has a segment for each of its project's conversations not at rest,
// each in its mark's colour, and none for one at rest, in the order of its
// pop-out's rows, a conversation on two working contexts at its first row;
// the first segment ends at the top and the rest follow clockwise; one
// segment is one unbroken ring; a project of only conversations at rest
// shows the idle dot; ten conversations make ten segments and a title with
// the counts; a missing checkout is the tree's glyph at the
// ring's lower right, its reason in the title; only working and background
// work move, solid while they breathe; still, on a stale page and under
// reduced motion, they are dashes, and a stale ring is dimmed and titled
// last known, as is the count while something waits, to the eye and to a
// screen reader. the working mark morphs between a circle and an infinity
// on conversation and project rows, the activity line and running tools,
// always turning the same way, so where its line crosses itself travels
// from left to right in both halves of its turn. it fits beside other marks
// and holds as an infinity while still. a ring
// pressed opens its pop-out, whose heading opens its project's page, and
// leaves the rail (the switcher suite checks the rest of it); the count
// pressed opens the next waiting conversation, as Ctrl+/ does, and leaves
// the rail.
//
// what it saves, for an eye to judge, in shots/:
//   rail-{light,dark}.png       the rail at its own size
//   footer-{light,dark}-{expanded,collapsed}.png the live footer in each layout
//   rings-{light,dark}-*.png    the rings at three times size, four frames
//                               of a breath 0.4s apart, still and stale
//   marks-{light,dark}-*.png    the working mark beside the other marks
//   tool-{light,dark}-*.png     a running tool's row, through the morph
//   line-{light,dark}-*.png     the activity line, through the morph
//   adjacent-dark.png           a request's segment beside an error's, at
//                               the rail's own size
//   sheet-{light,dark}.png      the marks, activity line and tool frames
//   rings-sheet-{light,dark}.png the rail's frames
//   stale-{light,dark}-{open,collapsed}.png the page-wide bar at 200px and on the rail
import { readFileSync, renameSync } from 'node:fs'
import { reconnectable, ringPlaced, ringPlaces, suite } from './lib/mega.mjs'

const t = await suite('rail')
const { url, check, until, api, convOf, readState } = t

const rand = () => Math.random().toString(16).slice(2, 6)
const reg = async (name) => t.register(name, t.checkout(`${name}-${rand()}`))
const ringP = await reg('ring')
const soloP = await reg('solo')
const quietP = await reg('quiet')
const manyP = await reg('many')
const trioP = await reg('trio')
const groupedP = await reg('grouped')
const gonePath = t.checkout(`gone-${rand()}`)
const goneP = await t.register('gone', gonePath)
// not starred, so not on the rail.
const otherP = await reg('other')
for (const p of [ringP, soloP, quietP, manyP, trioP, groupedP, goneP]) await api('PATCH', `/api/projects/${p.id}`, { starred: true })

const L = async (p, name, text, working_contexts = []) => (await t.launch(p.id, 'claude', text, { name, working_contexts })).id
const readOf = async (id) => {
  const c = await convOf(id)
  await api('POST', `/api/conversations/${id}/read`, { seq: c.last_seq })
}
// ring: one conversation in each state, and one at rest.
const rWork = await L(ringP, 'r-working', 'tool 600000')
const rAsk = await L(ringP, 'r-asking', 'ask')
const rErr = await L(ringP, 'r-error', 'die\nbye')
const rUnread = await L(ringP, 'r-unread', 'echo\nhello')
const rBg = await L(ringP, 'r-background', 'background 1 600000')
const rLive = await L(ringP, 'r-live', 'echo\nhello')
const rRest = await L(ringP, 'r-rest', 'echo\nhello')
// solo: one working, one unbroken ring. quiet: one at rest.
const sWork = await L(soloP, 's-working', 'tool 600000')
const qRest = await L(quietP, 'q-rest', 'echo\nhello')
// trio: working beside unread, then live, then one at rest.
const tWork = await L(trioP, 't-working', 'tool 600000')
const tUnread = await L(trioP, 't-unread', 'echo\nhello')
const tLive = await L(trioP, 't-live', 'echo\nhello')
const tRest = await L(trioP, 't-rest', 'echo\nhello')
// grouped: on working contexts, so its rows are in another order than the
// project's: scratch, then alpha's design, build and shared, then beta's
// review and shared again.
const pDesign = await L(groupedP, 'p-design', 'echo\nhello', ['alpha'])
const pScratch = await L(groupedP, 'p-scratch', 'echo\nhello')
const pReview = await L(groupedP, 'p-review', 'ask', ['beta'])
const pBuild = await L(groupedP, 'p-build', 'tool 600000', ['alpha'])
const pShared = await L(groupedP, 'p-shared', 'die\nbye', ['beta', 'alpha'])
// many: ten, half unread and half working.
for (let i = 0; i < 10; i++) await L(manyP, `m-${i}`, i % 2 ? 'tool 600000' : 'echo\nhello')
await L(goneP, 'g-working', 'tool 600000')
const oUnread = await L(otherP, 'o-unread', 'echo\nhello')

for (const id of [rUnread, rLive, rRest, qRest, tUnread, tLive, tRest, pDesign, pScratch, oUnread]) await t.idle(id)
for (const id of [rLive, rRest, qRest, tLive, tRest, pDesign]) await readOf(id)
for (const id of [rRest, qRest, tRest]) await api('POST', `/api/conversations/${id}/release`)
await until('the background job alone', async () => {
  const c = await convOf(rBg)
  if (c.turn_active || !(c.background?.length > 0)) return false
  if (c.attention === 'unread') await readOf(rBg)
  return c.attention === 'idle'
})
await until(
  'each state',
  async () => {
    const [w, a, e, u, b, l, r, s, q, tw, tu, tl, tr] = await Promise.all([rWork, rAsk, rErr, rUnread, rBg, rLive, rRest, sWork, qRest, tWork, tUnread, tLive, tRest].map(convOf))
    return (
      w.attention === 'running' && a.attention === 'request' && e.attention === 'error' && u.attention === 'unread' && b.attention === 'idle' && b.background?.length > 0 &&
      l.attention === 'idle' && l.state === 'running' && r.state === 'none' && r.attention === 'idle' && s.attention === 'running' && q.state === 'none' &&
      tw.attention === 'running' && tu.attention === 'unread' && tl.state === 'running' && tl.attention === 'idle' && tr.state === 'none'
    )
  },
  60000,
)
await until('each state in grouped', async () => {
  const states = await Promise.all([pDesign, pScratch, pReview, pBuild, pShared].map(convOf))
  return states.map((c) => c.attention).join() === 'idle,unread,request,running,error' && states[0].state === 'running'
}, 60000)
renameSync(gonePath, `${gonePath}-away`)

const collapsed = () => localStorage.setItem('mega.panelCollapsed', 'true')
const segmentsOf = (ring) => ring.locator('.ring-segment').evaluateAll((ss) => ss.map((s) => s.getAttribute('class').replace('ring-segment ', '')))
// how each segment is drawn now: moving or not, and dashed or solid.
const drawn = (rail) =>
  rail.locator('.ring-segment').evaluateAll((ss) =>
    ss.map((s) => ({ kind: s.getAttribute('class').replace('ring-segment ', ''), moving: getComputedStyle(s).animationName !== 'none', dashed: getComputedStyle(s).strokeDasharray !== 'none' })),
  )
const breathing = (kind) => kind === 'ring-working' || kind === 'ring-background'
const ringFrames = [0, 400, 800, 1200]
const markFrames = [0, 625, 1250, 1875, 2500, 3125, 3750, 4375]
const workingPaths = '.working-shape path'
const seekMarks = (page, at) => page.locator('.working-shape').evaluateAll((shapes, seconds) => {
  for (const shape of shapes) {
    shape.pauseAnimations()
    shape.setCurrentTime(seconds)
  }
}, at / 1000)
const sampleMark = (mark) => mark.locator(workingPaths).evaluate((path) => {
  const { x, y, width, height } = path.getBBox()
  return { x, y, width, height, firstY: path.getPointAtLength(0).y }
})
// crossingsOf is where the line the browser draws crosses itself, by x
// across the mark's 16 units: wherever two of its chords that do not touch
// meet, a hair either side of a chord's end allowed, as at the infinity's
// centre, where the path starts.
const crossingsOf = (mark) => mark.locator(workingPaths).evaluate((path) => {
  const length = path.getTotalLength()
  const pts = Array.from({ length: 401 }, (_, i) => path.getPointAtLength((length * i) / 400))
  const found = []
  for (let i = 0; i < 400; i++) {
    for (let j = i + 2; j < 400; j++) {
      if (i === 0 && j === 399) continue
      const [a, b, c, e] = [pts[i], pts[i + 1], pts[j], pts[j + 1]]
      const den = (b.x - a.x) * (e.y - c.y) - (b.y - a.y) * (e.x - c.x)
      if (Math.abs(den) < 1e-12) continue
      const s = ((c.x - a.x) * (e.y - c.y) - (c.y - a.y) * (e.x - c.x)) / den
      const u = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den
      const at = a.x + s * (b.x - a.x)
      if (s >= -0.01 && s <= 1.01 && u >= -0.01 && u <= 1.01 && !found.some((x) => Math.abs(x - at) < 0.05)) found.push(at)
    }
  }
  return found
})
const stillInfinity = async (page, mark) => {
  await seekMarks(page, 0)
  const first = await sampleMark(mark)
  await seekMarks(page, 1250)
  const next = await sampleMark(mark)
  return first.width === 14 && first.firstY === 7 && JSON.stringify(first) === JSON.stringify(next)
}
const markStroke = (mark) => mark.locator(workingPaths).evaluate((path) => {
  const reference = document.createElement('span')
  reference.style.color = path.closest('.mark-background, .activity-background') ? 'var(--muted)' : 'var(--accent)'
  path.ownerSVGElement.parentElement.append(reference)
  const matches = getComputedStyle(path).stroke === getComputedStyle(reference).color
  reference.remove()
  return matches
})
const shots = `${t.dir}/shots`

for (const scheme of ['light', 'dark']) {
  const rp = await t.page({ colorScheme: scheme, init: collapsed })
  const stream = await reconnectable(rp)
  await rp.goto(`${url}/`)
  const rail = rp.locator('nav.rail')
  const ringOf = (name) => rail.locator(`.rail-mark[aria-label^="${name}:"]`)
  await until('the rings', async () => (await ringOf('ring').locator('.ring-segment').count()) === 6 && (await ringOf('gone').locator('.rail-missing').count()) === 1)

  const footer = rp.locator('.side-foot')
  await footer.getByRole('button', { name: /show the build/ }).waitFor()
  const captureFooter = async (layout) => {
    const panel = await rp.locator('.side').boundingBox()
    const foot = await footer.boundingBox()
    await rp.screenshot({
      path: `${shots}/footer-${scheme}-${layout}.png`,
      clip: { x: panel.x, y: foot.y - 8, width: panel.width, height: panel.y + panel.height - foot.y + 8 },
      scale: 'css',
    })
  }
  await captureFooter('collapsed')
  await footer.getByRole('button', { name: /^Expand the side panel/ }).click()
  await captureFooter('expanded')
  await footer.getByRole('button', { name: /^Collapse the side panel/ }).click()

  const marks = await rail.locator('.rail-mark').evaluateAll((ms) => ms.map((m) => m.getAttribute('aria-label').split(':')[0]))
  check(JSON.stringify(marks) === '["gone","grouped","many","quiet","ring","solo","trio"]', `${scheme}: a ring for each starred project, in tree order, and none for one not starred: ${JSON.stringify(marks)}`)
  const ringSegments = await segmentsOf(ringOf('ring'))
  check(JSON.stringify(ringSegments) === '["ring-working","ring-request","ring-error","ring-unread","ring-background","ring-live"]', `${scheme}: a segment for each conversation not at rest, in the order of its rows, none for the one at rest: ${JSON.stringify(ringSegments)}`)
  const groupedSegments = await segmentsOf(ringOf('grouped'))
  check(JSON.stringify(groupedSegments) === '["ring-unread","ring-live","ring-working","ring-error","ring-request"]', `${scheme}: with working contexts, a ring's segments follow its rows as grouped, not the project's order, one on two contexts at its first row: ${JSON.stringify(groupedSegments)}`)
  const places = Object.fromEntries(await Promise.all(['trio', 'grouped', 'ring', 'many'].map(async (name) => [name, await ringPlaces(ringOf(name))])))
  check(Object.values(places).map((p) => p.length).join() === '3,5,6,10' && Object.values(places).every(ringPlaced), `${scheme}: the first segment ends at the top and the rest follow clockwise, three being left, right and bottom: ${JSON.stringify(places)}`)
  const ringTitle = await ringOf('ring').getAttribute('title')
  check(ringTitle === 'ring: 1 waiting for your answer, 1 ended in an error, 1 unread, 2 working, 1 idle with the harness running', `${scheme}: the ring's title says each state, most urgent first: "${ringTitle}"`)
  check(JSON.stringify(await segmentsOf(ringOf('trio'))) === '["ring-working","ring-unread","ring-live"]' && (await ringOf('trio').getAttribute('title')) === 'trio: 1 unread, 1 working, 1 idle with the harness running', `${scheme}: trio's ring, working beside unread`)
  check((await ringOf('solo').getAttribute('title')) === 'solo: 1 working' && (await ringOf('solo').locator('circle.ring-working').count()) === 1 && (await ringOf('solo').locator('path').count()) === 0, `${scheme}: one segment is one unbroken ring, titled`)
  check((await ringOf('quiet').locator('.ring-idle').count()) === 1 && (await ringOf('quiet').getAttribute('title')) === 'quiet: 1 idle', `${scheme}: a project of only conversations at rest shows the idle dot`)
  check((await ringOf('many').locator('.ring-segment').count()) === 10 && (await ringOf('many').getAttribute('title')) === 'many: 5 unread, 5 working', `${scheme}: ten conversations, ten segments, and the counts in the title`)
  const goneTitle = await ringOf('gone').getAttribute('title')
  check(goneTitle === `gone: 1 working. The checkout is missing: '${gonePath}' (does not exist)` && (await ringOf('gone').locator('.rail-missing .icon').count()) === 1, `${scheme}: a missing checkout is the tree's glyph on the ring, its reason in the title: "${goneTitle}"`)

  const moving = await drawn(rail)
  check(
    moving.every((s) => s.moving === breathing(s.kind)) && moving.every((s) => !s.dashed),
    `${scheme}: only working and background work move, and every segment is solid while they do: ${JSON.stringify([...new Set(moving.filter((s) => s.moving).map((s) => s.kind))])}`,
  )
  const opacities = await ringOf('trio').locator('.ring-segment').evaluateAll(async (ss) => {
    const seen = []
    for (let i = 0; i < 8; i++) {
      seen.push(Number(getComputedStyle(ss[0]).opacity))
      await new Promise((r) => setTimeout(r, 100))
    }
    return seen
  })
  check(Math.max(...opacities) - Math.min(...opacities) > 0.3, `${scheme}: a working segment breathes, its opacity moving through the breath: ${JSON.stringify(opacities.map((o) => o.toFixed(2)))}`)
  await rail.screenshot({ path: `${shots}/rail-${scheme}.png` })
  if (scheme === 'dark') {
    // a request's segment beside an error's, at the rail's own size.
    await ringOf('ring').screenshot({ path: `${shots}/adjacent-dark.png` })
  }

  // three times size: the rings through a breath, still and stale.
  const zp = await t.page({ colorScheme: scheme, scale: 3, height: 480, init: collapsed })
  const zStream = await reconnectable(zp)
  await zp.goto(`${url}/`)
  const zr = zp.locator('nav.rail .rail-projects')
  await zr.locator('.rail-missing').waitFor()
  const zBox = await zr.boundingBox()
  const zClip = { x: 0, y: zBox.y - 4, width: 44, height: zBox.height + 8 }
  for (const [i, at] of ringFrames.entries()) {
    if (i > 0) await zp.waitForTimeout(400)
    await zp.screenshot({ path: `${shots}/rings-${scheme}-${at}.png`, clip: zClip })
  }
  await zp.emulateMedia({ reducedMotion: 'reduce' })
  const still = await drawn(zp.locator('nav.rail'))
  check(still.every((s) => !s.moving && s.dashed === breathing(s.kind)), `${scheme}: under reduced motion every ring is still, working and background work dashed`)
  await zp.screenshot({ path: `${shots}/rings-${scheme}-still.png`, clip: zClip })
  await zp.emulateMedia({ reducedMotion: 'no-preference' })
  await zStream.drop()
  await until('the zoomed rings last known', async () => (await zp.locator('nav.rail .ring.mark-stale').count()) > 0)
  await zp.screenshot({ path: `${shots}/rings-${scheme}-stale.png`, clip: zClip })

  // a stale page: every ring dimmed and still, its title last known.
  await stream.drop()
  await until('the rings last known', async () => (await rail.locator('.rail-mark[aria-label^="Last known: "]').count()) === 7)
  const staleDrawn = await drawn(rail)
  const dimmed = await rail.locator('.rail-projects .ring').evaluateAll((rs) => rs.every((r) => r.classList.contains('mark-stale') && Number(getComputedStyle(r).opacity) < 1))
  check(dimmed && staleDrawn.every((s) => !s.moving && s.dashed === breathing(s.kind)), `${scheme}: on a stale page every ring is dimmed and still, working and background work dashed`)
  check((await rail.locator('.rail-mark[aria-label^="Last known: solo:"]').getAttribute('title')) === 'Last known: solo: 1 working', `${scheme}: and its title says last known`)
  // the count says the same, to the eye and to a screen reader: its title
  // and its accessible name are one text, led by "Last known:".
  const staleCount = await rail.locator('.rail-count').evaluate((e) => ({ title: e.getAttribute('title'), name: e.getAttribute('aria-label'), dim: Number(getComputedStyle(e).opacity) < 1 }))
  check(staleCount.title === staleCount.name && staleCount.name.startsWith('Last known: ') && staleCount.name.endsWith('. Open the next (Ctrl+/)') && staleCount.dim, `${scheme}: on a stale page the count is dimmed, and its title and accessible name both say last known: ${JSON.stringify(staleCount)}`)
  await rp.locator('.stale-bar').waitFor()
  check((await drawn(rail)).every((s) => !s.moving), `${scheme}: the rings remain still under the stale bar`)
  await stream.catchUp()
  await until('current again', async () => (await rail.locator('.rail-mark[aria-label^="Last known: "]').count()) === 0)

  const pp = await t.page({ colorScheme: scheme, scale: 2, width: 1100, height: 1000, init: () => localStorage.setItem('mega.panelWidth', '200') })
  const markStream = await reconnectable(pp)
  await pp.goto(`${url}/#/c/${tWork}`)
  const treeMark = (id) => pp.locator(`.tree-children [data-conversation="${id}"] .mark`)
  const projectMark = pp.locator('.project-item', { has: pp.locator('.tree-label', { hasText: /^solo$/ }) }).locator('.mark')
  const activityMark = pp.locator('.activity .spinner')
  const toolMark = pp.locator('.events .spinner')
  const working = treeMark(tWork)
  const liveMarks = [working, projectMark, activityMark, toolMark, treeMark(rBg)]
  await toolMark.waitFor()
  check((await Promise.all(liveMarks.map(markStroke))).every(Boolean), `${scheme}: conversation, project, activity and tool paths take the accent, and the background path takes the muted colour`)
  check((await activityMark.boundingBox()).width === 12 && await toolMark.evaluate((m) => Math.abs(m.getBoundingClientRect().width - parseFloat(getComputedStyle(m).fontSize) * 0.8) < 0.02), `${scheme}: the activity mark fills its 12px box and the tool mark its 0.8em box`)

  const xOfName = (id) => pp.locator(`.tree-children [data-conversation="${id}"] .tree-label`).evaluate((label) => label.getBoundingClientRect().x)
  check((await working.boundingBox()).width === 11 && (await xOfName(tWork)) === (await xOfName(tUnread)), `${scheme}: the row mark is 11px and the working and unread names line up`)
  const first = await sampleMark(working)
  await until('the working path morphs on its own', async () => Math.abs((await sampleMark(working)).width - first.width) > 0.5)

  const dp = await t.page({ colorScheme: scheme })
  await dp.goto(`${url}/#/c/${rBg}`)
  const backgroundActivity = dp.locator('.activity-background .spinner')
  await backgroundActivity.waitFor()
  check(await markStroke(backgroundActivity), `${scheme}: the background activity path takes the muted colour`)
  await dp.goto(`${url}/#/p/${ringP.id}`)
  const projectPageMark = dp.locator('.conversation-list .tree-item', { has: dp.getByText('r-working', { exact: true }) }).locator('.mark')
  await projectPageMark.locator(workingPaths).waitFor()
  check(await markStroke(projectPageMark), `${scheme}: the working conversation on its project page uses the accent path`)
  await dp.close()

  const comparison = treeMark(rWork).locator('xpath=ancestor::ul[1]')
  await comparison.scrollIntoViewIfNeeded()
  const comparisonBox = await comparison.boundingBox()
  const { x: markX } = await treeMark(rWork).boundingBox()
  const marksClip = { ...comparisonBox, x: markX - 8, width: 145 }
  const tool = await toolMark.boundingBox()
  const line = await pp.locator('.activity').boundingBox()
  const toolClip = { x: tool.x - 230, y: tool.y - 10, width: 280, height: tool.height + 20 }
  const lineClip = { x: line.x - 8, y: line.y - 8, width: 280, height: line.height + 16 }
  const saveMarks = async (at) => {
    await pp.screenshot({ path: `${shots}/marks-${scheme}-${at}.png`, clip: marksClip })
    await pp.screenshot({ path: `${shots}/tool-${scheme}-${at}.png`, clip: toolClip })
    await pp.screenshot({ path: `${shots}/line-${scheme}-${at}.png`, clip: lineClip })
  }

  const shapes = []
  const crossings = []
  for (const at of markFrames) {
    await seekMarks(pp, at)
    shapes.push(await sampleMark(working))
    crossings.push(await crossingsOf(working))
    await saveMarks(at)
  }
  check(shapes.every(({ x, y, width, height }) => x >= 0.99 && x + width <= 15.01 && y >= 0.99 && y + height <= 13.01), `${scheme}: the path and its 2-unit stroke fit within the view box through the turn`)
  check(shapes.map(({ width }) => Math.round(width)).filter((_, i) => i % 2 === 0).join(',') === '8,14,8,14' && shapes[0].firstY === 3 && shapes[4].firstY === 11, `${scheme}: the two circles face opposite ways and each opens into the infinity`)
  // an eighth of a turn in, in each half, the line crosses itself left of
  // the centre, and three eighths in, right of it: the crossing comes in at
  // the left and goes out at the right both times, rather than going back.
  const crossed = crossings.map((xs) => xs.map((x) => x.toFixed(1)).join('/') || '-').join(' ')
  check([1, 5].every((i) => crossings[i].length === 1 && crossings[i][0] < 8) && [3, 7].every((i) => crossings[i].length === 1 && crossings[i][0] > 8), `${scheme}: where the line crosses itself travels left to right in both halves of the turn: ${crossed}`)

  await pp.emulateMedia({ reducedMotion: 'reduce' })
  await working.locator('animate').waitFor({ state: 'detached' })
  for (const mark of liveMarks) {
    check(await stillInfinity(pp, mark), `${scheme}: ${await mark.getAttribute('aria-label')} holds its infinity under reduced motion`)
  }
  await saveMarks('still')

  await pp.emulateMedia({ reducedMotion: 'no-preference' })
  await working.locator('animate').waitFor({ state: 'attached' })
  await markStream.drop()
  await pp.locator(`.tree-children [data-conversation="${tWork}"] .mark-stale`).waitFor()
  check(await stillInfinity(pp, working) && await stillInfinity(pp, projectMark) && await stillInfinity(pp, treeMark(rBg))
    && await working.evaluate((mark) => Number(getComputedStyle(mark).opacity) < 1), `${scheme}: stale working rows hold the infinity, dimmed`)
  await pp.screenshot({ path: `${shots}/marks-${scheme}-stale.png`, clip: marksClip })
  const bar = pp.locator('.stale-bar')
  await bar.waitFor()
  check((await activityMark.count()) === 0 && (await toolMark.count()) === 0 && (await pp.locator('.working-shape animate').count()) === 0,
    `${scheme}: the activity line and running tool show their last-known text and no working shape animates under the bar`)
  for (const panel of ['open', 'collapsed']) {
    const bounds = await bar.boundingBox()
    const side = await pp.locator('.side').boundingBox()
    check(bounds.x === 0 && bounds.y === 0 && bounds.width === pp.viewportSize().width && side.y === bounds.height
      && (panel === 'open' ? side.width === 200 : side.width < 200), `${scheme}: the bar spans the window above the ${panel} panel`)
    await pp.screenshot({ path: `${shots}/stale-${scheme}-${panel}.png`, scale: 'css' })
    if (panel === 'open') {
      await pp.getByRole('button', { name: /^Collapse the side panel/ }).click()
      await pp.locator('nav.rail').waitFor()
    }
  }

  const sheet = await t.page({ colorScheme: scheme })
  const img = (prefix, at) => `<img src="data:image/png;base64,${readFileSync(`${shots}/${prefix}-${scheme}-${at}.png`).toString('base64')}">`
  const figure = (at, images) => `<figure><figcaption>${typeof at === 'number' ? `${(at / 1000).toFixed(3)} s` : at}</figcaption>${images.map((prefix) => img(prefix, at)).join('')}</figure>`
  const style = `<style>
    body { background: ${scheme === 'light' ? '#efeee9' : '#232427'}; color: ${scheme === 'light' ? '#24231f' : '#e6e4de'}; font: 13px monospace; margin: 16px; }
    section { display: grid; grid-template-columns: repeat(4, max-content); gap: 16px; margin-bottom: 16px; }
    figure { margin: 0; } img { display: block; margin-bottom: 2px; } figcaption { margin-bottom: 4px; }
    .small img { zoom: 0.75; }
  </style>`
  await sheet.setContent(`${style}
    <section>${[...markFrames, 'still', 'stale'].map((at) => figure(at, ['marks'])).join('')}</section>
    <section class="small">${[0, 1250, 'still'].map((at) => figure(at, ['line', 'tool'])).join('')}</section>`)
  await sheet.screenshot({ path: `${shots}/sheet-${scheme}.png`, fullPage: true })
  await sheet.setContent(`${style}<section>${[...ringFrames, 'still', 'stale'].map((at) => figure(at, ['rings'])).join('')}</section>`)
  await sheet.screenshot({ path: `${shots}/rings-sheet-${scheme}.png`, fullPage: true })
  for (const p of [zp, pp, sheet]) await p.close()

  if (scheme === 'dark') {
    // the pop-out's rows, each once, are the ring's segments in order.
    await ringOf('grouped').click()
    const grouped = rp.getByRole('dialog', { name: 'Conversations in grouped' })
    await grouped.waitFor()
    const rows = await grouped.locator('[data-conversation]').evaluateAll((lis) => lis.map((li) => li.dataset.conversation))
    check(JSON.stringify(rows) === JSON.stringify([pScratch, pDesign, pBuild, pShared, pReview, pShared]), 'the grouped ring’s pop-out lists its rows in the order of its segments, the shared conversation again under its second context')
    await rp.keyboard.press('Escape')
    // a ring pressed: its pop-out, whose heading opens its project's page,
    // and the rail still there.
    await ringOf('quiet').click()
    await rp.getByRole('dialog', { name: 'Conversations in quiet' }).getByRole('link', { name: 'quiet' }).click()
    await until('quiet page', async () => rp.url().endsWith(`#/p/${quietP.id}`))
    check((await rail.count()) === 1, 'a ring pressed opens its pop-out, whose heading opens the project’s page, leaving the panel collapsed')
    // the count pressed: the next waiting conversation, as Ctrl+/ opens it,
    // and the rail still there. the first opened is read, so the second
    // press opens what was second.
    const count = rail.locator('.rail-count')
    const shown = (await readState()).needs_you
    check((await count.evaluate((e) => e.tagName)) === 'BUTTON' && (await count.textContent()) === String(shown.length), `while something waits the count is a control: ${await count.getAttribute('title')}`)
    await count.click()
    await until('the first opened', async () => rp.url().endsWith(`#/c/${shown[0]}`))
    await count.click()
    await until('the second opened', async () => rp.url().endsWith(`#/c/${shown[1]}`))
    check((await rail.count()) === 1, 'the count pressed opens the first waiting conversation, then the second, in the list’s order, leaving the panel collapsed')
  }
  await rp.close()
}

// Fill the rail on a short viewport. Scrolling from its first project to
// its last leaves the same footer controls in reach.
for (let i = 1; i <= 18; i++) {
  const project = await reg(`scroll-${String(i).padStart(2, '0')}`)
  await api('PATCH', `/api/projects/${project.id}`, { starred: true })
}
const compact = await t.page({ height: 420, init: collapsed })
await compact.goto(url)
const compactRail = compact.locator('nav.rail')
const projects = compactRail.locator('.rail-projects')
const compactFoot = compactRail.locator('.side-foot')
const last = projects.getByRole('button', { name: /^trio:/ })
await last.waitFor()
await compactFoot.getByRole('button', { name: /show the build/ }).waitFor()
const beforeScroll = await compactFoot.boundingBox()
const panelBox = await compactRail.boundingBox()
const listBox = await projects.boundingBox()
const actions = await compactFoot.locator('.side-foot-actions button').evaluateAll((buttons) => buttons.map((button) => {
  const { x, y, width, height } = button.getBoundingClientRect()
  return { name: button.getAttribute('aria-label'), center: x + width / 2, top: y, bottom: y + height }
}))
const expected = ['Switch to the dark palette', 'Search (Ctrl+Shift+Space)', 'Plan limits', 'Keyboard shortcuts', 'Shut down when every agent is idle', "Expand the side panel (Ctrl+')"]
const statusBox = await compactFoot.getByRole('img', { name: 'Live' }).boundingBox()
const aboutBox = await compactFoot.getByRole('button', { name: /show the build/ }).boundingBox()
check(actions.map(({ name }) => name).join('|') === expected.join('|')
  && actions.every(({ center, top }, i) => Math.abs(center - (panelBox.x + (panelBox.width - 1) / 2)) <= 1 && (i === 0 || top >= actions[i - 1].bottom))
  && statusBox.y >= actions.at(-1).bottom && aboutBox.y >= statusBox.y + statusBox.height
  && Math.abs(panelBox.y + panelBox.height - aboutBox.y - aboutBox.height - 10) <= 1,
'the rail has six centered controls in order, with status and About below them at its foot')
check(await projects.locator('.rail-mark').count() === 25 && (await last.boundingBox()).y >= listBox.y + listBox.height,
  '25 starred projects overflow the list above the footer')
await last.scrollIntoViewIfNeeded()
const lastBox = await last.boundingBox()
check(await projects.evaluate((list) => list.scrollTop > 0)
  && lastBox.y >= listBox.y && lastBox.y + lastBox.height <= listBox.y + listBox.height + 1
  && JSON.stringify(await compactFoot.boundingBox()) === JSON.stringify(beforeScroll),
'the last ring scrolls into view and the footer stays in place')
await compactFoot.getByRole('button', { name: 'Switch to the dark palette' }).click()
await compactFoot.getByRole('button', { name: 'Switch to the light palette' }).waitFor()
check((await compact.locator('html').getAttribute('data-palette')) === 'dark', 'the rail palette control switches the page with the rings scrolled')
await compactFoot.getByRole('button', { name: /^Expand the side panel/ }).click()
await compact.locator('nav.sidebar .side-foot').getByRole('button', { name: 'Switch to the light palette' }).waitFor()
check(true, 'the bottom chevron expands the panel and keeps the chosen palette')
await compact.close()

if (process.env.MEGA_CHECK_GECKODRIVER) {
  const { checkGeckoWorkingMark } = await import('./lib/working-mark-gecko.mjs')
  await checkGeckoWorkingMark(t, tWork)
}

await t.done()
