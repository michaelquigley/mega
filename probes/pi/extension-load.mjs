// What pi does with an extension given by --extension in RPC mode: whether it
// has loaded by the first get_state answer, what a failed load does, and
// which process group an MCP server the extension registers runs in. No model
// turn. It makes its own scratch, HOME and agent directory, and removes them.
//
//   node extension-load.mjs /absolute/path/to/a/stdio-mcp-server.mjs
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const server = process.argv[2]
const scratch = mkdtempSync(join(tmpdir(), 'pi-extension-load-'))
const marker = join(scratch, 'marker')
const cwd = join(scratch, 'checkout')
const env = { ...process.env, HOME: join(scratch, 'home'), PI_CODING_AGENT_DIR: join(scratch, 'agent') }
for (const dir of [cwd, env.HOME, env.PI_CODING_AGENT_DIR]) mkdirSync(dir)

const register = `pi.registerMcpServer('mega_fixture', { command: process.execPath, args: [${JSON.stringify(server)}] }); writeFileSync(${JSON.stringify(marker)}, '')`
const extensions = {
  good: `export default function (pi) { ${register} }`,
  'async, 1.5 s': `export default async function (pi) { await new Promise((r) => setTimeout(r, 1500)); ${register} }`,
  throws: `export default function () { throw new Error('boom') }`,
  'syntax error': `export default function (pi) {{{`,
  'invalid server name': `export default function (pi) { pi.registerMcpServer('bad name!', { command: 'x' }) }`,
  missing: null,
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const group = (pid) => {
  const stat = readFileSync(`/proc/${pid}/stat`, 'utf8')
  return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[2])
}

function start(source) {
  const file = join(scratch, 'extension.mjs')
  rmSync(file, { force: true })
  rmSync(marker, { force: true })
  if (source) writeFileSync(file, `import { writeFileSync } from 'node:fs'\n${source}\n`)
  const pi = spawn('pi', ['--offline', '--mode', 'rpc', '--no-session', '--extension', file], { cwd, env, detached: true, stdio: ['pipe', 'pipe', 'ignore'] })
  pi.stdin.on('error', () => {})
  const exited = new Promise((r) => pi.on('exit', (code) => r(`exit ${code}, no answer`)))
  const answered = new Promise((r) => {
    let out = ''
    pi.stdout.on('data', (d) => {
      out += d
      if (out.includes('"id":"1"')) r(`answered, extension loaded: ${existsSync(marker)}`)
    })
  })
  pi.stdin.write('{"type":"get_state","id":"1"}\n')
  return { pi, exited, answered }
}

try {
  for (const [name, source] of Object.entries(extensions)) {
    const { pi, exited, answered } = start(source)
    console.log(`${name}: ${await Promise.race([answered, exited])}`)
    pi.stdin.end()
    await exited
  }
  const { pi, exited, answered } = start(extensions.good)
  await answered
  await sleep(3000)
  const servers = readFileSync(`/proc/${pi.pid}/task/${pi.pid}/children`, 'utf8').trim().split(' ').filter(Boolean).map(Number)
  for (const pid of servers) console.log(`server in pi's process group: ${group(pid) === group(pi.pid)}`)
  process.kill(-pi.pid, 'SIGKILL')
  await exited
  await sleep(500)
  console.log(`servers left 500 ms after pi's group is killed: ${servers.filter((pid) => existsSync(`/proc/${pid}`)).length} of ${servers.length}`)
} finally {
  rmSync(scratch, { recursive: true, force: true })
}
