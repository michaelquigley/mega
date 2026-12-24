// Browser check for the README. The regular suite saves the conversation.
// With RANGER_BIN, make readme-image also opens the project's real Ranger.
import { execFileSync } from 'node:child_process'
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { suite } from './lib/mega.mjs'
import { appendScene } from './lib/scene.mjs'

const ranger = process.env.RANGER_BIN
const t = await suite('readme', { ranger: Boolean(ranger), megaName: 'studio' })
const { check, until, api, convOf } = t
const title = 'Two seconds of pre-roll'
const root = t.checkout('nightjar', { git: true })

// The roadmap belongs to the scratch checkout. Ranger reads it through
// the same binary and embedded interface an operator uses.
if (ranger) {
  const bin = join(t.dir, 'ranger/bin')
  mkdirSync(bin, { recursive: true })
  symlinkSync(resolve(ranger), join(bin, 'ranger'))
  const future = join(root, 'docs/future')
  mkdirSync(join(future, '.ranger'), { recursive: true })
  writeFileSync(join(future, '.ranger/version.yaml'), 'version: 2\n')
  const cards = [
    ['inbox', 'Mark a take with the volume keys', 'controls'],
    ['inbox', 'Keep the screen dark at night', 'display'],
    ['inbox', 'Wind noise in the left channel', 'field test'],
    ['horizon', 'A map of listening spots', 'atlas, field notes'],
    ['horizon', 'Identify a call offline', 'research'],
    ['horizon', 'Pair two recorders', 'sync'],
    ['horizon', 'First light on the timeline', 'field notes'],
    ['pending', 'Split a take at the quietest point', 'audio'],
    ['pending', 'Export markers to REAPER', 'export'],
    ['pending', 'Calibration tones', 'audio, field test'],
    ['building', title, 'audio, recorder'],
    ['building', 'A spectrogram for each take', 'display'],
    ['evaluating', 'Mono on a stereo pair', 'recorder'],
    ['evaluating', 'Battery life on overnight runs', 'field test'],
  ]
  const slug = (name) => name.toLowerCase().replaceAll(' ', '-')
  writeFileSync(join(future, '.ranger/order.yaml'), cards.map(([, name]) => `- ${slug(name)}\n`).join(''))
  const preRoll = `While the mic is armed, keep the last two seconds of audio. When I press Record, write those frames first. If I just armed it, use whatever we have.

- [x] Use the same input as the level meter.
- [x] Check the frame order after the buffer wraps.
- [ ] Try it outside at dawn.

## Field test

Wait for the wren to finish a call *before* pressing Record. On playback, listen for the first note and for a click where the buffer meets the live input.`
  for (const [state, name, tags] of cards) {
    const dir = join(future, slug(name))
    mkdirSync(dir)
    const body = name === title ? preRoll : ''
    writeFileSync(join(dir, 'index.md'), `---\ntitle: ${name}\nstate: ${state}\ncreated: 2026-12-20\nsince: 2026-12-21\ntags: [${tags}]\n---\n\n${body}\n`)
  }
  const git = (...args) => execFileSync('git', ['-c', 'user.name=check', '-c', 'user.email=check@invalid', ...args], { cwd: root })
  git('add', 'docs/future')
  git('commit', '-qm', 'fixture')
}

const nightjar = await t.register('nightjar', root)
const conversation = (await t.launch(nightjar.id, 'claude', 'Look at the recorder.', { name: title, types: ['implementation'] })).id
await t.idle(conversation)
await api('POST', `/api/conversations/${conversation}/release`)
await until('recorder conversation released', async () => (await convOf(conversation)).state === 'none')
await t.stop()
appendScene(join(t.dir, 'data', 'conversations', conversation, 'events.jsonl'), [
  {
    prompt: 'by the time i hit Record, the wren’s gone quiet. can we keep the previous two seconds?',
    actions: [
      { tool: 'Read', title: 'Read recorder/input.go', result: 'meter.Push(frames)' },
    ],
    reply: 'The level meter already gets every frame while the mic is armed. We can keep the last two seconds in a ring buffer and write them to the file just ahead of the live audio.',
  },
  {
    prompt: 'let’s do it. if the mic’s only been armed for half a second, give me half a second. no padding.',
    actions: [
      { tool: 'Edit', title: 'Edit recorder/input.go', result: 'Updated recorder/input.go' },
      { tool: 'Bash', title: 'Bash go test ./recorder -run TestPreRoll', result: 'ok   nightjar/recorder   0.018s' },
    ],
    reply: `It writes only the frames we’ve captured. Here’s what made it into the file at **48 kHz**.

| Time armed | Audio kept | Frames |
| --- | --- | ---: |
| 0.5 s | 0 to 0.5 s | 24,000 |
| 2 s | 0 to 2 s | 96,000 |
| 5 s | 3 to 5 s | 96,000 |

All three tests passed, including the check for frame order after the buffer wraps.`,
  },
])
await t.start()

// Each project has its own mix of working, waiting, unread and idle agents.
const project = (name) => t.register(name, t.checkout(name, { git: true }))
const atlas = await project('atlas')
const beacon = await project('beacon')
const logbook = await project('logbook')
const paper = await project('paper')
const tide = await project('tide')
const work = (p, name) => t.launch(p.id, 'pi', 'hold', { name })
const ask = (p, name) => t.launch(p.id, 'claude', 'ask', { name })
const reply = async (p, name, read = false) => {
  const { id } = await t.launch(p.id, 'codex', 'hello', { name })
  await t.idle(id)
  if (read) await api('POST', `/api/conversations/${id}/read`, { seq: (await convOf(id)).last_seq })
}
await work(atlas, 'Offline tiles')
await reply(atlas, 'Trail names', true)
await ask(atlas, 'Map export')
await work(beacon, 'Sync clocks')
await reply(logbook, 'Import notes')
await reply(logbook, 'Search', true)
await work(nightjar, 'Spectrogram')
await reply(nightjar, 'Calibration', true)
await ask(paper, 'Contact sheets')
await work(paper, 'Print queue')
await reply(tide, 'Moonrise')
await work(tide, 'Tide tables')
await reply(tide, 'Harbor list', true)

// Reduced motion draws the working segments as dashes in a still picture.
const page = await t.page({ width: 920, height: 708, scale: 2, colorScheme: 'dark' })
await page.emulateMedia({ reducedMotion: 'reduce' })
await page.goto(`${t.url}/#/c/${conversation}`)
await page.locator('.events .message.assistant', { hasText: 'after the buffer wraps' }).waitFor()
await page.keyboard.press('Control+Quote')
const rail = page.locator('nav.rail')
await until('the conversation read and the rail up to date', async () => (await rail.locator('.rail-count').textContent()) === '4')
check((await rail.locator('.rail-mark').count()) === 6 && (await rail.locator('.rail-mark:has(.ring-working)').count()) === 5, 'six projects on the rail, five working')
check((await rail.locator('.ring-request').count()) === 2 && (await rail.locator('.ring-unread').count()) === 2, 'two approvals and two unread replies')
const dark = await page.evaluate(() => {
  const style = getComputedStyle(document.body)
  const average = (color) => color.match(/\d+/g).map(Number).reduce((a, b) => a + b) / 3
  return average(style.backgroundColor) < 64 && average(style.color) > 160
})
check(dark, 'the dark palette is drawn')
const settle = async () => {
  await page.mouse.move(1, 1)
  await page.evaluate(async () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    await document.fonts.ready
  })
}
await settle()
await page.locator('.main').evaluate((m) => { m.scrollTop = m.scrollHeight })
const first = await page.locator('.message.user', { hasText: 'wren' }).boundingBox()
check(first.y > 0 && first.y < 30, `the opening question is in full, ${Math.round(first.y)}px from the top`)
await t.shot(page, 'workspace')

if (ranger) {
  await page.setViewportSize({ width: 1572, height: 552 })
  await rail.locator('.rail-mark[aria-current="true"]').click()
  await page.getByRole('button', { name: 'Ranger', exact: true }).click()
  const pane = page.locator(`[data-ranger-pane="${nightjar.id}"]`)
  const card = pane.getByRole('link', { name: title })
  await card.waitFor()
  check(await pane.locator('.lane').filter({ hasText: 'building' }).getByRole('link', { name: title }).isVisible(), 'the same work is in Building on the project roadmap')
  await settle()
  await t.shot(page, 'ranger-board')
  await card.click()
  await page.setViewportSize({ width: 1060, height: 596 })
  await page.keyboard.press('Control+Quote')
  await pane.getByText('Try it outside at dawn.').waitFor()
  check((await pane.getByRole('checkbox', { checked: true }).count()) === 2 && (await page.locator('.needs-you .waiting').count()) === 4, 'two tasks checked on the open card and all four conversations in Needs you')
  await settle()
  await t.shot(page, 'ranger-item')
}
await t.done()
