// Standalone design study. From the repo root after make checks-deps,
// run TMPDIR=<scratch> node checks/design/rail-rings.mjs. No mega process.
// It checks the sketch only: where each way of drawing a ring puts the
// list's rows, and what each way of saying where you are
// marks. It saves the three sections as rail-rings-{order,sequence,here}.png.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const browser = await chromium.launch()
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(new URL('../../work/mega-rail-rings.html', import.meta.url).href)
  // where each segment's middle is, across and down the 22px box, for the
  // big ring in each cell of the light table.
  const middles = await p.locator('#order .pal.light table tr').evaluateAll((trs) =>
    trs.slice(1).map((tr) =>
      [...tr.querySelectorAll('td .pair > svg')].map((svg) =>
        [...svg.querySelectorAll('path')].map((path) => {
          const at = path.getPointAtLength(path.getTotalLength() / 2)
          return [Math.round(at.x * 10) / 10, Math.round(at.y * 10) / 10]
        }),
      ),
    ),
  )
  assert.equal(middles.length, 5)
  for (const [today, a, b, c] of middles) {
    const n = today.length
    // today the first row is right of the last; both proposals put it left.
    assert.ok(today[0][0] > today[n - 1][0], `today, ${n}: first right of last`)
    assert.ok(a[0][0] < a[n - 1][0] && b[0][0] < b[n - 1][0], `${n}: first left of last in A and B`)
    // A and B are each other turned over, top to bottom.
    assert.deepEqual(a.map(([x, y]) => [x, Math.round((22 - y) * 10) / 10]), b, `${n}: B is A turned over`)
    // A is today's ring seen in a mirror, so its shape is today's.
    assert.deepEqual(a.map(([x, y]) => [Math.round((22 - x) * 10) / 10, y]), today, `${n}: A is today mirrored`)
    // C has its first segment where A has it, just left of the top, and the
    // rest clockwise: today's ring with each row moved back one place, so
    // its shape is today's too, and its first two rows are either side of
    // the top.
    assert.deepEqual(c[0], a[0], `${n}: C starts where A does`)
    assert.deepEqual(c, today.map((_, i) => today[(i - 1 + n) % n]), `${n}: C is today's ring, a place back`)
    assert.ok(c[0][0] < 11 && c[1][0] > 11 && c[0][1] === c[1][1], `${n}: C's first two rows are either side of the top`)
  }
  // what each way marks, in the light palette's four rails.
  const marks = await p.locator('#here .pal.light .rail').evaluateAll((rails) =>
    rails.map((rail) => ({
      way: rail.className.replace('rail v-', ''),
      filled: [...rail.querySelectorAll('.mark')].map((m, i) => (getComputedStyle(m).backgroundColor !== 'rgba(0, 0, 0, 0)' ? i + 1 : 0)).filter(Boolean),
      barred: [...rail.querySelectorAll('.slot')].map((s, i) => (getComputedStyle(s, '::before').content !== 'none' ? i + 1 : 0)).filter(Boolean),
      outlined: [...rail.querySelectorAll('.mark')].map((m, i) => (getComputedStyle(m).boxShadow !== 'none' ? i + 1 : 0)).filter(Boolean),
    })),
  )
  const of = (way) => marks.filter((m) => m.way === way).map(({ filled, barred, outlined }) => ({ filled, barred, outlined }))
  const none = { filled: [], barred: [], outlined: [] }
  assert.deepEqual(of('today'), [none, { ...none, filled: [1] }, { ...none, filled: [3] }, none])
  assert.deepEqual(of('fill'), [{ ...none, filled: [3] }, { ...none, filled: [1, 3] }, { ...none, filled: [3] }, { ...none, filled: [5] }])
  assert.deepEqual(of('bar'), [{ ...none, barred: [3] }, { ...none, filled: [1], barred: [3] }, { ...none, filled: [3], barred: [3] }, { ...none, barred: [5] }])
  assert.deepEqual(of('accent'), of('bar'))
  assert.deepEqual(of('split'), [{ ...none, filled: [3] }, { ...none, filled: [3], outlined: [1] }, { ...none, filled: [3], outlined: [3] }, { ...none, filled: [5] }])
  assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth), 'nothing runs off the page')
  for (const id of ['order', 'sequence', 'here']) {
    await p.locator(`#${id}`).screenshot({ path: join(tmpdir(), `rail-rings-${id}.png`) })
  }
  assert.deepEqual(errors, [])
  console.log('rail-rings sketch: ok')
} finally {
  await browser.close()
}
