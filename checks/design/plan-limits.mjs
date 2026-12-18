// From the repo root after make checks-deps, run
// TMPDIR=<scratch> node checks/design/plan-limits.mjs. No service or harness.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 740 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.goto(new URL('../../work/mega-plan-limits.html', import.meta.url).href)
  const first = page.locator('#pace .window').first()
  const clock = page.locator('#clock')
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme })
    await clock.fill('0')
    assert.match(await first.innerText(), /40% elapsed · 20 points over pace/)
    assert.match(await page.locator('#pace').innerText(), /50% elapsed · 12 points under pace/)
    assert.match(await page.locator('#pace').innerText(), /3d 12h left/)
    await page.screenshot({ path: join(tmpdir(), `plan-limits-${colorScheme}.png`), fullPage: true })
    for (const [minutes, word] of [[0, '20 points over pace'], [60, 'on pace'], [120, '20 points under pace']]) {
      await clock.fill(String(minutes))
      const text = await first.innerText()
      assert.ok(text.includes(word) && text.includes(`${3 - minutes / 60}h left`))
      assert.match(text, /reported 12:00 PM/)
      const track = await first.locator('.track').boundingBox()
      const tick = await first.locator('.tick').boundingBox()
      const fill = await first.locator('.fill').boundingBox()
      assert.ok(Math.abs(fill.width - track.width * 0.6) < 1)
      assert.ok(Math.abs(tick.x + tick.width / 2 - track.x - track.width * (120 + minutes) / 300) < 1)
    }
    await clock.fill('179')
    assert.match(await first.innerText(), /1m left/)
    await clock.fill('180')
    assert.match(await first.innerText(), /reset at 3:00 PM, not reported since/)
    assert.doesNotMatch(await first.innerText(), /%|pace|left/)
    assert.equal(await first.locator('.track').count(), 0)
    assert.equal(await page.locator('#pace .tick').count(), 2)
  }
  assert.deepEqual(errors, [])
  console.log('Plan limits sketch passed in both palettes')
} finally {
  await browser.close()
}
