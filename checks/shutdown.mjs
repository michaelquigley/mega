// browser check: the shutdown gate, against the fakes.
//
//   make checks SUITE=shutdown
//
// rebuilt from what the journals recorded of the lost shutdown script and
// from docs/current. two conversations hold the gate: R with a request for the
// operator, W with a turn in flight. nothing is approved: each is brought to
// idle by an interrupt. what it checks: arming from the footer,
// the banner naming what it waits for by count and by name, the request
// marked as the operator's; a second page seeing it; new work refused with the
// reason, on the page and by the API; a blocker's name opening it; Shut down
// not offered, and refused, before idle; cancelling lifting it on both pages;
// at idle, Shut down offered, the title saying so and one notification; Shut
// down ending the service with status 0; the page that asked, on a stopped
// conversation holding Send and Start, saying the shutdown is under way while
// the service's last word is held from it, and saying it finished only once
// it has both the service's acceptance and that last word, in either order;
// the page that asked saying when,
// the confirmed and unconfirmed shutdown glyphs, along with ordinary
// reconnecting, in both footers; the expanded footer's three rows at the
// default width and at 200px; the other page showing
// only what it last knew, and a read refused because the
// service has closed shown as the shutdown, not a read error; and both
// recovering when the service returns, the gate lifted. a page that lost the
// last word of its shutdown is not told it finished by the last word of a
// service that started after it, and shut down from elsewhere before the
// page had read it. the service runs in
// one time zone and the pages in another, UTC, as a hardened browser
// reports; the time the asking page gives is the service's.
import { checkFootStatus, footStatus, reconnectable, suite } from './lib/mega.mjs'

const serviceZone = 'Asia/Kolkata'
const t = await suite('shutdown', { tz: serviceZone })
const { url, check, until, api, convOf, workspace } = t

const P = await t.register('gate', t.checkout('gate'))
const R = (await t.launch(P.id, 'claude', 'echo\nhello', { name: 'asker' })).id
const W = (await t.launch(P.id, 'claude', 'echo\nhello', { name: 'worker' })).id
await t.idle(R)
await t.idle(W)
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  if (r.status !== 202) throw new Error(`prompting: ${r.status} ${JSON.stringify(r.body)}`)
}
await prompt(R, 'ask')
await prompt(W, 'tool 600000')
await until('R waiting and W working', async () => (await convOf(R)).pending.length === 1 && (await convOf(W)).turn_active)

// notifications are recorded, not shown: the page sees a granted permission.
const notes = () => {
  window.__notes = []
  class Recorded {
    static permission = 'granted'
    static requestPermission() {
      return Promise.resolve('granted')
    }
    constructor(title, options) {
      window.__notes.push({ title, body: options?.body })
    }
  }
  window.Notification = Recorded
}
const page = await t.page({ init: notes, timezoneId: 'UTC' })
const other = await t.page({ init: notes, timezoneId: 'UTC' })
const pageStream = await reconnectable(page, { watch: 'shutdown_finished' })
await page.goto(`${url}/#/p/${P.id}`)
await other.goto(`${url}/#/c/${W}`)
for (const p of [page, other]) await p.locator('.side-foot .stream-connected').waitFor()

const banner = (p) => p.locator('section.gate-banner[aria-label=Shutdown]')
const pendingReason = 'Waiting to shut down once every agent is idle; cancel the shutdown to start new work'

// Arm from the rail; the same gate is visible there and in the expanded panel.
const arm = page.getByRole('button', { name: 'Shut down when every agent is idle' })
await page.keyboard.press('Control+Quote')
await page.locator('nav.rail .side-foot').getByRole('button', { name: 'Shut down when every agent is idle' }).click()
await banner(page).waitFor()
const railGate = page.locator('nav.rail .rail-gate')
await railGate.waitFor()
check(await arm.count() === 0, 'arming from the rail shows its gate badge and removes the arm control')
await railGate.click()
await page.locator('nav.sidebar .side-gate').waitFor()
const head = await banner(page).locator('strong').textContent()
check(head === 'Waiting to shut down: 1 request for you to answer · 1 turn in flight', `armed, the banner counts what it waits for: "${head}"`)
const items = banner(page).locator('ul.gate-blockers li')
const named = await items.allTextContents()
check(named.length === 2 && named.some((n) => n.startsWith('asker') && n.includes('a request for you to answer')) && named.some((n) => n.startsWith('worker') && n.includes('a turn in flight')), `and names each: ${JSON.stringify(named)}`)
check((await items.filter({ hasText: 'asker' }).locator('.gate-kinds.yours').count()) === 1 && (await items.filter({ hasText: 'worker' }).locator('.gate-kinds.yours').count()) === 0, 'the request is marked as yours to answer')
check((await banner(page).getByRole('button', { name: 'Shut down mega now' }).count()) === 0, 'Shut down is not offered before idle')
const early = await api('POST', '/api/shutdown')
check(early.status === 409 && early.body.code === 'conflict', `and the service refuses it: ${early.status} ${early.body.code}`)

// a second page sees it.
await banner(other).waitFor()
check((await banner(other).locator('strong').textContent()) === head && (await other.locator('.side-gate').count()) === 1, 'a second page sees it, in its banner and above its footer')

// new work is refused, with the reason.
const launch = page.getByRole('button', { name: pendingReason })
await until('New conversation held', async () => (await launch.count()) >= 1)
check(await launch.first().isDisabled(), 'New conversation is disabled with the shutdown as its reason')
const send = other.locator('form.reply button[type=submit]')
check((await send.getAttribute('aria-label')) === pendingReason && (await send.isDisabled()), 'and so is Send')
const refused = await api('POST', `/api/projects/${P.id}/conversations`, { harness: 'claude', prompt: 'echo\nrefused' })
check(refused.status === 409 && refused.body.code === 'shutdown_pending', `the service refuses new work: ${refused.status} ${refused.body.code}`)

// a blocker's name opens it.
await items.filter({ hasText: 'asker' }).getByRole('link', { name: 'asker' }).click()
await until('asker open', async () => (await page.locator('.conversation-head h1').textContent()) === 'asker')
check(page.url().endsWith(`#/c/${R}`), 'a blocker’s name opens its conversation')

// cancelling lifts it on both pages.
await banner(page).getByRole('button', { name: 'Cancel the shutdown' }).click()
await until('the banner gone on both pages', async () => (await banner(page).count()) === 0 && (await banner(other).count()) === 0)
await until('Send free', async () => (await send.getAttribute('aria-label')) === 'Send (Ctrl+Enter)')
check(!(await workspace()).shutdown.armed, 'cancelling lifts it on both pages, and new work is offered again')

// armed again and brought to idle by the operator, each turn interrupted
// from its own page; nothing is answered or interrupted for them. the request
// is not approved to get there: interrupting its turn aborts it.
await page.getByRole('button', { name: 'Shut down when every agent is idle' }).click()
await banner(page).waitFor()
await page.getByRole('button', { name: 'Interrupt', exact: true }).click()
await until('one blocker left', async () => (await items.count()) === 1)
check((await banner(page).locator('strong').textContent()) === 'Waiting to shut down: 1 turn in flight' && (await convOf(R)).pending.length === 0, 'interrupting the asker aborts its request and leaves the other turn')
await other.getByRole('button', { name: 'Interrupt', exact: true }).click()
await until('idle', async () => (await banner(page).locator('strong').textContent()) === 'Every agent is idle')
const shutDown = banner(page).getByRole('button', { name: 'Shut down mega now' })
check((await shutDown.count()) === 1 && (await shutDown.locator('.word').textContent()) === 'Shut down', 'at idle the banner says so and offers Shut down')
await until('the title', async () => (await page.title()) === 'Ready to shut down · mega · mega-check')
check(true, 'the title says it is ready')
await until('the notification', async () => (await page.evaluate(() => window.__notes.length)) >= 1)
const sent = await page.evaluate(() => window.__notes)
check(sent.length === 1 && sent[0].title === 'mega · mega-check' && sent[0].body === 'Every agent is idle. Shut down from the banner when you are ready.', `one notification: ${JSON.stringify(sent)}`)

// a page that reads once the service has closed, in the moment before it
// stops answering, is refused as unavailable, as the service's own tests
// show (TestEveryReadIsRefusedAfterClose). that moment is too short to aim at
// from here, so from the shutdown on the other page's workspace reads are
// given that refusal.
// the asking page is on a stopped conversation with a native session, so it
// holds both Send and Start, and each says why it is held.
check((await api('POST', `/api/conversations/${R}/release`)).status === 202, 'the asker is released, its native session kept')
await until('the asker stopped', async () => (await convOf(R)).state === 'none')
const pageSend = page.locator('form.reply button[type=submit]')
const pageStart = page.locator('form.reply .bar-start > button.icon-button:not([type=submit])')
await until('Start offered on the asker', async () => (await pageStart.count()) === 1 && (await pageStart.getAttribute('aria-label')) === pendingReason)
check((await pageSend.getAttribute('aria-label')) === pendingReason && (await pageSend.isDisabled()) && (await pageStart.isDisabled()), 'the stopped asker holds Send and Start, each with the pending shutdown as its reason')
const reasons = {
  underway: 'mega is shutting down, as asked from this page; new work waits for the service to start again',
  checking: 'A shutdown was asked for from this page; new work waits while the page reads the workspace again',
  done: 'mega was shut down from this page; new work waits for the service to start again',
  lost: 'A shutdown was asked for from this page and contact was lost, so whether mega shut down is not known; new work waits until mega answers again',
}
// held reports whether Send and Start are both disabled with this reason.
const held = async (reason) => {
  const said = [await pageSend.getAttribute('aria-label'), await pageStart.getAttribute('aria-label')]
  return said.every((label) => label === reason) && (await pageSend.isDisabled()) && (await pageStart.isDisabled())
}
const heldSays = async () => JSON.stringify([await pageSend.getAttribute('aria-label'), await pageStart.getAttribute('aria-label')])
const isFinal = (frame) => frame.includes('shutdown_finished')
const shutDownBanner = page.locator('section.gate-banner.shut-down')

let refusedReads = 0
await other.route('**/api/workspace', (route) => {
  refusedReads++
  return route.fulfill({ status: 503, contentType: 'application/json', body: '{"code":"unavailable","message":"the service is shutting down"}' })
})

// Shut down ends the service cleanly. the service's acceptance reaches the
// asking page, and its last word is held from it with the close after it, so
// the page is still connected to the stream it asked on.
pageStream.holdFrames(isFinal)
const askedFrom = Date.now()
await shutDown.click()
const ended = await t.stopped()
check(ended && ended.code === 0, `Shut down ends the service with status 0: ${JSON.stringify(ended)}`)
await until('the last word held', async () => pageStream.heldFrames() === 1)
await until('the banner says it is under way', async () => ((await shutDownBanner.locator('strong').textContent().catch(() => '')) ?? '') === 'Shutting down')
check(await held(reasons.underway), `accepted and not yet confirmed, the banner says shutting down, and Send and Start say the same: ${await heldSays()}`)
check((await footStatus(page)) !== 'Shut down from here, retrying', `and the footer does not show the shutdown as done: "${await footStatus(page)}"`)
// the last word is given, and the close still held: the page has heard it,
// and while the stream it asked on stays open, says only that the shutdown
// is under way, in the banner, the controls and the footer.
const heardBefore = await pageStream.received()
pageStream.deliverFrames()
await until('the page handled the last word', async () => (await pageStream.received()) === heardBefore + 1)
await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0))))
const stillSays = (await shutDownBanner.locator('strong').textContent()) ?? ''
const footSays = await footStatus(page)
check(stillSays === 'Shutting down' && (await held(reasons.underway)), `given the last word with the close held, the banner still says "${stillSays}", and Send and Start say it is under way: ${await heldSays()}`)
check(!['Shut down from here, retrying', 'Shutdown asked, contact lost, retrying'].includes(footSays), `and the footer shows no shutdown of its own while the stream is open: "${footSays}"`)
pageStream.deliver()
await until('the asking page says when', async () => /^mega was shut down from this page at \d/.test((await page.locator('section.gate-banner.shut-down strong').textContent().catch(() => '')) ?? ''))
const askedTo = Date.now()
check(await held(reasons.done), `given the last word, the banner says mega was shut down, and Send and Start say the same: ${await heldSays()}`)
const saidAt = ((await page.locator('section.gate-banner.shut-down strong').textContent()) ?? '').replace('mega was shut down from this page at ', '')
// the time of day, to the second, in a zone, as the page formats it.
const clockIn = (ms, zone) => page.evaluate(([ms, zone]) => new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: zone }).format(new Date(ms)), [ms, zone])
const could = []
for (let ms = askedFrom - 1000; ms <= askedTo + 1000; ms += 500) could.push(await clockIn(ms, serviceZone))
check(could.includes(saidAt) && !could.includes(await clockIn(askedFrom, 'UTC')), `the page that asked says when, in the service's zone, not the page's UTC: "${saidAt}"`)
const knownHost = { name: 'mega-check', wait: [/last error: the connection closed/] }
await checkFootStatus(t, page, 'Shut down from here, retrying', 'filled/power_settings_new', 'var(--muted)', knownHost)
const footName = page.locator('.side-foot .mega-name')
const nameFits = await footName.evaluate((e) => ({ text: e.textContent, whole: e.scrollWidth <= e.clientWidth, width: e.clientWidth }))
check(nameFits.text === 'mega-check' && nameFits.whole && nameFits.width > 0, `beside it, the mega's name is shown whole: ${JSON.stringify(nameFits)}`)
await page.locator('.side-foot').screenshot({ path: `${t.dir}/shots/foot-shut-down.png` })
// with that status, the footer keeps its three rows, each centred: the
// controls, then the status and the name, then the version, at the default
// width and at the panel's narrowest, 200px.
const footRows = () =>
  page.evaluate(() => {
    const foot = document.querySelector('nav.sidebar .side-foot').getBoundingClientRect()
    const box = (sel) => document.querySelector(`nav.sidebar .side-foot ${sel}`).getBoundingClientRect()
    const [status, name, actions, version] = ['.stream', '.mega-name', '.side-foot-actions', '.version-label'].map(box)
    const mid = (r) => r.top + r.height / 2
    const off = (left, right) => Math.abs((left + right) / 2 - (foot.left + foot.right) / 2)
    const megaName = document.querySelector('nav.sidebar .side-foot .mega-name')
    return {
      together: Math.abs(mid(status) - mid(name)) < 2,
      stacked: Math.min(status.top, name.top) >= actions.bottom - 0.5 && version.top >= Math.max(status.bottom, name.bottom) - 0.5,
      centred: [off(status.left, name.right), off(actions.left, actions.right), off(version.left, version.right)].every((d) => d <= 1),
      nameWhole: megaName.scrollWidth <= megaName.clientWidth,
    }
  })
const rowsHold = (r) => r.together && r.stacked && r.centred && r.nameWhole
const atDefault = await footRows()
check(rowsHold(atDefault), `after confirmed shutdown, the footer is three rows, each centred, the controls, the status and the name, and the version: ${JSON.stringify(atDefault)}`)
const handle = page.getByRole('separator', { name: 'Resize the side panel' })
const panelWidth = async () => Math.round((await page.locator('.side').boundingBox()).width)
const before = await panelWidth()
await handle.focus()
for (let i = 0; i < 30; i++) await handle.press('ArrowLeft')
await until('the narrowest panel', async () => (await panelWidth()) === 200)
const atNarrowest = await footRows()
check(rowsHold(atNarrowest), `and at 200px: ${JSON.stringify(atNarrowest)}`)
await page.locator('.side-foot').screenshot({ path: `${t.dir}/shots/foot-shut-down-narrow.png` })
for (let i = 0; i < 30 && (await panelWidth()) < before; i++) await handle.press('ArrowRight')
await until('the panel as it was', async () => (await panelWidth()) === before)
await checkFootStatus(t, other, 'Reconnecting', 'outlined/link_off', 'var(--error)', knownHost)
await until('the other page shows the last known gate', async () => (await banner(other).locator('strong').textContent()) === 'Last known: Every agent is idle')
check((await banner(other).getByRole('button', { name: 'Shut down mega now' }).count()) === 0, `the other page shows only what it last knew, offering nothing: "${await footStatus(other)}"`)
await until('the other page to read during the shutdown', async () => refusedReads > 0)
check((await other.locator('.main-error').count()) === 0 && (await banner(other).count()) === 1, `its reads refused as the closed service refuses them, it shows the shutdown and no read error: ${refusedReads} refused`)
await other.unroute('**/api/workspace')
for (const p of [page, other]) {
  await until('the service is unreachable', async () => (await p.locator('.stale-bar span').allTextContents())[0] === 'Unreachable, retrying')
}
check(await send.isDisabled(), 'both pages show the last-known bar while mega is down, and Send stays disabled')
await t.shot(page, 'shut-down')

// the service returns: both pages recover, the gate lifted. the asking page
// does not report its old shutdown as under way before a read of the new
// service's workspace says one is: its first read is held, and meanwhile the
// banner says it is reading.
await pageStream.hold()
await t.start()
await until('the asking page back and catching up', async () => (await footStatus(page)) === 'Catching up' && pageStream.held() > 0, 30000)
const backSays = (await page.locator('section.gate-banner.shut-down').textContent()) ?? ''
check(!backSays.includes('Shutting down') && !backSays.includes('being released') && !backSays.includes('was shut down') && backSays.includes('reading the workspace'), `reconnected before its workspace read, the banner claims neither a shutdown under way nor one done: "${backSays}"`)
check(await held(reasons.checking), `and Send and Start say it is reading the workspace: ${await heldSays()}`)
// another page arms the new service before that read lands: the read shows a
// gate armed afresh, not the old shutdown, and the asking page shows that.
check((await api('POST', '/api/shutdown/arm')).status === 202, 'the new service is armed from elsewhere before the asking page has read it')
await pageStream.catchUp()
await until('the asking page shows the new gate', async () => (await banner(page).count()) === 1)
const rearmed = (await page.locator('section.gate-banner').textContent()) ?? ''
check(!rearmed.includes('Shutting down') && !rearmed.includes('being released') && (await page.locator('section.gate-banner.shut-down').count()) === 0, `a gate armed afresh is shown as itself, never as the old shutdown: "${rearmed}"`)
check((await api('POST', '/api/shutdown/cancel')).status === 202, 'and that arming is cancelled')
for (const p of [page, other]) await p.locator('.side-foot .stream-connected').waitFor({ timeout: 30000 })
check((await page.locator('.stale-bar').count()) === 0 && (await other.locator('.stale-bar').count()) === 0, 'the stale bars are gone on both caught-up pages')
await until('the banners gone', async () => (await page.locator('section.gate-banner').count()) === 0 && (await banner(other).count()) === 0)
await until('the asking page free', async () => (await page.locator('form.reply button[type=submit]').getAttribute('aria-label')) === 'Send (Ctrl+Enter)')
const after = await workspace()
check(!after.shutdown.armed && after.conversations.every((c) => c.state === 'none'), 'when the service returns both pages recover, the gate unarmed and every runtime released')
check((await page.title()) !== 'Ready to shut down · mega · mega-check', `and the title is back: "${await page.title()}"`)

// the other order: the service's last word reaches the asking page, and the
// stream closes, before the service's acceptance does, which is held until
// then. the page says nothing of a shutdown it has not been told was accepted,
// and once it is, says it finished.
check((await api('POST', '/api/shutdown/arm')).status === 202, 'another shutdown is armed')
const shutDownFirst = banner(page).getByRole('button', { name: 'Shut down mega now' })
await shutDownFirst.waitFor({ timeout: 30000 })
let accept = null
const accepted = new Promise((resolve) => (accept = resolve))
let answer = null
const holdAnswer = async (route) => {
  answer = await route.fetch()
  await accepted
  await route.fulfill({ response: answer })
}
await page.route('**/api/shutdown', holdAnswer)
const finalsFirst = pageStream.given(isFinal)
await shutDownFirst.click()
const endedFirst = await t.stopped()
check(endedFirst && endedFirst.code === 0 && answer?.status() === 202, `the service accepts it and ends with status 0, the acceptance held from the page: ${JSON.stringify(endedFirst)} ${answer?.status()}`)
await until('the last word given to the page', async () => pageStream.given(isFinal) > finalsFirst)
await until('the stream closed', async () => (await footStatus(page)) === 'Reconnecting')
check((await shutDownBanner.count()) === 0 && (await held(pendingReason)), `told the last word but not the acceptance, the page claims no shutdown of its own: ${await heldSays()}`)
accept()
await until('the asking page says it finished', async () => /^mega was shut down from this page at \d/.test(((await shutDownBanner.locator('strong').textContent().catch(() => '')) ?? '')))
check(await held(reasons.done), `given the acceptance after the last word, the banner says mega was shut down, and Send and Start say the same: ${await heldSays()}`)
await checkFootStatus(t, page, 'Shut down from here, retrying', 'filled/power_settings_new', 'var(--muted)', knownHost)
await page.unroute('**/api/shutdown', holdAnswer)
await t.start()
await until('the asking page recovered', async () => (await page.locator('section.gate-banner').count()) === 0 && (await footStatus(page)) === 'Live', 30000)
check(true, 'and it recovers when mega is back')

// a page that asked for a shutdown and lost contact before mega said it had
// finished says only that one was asked for, in the banner, the footer and
// the rail: here the service's last word, shutdown_finished, is kept from it.
check((await api('POST', '/api/shutdown/arm')).status === 202, 'a further shutdown is armed')
const shutDownAgain = banner(page).getByRole('button', { name: 'Shut down mega now' })
await shutDownAgain.waitFor({ timeout: 30000 })
pageStream.dropFrames(isFinal)
await shutDownAgain.click()
const endedAgain = await t.stopped()
check(endedAgain && endedAgain.code === 0, `that shutdown ends the service with status 0: ${JSON.stringify(endedAgain)}`)
const lostBanner = page.locator('section.gate-banner.shut-down strong')
const saysLost = async () => /^A shutdown was asked for from this page at \d.*, and contact was lost$/.test(((await lostBanner.textContent().catch(() => '')) ?? '').trim())
await until('the banner without the last word', saysLost)
check(!((await shutDownBanner.textContent()) ?? '').includes('was shut down'), `having lost contact before mega finished, the banner says a shutdown was asked for, not that mega was shut down: "${await shutDownBanner.textContent()}"`)
check(await held(reasons.lost), `and Send and Start say it is not known whether mega shut down: ${await heldSays()}`)
await checkFootStatus(t, page, 'Shutdown asked, contact lost, retrying', 'outlined/link_off', 'var(--error)', knownHost)

// a service started after it, whose workspace the asking page has not yet
// read, is shut down from elsewhere, and its last word reaches the page. that
// word is the new service's, not an answer to the page's request.
pageStream.dropFrames(null)
await pageStream.hold()
await t.start()
await until('the asking page back and catching up again', async () => (await footStatus(page)) === 'Catching up' && pageStream.held() > 0, 30000)
check(await held(reasons.checking), `back in touch before its read, Send and Start say it is reading the workspace: ${await heldSays()}`)
const finalsAfter = pageStream.given(isFinal)
check((await api('POST', '/api/shutdown/arm')).status === 202 && (await api('POST', '/api/shutdown')).status === 202, 'the new service is armed and shut down from elsewhere, the asking page’s read still held')
const endedElsewhere = await t.stopped()
check(endedElsewhere && endedElsewhere.code === 0, `it ends with status 0: ${JSON.stringify(endedElsewhere)}`)
await until('the new service’s last word given to the page', async () => pageStream.given(isFinal) > finalsAfter)
await until('the stream closed again', async () => (await footStatus(page)) === 'Shutdown asked, contact lost, retrying')
check((await saysLost()) && !((await shutDownBanner.textContent()) ?? '').includes('was shut down'), `the new service’s last word does not confirm the earlier request; the banner still says contact was lost: "${await shutDownBanner.textContent()}"`)
check(await held(reasons.lost), `and so do Send and Start: ${await heldSays()}`)
await checkFootStatus(t, page, 'Shutdown asked, contact lost, retrying', 'outlined/link_off', 'var(--error)', knownHost)
await pageStream.catchUp()
await t.start()
await until('the asking page recovered again', async () => (await page.locator('section.gate-banner').count()) === 0, 30000)
await until('the asking page free again', async () => (await pageSend.getAttribute('aria-label')) === 'Send (Ctrl+Enter)')
check(true, 'and it recovers when mega is back, its held read let go')

await t.done()
