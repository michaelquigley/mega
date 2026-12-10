// browser check: the rail's rings and the pulse, against the fakes.
//
//   make checks SUITE=rail
//
// what it checks, in each palette: the rail holds a ring for each starred
// project, in tree order, and none for a project that is not starred; a
// ring has a segment for each of its project's conversations not at rest,
// in the project's order, each in its mark's colour, and none for one at
// rest; one segment is one unbroken ring; a project of only conversations
// at rest shows the idle dot; ten conversations make ten segments and a
// title with the counts; a missing checkout is the tree's glyph at the
// ring's lower right, its reason in the title; only working and background
// work move, solid while they breathe; still, on a stale page and under
// reduced motion, they are dashes, and a stale ring is dimmed and titled
// last known, as is the count while something waits, to the eye and to a
// screen reader. the pulse is the working mark on a conversation's row, a
// project's, the activity line and a running tool's row, its dot at the
// ring's centre and never as small as the idle dot, and still in the same
// two cases. a ring pressed opens its project's page and leaves the rail;
// the count pressed opens the next waiting conversation, as Ctrl+/ does, and
// leaves the rail.
//
// what it saves, for an eye to judge, in shots/:
//   rail-{light,dark}.png       the rail at its own size
//   rings-{light,dark}-*.png    the rings at three times size, four frames
//                               of a breath 0.4s apart, still and stale
//   trio-{light,dark}-*.png     a project's rows: working beside unread,
//                               live and idle, the same frames
//   tool-{light,dark}-*.png     a running tool's row, the same frames
//   line-{light,dark}-*.png     the activity line, the same frames
//   adjacent-dark.png           a request's segment beside an error's, at
//                               the rail's own size
//   sheet-{light,dark}.png      all of the frames above on one page
import { readFileSync, renameSync } from 'node:fs'
import { reconnectable, suite } from './lib/mega.mjs'

const t = await suite('rail')
const { url, check, until, api, convOf, workspace } = t

const rand = () => Math.random().toString(16).slice(2, 6)
const reg = async (name) => t.register(name, t.checkout(`${name}-${rand()}`))
const ringP = await reg('ring')
const soloP = await reg('solo')
const quietP = await reg('quiet')
const manyP = await reg('many')
const trioP = await reg('trio')
const gonePath = t.checkout(`gone-${rand()}`)
const goneP = await t.register('gone', gonePath)
// not starred, so not on the rail.
const otherP = await reg('other')
for (const p of [ringP, soloP, quietP, manyP, trioP, goneP]) await api('PATCH', `/api/projects/${p.id}`, { starred: true })

const L = async (p, name, text) => (await t.launch(p.id, 'claude', text, { name })).id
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
// many: ten, half unread and half working.
for (let i = 0; i < 10; i++) await L(manyP, `m-${i}`, i % 2 ? 'tool 600000' : 'echo\nhello')
await L(goneP, 'g-working', 'tool 600000')
const oUnread = await L(otherP, 'o-unread', 'echo\nhello')

for (const id of [rUnread, rLive, rRest, qRest, tUnread, tLive, tRest, oUnread]) await t.idle(id)
for (const id of [rLive, rRest, qRest, tLive, tRest]) await readOf(id)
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
renameSync(gonePath, `${gonePath}-away`)

const collapsed = () => localStorage.setItem('mega.panelCollapsed', 'true')
const segmentsOf = (ring) => ring.locator('.ring-segment').evaluateAll((ss) => ss.map((s) => s.getAttribute('class').replace('ring-segment ', '')))
// how each segment is drawn now: moving or not, and dashed or solid.
const drawn = (rail) =>
  rail.locator('.ring-segment').evaluateAll((ss) =>
    ss.map((s) => ({ kind: s.getAttribute('class').replace('ring-segment ', ''), moving: getComputedStyle(s).animationName !== 'none', dashed: getComputedStyle(s).strokeDasharray !== 'none' })),
  )
const breathing = (kind) => kind === 'ring-working' || kind === 'ring-background'
const frames = [0, 400, 800, 1200]
const shots = `${t.dir}/shots`

for (const scheme of ['light', 'dark']) {
  const rp = await t.page({ colorScheme: scheme, init: collapsed })
  const stream = await reconnectable(rp)
  await rp.goto(`${url}/`)
  const rail = rp.locator('nav.rail')
  const ringOf = (name) => rail.locator(`.rail-mark[aria-label^="${name}:"]`)
  await until('the rings', async () => (await ringOf('ring').locator('.ring-segment').count()) === 6 && (await ringOf('gone').locator('.rail-missing').count()) === 1)

  const marks = await rail.locator('.rail-mark').evaluateAll((ms) => ms.map((m) => m.getAttribute('aria-label').split(':')[0]))
  check(JSON.stringify(marks) === '["gone","many","quiet","ring","solo","trio"]', `${scheme}: a ring for each starred project, in tree order, and none for one not starred: ${JSON.stringify(marks)}`)
  const ringSegments = await segmentsOf(ringOf('ring'))
  check(JSON.stringify(ringSegments) === '["ring-working","ring-request","ring-error","ring-unread","ring-background","ring-live"]', `${scheme}: a segment for each conversation not at rest, in the project's order, none for the one at rest: ${JSON.stringify(ringSegments)}`)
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
  for (const [i, at] of frames.entries()) {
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
  await until('the rings last known', async () => (await rail.locator('.rail-mark[aria-label^="Last known: "]').count()) === 6)
  const staleDrawn = await drawn(rail)
  const dimmed = await rail.locator('.rail-projects .ring').evaluateAll((rs) => rs.every((r) => r.classList.contains('mark-stale') && Number(getComputedStyle(r).opacity) < 1))
  check(dimmed && staleDrawn.every((s) => !s.moving && s.dashed === breathing(s.kind)), `${scheme}: on a stale page every ring is dimmed and still, working and background work dashed`)
  check((await rail.locator('.rail-mark[aria-label^="Last known: solo:"]').getAttribute('title')) === 'Last known: solo: 1 working', `${scheme}: and its title says last known`)
  // the count says the same, to the eye and to a screen reader: its title
  // and its accessible name are one text, led by "Last known:".
  const staleCount = await rail.locator('.rail-count').evaluate((e) => ({ title: e.getAttribute('title'), name: e.getAttribute('aria-label'), dim: Number(getComputedStyle(e).opacity) < 1 }))
  check(staleCount.title === staleCount.name && staleCount.name.startsWith('Last known: ') && staleCount.name.endsWith('. Open the next (Ctrl+/)') && staleCount.dim, `${scheme}: on a stale page the count is dimmed, and its title and accessible name both say last known: ${JSON.stringify(staleCount)}`)
  await stream.catchUp()
  await until('current again', async () => (await rail.locator('.rail-mark[aria-label^="Last known: "]').count()) === 0)

  // the pulse, in the panel, on the activity line and a running tool's row.
  const pp = await t.page({ colorScheme: scheme, scale: 3, width: 1100, height: 1000 })
  await pp.goto(`${url}/#/c/${tWork}`)
  await pp.locator('.activity .spinner').waitFor()
  const pulses = await pp.evaluate(() => [...document.querySelectorAll('.mark-running, .spinner')].map((m) => getComputedStyle(m, '::before').animationName))
  check(pulses.length >= 4 && pulses.every((a) => a === 'breathe'), `${scheme}: the working mark is the pulse on a conversation's row, a project's, the activity line and a running tool's row: ${pulses.length}`)
  // the dot and the ring share the mark's box, so they are drawn about one
  // centre; and the low point of a breath keeps the dot above the idle dot.
  const geometry = await pp.locator('.tree-children .mark-running').first().evaluate((m) => {
    const before = getComputedStyle(m, '::before')
    const after = getComputedStyle(m, '::after')
    return { before: before.inset, after: after.inset, low: [...document.styleSheets].flatMap((s) => [...s.cssRules]).find((r) => r.name === 'breathe')?.cssRules[0].style.transform }
  })
  check(geometry.before === geometry.after && geometry.low === 'scale(1)', `${scheme}: the dot shares the ring's box, and a breath's low point is its own 6px, above the idle dot's 5px: ${JSON.stringify(geometry)}`)
  const trioRows = pp.locator('.projects li', { has: pp.locator('.project-item .tree-label', { hasText: /^trio$/ }) })
  await trioRows.scrollIntoViewIfNeeded()
  const trioBox = await trioRows.boundingBox()
  const tool = await pp.locator('.events .spinner').first().boundingBox()
  const line = await pp.locator('.activity').boundingBox()
  const toolClip = { x: tool.x - 230, y: tool.y - 10, width: 280, height: tool.height + 20 }
  const lineClip = { x: line.x - 8, y: line.y - 8, width: 360, height: line.height + 16 }
  for (const [i, at] of frames.entries()) {
    if (i > 0) await pp.waitForTimeout(400)
    await pp.screenshot({ path: `${shots}/trio-${scheme}-${at}.png`, clip: trioBox })
    await pp.screenshot({ path: `${shots}/tool-${scheme}-${at}.png`, clip: toolClip })
    await pp.screenshot({ path: `${shots}/line-${scheme}-${at}.png`, clip: lineClip })
  }
  await pp.emulateMedia({ reducedMotion: 'reduce' })
  const pulseStill = await pp.evaluate(() => [...document.querySelectorAll('.mark-running, .spinner')].map((m) => getComputedStyle(m, '::before').animationName))
  check(pulseStill.every((a) => a === 'none'), `${scheme}: under reduced motion the pulse is still`)
  await pp.screenshot({ path: `${shots}/trio-${scheme}-still.png`, clip: trioBox })
  await pp.screenshot({ path: `${shots}/tool-${scheme}-still.png`, clip: toolClip })
  await pp.screenshot({ path: `${shots}/line-${scheme}-still.png`, clip: lineClip })

  // the sheet: every frame on one page, drawn by the browser.
  const sheet = await t.page({ colorScheme: scheme })
  const img = (name) => `<figure><img src="data:image/png;base64,${readFileSync(`${shots}/${name}.png`).toString('base64')}"><figcaption>${name.replace(/^\w+-\w+-/, '')}</figcaption></figure>`
  const row = (prefix, extra) => `<section>${[...frames, ...extra].map((at) => img(`${prefix}-${scheme}-${at}`)).join('')}</section>`
  await sheet.setContent(`<style>
    body { background: ${scheme === 'light' ? '#efeee9' : '#232427'}; color: ${scheme === 'light' ? '#24231f' : '#e6e4de'}; font: 13px monospace; margin: 16px; }
    section { align-items: flex-start; display: flex; gap: 16px; margin-bottom: 16px; }
    figure { margin: 0; } img { display: block; } figcaption { margin-top: 4px; }
  </style>${row('rings', ['still', 'stale'])}${row('trio', ['still'])}${row('tool', ['still'])}${row('line', ['still'])}`)
  await sheet.screenshot({ path: `${shots}/sheet-${scheme}.png`, fullPage: true })
  for (const p of [zp, pp, sheet]) await p.close()

  if (scheme === 'dark') {
    // a ring pressed: its project's page, and the rail still there.
    await ringOf('quiet').click()
    await until('quiet page', async () => rp.url().endsWith(`#/p/${quietP.id}`))
    check((await rail.count()) === 1, 'a ring pressed opens its project’s page and leaves the panel collapsed')
    // the count pressed: the next waiting conversation, as Ctrl+/ opens it,
    // and the rail still there. the first opened is read, so the second
    // press opens what was second.
    const count = rail.locator('.rail-count')
    const shown = (await workspace()).needs_you
    check((await count.evaluate((e) => e.tagName)) === 'BUTTON' && (await count.textContent()) === String(shown.length), `while something waits the count is a control: ${await count.getAttribute('title')}`)
    await count.click()
    await until('the first opened', async () => rp.url().endsWith(`#/c/${shown[0]}`))
    await count.click()
    await until('the second opened', async () => rp.url().endsWith(`#/c/${shown[1]}`))
    check((await rail.count()) === 1, 'the count pressed opens the first waiting conversation, then the second, in the list’s order, leaving the panel collapsed')
  }
  await rp.close()
}

await t.done()
