// probe: two questions project-tags asks before it is built.
//
//   node probes/project-tags/probe.mjs
//
// run it as the checks are run (MEGA_CHECKS_DIR and MEGA_CHECK_BIN set, or
// through make checks' defaults). it uses the checks' own library, so it
// starts a scratch mega on the checks' port with its scratch in
// <checks root>/project-tags-probe, against the committed fakes. nothing
// reaches a real harness or the operator's mega.
//
// keys: whether the checks' Chromium hands the page Ctrl+| (Ctrl and Shift
// with the physical Backslash key) and Ctrl+\ from the page, from the reply
// box, and from the rail, and whether either types into the reply box. it
// listens on the window in the capture phase and records what arrives.
//
// width: whether the side panel's first line holds the "Needs you" heading
// with a two-digit count and a word-bearing glyph button at the panel's
// narrowest, 200px. the button is a stand-in made from the page's own
// classes (.pop-out, .icon-button.with-word), so the measure is of the
// page's styles; it does not need the control to exist. it measures at 200,
// 220 and 280px (the default), first with the page's styles as they are, then
// with one way of giving way: the heading never wraps, the "+N" is kept, and
// the first tag's name takes what room is left, ending in an ellipsis.
import { suite } from '../../checks/lib/mega.mjs'

const t = await suite('project-tags-probe')
const { url, until, api, say } = t

const proj = await t.register('music', t.checkout('music'))
const conv = await t.launch(proj.id, 'claude', 'hello')
await t.idle(conv.id)

const page = await t.page({
  init: () => {
    window.__keys = []
    window.addEventListener(
      'keydown',
      (e) => window.__keys.push({ code: e.code, key: e.key, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, where: document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.tagName }),
      true,
    )
  },
})
await page.goto(`${url}/#/c/${conv.id}`)
const reply = page.getByRole('textbox', { name: 'Reply' })
await reply.waitFor()

const pressed = async (where, chord) => {
  await page.evaluate(() => (window.__keys = []))
  await page.keyboard.press(chord)
  await page.waitForTimeout(150)
  const keys = await page.evaluate(() => window.__keys)
  say(`${where}, ${chord}: ${JSON.stringify(keys)}`)
}

// from the page: the conversation's heading, not a field.
await page.locator('.conversation-head h1').click()
await pressed('page', 'Control+Shift+Backslash')
await pressed('page', 'Control+Backslash')

// from the reply box, with a draft, which neither chord should change.
await reply.click()
await reply.fill('a draft')
await pressed('reply box', 'Control+Shift+Backslash')
await pressed('reply box', 'Control+Backslash')
say(`reply box after both: ${JSON.stringify(await reply.inputValue())}`)
await reply.fill('')

// from the rail.
await page.locator('.conversation-head h1').click()
await page.keyboard.press('Control+Quote')
await page.locator('nav.rail').waitFor()
await pressed('rail', 'Control+Shift+Backslash')
await pressed('rail', 'Control+Backslash')
await page.keyboard.press('Control+Quote')
await page.locator('nav.sidebar').waitFor()

// the first line at 200px.
const handle = page.getByRole('separator', { name: 'Resize the side panel' })
await handle.focus()
for (let i = 0; i < 30; i++) await handle.press('ArrowLeft')
await until('200px', async () => Math.round((await page.locator('.side').boundingBox()).width) === 200)

// given way: the heading never wraps, the word's "+N" is kept, and the
// first tag's name takes what room is left, ending in an ellipsis.
const giveWay = (on) =>
  page.evaluate((on) => {
    document.querySelector('#probe-give-way')?.remove()
    if (!on) return
    const style = document.createElement('style')
    style.id = 'probe-give-way'
    style.textContent = `
      .needs-you .section-head { gap: 4px; }
      .needs-you .section-head h2 { white-space: nowrap; flex: none; }
      .probe-control { min-width: 0; display: flex; }
      .probe-control .icon-button { min-width: 0; max-width: 100%; }
      .probe-control .word { display: flex; min-width: 0; white-space: nowrap; }
      .probe-control .word .name { overflow: hidden; text-overflow: ellipsis; min-width: 0; }
      .probe-control .word .more { flex: none; }
    `
    document.head.append(style)
  }, on)

const measure = (heading, word) =>
  page.evaluate(
    ([heading, word]) => {
      const head = document.querySelector('.needs-you .section-head')
      head.querySelector('.probe-control')?.remove()
      const h2 = head.querySelector('h2')
      h2.textContent = heading
      // a glyph borrowed from the page's own register control.
      const svg = document.querySelector('.projects .section-head .icon-button svg').cloneNode(true)
      const wrap = document.createElement('span')
      wrap.className = 'pop-out probe-control'
      const button = document.createElement('button')
      button.type = 'button'
      button.className = 'icon-button with-word'
      const w = document.createElement('span')
      w.className = 'word'
      const [name, more] = word.split(' ')
      const n = document.createElement('span')
      n.className = 'name'
      n.textContent = name
      w.append(n)
      if (more) {
        const m = document.createElement('span')
        m.className = 'more'
        m.textContent = `\u00a0${more}`
        w.append(m)
      }
      button.append(svg)
      if (word) button.append(w)
      wrap.append(button)
      head.append(wrap)
      const side = document.querySelector('.side').getBoundingClientRect()
      const hb = h2.getBoundingClientRect()
      const bb = button.getBoundingClientRect()
      const wb = w.isConnected ? w.getBoundingClientRect() : null
      return {
        heading,
        word,
        side: Math.round(side.width),
        head: Math.round(head.getBoundingClientRect().width),
        h2: Math.round(hb.width),
        h2Needs: h2.scrollWidth,
        h2Lines: Math.round(hb.height / parseFloat(getComputedStyle(h2).lineHeight || '1')),
        h2Height: Math.round(hb.height),
        button: Math.round(bb.width),
        oneLine: Math.abs(hb.top + hb.height / 2 - (bb.top + bb.height / 2)) < 4,
        inside: bb.right <= side.right + 0.5 && hb.left >= side.left,
        gap: Math.round(bb.left - hb.right),
        wordClipped: wb ? w.scrollWidth > w.clientWidth || n.scrollWidth > n.clientWidth : false,
        nameShown: wb ? Math.round(n.getBoundingClientRect().width) : null,
        nameNeeds: wb ? n.scrollWidth : null,
        wordHeight: wb ? Math.round(wb.height) : null,
      }
    },
    [heading, word],
  )

const cases = [
  ['Needs you (12)', ''],
  ['Needs you (1)', 'music'],
  ['Needs you (12)', 'music'],
  ['Needs you (2)', 'music +1'],
  ['Needs you (12)', 'music +1'],
  ['Needs you (99)', 'music +1'],
  ['Needs you (12)', 'hq +2'],
  ['Needs you (12)', 'implementation +1'],
  ['Needs you (12)', 'audio-plugins +3'],
]
for (const way of [false, true]) {
  await giveWay(way)
  for (const width of [200, 220, 280]) {
    await page.evaluate((w) => (document.querySelector('.side').style.width = `${w}px`), width)
    for (const [heading, word] of cases) {
      say(`${width}px${way ? ', given way' : ''}: ${JSON.stringify(await measure(heading, word))}`)
    }
    await t.shot(page, `first-line-${width}${way ? '-given-way' : ''}`)
  }
}

await t.done()
