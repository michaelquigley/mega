// TMPDIR=<private scratch> XDG_STATE_HOME=<scratch>/state node checks/design/tool-views.mjs
// Opens the local sketch alone. The conversation normally shows one variant at a time.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  for (const width of [1024, 736, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 800 }, colorScheme: width === 736 ? 'dark' : 'light' })
    const errors = []
    page.on('pageerror', error => errors.push(error))
    await page.goto(new URL('../../work/mega-tool-views.html', import.meta.url).href)
    const variants = page.locator('[data-variant]')
    for (const [i, choice] of ['open:zrok:0', 'open:zrok:0', 'open:zrok:0:0'].entries()) {
      await variants.evaluateAll((all, n) => all.forEach((variant, j) => { variant.hidden = j !== n }), i)
      const view = variants.nth(i)
      const click = action => view.locator('[data-action="' + action + '"]').first().click()
      const picture = async name => {
        assert.ok(await view.evaluate(el => el.scrollWidth <= el.clientWidth))
        await view.screenshot({ path: join(tmpdir(), 'tools-' + width + '-' + i + '-' + name + '.png') })
      }
      await picture('start')
      if (i === 1) await view.locator('textarea').fill('a draft')
      await click(choice)
      for (const scope of [0, 1, 2]) {
        await click('scope:' + scope)
        assert.equal(await view.locator('.item').count(), [1, 3, 4][scope])
      }
      await picture('site')
      await view.getByRole('button', { name: 'Back to conversation' }).click()
      assert.equal(await view.locator('textarea').inputValue(), i === 1 ? 'a draft' : 'keep this up until tomorrow.')
      if (i === 0) {
        if (width < 620) await click('ring0')
        await click('open:Ranger:0')
        assert.equal(await view.locator('.headline').innerText(), 'Roadmap')
        if (width >= 620) await click('fold')
        await click('ring1')
        await click('menu1')
        await click('open:zrok:1')
        assert.match(await view.locator('.item').innerText(), /board preview/)
        await view.getByRole('button', { name: 'Back to conversation' }).click()
        assert.match(await view.locator('.entry').innerText(), /Tool navigation/)
      }
    }
    assert.deepEqual(errors, [])
    await page.close()
    console.log('Tool sketches passed at ' + width + 'px')
  }
} finally {
  await browser.close()
}
