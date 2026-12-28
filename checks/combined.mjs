// browser check: central's page with the work of two machines on it.
//
//   make checks SUITE=combined
//
// the central, the front end and the two machines are lib/central.mjs's and
// lib/front.mjs's. both machines hold a project of the same name in the one
// folder. twentytwo's link to central goes through a relay that can be cut.
//
// the first half is what the page shows and does with the two machines there.
// the second gives the page a central of its own (scripted): every state read,
// history and frame comes when the step says, in the order it says, which the
// real ones cannot be made to do.
//
// README.md says what each part checks. it saves shots/{navigator,
// navigator-dark,conversation,project,rail,rail-launch,rail-launch-dark,
// central-about,central-about-dark,apart,apart-rail,apart-conversation,
// apart-narrow,environments,environment-version,environment-version-dark,
// environment-version-lost,environment-version-lost-dark,workspace,unavailable,
// unreported,register}.png.
import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { central, username } from './lib/central.mjs'
import { front, relay } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('combined', { projectsRoot: '~/projects' })
const { check, must } = t
const under = central(t, { port: at(1), frontPort: at(2) })
const { origin } = under
const password = 'a long check password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
const proxy = await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const wire = await relay({ port: at(5), to: at(1) })

const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// the operator's tab, and what it asks for.
const a = await t.page({ fixtureTLS: true })
const asked = []
a.on('request', (r) => asked.push(`${r.method()} ${new URL(r.url()).pathname}`))
await a.goto(origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'an empty central opens on its machines’ page')
const { csrf } = await (await a.context().request.get(`${origin}/api/session`)).json()
const ask = async (method, path, data) => {
  const r = await a.context().request.fetch(`${origin}${path}`, { method, headers: { Origin: origin, 'Mega-CSRF': csrf }, data })
  return r.status() === 204 ? null : r.json()
}
const combined = () => ask('GET', '/api/state')

// the machines, each with work: a project of one name in one folder.
const machines = {
  fortyfive: under.machine('fortyfive', at(3), { mcp: { profiles: { Development: ['terminus'], Studio: ['baab'] }, default: 'Development' } }),
  twentytwo: under.machine('twentytwo', at(4), { types: ['design', 'survey'], mcp: { profiles: { Studio: ['baab', 'hive'] } } }),
}
const post = async (name, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const shared = t.checkout('shared')
const env = {}
const project = {}
for (const [name, m] of Object.entries(machines)) {
  const { token } = await ask('POST', '/api/environments', { name })
  const enrolled = m.enroll(`mega enroll localhost:${at(1)}`, token)
  must(enrolled.status === 0, `${name} enrolls${enrolled.status ? `: ${enrolled.stdout}${enrolled.stderr}` : ''}`)
  if (name === 'twentytwo') m.through(at(5))
  await m.start()
  project[name] = (await post(name, '/api/projects', { name: 'shared', checkout: shared })).id
}
const live = async (name) => (await combined()).environments.find((e) => e.name === name)?.live === true
must(await soon(async () => (await live('fortyfive')) && (await live('twentytwo'))), 'both machines are live')
for (const e of (await combined()).environments) env[e.name] = e.id
const launch = async (name, harness, prompt, extra = {}) => (await post(name, `/api/projects/${project[name]}/conversations`, { harness, prompt, ...extra })).id
const prompt = (name, id, text) => post(name, `/api/conversations/${id}/prompt`, { text })
const local = async (name, path) => (await fetch(`${machines[name].url}${path}`)).json()
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c.state === 'running' && !c.turn_active && c.last_seq > 2)((await local(name, '/api/state')).conversations.find((c) => c.id === id)))
const q = (name, id) => `${env[name]}.${id}`
const c = {}
c.retry = await launch('fortyfive', 'claude', 'echo\nThe retry loop backs off now.', { types: ['implementation'], working_contexts: ['sync'] })
c.cache = await launch('fortyfive', 'codex', 'limits 41', { name: 'cache notes', types: ['design'] })
c.ask = await launch('twentytwo', 'claude', 'ask', { types: ['implementation'], working_contexts: ['release'] })
c.survey = await launch('twentytwo', 'codex', 'limits 73', { name: 'survey of logs', types: ['survey'] })
for (const id of [c.retry, c.cache]) await rest('fortyfive', id)
await rest('twentytwo', c.survey)

// the side panel's parts. a row is found by the machine beside it.
const nav = (page) => page.locator('nav.sidebar')
const projectRow = (page, name) => nav(page).locator('.project-row').filter({ has: page.locator('.owner-name', { hasText: name }) })
const waits = (page) => nav(page).locator('.needs-you .tree-item.waiting')
const openAt = async (page, name, id) => {
  await page.evaluate((hash) => (window.location.hash = hash), `#/c/${q(name, id)}`)
  await page.locator('.conversation').waitFor()
}
const held = (page) => page.locator('.panel-cluster .waits')
// a live machine's commands wait for nothing, and nothing says they do.
const free = async (page) => (await held(page).count()) === 0

// what the two look like together.
must(await soon(async () => (await projectRow(a, 'fortyfive').count()) === 1 && (await projectRow(a, 'twentytwo').count()) === 1), 'one list holds both projects, each row naming its machine')
check((await nav(a).locator('.project-item .tree-label').allTextContents()).join() === 'shared,shared' && (await nav(a).locator('.project-group').count()) === 1, 'the two have one name and are in one group')
for (const name of ['fortyfive', 'twentytwo']) await projectRow(a, name).locator('.fold').click()
check((await nav(a).locator('[data-conversation]').count()) === 4, 'unfolding one leaves the other’s fold its own')
check(await soon(async () => (await waits(a).count()) === 4), 'the needs-you list is across both')
const waiting = await waits(a).evaluateAll((rows) => rows.map((r) => `${r.querySelector('.waiting-project').textContent} ${r.querySelector('.waiting-owner').textContent}`))
check(waiting[0] === 'shared · twentytwo' && waiting.slice(1).every((w) => w === 'shared · fortyfive' || w === 'shared · twentytwo'), `the approval first, each with its project and machine (${waiting.join(' | ')})`)
const named = await waits(a).evaluateAll((rows) => rows.every((r) => r.querySelector('.waiting-owner').getBoundingClientRect().right <= r.getBoundingClientRect().right + 0.5))
check(named, 'every machine’s name is whole there, at the default width')
const tall = async (rows) => (await rows.evaluateAll((all) => all.map((r) => Math.round(r.getBoundingClientRect().height))))
const [rowHeight] = await tall(nav(a).locator('.project-item'))
check((await tall(waits(a))).every((h) => h === rowHeight), 'on one row as tall as the tree’s')
check(/^\(4\) mega$/.test(await a.title()), `the tab counts them (${await a.title()})`)
check((await nav(a).getByRole('button', { name: 'Register a project' }).isEnabled()) && (await a.getByRole('button', { name: /Shut down/ }).count()) === 0 && (await a.getByRole('button', { name: 'Plan limits' }).count()) === 0, 'the panel registers, and nothing shuts down or shows limits from it')

// the side panel's filter matches the machine named on each project row
// (filter-projects-by-environment), as it matches the project's name: each
// word in part, without regard to case, in the machine's name or anything
// else the filter reads. a project of one name on both, with no
// conversation, is found on one machine by the two names. twentytwo's shared
// is folded, and fortyfive's retry is open.
const idleCheckout = t.checkout('idle')
const idle = {}
for (const name of Object.keys(machines)) idle[name] = (await post(name, '/api/projects', { name: 'idle', checkout: idleCheckout })).id
const fbox = nav(a).getByRole('textbox', { name: 'Filter the conversations' })
const filterClear = nav(a).getByRole('button', { name: 'Clear the filter' })
const rowsShown = async () => (await nav(a).locator('.projects .project-row').evaluateAll((rs) => rs.map((r) => `${r.querySelector('.tree-label').textContent} ${r.querySelector('.owner-name').textContent}`))).sort().join()
const conversationsShown = async () => (await nav(a).locator('.projects [data-conversation]').evaluateAll((ls) => ls.map((l) => l.dataset.conversation))).sort().join()
const expect = (...ids) => ids.sort().join()
must(await soon(async () => (await rowsShown()) === 'idle fortyfive,idle twentytwo,shared fortyfive,shared twentytwo'), `each machine has an idle project (${await rowsShown()})`)
await projectRow(a, 'twentytwo').filter({ hasText: 'shared' }).locator('.fold').click()
await openAt(a, 'fortyfive', c.retry)
const needsTitles = () => waits(a).evaluateAll((rows) => rows.map((r) => r.getAttribute('title')).join(' | '))
// opening retry reads it, so it leaves the needs-you list first.
must(await soon(async () => (await waits(a).count()) === 3), `retry, opened, is read and leaves the needs-you list (${await needsTitles()})`)
const unfiltered = { needs: await needsTitles(), conversations: await conversationsShown() }
must(unfiltered.conversations === expect(q('fortyfive', c.retry), q('fortyfive', c.cache)), `twentytwo's shared is folded (${unfiltered.conversations})`)
check((await fbox.getAttribute('title')).startsWith('Filter the conversations by title, type, working context, project or environment:'), `the box's title says it matches the environment (${await fbox.getAttribute('title')})`)
await fbox.fill('twenty')
check(
  (await soon(async () => (await rowsShown()) === 'idle twentytwo,shared twentytwo')) && (await conversationsShown()) === expect(q('twentytwo', c.ask), q('twentytwo', c.survey)),
  `part of a machine's name shows its projects, the one without conversations too, and every conversation in them, through the fold (${await rowsShown()} | ${await conversationsShown()})`,
)
check((await needsTitles()) === unfiltered.needs && unfiltered.needs.includes('fortyfive'), `the needs-you list keeps fortyfive’s, which the filter hides (${await needsTitles()})`)
check(a.url().includes(`#/c/${q('fortyfive', c.retry)}`) && (await a.locator('.conversation-head .owner-name').innerText()) === 'fortyfive', 'and the open conversation, hidden by it, stays open')
await fbox.fill('TWENTY idl')
check(
  (await soon(async () => (await rowsShown()) === 'idle twentytwo')) && (await conversationsShown()) === '' && (await nav(a).locator('.filter-none').count()) === 0,
  `a machine's name and the project's, in part and in another case, find the one project with no conversations (${await rowsShown()})`,
)
await fbox.fill('shar twenty')
check(
  (await soon(async () => (await rowsShown()) === 'shared twentytwo')) && (await conversationsShown()) === expect(q('twentytwo', c.ask), q('twentytwo', c.survey)),
  `the project's name and the machine's, in either order, find that machine's project of that name with all its conversations (${await rowsShown()})`,
)
await fbox.fill('forty cache')
check(
  (await soon(async () => (await rowsShown()) === 'shared fortyfive')) && (await conversationsShown()) === expect(q('fortyfive', c.cache)),
  `a machine's name with a conversation's keeps only that conversation (${await conversationsShown()})`,
)
await fbox.fill('twenty')
await nav(a).getByRole('button', { name: 'survey', exact: true }).click()
check(
  (await soon(async () => (await rowsShown()) === 'shared twentytwo')) && (await conversationsShown()) === expect(q('twentytwo', c.survey)),
  `with a type pressed, a machine's name keeps its conversations of that type, and no project without one (${await rowsShown()} | ${await conversationsShown()})`,
)
await filterClear.click()
check(
  (await soon(async () => (await rowsShown()) === 'idle fortyfive,idle twentytwo,shared fortyfive,shared twentytwo')) && (await conversationsShown()) === unfiltered.conversations,
  'cleared, every project is back, twentytwo’s shared folded as before',
)
await projectRow(a, 'twentytwo').filter({ hasText: 'shared' }).locator('.fold').click()
for (const name of Object.keys(machines)) await fetch(`${machines[name].url}/api/projects/${idle[name]}`, { method: 'DELETE' })
must(await soon(async () => (await rowsShown()) === 'shared fortyfive,shared twentytwo'), 'the idle projects are gone again')

const switcher = (page) => nav(page).getByRole('button', { name: /Switch workspace/ })
const menu = (page) => page.getByRole('dialog', { name: 'Workspaces' })
await switcher(a).click()
check((await menu(a).isVisible()) && (await menu(a).getByRole('button', { name: 'New workspace' }).count()) === 1 && (await menu(a).getByRole('button', { name: 'Manage workspace' }).count()) === 1, 'the switcher offers all projects, and a workspace to make or manage')
await a.keyboard.press('Escape')

// a conversation, its commands live. what they do is the commands suite's.
await openAt(a, 'fortyfive', c.retry)
check(await soon(() => a.locator('.message.assistant').getByText('The retry loop backs off now.').isVisible()), 'a conversation shows its history')
// the reply's recipient reads as on a standalone page: the machine is the
// header's to name, and the bar keeps its width for the title.
const recipient = a.locator('.bar-identity')
const heading = await a.locator('.conversation-head h1').innerText()
check((await a.locator('.conversation-head .owner-name').innerText()) === 'fortyfive', 'its header names the machine')
check(
  (await recipient.locator(':scope > *').evaluateAll((all) => all.map((e) => e.className).join(','))) === 'types,bar-project,bar-title' &&
    (await recipient.locator('.bar-project').innerText()) === 'shared' &&
    (await recipient.locator('.bar-title').innerText()) === heading &&
    (await recipient.getAttribute('title')) === `shared / ${heading}` &&
    !(await recipient.innerText()).includes('fortyfive'),
  `its control bar names the recipient as standalone does, without the machine (${await recipient.getAttribute('title')})`,
)
check(await soon(() => free(a)), 'nothing says its commands wait')
await t.shot(a, 'navigator')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'navigator-dark')
await a.emulateMedia({ colorScheme: 'light' })
const box = a.getByLabel('Reply', { exact: true })
await box.fill('a draft for later, @sha')
const commands = async () => a.locator('.control-bar').locator('button, select').evaluateAll((all) => all.filter((e) => !e.disabled && e.getAttribute('aria-label') !== 'More').map((e) => e.getAttribute('aria-label')))
check((await commands()).includes('Send (Ctrl+Enter)'), `a draft can be typed, and sent (${(await commands()).join(', ')})`)
await a.getByRole('button', { name: 'More' }).click()
const offered = await a.getByRole('menu').locator('button:not(:disabled)').allInnerTexts()
check(offered.some((o) => o.includes('Release')) && offered.some((o) => o.includes('Name, types and contexts')), `its menu is live (${offered.join(', ')})`)
await a.keyboard.press('Escape')
await openAt(a, 'twentytwo', c.ask)
const card = a.locator('.request-card')
check((await card.locator('.owner-name').innerText()) === 'asked on twentytwo' && (await soon(async () => (await card.locator('button[data-answer="allow"]:not(:disabled)').count()) === 1)), 'a request names its machine, and can be answered')
check((await box.inputValue()) === '', 'the other conversation has no draft')
await t.shot(a, 'conversation')
await openAt(a, 'fortyfive', c.retry)
check((await box.inputValue()) === 'a draft for later, @sha', 'the draft is kept with its conversation')
check(!asked.some((r) => /\/(prompt|answer)$/.test(r)), 'opening, typing and leaving sent nothing')
check((await local('twentytwo', '/api/state')).conversations.find((x) => x.id === c.ask).pending.length === 1, 'and the request still waits on its machine')
await box.fill('')
await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await a.locator('.project-page').waitFor()
check((await a.locator('.project-head .owner-name').innerText()) === 'twentytwo' && (await a.locator('.project-head .star').count()) === 1, 'a project’s page names its machine, with its star at central')
check((await a.locator('.held-reason').count()) === 0 && (await a.locator('.project-actions button:not(:disabled)').count()) === 2, 'and its commands are live')
await a.getByText('Project settings').click()
check((await a.locator('.settings').locator('button, input').evaluateAll((all) => all.filter((e) => !e.matches(':disabled')).length)) > 0, 'its settings too')
await t.shot(a, 'project')
await a.keyboard.press('Control+Slash')
check(await soon(() => a.url().includes(`#/c/${q('twentytwo', c.ask)}`)), 'the next-waiting key opens the first of both machines’')
await a.keyboard.press('Control+Slash')
check(await soon(() => a.url().includes(`#/c/${env.fortyfive}.`)), 'and the one after, on the other machine')

// the folded rail.
await a.keyboard.press('Control+Quote')
const ring = (name) => a.locator('.rail-projects').getByRole('button', { name: `shared on ${name}:`, exact: false })
check((await ring('fortyfive').count()) === 1 && (await ring('twentytwo').count()) === 1, 'each ring on the folded rail says its machine')
await ring('twentytwo').click()
check((await a.locator('.ring-pop-out .pop-out-head h2').innerText()).replace(/\s+/g, ' ') === 'shared twentytwo', 'and so does its pop-out’s heading')
await t.shot(a, 'rail')
await a.keyboard.press('Escape')
// New conversation in twentytwo's pop-out, with a conversation of
// fortyfive's open and a draft in it: the launch dialog for twentytwo's
// project, named with its machine, offering twentytwo's types and asking
// twentytwo's project for its models; Cancel leaves the conversation and the
// draft, and a launch opens the new conversation on twentytwo, the rail
// folded throughout.
const reading = a.url()
check(reading.includes(`#/c/${env.fortyfive}.`), 'a conversation of fortyfive’s is open')
await box.fill('a draft kept across the launch dialog')
const popped = a.locator('.ring-pop-out [role="dialog"]')
// a modal dialog, found by its heading: <dialog> has no name of its own.
const titled = (page, title) => page.locator('dialog[open]').filter({ has: page.locator('.dialog-head h2').getByText(title, { exact: true }) })
const railDialog = a.locator('dialog[open]')
const folded = async () => (await a.locator('nav.rail').count()) === 1
const kept = async () => a.url() === reading && (await box.inputValue()) === 'a draft kept across the launch dialog' && (await folded())
const modelsOf = (name) => asked.filter((r) => r === `POST /api/projects/${q(name, project[name])}/models`).length
const modelsBefore = { fortyfive: modelsOf('fortyfive'), twentytwo: modelsOf('twentytwo') }
await ring('twentytwo').click()
await popped.getByRole('button', { name: 'New conversation' }).click()
await railDialog.waitFor()
check(
  (await popped.count()) === 0 && (await railDialog.locator('.launch-destination').innerText()).replace(/\s+/g, ' ') === 'shared twentytwo' && (await kept()),
  'New conversation in twentytwo’s pop-out opens the launch dialog for shared on twentytwo, the rail folded',
)
const launchTypes = (await railDialog.locator('.type-toggle').allInnerTexts()).map((x) => x.trim().toLowerCase())
check(
  launchTypes.some((x) => x.includes('survey')) && (await soon(() => modelsOf('twentytwo') > modelsBefore.twentytwo)) && modelsOf('fortyfive') === modelsBefore.fortyfive,
  `it offers twentytwo’s types and asks twentytwo’s project for its models, never fortyfive’s (${launchTypes.join(', ')})`,
)
const profileField = railDialog.locator('.profile-field')
const profilesOffered = async () => (await profileField.locator('option').allTextContents()).join()
check((await profilesOffered()) === 'No profile,Studio' && (await profileField.locator('select').inputValue()) === '', `and twentytwo’s MCP profiles, which has no default (${await profilesOffered()})`)
await profileField.locator('select').selectOption('Studio')
check((await profileField.locator('p').innerText()).startsWith('Requests baab and hive.'), `its Studio has its own members (${await profileField.locator('p').innerText()})`)
await railDialog.getByRole('button', { name: 'Launch', exact: true }).waitFor()
await t.shot(a, 'rail-launch')
await a.emulateMedia({ colorScheme: 'dark' })
await t.shot(a, 'rail-launch-dark')
await a.emulateMedia({ colorScheme: 'light' })
await railDialog.getByRole('button', { name: 'Cancel' }).click()
await railDialog.waitFor({ state: 'detached' })
check(await kept(), 'Cancel leaves fortyfive’s conversation and its draft, the rail folded')
const countsBefore = { fortyfive: (await local('fortyfive', '/api/state')).conversations.length, twentytwo: (await local('twentytwo', '/api/state')).conversations.length }
await ring('twentytwo').click()
await popped.getByRole('button', { name: 'New conversation' }).click()
await railDialog.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nstarted from the rail')
await profileField.locator('select').selectOption('Studio')
await railDialog.getByRole('button', { name: 'Launch', exact: true }).click()
check(await soon(async () => a.url().includes(`#/c/${env.twentytwo}.`) && (await railDialog.count()) === 0), 'a launch opens the new conversation on twentytwo')
const fromRail = a.url().split(`#/c/${env.twentytwo}.`)[1]
const countsAfter = { fortyfive: await local('fortyfive', '/api/state'), twentytwo: await local('twentytwo', '/api/state') }
check(
  countsAfter.twentytwo.conversations.find((x) => x.id === fromRail)?.project_id === project.twentytwo && countsAfter.twentytwo.conversations.length === countsBefore.twentytwo + 1 && countsAfter.fortyfive.conversations.length === countsBefore.fortyfive && (await folded()),
  'in twentytwo’s project, with nothing started on fortyfive, the rail still folded',
)
await rest('twentytwo', fromRail)
// one name on both machines: each conversation has its own machine's.
const serversOf = async (name, id) => (await local(name, `/api/conversations/${id}/mcp`)).servers.map((s) => s.name)
await until('its servers', async () => (await serversOf('twentytwo', fromRail)).length > 0)
check((await serversOf('twentytwo', fromRail)).includes('hive'), 'the Studio it runs with is twentytwo’s')
await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('fortyfive', project.fortyfive)}`)
await a.locator('.project-page .owner-name').getByText('fortyfive').waitFor()
await a.locator('.project-actions').getByRole('button', { name: 'New conversation' }).click()
await railDialog.waitFor()
check((await profileField.locator('select').inputValue()) === 'Development' && (await profileField.locator('option').count()) === 3, 'New conversation on fortyfive’s page starts at fortyfive’s default')
await profileField.locator('select').selectOption('Studio')
check((await profileField.locator('p').innerText()).startsWith('Requests baab. '), `and its Studio is fortyfive’s (${await profileField.locator('p').innerText()})`)
await railDialog.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nthe other studio')
await railDialog.getByRole('button', { name: 'Launch', exact: true }).click()
await until('the launch', async () => a.url().includes(`#/c/${env.fortyfive}.`) && (await railDialog.count()) === 0)
const otherStudio = a.url().split(`#/c/${env.fortyfive}.`)[1]
await rest('fortyfive', otherStudio)
await until('its servers', async () => (await serversOf('fortyfive', otherStudio)).length > 0)
const onFortyfive = await serversOf('fortyfive', otherStudio)
check(onFortyfive.includes('baab') && !onFortyfive.includes('hive'), `which is what it runs with (${onFortyfive.join(', ')})`)
// the preference, set and cleared from central, on one machine alone.
const profileSetting = a.locator('.settings .profile-form')
const preference = async (name) => (await local(name, '/api/state')).projects.find((p) => p.id === project[name]).mcp_profile
await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await a.locator('.project-page .owner-name').getByText('twentytwo').waitFor()
await a.locator('.disclosure.settings summary').click()
check((await profileSetting.locator('option').first().innerText()) === 'Machine default (No profile)', 'twentytwo’s settings say its machine suggests none')
await profileSetting.locator('select').selectOption('Studio')
await profileSetting.getByRole('button', { name: 'Save the MCP profile for new conversations' }).click()
check((await soon(async () => (await preference('twentytwo')) === 'Studio')) && (await preference('fortyfive')) === undefined, 'a preference saved from central is twentytwo’s project’s, and not fortyfive’s')
await until('the page to have it', async () => (await profileSetting.getByRole('button', { name: 'Cancel the change of MCP profile' }).count()) === 0)
await profileSetting.locator('select').selectOption('')
await profileSetting.getByRole('button', { name: 'Save the MCP profile for new conversations' }).click()
check(await soon(async () => (await preference('twentytwo')) === undefined), 'and cleared from there')
// fortyfive's goes, so that the steps after count what they did before.
await post('fortyfive', `/api/conversations/${otherStudio}/release`)
await until('it to stop', async () => (await local('fortyfive', '/api/state')).conversations.find((x) => x.id === otherStudio).state === 'none')
await fetch(`${machines.fortyfive.url}/api/conversations/${otherStudio}`, { method: 'DELETE' })
await a.evaluate((hash) => (window.location.hash = hash), reading.split('#')[1])
check(await soon(async () => (await box.inputValue()) === 'a draft kept across the launch dialog'), 'and fortyfive’s conversation keeps its draft')

// This mega on central, from the folded rail's glyph and the expanded
// footer's version, with fortyfive's conversation and its draft open:
// central's own build and log, nothing of a machine's, and closing it leaves
// the same page and draft.
{
  const own = await ask('GET', '/api/version')
  const about = titled(a, 'This mega')
  const said = async () => {
    await about.waitFor({ timeout: 5000 })
    return about.evaluate((d) => Object.fromEntries([...d.querySelectorAll('.about dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent])))
  }
  const centrals = (rows) =>
    rows.Version === own.version + (own.developer ? ' (developer build)' : '') &&
    rows['Log file'].startsWith(own.log_file) &&
    own.log_file.endsWith('central.log') &&
    rows['This page'] === 'Running the interface this mega serves.' &&
    !('Claude Agent SDK' in rows) &&
    !('Configuration snapshots' in rows) &&
    ['Claude', 'Codex', 'pi'].every((h) => !(h in rows))
  const open = async () => a.url() === reading && (await box.count()) === 1 && (await box.inputValue()) === 'a draft kept across the launch dialog'
  await a.locator('nav.rail .rail-version').click()
  const railRows = await said().catch(() => null)
  check(railRows !== null && centrals(railRows), `the rail’s glyph shows central’s build and log, and nothing of a machine’s: ${JSON.stringify(railRows)}`)
  // a page that cannot show it is loaded again for the rest of the suite.
  const recover = async () => {
    await a.reload()
    await a.locator('.conversation').waitFor()
  }
  if (railRows) {
    await t.shot(a, 'central-about')
    await a.emulateMedia({ colorScheme: 'dark' })
    await t.shot(a, 'central-about-dark')
    await a.emulateMedia({ colorScheme: 'light' })
    await about.getByRole('button', { name: 'Close' }).click()
  }
  check((await about.count()) === 0 && (await open()) && (await folded()), 'closing it leaves fortyfive’s conversation, its draft and the folded rail')
  if (!railRows) await recover()
  await a.keyboard.press('Control+Quote')
  await a.locator('.side-foot .version-label').click()
  const footRows = await said().catch(() => null)
  check(footRows !== null && centrals(footRows), `so does the expanded footer’s version: ${JSON.stringify(footRows)}`)
  if (footRows) await a.keyboard.press('Escape')
  check((await about.count()) === 0 && (await open()) && !(await folded()), 'and Escape leaves the same page with the draft')
  if (!footRows) await recover()
}
await box.fill('')

// limits, a machine's own.
await a.getByRole('button', { name: 'Environments', exact: true }).click()
const openMachine = async (page, name) => {
  await page.evaluate((hash) => (window.location.hash = hash), `#/environments/${env[name]}`)
  await page.getByRole('heading', { level: 1, name, exact: true }).waitFor()
}
const limitsOn = (page) => page.getByRole('region', { name: 'Plan limits', exact: true })
const limits = async (name) => {
  await openMachine(a, name)
  return limitsOn(a).innerText()
}
{
  const cell = (name) => a.getByRole('list', { name: 'Environments' }).getByRole('link', { name, exact: true })
  const little = async (name) => (await cell(name).locator('.meters').innerText()).replace(/\s+/g, ' ')
  const read = { fortyfive: await little('fortyfive'), twentytwo: await little('twentytwo') }
  check(read.fortyfive === 'Codex Weekly 41%' && read.twentytwo === 'Codex Weekly 73%', `each machine’s limits are in little beside its activity (${JSON.stringify(read)})`)
  await t.shot(a, 'environments')
}
let figures = { fortyfive: await limits('fortyfive'), twentytwo: await limits('twentytwo') }
check(figures.fortyfive.includes('41% used') && figures.twentytwo.includes('73% used') && !/Last known/.test(figures.fortyfive + figures.twentytwo), 'each machine’s plan limits are its own')
// the fake codex's week resets three days after its report: four days of
// seven have gone by.
check(
  figures.fortyfive.includes('57% elapsed · 16 points under pace') && figures.twentytwo.includes('57% elapsed · 16 points over pace'),
  `each with its own pace: ${JSON.stringify(figures)}`,
)

// each machine's own version, on its page: read from that machine through
// central as the page opens, with its harnesses and snapshots and no This
// page. the two run one build, so the name and the log file say whose
// it is.
const versionOn = (page) => page.getByRole('region', { name: 'Environment', exact: true })
const versionRows = (page, name) =>
  versionOn(page)
    .getByLabel(`Version on ${name}`)
    .evaluate((dl) => Object.fromEntries([...dl.querySelectorAll('dt')].map((dt) => [dt.textContent, dt.nextElementSibling.textContent])))
const versionAsked = (name) => asked.filter((r) => r === `GET /api/environments/${env[name]}/version`).length
const theirs = {}
for (const name of ['fortyfive', 'twentytwo']) {
  const own = await local(name, '/api/version')
  const before = { fortyfive: versionAsked('fortyfive'), twentytwo: versionAsked('twentytwo') }
  await openMachine(a, name)
  await versionOn(a).locator('.about').waitFor()
  const rows = await versionRows(a, name)
  theirs[name] = rows
  const other = name === 'fortyfive' ? 'twentytwo' : 'fortyfive'
  check(
    (await versionOn(a).locator('.about').count()) === 1 &&
      versionAsked(name) === before[name] + 1 &&
      versionAsked(other) === before[other] &&
      rows.Name.startsWith(name) &&
      rows.Version === own.version + (own.developer ? ' (developer build)' : '') &&
      rows['Log file'].startsWith(own.log_file) &&
      rows['Claude Agent SDK'] === own.claude_sdk &&
      rows.Codex.startsWith('Version ') &&
      'Configuration snapshots' in rows &&
      !('This page' in rows) &&
      !('Ranger' in rows),
    `it is read from ${name} alone and shows ${name}’s own build, log, harnesses and snapshots, without This page or Ranger, which it leaves off: ${JSON.stringify(rows)}`,
  )
  if (name === 'twentytwo') {
    await versionOn(a).scrollIntoViewIfNeeded()
    await t.shot(a, 'environment-version')
    await a.emulateMedia({ colorScheme: 'dark' })
    await t.shot(a, 'environment-version-dark')
    await a.emulateMedia({ colorScheme: 'light' })
  }
}
check(theirs.fortyfive.Version === theirs.twentytwo.Version && theirs.fortyfive['Log file'] !== theirs.twentytwo['Log file'], 'the two run one build, each with its own log file')
// a read that fails says so.
{
  const failing = await t.page({ beside: a })
  await failing.route('**/api/environments/*/version', (route) => route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ code: 'not_live', message: 'the machine did not answer' }) }))
  await failing.goto(origin)
  await openMachine(failing, 'fortyfive')
  const said = await versionOn(failing).getByRole('alert').innerText()
  check(said === 'The version on fortyfive could not be read. The machine did not answer.' && (await versionOn(failing).locator('.about').count()) === 0, `a failed read says so, and shows nothing in its place: "${said}"`)
  await failing.close()
}

// a second tab, opened on a link, and a rename.
const b = await t.page({ beside: a })
await b.goto(`${origin}/#/c/${q('twentytwo', c.survey)}`)
check(await soon(async () => (await b.locator('.conversation h1').innerText()) === 'survey of logs'), 'a link opens its conversation in a second tab')
await ask('PATCH', `/api/environments/${env.twentytwo}`, { name: 'the other desk' })
check((await soon(async () => (await b.locator('.conversation-head .owner-name').innerText()) === 'the other desk')) && b.url().includes(q('twentytwo', c.survey)) && (await soon(async () => (await projectRow(a, 'the other desk').count()) === 1)), 'renamed, the machine is called so in both tabs, at the same address')
await ask('PATCH', `/api/environments/${env.twentytwo}`, { name: 'twentytwo' })
await soon(async () => (await projectRow(a, 'twentytwo').count()) === 1)

// central's own workspaces and stars, beside fortyfive's own: a workspace of
// the same name holding its project, which is starred there in all projects.
const send = async (name, method, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${path} on ${name}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const mine = await send('fortyfive', 'POST', '/api/workspaces', { name: 'hq' })
await send('fortyfive', 'PUT', `/api/workspaces/${mine.id}/projects/${project.fortyfive}`)
await send('fortyfive', 'PATCH', `/api/projects/${project.fortyfive}`, { starred: true })
await switcher(a).click()
await menu(a).getByRole('button', { name: 'New workspace' }).click()
await a.getByRole('textbox', { name: 'Workspace name' }).fill('hq')
await a.getByRole('button', { name: 'Create the workspace' }).click()
check(await soon(async () => (await a.locator('.workspace-page h1').innerText()) === 'hq' && a.url().includes('workspace=')), 'a workspace of central’s own is made and opened, named as one on fortyfive is')
const listed = (page, name) => page.locator('.workspace-list li').filter({ has: page.locator('.owner-name', { hasText: name }) })
check((await listed(a, 'fortyfive').count()) === 1 && (await listed(a, 'twentytwo').count()) === 1 && (await a.locator('.workspace-list li.member').count()) === 0, 'its page lists both projects, each naming its machine, and holds neither')
await a.getByRole('checkbox', { name: 'Include shared on fortyfive' }).click()
const starIn = a.getByRole('button', { name: 'Star shared on fortyfive in hq' })
must(await soon(() => starIn.isVisible()), 'fortyfive’s project joins it')
await starIn.click()
// on central too, each indicator is coloured by what waits in its own scope
// (needs-you-indicator-color). hq holds fortyfive's shared alone, where all
// that waits is output, and twentytwo's request is outside it: the folded
// rail counts hq's in unread's colour, the switcher's outside square is a
// request's, and the open list marks all projects for the request and hq
// for output. once twentytwo's shared joins hq, the request is hq's own:
// the count turns and the square goes. retry, open in no tab, replies for
// the purpose, and is read afterwards.
await prompt('fortyfive', c.retry, 'echo\nan answer for hq')
await rest('fortyfive', c.retry)
const waitsIn = async (name) => {
  const now = await combined()
  return now.conversations.filter((x) => x.project_id === q(name, project[name]) && now.needs_you.includes(x.id)).map((x) => x.attention)
}
must(await soon(async () => (await waitsIn('fortyfive')).length > 0 && (await waitsIn('fortyfive')).every((w) => w === 'unread')) && (await waitsIn('twentytwo')).includes('request'), `fortyfive's shared holds output alone and twentytwo's a request (${await waitsIn('fortyfive')} | ${await waitsIn('twentytwo')})`)
const kindIn = (page, colour) =>
  page.evaluate((colour) => {
    const of = (kind) => {
      const s = document.createElement('span')
      s.className = `mark mark-${kind}`
      document.body.append(s)
      const v = getComputedStyle(s).backgroundColor
      s.remove()
      return v
    }
    return colour === null ? null : colour === of('request') ? 'request' : colour === of('unread') ? 'unread' : colour
  }, colour)
const railWaits = async (page) => {
  const r = await page.locator('nav.rail').evaluate((n) => {
    const count = n.querySelector('.rail-count')
    const square = n.querySelector('.rail-switch .workspace-outside-mark')
    return { count: count.textContent, control: count.tagName === 'BUTTON', background: getComputedStyle(count).backgroundColor, outside: square && getComputedStyle(square).backgroundColor }
  })
  return { count: r.count, rail: r.control ? await kindIn(page, r.background) : 'quiet', outside: await kindIn(page, r.outside) }
}
const menuWaits = async (page) => {
  await page.locator('nav.rail .rail-switch').click()
  await menu(page).waitFor()
  const rows = await menu(page)
    .locator('.workspace-choice')
    .evaluateAll((as) =>
      as.map((x) => {
        const square = x.querySelector('.mark-needs-you')
        return { name: x.querySelector('.workspace-choice-name').textContent, colour: square && getComputedStyle(square).backgroundColor }
      }),
    )
  const marks = []
  for (const r of rows) if (r.colour) marks.push(`${r.name}: ${await kindIn(page, r.colour)}`)
  await page.keyboard.press('Escape')
  return marks
}
await a.keyboard.press('Control+Quote')
await a.locator('nav.rail').waitFor()
const hqWaits = async () => ({ ...(await railWaits(a)), menu: await menuWaits(a) })
const hqAlone = String((await waitsIn('fortyfive')).length)
check(
  await soon(async () => ((r) => r.rail === 'unread' && r.count === hqAlone && r.outside === 'request' && JSON.stringify(r.menu) === '["all projects: request","hq: unread"]')(await hqWaits())),
  `on central's hq, holding fortyfive's output alone, the rail's count is unread's colour, the outside square a request's, and the list marks all projects for the request and hq for output: ${JSON.stringify(await hqWaits())}`,
)
await b.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await b.locator('.project-page').waitFor()
await b.getByText('Project settings').click()
await b.locator('.project-workspaces').getByRole('checkbox', { name: 'hq' }).click()
check(
  await soon(async () => ((r) => r.rail === 'request' && r.outside === null && JSON.stringify(r.menu) === '["all projects: request","hq: request"]')(await hqWaits())),
  `with twentytwo's request in hq too, the count is a request's and nothing is outside: ${JSON.stringify(await hqWaits())}`,
)
await a.keyboard.press('Control+Quote')
await nav(a).waitFor()
await post('fortyfive', `/api/conversations/${c.retry}/read`, { seq: (await local('fortyfive', '/api/state')).conversations.find((x) => x.id === c.retry).last_seq })
check(await soon(() => a.getByRole('checkbox', { name: 'Include shared on twentytwo' }).isChecked()), 'twentytwo’s, joined from the other tab’s project settings, shows here at once')
await b.getByRole('button', { name: 'Star shared in all projects' }).click()
const hqID = (await combined()).workspaces.find((w) => w.name === 'hq')?.id
const arranged = async () => {
  const now = await combined()
  const hq = now.workspaces.find((w) => w.id === hqID)
  return `${hq?.members.map((m) => `${m.project_id === q('fortyfive', project.fortyfive) ? 'fortyfive' : m.project_id === q('twentytwo', project.twentytwo) ? 'twentytwo' : m.project_id}${m.starred ? '*' : ''}`).join(' ')} | ${now.projects.filter((p) => p.starred).map((p) => p.owner === env.fortyfive ? 'fortyfive' : 'twentytwo').join(' ')}`
}
check(await soon(async () => (await arranged()) === 'fortyfive* twentytwo | twentytwo'), `central holds both in hq, fortyfive’s starred there and twentytwo’s in all projects (${await arranged()})`)
check((await nav(a).getByRole('list', { name: 'Starred projects' }).locator('.owner-name').allInnerTexts()).join() === 'fortyfive' && (await b.getByRole('button', { name: 'Unstar shared in all projects' }).getAttribute('aria-pressed')) === 'true', 'each tab shows the stars of its own workspace')
await t.shot(a, 'workspace')
// unstarred again, so the rail below has a ring for each.
await b.getByRole('button', { name: 'Unstar shared in all projects' }).click()
must(await soon(async () => (await arranged()) === 'fortyfive* twentytwo | '), 'twentytwo’s star in all projects is taken away')
const own = { fortyfive: await local('fortyfive', '/api/state'), twentytwo: await local('twentytwo', '/api/state') }
check(
  own.fortyfive.workspaces.length === 1 && own.fortyfive.workspaces[0].id === mine.id && JSON.stringify(own.fortyfive.workspaces[0].members) === JSON.stringify([{ project_id: project.fortyfive, starred: false }]) && own.fortyfive.projects[0].starred && own.twentytwo.workspaces.length === 0 && !own.twentytwo.projects[0].starred,
  'neither machine’s own workspaces or stars change',
)
await switcher(a).click()
await menu(a).locator('.workspace-choice').filter({ hasText: 'all projects' }).click()
must(await soon(async () => !a.url().includes('workspace=') && (await projectRow(a, 'twentytwo').count()) === 1), 'back to all projects')
// the tab is left on the machines' page, where it was.
await a.getByRole('button', { name: 'Environments', exact: true }).click()

// a history read that answers after the selection has moved on.
let late = proxy.holdAnswer(new RegExp(`${c.cache}/events`))
await openAt(a, 'fortyfive', c.cache)
await late.arrived
await openAt(a, 'twentytwo', c.survey)
await soon(() => a.locator('.message.user').getByText('limits 73').isVisible())
late.release()
check((await a.locator('.message.user').allInnerTexts()).join() === 'limits 73' && (await a.locator('.loading').count()) === 0, 'a late answer for the conversation left changes nothing')

// a large Show all, left behind after its first bytes.
const long = await launch('fortyfive', 'claude', `echo\n${'a long reply '.repeat(4000)}`, { name: 'long' })
await rest('fortyfive', long)
for (let i = 0; i < 12; i++) {
  await prompt('fortyfive', long, `echo\nreply ${i} ${'and more of it '.repeat(6000)}`)
  await until('the turn to end', async () => (await local('fortyfive', `/api/conversations/${long}/events?turns=1`)).events.some((e) => e.kind === 'assistant' && e.text.startsWith(`reply ${i} `)))
  await rest('fortyfive', long)
}
await openAt(a, 'fortyfive', long)
await a.getByRole('button', { name: 'Show the whole history' }).waitFor()
late = proxy.holdAnswer(new RegExp(`${long}/events\\?before`), 'some')
const dropped = a.waitForEvent('requestfailed', (r) => r.url().includes(`${long}/events?before`))
const before = asked.filter((r) => r.includes(long)).length
await a.getByRole('button', { name: 'Show the whole history' }).click()
await late.arrived
await openAt(a, 'fortyfive', c.retry)
check((await dropped).failure().errorText.includes('ABORTED') && (await late.released) === false, 'leaving a large Show all ends it in the browser and at central, partway')
await prompt('fortyfive', c.retry, 'echo\nstill here')
check(await soon(() => a.locator('.message.assistant').getByText('still here').isVisible()), 'and the conversation moved to hears its events')
check((await a.locator('.loading, .error').count()) === 0 && asked.filter((r) => r.includes(long)).length === before + 1, 'with no error and no retry')

// the browser's link lost in the middle of a reply.
const words = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen'
const tail = (page) => page.locator('.message.streaming')
await openAt(a, 'fortyfive', c.retry)
await prompt('fortyfive', c.retry, `stream 400 6\n${words}`)
must(await soon(() => tail(a).isVisible()), 'a reply streams')
proxy.lose()
check(await soon(async () => (await tail(a).count()) === 0), 'the browser’s link lost, its first words go')
proxy.restore()
await soon(() => a.locator('.stale-bar').isHidden())
let seen = 0
check(await soon(async () => (seen += await tail(a).count(), await a.locator('.message.assistant').getByText(words).count()) === 1, 30000) && seen === 0, 'back, none of the rest shows until the whole reply arrives, once')
check((await a.locator('.message.assistant').getByText('The retry loop backs off now.').count()) === 1, 'the earlier rows stayed')
await rest('fortyfive', c.retry)
await prompt('fortyfive', c.retry, `stream 200 6\n${words}`)
check(await soon(() => tail(a).isVisible()), 'and the next reply streams')
await rest('fortyfive', c.retry)

// a state read that stalls halfway while the stream goes on.
const givenUp = Promise.any([a, b].map((page) => page.waitForEvent('requestfailed', { predicate: (r) => r.url().endsWith('/api/state'), timeout: 30000 }).then((r) => ({ page, why: r.failure().errorText }))))
const stalled = proxy.holdAnswer(/^\/api\/state$/, 'half')
await prompt('fortyfive', c.cache, 'limits 42')
await stalled.arrived
const since = Date.now()
const left = await givenUp.catch(() => null)
const took = (Date.now() - since) / 1000
must(left && took > 15 && took < 26, `a state read stalled halfway is given up after about 20 seconds (${took.toFixed(1)}, ${left?.why})`)
check(await soon(async () => (await left.page.locator('.page-stale').count()) === 1, 900), 'the page is last known from then')
check(await soon(async () => (await left.page.locator('.page-stale').count()) === 0), 'and the next read brings it back')
stalled.release()

// twentytwo's link to central lost, with two of its conversations in the
// middle of a reply: the browser's stream stays up throughout.
const other = await launch('twentytwo', 'claude', 'echo\nhere too', { name: 'other' })
await rest('twentytwo', other)
const third = await launch('twentytwo', 'claude', 'echo\nand here', { name: 'third' })
await rest('twentytwo', third)
await openAt(a, 'twentytwo', other)
await openAt(b, 'twentytwo', third)
await box.fill('a draft across the outage')
const slow = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ')
await prompt('twentytwo', other, `stream 600 7\n${slow}`)
await prompt('twentytwo', third, `stream 600 7\n${slow}`)
must((await soon(() => tail(a).isVisible())) && (await soon(() => tail(b).isVisible())), 'both stream')
// twentytwo's version, open in a tab of its own as its link goes.
const watching = await t.page({ beside: a })
await watching.goto(origin)
await openMachine(watching, 'twentytwo')
await versionOn(watching).locator('.about').waitFor()
const readLive = await versionRows(watching, 'twentytwo')
wire.lose()
check(await soon(async () => (await held(a).innerText()).startsWith('twentytwo is offline'), 45000), 'a machine’s link lost, its conversation says it is offline')
{
  const open = versionOn(watching)
  check(await soon(() => open.getByText('Showing last known status.').isVisible()), 'twentytwo’s page says its version is last known')
  const readLost = await versionRows(watching, 'twentytwo')
  check(JSON.stringify(readLost) === JSON.stringify(readLive) && readLost.Name.startsWith('twentytwo'), 'and keeps what was read of twentytwo, nothing else in its place')
  check((await watching.locator('.environment-standing').innerText()) === 'Offline' && (await open.getByRole('button', { name: /^Shut down/ }).isDisabled()), 'with twentytwo offline and its shutdown waiting')
  await open.scrollIntoViewIfNeeded()
  await t.shot(watching, 'environment-version-lost')
  await watching.emulateMedia({ colorScheme: 'dark' })
  await t.shot(watching, 'environment-version-lost-dark')
  await watching.emulateMedia({ colorScheme: 'light' })
  await openMachine(watching, 'fortyfive')
  await versionOn(watching).locator('.about').waitFor()
  const rows = await versionRows(watching, 'fortyfive')
  check(rows.Name.startsWith('fortyfive') && rows['Log file'] === theirs.fortyfive['Log file'], `fortyfive’s is still read, with its own: ${JSON.stringify(rows)}`)
  await openMachine(watching, 'twentytwo')
  check(await soon(() => versionOn(watching).getByText('The version on twentytwo is read once it is live.').isVisible()), 'and twentytwo’s, opened while it is offline, waits for it')
  await watching.close()
}
check((await tail(a).count()) === 0 && (await a.locator('.stale-bar').count()) === 0, 'its words go, and the page as a whole is not stale')
check((await a.locator('.title-row .state').innerText()).includes('(last known)') && (await a.locator('.message').count()) > 0, 'what it showed stays, marked last known')
check((await waits(a).allTextContents()).every((w) => !w.includes('twentytwo')) && !(await a.title()).includes(`(${(await combined()).conversations.length})`), 'nothing of it waits for the operator')
check((await projectRow(a, 'twentytwo').locator('.mark-stale').count()) === 1 && (await projectRow(a, 'fortyfive').locator('.mark-stale').count()) === 0, 'its project is dimmed, and the other’s is not')
const clock = projectRow(a, 'twentytwo').locator('xpath=..').locator(`[data-conversation="${q('twentytwo', other)}"] .elapsed`).first()
// the page's clock ticks once a second, and stops at the tick after the loss.
await a.waitForTimeout(1100)
const stood = await clock.innerText()
await t.shot(a, 'apart-conversation')
const fits = (locator) => locator.evaluate((el) => el.scrollWidth <= el.clientWidth)
check((await fits(a.locator('.head-place .owner-name'))) && (await a.locator('.head-place .owner-name .icon').isVisible()) && (await fits(projectRow(a, 'twentytwo').locator('.owner-name'))), 'the machine’s name is shown whole, with its offline mark')
await a.setViewportSize({ width: 640, height: 800 })
check(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'and nothing runs over in a narrow window')
await t.shot(a, 'apart-narrow')
await a.setViewportSize({ width: 1280, height: 900 })
await openAt(a, 'fortyfive', c.retry)
await prompt('fortyfive', c.retry, 'echo\nfortyfive goes on')
check(await soon(() => a.locator('.message.assistant').getByText('fortyfive goes on').isVisible()), 'the other machine’s conversation goes on')
check((await free(a)) && (await a.getByRole('button', { name: 'More' }).isEnabled()), 'as it was')
await t.shot(a, 'apart')
await a.keyboard.press('Control+Quote')
check((await ring('twentytwo').getAttribute('title')).startsWith('Last known: ') && !(await ring('fortyfive').getAttribute('title')).startsWith('Last known'), 'the rail says which is last known')
// its pop-out's New conversation waits, as its project's page's does, and
// never falls back to fortyfive, whose own is live.
const newIn = popped.locator('.pop-out-head button:not([aria-label^="Close"])')
await ring('twentytwo').click()
const awayFor = await newIn.getAttribute('aria-label')
check((await newIn.isDisabled()) && awayFor.startsWith('twentytwo is offline'), `the lost machine’s pop-out holds New conversation, its reason as its name: "${awayFor}"`)
await a.keyboard.press('Escape')
await ring('fortyfive').click()
check((await newIn.isEnabled()) && (await newIn.getAttribute('aria-label')) === 'New conversation', 'the live machine’s is offered')
await a.keyboard.press('Escape')
await t.shot(a, 'apart-rail')
await a.waitForTimeout(1100)
await a.keyboard.press('Control+Quote')
check((await clock.innerText()) === stood, `the lost machine’s clock stands still (${stood})`)
await a.getByRole('button', { name: 'Environments', exact: true }).click()
figures = { fortyfive: await limits('fortyfive'), twentytwo: await limits('twentytwo') }
check(figures.twentytwo.includes('73% used') && figures.twentytwo.includes('Last known.') && !figures.fortyfive.includes('Last known'), 'its limits are kept, as last known')
// a tab whose clock stands an hour before fortyfive's reset, days after the
// loss: fortyfive's pace is read at that clock, and twentytwo's where its
// clock stopped.
{
  const week = (name) => {
    const harness = latest.environments.find((e) => e.name === name).harnesses.find((h) => h.name === 'codex')
    return harness.limits.find((w) => w.minutes === 10080)
  }
  const latest = await combined()
  const fortyfiveWeek = week('fortyfive')
  const later = await t.page({ fixtureTLS: true })
  await later.context().addCookies(await a.context().cookies())
  await later.clock.setFixedTime(Date.parse(fortyfiveWeek.resets_at) - 3600 * 1000)
  await later.goto(origin)
  const paceOn = async (name) => {
    await openMachine(later, name)
    const line = limitsOn(later).locator('section.limits-harness', { has: later.locator('h3', { hasText: /^Codex$/ }) }).locator('.limit-pace')
    const said = await line.innerText()
    return said.replace(/\s+/g, ' ')
  }
  const paces = { fortyfive: await paceOn('fortyfive'), twentytwo: await paceOn('twentytwo') }
  check(
    paces.fortyfive === `99% elapsed · ${99 - fortyfiveWeek.percent} points under pace 1h left` && /^57% elapsed · 16 points over pace (3d|2d 23h) left$/.test(paces.twentytwo),
    `the live machine's pace moves with the clock, and the lost machine's stands where its clock stopped: ${JSON.stringify(paces)}`,
  )
  await later.close()
}
await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await a.locator('.project-page').waitFor()
// its settings were opened earlier, and the page keeps them so.
if (!(await a.locator('.project-workspaces').isVisible())) await a.getByText('Project settings').click()
check((await a.locator('.project-actions button:not(:disabled)').count()) === 0 && (await a.locator('.project-workspaces input:not(:disabled)').count()) === 1, 'its project’s commands wait, and its workspaces do not')
check((await a.locator('.project-actions button').filter({ hasText: 'New conversation' }).getAttribute('aria-label')) === awayFor, 'with the reason the rail’s New conversation gave')
await a.getByRole('button', { name: 'Star shared in all projects' }).click()
await ask('PATCH', `/api/workspaces/${hqID}/projects/${q('twentytwo', project.twentytwo)}`, { starred: true })
check(await soon(async () => (await arranged()) === 'fortyfive* twentytwo* | twentytwo'), `its project is arranged at central while it is away (${await arranged()})`)
wire.restore()
await openAt(a, 'twentytwo', other)
check(await soon(() => free(a), 45000), 'its link back, the conversation catches up by itself')
let tails = 0
const whole = async (page) => (tails += await tail(page).count(), await page.locator('.message.assistant').getByText(slow).count()) === 1
check((await soon(() => whole(a), 60000)) && (await soon(() => whole(b), 60000)) && tails === 0, 'neither reply’s end shows before the whole of it does, off screen or on')
check((await box.inputValue()) === 'a draft across the outage', 'and the draft is where it was')
await rest('twentytwo', other)
await prompt('twentytwo', other, `stream 200 6\n${words}`)
check(await soon(() => tail(a).isVisible()), 'the next reply streams')
await rest('twentytwo', other)

// central restarted with one machine away: what is known of twentytwo is its
// name.
const survey = (page) => nav(page).getByRole('group', { name: 'Filter by type' }).getByRole('button', { name: 'survey' })
await survey(a).click()
await survey(b).click()
check(await soon(async () => (await nav(a).locator('[data-conversation]').count()) === 1), 'a type only twentytwo has filters to its conversation')
await openAt(b, 'twentytwo', c.survey)
wire.lose()
await under.stop()
await under.start()
check(await soon(async () => (await live('fortyfive')) && (await nav(b).getByText("twentytwo hasn't reported yet.").isVisible()), 45000), 'central restarted, the panel says twentytwo has yet to report')
check((await arranged()) === 'fortyfive* twentytwo* | ' && readFileSync(under.record, 'utf8').includes(`- ${q('twentytwo', project.twentytwo)}`), 'hq keeps twentytwo’s project and its stars, unshown')
const counting = await t.page({ beside: a })
await counting.goto(`${origin}/?workspace=${hqID}#/w`)
const counted = () => counting.locator('.workspace-projects-head .muted').innerText()
check(await soon(async () => (await counted()) === '1 of 1'), 'hq’s page counts only the member it shows')
check(await soon(() => b.getByRole('heading', { name: 'Conversation unavailable' }).isVisible()), 'its conversation is unavailable, not gone')
check((await b.getByText('This conversation is on twentytwo').isVisible()) && b.url().includes(q('twentytwo', c.survey)), 'the page says where it is, and keeps the address')
await t.shot(b, 'unavailable')
const cold = await t.page({ beside: a })
await cold.goto(`${origin}/#/p/${q('twentytwo', project.twentytwo)}`)
check(await soon(() => cold.getByText('No live machine has this project. It may be on twentytwo').isVisible()), 'a link opened cold says the same of what it may be on')
check((await survey(a).getAttribute('aria-pressed')) === 'true' && (await survey(b).isVisible()), 'the type stays chosen while its machine has yet to report')
await survey(a).click()
check(await soon(async () => (await survey(a).count()) === 0 && (await projectRow(a, 'fortyfive').count()) === 1), 'and can be let go')
await t.shot(a, 'unreported')
// the one live machine is the one registered on.
const registerAt = (page) => nav(page).getByRole('button', { name: 'Register a project' })
const machineIn = (page) => page.locator('dialog.register-dialog').getByRole('combobox', { name: 'Machine' })
await registerAt(a).click()
check(
  (await soon(async () => (await machineIn(a).inputValue()) === env.fortyfive)) && (await machineIn(a).locator('option', { hasText: 'twentytwo (not live)' }).isDisabled()),
  'with twentytwo away, Register chooses fortyfive, and offers twentytwo as not live',
)
await a.getByRole('button', { name: 'Cancel' }).click()
wire.restore()
check(await soon(async () => (await nav(b).locator('[data-conversation]').count()) === 1 && (await b.locator('.conversation h1').innerText()) === 'survey of logs', 45000), 'once it reports, the filter finds its conversation and the address opens it')
check(await soon(() => cold.locator('.project-page').isVisible()), 'the cold link too')
await cold.locator('.disclosure.settings summary').click()
check((await cold.locator('.settings .profile-field option').allTextContents()).join() === 'Machine default (No profile),Studio', 'with the MCP profiles twentytwo offers')
check((await arranged()) === 'fortyfive* twentytwo* | twentytwo', 'and twentytwo’s project is back in hq and all projects, starred in both')
check(await soon(async () => (await counted()) === '2 of 2'), 'and counts it again once it is back')
await counting.close()

// gone, as against out of reach.
const removed = await fetch(`${machines.twentytwo.url}/api/conversations/${third}/release`, { method: 'POST' })
await openAt(b, 'twentytwo', third)
await until('it to stop', async () => (await local('twentytwo', '/api/state')).conversations.find((x) => x.id === third).state === 'none')
await fetch(`${machines.twentytwo.url}/api/conversations/${third}`, { method: 'DELETE' })
check(removed.ok && (await soon(() => b.url().includes(`#/p/${q('twentytwo', project.twentytwo)}`))), 'a conversation removed from a live machine gives way to its project')

// a project removed on its machine leaves central's arrangement.
const doomed = await post('fortyfive', '/api/projects', { name: 'gone', checkout: t.checkout('gone') })
await soon(async () => (await combined()).projects.length === 3)
await ask('PUT', `/api/workspaces/${hqID}/projects/${q('fortyfive', doomed.id)}`)
await ask('PUT', `/api/stars/${q('fortyfive', doomed.id)}`)
const holds = async (id) => JSON.stringify(await combined()).includes(id)
must(await holds(`"${q('fortyfive', doomed.id)}"`), 'another project on fortyfive is in hq and starred')
await send('fortyfive', 'DELETE', `/api/projects/${doomed.id}`)
check(await soon(async () => !(await holds(doomed.id)) && (await arranged()) === 'fortyfive* twentytwo* | twentytwo'), 'removed on fortyfive, it is gone from hq and from the stars')

// registering on a chosen machine, from central's page. the machines list
// the same projects root, where fortyfive alone has registered 'taken'.
for (const name of ['taken', 'fresh', 'other', 'unread', 'left', 'unconfirmed', 'unseen', 'lost']) mkdirSync(join(t.dir, 'home/projects', name), { recursive: true })
const taken = await post('fortyfive', '/api/projects', { name: 'taken', checkout: join(t.dir, 'home/projects/taken') })
const r = await t.page({ beside: a })
await r.goto(`${origin}/`)
const registration = r.locator('dialog.register-dialog')
const registerIn = registration.getByRole('button', { name: 'Register', exact: true })
const marked = () => registration.locator('.folder-registered').allInnerTexts()
const opening = async (machine) => {
  await registerAt(r).click()
  await machineIn(r).selectOption(env[machine])
  await soon(async () => (await registration.getByRole('option').count()) > 0)
}
await registerAt(r).click()
check((await machineIn(r).inputValue()) === '' && (await registerIn.isDisabled()), 'with both machines live, the operator chooses one before anything is listed')
const slowListing = proxy.holdAnswer(new RegExp(`/api/environments/${env.fortyfive}/folders`))
await machineIn(r).selectOption(env.fortyfive)
await slowListing.arrived
await machineIn(r).selectOption(env.twentytwo)
must(await soon(async () => (await registration.getByRole('option', { name: /^taken/ }).count()) === 1), 'twentytwo’s folders are listed')
slowListing.release()
await r.waitForTimeout(300)
check((await marked()).length === 0, 'fortyfive’s folders, answered after twentytwo was chosen, are not shown')
await machineIn(r).selectOption(env.fortyfive)
check(await soon(async () => (await marked()).join() === 'registered as taken'), 'chosen again, fortyfive’s own folders mark its project')
await registration.getByRole('option', { name: /^fresh/ }).click()
await registerIn.click()
const fresh = async () => (await combined()).projects.find((p) => p.name === 'fresh')
check(
  await soon(async () => (await registration.count()) === 0 && (await r.locator('.project-page h1').innerText().catch(() => '')) === 'fresh' && r.url().includes(`${env.fortyfive}.`) && (await fresh())?.owner === env.fortyfive),
  'registered on fortyfive, the dialog closes on the project',
)

// a workspace already gone when Register is pressed is refused, and nothing
// reaches the machine.
const brief = await ask('POST', '/api/workspaces', { name: 'brief' })
await r.goto(`${origin}/?workspace=${brief.id}`)
await opening('fortyfive')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/other')
await ask('DELETE', `/api/workspaces/${brief.id}`)
await registerIn.click()
check(
  (await soon(async () => (await registration.locator('p.error').innerText().catch(() => '')) === `no workspace '${brief.id}'`)) &&
    !(await local('fortyfive', '/api/state')).projects.some((p) => p.name === 'other'),
  'into a workspace already gone, the dialog says so and fortyfive registers nothing',
)
await registration.getByRole('button', { name: 'Cancel' }).click()

// the project's place in central's workspace is a step of its own: a
// workspace deleted while central waits for fortyfive's report leaves the
// project registered. central's answer for that is stood in for in the
// page's routing, since the deletion cannot be timed from outside (the Go
// tests time it); the registration and the deletion are real.
const passing = await ask('POST', '/api/workspaces', { name: 'passing' })
await r.goto(`${origin}/?workspace=${passing.id}`)
await r.route('**/api/environments/*/projects', async (route) => {
  const answer = await route.fetch()
  await ask('DELETE', `/api/workspaces/${passing.id}`)
  await route.fulfill({ response: answer, json: { ...(await answer.json()), joined: false, workspace_gone: true } })
})
await opening('fortyfive')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/other')
await registerIn.click()
check(
  await soon(async () => (await registration.getByRole('status').filter({ hasText: 'Registered' }).innerText().catch(() => '')) === 'Registered other on fortyfive. passing was deleted meanwhile. You can find it in All projects.'),
  'the workspace deleted meanwhile, the dialog says other is registered and can be found in All projects',
)
check((await registration.getByText('The project joins passing').count()) === 0, 'and no longer says it joins passing')
await r.unroute('**/api/environments/*/projects')
await t.shot(r, 'register')
await registration.getByRole('button', { name: 'Close', exact: true }).click()
check((await registration.count()) === 0 && (await combined()).projects.some((p) => p.name === 'other'), 'and closes on Close, with other in all projects')

// the page's own read of central failing after a registration: the dialog
// says what was done, and stays open until the page can show the project.
await r.goto(`${origin}/`)
await opening('fortyfive')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/unread')
await r.route('**/api/state', (route) => route.abort('connectionreset'))
await registerIn.click()
check(
  await soon(async () => (await registration.getByRole('status').filter({ hasText: 'Registered' }).innerText().catch(() => '')) === "Registered unread on fortyfive. The page could not read central's state after it, so this is as central answered."),
  'the page’s read after it failing, the dialog says unread is registered, as central answered',
)
await r.unroute('**/api/state')
await registration.getByRole('button', { name: 'Close', exact: true }).click()
check(await soon(async () => (await projectRow(r, 'fortyfive').filter({ hasText: 'unread' }).count()) === 1), 'and the panel shows it once the page reads again')

// central's own answer, joined to hq, with the membership taken away before
// it reaches the page: the dialog goes by what the page reads after it.
await r.goto(`${origin}/?workspace=${hqID}`)
await r.route('**/api/environments/*/projects', async (route) => {
  const answer = await route.fetch()
  const { project: made, joined } = await answer.json()
  if (joined) await ask('DELETE', `/api/workspaces/${hqID}/projects/${made.id}`)
  await route.fulfill({ response: answer })
})
await opening('fortyfive')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/left')
await registerIn.click()
check(
  await soon(async () => (await registration.getByRole('status').filter({ hasText: 'Registered' }).innerText().catch(() => '')) === 'Registered left on fortyfive. It is not in hq now. You can add it from All projects.'),
  'joined to hq and taken out before the answer reaches the page, the dialog says left is registered, not in hq now, and can be added from All projects',
)
await r.unroute('**/api/environments/*/projects')
await registration.getByRole('button', { name: 'Close', exact: true }).click()
check(!r.url().includes(`${env.fortyfive}.`) && (await combined()).projects.some((p) => p.name === 'left'), 'and opens no project, left being in all projects')

// central's answer that it could not confirm the project, as it gives when
// the read after the registration fails (the Go tests make that happen). the
// page's read finds it in all projects all the same, and the dialog says
// what can be done now.
await r.goto(`${origin}/?workspace=${hqID}`)
let choiceHeld = false
await r.route('**/api/environments/*/projects', async (route) => {
  choiceHeld = await machineIn(r).isDisabled()
  const answer = await route.fetch()
  // what the page reads after must agree with the answer stood in for.
  const real = await answer.json()
  if (real.joined) await ask('DELETE', `/api/workspaces/${hqID}/projects/${real.project.id}`)
  await route.fulfill({ response: answer, json: { ...real, reported: false, joined: false } })
})
await opening('twentytwo')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/unconfirmed')
await registerIn.click()
check(
  await soon(async () => (await registration.getByRole('status').filter({ hasText: 'Registered' }).innerText().catch(() => '')) === "Registered unconfirmed on twentytwo. Couldn't add it to hq. You can add it from All projects."),
  'not joined, and in all projects when the page reads, the dialog says it can be added to hq from All projects',
)
check(choiceHeld, 'the machine could not be chosen again while the registration was under way')
await registration.getByRole('button', { name: 'Close', exact: true }).click()

// and not yet reported anywhere: the page's state reads after it are stood in
// for without the project, as they would be before twentytwo reports it.
await r.route('**/api/state', async (route) => {
  const answer = await route.fetch()
  const state = await answer.json()
  await route.fulfill({ response: answer, json: { ...state, projects: state.projects.filter((p) => p.name !== 'unseen') } })
})
await opening('twentytwo')
await registration.getByRole('textbox', { name: 'Checkout' }).fill('~/projects/unseen')
await registerIn.click()
check(
  await soon(async () => (await registration.getByRole('status').filter({ hasText: 'Registered' }).innerText().catch(() => '')) === "Registered unseen on twentytwo. Couldn't add it to hq. Once twentytwo reports the project, you can add it to hq from All projects."),
  'not reported when the page reads either, the dialog says it can be added to hq once twentytwo reports it',
)
await r.unroute('**/api/state')
await registration.getByRole('button', { name: 'Close', exact: true }).click()
await r.unroute('**/api/environments/*/projects')

// the answer lost on its way to the page: the dialog reads again before it
// says what to look for, and asks nothing again.
await r.route('**/api/environments/*/projects', async (route) => {
  await route.fetch()
  await route.abort('connectionreset')
})
await opening('twentytwo')
await registration.getByRole('option', { name: /^lost/ }).click()
await registerIn.click()
check(
  await soon(async () => (await registration.locator('p.error').first().innerText().catch(() => '')).startsWith('Not known whether twentytwo registered lost: the connection to the page was lost before the answer came.')),
  'its answer lost, the dialog says it is not known whether twentytwo registered lost',
)
check(await soon(async () => (await marked()).join() === 'registered as lost' && (await registerIn.isDisabled())), 'and the folder, read again, shows it registered, which Register will not repeat')
await r.unroute('**/api/environments/*/projects')
check((await local('twentytwo', '/api/state')).projects.filter((p) => p.name === 'lost').length === 1, 'twentytwo registered it once')
await registration.getByRole('button', { name: 'Cancel' }).click()
await r.close()
for (const [name, id] of [['fortyfive', taken.id], ['fortyfive', (await fresh()).id.split('.')[1]]]) await send(name, 'DELETE', `/api/projects/${id}`)
for (const project of (await local('fortyfive', '/api/state')).projects.filter((p) => ['other', 'unread', 'left'].includes(p.name))) await send('fortyfive', 'DELETE', `/api/projects/${project.id}`)
for (const project of (await local('twentytwo', '/api/state')).projects.filter((p) => ['unconfirmed', 'unseen', 'lost'].includes(p.name))) await send('twentytwo', 'DELETE', `/api/projects/${project.id}`)
must(await soon(async () => (await combined()).projects.length === 2 && (await arranged()) === 'fortyfive* twentytwo* | twentytwo'), 'the registered projects are removed again, and hq is as it was')

// from here the page's central is scripted.
const base = await combined()
await ask('DELETE', `/api/environments/${env.twentytwo}`)
check(await soon(async () => (await projectRow(a, 'twentytwo').count()) === 0), 'a machine revoked takes its projects with it')
check(await soon(async () => (await arranged()) === 'fortyfive* | '), 'and their places in central’s workspaces')

const s = await t.page({ beside: a })
const { id: session } = await (await a.context().request.get(`${origin}/api/session`)).json()
const E = env.fortyfive
const F = env.twentytwo
const X = q('fortyfive', c.retry)
const Y = q('twentytwo', c.survey)
const script = { run: 'run-1', socket: null, states: [], histories: [] }
const holding = (list) => (route) => list.push(route)
await s.route('**/api/state', holding(script.states))
// what the page sends besides its reads, a read acknowledgment, is taken
// and answered at once.
await s.route('**/api/conversations/**', (route) => (route.request().method() === 'GET' ? script.histories.push(route) : route.fulfill({ status: 204 })))
await s.routeWebSocket(/api\/stream/, (ws) => {
  script.socket = ws
  ws.send(JSON.stringify({ session, run: script.run }))
})
// report is central's state with each machine at a generation, live or not.
const report = (e, f) => ({
  ...base,
  run: script.run,
  environments: base.environments.map((m) => ({ ...m, live: m.id === E ? e.live : f.live, generation: m.id === E ? e.generation : f.generation })),
  needs_you: [X, Y],
})
const on = (generation) => ({ live: true, generation })
const off = (generation) => ({ live: false, generation })
const next = async (list) => {
  await until('the page to ask', () => list.length > 0)
  return list.shift()
}
const answer = async (json) => (await next(script.states)).fulfill({ json })
const history = async (json) => (await next(script.histories)).fulfill({ json })
const frame = (f) => script.socket.send(JSON.stringify(f))
const ev = (seq, kind, text, extra = {}) => ({ seq, at: '2026-12-17T12:00:00Z', kind, origin: 'managed', text, ...(kind === 'turn_end' ? { status: 'success' } : {}), ...extra })
const read = (from, through, events, earlier) => ({ from, through, events, ...(earlier ? { earlier } : {}) })
const event = (e, generation) => frame({ conversation_id: X, event: e, owner: E, generation })
const words1 = (delta, generation) => frame({ conversation_id: X, delta, owner: E, generation })
const texts = () => s.locator('.events .message').allInnerTexts()
const says = (list) => soon(async () => (await texts()).map((x) => x.trim()).join('|') === list.join('|'), 4000)
// settled is that the page has taken in every frame sent before it.
const settled = async () => {
  await s.evaluate(() => new Promise((r) => setTimeout(r, 120)))
}
const stillSays = async (list) => {
  await settled()
  return (await texts()).map((x) => x.trim()).join('|') === list.join('|')
}
const waitingOn = () => waits(s).allTextContents()
const liveNow = async () => (await s.locator('.panel-cluster').count()) === 1 && (await free(s))

await s.goto(`${origin}/#/c/${X}`)
await answer(report(on(3), on(3)))
await history(read(118, 120, [ev(118, 'user', 'go'), ev(119, 'assistant', 'A0'), ev(120, 'turn_end')]))
must(await says(['go', 'A0']), 'the scripted central gives the page a conversation')
check(await soon(async () => (await waitingOn()).length === 2), 'and two waiting, one on each machine')

// one generation, every order. a state retry on the same stream brings the
// machine back at the generation of its withdrawal.
const withdrawn = (owner, generation) => frame({ state_changed: true, withdrawn: true, owner, generation })
withdrawn(E, 4)
check(await soon(async () => (await waitingOn()).every((w) => w.includes('twentytwo')) && /^\(1\)/.test(await s.title())), 'a withdrawal takes its machine’s from the list and the count at once, before any read')
await answer(report(on(4), on(3)))
await history(read(121, 120, []))
check((await soon(liveNow)) && (await waitingOn()).length === 2, 'a live report of that generation brings it back')
withdrawn(E, 4)
await settled()
check((await liveNow()) && (await waitingOn()).length === 2, 'the withdrawal heard again, late, changes nothing')
await answer(report(on(4), on(3)))
await settled()
check((await liveNow()) && script.histories.length === 0, 'nor does the read it asks for, and nothing is read again')
// a dialog opened from one view acts only while that view is the machine's.
const naming = async () => {
  await s.getByRole('button', { name: 'More' }).click()
  await s.getByRole('menu').locator('button', { hasText: 'Name, types and contexts' }).click()
  const d = s.locator('dialog[open]')
  await d.getByLabel('Name', { exact: true }).fill('renamed in a dialog')
  return d
}
const saveIn = (d) => d.getByRole('button', { name: 'Save the name, types and working contexts' })
const movedOn = async (d) => (await d.locator('p[role=status]').innerText()).startsWith('This was opened from an earlier report') && (await saveIn(d).isDisabled())
let dialog = await naming()
check(await saveIn(dialog).isEnabled(), 'a dialog opened from a live view can act')
// the report first: the live answer overtakes the withdrawal on the socket.
frame({ state_changed: true })
await answer(report(on(6), on(3)))
await history(read(121, 120, []))
check(await soon(liveNow), 'a live report of a newer generation, ahead of its frames, is live')
check(await soon(() => movedOn(dialog)), 'and the dialog opened before it cannot act')
await s.keyboard.press('Escape')
withdrawn(E, 6)
event(ev(121, 'user', 'from before'), 5)
await settled()
check((await liveNow()) && (await stillSays(['go', 'A0'])), 'the withdrawal behind it displaces nothing, and a frame from before it is ignored')
await answer(report(on(6), on(3)))
// a read asked before a withdrawal and answered after.
frame({ state_changed: true })
const overtaken = await next(script.states)
withdrawn(F, 4)
check(await soon(async () => (await waitingOn()).length === 1 && (await projectRow(s, 'twentytwo').locator('.mark-stale').count()) === 1), 'the other machine withdrawn while a read is out')
await overtaken.fulfill({ json: report(on(6), on(3)) })
await settled()
check((await waitingOn()).every((w) => w.includes('fortyfive')), 'the older answer cannot bring its requests back')
await answer(report(on(6), off(4)))
frame({ state_changed: true })
await answer(report(on(6), on(4)))
check(await soon(async () => (await waitingOn()).length === 2), 'its live report at that generation does')

// event 124 live, before the read after 120 that also holds it.
dialog = await naming()
check(await saveIn(dialog).isEnabled(), 'a dialog opened again, from the live view, can act')
event(ev(124, 'assistant', 'A124'), 7)
check(await says(['go', 'A0', 'A124']), 'an event of a new generation shows as it comes')
check(await soon(async () => (await held(s).innerText()) === "Waiting for fortyfive's next report. What is shown is last known."), 'and commands wait for the report that matches it, saying nothing of a link it has not reported')
check(await saveIn(dialog).isDisabled(), 'the frame first: the open dialog waits')
frame({ state_changed: true })
await answer(report(on(7), on(4)))
check(await soon(() => movedOn(dialog)), 'and once the report comes, it cannot act')
await s.keyboard.press('Escape')
const gap = await next(script.histories)
check(gap.request().url().includes('since=120') && (await held(s).innerText()) === 'Catching up with fortyfive.', 'live again, the page reads on from 120, and says it is catching up until that lands')
await gap.fulfill({ json: read(121, 124, [ev(121, 'user', 'and then'), ev(122, 'tool_use', 'ls', { tool: 'Bash', tool_use_id: 'u' }), ev(123, 'tool_result', 'x', { tool_use_id: 'u' }), ev(124, 'assistant', 'A124')]) })
check((await says(['go', 'A0', 'and then', 'A124'])) && (await soon(liveNow)), 'the gap filled, 124 shows once')
event(ev(125, 'turn_end'), 7)

// a reply cut by a new stream: the new generation's first frame is its tail.
words1('first words', 7)
check(await says(['go', 'A0', 'and then', 'A124', 'first words']), 'a reply streams')
words1(' lost tail', 8)
check(await says(['go', 'A0', 'and then', 'A124']), 'a new generation’s first frame takes the words away, and is not shown')
frame({ state_changed: true })
await answer(report(on(8), on(4)))
await history(read(126, 127, [ev(126, 'assistant', 'A whole'), ev(127, 'turn_end')]))
check(await says(['go', 'A0', 'and then', 'A124', 'A whole']), 'the reply comes whole from the history, once')
words1('tail of B', 8)
check(await stillSays(['go', 'A0', 'and then', 'A124', 'A whole']), 'and the turn end in the history starts no streaming')
event(ev(127, 'turn_end'), 8)
words1('B starts', 8)
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts']), 'the same turn end, live, does')
event(ev(128, 'assistant', 'B starts and ends'), 8)
event(ev(129, 'turn_end'), 8)
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts and ends']), 'and the recorded reply takes its place')

// the other order: history held, with a reply that ends before the next.
words1('C', 9)
frame({ state_changed: true })
await answer(report(on(9), on(4)))
const heldRead = await next(script.histories)
event(ev(131, 'turn_end'), 9)
words1('D begins', 9)
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts and ends', 'D begins']), 'a reply begins while a history read is out')
await heldRead.fulfill({ json: read(130, 131, [ev(130, 'assistant', 'C whole'), ev(131, 'turn_end')]) })
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts and ends', 'C whole', 'D begins']), 'the earlier reply the read brings does not end it')
words1(' and goes on', 9)
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts and ends', 'C whole', 'D begins and goes on']), 'it goes on')
event(ev(132, 'assistant', 'D begins and goes on.'), 9)
event(ev(133, 'turn_end'), 9)
check(await says(['go', 'A0', 'and then', 'A124', 'A whole', 'B starts and ends', 'C whole', 'D begins and goes on.']), 'and is replaced once')

// native rows hidden are no hole; an ordinary failed read is tried again; a
// log shorter than the page's is opened afresh.
event(ev(134, 'native', 'hidden'), 9)
event(ev(135, 'user', 'after it'), 9)
await settled()
words1('x', 10)
frame({ state_changed: true })
await answer(report(on(10), on(4)))
const after = await next(script.histories)
check(after.request().url().includes('since=135'), 'a hidden native event leaves no gap')
await after.fulfill({ status: 502, json: { code: 'environment_not_live', message: 'the machine did not answer' } })
check(await soon(() => s.locator('.loading').getByText('the machine did not answer').isVisible()), 'a read that fails says so')
await history(read(136, 135, []))
check((await soon(liveNow)) && (await s.locator('.loading').count()) === 0, 'and is tried again')
words1('y', 11)
frame({ state_changed: true })
await answer(report(on(11), on(4)))
await history(read(136, 20, []))
const afresh = await next(script.histories)
check(afresh.request().url().includes('turns=10') && (await says([])), 'a log shorter than what was shown clears it')
await afresh.fulfill({ json: read(15, 20, [ev(15, 'user', 'restored'), ev(16, 'assistant', 'R'), ev(17, 'turn_end')], { turns: 4, events: 14 }) })
check((await says(['restored', 'R'])) && (await s.getByText('4 earlier turns').isVisible()) && (await soon(liveNow)), 'and is opened afresh, saying what lies before')

// a machine withdrawn by a failed state read keeps its stream, and its frames
// go on coming at the generation of the withdrawal.
withdrawn(E, 12)
event(ev(21, 'turn_end'), 12)
words1('under way', 12)
check(await stillSays(['restored', 'R']), 'nothing streams on a machine that is last known, though a turn ends there')
await answer(report(on(12), on(4)))
await history(read(22, 21, []))
must(await soon(liveNow), 'it is live again on the same stream')
words1(' and on', 12)
check(await stillSays(['restored', 'R']), 'nor does the rest of that reply')
event(ev(22, 'turn_end'), 12)
words1('the next one', 12)
check(await says(['restored', 'R', 'the next one']), 'the next turn’s does')

// left for its project's page, and its machine's link lost meanwhile.
const go = (hash) => s.evaluate((h) => (location.hash = h), hash)
await go(`#/p/${q('fortyfive', project.fortyfive)}`)
must(await soon(async () => (await s.locator('.events').count()) === 0), 'the conversation is left')
withdrawn(E, 13)
await answer(report(on(13), on(4)))
await go(`#/c/${X}`)
await history(read(23, 22, []))
check((await soon(liveNow)) && (await stillSays(['restored', 'R'])), 'a reply cut while its conversation was closed leaves no first words in it')

// a tool running as the link went, and the turn ended while it was away.
const active = (r) => ({ ...r, conversations: r.conversations.map((held) => (held.id === X ? { ...held, state: 'running', turn_active: true, turn_started_at: new Date().toISOString() } : held)) })
const running = () => s.locator('.events').getByLabel('Running').count()
const doing = () => s.locator('.activity').innerText()
event(ev(23, 'user', 'build it'), 13)
event(ev(24, 'tool_use', 'make', { tool: 'Bash', tool_use_id: 'v' }), 13)
frame({ state_changed: true })
await answer(active(report(on(13), on(4))))
check((await soon(async () => (await running()) === 1)) && (await doing()).includes('make'), 'a tool runs')
withdrawn(E, 14)
await answer(active(report(on(14), on(4))))
const lagging = await next(script.histories)
check((await soon(async () => /^Working/.test(await doing()))) && (await running()) === 0 && !(await doing()).includes('make'), 'live again with another turn under way, it is not said to run until the page has read on')
await lagging.fulfill({ json: read(25, 28, [ev(25, 'tool_result', 'x', { tool_use_id: 'v' }), ev(26, 'turn_end'), ev(27, 'user', 'and list it'), ev(28, 'tool_use', 'ls -l', { tool: 'Bash', tool_use_id: 'w' })]) })
check((await soon(async () => (await running()) === 1)) && (await doing()).includes('ls -l'), 'and then the one that does is')

// left while that tool runs, which finishes meanwhile: the page hears none of
// it, and the link is the same when the conversation is opened again.
await go(`#/p/${q('fortyfive', project.fortyfive)}`)
must(await soon(async () => (await s.locator('.events').count()) === 0), 'the conversation is left again')
event(ev(29, 'tool_result', 'x', { tool_use_id: 'w' }), 14)
event(ev(30, 'turn_end'), 14)
event(ev(31, 'user', 'and again'), 14)
event(ev(32, 'tool_use', 'pwd', { tool: 'Bash', tool_use_id: 'p' }), 14)
frame({ state_changed: true })
await answer(active(report(on(14), on(4))))
await go(`#/c/${X}`)
const reopened = await next(script.histories)
check(reopened.request().url().includes('since=28') && (await running()) === 0 && !(await doing()).includes('ls -l'), 'opened again, the tool that finished while it was closed is not said to run')
await reopened.fulfill({ json: read(29, 32, [ev(29, 'tool_result', 'x', { tool_use_id: 'w' }), ev(30, 'turn_end'), ev(31, 'user', 'and again'), ev(32, 'tool_use', 'pwd', { tool: 'Bash', tool_use_id: 'p' })]) })
check((await soon(async () => (await running()) === 1)) && (await doing()).includes('pwd'), 'until what it missed is read')

// the page's own socket lost while twentytwo goes offline: the read after it
// is the first the page hears of that, and the clocks stand at its report.
const asking = base.conversations.find((x) => x.id === q('twentytwo', c.ask))
must(asking?.pending.length > 0, 'twentytwo has a request waiting')
const raised = Math.min(...asking.pending.map((r) => Date.parse(r.at)))
if ((await projectRow(s, 'twentytwo').locator('.fold').getAttribute('aria-expanded')) !== 'true') await projectRow(s, 'twentytwo').locator('.fold').click()
const gone = script.socket
gone.close()
must(await soon(() => script.socket !== gone), 'the page connects again')
const away = report(on(14), off(5))
away.environments = away.environments.map((m) => (m.id === F ? { ...m, reported_at: new Date(raised + 30000).toISOString() } : m))
await answer(away)
await history(read(33, 32, []))
check(await soon(async () => (await nav(s).locator(`[data-conversation="${asking.id}"] .elapsed`).first().innerText()) === '30s'), 'a machine found offline after the page reconnects stands at its last report')

// the socket lost and central restarted, its generations starting again. the
// page takes a state only from its own connection, and from that one's run.
const lastKnown = async () => (await s.locator('.page-stale').count()) === 1
frame({ state_changed: true })
const askedBefore = await next(script.states)
const runBefore = report(on(20), on(20))
const was = script.socket
script.run = 'run-2'
was.close()
must(await soon(() => script.socket !== was), 'the page connects to another run of central')
await askedBefore.fulfill({ json: report(off(20), off(20)) })
const second = await next(script.states)
await settled()
check(await lastKnown(), 'an answer asked for on the connection before does not make the page current')
await second.fulfill({ json: runBefore })
await settled()
check(await lastKnown(), 'nor one from the run before')
frame({ state_changed: true })
await answer(report(on(1), on(1)))
await history(read(33, 32, []))
check((await soon(liveNow)) && !(await lastKnown()), 'the new run’s is taken, though its generations are lower, and nothing of the two before it is')

// a launch dialog left open across a newer report asks for nothing again.
const modelAsks = []
const pathAsks = []
s.on('request', (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/models') && modelAsks.push(r.headers()['mega-generation']))
s.on('request', (r) => r.method() === 'POST' && new URL(r.url()).pathname.endsWith('/paths') && pathAsks.push(r.headers()['mega-generation']))
await s.evaluate((hash) => (window.location.hash = hash), `#/p/${q('fortyfive', project.fortyfive)}`)
await s.getByRole('button', { name: 'New conversation' }).click()
const launching = s.locator('dialog[open]')
await launching.waitFor()
check(await soon(() => modelAsks.length === 1), `a launch dialog asks for its model list once (${modelAsks.join(', ')})`)
withdrawn(E, 2)
await answer(report(on(2), on(1)))
check(await soon(async () => (await launching.locator('p[role=status]').innerText()).includes('This was opened from an earlier report')), 'a newer report leaves it opened from an earlier one')
await settled()
check(modelAsks.length === 1 && (await launching.locator('button[type=submit]').isDisabled()), `and it asks for nothing again, and cannot launch (${modelAsks.join(', ')})`)
await launching.locator('textarea').fill('look at @RE')
await s.evaluate(() => new Promise((r) => setTimeout(r, 400)))
check(pathAsks.length === 0, `nor does an @ typed in its prompt ask for paths (${pathAsks.join(', ')})`)
await s.keyboard.press('Escape')

await s.unrouteAll().catch(() => undefined)
await s.close()

for (const m of Object.values(machines)) await m.stop()
await under.stop()
proxy.close()
wire.close()
await t.done()
