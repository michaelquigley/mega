// browser check: upgrading central or a machine first, each side keeping its
// data, the other left on the build it was on.
//
//   make checks SUITE=upgrade
//   MEGA_UPGRADE_FROM=/path/to/older/mega make checks SUITE=upgrade
//
// both runs start on the build MEGA_UPGRADE_FROM names, with a machine
// enrolled, and move one side to the suite's build. with nothing named, the
// suite's build is paired with itself: that tests the procedure, not two
// releases together. before a tag of a release that speaks a protocol an
// earlier release shipped, name the first release that spoke it (AGENTS.md).
//
// what it checks, in each direction:
// - central first: a reply under way when central stops is finished on the
//   machine while central is away, and once the new central is up, with a run
//   of its own, the tab shows it once;
//   its Environments page, opened afresh, says how long the link has been up,
//   and the machine's mega only where it reports that; and its state gives the
//   machine's MCP profiles only where the machine does;
// - environment first: the machine restarted on the new build with its data,
//   under the older central;
// - either way, the machine connecting again by itself, with the enrollment it
//   had; then a prompt from central that makes the fake ask, answered from
//   Needs you: the fake harness receives the prompt once and the answer once,
//   counted in its receipts file, the machine records each once, the request
//   leaves the list and the reply shows once;
// - no page errors and nothing fetched off loopback.
//
// it prints each build's version and digest, the protocol the two shared,
// and the result in each direction, for the day's journal.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { central, username } from './lib/central.mjs'
import { front } from './lib/front.mjs'
import { checkPort, requireScratchPort, suite, until } from './lib/mega.mjs'

const at = (n) => checkPort() + n
for (const n of [1, 2, 3]) await requireScratchPort(at(n))

const t = await suite('upgrade')
const { check, must, say } = t
const to = t.bin
const from = process.env.MEGA_UPGRADE_FROM || to
const build = (bin) => {
  const version = /^version:\s+(.*)$/m.exec(execFileSync(bin, ['version'], { env: { ...process.env, HOME: `${t.dir}/home` }, encoding: 'utf8' }))?.[1] ?? 'unknown'
  return `${version}, sha256 ${createHash('sha256').update(readFileSync(bin)).digest('hex').slice(0, 12)}`
}
const builds = { from: build(from), to: build(to) }
// what reaches the fake Claude: made empty, the fake adds each prompt and
// answer frame it receives.
const receipts = `${t.dir}/fakeshim/receipts.jsonl`
writeFileSync(receipts, '')
const received = () =>
  readFileSync(receipts, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line))
// the same build by its digest, whatever its path.
const paired = builds.from === builds.to

const soon = async (pred, ms = 15000) => {
  try {
    await until('a step', pred, ms)
    return true
  } catch {
    return false
  }
}
const password = 'a long upgrade password'
const results = []

// upgrade runs one direction from the start: a central and a machine on the
// older build, the machine enrolled and at work, then one side moved.
const upgrade = async (direction) => {
  const first = direction === 'central first'
  const under = central(t, { port: at(1), frontPort: at(2), bin: from, name: first ? 'central-first' : 'environment-first' })
  must(under.setPassword(password).status === 0, `${direction}: central has a login`)
  await under.start()
  const proxy = await front({ key: under.key, cert: under.cert, port: at(2), to: at(1) })
  const a = await t.page({ fixtureTLS: true })
  await a.goto(under.origin)
  await a.getByLabel('Username').fill(username)
  await a.getByLabel('Password').fill(password)
  await a.getByRole('button', { name: 'Sign in' }).click()
  must(await soon(() => a.getByText('No environments yet.').isVisible()), `${direction}: signed in`)
  const { csrf } = await (await a.context().request.get(`${under.origin}/api/session`)).json()
  const combined = async () => (await a.context().request.get(`${under.origin}/api/state`)).json()

  const name = first ? 'fortyfive' : 'twentytwo'
  const m = under.machine(name, at(3), { bin: from })
  const { token, id: env } = await (await a.context().request.post(`${under.origin}/api/environments`, { headers: { Origin: under.origin, 'Mega-CSRF': csrf }, data: { name } })).json()
  must(m.enroll(`mega enroll localhost:${at(1)}`, token).status === 0, `${direction}: ${name} enrolls on the older build`)
  await m.start()
  const standing = async () => (await combined()).environments.find((e) => e.id === env)
  const live = async () => (await standing())?.live === true
  must(await soon(live), `${direction}: ${name} is live`)
  const credential = m.credential()

  const post = async (path, body) => {
    const r = await fetch(`${m.url}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!r.ok) throw new Error(`${path}: ${r.status} ${await r.text()}`)
    return r.json()
  }
  const local = async (path) => (await fetch(`${m.url}${path}`)).json()
  const project = (await post('/api/projects', { name: 'mega', checkout: t.checkout(`mega-${name}`) })).id
  const id = (await post(`/api/projects/${project}/conversations`, { harness: 'claude', prompt: 'echo\nbefore the upgrade' })).id
  const events = async () => (await local(`/api/conversations/${id}/events`)).events
  // at rest is no turn under way. a machine's orderly stop releases its
  // agents, and the next prompt resumes this one.
  const rest = () => until('the turn to end', async () => ((c) => c && !c.turn_active && c.last_seq > 2)((await local('/api/state')).conversations.find((c) => c.id === id)))
  await rest()
  const replies = (text) => a.locator('.events .message.assistant', { hasText: text })
  const box = a.getByLabel('Reply', { exact: true })
  const open = async () => {
    await a.evaluate((hash) => (window.location.hash = hash), `#/c/${env}.${id}`)
    await a.locator('.conversation').waitFor()
  }
  await open()
  must(await soon(() => replies('before the upgrade').isVisible()), `${direction}: the conversation is open in central`)

  if (first) {
    // a reply streams when central stops, and ends while it is away.
    const words = 'the reply that finished while central was away'
    await box.fill(`stream 250 4\n${words}`)
    await a.keyboard.press('Control+Enter')
    must(await soon(() => a.locator('.message.streaming').isVisible()), `${direction}: a reply is streaming`)
    const run = (await combined()).run
    await under.stop()
    await rest()
    check((await events()).filter((e) => e.kind === 'assistant' && e.text === words).length === 1, `${direction}: the reply ends on ${name} while central is away`)
    await under.start(to)
    check(await soon(live, 30000), `${direction}: the new central is up, and ${name} connects again by itself`)
    check((await combined()).run !== run, `${direction}: with a run of its own`)
    check(await soon(async () => (await replies(words).count()) === 1), `${direction}: the tab shows the reply it missed`)
    await a.waitForTimeout(500)
    check((await replies(words).count()) === 1, `${direction}: once`)
  } else {
    await m.stop()
    await m.start(to)
    check(await soon(live, 30000), `${direction}: ${name}, on the new build with its data, connects again by itself to the older central`)
    check(await soon(() => replies('before the upgrade').isVisible()), `${direction}: its conversation is as it was`)
  }
  check(m.credential() === credential && (await standing()).id === env && (await combined()).environments.length === 1, `${direction}: with the enrollment it had`)

  // a request asked through central and answered from Needs you.
  await rest()
  await until('the tab to be live', async () => (await a.locator('.stale-bar').count()) === 0 && (await a.locator('.panel-cluster .waits').count()) === 0)
  const before = received().length
  await box.fill('ask')
  await a.keyboard.press('Control+Enter')
  const waiting = a.locator('nav.sidebar .needs-you .tree-item.waiting')
  must(await soon(async () => (await waiting.count()) === 1), `${direction}: the request is in Needs you`)
  await a.evaluate(() => (window.location.hash = '#/environments'))
  await waiting.first().click()
  const docked = a.locator('.panel-cluster .docked section.request-card')
  must(await soon(() => docked.first().isVisible()), `${direction}: Needs you opens it`)
  const pending = (await local('/api/state')).conversations.find((c) => c.id === id)?.pending ?? []
  must(pending.length === 1 && pending[0].kind === 'permission' && pending[0].payload.input?.command === 'echo fake', `${direction}: what is pending is the fake's own Bash call`)
  await docked.first().getByRole('button', { name: 'Allow', exact: true }).click()
  check(await soon(async () => (await replies('Answered: allow').count()) === 1 && (await waiting.count()) === 0 && (await docked.count()) === 0), `${direction}: answered, the request leaves the list and the reply shows`)
  await rest()
  const after = await events()
  const got = received().slice(before)
  check(
    got.length === 2 && got[0].type === 'prompt' && got[0].text === 'ask' && got[1].type === 'answer' && got[1].decision === 'allow',
    `${direction}: the harness received the prompt once and the answer once (${got.map((f) => f.type).join(', ')})`,
  )
  check(after.filter((e) => e.kind === 'user' && e.text === 'ask').length === 1 && after.filter((e) => e.kind === 'assistant' && e.text === 'Answered: allow').length === 1, `${direction}: the machine recorded the prompt once and the reply to the answer once`)
  check((await replies('Answered: allow').count()) === 1, `${direction}: the reply shows once`)

  if (first) {
    // the new central measures the link to a machine of any age. a mega's own
    // uptime is there only where the machine reports one.
    await a.goto(`${under.origin}/#/environments`)
    await a.reload()
    const uptimes = async () => (await a.locator('.machine .uptime').allInnerTexts()).map((text) => text.trim())
    check(await soon(async () => (await uptimes()).some((text) => /^link up \d/.test(text))), `${direction}: its page says how long ${name}’s link has been up (${(await uptimes()).join(', ')})`)
    const reports = (await local('/api/state')).uptime_millis !== undefined
    check((await uptimes()).some((text) => /^mega up \d/.test(text)) === reports, `${direction}: and how long its mega has, ${reports ? 'which it reports' : 'only once it reports it, which the older build does not'}`)
    const offers = (await local('/api/state')).mcp_profiles
    check(JSON.stringify((await standing()).mcp_profiles) === JSON.stringify(offers), `${direction}: and its state ${offers ? 'has the MCP profiles the machine offers' : 'has no MCP profiles for a machine that says nothing of them'}`)
  }

  const protocol = (await combined()).protocol
  results.push(`${direction}: ${builds.from} to ${builds.to}, protocol ${protocol}`)
  await a.close()
  proxy.close()
  await m.stop()
  await under.stop()
}

await upgrade('central first')
await upgrade('environment first')
say(`from: ${builds.from}`)
say(`to:   ${builds.to}`)
for (const r of results) say(r)
say(paired ? 'the build was paired with itself: this tests the procedure, not two releases together. across releases it is pending until a second release speaks the protocol' : 'two different builds, as above: it says something of two releases only when both are releases')
await t.done()
