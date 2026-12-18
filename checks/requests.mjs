// browser check: requests, against the fakes.
//
//   make checks SUITE=requests
//
// rebuilt from what the journals recorded of the lost mcp-cards, stage3 and
// read-gate scripts and from docs/current. what it checks: a permission card
// docked above the input panel, not in the history, with its one-line row
// there; Allow and Deny with icon and word; focus on the card leaving it where
// it is and the reply box shut; Allow and Deny (with a reason) each clearing
// it, the answer reaching the turn and the row saying answered; answering
// keeping an open box and its draft; two requests stacked oldest first; a
// question card answering only once a choice is made, and copying as it was
// asked, as markdown and as plain text, as a form and a pi dialog do, where an
// approval card has no copy control; a request answered on
// another page refused on a page that still shows it, and by the API; an MCP
// approval from the fake codex, with its server, tool and parameter and no
// reason box, allowed for the session or denied; a typed form needing its
// required field; Interrupt aborting a pending card, with a late answer
// refused; a question the fake codex asks in its message, its card steering
// the answer into the waiting turn, and a steer written that codex never
// replies to closing the card, the question's history saying delivery is
// unconfirmed after a reload too, with one steer, one resolution, and a
// second answer sending nothing. and pi, from the fake pi: its extension's gate docked as a question
// from a pi extension, with Dismiss and no answer of one's own or allow for
// the session, answered; Dismiss sending pi's cancel; an input and an editor
// dialog; a dialog that expires; an interrupt that waits on a dialog until it
// is dismissed; and a release with a dialog pending, whose dialog warns that
// pi is ended, leaving the dialog never answered. the allow keys: Ctrl+Enter
// answering the oldest approval from the empty box and from the page, one
// per press, with the key in the Allow's title; nothing from another field,
// with a draft, on a repeat, on a request that just docked, with a dialog
// open, on a question or on a pi dialog; Ctrl+Shift+Enter allowing for the
// session where codex offers it, and nothing where Claude does not. it saves
// the pi dialog, the release warning, the keyed approval, the unconfirmed
// question and the question's copy controls as shots/{pi-dialog,
// pi-release-warning,approval-key,question-unconfirmed,question-copy}.png. it allows, or answers with a choice, only
// where the answer is the step's subject, and only once it has checked, as a
// step it cannot go past, that the request is exactly the one the fake
// raised: its kind, its tool, and its command or MCP parameters, checked
// before the first press that could answer it, including the presses meant
// to answer nothing. a deny or a dismiss grants nothing and needs no check,
// but one that is a step's subject is looked at first all the same. where a
// step only needs the card cleared, it interrupts, and the fake settles the
// request: it answers nothing.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { footStatus, reconnectable, suite } from './lib/mega.mjs'

const t = await suite('requests')
const { url, check, must, until, api, convOf } = t

const P = await t.register('requests', t.checkout('requests'))
const C = (await t.launch(P.id, 'claude', 'echo\nhello')).id
const X = (await t.launch(P.id, 'codex', 'hello')).id
await t.idle(C)
await t.idle(X)

const page = await t.page()
const docked = page.locator('.panel-cluster .docked section.request-card')
const rows = (p, text) => p.locator('.events p.system', { hasText: text })
const reply = (p, text) => p.locator('.events .message.assistant', { hasText: text })
const prompt = async (id, text) => {
  const r = await api('POST', `/api/conversations/${id}/prompt`, { text })
  if (r.status !== 202) throw new Error(`prompting: ${r.status} ${JSON.stringify(r.body)}`)
}
const pending = async (id) => (await convOf(id)).pending
// what a step may answer, looked at first: the one pending request is the
// fake's own, by kind, tool and command, or MCP server, tool and parameter,
// or pi dialog title.
const isBash = async (id, command, what) => {
  const p = await pending(id)
  must(p.length === 1 && p[0].kind === 'permission' && p[0].payload.tool === 'Bash' && p[0].payload.input?.command === command, what)
  return p[0]
}
const isMCP = async (id, parameter, what) => {
  const p = await pending(id)
  must(p.length === 1 && p[0].kind === 'permission' && p[0].payload.tool === 'fixture/echo' && p[0].payload.mcp_server === 'fixture' && p[0].payload.mcp_tool === 'echo' && p[0].payload.input?.text === parameter && Object.keys(p[0].payload.input ?? {}).length === 1, what)
  return p[0]
}
const isPiDialog = async (id, title, what) => isQuestion(id, 'question', title, what, 'select')
// a question, by its tool and its one question's exact text; for pi, its
// dialog too.
const isQuestion = async (id, tool, question, what, dialog) => {
  const p = await pending(id)
  must(
    p.length === 1 && p[0].kind === 'question' && p[0].payload.tool === tool && p[0].payload.questions?.length === 1 && p[0].payload.questions[0].question === question && (dialog === undefined || p[0].payload.dialog === dialog),
    what,
  )
  return p[0]
}
// a pi input or editor dialog: a one-field form, by its dialog and title.
const isPiForm = async (id, dialog, title, what) => {
  const p = await pending(id)
  must(p.length === 1 && p[0].kind === 'question' && p[0].payload.tool === 'form' && p[0].payload.dialog === dialog && p[0].payload.message === title && p[0].payload.fields?.length === 1, what)
  return p[0]
}
// a step that only needs its cards cleared interrupts, and the fake aborts
// what is pending, as claude does: nothing is answered.
const interrupt = async (id) => {
  const r = await api('POST', `/api/conversations/${id}/interrupt`)
  if (r.status !== 202 && r.status !== 204 && r.status !== 200) throw new Error(`interrupting: ${r.status} ${JSON.stringify(r.body)}`)
  await until('the interrupt to clear the cards', async () => (await pending(id)).length === 0 && !(await convOf(id)).turn_active)
}

// a question's copy controls, Copy as markdown and Copy as plain text, shown
// once the pointer is over the card, and what each put on the clipboard.
await page.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: url })
const clipboard = () => page.evaluate(() => navigator.clipboard.readText())
const copies = async (card) => {
  await card.hover()
  const controls = card.locator('.block-copy')
  await until('the copy controls shown', async () => (await controls.evaluate((e) => getComputedStyle(e).opacity)) === '1')
  await card.getByRole('button', { name: 'Copy as markdown', exact: true }).click()
  const markdown = await clipboard()
  await card.getByRole('button', { name: 'Copy as plain text', exact: true }).click()
  return { markdown, plain: await clipboard() }
}
// what a card with choices shows, as its copies give it: for each question
// its header and its text, "Choose one or more." where it takes several, and
// each choice's label, in bold as markdown, with its description.
const shown = async (card) =>
  card.evaluate((c) => {
    const as = (markdown) =>
      [...c.querySelectorAll('fieldset')]
        .map((set) => {
          const legend = set.querySelector('legend')
          const header = legend.querySelector('.tag')?.textContent ?? ''
          const text = legend.textContent.slice(header.length).trim()
          const lines = [header ? `${header}: ${text}` : text]
          if (set.querySelector('input[type=checkbox]')) lines.push('Choose one or more.')
          const choices = [...set.querySelectorAll('label.option > span')].map((span) => {
            const description = span.querySelector('.muted')?.textContent.trim() ?? ''
            const label = span.firstChild.textContent
            return `- ${markdown ? `**${label}**` : label}${description ? ` — ${description}` : ''}`
          })
          if (choices.length > 0) lines.push('', ...choices)
          return lines.join('\n')
        })
        .join('\n\n')
    return { markdown: as(true), plain: as(false) }
  })

await page.goto(`${url}/#/c/${C}`)
await page.locator('.panel-cluster').waitFor()

// a permission card: docked, above the box, never in the history.
await prompt(C, 'ask')
await docked.waitFor()
const card = docked.first()
must((await card.getAttribute('aria-label')) === 'Approval' && (await card.locator('h2').textContent()) === 'Approval: Bash' && (await card.locator('pre').textContent()) === 'echo fake', 'the permission card names the tool and the command')
check((await page.locator('.events section.request-card').count()) === 0, 'the card is docked, not in the history')
await until('its one-line row in the history', async () => (await rows(page, 'Approval for Bash: waiting for you').count()) === 1)
check(true, 'the history keeps a one-line row for it')
const cardBox = await card.boundingBox()
const formBox = await page.locator('.panel-cluster form.reply').boundingBox()
check(cardBox.y + cardBox.height <= formBox.y + 1, 'the card sits above the reply box')
const allow = card.getByRole('button', { name: 'Allow', exact: true })
const deny = card.getByRole('button', { name: 'Deny', exact: true })
check((await allow.locator('.icon').count()) === 1 && (await allow.locator('.word').textContent()) === 'Allow' && (await deny.locator('.word').textContent()) === 'Deny', 'Allow and Deny carry an icon and a word')
check(
  (await card.getByRole('button', { name: /^Copy/ }).count()) === 0 && (await rows(page, 'Approval for Bash: waiting for you').getByRole('button', { name: /^Copy/ }).count()) === 0,
  'an approval card has no copy control, nor its row',
)

// focus on the card leaves it where it is: the box does not open under it.
await allow.focus()
await until('focus on Allow', async () => allow.evaluate((b) => b === document.activeElement))
const focusedBox = await card.boundingBox()
check((await page.locator('.panel-cluster.expanded').count()) === 0 && Math.abs(focusedBox.y - cardBox.y) < 1, 'focus on the card does not open the box or move the card')

// the only Allow on a permission: the one request the fake raised, and no
// other.
const asked = await pending(C)
must(asked.length === 1 && asked[0].kind === 'permission' && asked[0].payload.tool === 'Bash' && asked[0].payload.input?.command === 'echo fake', 'the one pending request is the fake\'s Bash call, echo fake')
await allow.click()
await until('the card to clear', async () => (await docked.count()) === 0)
await until('the answer to reach the turn', async () => (await reply(page, 'Answered: allow').count()) === 1)
await until('the row to say answered', async () => (await rows(page, 'Approval for Bash: answered').count()) === 1)
check(true, 'Allow clears the card, reaches the turn and the row says answered')

// Deny, with a reason.
await prompt(C, 'ask')
await docked.waitFor()
await isBash(C, 'echo fake', 'the request denied with a reason is the fake\'s Bash call, echo fake')
await docked.first().getByPlaceholder('Reason, sent with a denial').fill('not now, says the check')
await docked.first().getByRole('button', { name: 'Deny', exact: true }).click()
await until('the denied card to clear', async () => (await docked.count()) === 0)
await until('the denial to reach the turn', async () => (await reply(page, 'Answered: deny').count()) === 1)
check((await rows(page, 'Approval for Bash: answered').count()) === 2, 'Deny with a reason clears the card and reaches the turn')

// answering keeps an open box and its draft.
const box = page.getByRole('textbox', { name: 'Reply' })
await box.click()
await box.fill('a draft the answer must not lose')
await until('the box open', async () => (await page.locator('.panel-cluster.expanded').count()) === 1)
await prompt(C, 'ask')
await docked.waitFor()
await isBash(C, 'echo fake', 'the request answered with a draft open is the fake\'s Bash call, echo fake')
await docked.first().getByRole('button', { name: 'Deny', exact: true }).click()
await until('the card to clear again', async () => (await docked.count()) === 0)
await until('the answer again', async () => (await reply(page, 'Answered: deny').count()) === 2)
check((await page.locator('.panel-cluster.expanded').count()) === 1 && (await box.inputValue()) === 'a draft the answer must not lose', 'answering a docked request keeps the box open with its draft')
await page.locator('.conversation-head h1').click()
await until('the box shut', async () => (await page.locator('.panel-cluster.expanded').count()) === 0)

// two requests, stacked oldest first.
await prompt(C, 'ask2')
await until('two cards', async () => (await docked.count()) === 2)
check((await docked.nth(0).locator('pre').textContent()) === 'echo first' && (await docked.nth(1).locator('pre').textContent()) === 'echo second', 'two requests stack oldest first')
// the stacking is the subject, not the answers: an interrupt clears both.
await interrupt(C)
await until('both cards cleared', async () => (await docked.count()) === 0)
check(true, 'both settled by an interrupt, which answers neither, and the turn ends')

// the allow keys: Ctrl+Enter answers the oldest docked approval as its Allow
// does, and Ctrl+Shift+Enter its allow for the session where the harness
// offers one; only from an empty reply box or the page itself, with no
// dialog open, only a deliberate press, and one request per press. a press
// that should do nothing is given time to do something before the check.
const settle = () => page.waitForTimeout(800)
const keys = (shift = false) => page.keyboard.press(shift ? 'Control+Shift+Enter' : 'Control+Enter')
const toPage = () => page.evaluate(() => (document.activeElement instanceof HTMLElement ? document.activeElement.blur() : undefined))
const onPage = () => page.evaluate(() => document.activeElement === document.body)
const answered = (decision) => reply(page, `Answered: ${decision}`).count()
const titleOf = (i, name) => docked.nth(i).getByRole('button', { name, exact: true }).getAttribute('title')
await prompt(C, 'ask2')
await until('two cards for the keys', async () => (await docked.count()) === 2)
check(
  (await titleOf(0, 'Allow')) === 'Allow (Ctrl+Enter)' && (await titleOf(1, 'Allow')) === 'Allow' && (await titleOf(0, 'Deny')) === 'Deny',
  'the oldest approval’s Allow names its key in its title; the next one’s waits its turn, and Deny has no key',
)
// a picture of the card with the title its Allow carries, which the browser
// draws outside the page: the check writes it under the card, and takes it
// away again.
await docked.nth(0).evaluate((card) => {
  const said = document.createElement('p')
  said.className = 'check-caption'
  said.style.cssText = 'font: 12px monospace; margin: 6px 0 0; padding: 4px 6px; border: 1px dashed currentColor;'
  said.textContent = `Allow's title, drawn here by the check: "${card.querySelector('button[data-answer="allow"]').title}"`
  card.append(said)
})
await docked.nth(0).screenshot({ path: `${t.dir}/shots/approval-key.png` })
await page.locator('.check-caption').evaluate((said) => said.remove())
// what the presses answer, those that should and those that should not: the
// fake's two Bash calls, oldest first, looked at before the first press.
const keyed = await pending(C)
must(
  keyed.length === 2 && keyed.every((r) => r.kind === 'permission' && r.payload.tool === 'Bash') && keyed.map((r) => r.payload.input?.command).sort().join(',') === 'echo first,echo second',
  'the two pending requests are the fake’s Bash calls, echo first and echo second',
)
let allows = await answered('allow')
// another field: the denial's reason box.
await docked.nth(0).getByPlaceholder('Reason, sent with a denial').focus()
await keys()
await settle()
check((await docked.count()) === 2 && (await pending(C)).length === 2, 'Ctrl+Enter in another field answers nothing')
// a repeating key, from the empty box.
await box.fill('')
await box.focus()
await box.evaluate((b) => b.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', ctrlKey: true, repeat: true, bubbles: true, cancelable: true })))
await settle()
check((await docked.count()) === 2 && (await answered('allow')) === allows, 'a repeating Ctrl+Enter answers nothing')
// a draft: sending wins, and a turn waiting on its approvals sends nothing.
await box.fill('a draft that is not an answer')
await keys()
await settle()
check((await docked.count()) === 2 && (await box.inputValue()) === 'a draft that is not an answer' && (await answered('allow')) === allows, 'with a draft in the box, Ctrl+Enter answers nothing and the draft stays')
await box.fill('')
await keys()
await until('the oldest answered by its key', async () => (await docked.count()) === 1 && (await answered('allow')) === allows + 1)
check((await docked.first().locator('pre').textContent()) === 'echo second', 'Ctrl+Enter from the empty box answers the oldest approval, Allow, as its button does')
await settle()
check((await docked.count()) === 1 && (await titleOf(0, 'Allow')) === 'Allow (Ctrl+Enter)', 'one press answers one request: the next waits for its own press, and now names the key')
await toPage()
check(await onPage(), 'focus is on the page itself')
await keys()
await until('the next answered from the page', async () => (await docked.count()) === 0 && (await answered('allow')) === allows + 2)
check(true, 'Ctrl+Enter from the page itself answers the next')
await t.idle(C)
// a request that docked under the press, and the session-wide key where it
// is not offered: Claude's approvals have no allow for the session.
await toPage()
await prompt(C, 'ask')
await docked.waitFor()
await isBash(C, 'echo fake', 'what the presses meant to answer nothing would answer is the fake\'s Bash call, echo fake')
await keys()
await settle()
check((await docked.count()) === 1 && (await pending(C)).length === 1, 'a request docked less than half a second before the press is not answered')
await keys(true)
await settle()
check((await docked.count()) === 1 && (await pending(C)).length === 1, 'Ctrl+Shift+Enter does nothing where the harness offers no allow for the session')
await page.locator('.side-foot .version-label').click()
await page.locator('dialog[open]').waitFor()
await keys()
await settle()
await page.keyboard.press('Escape')
check((await docked.count()) === 1 && (await pending(C)).length === 1, 'nor does Ctrl+Enter while a dialog is open')
// the presses are the subject, not the request: an interrupt clears it.
await interrupt(C)
await until('the keyed test cleared', async () => (await docked.count()) === 0)

// a question card answers only once a choice is made.
await prompt(C, 'askq')
await docked.waitFor()
const q = docked.first()
const answer = q.getByRole('button', { name: 'Answer', exact: true })
check((await q.getAttribute('aria-label')) === 'Question' && (await q.locator('legend').textContent()).includes('Which color do you prefer?') && (await answer.isDisabled()), 'the question card offers its choices, Answer waiting for one')
await isQuestion(C, 'AskUserQuestion', 'Which color do you prefer?', 'the question pressed at and answered is the fake’s own AskUserQuestion: Which color do you prefer?')
// it copies as it was asked, as markdown and as plain text: its header and
// text, and its choices with their descriptions, as the card shows them.
// copying answers nothing.
{
  await q.hover()
  await q.screenshot({ path: `${t.dir}/shots/question-copy.png` })
  const copied = await copies(q)
  const want = await shown(q)
  check(
    copied.markdown === 'Color: Which color do you prefer?\n\n- **Red** — warm\n- **Blue** — cool' && copied.markdown === want.markdown,
    `the question copies as markdown, as the card shows it: ${JSON.stringify(copied.markdown)}`,
  )
  check(
    copied.plain === 'Color: Which color do you prefer?\n\n- Red — warm\n- Blue — cool' && copied.plain === want.plain,
    `and as plain text, with no markup: ${JSON.stringify(copied.plain)}`,
  )
  check((await pending(C)).length === 1 && (await answer.isDisabled()), 'copying answers nothing')
}
await settle()
await toPage()
await keys()
await keys(true)
await settle()
check((await docked.count()) === 1 && (await pending(C)).length === 1, 'neither key answers a question')
await q.getByLabel('Blue').check()
await until('Answer enabled', async () => answer.isEnabled())
await answer.click()
await until('the question to clear', async () => (await docked.count()) === 0)
await until('the choice to reach the turn', async () => (await reply(page, 'Answered: Blue').count()) === 1)
await until('its row', async () => (await rows(page, 'Question: answered').count()) === 1)
check(true, 'the answered question clears and its choice reaches the turn')

// answered on another page: a page still showing the card is refused, as is
// the API. this page's state reads are held, so its card stays.
const other = await t.page()
await other.goto(`${url}/#/c/${C}`)
await prompt(C, 'ask')
await docked.waitFor()
await other.locator('.panel-cluster .docked section.request-card').waitFor()
const held = []
await page.route('**/api/state', (route) => held.push(route))
const requestID = (await isBash(C, 'echo fake', 'the request answered on two pages is the fake\'s Bash call, echo fake')).id
await other.locator('.panel-cluster .docked section.request-card').getByRole('button', { name: 'Deny', exact: true }).click()
await until('the other page answered it', async () => (await pending(C)).length === 0)
await docked.first().getByRole('button', { name: 'Deny', exact: true }).click()
await until('the stale card to say why', async () => (await docked.first().locator('.error').count()) === 1)
check(true, `a page still showing it is refused: "${await docked.first().locator('.error').textContent()}"`)
const answers = docked.first().locator('button[data-answer], button:has-text("Deny")')
check((await answers.count()) > 0 && (await answers.evaluateAll((els) => els.every((el) => el.disabled))), 'and the card keeps its reason with no answer live, while its state reads are held')
const again = await api('POST', `/api/conversations/${C}/answer`, { request_id: requestID, decision: 'deny' })
check(again.status === 409 && again.body.code === 'not_pending', `and so is the API: ${again.status} ${again.body.code}`)
for (const route of held) await route.continue()
await page.unroute('**/api/state')
await page.reload()
await until('the stale card gone once the page reads again', async () => (await docked.count()) === 0)
check(true, 'the page drops the card once it reads mega’s state again')
await other.close()

// an MCP approval from the fake codex: server, tool and parameter, no reason
// box, and an allow for the session.
await page.goto(`${url}/#/c/${X}`)
await page.locator('.panel-cluster').waitFor()
await prompt(X, 'mcp hello-from-the-check')
await docked.waitFor()
const mcp = docked.first()
const mcpText = await mcp.textContent()
must((await mcp.locator('h2').textContent()) === 'Approval: fixture/echo' && mcpText.includes('MCP server fixture wants to run its tool echo') && (await mcp.locator('.mcp-parameters').textContent()).includes('hello-from-the-check'), 'the MCP card names the server, the tool and the parameter')
check((await mcp.getByPlaceholder('Reason, sent with a denial').count()) === 0 && (await mcp.getByRole('button', { name: 'Allow this tool for the session' }).count()) === 1, 'it asks no reason, and offers the session where codex does')
// the only Allow for the session: the fake's own echo tool with this
// parameter, and no other request.
await isMCP(X, 'hello-from-the-check', 'the one pending request is the fake\'s fixture/echo call with this parameter')
await mcp.getByRole('button', { name: 'Allow this tool for the session' }).click()
await until('the MCP card to clear', async () => (await docked.count()) === 0)
await until('the tool to run, for the session', async () => (await reply(page, 'echo: hello-from-the-check (approved for the session)').count()) === 1)
check(true, 'allowed for the session, the tool runs')
await t.idle(X)
// Ctrl+Shift+Enter where codex offers the session: what it answers is the
// fake's echo tool with this parameter, checked first.
await prompt(X, 'mcp keyed-for-the-session')
await docked.waitFor()
await isMCP(X, 'keyed-for-the-session', 'the one pending request is the fake\'s fixture/echo call with this parameter')
check((await titleOf(0, 'Allow this tool for the session')) === 'Allow this tool for the session (Ctrl+Shift+Enter)', 'its allow for the session names its key')
await settle()
await toPage()
await keys(true)
await until('allowed for the session by its key', async () => (await reply(page, 'echo: keyed-for-the-session (approved for the session)').count()) === 1 && (await docked.count()) === 0)
check(true, 'Ctrl+Shift+Enter allows the tool for the session where codex offers it')
await t.idle(X)
await prompt(X, 'mcp declined-by-the-check')
await docked.waitFor()
await isMCP(X, 'declined-by-the-check', 'the request denied is the fake\'s fixture/echo call with this parameter')
await docked.first().getByRole('button', { name: 'Deny', exact: true }).click()
await until('the denial', async () => (await reply(page, 'DECLINED').count()) === 1)
// the card leaves once the denial is recorded, which the reply can reach the
// page a moment before.
await until('the denied card to clear', async () => (await docked.count()) === 0)
check((await reply(page, 'echo: declined-by-the-check').count()) === 0, 'denied, the tool does not run')
await t.idle(X)

// a typed form: the required field first.
await prompt(X, 'form')
await docked.waitFor()
const form = docked.first()
const formAnswer = form.getByRole('button', { name: 'Answer', exact: true })
check((await form.locator('h2').textContent()) === 'Question from fixture' && (await form.textContent()).includes('Which color do you prefer?') && (await formAnswer.isDisabled()), 'the form names its server and waits for its required field')
const formAsked = await pending(X)
must(formAsked.length === 1 && formAsked[0].kind === 'question' && formAsked[0].payload.tool === 'form' && formAsked[0].payload.mcp_server === 'fixture' && formAsked[0].payload.message === 'Which color do you prefer?', 'the form answered is the fixture server’s own form')
// a form copies its message and each field's label, description and
// choices.
{
  const copied = await copies(form)
  const fields = formAsked[0].payload.fields
  const words = ['Which color do you prefer?', ...fields.map((f) => f.title ?? f.name), ...fields.flatMap((f) => (f.options ?? []).map((o) => o.label))]
  check(
    words.every((w) => copied.markdown.includes(w) && copied.plain.includes(w)) && copied.markdown.includes('- **Blue**') && copied.plain.includes('- Blue') && !copied.plain.includes('**'),
    `the form copies its message, its fields and their choices: ${JSON.stringify(copied.markdown)}`,
  )
}
await form.getByLabel('Blue').check()
await form.getByLabel(/Note/).fill('typed by the check')
await until('Answer enabled', async () => formAnswer.isEnabled())
await formAnswer.click()
await until('the form answered', async () => (await reply(page, 'elicitation answered').count()) === 1)
const formReply = await reply(page, 'elicitation answered').textContent()
check(formReply.includes('Blue') && formReply.includes('typed by the check') && (await docked.count()) === 0, 'the form answer reaches the turn, typed')
await t.idle(X)

// Interrupt aborts a pending card; a late answer is refused.
await prompt(X, 'mcp interrupted-by-the-check')
await docked.waitFor()
const lateID = (await isMCP(X, 'interrupted-by-the-check', 'the request answered late is the fake\'s fixture/echo call with this parameter')).id
await page.getByRole('button', { name: 'Interrupt', exact: true }).click()
await until('the card aborted', async () => (await docked.count()) === 0 && (await pending(X)).length === 0)
await until('its row says aborted', async () => (await rows(page, 'aborted').count()) >= 1)
const late = await api('POST', `/api/conversations/${X}/answer`, { request_id: lateID, decision: 'deny' })
check(late.status === 409 && late.body.code === 'not_pending', `Interrupt aborts the card, and a late answer is refused: ${late.status} ${late.body.code}`)
await t.shot(page, 'requests')

// a question codex asks in its message, while its turn waits: the card steers
// the answer into that turn, once. each steer the fake receives is in its
// log, beside its threads in the scratch HOME.
const steerLog = join(t.dir, 'home', '.fake-codex', 'steers.jsonl')
const steers = () => (existsSync(steerLog) ? readFileSync(steerLog, 'utf8').split('\n').filter(Boolean).length : 0)
const outcomes = async (id, requestID) =>
  (await api('GET', `/api/conversations/${id}/events?since=0`)).body.events.filter((e) => e.kind === 'request_resolved' && e.req?.id === requestID).map((e) => e.req.outcome)
const answerBlue = async () => {
  const asked = docked.first()
  await asked.getByLabel('Blue').check()
  await asked.getByRole('button', { name: 'Answer', exact: true }).click()
}
await prompt(X, 'askq')
await docked.waitFor()
const steered = [await isQuestion(X, 'question', 'Which color do you prefer?', 'the question codex asks in its message docks while its turn waits, and is the fake’s own')]
const steersBefore = steers()
await answerBlue()
await until('the answer steered into the turn', async () => (await reply(page, 'answered: Blue').count()) === 1 && (await docked.count()) === 0)
check(steers() === steersBefore + 1 && (await outcomes(X, steered[0].id)).join() === 'answered', 'the card steers the answer into the turn that asked, once, and the question is answered')
await t.idle(X)

// a steer written that codex never replies to, here because the app-server
// exits on it: the card closes, and the question's history says Codex did not
// confirm the answer, after a reload too. one steer, one resolution, and a
// second answer sends nothing.
const unconfirmed = 'Question: Codex did not confirm whether it received your answer'
const L = (await t.launch(P.id, 'codex', 'hello')).id
await t.idle(L)
await page.goto(`${url}/#/c/${L}`)
await page.locator('.panel-cluster').waitFor()
await prompt(L, 'askq lose')
await docked.waitFor()
const lost = [await isQuestion(L, 'question', 'Which color do you prefer?', 'the question answered is the fake’s own')]
const lostBefore = steers()
// the page's state reads are held until the answer's error has come, so the
// card is still there for it: it keeps the reason, with no answer live.
const heldLost = []
await page.route('**/api/state', (route) => heldLost.push(route))
await answerBlue()
await until('the card to say why', async () => (await docked.first().locator('.error').count()) === 1)
const lostCard = docked.first()
const lostControls = lostCard.getByRole('button', { name: 'Answer', exact: true })
check((await lostControls.count()) > 0 && (await lostControls.evaluateAll((els) => els.every((el) => el.disabled))), `the harness_failed reason stays on the card with no answer live: "${await lostCard.locator('.error').textContent()}"`)
for (const route of heldLost) await route.continue()
await page.unroute('**/api/state')
await until('the card to close', async () => (await docked.count()) === 0 && (await pending(L)).length === 0)
await until('the question’s history to say the answer is unconfirmed', async () => (await rows(page, unconfirmed).count()) === 1)
const lostOutcomes = await outcomes(L, lost[0].id)
check(steers() === lostBefore + 1 && lostOutcomes.join() === 'unconfirmed', `one steer, and one resolution, unconfirmed: ${steers() - lostBefore} sent, ${JSON.stringify(lostOutcomes)}`)
await t.shot(page, 'question-unconfirmed')
await page.reload()
await page.locator('.panel-cluster').waitFor()
await until('the history after a reload', async () => (await rows(page, unconfirmed).count()) === 1)
check((await docked.count()) === 0, 'after a reload there is no card, and the question’s history still says Codex did not confirm the answer')
const lostAgain = await api('POST', `/api/conversations/${L}/answer`, { request_id: lost[0].id, answers: { 'Which color do you prefer?': 'Red' } })
check(lostAgain.status === 409 && lostAgain.body.code === 'not_pending' && steers() === lostBefore + 1, `a second answer is refused, and sends nothing: ${lostAgain.status} ${lostAgain.body.code}`)

// pi: every dialog an extension raises is a question, docked as the others,
// never an approval and never allowed for the session. each offers Dismiss,
// pi's own cancel, sent only when it is pressed.
const Pi = (await t.launch(P.id, 'pi', 'echo hello')).id
await t.idle(Pi)
await page.evaluate((id) => {
  location.hash = `#/c/${id}`
}, Pi)
await until('the pi conversation', async () => (await reply(page, 'hello').count()) === 1)
await prompt(Pi, 'ask')
await docked.waitFor()
const piCard = docked.first()
must(
  (await piCard.getAttribute('aria-label')) === 'Question' &&
    (await piCard.locator('h2').textContent()) === 'Question from a pi extension' &&
    (await piCard.textContent()).includes('Approve bash command: sleep 1'),
  "the extension's gate is a question from a pi extension, never an approval",
)
const dismiss = piCard.getByRole('button', { name: /^Dismiss/ })
check(
  (await dismiss.count()) === 1 &&
    (await dismiss.locator('.word').textContent()) === 'Dismiss' &&
    (await piCard.getByPlaceholder('Or write your own answer').count()) === 0 &&
    (await piCard.getByRole('button', { name: /for the session/ }).count()) === 0,
  "it offers Dismiss, takes only pi's own choices, and has no allow for the session",
)
await piCard.screenshot({ path: `${t.dir}/shots/pi-dialog.png` })
await isPiDialog(Pi, 'Approve bash command: sleep 1', 'the pending request pressed at and answered is the extension’s gate')
{
  const copied = await copies(piCard)
  const want = await shown(piCard)
  check(copied.markdown === want.markdown && copied.plain === want.plain && copied.plain.startsWith('Approve bash command: sleep 1'), `a pi dialog copies as the card shows it: ${JSON.stringify(copied.plain)}`)
}
// a pi dialog is a question: neither key answers it.
await settle()
await toPage()
await keys()
await keys(true)
await settle()
check((await docked.count()) === 1 && (await pending(Pi)).length === 1, 'neither key answers a pi dialog')
// the only Allow to a pi gate: the one the fake raised, checked above.
await piCard.getByLabel('Allow').check()
await piCard.getByRole('button', { name: 'Answer', exact: true }).click()
await until('the gate answered', async () => (await reply(page, 'ran').count()) === 1 && (await docked.count()) === 0)
check(true, 'answered, the gated command runs and the turn goes on')
await t.idle(Pi)

// Dismiss sends pi's cancel: the extension gets no answer.
await prompt(Pi, 'choose')
await docked.waitFor()
await isPiDialog(Pi, 'Which color do you prefer?', 'the dialog dismissed is the fake’s own: Which color do you prefer?')
await docked.first().getByRole('button', { name: /^Dismiss/ }).click()
await until('the choice dismissed', async () => (await reply(page, 'dismissed').count()) === 1 && (await docked.count()) === 0)
check(true, 'Dismiss reaches pi as its cancel')
await t.idle(Pi)

// an input dialog is a one-field form; an editor's is several lines,
// prefilled.
await prompt(Pi, 'input')
await docked.waitFor()
await isPiForm(Pi, 'input', 'Your name?', 'the input dialog answered is the fake’s own: Your name?')
await docked.first().getByRole('textbox').fill('Ada')
await docked.first().getByRole('button', { name: 'Answer', exact: true }).click()
await until('the input answered', async () => (await reply(page, 'you typed: Ada').count()) === 1)
await t.idle(Pi)
await prompt(Pi, 'editor')
await docked.waitFor()
await isPiForm(Pi, 'editor', 'Edit the note', 'the editor dialog answered is the fake’s own: Edit the note')
const editorBox = docked.first().locator('textarea')
check((await editorBox.inputValue()) === 'line one\nline two', 'an editor dialog is several lines, prefilled as pi gave it')
await editorBox.fill('line one\nline three')
await docked.first().getByRole('button', { name: 'Answer', exact: true }).click()
await until('the editor answered', async () => (await reply(page, 'line three').count()) === 1)
check(true, 'input and editor answers reach pi as text')
await t.idle(Pi)

// a dialog with its own time limit expires when pi settles it, and says so.
await prompt(Pi, 'timed')
await docked.waitFor()
await until('the dialog expired', async () => (await docked.count()) === 0 && (await reply(page, 'timed out').count()) === 1, 10000)
const expired = rows(page, 'expired')
await until('its row says expired', async () => (await expired.count()) === 1)
t.say(`  the row: "${await expired.textContent()}"`)
check((await expired.textContent()).includes('its time ran out before an answer'), 'the row says the dialog expired, in plain words')
await t.idle(Pi)

// an interrupt with a dialog pending waits on it, and says so; the turn ends
// once the operator dismisses the dialog. mega answers it for nobody.
await prompt(Pi, 'ask')
await docked.waitFor()
await page.getByRole('button', { name: 'Interrupt', exact: true }).click()
const waiting = page.locator('.events p.system.waiting')
await until('the interrupt waiting', async () => (await waiting.count()) === 1)
t.say(`  the row: "${await waiting.textContent()}"`)
check((await waiting.textContent()).startsWith("Interrupt waiting on a dialog: the interrupt waits on pi's dialog 'Approve bash command: sleep 1'"), 'the interrupt says it waits on the dialog, naming it')
await new Promise((r) => setTimeout(r, 800))
check((await docked.count()) === 1 && (await convOf(Pi)).turn_active, 'the dialog stays docked and the turn goes on until it is answered')
// with the interrupt under way, a chosen answer is refused, as a conflict,
// and the page holds it; Dismiss stays live. the answer tried is Block, the
// gate's own refusal, after the request is checked to be the gate.
const gate = (await pending(Pi))[0]
must(gate?.kind === 'question' && gate.payload?.questions?.[0]?.question === 'Approve bash command: sleep 1', 'the pending request is the extension’s gate')
const chosen = await api('POST', `/api/conversations/${Pi}/answer`, { request_id: gate.id, answers: { [gate.payload.questions[0].question]: 'Block' } })
check(chosen.status === 409 && chosen.body?.code === 'conflict' && /Deny or Dismiss can still be pressed/.test(chosen.body?.message ?? ''), `after the interrupt a chosen answer is refused: ${chosen.status} ${JSON.stringify(chosen.body)}`)
const stoppingCard = docked.first()
await until('the card holds its answer', async () => (await stoppingCard.locator('.request-stopping').count()) === 1)
check(
  (await stoppingCard.getByRole('button', { name: 'Answer', exact: true }).isDisabled()) && !(await stoppingCard.getByRole('button', { name: /^Dismiss/ }).isDisabled()),
  `the page holds the answer, saying why, and leaves Dismiss live: "${await stoppingCard.locator('.request-stopping').textContent()}"`,
)
check((await pending(Pi)).length === 1, 'the request is still pending')
await docked.first().getByRole('button', { name: /^Dismiss/ }).click()
await until('the turn interrupted', async () => !(await convOf(Pi)).turn_active && (await docked.count()) === 0)
check((await rows(page, 'Turn ended: interrupted').count()) === 1, 'dismissed, the interrupt goes through and the turn ends interrupted')

// releasing with a dialog pending: the release dialog says pi is ended, and
// the dialog is recorded as never answered.
await prompt(Pi, 'ask')
await docked.waitFor()
await page.getByRole('button', { name: 'More', exact: true }).click()
await page.getByRole('menuitem', { name: 'Release' }).click()
const releaseDialog = page.locator('dialog[open]')
await releaseDialog.waitFor()
const warning = releaseDialog.locator('p.release-pi-dialog')
check(
  (await warning.count()) === 1 &&
    (await warning.textContent()).includes('pi cannot be stopped politely while it waits, so releasing ends its process') &&
    (await warning.textContent()).includes('the command the dialog gates does not run'),
  'the release dialog warns that pi is ended and the gated command does not run',
)
const confirmation = await releaseDialog.textContent()
check(
  confirmation.includes('Release stops the runtime. The next prompt or Start brings the conversation back on the same session.') &&
    !confirmation.includes('terminal') &&
    (await releaseDialog.locator('.command').count()) === 0 &&
    (await releaseDialog.getByRole('button', { name: /Copy/ }).count()) === 0,
  'the release dialog is a confirmation: it says what Release does, and offers no terminal command',
)
await releaseDialog.screenshot({ path: `${t.dir}/shots/pi-release-warning.png` })
await releaseDialog.getByRole('button', { name: 'Release', exact: true }).click()
await until('pi ended', async () => (await convOf(Pi)).state === 'none', 30000)
const never = rows(page, 'never answered')
await until('its row says never answered', async () => (await never.count()) === 1)
t.say(`  the row: "${await never.textContent()}"`)
check((await reply(page, 'ran').count()) === 1, 'the gated command did not run')

// while the page is stale, after a reconnect and before mega’s state has
// been read again, a docked request is held, saying why, and so are the
// allow keys; once it has caught up, it is answerable again.
await t.idle(C)
const rp = await t.page()
const stream = await reconnectable(rp)
await rp.goto(`${url}/#/c/${C}`)
await rp.locator('.panel-cluster').waitFor()
await prompt(C, 'ask')
const rDocked = rp.locator('.panel-cluster .docked section.request-card')
await rDocked.waitFor()
const rAllow = rDocked.first().getByRole('button', { name: 'Allow', exact: true })
const rDeny = rDocked.first().getByRole('button', { name: 'Deny', exact: true })
await until('the card answerable', async () => !(await rAllow.isDisabled()))
await stream.drop()
await until('the page catching up', async () => (await footStatus(rp)) === 'Catching up' && stream.held() > 0)
const heldNote = rDocked.first().locator('.request-held')
check(
  (await rAllow.isDisabled()) && (await rDeny.isDisabled()) && (await heldNote.textContent()).startsWith('Held until the page has caught up with mega'),
  `while the page is stale, the docked request's answers are held, saying why: "${await heldNote.textContent()}"`,
)
await isBash(C, 'echo fake', 'the held request pressed at and then answered is the fake\'s Bash call, echo fake')
await rp.getByRole('textbox', { name: 'Reply' }).focus()
await new Promise((r) => setTimeout(r, 800))
await rp.keyboard.press('Control+Enter')
await new Promise((r) => setTimeout(r, 800))
check((await pending(C)).length === 1, 'and Ctrl+Enter from the empty box answers nothing')
await rDocked.first().screenshot({ path: `${t.dir}/shots/request-held.png` })
await stream.catchUp()
await until('caught up', async () => (await footStatus(rp)) === 'Live')
await until('the card answerable again', async () => !(await rDeny.isDisabled()) && (await heldNote.count()) === 0)
await rDeny.click()
await until('answered once caught up', async () => (await pending(C)).length === 0)
check(true, 'once the page has caught up, the request is answerable again, and answered')

await t.done()
