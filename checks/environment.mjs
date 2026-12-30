// browser check: a project's environment on its page, against the fakes.
//
//   make checks SUITE=environment
//
// its two scratch checkouts are alpha, a git repository with a
// .mega/environment.yaml, and beta, with none. neither gets the helper's
// Claude-settings override, since this suite is about the file and no file;
// the scratch HOME keeps the operator's settings out instead. the activations
// it runs are the ones it writes and approves through the service, in its
// own scratch mega.
//
// what it checks: the environment's disclosure, closed, saying where it
// comes from and whether it is approved; the unapproved state and its
// refusal on New conversation and Adopt; approval; a launch whose header's
// session details show the environment's fingerprint and changed names; a
// changed file shown beside the approved
// version (from git), and not looked up by a page that saw the project
// suspended or lost mega until it is opened again; its refusal on Send and Start, and the runtime started
// in an older environment, marked on the control bar in view at the foot of a
// long conversation (the header keeping the fingerprint), then the refusal on
// the mark once released; approving again; the changed
// variables' values shown only on request; an approval recording the names
// its activation changes, a sourced file that adds one refused with the added
// name shown (never its value), and approving again taking the new names; the
// override (ignore the file, a changed file labelled as such under it, then
// use it again); a project with no file; no page errors and nothing fetched
// off 127.0.0.1.
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { reconnectable, suite } from './lib/mega.mjs'

const t = await suite('environment')
const { url, check, until, api, projectOf, convOf } = t
const alpha = t.checkout('alpha', { git: true })
const beta = t.checkout('beta')
const envFile = (body) => {
  mkdirSync(join(alpha, '.mega'), { recursive: true })
  writeFileSync(join(alpha, '.mega/environment.yaml'), body)
}
const git = (...args) =>
  execFileSync('git', args, { cwd: alpha, env: { ...process.env, GIT_AUTHOR_NAME: 'check', GIT_AUTHOR_EMAIL: 'check@localhost', GIT_COMMITTER_NAME: 'check', GIT_COMMITTER_EMAIL: 'check@localhost' } })
envFile('activate: export MEGA_MARKER=alpha-check-marker\n')
git('add', '.mega/environment.yaml')
git('commit', '-q', '-m', 'environment')

const A = await t.register('alpha', alpha, { override: false })
const B = await t.register('beta', beta, { override: false })
const page = await t.page()
const shot = (name) => t.shot(page, name)
const env = page.locator('section.environment')
// the environment is a disclosure on the project's page, closed when the
// page opens: the summary says where it comes from, and it opens to the
// section. closed, its summary says the file waits on approval.
const openEnv = async () => {
  const part = page.locator('details.environment-disclosure')
  await part.waitFor()
  if (!(await part.evaluate((d) => d.open))) await part.locator(':scope > summary').click()
  await env.waitFor()
}

// the unapproved state: shown, never run, and refused on the controls.
await page.goto(`${url}/#/p/${A.id}`)
await page.locator('details.environment-disclosure').waitFor()
check(
  !(await page.locator('details.environment-disclosure').evaluate((d) => d.open)) &&
    (await page.locator('.environment-disclosure .disclosure-summary').textContent()) === '.mega/environment.yaml · not approved',
  'closed, the environment says where it comes from and that it is not approved',
)
await openEnv()
await until('the unapproved notice', async () => (await env.textContent()).includes('not approved'))
check((await env.locator('pre.env-file').first().textContent()).includes('MEGA_MARKER=alpha-check-marker'), 'the unapproved file is shown with its content')
const refusal = (await projectOf(A.id)).environment.refusal.message
check(refusal.includes('.mega/environment.yaml') && refusal.includes('has not been approved'), `the refusal names the file: ${refusal}`)
const held = page.locator(`.section-actions button[aria-label="${refusal}"]`)
check((await held.count()) === 2 && (await held.nth(0).isDisabled()) && (await held.nth(1).isDisabled()), 'New conversation and Adopt carry the refusal as their reason, disabled')
check((await projectOf(A.id)).environment.resolved === undefined, 'nothing resolved an unapproved file')
await shot('unapproved')

// approval.
await env.getByRole('button', { name: 'Approve this version, so mega runs it' }).click()
await until('approved', async () => (await projectOf(A.id)).environment.status === 'ready')
await until('the page says approved', async () => (await env.textContent()).includes('approved'))
check((await page.locator('.section-actions button[aria-label="New conversation"]').isEnabled()), 'New conversation is enabled once approved')

// a launch: the header shows the environment by fingerprint and names. the
// conversation is long, so its foot is far from its header.
const conv = (await api('POST', `/api/projects/${A.id}/conversations`, { harness: 'claude', prompt: 'burst 40' })).body
await until('running', async () => {
  const c = await convOf(conv.id)
  return c.state === 'running' && !c.turn_active && c.environment
})
const started = (await convOf(conv.id)).environment
check(started.source === 'file' && started.changed.includes('MEGA_MARKER') && started.fingerprint.startsWith('sha256:'), `the runtime's environment: ${JSON.stringify(started)}`)
await page.goto(`${url}/#/c/${conv.id}`)
// read without opening the details, which would bring the header into view.
const facts = page.locator('.conversation-head .session-environment')
await facts.waitFor({ state: 'attached' })
check((await facts.textContent()).startsWith(started.fingerprint) && (await facts.textContent()).includes('MEGA_MARKER'), "the header's session details show the fingerprint and the changed names")
const envMark = page.locator('form.reply .control-bar .env-mark')
check((await envMark.count()) === 0, 'while nothing needs attention, the control bar shows nothing for the environment')
const resolved = (await projectOf(A.id)).environment.resolved
check(resolved.changed.includes('MEGA_MARKER') && !JSON.stringify(resolved).includes('alpha-check-marker'), 'the resolution on the state read carries names, not values')

// a changed file: both versions side by side, refused on Send and Start, and
// the running conversation marked on the control bar as started in an older
// environment, in view at the foot of the long conversation without
// scrolling, while the header keeps the fingerprint and names.
envFile('activate: |\n  export MEGA_MARKER=alpha-check-marker\n  export EXTRA=changed\n')
await until('changed', async () => (await projectOf(A.id)).environment.status === 'changed')
const changedRefusal = (await projectOf(A.id)).environment.refusal.message
const staleWords = 'started in an older environment: the project’s has changed since, and the next start picks it up'
await until('the bar marks the environment', async () => (await envMark.count()) === 1 && (await envMark.getAttribute('aria-label')) === staleWords)
const markBox = await envMark.boundingBox()
const headBox = await page.locator('.conversation-head').boundingBox()
const viewport = page.viewportSize()
check(markBox.y >= 0 && markBox.y + markBox.height <= viewport.height && headBox.y + headBox.height < 0, `at the foot of a long conversation, with the header scrolled away, the control bar marks the environment: "${await envMark.getAttribute('aria-label')}"`)
check(!(await facts.textContent()).includes('older environment') && (await facts.textContent()).includes(started.fingerprint), 'the header keeps the fingerprint and names, and no longer the warning')
const send = page.locator(`.panel-cluster button[aria-label="${changedRefusal}"]`)
check((await send.count()) >= 1, `Send carries the refusal: ${changedRefusal}`)
await shot('stale-bar')
await api('POST', `/api/conversations/${conv.id}/release`)
await until('released', async () => (await convOf(conv.id)).state === 'none')
await until('the mark carries the refusal', async () => (await envMark.getAttribute('aria-label')) === changedRefusal)
check(true, `released, the bar marks the environment with the refusal: "${changedRefusal}"`)
const start = page.locator(`.panel-cluster button[aria-label="${changedRefusal}"]`)
await until('Start shows the refusal', async () => (await start.count()) >= 2)
check(await start.last().isDisabled(), 'Start carries the refusal and is disabled')
// reached through Search, the project's page says the file changed and asks
// nothing of Git until the environment is opened.
let approvedReads = 0
page.on('request', (r) => {
  if (new URL(r.url()).pathname.endsWith('/environment/approved')) approvedReads++
})
await page.keyboard.press('Control+Shift+Space')
await page.getByRole('searchbox').fill('alpha')
await page.locator('.search-results a').click()
await page.locator('.environment-disclosure .disclosure-summary').waitFor()
await page.waitForLoadState('networkidle')
check(approvedReads === 0 && (await page.locator('.env-notice').innerText()).includes(changedRefusal), `found through Search, the project says its file changed, and the approved version is not looked up (${approvedReads})`)
await openEnv()
const compare = env.locator('.env-compare')
await compare.waitFor()
check(approvedReads === 1, `opening the environment looks it up (${approvedReads})`)
await until('the approved version from git', async () => (await compare.locator('pre.env-file').count()) === 2)
const versions = await compare.locator('pre.env-file').allTextContents()
check(!versions[0].includes('EXTRA') && versions[1].includes('EXTRA=changed'), 'the approved and current versions sit side by side')
check((await compare.textContent()).includes('from commit') || (await compare.textContent()).includes('from the git index'), 'the approved version says where it was found')
await shot('changed')
// closed and opened again, an override being typed is still there.
const overrideDraft = env.locator('details.env-override textarea')
await env.locator('details.env-override summary').click()
await overrideDraft.fill('export DRAFT=kept')
await page.locator('details.environment-disclosure > summary').click()
await until('the comparison gone', async () => (await compare.count()) === 0)
await openEnv()
await until('both versions again', async () => (await compare.locator('pre.env-file').count()) === 2)
check((await overrideDraft.inputValue()) === 'export DRAFT=kept', 'closing the environment puts the comparison away and keeps an override being typed')
await overrideDraft.fill('')
await env.locator('details.env-override summary').click()

// put away, or out of touch, the page closes the environment and leaves it
// closed on return: looking up the approved version runs Git in the checkout,
// so neither tab asks until the operator opens it again. one tab sees the
// project suspended; the other loses mega and comes straight back to an active
// project. the file changes meanwhile, and the marker is untouched by either.
{
  const seer = await t.page()
  const loser = await t.page()
  const wire = await reconnectable(loser)
  const asked = { seer: 0, loser: 0 }
  for (const [name, p] of Object.entries({ seer, loser })) {
    p.on('request', (r) => {
      if (new URL(r.url()).pathname.endsWith('/environment/approved')) asked[name]++
    })
    await p.goto(`${url}/#/p/${A.id}`)
    await p.locator('details.environment-disclosure > summary').click()
    await until('both versions', async () => (await p.locator('.env-compare pre.env-file').count()) === 2)
    await p.locator('details.env-override summary').click()
    await p.locator('details.env-override textarea').fill('export DRAFT=unsaved')
  }
  const closed = async (p) => !(await p.locator('details.environment-disclosure').evaluate((d) => d.open)) && (await p.locator('.env-compare').count()) === 0
  const before = { ...asked }
  await wire.drop()
  await until('the page out of touch', async () => loser.locator('.stale-bar').isVisible())
  check(await closed(loser), 'a page that loses mega closes the environment')
  await seer.getByRole('button', { name: 'Suspend project', exact: true }).click()
  await seer.locator('.project-suspended').waitFor()
  const put = [await closed(seer), await seer.locator('details.environment-disclosure').isVisible(), await seer.locator('.env-notice').count()]
  check(put.join() === 'true,false,0', `a page that sees the project suspended puts it away, with its notice (${put.join(', ')})`)
  await shot('suspended')
  envFile('activate: |\n  export MEGA_MARKER=alpha-check-marker\n  export EXTRA=changed-while-away\n')
  await until('the change read', async () => (await projectOf(A.id)).environment.file.content.includes('changed-while-away'))
  await seer.getByRole('button', { name: 'Resume project', exact: true }).click()
  await seer.getByRole('button', { name: 'Suspend project', exact: true }).waitFor()
  await wire.catchUp()
  await until('the page back in touch', async () => !(await loser.locator('.stale-bar').isVisible()))
  await seer.waitForTimeout(1000)
  const summaries = await Promise.all([seer, loser].map((p) => p.locator('.environment-disclosure .disclosure-summary').innerText()))
  check((await closed(seer)) && (await closed(loser)) && asked.seer === before.seer && asked.loser === before.loser && summaries.every((s) => s.includes('changed')), `on return both say the file changed, closed, and neither has looked up the approved version (${JSON.stringify(asked)}; ${summaries.join(' | ')})`)
  for (const [name, p] of Object.entries({ seer, loser })) {
    await p.locator('details.environment-disclosure > summary').click()
    await until('both versions again', async () => (await p.locator('.env-compare pre.env-file').count()) === 2)
    check(asked[name] === before[name] + 1 && (await p.locator('details.env-override textarea').inputValue()) === 'export DRAFT=unsaved' && (await p.locator('.env-compare').innerText()).includes('changed-while-away'), `opened again it looks it up once, with the override being typed still there (${name})`)
    await p.close()
  }
  envFile('activate: |\n  export MEGA_MARKER=alpha-check-marker\n  export EXTRA=changed\n')
  await until('the file as it was', async () => (await projectOf(A.id)).environment.file.content.endsWith('EXTRA=changed\n'))
  await page.reload()
  await openEnv()
  await until('both versions', async () => (await compare.locator('pre.env-file').count()) === 2 && (await compare.locator('pre.env-file').last().textContent()).endsWith('EXTRA=changed\n'))
}

// approving again lifts the refusal.
await compare.getByRole('button', { name: 'Approve the changed version, so mega runs it' }).click()
await until('ready again', async () => (await projectOf(A.id)).environment.status === 'ready')
check((await page.locator('.section-actions button[aria-label="New conversation"]').isEnabled()), 'approving again lifts the refusal')

// values only on request.
check((await env.locator('table.env-values').count()) === 0, 'no values until asked')
await env.getByRole('button', { name: 'Show the values of the variables the activation changes' }).click()
await env.locator('table.env-values').waitFor()
const table = await env.locator('table.env-values').textContent()
check(table.includes('MEGA_MARKER') && table.includes('alpha-check-marker') && table.includes('EXTRA'), 'the values show on request')
// they belong to the resolution they were read with: an override saved and
// resolved is another, and its values wait for Show again.
const before = (await projectOf(A.id)).environment.resolved.at
await env.locator('details.env-override summary').click()
await env.locator('details.env-override textarea').fill('export MEGA_MARKER=override-check-marker')
await env.getByRole('button', { name: "Save this activation as the local override, to run in place of the repository's file" }).click()
await until('the override is the source', async () => (await projectOf(A.id)).environment.source === 'override')
await env.getByRole('button', { name: 'Resolve the environment now' }).click()
let after
await until('the override resolved', async () => {
  after = (await projectOf(A.id)).environment.resolved
  return after && after.at !== before && after.source === 'override'
})
await until('the page shows the new resolution', async () => (await env.locator('.env-resolution .facts').textContent()).includes(after.fingerprint))
check((await env.locator('table.env-values').count()) === 0, 'values read under one resolution are not drawn under another')
check((await env.getByRole('button', { name: 'Show the values of the variables the activation changes' }).count()) === 1, 'and the control offers them again')
await env.getByRole('button', { name: "Use the repository's file again" }).click()
await until('the file again', async () => (await projectOf(A.id)).environment.source === 'file')
await env.getByRole('button', { name: 'Show the values of the variables the activation changes' }).click()
await env.locator('table.env-values').waitFor()
await env.getByRole('button', { name: 'Hide the values' }).click()
check((await env.locator('table.env-values').count()) === 0, 'hiding them removes them from the page')

// the approval holds the activation to the names it changed when approved.
// the file now sources a script in the checkout, which the approval does not
// cover; a change there that adds a name is refused until approved again.
writeFileSync(join(alpha, 'envrc-check'), 'export MEGA_MARKER=alpha-check-marker\n')
envFile('activate: . ./envrc-check\n')
await until('the new file waits', async () => (await projectOf(A.id)).environment.status === 'changed')
await page.reload()
await openEnv()
await env.locator('.env-compare').waitFor()
await env.getByRole('button', { name: 'Approve the changed version, so mega runs it' }).click()
await until('ready with its names', async () => {
  const e = (await projectOf(A.id)).environment
  return e.status === 'ready' && e.approved.names_known && e.approved.changed.join() === 'MEGA_MARKER'
})
await until('the page says what it changes', async () => (await env.textContent()).includes('approved as changing MEGA_MARKER'))
check(true, 'approving records the names the activation changes')
writeFileSync(join(alpha, 'envrc-check'), 'export MEGA_MARKER=alpha-check-marker\nexport GIT_SSH_COMMAND=check-only\n')
await env.getByRole('button', { name: 'Resolve the environment now' }).click()
await until('names changed', async () => (await projectOf(A.id)).environment.status === 'names_changed')
const namesRefusal = (await projectOf(A.id)).environment.refusal
check(namesRefusal.code === 'environment_names_changed' && namesRefusal.message.includes('GIT_SSH_COMMAND'), `a changed set of names is refused with its own code: ${namesRefusal.message}`)
await until('the page shows the added name', async () => (await env.locator('.env-names-changed').count()) === 1 && (await env.locator('.env-added').textContent()) === 'GIT_SSH_COMMAND')
check((await page.locator(`.section-actions button[aria-label="${namesRefusal.message}"]`).count()) === 2, 'New conversation and Adopt carry the names refusal')
check(!(await env.textContent()).includes('check-only'), 'the page shows the name, never its value')
check((await env.locator('p.error').count()) === 0 && (await env.textContent()).includes('approved'), 'the refusal is shown once, and the file is still the approved one')
await shot('names-changed')
await env.getByRole('button', { name: 'Approve again, with the names it changes now' }).click()
await until('ready again with the new names', async () => {
  const e = (await projectOf(A.id)).environment
  return e.status === 'ready' && e.approved.changed.join() === 'GIT_SSH_COMMAND,MEGA_MARKER'
})
await until('New conversation is enabled again', async () => page.locator('.section-actions button[aria-label="New conversation"]').isEnabled())
check(true, 'approving again takes the new names and lifts the refusal')

// the override: ignore the file, then use it again.
await env.locator('details.env-override summary').click()
await env.getByRole('button', { name: "Ignore the repository's file here" }).click()
await until('ignored', async () => (await projectOf(A.id)).environment.source === 'ignored')
await until('the page says ignored', async () => (await env.textContent()).includes('is ignored here'))
check(true, 'the override ignores the file')
// the override makes the environment ready; it says nothing about the file,
// which is labelled from its own fingerprint.
envFile('activate: export MEGA_MARKER=edited-under-the-override\n')
await until('the label follows the file', async () => (await env.locator('.env-version .facts').first().textContent()).includes('changed since it was approved'))
check(true, 'under the override, a changed file is labelled changed, never approved')
await shot('override')
await env.getByRole('button', { name: "Use the repository's file again" }).click()
await until('the file again', async () => (await projectOf(A.id)).environment.source === 'file')
check((await projectOf(A.id)).environment.status === 'changed', 'clearing the override uses the file again, and its change refuses')

// a project with no file.
await page.goto(`${url}/#/p/${B.id}`)
check((await page.locator('.environment-disclosure .disclosure-summary').textContent()) === 'your shell’s own environment', 'closed, a project with no file says it runs in the shell’s own environment')
await openEnv()
check((await env.textContent()).includes('No .mega/environment.yaml'), 'a project with no file says so')

await t.done()
