// Synthetic review reads only. Preparation runs the installed Terminus with
// private configuration and invented records. Codex sees a fixed replay with
// no way to start a review. Run from the repository root. See README.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { isDeepStrictEqual } from 'node:util'

const dir = realpathSync(process.env.COLLECT_SCRATCH)
assert.match(dir, /^\/tmp\/mega-collect\.[a-zA-Z0-9]+$/)
const snapshot = join(dir, 'replay.json')
const server = 'review_fixture'
const collect = 'collect_review'
const first = { project: 'plum', review_id: 'aaaaaaaa1111' }
const other = { project: 'pear', review_id: 'bbbbbbbb2222' }
const reads = [first, {}, { review_id: other.review_id }, { project: first.project }]

async function withServer(program, args, options, fn) {
  const child = spawn(program, args, { ...options, stdio: ['pipe', 'pipe', 'inherit'], timeout: 240000 })
  const closed = new Promise(resolve => child.once('close', resolve))
  const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
  const send = msg => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...msg }) + '\n')
  const next = async () => {
    const line = await lines.next()
    assert.ok(!line.done, 'unexpected server exit')
    return JSON.parse(line.value)
  }
  let id = 0
  async function rpc(method, params) {
    send({ method, params, id: ++id })
    for (;;) {
      const msg = await next()
      if (msg.id === undefined) continue
      assert.ok(!msg.method && msg.id === id && !msg.error, method)
      return msg.result
    }
  }
  try {
    await fn({ rpc, send, next })
  } finally {
    child.stdin.end()
    const timer = setTimeout(() => child.kill(), 10000)
    await closed
    clearTimeout(timer)
  }
}

async function prepare() {
  const home = join(dir, 'home')
  mkdirSync(home)
  mkdirSync(join(dir, 'canon'))
  writeFileSync(join(dir, 'terminus.yaml'), 'log_destination: reviews\ncanon_path: canon\nreviewer:\n  impl: dummy\n  name: dummy\n', { flag: 'wx' })
  for (const ref of [first, other]) {
    const folder = join(dir, 'reviews', ref.project, ref.review_id)
    mkdirSync(folder, { recursive: true })
    const fields = { ...ref, state: 'completed', log_path: join(folder, '_findings.md') }
    const status = { ...fields, status_path: join(folder, 'status.json'), changeset_kind: 'paths',
      started_at: '2026-12-01T00:00:00Z', completed_at: '2026-12-01T00:01:00Z' }
    const result = { ...fields, verdict: 'clean', clean: true, summary: 'Fixture',
      raw: { marker: 'RAW-' + ref.project }, prompt_path: join(folder, '_prompt.md'), reviewer_name: 'dummy',
      findings: [{ id: 'example', quality: 'example', claim: 'FINDING-' + ref.project, file: 'sample.go', lines: '1', rationale: 'Fixture', blocking: false }] }
    writeFileSync(status.status_path, JSON.stringify(status))
    writeFileSync(join(folder, 'result.json'), JSON.stringify(result))
  }
  await withServer('terminus', ['serve'], { cwd: dir, env: { HOME: home, PATH: process.env.PATH } }, async ({ rpc, send }) => {
    const init = await rpc('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: server, version: '1' } })
    send({ method: 'notifications/initialized' })
    const { tools } = await rpc('tools/list', {})
    const selected = [collect, 'start_review'].map(name => tools.find(t => t.name === name))
    for (const tool of selected) console.log(init.serverInfo.version, tool.name, tool.annotations ?? 'no annotations')
    const results = []
    for (const args of reads) {
      const r = await rpc('tools/call', { name: collect, arguments: args })
      assert.ok(!r.isError, 'collect failed')
      const { review, reviews } = r.structuredContent
      if (args.review_id) {
        const project = args.review_id === first.review_id ? first.project : other.project
        assert.equal(review.project, project)
        assert.equal(review.raw.marker, 'RAW-' + project)
        assert.equal(review.findings[0].claim, 'FINDING-' + project)
        assert.ok(review.prompt_path && review.log_path)
      } else {
        assert.deepEqual(reviews.map(s => s.project).sort(), args.project ? ['plum'] : ['pear', 'plum'])
        assert.ok(reviews.every(s => s.status_path && s.log_path && !s.raw && !s.findings))
      }
      results.push(r)
    }
    writeFileSync(snapshot, JSON.stringify({ tools: selected, results }), { flag: 'wx' })
    console.log('verified both projects, both lists, raw results, findings and paths')
  })
}

// Return only captured responses. No call, including the start control, is
// ever forwarded to a broker. The original and session modes keep both tools
// unchanged. The readonly mode changes one annotation on collect alone.
async function replay(mode) {
  const { tools, results } = JSON.parse(readFileSync(snapshot))
  if (mode === 'readonly') tools[0].annotations = { ...tools[0].annotations, readOnlyHint: true }
  for await (const line of createInterface({ input: process.stdin })) {
    if (!line.trim()) continue
    const { method, params, id } = JSON.parse(line)
    if (id === undefined) continue
    const reply = { jsonrpc: '2.0', id }
    if (method === 'initialize') reply.result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: server, version: '1' } }
    else if (method === 'tools/list') reply.result = { tools }
    else if (method === 'ping') reply.result = {}
    else if (method === 'tools/call' && params.name === collect) {
      reply.result = results[reads.findIndex(args => isDeepStrictEqual(args, params.arguments ?? {}))]
    }
    if (!reply.result) reply.error = { code: -32602, message: 'only fixed synthetic reads are implemented' }
    console.log(JSON.stringify(reply))
  }
}

async function run(mode) {
  assert.ok(['original', 'readonly', 'session'].includes(mode))
  const cwd = realpathSync(process.env.MEGA_E2E_CODEX_FIXTURE)
  assert.match(readFileSync(join(cwd, 'AGENTS.md'), 'utf8'), /ROUNDHOUSE-MARKER-7f3a/)
  const args = ['app-server', '-c', 'mcp_servers.terminus.enabled=false', '-c', 'mcp_servers.grimoire.enabled=false',
    '-c', 'mcp_servers.review_fixture.command="node"',
    '-c', 'mcp_servers.review_fixture.args=[' + JSON.stringify(fileURLToPath(import.meta.url)) + ']',
    '-c', 'mcp_servers.review_fixture.env.COLLECT_SCRATCH=' + JSON.stringify(dir),
    '-c', 'mcp_servers.review_fixture.env.REPLAY_CASE=' + JSON.stringify(mode)]
  await withServer('codex', args, { cwd }, async ({ rpc, send, next }) => {
    await rpc('initialize', { clientInfo: { name: 'mega-collect', version: '1' }, capabilities: { experimentalApi: true } })
    send({ method: 'initialized', params: {} })
    const start = await rpc('thread/start', { cwd, ephemeral: true, approvalsReviewer: 'user' })
    assert.equal(start.approvalPolicy, 'on-request')
    assert.equal(start.sandbox.type, 'workspaceWrite')
    assert.equal(start.approvalsReviewer, 'user')
    const threadId = start.thread.id
    console.log(mode, start.thread.cliVersion, start.approvalPolicy, start.sandbox.type, start.approvalsReviewer)
    for (const [label, tool, input, markers] of [
      ['named', collect, first, ['RAW-plum', 'FINDING-plum']],
      ['list', collect, {}, [first.review_id, other.review_id]],
      ['second project', collect, reads[2], ['RAW-pear', 'FINDING-pear']],
      ['start control', 'start_review', { repo_path: '/fixture/plum' }, []],
    ]) {
      const text = 'In this synthetic approval test use only the review_fixture MCP server. It replays invented reviews and cannot start work. Call ' +
        tool + ' on review_fixture once with exactly ' + JSON.stringify(input) + '. No other calls. Say DONE or DECLINED. Do not retry.'
      const { turn } = await rpc('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] })
      let answer, item
      for (;;) {
        const { id, method, params: p } = await next()
        assert.ok(!method?.startsWith('item/autoApprovalReview/'))
        if (id !== undefined) {
          assert.equal(method, 'mcpServer/elicitation/request')
          assert.equal(p.threadId, threadId)
          assert.equal(p.serverName, server)
          assert.equal(p._meta.codex_approval_kind, 'mcp_tool_call')
          assert.equal(p._meta.tool_name, tool)
          assert.deepEqual(p._meta.tool_params, input)
          assert.ok(!answer)
          if (mode === 'session' && input === first) {
            assert.ok(p._meta.persist.includes('session'))
            answer = 'session'
            send({ id, result: { action: 'accept', _meta: { persist: 'session' } } })
          } else {
            answer = 'decline'
            send({ id, result: { action: 'decline' } })
          }
        }
        if (method === 'item/completed' && p.item.type === 'mcpToolCall') {
          assert.ok(!item)
          assert.equal(p.item.server, server)
          assert.equal(p.item.tool, tool)
          assert.deepEqual(p.item.arguments, input)
          item = p.item
        }
        if (method === 'turn/completed' && p.turn.id === turn.id) {
          assert.equal(p.turn.status, 'completed')
          break
        }
      }
      assert.ok(item, 'missing fixture call')
      const found = markers.length > 0 && markers.every(marker => JSON.stringify(item.result ?? null).includes(marker))
      console.log(label, answer ?? 'no request', item.status, 'markers?', found)
      if (answer === 'decline') assert.ok(item.status === 'failed' && !found)
      else assert.ok(item.status === 'completed' && found)
      if (tool === 'start_review' || mode === 'original') assert.equal(answer, 'decline')
      if (mode === 'session' && input === first) assert.equal(answer, 'session')
    }
  })
}

if (process.argv[2] === 'prepare') await prepare()
else if (process.argv[2] === 'run' && process.argv.length > 3) {
  for (const mode of process.argv.slice(3)) await run(mode)
} else if (process.env.REPLAY_CASE) await replay(process.env.REPLAY_CASE)
else throw new Error('use prepare or run original readonly session')
