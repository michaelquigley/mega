// Run node checks/design/suspend-project.mjs with the same MEGA_CHECKS_DIR
// and MEGA_CHECK_BIN as checks/run.mjs. Can I see the answer from the foot
// of a long project page without scrolling again?
import { suite, until } from '../lib/mega.mjs'

const t = await suite('suspend-project')
const project = await t.register('Album', t.checkout('album'))
for (let track = 1; track <= 14; track++) {
  const { id } = await t.launch(project.id, 'claude', 'echo\ndone', { name: 'mix', working_contexts: [`track ${track}`] })
  await t.idle(id)
}
const { id } = await t.launch(project.id, 'claude', 'ask', { name: 'mastering' })
await until('the question', async () => (await t.convOf(id)).pending.length === 1)
const page = await t.page({ width: 1280, height: 720 })
await page.goto(`${t.url}/#/p/${project.id}`)
const press = page.getByRole('button', { name: 'Suspend project', exact: true })
await press.waitFor()
await page.evaluate(() => document.fonts.ready)
const atFoot = async () => {
  await page.locator('main.main').evaluate((main) => main.scrollTo(0, main.scrollHeight))
  await press.click()
}
const see = async (name, selector) => {
  const message = page.locator(selector)
  await message.waitFor()
  // Give any scroll a chance to finish. Reading the box never scrolls to it.
  await page.waitForTimeout(500)
  await t.shot(page, name)
  const { y, height } = await message.boundingBox()
  t.check(y >= 0 && y + height <= page.viewportSize().height, `${name} in view (y ${y} to ${y + height})`)
}
// Hold the first press while we look for progress, then let mega answer.
const held = Promise.withResolvers()
await page.route('**/suspend', async (route) => {
  await held.promise
  await route.continue()
}, { times: 1 })
await atFoot()
await see('waiting', '.project-suspend [role="status"]')
held.resolve()
await see('refusal', '.project-suspend [role="alert"]')
const request_id = (await t.convOf(id)).pending[0].id
await t.api('POST', `/api/conversations/${id}/answer`, { request_id, decision: 'allow' })
await t.idle(id)
await atFoot()
await see('suspended', '.project-suspended')
await t.done()
