// Standalone design study. From the repo root after make checks-deps,
// run TMPDIR=<scratch> node checks/design/workspaces.mjs. No mega process.
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const browser = await chromium.launch()
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 820 } })
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.setDefaultTimeout(3000)
  await p.goto(new URL('../../work/mega-workspaces.html#switcher', import.meta.url).href)
  await p.evaluate(() => document.fonts.ready)
  const click = action => p.locator('[data-do="'+action+'"]').first().click()
  const checkMenu = async (page, current) => {
    const menu = page.locator('.menu')
    const rows = await menu.locator('a').evaluateAll(links => links.map(a => {
      const panel = a.parentElement
      const left = a.getBoundingClientRect().left - panel.getBoundingClientRect().left - panel.clientLeft
      return {
        name: a.textContent,
        marked: !!a.querySelector('[role="img"][aria-label="Needs you"]'),
        checked: a.matches('[aria-current=true]') && !!a.querySelector('.end svg'),
        left, right: panel.clientWidth - left - a.offsetWidth,
        label: a.querySelector('.cut').getBoundingClientRect().left,
      }
    }))
    assert.deepEqual(rows.map(r => r.name), ['all projects','demo','hq','music'])
    assert.deepEqual(rows.filter(r => r.marked).map(r => r.name), ['all projects','hq','music'])
    assert.deepEqual(rows.filter(r => r.checked).map(r => r.name), [current])
    assert.ok(rows.every(r => r.left === 10 && r.right === 10 && r.label === rows[0].label))
    const actions = await menu.locator('.actions button').evaluateAll(buttons => buttons.map(b => ({
      name: b.getAttribute('aria-label'), title: b.title, text: b.textContent, top: b.getBoundingClientRect().top,
    })))
    assert.deepEqual(actions.map(b => b.name), ['Manage workspace','New workspace'])
    assert.ok(actions.every(b => b.name === b.title && !b.text && b.top === actions[0].top))
  }
  const shot = async name => {
    assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth && document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth))
    await p.screenshot({ path: join(tmpdir(), name+'.png') })
  }
  await checkMenu(p, 'music')
  await p.keyboard.press('Escape')
  await shot('workspaces')
  await p.getByRole('link',{name:'Count only'}).click()
  assert.equal(await p.locator('.outside').innerText(),'2 more elsewhere')
  await click('outside')
  assert.equal(await p.locator('.outside').count(),0)
  await click('outside')
  await click('star:archive')
  await click('member:frame')
  assert.equal(await p.locator('[data-do="project:frame"]').count(),1)
  await click('menu')
  await checkMenu(p, 'music')
  await shot('expanded')
  const [other] = await Promise.all([p.context().waitForEvent('page'),p.locator('[data-do="switch:demo"]').click({button:'middle'})])
  await other.waitForSelector('.switch')
  assert.equal(await other.locator('.switch').innerText(),'demo')
  assert.equal(await other.locator('[data-do="project:baab"]').count(),0)
  assert.equal(await other.locator('.outside').count(),0)
  await other.reload()
  assert.equal(await other.locator('.switch').innerText(),'demo')
  await other.locator('.switch').click()
  await checkMenu(other, 'demo')
  await other.keyboard.press('Escape')
  assert.equal(await other.locator('.menu, .outside').count(),0)
  await other.goto(new URL('../../work/mega-workspaces.html?workspace=gone', import.meta.url).href)
  assert.equal(await other.locator('h1').innerText(),'Workspace unavailable')
  assert.equal(await other.locator('.project').count(),0)
  assert.equal(await p.locator('h1').innerText(),'music')
  await other.close()
  await click('switch:hq')
  await click('manage')
  assert.equal(await p.locator('.entry .on[data-do="star:archive"]').count(),0)
  await click('theme')
  await click('rail')
  await p.keyboard.press('Control+Shift+Backslash')
  await checkMenu(p, 'hq')
  await shot('rail')
  await click('switch:music')
  await click('project:archive')
  await click('join:hq')
  assert.equal(await p.locator('[data-do="join:hq"]').isChecked(),false)
  await click('menu')
  await click('manage')
  assert.equal(await p.locator('.entry .on[data-do="star:archive"]').count(),1)
  await p.setViewportSize({width:360,height:740})
  await shot('narrow')
  await click('menu')
  await click('new')
  await p.getByLabel('Workspace name').fill('studio')
  await p.getByRole('button',{ name:'Create workspace' }).click()
  assert.equal(await p.locator('h1').innerText(),'studio')
  assert.equal(await p.locator('.entry input:checked').count(),0)
  await click('member:baab')
  await click('star:baab')
  await click('edit')
  await p.getByLabel('Workspace name').fill('writing')
  await p.getByRole('button',{ name:'Rename' }).click()
  assert.equal(await p.locator('h1').innerText(),'writing')
  await click('delete')
  await click('confirm')
  await click('manage')
  assert.equal(await p.locator('.entry input:checked').count(),10)
  for (const [variant, label] of [['square','Square only'],['dot','Dot only'],['both','Dot + count']]) {
    const study = await browser.newPage({ viewport: { width: 1100, height: 780 } })
    await study.goto(new URL('../../work/mega-workspaces.html', import.meta.url).href)
    const press = action => study.locator('[data-do="'+action+'"]').first().click()
    const indicator = study.locator('.switch .outside-mark')
    assert.equal(await study.locator('#preview [aria-current]').innerText(),'Square only')
    assert.ok(await indicator.isVisible())
    const checkShape = async () => {
      const shape = await indicator.evaluate(el => {
        const css = getComputedStyle(el)
        return [css.width, css.height, css.borderRadius]
      })
      assert.deepEqual(shape,['7px','7px',variant==='square'?'1px':'50%'])
    }
    const compare = async name => {
      const link = study.getByRole('link',{name})
      await link.click()
      await study.locator('#preview a[aria-current]').filter({hasText:name}).waitFor()
    }
    await compare('Count only')
    assert.equal(await indicator.count(),0)
    await compare(label)
    await checkShape()
    assert.match(await study.locator('.switch').getAttribute('title'),/2 waiting outside/)
    assert.equal(await study.locator('.outside').count(),Number(variant==='both'))
    await study.locator('nav').screenshot({path:join(tmpdir(),variant+'-panel.png')})
    await press('outside')
    assert.equal(await indicator.count(),0)
    assert.doesNotMatch(await study.locator('.switch').getAttribute('aria-label'),/waiting outside/)
    await press('menu')
    await checkMenu(study,'music')
    await study.keyboard.press('Escape')
    await press('outside')
    await press('theme')
    await press('rail')
    await checkShape()
    assert.equal(await study.locator('.rail small').count(),Number(variant==='both'))
    await study.locator('nav').screenshot({path:join(tmpdir(),variant+'-rail.png')})
    await press('menu')
    if (variant==='square') {
      const colour = el => getComputedStyle(el).backgroundColor
      assert.equal(await indicator.evaluate(colour),await study.locator('.menu .ask').first().evaluate(colour))
    }
    await press('switch:all')
    assert.equal(await indicator.count(),0)
    await study.close()
  }
  assert.deepEqual(errors, [])
  console.log('Workspace study passed')
} finally {
  await browser.close()
}
