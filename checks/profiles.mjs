// browser check: MCP profiles on a standalone page, against the fakes.
//
//   make checks SUITE=profiles
//
// the one choice in its three places, New conversation, a project's settings
// and a conversation's More menu, on a mega whose config holds profiles; and
// what each says once a profile is gone from the config, which takes a
// restart. the fakes name the servers they are given and start none: Claude's
// lists them as connected beside its own three, Codex's lists only its own
// three, and pi's replies with them to a `servers` prompt.
//
// the suites that configure no profile (dialogs, project, conversation, panel,
// side, switcher) are the check that nothing shows there. two machines'
// profiles are combined's, a view that moved on is commands', and a machine or
// a central built before profiles is upgrade's.
//
// README.md says what it checks. it saves shots/{launch,launch-narrow,
// launch-narrow-dark,settings,settings-narrow,settings-narrow-dark,running,
// missing-server,stopped,stopped-narrow,stopped-narrow-dark,pi,gone,gone-narrow,
// gone-narrow-dark,launch-gone,settings-gone}.png.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { reconnectable, suite } from './lib/mega.mjs'

const long = 'Everything for the winter residency, the archive and the live rig'
const profiles = {
  Development: ['terminus', 'mercurius'],
  [long]: ['a_server_with_a_rather_long_name', 'another_server_with_a_rather_long_name'],
  Studio: ['terminus', 'mercurius', 'baab', 'hive'],
}
const t = await suite('profiles', { mcp: { profiles, default: 'Development' } })
const { url, check, must, until, api, convOf, projectOf } = t

const P = await t.register('atlas', t.checkout('atlas'))
const page = await t.page()
// what the page asks of mega, with its bodies.
const sent = []
page.on('request', (r) => {
  if (r.method() !== 'GET') sent.push({ method: r.method(), path: new URL(r.url()).pathname, body: r.postData() ? r.postDataJSON() : null })
})
const of = (method, tail) => sent.filter((r) => r.method === method && r.path.endsWith(tail))
const goto = async (hash) => {
  await page.evaluate((h) => (location.hash = h), hash)
}
const open = async (id) => {
  await goto(`#/c/${id}`)
  await until('the conversation to open', async () => (await page.locator('.conversation-head h1').textContent().catch(() => '')) === (await convOf(id)).title)
}
const connected = () => page.locator('.side-foot .stream-connected').waitFor({ timeout: 30000 })
const dialog = page.locator('dialog[open]')
const closed = () => until('the dialog closed', async () => (await dialog.count()) === 0)
const field = (at) => at.locator('.profile-field select')
const says = (at) => at.locator('.profile-field p').innerText()
const options = (at) => field(at).locator('option').allTextContents()
const prompt = dialog.getByRole('textbox', { name: 'Opening prompt' })
const save = (at) => at.locator('.profile-form button[type=submit]')
const more = page.getByRole('button', { name: 'More', exact: true })
const mcpItem = page.getByRole('menuitem', { name: /MCP/ })
const box = page.getByLabel('Reply', { exact: true })
// names is the servers a harness reports, which mega lists by name.
const own = ['fixture', 'notes', 'broken']
const listed = (...servers) => [...servers, ...own].sort().join(' ')
const names = async (id) => ((await api('GET', `/api/conversations/${id}/mcp`)).body.servers ?? []).map((s) => s.name).sort().join(' ')
const lastSeq = async (id) => (await convOf(id)).last_seq
const release = async (id) => {
  await t.idle(id)
  await api('POST', `/api/conversations/${id}/release`)
  await until('released', async () => (await convOf(id)).state === 'none')
}
// openMCP opens the More menu's MCP dialog, and gives what its item said.
const openMCP = async () => {
  await more.click()
  const said = await mcpItem.getAttribute('aria-label')
  await mcpItem.click()
  await dialog.waitFor()
  return said
}
const within = (at) => at.evaluate((e) => e.scrollWidth <= e.clientWidth)
// narrow takes a picture at 360px in both palettes, and says whether what is
// open fits its width. what is on the page itself is seen beside the rail,
// since the panel leaves it no width there.
const narrow = async (name, what, { folded = false } = {}) => {
  if (folded) await page.keyboard.press('Control+Quote')
  await page.setViewportSize({ width: 360, height: 800 })
  if (folded) await what.scrollIntoViewIfNeeded()
  const fits = await within(what)
  await t.shot(page, `${name}-narrow`)
  await page.emulateMedia({ colorScheme: 'dark' })
  await t.shot(page, `${name}-narrow-dark`)
  await page.emulateMedia({ colorScheme: 'light' })
  await page.setViewportSize({ width: 1280, height: 900 })
  if (folded) await page.keyboard.press('Control+Quote')
  return fits
}

// ---- New conversation ----
await page.goto(`${url}/#/p/${P.id}`)
await connected()
const launchButton = page.locator('.project-actions').getByRole('button', { name: 'New conversation' })
await launchButton.click()
await dialog.waitFor()
check(JSON.stringify(await options(dialog)) === JSON.stringify(['No profile', 'Development', long, 'Studio']), `one field offers No profile and then the machine's profiles by name (${(await options(dialog)).join(' | ')})`)
check((await field(dialog).inputValue()) === 'Development' && (await says(dialog)) === 'Requests terminus and mercurius. The harness can also load its own servers.', `it starts at the machine's default, and says what that requests: "${await says(dialog)}"`)
check(await prompt.evaluate((e) => e === document.activeElement), 'the opening prompt has the focus')
const order = await dialog.locator('.model-row, .profile-field, .opening-prompt').evaluateAll((all) => all.map((e) => e.className))
check(order.join() === 'field-row model-row,profile-field,opening-prompt', 'the field is after the model and effort, before the prompt')
await field(dialog).selectOption('Studio')
check((await says(dialog)) === 'Requests terminus, mercurius, baab and hive. The harness can also load its own servers.', `Studio's additions are named before the launch: "${await says(dialog)}"`)
await t.shot(page, 'launch')
const harness = dialog.locator('.harness-row select').first()
const models = []
await page.route('**/api/projects/*/models?harness=codex', (r) => models.push(r))
await harness.selectOption('codex')
await until('the model list to be held', () => models.length === 1)
const during = await field(dialog).inputValue()
await models.shift().continue()
await until('the model list', async () => dialog.locator('.model-row select').first().isEnabled())
check(during === 'Studio' && (await field(dialog).inputValue()) === 'Studio', 'the choice stays while Codex is slow to list its models, and once it has')
await page.unroute('**/api/projects/*/models?harness=codex')
await harness.selectOption('pi')
await until('pi’s models', async () => dialog.locator('.model-row select').first().isEnabled())
const onPi = await field(dialog).inputValue()
await harness.selectOption('claude')
await until('claude’s models', async () => dialog.locator('.model-row select').first().isEnabled())
check(onPi === 'Studio' && (await field(dialog).inputValue()) === 'Studio', 'and across all three harnesses')
await field(dialog).selectOption(long)
check(await narrow('launch', dialog), 'at 360px a long name stays inside the dialog')
await field(dialog).selectOption('Studio')
// a preference changed in another tab is for the next dialog.
await api('PUT', `/api/projects/${P.id}/mcp-profile`, { mcp_profile: long })
await page.waitForTimeout(500)
check((await field(dialog).inputValue()) === 'Studio', 'a preference changed elsewhere leaves the open dialog alone')
await api('PUT', `/api/projects/${P.id}/mcp-profile`, { mcp_profile: '' })
const launchesAt = `/api/projects/${P.id}/conversations`
const launched = async (keys) => {
  const before = of('POST', launchesAt).length
  await keys()
  await until('the launch', async () => of('POST', launchesAt).length === before + 1 && /#\/c\//.test(page.url()) && (await dialog.count()) === 0)
  return { id: page.url().split('#/c/')[1], body: of('POST', launchesAt).at(-1).body }
}
await prompt.fill('echo\nthe studio is up')
const studio = await launched(() => page.keyboard.press('Control+Enter'))
check(studio.body.mcp_profile === 'Studio' && (await convOf(studio.id)).mcp_profile === 'Studio', 'launched from the keyboard, the conversation keeps Studio')
check((await projectOf(P.id)).mcp_profile === undefined, 'and the project’s preference is as it was')
await goto(`#/p/${P.id}`)
await launchButton.click()
await field(dialog).selectOption('')
check((await says(dialog)) === 'Requests no servers. The harness can still load its own.', `No profile can be chosen under a default: "${await says(dialog)}"`)
await prompt.fill('echo\nno additions')
const plain = await launched(() => dialog.getByRole('button', { name: 'Launch', exact: true }).click())
check(!('mcp_profile' in plain.body) && (await convOf(plain.id)).mcp_profile === undefined, 'it is launched with none, in the request a launch without profiles makes')

// ---- the project's settings ----
await goto(`#/p/${P.id}`)
const settings = page.locator('.disclosure.settings')
await settings.locator('summary').click()
check((await options(settings))[0] === 'Machine default (Development)' && (await field(settings).inputValue()) === '' && (await save(settings).isDisabled()), 'the settings follow the machine’s default, and name it')
const conversationsBefore = JSON.stringify((await t.readState()).conversations.map((c) => [c.id, c.mcp_profile]))
await field(settings).selectOption(long)
check(await narrow('settings', settings.locator('.profile-form'), { folded: true }), 'at 360px the settings hold a long name')
await field(settings).selectOption('Studio')
await settings.getByRole('button', { name: 'Cancel the change of MCP profile' }).click()
check((await field(settings).inputValue()) === '' && of('PUT', '/mcp-profile').length === 0, 'a change cancelled is not saved')
await field(settings).selectOption('Studio')
await page.route(`**/api/projects/${P.id}/mcp-profile`, (r) => r.fulfill({ status: 500, json: { code: 'internal', message: 'internal error' } }))
await save(settings).click()
await until('the error', async () => (await settings.locator('.profile-form .error').count()) === 1)
check((await field(settings).inputValue()) === 'Studio' && (await projectOf(P.id)).mcp_profile === undefined, 'a save that fails says so beside the field, and keeps the edit')
await page.unroute(`**/api/projects/${P.id}/mcp-profile`)
await save(settings).click()
await until('Studio saved', async () => (await projectOf(P.id)).mcp_profile === 'Studio' && (await settings.getByRole('button', { name: 'Cancel the change of MCP profile' }).count()) === 0 && (await field(settings).inputValue()) === 'Studio')
check((await settings.locator('.error').count()) === 0 && of('PUT', '/mcp-profile').at(-1).body.mcp_profile === 'Studio', 'saved, the field shows what mega holds')
check(JSON.stringify((await t.readState()).conversations.map((c) => [c.id, c.mcp_profile])) === conversationsBefore, 'and no conversation changed')
await t.shot(page, 'settings')
await launchButton.click()
check((await field(dialog).inputValue()) === 'Studio', 'the next New conversation starts at the preference')
await dialog.getByRole('button', { name: 'Cancel' }).click()
await closed()
// from the rail, once with another.
await page.keyboard.press('Control+Quote')
await page.locator('.rail-projects').getByRole('button', { name: /^atlas:/ }).click()
await page.locator('.ring-pop-out [role="dialog"]').getByRole('button', { name: 'New conversation' }).click()
await dialog.waitFor()
check((await field(dialog).inputValue()) === 'Studio', 'and so does one opened from the rail')
await field(dialog).selectOption('Development')
await prompt.fill('echo\nworking on the code')
const development = await launched(() => dialog.getByRole('button', { name: 'Launch', exact: true }).click())
check((await convOf(development.id)).mcp_profile === 'Development' && (await projectOf(P.id)).mcp_profile === 'Studio', 'a one-off choice there is the conversation’s alone')
await page.keyboard.press('Control+Quote')
await goto(`#/p/${P.id}`)
await settings.locator('summary').click()
await field(settings).selectOption('')
await save(settings).click()
await until('the preference cleared', async () => (await projectOf(P.id)).mcp_profile === undefined && (await settings.getByRole('button', { name: 'Cancel the change of MCP profile' }).count()) === 0)
check((await field(settings).inputValue()) === '', 'saved as Machine default, the project follows the machine again')

// ---- More, while it runs: the request apart from the report ----
await t.idle(studio.id)
await t.idle(development.id)
const both = [await names(studio.id), await names(development.id)]
check(
  both[0] === listed(...profiles.Studio) && both[1] === listed(...profiles.Development),
  `two conversations run side by side in one checkout, each with its own (${both.join(' | ')})`,
)
await open(studio.id)
await until('the counts', async () => {
  await more.click()
  const ok = (await mcpItem.getAttribute('aria-label')) === '7 MCP servers, 1 needs sign-in, 1 failed'
  await page.keyboard.press('Escape')
  return ok
})
await openMCP()
await until('the report', async () => (await dialog.locator('.mcp-server').count()) === 7)
check((await field(dialog).isDisabled()) && (await field(dialog).inputValue()) === 'Studio' && (await save(dialog).count()) === 0 && (await dialog.locator('.profile-form').innerText()).includes('Release the conversation to change it.'), 'running, More names the profile, and says to release first')
check((await dialog.locator('.mcp-reported').innerText()) === 'Reported by Claude Code' && (await dialog.innerText()).includes('Reconnect, enable or disable servers in Claude Code itself.'), 'the servers Claude reports are under a heading of their own, which says where they are managed')
check((await dialog.locator('.profile-form .mcp-status').count()) === 0 && (await dialog.locator('.mcp-failed .mcp-name').innerText()) === 'broken', 'the request carries no connection mark, and a failed server that is Claude’s own is in the report alone')
await t.shot(page, 'running')
await dialog.getByRole('button', { name: 'Close' }).click()
await closed()
// a page that missed a release and a start on another profile, whose servers
// count the same: the list is read again.
const away = await t.page()
let reads = 0
away.on('request', (r) => {
  if (r.url().endsWith(`/api/conversations/${studio.id}/mcp`)) reads++
})
await away.goto(`${url}/#/c/${studio.id}`)
await away.getByRole('button', { name: 'More', exact: true }).click()
await away.getByRole('menuitem', { name: /MCP/ }).click()
await until('its report', async () => (await away.locator('dialog[open] .mcp-server').count()) === 7)
const before = reads
await away.route('**/api/state', async (r) => {
  const was = await r.fetch()
  const state = await was.json()
  await r.fulfill({ response: was, json: { ...state, conversations: state.conversations.map((c) => (c.id === studio.id ? { ...c, mcp_profile: 'Development' } : c)) } })
})
await api('PATCH', `/api/projects/${P.id}`, { starred: true })
await until('the other profile', async () => (await field(away.locator('dialog[open]')).inputValue()) === 'Development')
await until('a fresh read', async () => reads > before)
check(reads === before + 1, 'a report read under one profile is read again under another, though the counts are the same')
await away.close()
await api('PATCH', `/api/projects/${P.id}`, { starred: false })
const X = (await t.launch(P.id, 'codex', 'hello', { mcp_profile: 'Studio', name: 'codex studio' })).id
await t.idle(X)
await open(X)
await openMCP()
await until('codex’s report', async () => (await dialog.locator('.mcp-server').count()) === 3)
const reported = await dialog.locator('.mcp-name').allTextContents()
check((await says(dialog)).includes('baab') && !reported.includes('baab'), `a server requested and not reported is in the request and not in the list (${reported.join(', ')})`)
await t.shot(page, 'missing-server')
await dialog.getByRole('button', { name: 'Close' }).click()
await closed()

// ---- released, changed and come back to ----
await open(studio.id)
const native = (await convOf(studio.id)).native_id
await more.click()
await page.getByRole('menuitem', { name: 'Release' }).click()
check((await dialog.innerText()).includes('While it is stopped, More can change its MCP profile.'), 'Release says the profile can be changed then')
await dialog.getByRole('button', { name: 'Release', exact: true }).click()
await until('released', async () => (await convOf(studio.id)).state === 'none')
const at = await lastSeq(studio.id)
await until('the page to have it', async () => (await page.locator('.conversation-head .state').textContent()) === 'No runtime')
const said = await openMCP()
check(said === 'MCP profile: Studio' && (await field(dialog).isEnabled()) && (await dialog.locator('.profile-form').innerText()).includes('Used from the next start.') && (await dialog.locator('h2').textContent()) === 'MCP profile' && (await dialog.locator('.mcp-reported').count()) === 0, `released, the item names what the next start asks for ("${said}"), and it can be changed`)
await field(dialog).selectOption(long)
await t.shot(page, 'stopped')
check(await narrow('stopped', dialog), 'at 360px the dialog holds a long name')
await field(dialog).selectOption('Development')
await save(dialog).click()
await closed()
const changed = await convOf(studio.id)
check(changed.mcp_profile === 'Development' && changed.state === 'none' && changed.last_seq === at, 'Save closes the dialog, and nothing reached the harness: still stopped, its history as it was')
await until('Start', () => page.getByRole('button', { name: 'Start the runtime on this session, sending nothing' }).isEnabled())
await page.getByRole('button', { name: 'Start the runtime on this session, sending nothing' }).click()
await until('its servers', async () => (await convOf(studio.id)).state === 'running' && (await names(studio.id)).length > 0)
check((await names(studio.id)) === listed('terminus', 'mercurius') && (await convOf(studio.id)).native_id === native, `Start brings the same session back with Development (${await names(studio.id)})`)
await until('the page to see it running', async () => (await page.locator('.conversation-head .state').textContent()) !== 'No runtime')
await api('POST', `/api/conversations/${studio.id}/release`)
await until('released again', async () => (await convOf(studio.id)).state === 'none' && (await page.locator('.conversation-head .state').textContent()) === 'No runtime')
await openMCP()
await field(dialog).selectOption('')
await save(dialog).click()
await closed()
check((await convOf(studio.id)).mcp_profile === undefined, 'No profile can be chosen for it too')
await box.fill('echo\nback without additions')
await page.keyboard.press('Control+Enter')
await page.locator('.message.assistant').getByText('back without additions').waitFor()
await until('its servers', async () => (await names(studio.id)).length > 0)
check((await names(studio.id)) === listed() && (await convOf(studio.id)).native_id === native, 'a prompt brings it back, on the same session, with none')
// a runtime that starts under an open edit.
await release(studio.id)
await until('the page to have it', async () => (await page.locator('.conversation-head .state').textContent()) === 'No runtime')
await openMCP()
await field(dialog).selectOption('Studio')
const puts = of('PUT', '/mcp-profile').length
await api('POST', `/api/conversations/${studio.id}/start`)
await until('the field to wait', () => field(dialog).isDisabled())
check((await field(dialog).inputValue()) === '' && (await save(dialog).count()) === 0 && of('PUT', '/mcp-profile').length === puts, 'a runtime started elsewhere under an edit: the field shows what it was started with, and nothing can be saved')
await dialog.getByRole('button', { name: 'Close' }).click()
await closed()

// ---- pi, which reports no servers ----
const pi = (await t.launch(P.id, 'pi', 'servers', { mcp_profile: 'Studio', name: 'pi studio' })).id
await t.idle(pi)
await open(pi)
check((await page.locator('.message.assistant').first().innerText()).includes('baab') && (await page.locator('.harness-notice').innerText()).includes('pi asks for nothing unless an extension asks'), 'pi has Studio’s servers, and its notice still says how it asks')
const piSaid = await openMCP()
check(
  piSaid === 'MCP profile: Studio' && (await dialog.locator('h2').textContent()) === 'MCP profile' && (await field(dialog).isDisabled()) && (await dialog.innerText()).includes('pi does not tell mega whether its MCP servers connected.') && (await dialog.locator('.mcp-reported, .mcp-servers').count()) === 0 && (await page.locator('.more-mark').count()) === 0,
  `on pi, More has the request, and says pi reports none: no list, no count, no mark ("${piSaid}")`,
)
await t.shot(page, 'pi')
await dialog.getByRole('button', { name: 'Close' }).click()
await closed()
await release(pi)

// ---- a profile taken out of the config ----
await api('PUT', `/api/projects/${P.id}/mcp-profile`, { mcp_profile: 'Studio' })
await release(X)
await release(studio.id)
await release(development.id)
await release(plain.id)
const lost = (await t.launch(P.id, 'claude', 'echo\nbefore the loss', { mcp_profile: 'Studio', name: 'lost track' })).id
await release(lost)
const shelved = (await t.launch(P.id, 'claude', 'echo\nshelved', { mcp_profile: 'Studio', name: 'shelved' })).id
await release(shelved)
must((await api('PUT', `/api/conversations/${studio.id}/mcp-profile`, { mcp_profile: 'Studio' })).status === 200, 'the first conversation asks for Studio again')
await api('POST', `/api/conversations/${shelved}/archive`)
await open(studio.id)
await box.fill('echo\na draft from before')
await t.stop()
const registry = join(t.dir, 'data/registry.yaml')
const rows = readFileSync(registry, 'utf8').split(/(?=^[ \t]*- )/m)
writeFileSync(registry, rows.map((row) => (new RegExp(`^[ \t]+id: ['"]?${lost}['"]?$`, 'm').test(row) ? row.replace(/runtime: none/, 'runtime: unsupervised') : row)).join(''))
t.setMCP(null)
await t.start()
await connected()
const gone = page.locator('.profile-lost')
await gone.waitFor()
check((await gone.innerText()).includes('MCP profile, Studio, is no longer in the machine’s mega.yaml'.replace('’', "'")) && (await gone.innerText()).includes('No profile in More'), `with no profile left in the config, the conversation says its own is gone before anything is pressed: "${await gone.innerText()}"`)
check((await page.locator('.message.assistant').count()) > 0 && (await box.inputValue()) === 'echo\na draft from before', 'its history and the draft are there')
const held = 'Its MCP profile, Studio, is unavailable: choose another in More'
const startAt = page.locator('.control-bar .bar-start button')
check(await startAt.evaluateAll((all, held) => all.length === 2 && all.every((b) => b.disabled && b.title === held), held), 'Send and Start wait, and say why')
const asked = sent.length
await box.press('Control+Enter')
await more.click()
const startItem = page.getByRole('menuitem', { name: 'Start', exact: true })
check((await startItem.isDisabled()) && (await startItem.getAttribute('title')).includes(held) && sent.slice(asked).every((r) => !/\/(prompt|start)$/.test(r.path)), 'and so do Ctrl+Enter and the menu’s Start')
await page.keyboard.press('Escape')
await t.shot(page, 'gone')
check(await narrow('gone', page.locator('.panel-cluster'), { folded: true }), 'at 360px the notice stays inside its column')
const seqGone = await lastSeq(studio.id)
// a page that still thinks the profile is there: mega refuses, and it shows.
const older = await t.page()
await older.route('**/api/state', async (r) => {
  const was = await r.fetch()
  await r.fulfill({ response: was, json: { ...(await was.json()), mcp_profiles: [{ name: 'Studio', servers: profiles.Studio }] } })
})
await older.goto(`${url}/#/c/${studio.id}`)
await older.getByLabel('Reply', { exact: true }).fill('echo\nsent too soon')
await older.keyboard.press('Control+Enter')
await older.locator('.panel-cluster > .error').waitFor()
check((await older.locator('.panel-cluster > .error').innerText()).includes("the MCP profile 'Studio' is no longer in this machine's mega.yaml") && (await older.getByLabel('Reply', { exact: true }).inputValue()) === 'echo\nsent too soon', 'where mega finds it first, its refusal shows and the draft stays')
await older.close()
const refused = (await api('GET', `/api/conversations/${studio.id}/events?since=${seqGone}`)).body.events
check((await convOf(studio.id)).state === 'none' && !refused.some((e) => e.kind === 'user'), 'no runtime started, and no prompt went')
const goneSaid = await openMCP()
check(goneSaid === 'MCP profile: Studio (unavailable)' && (await options(dialog)).join() === 'No profile,Studio (unavailable)' && (await save(dialog).isDisabled()), `More keeps the name, marked, until another is chosen ("${goneSaid}")`)
await field(dialog).selectOption('')
await save(dialog).click()
await closed()
await until('the notice to go', async () => (await gone.count()) === 0)
check((await box.inputValue()) === 'echo\na draft from before', 'No profile saved, the notice goes and the draft is still there')
await box.press('Control+Enter')
await page.locator('.message.assistant').getByText('a draft from before').waitFor()
check((await convOf(studio.id)).native_id === native, 'and it is sent, on the same session')
await until('the turn to end', async () => !(await convOf(studio.id)).turn_active)
await more.click()
check(/^\d MCP servers/.test(await mcpItem.getAttribute('aria-label')), 'with nothing to choose or repair, the item is the servers alone')
await page.keyboard.press('Escape')

// unsupervised: Resume first, which only settles the uncertainty.
await open(lost)
const lostSaid = await openMCP()
check(lostSaid === 'MCP profile: Studio (unavailable)' && (await field(dialog).isDisabled()) && (await dialog.innerText()).includes('Resume the conversation before changing it.') && (await gone.count()) === 0, 'an unsupervised conversation shows its choice, and says to resume before changing it')
await dialog.getByRole('button', { name: 'Close' }).click()
await closed()
await more.click()
await page.getByRole('menuitem', { name: 'Resume' }).click()
await until('settled', async () => (await convOf(lost)).state === 'none')
await gone.waitFor()
check((await convOf(lost)).mcp_profile === 'Studio', 'resumed, it still asks for Studio, and says that is gone')

// archived: its choice waits with it.
await open(shelved)
await more.click()
check((await mcpItem.count()) === 0 && (await gone.count()) === 0, 'an archived conversation offers no change of profile')
await page.keyboard.press('Escape')
await page.locator('.archived-bar').getByRole('button', { name: 'Re-activate this conversation' }).click()
await gone.waitFor()
check((await convOf(shelved)).mcp_profile === 'Studio', 're-activated, its choice is as it was')

// the project's preference, gone too.
await goto(`#/p/${P.id}`)
await launchButton.click()
const launch = dialog.locator('.actions button')
await prompt.fill('echo\nafter the choice')
await until('the models', async () => dialog.locator('.model-row select').first().isEnabled())
check((await field(dialog).inputValue()) === 'Studio' && (await options(dialog)).join() === 'No profile,Studio (unavailable)' && (await launch.isDisabled()) && (await launch.getAttribute('aria-label')) === 'Choose an MCP profile first', 'a preference that is gone holds New conversation until one is chosen')
const tried = of('POST', launchesAt).length
await page.keyboard.press('Control+Enter')
await page.waitForTimeout(300)
check(of('POST', launchesAt).length === tried && (await dialog.count()) === 1, 'from the keyboard too')
await t.shot(page, 'launch-gone')
await field(dialog).selectOption('')
check((await field(dialog).count()) === 1 && (await launch.isEnabled()), 'No profile chosen, the field stays and Launch is live')
await launched(() => launch.click())
await goto(`#/p/${P.id}`)
await settings.locator('summary').click()
check((await field(settings).inputValue()) === 'Studio' && (await options(settings)).join() === 'Machine default (No profile),Studio (unavailable)', `the settings keep the name, marked (${(await options(settings)).join(' | ')})`)
await t.shot(page, 'settings-gone')
await field(settings).selectOption('')
await save(settings).click()
await until('the field to go', async () => (await field(settings).count()) === 0)
check((await projectOf(P.id)).mcp_profile === undefined, 'cleared, with nothing on offer, the settings are as without profiles')
await launchButton.click()
check((await field(dialog).count()) === 0, 'and so is New conversation')
await dialog.getByRole('button', { name: 'Cancel' }).click()
await closed()

// put back, with other members: the next start has what it is now.
await t.stop()
t.setMCP({ profiles: { Studio: ['terminus', 'baab'] } })
await t.start()
await connected()
await open(shelved)
await until('the notice gone', async () => (await gone.count()) === 0)
await page.getByRole('button', { name: 'Start the runtime on this session, sending nothing' }).click()
await until('its servers', async () => (await convOf(shelved)).state === 'running' && (await names(shelved)).length > 0)
check((await names(shelved)) === listed('terminus', 'baab'), `put back with other members, the next start has those (${await names(shelved)})`)

// ---- the MCP dialog left open while the page is away ----
// Studio trades one server for another, with the counts the same, and the
// page hears of nothing until the conversation is running again.
await t.idle(shelved)
const left = await t.page()
const stream = await reconnectable(left)
let reportReads = 0
left.on('request', (r) => {
  if (r.url().endsWith(`/api/conversations/${shelved}/mcp`)) reportReads++
})
await left.goto(`${url}/#/c/${shelved}`)
await left.locator('.side-foot .stream-connected').waitFor()
await left.getByRole('button', { name: 'More', exact: true }).click()
await left.getByRole('menuitem', { name: /MCP server/ }).click()
const kept = left.locator('dialog[open]')
const reportedThere = async () => (await kept.locator('.mcp-name').allTextContents()).sort().join(' ')
const lastKnown = kept.getByRole('status').filter({ hasText: 'Showing last known status.' })
await until('its report', async () => (await reportedThere()) === listed('terminus', 'baab'))
const counts = JSON.stringify((await convOf(shelved)).mcp)
await stream.hold()
await t.stop()
await lastKnown.waitFor()
check((await kept.locator('.mcp-server').count()) === 0 && (await kept.innerText()).includes('The servers are read again once the connection is back.'), 'with mega out of reach, the open MCP dialog drops the servers it had')
check((await field(kept).inputValue()) === 'Studio' && (await field(kept).isDisabled()), 'and keeps the profile, under its last-known notice')
t.setMCP({ profiles: { Studio: ['terminus', 'harp'] } })
await t.start()
await api('POST', `/api/conversations/${shelved}/start`)
await until('the same counts', async () => JSON.stringify((await convOf(shelved)).mcp) === counts)
await until('the page to be catching up', async () => stream.held() > 0, 30000)
const readsAway = reportReads
await stream.catchUp()
await until('the notice gone', async () => (await lastKnown.count()) === 0, 30000)
await until('a report', async () => (await kept.locator('.mcp-server').count()) > 0)
check((await reportedThere()) === listed('terminus', 'harp') && reportReads > readsAway && (await field(kept).inputValue()) === 'Studio', `caught up, the same dialog reads what runs now (${await reportedThere()})`)
await left.close()

await t.done()
