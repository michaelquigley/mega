// From the repo root after make checks-deps, TMPDIR=<scratch> node checks/design/environment-grid.mjs.
// The sketch uses fictional data and opens no connection to a mega.
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'

const browser = await chromium.launch()
try {
  const page = await browser.newPage({ colorScheme: 'dark', reducedMotion: 'reduce' })
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.goto(new URL('../../work/mega-environment-grid.html', import.meta.url).href)
  await page.evaluate(() => document.fonts.ready)
  const shot = name => page.screenshot({ path: join(tmpdir(), 'environments-' + name + '.png'), fullPage: true })
  const machines = page.locator('.machine')
  async function checkGlyph(name,icon) {
    const button = page.getByRole('button',{name,exact:true})
    assert.equal(await button.getAttribute('title'),name)
    assert.equal(await button.innerText(),'')
    const image = button.locator('img')
    await image.evaluate(el => el.decode())
    assert.ok((await image.getAttribute('src')).endsWith('/'+icon+'.svg'))
  }
  for (const [width, cols] of [[1440,4],[1040,3],[720,2],[320,1]]) {
    await page.setViewportSize({width,height:850})
    for (const n of [2,5,12,24]) {
      await page.click('[data-count="'+n+'"]')
      assert.equal(await machines.count(),n)
      const total = await page.locator('.team .counts').innerText()
      for (const limits of [false,true]) {
        await page.locator('#limits').setChecked(limits)
        assert.equal(await page.locator('.meters:visible').count(),limits?n:0)
        const across = await machines.evaluateAll(elements => elements.filter(e => e.offsetTop===elements[0].offsetTop).length)
        assert.equal(across,n===2?1:Math.min(cols,n===5?2:4))
        assert.equal(await page.locator('.team .counts').innerText(),total)
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
        assert.ok(await machines.evaluateAll(elements => elements.every(e=>e.scrollWidth<=e.clientWidth)))
        if(limits) {
          assert.ok(await page.locator('.meter .track').evaluateAll(bars => bars.every(bar => bar.clientWidth>=24)))
          assert.ok(await page.locator('.meter-set > span:first-child').evaluateAll(labels => labels.every(el => el.offsetHeight<24)))
        }
        if(limits && (width===1440 && (n===5 || n===12) || width===320 && n===5)) await shot(['plans',n,width].join('-'))
      }
    }
    assert.match(await machines.first().locator('.meters').innerText(), /60%/)
    assert.match(await machines.nth(1).locator('.meters').innerText(), /73%/)
    assert.match(await machines.nth(2).locator('.meters').innerText(), /reset/)
    assert.equal(await machines.nth(2).locator('.track').count(),1)
    assert.equal(await machines.nth(3).locator('.meters').innerText(),'No plan reports')
    assert.match(await machines.nth(4).locator('.meters').innerText(), /Weekly, Opus/)
    await machines.first().locator('.history').hover()
    assert.match(await page.locator('.team .cursor').innerText(),/ago/)
    await machines.first().click()
    await page.waitForURL('**#/environments/1')
    await page.locator('#detail').waitFor()
    assert.equal(await page.locator('#title').innerText(),'fortyfive')
    assert.match(await page.locator('#plans').innerText(),/20 points over pace/)
    assert.equal(await page.locator('#lanes svg').count(),5)
    await checkGlyph('Rename fortyfive','edit')
    await checkGlyph('Shut down fortyfive when every agent there is idle','power_settings_new')
    await checkGlyph('Revoke the enrollment of fortyfive','link_off')
    await checkGlyph('Restart Ranger on fortyfive','refresh')
    await checkGlyph('Previous environment','chevron_right')
    await checkGlyph('Next environment','chevron_right')
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width)
    if(width===1040||width===1440||width===320) await shot('detail-'+width)
    await page.keyboard.press('ArrowRight')
    assert.equal(await page.locator('#title').innerText(),'twentytwo')
    await checkGlyph('Start Ranger on twentytwo','play_arrow')
    await checkGlyph('Rename twentytwo','edit')
    assert.match(await page.locator('#plans').innerText(),/16 points over pace/)
    assert.match(page.url(),/#\/environments\/2$/)
    await page.goBack()
    await page.locator('#overview').waitFor()
    await machines.nth(9).click()
    await page.locator('#detail').waitFor()
    assert.match(await page.locator('#plan-note').innerText(),/Last known/)
    await page.locator('#detail a').click()
    await page.locator('#overview').waitFor()
    await page.click('#palette')
  }
  assert.deepEqual(errors,[])
  console.log('Adaptive grid, plan readings, time marker, machine pages, glyphs and Back passed at four widths')
} finally {
  await browser.close()
}
