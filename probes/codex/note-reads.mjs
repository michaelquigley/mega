// Measure approval routing for synthetic Lore responses. Only prepare runs
// Lore, in its own new repository. The MCP fixture can only replay constants.
//
// From the root, set MEGA_E2E_CODEX_FIXTURE to the disposable codex-rt1.
// With the installed login, run costs nine turns on three ephemeral threads.
//
//   umask 077
//   export NOTE_SCRATCH=$(mktemp -d /tmp/mega-note-reads.XXXXXXXX)
//   export XDG_STATE_HOME="$NOTE_SCRATCH/state" XDG_CONFIG_HOME="$NOTE_SCRATCH/config"
//   export XDG_DATA_HOME="$NOTE_SCRATCH/data"
//   node probes/codex/note-reads.mjs prepare
//   node probes/codex/note-reads.mjs run
//
// Pass original, readonly or prompt after run to repeat a single case.
// Keep the frame logs private. Remove NOTE_SCRATCH after inspection.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const dir = realpathSync(process.env.NOTE_SCRATCH)
assert.match(dir, /^\/tmp\/mega-note-reads\.[A-Za-z0-9]+$/)
const file = name => join(dir, name)
const cases = {
  read_note: { path: 'plum.md' },
  read_notes: { paths: ['plum.md', 'pear.md'] },
  outline: { path: 'plum.md' },
}
const markers = {
  read_note: ['PLUM-7621'],
  read_notes: ['PLUM-7621', 'PEAR-1973'],
  outline: ['ORCHARD-4482'],
}
// Expected on 0.177.3. A changed result should be inspected on a new build.
const expectedApprovalRequests = {
  original: ['read_note', 'read_notes', 'outline'],
  readonly: ['outline'],
  prompt: ['read_note', 'outline'],
}
const matches = (name, result) => markers[name].every(m => JSON.stringify(result ?? null).includes(m))

async function prepare() {
  const cwd = mkdtempSync(file('repo-'))
  const home = mkdtempSync(file('home-'))
  const env = { PATH: process.env.PATH, HOME: home, XDG_CONFIG_HOME: join(home, 'config'),
    XDG_DATA_HOME: join(home, 'data'), XDG_STATE_HOME: join(home, 'state') }
  execFileSync('lore', ['init'], { cwd, env, stdio: 'ignore' })
  for (const [name, body] of [['plum', 'PLUM-7621'], ['pear', 'PEAR-1973']]) {
    writeFileSync(join(cwd, name + '.md'), '---\ntitle: ' + name + '\n---\n# ORCHARD-4482\n\n' + body + '\n', { flag: 'wx' })
  }
  const lore = spawn('lore', ['serve', '--read-only', '--repo', cwd], { cwd, env, stdio: ['pipe', 'pipe', 'inherit'], timeout: 20000 })
  const lines = createInterface({ input: lore.stdout })[Symbol.asyncIterator]()
  const send = frame => lore.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...frame }) + '\n')
  let id = 0
  async function rpc(method, params) {
    send({ id: ++id, method, params })
    for (;;) {
      const { value, done } = await lines.next()
      assert.ok(!done, 'Lore exited early')
      const response = JSON.parse(value)
      if (response.id !== id) continue
      assert.ok(!response.error, method)
      return response.result
    }
  }
  try {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'note-fixture', version: '1' } })
    send({ method: 'notifications/initialized' })
    const { tools } = await rpc('tools/list', {})
    const fixture = {}
    for (const [name, args] of Object.entries(cases)) {
      const tool = tools.find(t => t.name === name)
      assert.ok(tool?.annotations, name)
      const result = await rpc('tools/call', { name, arguments: args })
      assert.ok(!result.isError && matches(name, result), name)
      fixture[name] = { tool, result }
      console.log(init.serverInfo.version, name, tool.annotations, 'markers verified')
    }
    writeFileSync(file('fixture.json'), JSON.stringify(fixture), { flag: 'wx' })
    const turns = Object.entries(cases).map(([name, args]) =>
      'Call ' + name + ' once on the note_fixture MCP server with exactly ' + JSON.stringify(args) +
      '. Only use note_fixture. No other calls. Return the marker text or DECLINED if refused. Never retry.')
    writeFileSync(file('turns.json'), JSON.stringify(turns), { flag: 'wx' })
  } finally {
    lore.stdin.end()
  }
}

// Codex only reaches this replay server. It has no connection to Lore.
async function serve(mode) {
  assert.ok(Object.hasOwn(expectedApprovalRequests, mode))
  const fixture = JSON.parse(readFileSync(file('fixture.json')))
  const tools = Object.values(fixture).map(entry => entry.tool)
  for (const tool of tools) {
    if (tool.name === 'outline' || mode === 'original') continue
    tool.annotations.readOnlyHint = true
  }
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue
    const { id, method, params } = JSON.parse(line)
    if (id === undefined) continue
    const reply = { jsonrpc: '2.0', id }
    if (method === 'initialize') {
      reply.result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'note_fixture', version: '1' } }
    } else if (method === 'tools/list') reply.result = { tools }
    else if (method === 'ping') reply.result = {}
    else if (method === 'tools/call' && Object.hasOwn(cases, params.name) && isDeepStrictEqual(params.arguments, cases[params.name])) {
      reply.result = fixture[params.name].result
    } else reply.error = { code: -32602, message: 'only fixed fixture calls are supported' }
    console.log(JSON.stringify(reply))
  }
}

function run(mode) {
  assert.ok(Object.hasOwn(expectedApprovalRequests, mode))
  const cwd = realpathSync(process.env.MEGA_E2E_CODEX_FIXTURE)
  assert.match(readFileSync(join(cwd, 'AGENTS.md'), 'utf8'), /ROUNDHOUSE-MARKER-7f3a/)
  const config = [
    'mcp_servers.grimoire.enabled=false',
    'mcp_servers.note_fixture.command="node"',
    'mcp_servers.note_fixture.args=[' + JSON.stringify(fileURLToPath(import.meta.url)) + ']',
    'mcp_servers.note_fixture.env.NOTE_SCRATCH=' + JSON.stringify(dir),
    'mcp_servers.note_fixture.env.NOTE_MODE=' + JSON.stringify(mode),
  ]
  if (mode === 'prompt') config.push('mcp_servers.note_fixture.tools.read_note.approval_mode="prompt"')
  const log = join(mkdtempSync(file(mode + '-')), 'frames.jsonl')
  execFileSync(process.execPath, [fileURLToPath(new URL('probe.mjs', import.meta.url)), 'run', '--cwd', cwd,
    '--start-json', '{"ephemeral":true,"approvalsReviewer":"user"}', '--turns', file('turns.json'),
    '--config', config.join(','), '--log', log, '--timeout-ms', '210000'], { stdio: 'ignore' })
  check(mode, log)
}

function check(mode, log) {
  const rows = readFileSync(log, 'utf8').trim().split('\n').map(JSON.parse)
  const frames = rows.filter(r => r.kind === 'recv').map(r => r.frame)
  const start = frames.find(f => f.result?.sandbox)?.result
  assert.equal(start?.approvalsReviewer, 'user')
  assert.equal(start.approvalPolicy, 'on-request')
  assert.equal(start.sandbox.type, 'workspaceWrite')
  console.log(mode, start.thread.cliVersion, start.approvalPolicy, start.sandbox.type, start.approvalsReviewer)
  const requests = frames.filter(f => f.method && f.id !== undefined)
  for (const r of requests) {
    assert.equal(r.method, 'mcpServer/elicitation/request')
    assert.equal(r.params.serverName, 'note_fixture')
    assert.equal(r.params._meta.codex_approval_kind, 'mcp_tool_call')
    assert.ok(Object.hasOwn(cases, r.params._meta.tool_name))
    assert.deepEqual(r.params._meta.tool_params, cases[r.params._meta.tool_name])
    assert.ok(rows.some(row => row.kind === 'send' && row.frame.id === r.id && row.frame.result?.action === 'decline'))
  }
  assert.equal(frames.filter(f => f.method === 'item/autoApprovalReview/started').length, 0)
  const items = frames.filter(f => f.method === 'item/completed').map(f => f.params.item)
  const calls = items.filter(it => it.type === 'mcpToolCall')
  assert.deepEqual(calls.map(it => it.tool), Object.keys(cases))
  for (const it of calls) {
    assert.equal(it.server, 'note_fixture')
    assert.deepEqual(it.arguments, cases[it.tool])
    const asked = requests.filter(r => r.params._meta.tool_name === it.tool).length
    const found = matches(it.tool, it.result)
    console.log(it.tool, 'requests', asked, it.status, 'markers', found)
    assert.ok(asked === 1 && it.status === 'failed' && !found || asked === 0 && it.status === 'completed' && found)
  }
  assert.deepEqual(requests.map(r => r.params._meta.tool_name), expectedApprovalRequests[mode])
  assert.equal(frames.filter(f => f.method === 'turn/completed' && f.params.turn.status === 'completed').length, 3)
}

if (process.argv[2] === 'prepare') await prepare()
else if (process.argv[2] === 'run') {
  const modes = process.argv.slice(3)
  for (const mode of modes.length ? modes : Object.keys(expectedApprovalRequests)) run(mode)
}
else if (!process.argv[2]) await serve(process.env.NOTE_MODE)
else throw new Error('choose prepare or run with original, readonly or prompt')
