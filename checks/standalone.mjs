// browser check: a machine going back to standalone after central. it is
// enrolled with data of its own, worked from central, revoked there, and
// started without its enrollment file; what it holds of its own is compared
// with what it held before it was enrolled.
//
//   make checks SUITE=standalone
//
// what it checks:
// - a machine with projects, a workspace, a star, two conversations and their
//   reading positions, enrolled while it is stopped and live at central;
// - one prompt sent from central to one conversation, the only action taken;
// - revoked at central, its own page still working, and started again without
//   its enrollment file, dialing nothing;
// - its projects, workspaces and stars exactly as before; the untouched
//   conversation's reading position and history as before, with only its
//   release at the machine's stops after it; and the worked one's history as
//   before, with only that prompt's turn after it;
// - its own page showing its projects and the worked conversation;
// - no page errors and nothing fetched off loopback.
import { rmSync } from 'node:fs'
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3]) await requireScratchPort(at(n))

const t = await suite('standalone')
const { check, must } = t
const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}

// a machine of its own first, never enrolled.
const under = central(t, { port: at(1), frontPort: at(2) })
const m = under.machine('fortyfive', at(3))
await m.start()
const call = async (method, path, body) => {
  const r = await fetch(`${m.url}${path}`, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  const text = await r.text()
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${text}`)
  return text ? JSON.parse(text) : null
}
const state = () => call('GET', '/api/state')
const events = async (id) => (await call('GET', `/api/conversations/${id}/events`)).events
const rest = (id) => until(`${id} to rest`, async () => ((c) => c && !c.turn_active && c.last_seq > 2)((await state()).conversations.find((c) => c.id === id)))
const alpha = (await call('POST', '/api/projects', { name: 'alpha', checkout: t.checkout('alpha') })).id
const beta = (await call('POST', '/api/projects', { name: 'beta', checkout: t.checkout('beta') })).id
const hq = await call('POST', '/api/workspaces', { name: 'hq' })
await call('PUT', `/api/workspaces/${hq.id}/projects/${alpha}`)
await call('PATCH', `/api/projects/${beta}`, { starred: true })
const worked = (await call('POST', `/api/projects/${alpha}/conversations`, { harness: 'claude', prompt: 'echo\nalpha before central' })).id
const kept = (await call('POST', `/api/projects/${beta}/conversations`, { harness: 'codex', prompt: 'limits 41' })).id
await rest(worked)
await rest(kept)
for (const id of [worked, kept]) await call('POST', `/api/conversations/${id}/read`, { seq: (await state()).conversations.find((c) => c.id === id).last_seq })

// what is compared: everything the machine holds of its own, a conversation by
// its identity, reading position and history.
const held = async () => {
  const s = await state()
  const conversations = {}
  for (const c of s.conversations) conversations[c.id] = { project: c.project_id, name: c.name, read_seq: c.read_seq, events: await events(c.id) }
  return {
    projects: JSON.stringify(s.projects.map(({ id, name, checkout, starred }) => ({ id, name, checkout, starred }))),
    workspaces: JSON.stringify(s.workspaces),
    conversations,
  }
}
const before = await held()
must(before.workspaces.includes(alpha) && before.projects.includes('"starred":true') && before.conversations[kept].read_seq > 0, 'the machine has projects, a workspace, a star and reading positions of its own')

// enrolled, and at work from central.
const password = 'a long standalone password'
must(under.setPassword(password).status === 0, 'central has a login')
await under.start()
const proxy = await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
const a = await t.page({ fixtureTLS: true })
await a.goto(under.origin)
await a.getByLabel('Username').fill(username)
await a.getByLabel('Password').fill(password)
await a.getByRole('button', { name: 'Sign in' }).click()
must(await soon(() => a.getByText('No environments yet.').isVisible()), 'signed in')
const { csrf } = await (await a.context().request.get(`${under.origin}/api/session`)).json()
const ask = (method, path, data) => a.context().request.fetch(`${under.origin}${path}`, { method, headers: { Origin: under.origin, 'Mega-CSRF': csrf }, data })
const { token, id: env } = await (await ask('POST', '/api/environments', { name: 'fortyfive' })).json()
await m.stop()
must(m.enroll(`mega enroll localhost:${at(1)}`, token).status === 0, 'enrolled while it is stopped')
await m.start()
const live = async () => (await (await ask('GET', '/api/state')).json()).environments.find((e) => e.id === env)?.live === true
must(await soon(live), 'and live at central once it starts')
await a.evaluate((hash) => (window.location.hash = hash), `#/c/${env}.${worked}`)
const replies = (page, text) => page.locator('.events .message.assistant', { hasText: text })
must(await soon(() => replies(a, 'alpha before central').isVisible()), 'central shows its conversation')
await rest(worked)
await a.getByLabel('Reply', { exact: true }).fill('echo\nfrom central')
await a.keyboard.press('Control+Enter')
check(await soon(async () => (await replies(a, 'from central').count()) === 1), 'a prompt from central is answered')
await rest(worked)

// revoked at central, then standalone with no enrollment file.
check((await ask('DELETE', `/api/environments/${env}`)).status() === 204, 'revoked at central')
check(await soon(async () => /refused|revoked/.test(m.log())), 'the machine hears it is refused')
check((await state()).projects.length === 2, 'its own page works on')
await m.stop()
rmSync(m.enrollment)
const lines = m.log().split('\n').length
await m.start()
await t.page().then(async (own) => {
  await own.goto(`${m.url}/#/c/${worked}`)
  check(await soon(() => replies(own, 'from central').isVisible()), 'started without it, its own page shows its conversations, the work from central included')
  check((await own.locator('nav.sidebar .project-row').count()) === 2, 'and both its projects')
  await own.close()
})
const since = m.log().split('\n').slice(lines - 1).join('\n')
check(!/central/i.test(since), 'and it dials nothing')

const after = await held()
check(after.projects === before.projects, 'its projects and stars are as they were')
check(after.workspaces === before.workspaces, 'its workspaces are as they were')
// the machine's own stops release its agents, which each conversation's
// history records: those are the only other events allowed.
const left = { was: before.conversations[kept], now: after.conversations[kept] }
check(
  left.now.read_seq === left.was.read_seq && JSON.stringify(left.now.events.slice(0, left.was.events.length)) === JSON.stringify(left.was.events) && left.now.events.slice(left.was.events.length).every((e) => e.kind === 'runtime'),
  'the conversation central left alone is as it was, its reading position and history, with only its release at the machine’s stops after it',
)
const was = before.conversations[worked]
const now = after.conversations[worked]
const added = now.events.slice(was.events.length)
check(JSON.stringify(now.events.slice(0, was.events.length)) === JSON.stringify(was.events), 'the worked conversation’s history is as it was up to central’s prompt')
check(
  added.filter((e) => e.kind === 'user').map((e) => e.text).join() === 'echo\nfrom central' && added.some((e) => e.kind === 'assistant' && e.text === 'from central') && now.read_seq >= was.read_seq,
  `and after it holds that prompt's turn alone, read on from where it was (${was.read_seq} to ${now.read_seq})`,
)
check(Object.keys(after.conversations).sort().join() === Object.keys(before.conversations).sort().join(), 'it has the same conversations')

proxy.close()
await m.stop()
await under.stop()
await t.done()
