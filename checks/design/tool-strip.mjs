// TMPDIR=<private scratch> XDG_STATE_HOME=<scratch>/state node checks/design/tool-strip.mjs
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  for (const width of [1440, 1024, 720, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 720 }, colorScheme: width === 1024 ? 'light' : 'dark' })
    const errors = []
    page.on('pageerror', error => errors.push(error))
    page.setDefaultTimeout(2500)
    await page.goto(new URL('../../work/mega-tool-strip.html', import.meta.url).href)
    await page.evaluate(() => document.fonts.ready)
    const click = selector => page.locator(selector).click()
    const tool = name => click('#tools [data-tool="' + name + '"]')
    const log = page.locator('.log:visible')
    const draft = page.locator('textarea:visible')
    const picture = tag => page.screenshot({ path: join(tmpdir(), 'strip-' + width + '-' + tag + '.png') })
    const positions = () => page.locator('#tools button').evaluateAll(all => all.map(b => b.getBoundingClientRect().x))
    const fits = async tag => {
      const spilling = await page.locator('body, main, header, .id, .strip, .view, #popup').evaluateAll(all =>
        all.filter(e => e.clientWidth && e.scrollWidth > e.clientWidth + 1).map(e => e.className || e.tagName))
      assert.deepEqual(spilling, [], width + ' ' + tag + ': ' + spilling.join(', '))
    }
    await draft.fill('keep this preview around')
    for (const variant of ['quiet', 'current', 'labels']) {
      await click('[data-mode="' + variant + '"]')
      await picture(variant)
      await fits(variant)
      const xs = await positions()
      const y = await log.evaluate(e => { e.scrollTop = 60; return e.scrollTop })
      const height = await page.locator('header').evaluate(e => e.offsetHeight)
      if (width >= 720) assert.ok(height <= 40, String(height))
      for (const name of ['Ranger', 'Git', 'Narratus', 'Terminus', 'Mercurius', 'zrok']) {
        await tool(name)
        assert.deepEqual(await positions(), xs)
        await fits(name)
        assert.equal(await page.locator('.view:visible').getAttribute('aria-label'), name + ' for mega')
      }
      await click('.view:visible [data-scope="2"]')
      assert.equal(await page.locator('.record:visible').count(), 4)
      await tool('Conversation')
      assert.equal(await log.evaluate(e => e.scrollTop), y)
      assert.equal(await draft.inputValue(), 'keep this preview around')
      await tool('zrok')
      assert.equal(await page.locator('.record:visible').count(), 4)
      await tool('Conversation')
    }
    await click('[data-ring="1"]')
    await fits('popover')
    await click('#popup [data-tool="Ranger"]')
    assert.equal(await page.locator('#name').innerText(), 'ranger')
    if (width >= 720) {
      await click('#fold')
      await fits('expanded')
      await page.locator('aside .project').first().click({ button: 'right' })
      await picture('menu')
      await click('#popup [data-tool="zrok"]')
      assert.equal(await page.locator('#name').innerText(), 'mega')
      await tool('Conversation')
      assert.equal(await draft.inputValue(), 'keep this preview around')
    }
    assert.deepEqual(errors, [])
    console.log('Tool strip passed at ' + width + 'px')
    await page.close()
  }
} finally {
  await browser.close()
}
