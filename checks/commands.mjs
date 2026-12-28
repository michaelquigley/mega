// browser check: commands from central's page to the machine that owns
// them, and from a standalone page, against the fakes.
//
//   make checks SUITE=commands
//
// central, its front end and the two machines are lib/central.mjs's and
// lib/front.mjs's, as in combined. each machine has a project of the same
// name in the one folder. twentytwo's link to central goes through a relay
// that can be cut, which is the one way here to move a machine to a newer
// generation with its work still running.
//
// the page's own requests are watched as they leave it, and a reply is held,
// lost or replaced in the page's routing, where a step needs the moment it
// comes. each command's arrival is counted on the machine.
//
// README.md says what it checks. it saves shots/{uncertain,moved-on}.png.
import { central, username } from './lib/central.mjs'
import { front, relay } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3, 4]) await requireScratchPort(at(n))

const t = await suite('commands')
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

// the operator's tab, and every request it makes, with the view it carries.
const a = await t.page({ fixtureTLS: true })
const sent = []
a.on('request', (r) => {
  const u = new URL(r.url())
  sent.push({ method: r.method(), path: u.pathname, view: r.headers()['mega-generation'] })
})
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

const machines = {
  fortyfive: under.machine('fortyfive', at(3), { mcp: { profiles: { Studio: ['baab'] } } }),
  twentytwo: under.machine('twentytwo', at(4), { types: ['survey'], mcp: { profiles: { Studio: ['baab', 'hive'], Development: ['terminus'] } } }),
}
const local = async (name, method, path, body) => {
  const r = await fetch(`${machines[name].url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${path} on ${name}: ${r.status} ${text}`)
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
  project[name] = (await local(name, 'POST', '/api/projects', { name: 'shared', checkout: shared })).id
}
const standing = async (name) => {
  const c = await combined()
  const e = c.environments.find((x) => x.name === name)
  return { live: e?.live === true, view: `${c.run}.${e?.generation}`, generation: e?.generation }
}
must(await soon(async () => (await standing('fortyfive')).live && (await standing('twentytwo')).live), 'both machines are live')
for (const e of (await combined()).environments) env[e.name] = e.id
const q = (name, id) => `${env[name]}.${id}`
const conv = async (name, id) => (await local(name, 'GET', '/api/state')).conversations.find((c) => c.id === id)
const rest = (name, id) => until(`${id} to rest`, async () => ((c) => c.state === 'running' && !c.turn_active && c.last_seq > 2)(await conv(name, id)))
const launch = async (name, prompt, extra = {}) => (await local(name, 'POST', `/api/projects/${project[name]}/conversations`, { harness: 'claude', prompt, ...extra })).id
// prompts is how many times the machine recorded a prompt of this text.
const prompts = async (name, id, text) => ((await local(name, 'GET', `/api/conversations/${id}/events?turns=200`)).events ?? []).filter((e) => e.kind === 'user' && e.text === text).length
// a session to adopt on twentytwo: one launched, left and let go.
const kept = await launch('twentytwo', 'echo\na session left for adopting')
await rest('twentytwo', kept)
await local('twentytwo', 'POST', `/api/conversations/${kept}/release`)
await until('it to stop', async () => (await conv('twentytwo', kept)).state === 'none')
await local('twentytwo', 'DELETE', `/api/conversations/${kept}`)
const c = {}
c.talk = await launch('fortyfive', 'echo\nready on fortyfive')
c.chat = await launch('twentytwo', 'echo\nready on twentytwo')
c.held = await launch('twentytwo', 'hold')
c.asked = await launch('twentytwo', 'ask')
await rest('fortyfive', c.talk)
await rest('twentytwo', c.chat)
await until('the request to wait', async () => (await conv('twentytwo', c.asked)).pending.length === 1)

const openAt = async (name, id) => {
  await a.evaluate((hash) => (window.location.hash = hash), `#/c/${q(name, id)}`)
  await a.locator('.conversation').waitFor()
}
const box = a.getByLabel('Reply', { exact: true })
const sendButton = a.locator('.control-bar button[type=submit]')
const warning = a.locator('.delivery-warning')
const failure = a.locator('.panel-cluster > p.error')
const of = (method, tail) => sent.filter((r) => r.method === method && r.path.endsWith(tail))
// route is a glob for one path, which unroute takes off by its value.
const route = (path) => `**${path}`
const live = (name) => soon(async () => (await standing(name)).live, 60000)

// a command goes to the machine that owns it, and the other has nothing.
await openAt('fortyfive', c.talk)
must(await soon(() => sendButton.isVisible()), 'a conversation on a live machine opens with its controls')
check((await a.locator('.panel-cluster .waits').count()) === 0, 'and nothing says its commands wait')
const before = { chat: (await conv('twentytwo', c.chat)).last_seq, asked: (await conv('twentytwo', c.asked)).last_seq }
await box.fill('echo\nfrom central')
await a.keyboard.press('Control+Enter')
check(await soon(() => a.locator('.message.assistant').getByText('from central').isVisible()), 'a prompt sent from central is answered in its conversation')
check((await box.inputValue()) === '' && (await prompts('fortyfive', c.talk, 'echo\nfrom central')) === 1, 'it reached its machine once, and the draft went')
const prompted = of('POST', `/api/conversations/${q('fortyfive', c.talk)}/prompt`)
check(prompted.length === 1 && prompted[0].view === (await standing('fortyfive')).view, `it carried the view of its machine (${prompted[0]?.view})`)
check((await conv('twentytwo', c.chat)).last_seq === before.chat && (await conv('twentytwo', c.asked)).last_seq === before.asked, 'the other machine had none of it')

// an answer lost after the prompt reached the machine: the draft stays, with
// a warning naming the machine, and the prompt is never sent again.
let reached = null
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), async (r) => {
  reached = await r.fetch()
  await r.abort('connectionreset')
})
await box.fill('echo\nlost on the way back')
await a.keyboard.press('Control+Enter')
check(await soon(() => warning.isVisible()), 'an answer lost on the way to the page leaves a warning')
const words = await warning.innerText()
check(words.includes('Not known whether fortyfive took this prompt') && words.includes('the connection to the page was lost') && (await failure.count()) === 0, `it names the machine and the link, and is no refusal (${words})`)
check(reached?.status() === 202 && (await box.inputValue()) === 'echo\nlost on the way back', 'the prompt had gone, and the draft is kept')
await t.shot(a, 'uncertain')
await openAt('twentytwo', c.chat)
check((await box.inputValue()) === '' && (await warning.count()) === 0, 'another conversation has neither')
await openAt('fortyfive', c.talk)
check((await box.inputValue()) === 'echo\nlost on the way back' && (await warning.isVisible()), 'back again, the draft and its warning are both there')
await a.waitForTimeout(2500)
check(of('POST', `/api/conversations/${q('fortyfive', c.talk)}/prompt`).length === 2 && (await prompts('fortyfive', c.talk, 'echo\nlost on the way back')) === 1, 'nothing sent it again: the machine has it once')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))

// the same, lost between the machine and central.
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), async (r) => {
  await r.fetch()
  await r.fulfill({ status: 502, json: { code: 'outcome_unknown', message: 'the answer from the machine was lost, so whether it was done is not known; check before asking again' } })
})
await box.fill('echo\nlost behind central')
await a.keyboard.press('Control+Enter')
check(await soon(async () => (await warning.innerText()).includes('its answer was lost on the way from fortyfive to central')), 'an answer central lost says so')
check((await prompts('fortyfive', c.talk, 'echo\nlost behind central')) === 1 && (await box.inputValue()) === 'echo\nlost behind central', 'that prompt reached the machine once, and the draft is kept')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))
await warning.getByRole('button', { name: 'Dismiss this warning' }).click()
check((await warning.count()) === 0 && (await box.inputValue()) === 'echo\nlost behind central', 'the warning is dismissed, and the draft stays')

// a refusal is the service's own answer: an error, and no warning.
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), (r) => r.fulfill({ status: 409, json: { code: 'conflict', message: 'the turn is busy' } }))
await box.press('Control+Enter')
check((await soon(async () => (await failure.innerText().catch(() => '')) === 'the turn is busy')) && (await warning.count()) === 0, 'a refusal shows as an error, with no warning')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))

// a harness's explicit refusal reaches the page as the machine's internal
// error, its history saying why; a prompt the harness neither took nor
// refused is prompt_unconfirmed, and is uncertain, with nothing of a link.
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), (r) => r.fulfill({ status: 500, json: { code: 'internal', message: 'internal error' } }))
await box.fill('echo\nrefused by the harness')
await box.press('Control+Enter')
check((await soon(async () => (await failure.innerText().catch(() => '')) === 'internal error')) && (await warning.count()) === 0 && (await box.inputValue()) === 'echo\nrefused by the harness', 'a refusal by the harness is an error, with no warning, and the draft kept')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))
let unconfirmedReached = null
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), async (r) => {
  unconfirmedReached = await r.fetch()
  await r.fulfill({ status: 502, json: { code: 'prompt_unconfirmed', message: 'the harness did not confirm the prompt: waiting for its reply timed out' } })
})
await box.fill('echo\nnever confirmed')
await box.press('Control+Enter')
check(await soon(() => warning.isVisible()), 'a prompt the harness never confirmed leaves a warning')
const unsure = await warning.innerText()
check(unsure.includes('Not known whether Claude Code took this prompt: fortyfive recorded it, and Claude Code has not confirmed it') && !/connection|lost/.test(unsure) && (await failure.count()) === 0, `it names the harness and the machine, says nothing of a link, and is no refusal (${unsure})`)
await a.waitForTimeout(2500)
check(unconfirmedReached?.status() === 202 && (await prompts('fortyfive', c.talk, 'echo\nnever confirmed')) === 1 && (await box.inputValue()) === 'echo\nnever confirmed', 'it reached the machine once, nothing sent it again, and the draft is kept')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))
await warning.getByRole('button', { name: 'Dismiss this warning' }).click()

// what is not mega's own answer is no answer: a success other than its 202,
// and an error without its code, each after the prompt reached the machine.
for (const [text, reply, what] of [
  ['echo\nanswered 200', { status: 200, json: {} }, 'a 200 in place of mega’s acceptance'],
  ['echo\nanswered by a gateway', { status: 502, json: { error: 'bad gateway' } }, 'an error without mega’s code'],
]) {
  await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), async (r) => {
    await r.fetch()
    await r.fulfill(reply)
  })
  await box.fill(text)
  await box.press('Control+Enter')
  check(await soon(async () => (await warning.innerText().catch(() => '')).includes('what came back was not its answer')), `${what} leaves the warning`)
  check((await box.inputValue()) === text && (await failure.count()) === 0 && (await prompts('fortyfive', c.talk, text)) === 1, `and keeps the draft, with no error, the prompt on the machine once`)
  await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))
  await warning.getByRole('button', { name: 'Dismiss this warning' }).click()
}
await box.fill('')

// a reply held: Send waits for it in its conversation, left and opened
// again, and its acceptance clears only a draft not edited since.
const holds = []
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`), (r) => holds.push(r))
await box.fill('echo\nheld one')
await a.keyboard.press('Control+Enter')
await until('the prompt to be held', () => holds.length === 1)
check(await sendButton.isDisabled(), 'Send waits while a prompt is on its way')
await openAt('twentytwo', c.chat)
await openAt('fortyfive', c.talk)
check((await sendButton.isDisabled()) && (await box.inputValue()) === 'echo\nheld one', 'and still waits, with the draft, after leaving and coming back')
await box.fill('echo\nheld one, and more')
await holds.shift().continue()
check(await soon(async () => !(await sendButton.isDisabled())), 'its answer lets Send go again')
check((await box.inputValue()) === 'echo\nheld one, and more' && (await warning.count()) === 0, 'the late acceptance leaves the newer edit alone')
await box.fill('echo\nheld two')
await a.keyboard.press('Control+Enter')
await until('the second prompt to be held', () => holds.length === 1)
await openAt('twentytwo', c.chat)
await holds.shift().continue()
await soon(async () => (await prompts('fortyfive', c.talk, 'echo\nheld two')) === 1)
await openAt('fortyfive', c.talk)
check(await soon(async () => (await box.inputValue()) === '' && (await sendButton.isDisabled())), 'accepted while another conversation was open, the draft it sent is gone')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/prompt`))
check((await prompts('fortyfive', c.talk, 'echo\nheld one')) === 1 && (await prompts('fortyfive', c.talk, 'echo\nheld two')) === 1, 'each held prompt reached the machine once')

// a read acknowledged on central whose answer is lost is not sent again for
// that output. new output is a new decision.
const reads = () => of('POST', `/api/conversations/${q('fortyfive', c.talk)}/read`)
await a.route(route(`/api/conversations/${q('fortyfive', c.talk)}/read`), (r) => r.abort('connectionreset'))
const readsBefore = reads().length
await local('fortyfive', 'POST', `/api/conversations/${c.talk}/prompt`, { text: 'echo\nnew output to read' })
check(await soon(() => a.locator('.message.assistant').getByText('new output to read').isVisible()), 'new output arrives in the open conversation')
await soon(() => reads().length > readsBefore)
await a.waitForTimeout(3000)
const lost = reads().length - readsBefore
check(lost >= 1 && new Set(reads().slice(readsBefore).map((r) => r.view)).size === 1, `its read was asked for (${lost} for what arrived), and a lost one is not tried again`)
const afterLost = reads().length
await a.waitForTimeout(2500)
check(reads().length === afterLost, 'nothing more is asked with no new output')
await a.unroute(route(`/api/conversations/${q('fortyfive', c.talk)}/read`))
await local('fortyfive', 'POST', `/api/conversations/${c.talk}/prompt`, { text: 'echo\nmore output to read' })
check(await soon(() => reads().length > afterLost), 'newer output is acknowledged afresh')

// across one break of twentytwo's link: an interrupt asked before it, held on
// its way to central, and a dialog opened before it.
await openAt('twentytwo', c.held)
must(await soon(() => a.getByRole('button', { name: 'Interrupt' }).isEnabled()), 'a turn in flight can be interrupted')
const was = await standing('twentytwo')
const modelsAsked = (name) => of('POST', `/api/projects/${q(name, project[name])}/models`)
const fortyfiveModels = modelsAsked('fortyfive').length
const interrupts = []
await a.route(route(`/api/conversations/${q('twentytwo', c.held)}/interrupt`), (r) => interrupts.push(r))
await a.getByRole('button', { name: 'Interrupt' }).click()
await until('the interrupt to be held', () => interrupts.length === 1)
await a.getByRole('button', { name: 'More' }).click()
await a.getByRole('menu').locator('button', { hasText: 'Name, types and contexts' }).click()
const dialog = a.locator('dialog[open]')
await dialog.getByLabel('Name', { exact: true }).fill('renamed from an old view')
const save = dialog.getByRole('button', { name: 'Save the name, types and working contexts' })
check(await save.isEnabled(), 'a dialog opened from a live view can save')
wire.lose()
check(await soon(async () => !(await standing('twentytwo')).live, 60000), 'twentytwo’s link is lost')
check(await soon(() => save.isDisabled()), 'the open dialog waits while its machine is out of reach')
const notice = await dialog.locator('p[role=status]').innerText()
check(notice.includes('Showing last known status.') && notice.includes('This was opened from an earlier report'), `and says both that what it shows is last known and that it was opened from an earlier report (${notice})`)
wire.restore()
must(await live('twentytwo'), 'and it comes back')
const now = await standing('twentytwo')
check(now.generation > was.generation, `at a newer generation (${was.generation} to ${now.generation})`)
check((await soon(async () => (await dialog.locator('p[role=status]').innerText()).startsWith('This was opened from an earlier report'))) && (await save.isDisabled()), 'the dialog opened before says so, and cannot save')
await t.shot(a, 'moved-on')
await dialog.getByLabel('Name', { exact: true }).press('Enter')
await a.keyboard.press('Escape')
check((await conv('twentytwo', c.held)).name !== 'renamed from an old view', 'nothing it holds reached the machine')
await interrupts.shift().continue()
check(await soon(async () => (await failure.innerText().catch(() => '')).includes('out of date')), 'the interrupt from before the break is refused as asked from an old view')
const heldNow = await conv('twentytwo', c.held)
check(heldNow.turn_active && heldNow.state === 'running', 'and the turn goes on: no interrupt reached the machine')
await a.unroute(route(`/api/conversations/${q('twentytwo', c.held)}/interrupt`))
check(await soon(() => modelsAsked('twentytwo').some((r) => r.view === now.view)), 'the open conversation asks its model list again, from the newer view')
check(modelsAsked('fortyfive').length === fortyfiveModels, 'and the other machine is asked for none')
await a.getByRole('button', { name: 'More' }).click()
await a.getByRole('menu').locator('button', { hasText: 'Name, types and contexts' }).click()
await dialog.getByLabel('Name', { exact: true }).fill('renamed from the new view')
await dialog.getByRole('button', { name: 'Save the name, types and working contexts' }).click()
check(await soon(async () => (await conv('twentytwo', c.held)).name === 'renamed from the new view'), 'opened again, it saves')
const renamed = of('PATCH', `/api/conversations/${q('twentytwo', c.held)}`)
check(renamed.length === 1 && renamed[0].view === now.view, 'once, from the newer view')
await a.getByRole('button', { name: 'Interrupt' }).click()
check(await soon(async () => !(await conv('twentytwo', c.held)).turn_active), 'an interrupt from the new view reaches the machine')

// the four reads that can run a checkout's activation are POSTs from the
// view of their own machine, never GETs.
const fortyfiveView = (await standing('fortyfive')).view
check(fortyfiveView !== now.view, `the two machines are at different views (${fortyfiveView}, ${now.view})`)
check(modelsAsked('fortyfive').length > 0 && modelsAsked('fortyfive').every((r) => r.view === fortyfiveView), 'fortyfive’s model list is asked from fortyfive’s view')
await openAt('twentytwo', c.chat)
await box.fill('look at @sha')
const pathsAsked = () => of('POST', `/api/projects/${q('twentytwo', project.twentytwo)}/paths`)
check(await soon(() => pathsAsked().length > 0), 'an @ asks for paths')
check(pathsAsked().every((r) => r.view === now.view), 'from twentytwo’s view')
await box.fill('')
await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await a.getByRole('button', { name: /Adopt a session/ }).click()
const adopt = a.locator('dialog[open].adopt-dialog')
await adopt.waitFor()
const discovered = () => of('POST', `/api/projects/${q('twentytwo', project.twentytwo)}/discover`)
check(await soon(() => discovered().length === 3), 'the adopt dialog looks for sessions for each harness')
await until('the session left', () => adopt.locator('label.session-row').first().isVisible())
await adopt.locator('label.session-row').first().click()
const looked = () => of('POST', `/api/projects/${q('twentytwo', project.twentytwo)}/look`)
check(await soon(() => looked().length === 1), 'and picking one looks at it')
check([...discovered(), ...looked()].every((r) => r.view === now.view), 'both from twentytwo’s view')
await a.keyboard.press('Escape')
check(sent.filter((r) => r.method === 'GET' && /\/api\/projects\/[^/]+\/(models|paths|discover|look)$/.test(r.path)).length === 0, 'none of the four was asked as a GET')

// the launch dialog offers the types of the project's own machine.
const offered = async (name) => {
  await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q(name, project[name])}`)
  await a.getByRole('button', { name: 'New conversation' }).click()
  const d = a.locator('dialog[open]')
  await d.waitFor()
  const types = await d.locator('.type-toggle').allInnerTexts()
  await a.keyboard.press('Escape')
  await d.waitFor({ state: 'detached' })
  return types.map((x) => x.trim().toLowerCase())
}
const typesOn = { twentytwo: await offered('twentytwo'), fortyfive: await offered('fortyfive') }
check(typesOn.twentytwo.some((x) => x.includes('survey')) && !typesOn.fortyfive.some((x) => x.includes('survey')), `a type only twentytwo names is offered on its project alone (${typesOn.twentytwo.join(', ')} | ${typesOn.fortyfive.join(', ')})`)

// MCP profiles, from central: each choice goes once, to the machine that owns
// it, from the view its control was opened in. across a break of twentytwo's
// link, an edit begun in the project's settings and a launch dialog opened
// over it keep what was chosen and send nothing.
const profilePuts = () => sent.filter((r) => r.method === 'PUT' && r.path.endsWith('/mcp-profile'))
const stopped = await launch('twentytwo', 'echo\nstopped to be changed', { mcp_profile: 'Development' })
await rest('twentytwo', stopped)
await local('twentytwo', 'POST', `/api/conversations/${stopped}/release`)
await until('it to stop', async () => (await conv('twentytwo', stopped)).state === 'none')
await openAt('twentytwo', stopped)
const openProfile = async () => {
  await until('the item', async () => {
    await a.getByRole('button', { name: 'More' }).click()
    if (await a.getByRole('menuitem', { name: 'MCP profile: Development' }).isEnabled().catch(() => false)) return true
    await a.keyboard.press('Escape')
    return false
  })
  await a.getByRole('menuitem', { name: 'MCP profile: Development' }).click()
  await dialog.waitFor()
}
const profileSelect = dialog.locator('.profile-field select')
const saveProfile = dialog.getByRole('button', { name: 'Save the MCP profile' })
await openProfile()
await profileSelect.selectOption('Studio')
const choicePath = route(`/api/conversations/${q('twentytwo', stopped)}/mcp-profile`)
await a.route(choicePath, (r) => r.fulfill({ status: 502, json: { code: 'outcome_unknown', message: 'the answer from the machine was lost, so whether it was done is not known; check before asking again' } }))
await saveProfile.click()
check(await soon(async () => (await dialog.locator('.error').innerText().catch(() => '')).includes('the answer from the machine was lost')), 'a change of profile whose answer is lost says so, in its dialog')
await a.waitForTimeout(1500)
check(profilePuts().length === 1 && (await profileSelect.inputValue()) === 'Studio', 'it is not sent again, and the choice stays')
await a.unroute(choicePath)
await saveProfile.click()
check((await soon(async () => (await conv('twentytwo', stopped)).mcp_profile === 'Studio')) && (await soon(async () => (await dialog.count()) === 0)), 'saved by a press of the operator’s, on twentytwo')
check(profilePuts().length === 2 && profilePuts()[1].view === (await standing('twentytwo')).view && (await conv('twentytwo', stopped)).state === 'none', 'from twentytwo’s view, starting nothing')

await a.evaluate((hash) => (window.location.hash = hash), `#/p/${q('twentytwo', project.twentytwo)}`)
await a.locator('.disclosure.settings summary').click()
const setting = a.locator('.settings .profile-form')
const saveSetting = setting.getByRole('button', { name: 'Save the MCP profile for new conversations' })
await setting.locator('select').selectOption('Studio')
check(await saveSetting.isEnabled(), 'an edit of the project’s preference is begun')
await a.locator('.project-actions').getByRole('button', { name: 'New conversation' }).click()
await dialog.waitFor()
await profileSelect.selectOption('Studio')
await dialog.getByRole('textbox', { name: 'Opening prompt' }).fill('echo\nfrom an old view')
const launchHere = dialog.locator('.actions button[type=submit]')
must(await soon(() => launchHere.isEnabled()), 'and a launch with Studio is ready')
wire.lose()
check(await soon(() => launchHere.isDisabled(), 60000), 'twentytwo’s link lost, the launch waits')
wire.restore()
must(await live('twentytwo'), 'and it comes back')
check((await soon(async () => (await dialog.locator('p[role=status]').innerText()).startsWith('This was opened from an earlier report'))) && (await launchHere.isDisabled()) && (await profileSelect.inputValue()) === 'Studio', 'the dialog still says Studio, and cannot launch')
await dialog.getByRole('textbox', { name: 'Opening prompt' }).press('Control+Enter')
await dialog.getByRole('button', { name: 'Cancel' }).click()
await dialog.waitFor({ state: 'detached' })
check((await setting.locator('select').inputValue()) === 'Studio' && (await saveSetting.isDisabled()) && (await setting.locator('.notice').innerText()).startsWith('This was opened from an earlier report'), 'nor can the edit in the settings, which is kept and says why')
check(profilePuts().length === 2 && of('POST', `/api/projects/${q('twentytwo', project.twentytwo)}/conversations`).length === 0, 'nothing was sent from either')
await setting.getByRole('button', { name: 'Cancel the change of MCP profile' }).click()
await setting.locator('select').selectOption('Studio')
await saveSetting.click()
const preferenceOn = async (name) => (await local(name, 'GET', '/api/state')).projects.find((p) => p.id === project[name]).mcp_profile
check((await soon(async () => (await preferenceOn('twentytwo')) === 'Studio')) && profilePuts().length === 3 && profilePuts()[2].view === (await standing('twentytwo')).view && (await preferenceOn('fortyfive')) === undefined, 'begun again it is saved once, on twentytwo alone, from the newer view')

// Archive from central's page on an idle running conversation: the machine
// that owns it releases the runtime and archives it in the one request, and
// the page goes to the project's own page on that machine.
c.shelved = await launch('twentytwo', 'echo\nready to archive')
await rest('twentytwo', c.shelved)
await openAt('twentytwo', c.shelved)
must(await soon(() => sendButton.isVisible()), 'an idle conversation on twentytwo is open')
const fortyfiveSeq = (await conv('fortyfive', c.talk)).last_seq
await a.getByRole('button', { name: 'More' }).click()
const archiveItem = a.getByRole('menuitem', { name: 'Archive', exact: true })
check(await soon(() => archiveItem.isEnabled()), 'its runtime running idle, Archive is enabled')
await archiveItem.click()
check(await soon(() => a.url().endsWith(`#/p/${q('twentytwo', project.twentytwo)}`)), 'archiving goes to the project’s page on twentytwo')
const shelvedThere = await conv('twentytwo', c.shelved)
check(typeof shelvedThere.archived_at === 'string' && shelvedThere.state === 'none', `on twentytwo it is archived with its runtime released (${shelvedThere.state})`)
const archivedAsked = of('POST', `/api/conversations/${q('twentytwo', c.shelved)}/archive`)
check(archivedAsked.length === 1 && archivedAsked[0].view === (await standing('twentytwo')).view && sent.filter((r) => r.path.endsWith(`/${q('twentytwo', c.shelved)}/release`)).length === 0, 'in one request from twentytwo’s view, and no Release')
check((await conv('fortyfive', c.talk)).last_seq === fortyfiveSeq, 'and fortyfive had none of it')

// an answer codex never confirmed, its card taken off by a state read before
// the machine's complete reply, harness_failed, came: the history says Codex
// did not confirm it, the conversation shows the machine's reason, and
// nothing says the reply was lost.
const lose = (await local('twentytwo', 'POST', `/api/projects/${project.twentytwo}/conversations`, { harness: 'codex', prompt: 'hello' })).id
await rest('twentytwo', lose)
await local('twentytwo', 'POST', `/api/conversations/${lose}/prompt`, { text: 'askq lose' })
await until('codex to ask', async () => (await conv('twentytwo', lose)).pending.length === 1)
await openAt('twentytwo', lose)
const asking = a.locator('.request-card')
must(await soon(() => asking.isVisible()), 'codex’s question is docked')
let owned = null
await a.route(route(`/api/conversations/${q('twentytwo', lose)}/answer`), async (r) => {
  owned = await r.fetch()
  await until('the card to go', async () => (await asking.count()) === 0)
  await r.fulfill({ response: owned })
})
await asking.getByLabel('Blue').check()
await asking.getByRole('button', { name: 'Answer', exact: true }).click()
check(await soon(() => a.locator('.events p.system', { hasText: 'Question: Codex did not confirm whether it received your answer' }).isVisible()), 'the question’s history says Codex did not confirm the answer')
const ownedBody = owned ? await owned.json() : null
check(owned?.status() === 502 && ownedBody?.code === 'harness_failed', `the machine’s reply came whole through central: ${owned?.status()} ${ownedBody?.code}`)
check(await soon(async () => (await failure.innerText().catch(() => '')).includes('did not confirm')), 'its reason shows in the conversation after its card has gone')
check(!(await failure.innerText()).includes('lost') && of('POST', `/api/conversations/${q('twentytwo', lose)}/answer`).length === 1, 'nothing says it was lost, and it was asked once')
await a.unroute(route(`/api/conversations/${q('twentytwo', lose)}/answer`))

// an answer whose card a state read has taken off before its reply came, and
// whose reply central lost: the failure shows in the conversation.
await openAt('twentytwo', c.asked)
const card = a.locator('.request-card')
must(await soon(() => card.locator('button[data-answer="allow"]').isEnabled()), 'a request waits for an answer')
await a.route(route(`/api/conversations/${q('twentytwo', c.asked)}/answer`), async (r) => {
  await r.fetch()
  await until('the card to go', async () => (await card.count()) === 0)
  await r.fulfill({ status: 502, json: { code: 'outcome_unknown', message: 'the answer from the machine was lost, so whether it was done is not known; check before asking again' } })
})
await card.locator('button[data-answer="allow"]').click()
check(await soon(async () => (await failure.innerText().catch(() => '')).includes('the answer from the machine was lost')), 'the lost reply shows in the conversation after its card has gone')
check((await conv('twentytwo', c.asked)).pending.length === 0 && of('POST', `/api/conversations/${q('twentytwo', c.asked)}/answer`).length === 1, 'the answer reached the machine, asked once')
await a.unroute(route(`/api/conversations/${q('twentytwo', c.asked)}/answer`))

// a draft across the page's own link: kept across a lost connection and a
// restart of central under the same sign-in; gone with a page whose sign-in
// was replaced, which starts fresh.
await openAt('fortyfive', c.talk)
await box.fill('a draft across the break')
await a.evaluate(() => (window.sameStill = true))
proxy.lose()
check(await soon(async () => (await a.locator('.page-stale').count()) === 1), 'the page’s link lost, what it shows is last known')
proxy.restore()
check((await soon(async () => (await a.locator('.page-stale').count()) === 0, 20000)) && (await box.inputValue()) === 'a draft across the break', 'back on the same sign-in, the draft is there')
await under.stop()
await under.start()
check((await soon(async () => (await standing('fortyfive')).live && (await a.locator('.page-stale').count()) === 0, 30000)) && (await a.evaluate(() => window.sameStill === true)) && (await box.inputValue()) === 'a draft across the break', 'and after central restarts, the same page has it still')
await a.context().request.post(`${origin}/api/session`, { headers: { Origin: origin }, data: { username, password } })
check(await soon(async () => !(await a.evaluate(() => window.sameStill === true).catch(() => true))), 'a sign-in replaced, the page starts fresh')
await until('the page to be live again', async () => (await standing('fortyfive')).live)
await openAt('fortyfive', c.talk)
check((await box.inputValue()) === '', 'and the conversation opened again has no draft')

// standalone: the same warning for a lost answer, and no view sent.
const P = await t.register('alone', t.checkout('alone'))
const alone = (await t.launch(P.id, 'claude', 'echo\nready alone')).id
await t.idle(alone)
const s = await t.page()
const standalone = []
s.on('request', (r) => standalone.push({ method: r.method(), path: new URL(r.url()).pathname, view: r.headers()['mega-generation'] }))
await s.goto(`${t.url}/#/c/${alone}`)
const sbox = s.getByLabel('Reply', { exact: true })
await sbox.waitFor()
await s.route(route(`/api/conversations/${alone}/prompt`), async (r) => {
  await r.fetch()
  await r.abort('connectionreset')
})
await sbox.fill('echo\nlost alone')
await s.keyboard.press('Control+Enter')
check(await soon(async () => (await s.locator('.delivery-warning').innerText().catch(() => '')).startsWith('Not known whether mega took this prompt: the connection to the page was lost')), 'a standalone page warns of a lost answer too, naming mega')
const promptsAlone = async (text) => ((await t.api('GET', `/api/conversations/${alone}/events?turns=50`)).body.events ?? []).filter((e) => e.kind === 'user' && e.text === text).length
check((await promptsAlone('echo\nlost alone')) === 1 && (await sbox.inputValue()) === 'echo\nlost alone', 'it reached mega once, and the draft is kept')
await s.unroute(route(`/api/conversations/${alone}/prompt`))
await s.locator('.delivery-warning').getByRole('button', { name: 'Dismiss this warning' }).click()
await s.route(route(`/api/conversations/${alone}/prompt`), async (r) => {
  await r.fetch()
  await r.fulfill({ status: 502, json: { code: 'prompt_unconfirmed', message: 'the harness did not confirm the prompt: waiting for its reply timed out' } })
})
await sbox.fill('echo\nunconfirmed alone')
await sbox.press('Control+Enter')
check(await soon(async () => (await s.locator('.delivery-warning').innerText().catch(() => '')).startsWith('Not known whether Claude Code took this prompt: mega recorded it, and Claude Code has not confirmed it')), 'a standalone page warns of an unconfirmed prompt, naming the harness')
await s.waitForTimeout(1500)
check((await promptsAlone('echo\nunconfirmed alone')) === 1 && (await sbox.inputValue()) === 'echo\nunconfirmed alone', 'it reached mega once, and the draft is kept')
await s.unroute(route(`/api/conversations/${alone}/prompt`))
await s.route(route(`/api/conversations/${alone}/prompt`), (r) => r.fulfill({ status: 500, json: { code: 'internal', message: 'internal error' } }))
await s.locator('.delivery-warning').getByRole('button', { name: 'Dismiss this warning' }).click()
await sbox.press('Control+Enter')
check((await soon(async () => (await s.locator('.panel-cluster > p.error').innerText().catch(() => '')) === 'internal error')) && (await s.locator('.delivery-warning').count()) === 0, 'and a refusal there is an error, with no warning')
await s.unroute(route(`/api/conversations/${alone}/prompt`))
check(standalone.every((r) => r.view === undefined) && standalone.some((r) => r.method === 'GET' && r.path.endsWith('/models')), 'nothing it sends names a view, and its model list is a GET')

for (const m of Object.values(machines)) await m.stop()
await under.stop()
proxy.close()
wire.close()
await t.done()
