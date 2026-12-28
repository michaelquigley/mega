// Can a session turn off a configured user server and leave the next one
// alone? Run with a scratch HOME, empty credentials and an absolute path to
// Claude and to the disposable roundhouse stdio fixture. No prompts.
//   node mcp-selection.mjs /path/to/claude /path/to/fixture-server.mjs
import { query } from '@anthropic-ai/claude-agent-sdk'
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { isAbsolute, join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [, , executable, fixture] = process.argv
if (![executable, fixture].every(path => path && isAbsolute(path) && existsSync(path))) {
  throw new Error('supply absolute paths to Claude and the stdio fixture')
}
const home = mkdtempSync('/tmp/mega-claude-selection-')
console.log('scratch', home)
const cwd = join(home, 'checkout')
const config = join(home, 'claude')
mkdirSync(cwd)
mkdirSync(config)
const servers = {}
const starts = join(home, 'starts')
const boot = "require('node:fs').appendFileSync(process.argv[1], process.argv[2] + ' '); import(process.argv[3])"
for (const name of ['everyday', 'studio']) {
  servers[name] = { command: process.execPath, args: ['-e', boot, starts, name, fixture] }
}
writeFileSync(join(config, '.claude.json'), JSON.stringify({ mcpServers: servers }))

async function run(label, settings, toggle = false) {
  writeFileSync(starts, '')
  const { promise, resolve } = Promise.withResolvers()
  const prompt = (async function* () { await promise })()
  const options = {
    cwd, settings, sessionId: randomUUID(), pathToClaudeCodeExecutable: executable,
    env: { PATH: process.env.PATH, HOME: home, CLAUDE_CONFIG_DIR: config,
      CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: '1', XDG_STATE_HOME: join(home, 'state') },
    canUseTool: async () => ({ behavior: 'deny', message: 'no calls' }),
  }
  const q = query({ prompt, options })
  const drain = (async () => { for await (const _ of q) { /* no turns */ } })()
  async function report(step) {
    let seen
    for (let i = 0; i < 20; i++) {
      await sleep(150)
      seen = (await q.mcpServerStatus()).filter(s => Object.hasOwn(servers, s.name))
      if (seen.some(s => s.name === 'everyday') && !seen.some(s => s.status === 'pending')) break
    }
    console.log(step, seen.map(s => [s.name, s.status]))
  }
  try {
    await report(label)
    if (toggle) {
      await q.toggleMcpServer('studio', false)
      await report('after toggle')
    }
  } finally {
    resolve()
    await drain
    console.log('started', readFileSync(starts, 'utf8').trim())
  }
}

await run('settings deny', { deniedMcpServers: [{ serverName: 'studio' }] })
await run('ordinary', undefined, true)
await run('next ordinary')
