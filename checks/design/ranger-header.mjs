// From the repo root after make checks-deps, run
// TMPDIR=<scratch> node checks/design/ranger-header.mjs. Only the sketch is open.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ colorScheme: 'light' })
  await page.goto(new URL('../../work/mega-ranger-header.html', import.meta.url).href)
  await page.evaluate(() => document.fonts.ready)
  const box = selector => page.locator(selector).boundingBox()
  for (const width of [1024, 560, 320]) {
    await page.setViewportSize({ width, height: 720 })
    for (const v1 of [false, true]) {
      await page.locator('#v1').setChecked(v1)
      const first = v1 ? '.search' : '.views'
      for (const standalone of [false, true]) {
        await page.locator('#standalone').setChecked(standalone)
        assert.equal(await page.locator('.machine:visible').count(), standalone ? 0 : 3)
        assert.equal(await page.locator('.tools ' + first + ':visible').count(), 3)
        const title = await box('.project .name')
        assert.equal(title.x, (await box('.project ' + first)).x)
        assert.equal(title.x, (await box('.project .lane:first-child')).x)
        const compact = await box('.single .name')
        const tools = await box('.single ' + first)
        assert.equal(tools.y < compact.y + compact.height, width === 1024)
        if (width === 1024) {
          const plus = await box('.single .capture')
          assert.ok(plus.y < tools.y + tools.height && plus.y + plus.height > tools.y)
        }
        assert.ok(await page.locator('.header').evaluateAll(rows => rows.every(row => row.scrollWidth <= row.clientWidth)))
        if (standalone === v1) {
          await page.locator('#dark').setChecked(v1)
          await page.screenshot({ path: join(tmpdir(), 'ranger-header-' + width + (v1 ? '-v1' : '-v2') + '.png'), fullPage: true })
        }
      }
    }
  }
  console.log('Ranger header sketch passed at all three widths')
} finally {
  await browser.close()
}
