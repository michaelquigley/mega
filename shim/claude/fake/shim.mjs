// a stand-in for ../shim.mjs, for browser checks that need no model turns. it
// speaks the same frames on stdio (see the protocol at the top of ../shim.mjs)
// and never runs claude. the service finds a shim by directory, and wants the
// agent sdk installed there, so a check sets up a scratch directory:
//
//   mkdir -p DIR/node_modules/@anthropic-ai/claude-agent-sdk
//   ln -s "$PWD/shim/claude/fake/shim.mjs" DIR/shim.mjs
//
// and runs a scratch service whose config sets claude.shim to DIR (and
// claude.executable to anything; it is never run). the service starts the shim
// in DIR, so the sessions and messages it records for list and messages are
// kept there, never in the checkout.
//
// a prompt's first line drives a turn:
//   burst N          N assistant messages at once
//   drip N MS        N assistant messages MS apart, each streamed first
//   ask              a permission request; the turn ends once it is answered
//   askq             an AskUserQuestion question (which color, Red or Blue);
//                    the reply names the answer, and the turn ends
//   ask2             two permission requests, 300ms apart; the turn ends once
//                    both are answered
//   tool MS          a Bash call to `go test ./...` that runs for MS, then
//                    its result and one assistant message, "done"
//   output N         a Bash call whose result is N numbered lines, then "done"
//   actions          three tool calls, then "done": a Bash command of several
//                    lines, longer than an action's one-line summary keeps;
//                    an Edit; and a Bash command that fails (is_error)
//   background N MS  N Bash calls run in the background (job i lasts i*MS),
//                    then the turn ends; as each job finishes, the frames
//                    claude code 2.1.318 sends (task_updated,
//                    task_notification, background_tasks_changed with what is
//                    left) and a turn nobody prompted, which says so
//   busy MS          a busy turn: a sentence, three tool calls of MS each, a
//                    reply with a fenced code block, then a permission
//                    request; the turn ends once it is answered
//   echo             one assistant message: the lines after the first
//   stream MS N      the lines after the first, streamed N characters every
//                    MS, then landed as one assistant message
//   hold             the turn starts and says nothing at all, until it is
//                    interrupted, which ends it as any interrupt does
//   die              one assistant message, the lines after the first, then
//                    the shim exits with status 1 in the middle of the turn,
//                    reporting no end for it
//   die-calls        a Bash call with its result, then a Bash call and a Read
//                    with none, and the shim exits with status 1, as a claude
//                    killed in the middle of a call, reporting no end
//   orphan           a Read call that never reports a result, one assistant
//                    message, "ok", and the turn ends: a call of an earlier
//                    turn with no result recorded
//   fail             the turn fails: its result is error_during_execution,
//                    with the lines after the first as its errors list
//   api-error        the turn fails as an api failure: the lines after the
//                    first said by no model, with its error, as claude
//                    reports one, then a result with subtype success,
//                    is_error set, and the same text
//   deny             a Bash call claude denies by itself, as in auto mode:
//                    the call, the system/permission_denied notice with its
//                    reason and rejection text, the rejection as the call's
//                    failed result, then one assistant message, "denied"
//   deaf             one assistant message, the lines after the first, then
//                    the turn stays open, and an interrupt is never answered:
//                    a release closes input with the turn still open, and the
//                    shim exits reporting no end for it
//   mcp-sign-in      one assistant message, "signed in": the notes MCP
//                    server is connected from this turn's system/init on
//   fallback MODEL   this turn's system/init reports MODEL, a resolved id,
//                    in place of the model requested, as claude falling back
//                    to another model would; one assistant message, "ok".
//                    the next turn reports the requested model again
//   context N        one assistant message, "ok", and from this turn's end
//                    the session holds N tokens of its window
//   limits P [past]  one assistant message, "ok", and before the turn's
//                    result a rate_limit_event whose unifiedWindows hold
//                    seven_day at P percent (a fraction of 1, as claude code
//                    2.1.331 sends it), resetting in three days, or an hour
//                    ago with past
//   limits pace      the same, but an event whose unifiedWindows hold the
//                    three windows the pace checks need: five_hour at 60
//                    percent resetting in three hours, overage (a window
//                    of no known length) at 30 percent resetting in three
//                    days, and seven_day_opus at 20 percent with no reset
//   limits bare      the same, but an event with no unifiedWindows: its
//                    rateLimitType, seven_day, allowed_warning, and a reset
//   anything else    one assistant message, "ok"
//
// context use: as ../shim.mjs does, it reports how much of the window the
// session holds at an idle start and after each turn's result. the window is
// 200000 tokens and claude compacts at 167000. each run starts at 18000
// tokens and each turn adds 2000, unless a context turn names the figure.
// the figures are made up.
//
// mcp_status answers with three MCP servers, shaped as claude code 2.1.318's
// mcpServerStatus() shapes them (capability report, 2026-11-12): fixture,
// pending on the first ask and connected after, with two tools by name and
// no description; notes, a claude.ai connector that needs signing in until
// an mcp-sign-in turn; and broken, failed with an error. system/init lists
// the three with their statuses, as claude's does. run-profile adds the
// servers it is given to the front, each connected with an echo tool; none
// is started.
//
// it sends no system/init until a prompt starts a turn, as claude does. with
// --idle (a launch with no prompt coming) it reports ready with its version
// and model instead, as ../shim.mjs does.
// if a file named stall-ready exists in the directory it runs in, an --idle
// launch reports nothing at all, as a claude that never answers initialize,
// so the adapter's idle timeout can be seen to stop it.
//
// like claude, it starts in --permission-mode (or 'default' when none is
// passed), re-reports system/init with the current mode at the start of every
// turn, and switches on set_permission_mode, confirming with
// permission_mode_set. it never decides a request: in any mode, ask raises
// one.
//
// models answers with three models: fake-opus (low to max), fake-sonnet (low
// to high) and fake-haiku (no effort), as claude's supportedModels() shapes
// them. run starts on --model (or fake-opus), reports the resolved id in
// system/init as claude does, and switches on set_model (refusing an id it
// does not offer, with model_set's error) and set_effort, which it accepts
// and, like claude, never reports.
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createInterface } from 'node:readline'
import { join } from 'node:path'
import { toolResultMessage, toolUseMessage } from './messages.mjs'
import { messageFile, sessionIndex } from './sessionStore.mjs'

const store = process.cwd()
const [cmd, ...rest] = process.argv.slice(2)
const arg = (name) => {
  const i = rest.indexOf(name)
  return i < 0 ? undefined : rest[i + 1]
}
const out = (frame) => process.stdout.write(JSON.stringify(frame) + '\n')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
// the claude code version it reports, in system/init and ready: what a file
// named claude-version in its directory says, else 'fake'. a check writes it
// to see a start inside or outside mega's tested range.
const claudeVersion = existsSync(join(store, 'claude-version')) ? readFileSync(join(store, 'claude-version'), 'utf8').trim() : 'fake'

if (cmd === 'list') {
  const cwd = arg('--cwd')
  const file = sessionIndex(store)
  if (existsSync(file)) {
    for (const line of readFileSync(file, 'utf8').split('\n').filter(Boolean)) {
      const session = JSON.parse(line)
      if (session.cwd === cwd) {
        out({ sessionId: session.id, firstPrompt: session.first, cwd, createdAt: session.at, lastModified: session.at })
      }
    }
  }
  process.exit(0)
}
const catalog = [
  { value: 'default', resolvedModel: 'fake-opus-1', displayName: 'Default (recommended)', description: 'Fake Opus', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { value: 'fake-opus', resolvedModel: 'fake-opus-1', displayName: 'Fake Opus', description: 'The bigger stand-in.', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high', 'xhigh', 'max'] },
  { value: 'fake-sonnet', resolvedModel: 'fake-sonnet-1', displayName: 'Fake Sonnet', description: 'The middle stand-in.', supportsEffort: true, supportedEffortLevels: ['low', 'medium', 'high'] },
  { value: 'fake-haiku', resolvedModel: 'fake-haiku-1', displayName: 'Fake Haiku', description: 'No effort levels.' },
]
const resolve = (value) => catalog.find((m) => m.value === value)?.resolvedModel

if (cmd === 'models') {
  out({ version: claudeVersion, models: catalog })
  process.exit(0)
}
if (cmd === 'messages') {
  const file = messageFile(store, arg('--session'))
  if (existsSync(file)) {
    process.stdout.write(readFileSync(file, 'utf8'))
  }
  process.exit(0)
}
if (cmd !== 'run' && cmd !== 'run-profile') {
  process.stderr.write(`unknown command '${cmd}'\n`)
  process.exit(2)
}

const session = arg('--session-id') ?? arg('--resume')
const cwd = arg('--cwd')
const fresh = arg('--session-id') !== undefined
let mode = arg('--permission-mode') ?? 'default'
let current = resolve(arg('--model') ?? 'default') ?? arg('--model')
let first = null
// the permission requests raised and not yet answered, by id.
const waiting = new Set()
// a deaf turn is under way: an interrupt goes unanswered.
let deaf = false
// ask raises one permission request for a Bash command.
const ask = (command) => {
  const id = 'req-' + randomUUID().slice(0, 8)
  waiting.add(id)
  out({ type: 'request', id, kind: 'permission', tool: 'Bash', input: { command }, toolUseId: 'tu-' + id })
}

// keep records a message in native history, then sends it.
const keep = (msg) => {
  appendFileSync(messageFile(store, session), JSON.stringify(msg) + '\n')
  out({ type: 'event', msg })
}
const say = (text) =>
  keep({
    type: 'assistant',
    uuid: randomUUID(),
    session_id: session,
    parent_tool_use_id: null,
    message: { role: 'assistant', content: [{ type: 'text', text }] },
  })
const delta = (text) =>
  out({
    type: 'event',
    msg: {
      type: 'stream_event',
      session_id: session,
      parent_tool_use_id: null,
      event: { type: 'content_block_delta', delta: { type: 'text_delta', text } },
    },
  })
// the context use: how many tokens the session holds, and what a context turn
// set it to, if one did.
let contextTokens = 18000
let contextSet = null
const contextWindow = 200000
const reportContext = () =>
  out({ type: 'context', totalTokens: contextTokens, maxTokens: contextWindow, percentage: Math.round((100 * contextTokens) / contextWindow), autoCompactThreshold: 167000, isAutoCompactEnabled: true })
// limitsEvent is the rate_limit_event a limits turn sends before its result,
// or null; claude sends one only when the figure changes, so no other turn
// does. the figures are made up.
let limitsEvent = null
// end reports the turn's result; more holds what a failure adds to it.
const end = (subtype = 'success', more = {}) => {
  if (limitsEvent) {
    out({ type: 'event', msg: { type: 'rate_limit_event', uuid: randomUUID(), session_id: session, rate_limit_info: limitsEvent } })
    limitsEvent = null
  }
  keep({ type: 'result', subtype, is_error: subtype !== 'success', ...more, uuid: randomUUID(), session_id: session })
  contextTokens = contextSet ?? contextTokens + 2000
  contextSet = null
  reportContext()
}
// toolCall records a tool call, waits ms as if it ran, then records its result.
async function toolCall(name, input, ms, result = 'ok', isError = false) {
  const id = 'tu-' + randomUUID().slice(0, 8)
  keep(toolUseMessage({ id, name, input, uuid: randomUUID(), session }))
  await sleep(ms)
  keep(toolResultMessage({ id, result, isError, uuid: randomUUID(), session }))
}
const filler = (i) =>
  `Message ${i}. ` + 'This line stands in for a paragraph of agent output, long enough to wrap. '.repeat(3)

// the MCP servers, and how many times they have been asked for.
let mcpAsks = 0
let notesSignedIn = false
const added = Object.keys(JSON.parse(arg('--mcp-servers') ?? '{}').mcpServers ?? {})
const mcpServers = () => [
  ...added.map((name) => ({ name, status: 'connected', transport: 'stdio', scope: 'dynamic', source: 'dynamic', tools: [{ name: 'echo', annotations: {} }] })),
  mcpAsks <= 1
    ? { name: 'fixture', status: 'pending', transport: 'stdio', scope: 'dynamic', source: 'dynamic' }
    : {
        name: 'fixture',
        status: 'connected',
        serverInfo: { name: 'fixture', version: '0.0.1' },
        transport: 'stdio',
        scope: 'dynamic',
        source: 'dynamic',
        tools: [
          { name: 'echo', annotations: {} },
          { name: 'pick_color', annotations: {} },
        ],
      },
  notesSignedIn
    ? { name: 'notes', status: 'connected', transport: 'claudeai-proxy', scope: 'claudeai', source: 'claudeai', tools: [{ name: 'search', annotations: {} }] }
    : { name: 'notes', status: 'needs-auth', transport: 'claudeai-proxy', scope: 'claudeai', source: 'claudeai' },
  { name: 'broken', status: 'failed', error: 'spawn /nonexistent/mcp-server ENOENT', transport: 'stdio', scope: 'user', source: 'user' },
]

const init = (model = current) =>
  out({
    type: 'event',
    msg: {
      type: 'system',
      subtype: 'init',
      uuid: randomUUID(),
      session_id: session,
      model,
      claude_code_version: claudeVersion,
      permissionMode: mode,
      cwd,
      mcp_servers: mcpServers().map(({ name, status, source }) => ({ name, status, source })),
    },
  })
if (rest.includes('--idle') && !existsSync(join(store, 'stall-ready'))) {
  out({ type: 'ready', version: claudeVersion, model: current })
  reportContext()
}

async function turn(text) {
  const newline = text.indexOf('\n')
  const head = newline < 0 ? text : text.slice(0, newline)
  const body = newline < 0 ? '' : text.slice(newline + 1)
  const [verb, a, b] = head.trim().split(/\s+/)
  if (verb === 'burst') {
    for (let i = 1; i <= Number(a); i++) say(filler(i))
    end()
  } else if (verb === 'drip') {
    for (let i = 1; i <= Number(a); i++) {
      await sleep(Number(b))
      delta(`Streaming ${i}…`)
      await sleep(Number(b) / 2)
      say(`Drip ${i}. ` + filler(i))
    }
    end()
  } else if (verb === 'ask') {
    ask('echo fake')
  } else if (verb === 'askq') {
    // a question as the real shim relays AskUserQuestion: kind question, the
    // tool's input with its questions.
    const id = 'req-' + randomUUID().slice(0, 8)
    waiting.add(id)
    out({ type: 'request', id, kind: 'question', tool: 'AskUserQuestion', input: { questions: [{ question: 'Which color do you prefer?', header: 'Color', multiSelect: false, options: [{ label: 'Red', description: 'warm' }, { label: 'Blue', description: 'cool' }] }] }, toolUseId: 'tu-' + id })
  } else if (verb === 'ask2') {
    ask('echo first')
    await sleep(300)
    ask('echo second')
  } else if (verb === 'tool') {
    await toolCall('Bash', { command: 'go test ./...' }, Number(a) || 1000)
    say('done')
    end()
  } else if (verb === 'actions') {
    const long = [
      'cd internal/service',
      "go test ./... -run 'TestAnUpdateBehindTheSamePathIsReadAgain|TestTheStartUpCheckReadsVersions' -count=1 -v 2>&1 | tee /tmp/fake-test-output.log",
      'echo "the whole command, past the summary\'s two hundred bytes: END-OF-FAKE-COMMAND"',
    ].join('\n')
    await toolCall('Bash', { command: long, description: 'Run the version tests' }, 100, 'ok  \tgithub.com/michaelquigley/mega/internal/service\t1.010s')
    await toolCall('Edit', { file_path: '/fake/checkout/main.go', old_string: 'func old() {}', new_string: 'func new() {\n\treturn\n}' }, 100, 'The file /fake/checkout/main.go has been updated.')
    await toolCall('Bash', { command: 'false', description: 'Fail on purpose' }, 100, 'Exit code 1', true)
    say('done')
    end()
  } else if (verb === 'output') {
    const lines = Array.from({ length: Number(a) || 100 }, (_, i) => `line ${i + 1} of the output`)
    await toolCall('Bash', { command: 'seq 1 100' }, 200, lines.join('\n'))
    say('done')
    end()
  } else if (verb === 'background') {
    const count = Number(a) || 1
    const ms = Number(b) || 5000
    const running = []
    const snapshot = () =>
      out({ type: 'event', msg: { type: 'system', subtype: 'background_tasks_changed', session_id: session, tasks: running.map((t) => ({ task_id: t.id, run_id: t.run, task_type: 'local_bash', description: t.description })) } })
    for (let i = 1; i <= count; i++) {
      const tool = 'tu-' + randomUUID().slice(0, 8)
      const job = { id: 'b' + randomUUID().slice(0, 8), run: randomUUID().slice(0, 8), description: `Background job ${i}`, tool }
      keep({ type: 'assistant', uuid: randomUUID(), session_id: session, parent_tool_use_id: null, message: { role: 'assistant', content: [{ type: 'tool_use', id: tool, name: 'Bash', input: { command: `sleep ${(i * ms) / 1000}`, description: job.description, run_in_background: true } }] } })
      running.push(job)
      snapshot()
      out({ type: 'event', msg: { type: 'system', subtype: 'task_started', session_id: session, task_id: job.id, run_id: job.run, tool_use_id: tool, description: job.description, is_backgrounded: true, task_type: 'local_bash' } })
      keep({ type: 'user', uuid: randomUUID(), session_id: session, parent_tool_use_id: null, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: tool, content: `Command running in background with ID: ${job.id}.` }] } })
      setTimeout(() => {
        running.splice(running.indexOf(job), 1)
        out({ type: 'event', msg: { type: 'system', subtype: 'task_updated', session_id: session, task_id: job.id, run_id: job.run, patch: { status: 'completed', end_time: Date.now() } } })
        out({ type: 'event', msg: { type: 'system', subtype: 'task_notification', session_id: session, task_id: job.id, run_id: job.run, tool_use_id: tool, status: 'completed', summary: `Background command "${job.description}" completed (exit code 0)` } })
        snapshot()
        // the completion wakes a turn nobody prompted.
        init()
        say(`${job.description} finished.`)
        end()
      }, i * ms)
    }
    say(`Started ${count} background ${count === 1 ? 'job' : 'jobs'}.`)
    end()
  } else if (verb === 'hold') {
    // nothing: the turn stays open with no output until an interrupt ends it.
  } else if (verb === 'die') {
    say(body)
    process.exit(1)
  } else if (verb === 'die-calls') {
    await toolCall('Bash', { command: 'go build ./...' }, 50)
    keep(toolUseMessage({ id: 'tu-' + randomUUID().slice(0, 8), name: 'Bash', input: { command: 'kill -9 $(pgrep -f "watch.cjs --watch" | head -1)' }, uuid: randomUUID(), session }))
    keep(toolUseMessage({ id: 'tu-' + randomUUID().slice(0, 8), name: 'Read', input: { file_path: '/fake/checkout/watch.cjs' }, uuid: randomUUID(), session }))
    process.exit(1)
  } else if (verb === 'orphan') {
    keep(toolUseMessage({ id: 'tu-' + randomUUID().slice(0, 8), name: 'Read', input: { file_path: '/fake/checkout/earlier.go' }, uuid: randomUUID(), session }))
    say('ok')
    end()
  } else if (verb === 'fail') {
    end('error_during_execution', { errors: body.split('\n').filter(Boolean) })
  } else if (verb === 'api-error') {
    keep({ type: 'assistant', uuid: randomUUID(), session_id: session, parent_tool_use_id: null, error: 'authentication_failed', message: { role: 'assistant', model: '<synthetic>', content: [{ type: 'text', text: body }] } })
    end('success', { is_error: true, result: body })
  } else if (verb === 'deny') {
    const id = 'tu-' + randomUUID().slice(0, 8)
    const rejection = 'Permission to use Bash has been denied because Claude Code is running in auto mode.'
    keep(toolUseMessage({ id, name: 'Bash', input: { command: 'rm -rf ../elsewhere' }, uuid: randomUUID(), session }))
    out({ type: 'event', msg: { type: 'system', subtype: 'permission_denied', tool_name: 'Bash', tool_use_id: id, decision_reason_type: 'classifier', decision_reason: 'The command deletes files outside the working directory.', message: rejection, uuid: randomUUID(), session_id: session } })
    keep(toolResultMessage({ id, result: rejection, isError: true, uuid: randomUUID(), session }))
    say('denied')
    end()
  } else if (verb === 'deaf') {
    say(body)
    deaf = true
  } else if (verb === 'mcp-sign-in') {
    say('signed in')
    end()
  } else if (verb === 'limits') {
    const now = Math.floor(Date.now() / 1000)
    if (a === 'bare') {
      limitsEvent = { status: 'allowed_warning', resetsAt: now + 3 * 86400, rateLimitType: 'seven_day', overageStatus: 'rejected', isUsingOverage: false }
    } else if (a === 'pace') {
      const fiveHour = now + 3 * 3600
      const unifiedWindows = {
        five_hour: { utilization: 0.6, resetsAt: fiveHour, status: 'allowed' },
        overage: { utilization: 0.3, resetsAt: now + 3 * 86400, status: 'allowed' },
        seven_day_opus: { utilization: 0.2, status: 'allowed' },
      }
      limitsEvent = { status: 'allowed', resetsAt: fiveHour, rateLimitType: 'five_hour', overageStatus: 'rejected', isUsingOverage: false, unifiedWindows }
    } else {
      const resetsAt = b === 'past' ? now - 3600 : now + 3 * 86400
      limitsEvent = { status: 'allowed', resetsAt, rateLimitType: 'seven_day', overageStatus: 'rejected', isUsingOverage: false, unifiedWindows: { seven_day: { utilization: Number(a) / 100, resetsAt, status: 'allowed' } } }
    }
    say('ok')
    end()
  } else if (verb === 'context') {
    contextSet = Number(a)
    say('ok')
    end()
  } else if (verb === 'busy') {
    const ms = Number(a) || 1000
    say('Looking at the failing test first, then the handler it exercises.')
    await toolCall('Bash', { command: 'go test ./internal/service/...' }, ms)
    await toolCall('Read', { file_path: 'internal/service/live.go' }, ms)
    await toolCall('Grep', { pattern: 'turnStartedAt' }, ms)
    say(
      'The turn clears its start time in one place. The fix is to clear it on exit too:\n\n' +
        '```go\nfunc (l *live) endTurn() {\n\tl.turnActive, l.turnStartedAt = false, time.Time{}\n}\n```\n\n' +
        'With that, `turnStartedAt` is never left behind.',
    )
    ask('go test ./...')
  } else if (verb === 'echo') {
    say(body)
    end()
  } else if (verb === 'stream') {
    const size = Number(b) || 16
    for (let i = 0; i < body.length; i += size) {
      await sleep(Number(a))
      delta(body.slice(i, i + size))
    }
    say(body)
    end()
  } else {
    say('ok')
    end()
  }
}

// receipts: a check that counts what reached the harness makes an empty
// receipts.jsonl beside the shim, and each prompt and answer frame is added to
// it as it arrives, before anything is decided about it. without the file
// nothing is written.
const receipts = join(store, 'receipts.jsonl')
const lines = createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const frame = JSON.parse(line)
  if ((frame.type === 'prompt' || frame.type === 'answer') && existsSync(receipts)) appendFileSync(receipts, JSON.stringify({ session, ...frame }) + '\n')
  if (frame.type === 'prompt') {
    if (first === null && fresh) {
      first = frame.text
      appendFileSync(sessionIndex(store), JSON.stringify({ id: session, cwd, first, at: Date.now() }) + '\n')
    }
    if (frame.text.startsWith('mcp-sign-in')) notesSignedIn = true
    init(frame.text.match(/^fallback\s+(\S+)/)?.[1])
    keep({ type: 'user', uuid: frame.uuid, session_id: session, parent_tool_use_id: null, message: { role: 'user', content: frame.text } })
    void turn(frame.text)
  } else if (frame.type === 'set_permission_mode') {
    mode = frame.mode
    out({ type: 'permission_mode_set', id: frame.id, mode })
  } else if (frame.type === 'set_model') {
    const next = resolve(frame.model)
    if (!next) {
      out({ type: 'model_set', id: frame.id, model: frame.model, error: `model '${frame.model}' is not offered` })
      return
    }
    current = next
    out({ type: 'model_set', id: frame.id, model: frame.model })
  } else if (frame.type === 'set_effort') {
    out({ type: 'effort_set', id: frame.id, effort: frame.effort })
  } else if (frame.type === 'answer') {
    if (!waiting.has(frame.id)) {
      out({ type: 'answer_rejected', id: frame.id })
      return
    }
    waiting.delete(frame.id)
    out({ type: 'answer_accepted', id: frame.id })
    say(frame.answers ? `Answered: ${Object.values(frame.answers).join(', ')}` : `Answered: ${frame.decision}`)
    // the turn ends once nothing is left waiting.
    if (waiting.size === 0) end()
  } else if (frame.type === 'interrupt') {
    if (deaf) return
    for (const id of waiting) {
      out({ type: 'request_resolved', id, outcome: 'aborted' })
    }
    waiting.clear()
    out({ type: 'interrupted', response: {} })
    // claude's own diagnostic, as 2.1.318 lists it on an interrupted turn:
    // no reason the turn failed.
    end('error_during_execution', { errors: ['[ede_diagnostic] result_type=user last_content_type=n/a stop_reason=tool_use'] })
  } else if (frame.type === 'mcp_status') {
    mcpAsks++
    out({ type: 'mcp_status', id: frame.id, servers: mcpServers() })
  } else if (frame.type === 'close') {
    out({ type: 'exit', code: 0 })
    process.exit(0)
  }
})
