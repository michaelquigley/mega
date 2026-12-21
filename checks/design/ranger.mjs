// From the repo root after make checks-deps, run
// TMPDIR=<scratch> node checks/design/ranger.mjs. Only the sketch is open.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  // Drive the sketch's two example updates from Ranger without the preview host.
  await page.addInitScript(() => {
    window.Tweak = class {
      constructor({ onChange }) { this.render = onChange }
      addSelect() {}
      addToggle(state, key) {
        window[key + 'Waiting'] = waiting => {
          state[key] = waiting
          this.render()
        }
      }
    }
  })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.setDefaultTimeout(3000)
  const go = action => page.locator('[data-go="' + action + '"]').first().click()
  const sketch = page.locator('#mega-ranger')
  const fits = async () => assert.ok(await sketch.evaluate(el => el.scrollWidth <= el.clientWidth))
  for (const width of [1024, 736, 320]) {
    await page.setViewportSize({ width, height: 750 })
    await page.emulateMedia({ colorScheme: width === 736 ? 'dark' : 'light' })
    await page.goto(new URL('../../work/mega-ranger.html', import.meta.url).href)
    const folded = width === 320
    const open = async project => {
      if (folded) await go('ring:' + project)
      await go('tool:' + project)
    }
    const shot = name => page.screenshot({ path: join(tmpdir(), 'ranger-' + width + '-' + name + '.png'), fullPage: true })
    const curation = page.getByRole('button', { name: /^Curation / })
    const glyph = page.locator('.edge [data-go="tool:ranger"]')
    const mark = glyph.locator('.curation-mark')
    const ring = page.locator('[data-go="ring:ranger"]')
    const ringMark = ring.locator('.curation-mark')
    const setting = page.getByRole('checkbox', { name: 'Show curation on project rings' })
    const workspace = async name => {
      await go('workspaces')
      await go('switch:' + name)
      assert.equal(await page.locator('h1').innerText(), name)
    }
    assert.ok(await setting.isChecked())
    assert.equal(await page.locator('[data-go="ring:mega"] .curation-mark').count(), 0)
    assert.match(await ring.getAttribute('aria-label'), /2 entries awaiting curation/)
    const square = await ringMark.boundingBox()
    const circle = await ring.locator('.circle').boundingBox()
    assert.equal(square.width, 7)
    assert.equal(square.height, 7)
    assert.ok(square.x + square.width > circle.x + circle.width && square.y < circle.y)
    const conversationColor = () => ring.locator('.circle').evaluate(el => getComputedStyle(el).borderColor)
    const before = await conversationColor()
    await fits()
    await shot('workspace')
    await setting.uncheck()
    assert.equal(await ringMark.count(), 0)
    assert.doesNotMatch(await ring.getAttribute('aria-label'), /curation/)
    assert.equal(await conversationColor(), before)
    assert.ok(await page.locator('.member .curation-mark').isVisible())
    await go('ring:ranger')
    assert.ok(await mark.isVisible())
    await page.keyboard.press('Escape')
    await setting.check()
    await workspace('focus')
    assert.ok(!await setting.isChecked())
    assert.equal(await ringMark.count(), 0)
    await workspace('hq')
    assert.ok(await setting.isChecked())
    assert.ok(await ringMark.isVisible())
    await page.mouse.click(square.x + 3, square.y + 3)
    assert.ok(await mark.isVisible())
    await shot('popout')
    await go('tool:ranger')
    if (!folded) await go('fold')
    const checkCuration = async count => {
      assert.equal(await curation.getAttribute('aria-label'), 'Curation ' + count)
      assert.equal(await page.locator('.curation-row').count(), count)
      assert.equal(await ringMark.count(), folded && count ? 1 : 0)
      if (folded) await go('ring:ranger')
      assert.equal(await mark.count(), count ? 1 : 0)
      if (count) {
        assert.match(await glyph.getAttribute('aria-label'), new RegExp(count + ' entr(y|ies) awaiting curation'))
        const square = await mark.boundingBox()
        assert.equal(square.width, 7)
        assert.equal(square.height, 7)
        assert.equal(await mark.evaluate(el => getComputedStyle(el).backgroundColor),
          await page.locator('.attention .badge').evaluate(el => getComputedStyle(el).backgroundColor))
      } else {
        assert.doesNotMatch(await glyph.getAttribute('aria-label'), /curation/)
      }
      if (folded) await go('close')
    }
    const selection = label => page.getByLabel(label).evaluate(el => [el.selectionStart, el.selectionEnd])
    await checkCuration(2)
    if (folded) await go('ring:mega')
    assert.equal(await page.locator('.edge [data-go="tool:mega"] .curation-mark').count(), 0)
    if (folded) await go('close')
    assert.equal(await page.locator('.attention .badge').innerText(), '1')
    await fits()
    await shot('curation')
    await page.evaluate(() => window.questionWaiting(false))
    await checkCuration(1)
    await page.evaluate(() => window.stageWaiting(false))
    await checkCuration(0)
    assert.equal(await page.locator('.attention .badge').innerText(), '1')
    await page.evaluate(() => window.questionWaiting(true))
    await checkCuration(1)
    await page.evaluate(() => window.stageWaiting(true))
    await go('item:trial')
    assert.match(await sketch.innerText(), /Which project should try/)
    await go('up')
    await go('item:search')
    await fits()
    await shot('item')
    await go('edit')
    await page.getByLabel('Item draft').fill('Reopen it in the other checkout.')
    await page.getByLabel('Item draft').evaluate(el => el.setSelectionRange(7,9))
    await go('workspaces')
    await go('manage')
    assert.ok(await setting.isChecked())
    await page.keyboard.press('Control+/')
    await page.getByLabel('Reply draft').fill('Keep the last reply.')
    await page.getByLabel('Reply draft').evaluate(el => el.setSelectionRange(4,4))
    await go('answer:repeat')
    await fits()
    await go('workspaces')
    await go('manage')
    await workspace('focus')
    assert.equal(await ringMark.count(), 0)
    await open('ranger')
    assert.equal(await page.getByLabel('Item draft').inputValue(), 'Reopen it in the other checkout.')
    assert.deepEqual(await selection('Item draft'), [7,9])
    assert.match(await sketch.innerText(), /awaiting acceptance/)
    assert.equal(await page.locator('.attention').count(), 0)
    assert.match(await curation.innerText(), /Curation\s+2/)
    if (folded) await go('ring:ranger')
    assert.ok(await mark.isVisible())
    if (folded) await go('close')
    await shot('return')
    await go('up')
    await go('view:1')
    await go('item:search')
    await go('save')
    assert.equal(await page.locator('.item-body').innerText(), 'Reopen it in the other checkout.')
    await open('mega')
    await fits()
    await shot('board')
    await page.getByRole('searchbox').fill('archive')
    await go('item:archive')
    if (folded) await go('ring:mega')
    await go('chat:mega')
    assert.equal(await page.getByLabel('Reply draft').inputValue(), 'Keep the last reply.')
    assert.deepEqual(await selection('Reply draft'), [4,4])
    await go('tool:mega')
    await go('up')
    assert.equal(await page.getByRole('searchbox').inputValue(), 'archive')
    await go('fold')
    await fits()
  }
  assert.deepEqual(errors, [])
  console.log('Ranger sketch passed at 1024, 736 and 320 px')
} finally {
  await browser.close()
}
