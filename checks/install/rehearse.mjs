// rehearsal: mega updated twice through a push depot, from archives built
// here with ci/archive.sh, on a machine with no source tree, with the real
// npm, Agent SDK and Claude Code.
//
//   MEGA_E2E_CLAUDE_FIXTURE=<checkout> node checks/install/rehearse.mjs
//
// needs push, claude (logged in), go, jq and the network, and the checks'
// playwright (make checks-browser). it launches five one-word Claude
// conversations in the fixture. make checks never runs this.
//
// everything else is in scratch, removed when it passes: a clone holding
// this working tree, committed and tagged there with no remote; the depot
// and push's config; GOBIN; and one mega's config, data and XDG directories,
// on MEGA_CHECK_PORT, by default 18495. three builds are archived by
// ci/archive.sh as CI does it, each bridge writing its build's letter to
// a scratch file as it starts:
//   A  a build of main;
//   B  the next, with A's lockfile;
//   C  tagged, with another Agent SDK pinned.
// the clone is then moved away, and each build goes through `push vendor`
// and `push sync` to one installed path.
//
// it checks:
// - each installed file is the archive's, byte for byte;
// - A, set up, runs a conversation;
// - B delivered beside the running A: `mega version` says B, the version
//   dialog says A, and new Claude requests still run A's bridge; restarted,
//   B runs its own with no npm, and its setup has nothing to do;
// - C delivered beside the running B: `mega version` gives the setup
//   remedy, and B still works; stopped and set up, C runs its own bridge
//   on its own SDK;
// - `make push` from the clone lands in the same depot, and installs.
import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { chromium } from 'playwright'
import { browserPath, cannotRun, repo, requireScratchPort, until } from '../lib/mega.mjs'

const otherSDK = '0.3.354'
const tag = 'v99.0.0'
const fixture = process.env.MEGA_E2E_CLAUDE_FIXTURE
if (!fixture) cannotRun('MEGA_E2E_CLAUDE_FIXTURE names no checkout')
const port = await requireScratchPort(Number(process.env.MEGA_CHECK_PORT || 18495))
const url = `http://127.0.0.1:${port}`
browserPath()

const scratch = mkdtempSync(join(tmpdir(), 'mega-rehearse-'))
const at = (...p) => join(scratch, ...p)
for (const d of ['bin', 'npm', 'gobin', 'config/push', 'state', 'share']) mkdirSync(at(d), { recursive: true })
console.log(`scratch: ${scratch}`)
let failed = 0
const check = (ok, what) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
  if (!ok) failed++
}
const run = (cwd, cmd, args, env = {}) => execFileSync(cmd, args, { cwd, env: { ...process.env, ...env }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })

// the clone: this working tree, uncommitted changes included, on its history.
const src = at('src')
const git = (...args) => run(src, 'git', ['-c', 'user.name=rehearsal', '-c', 'user.email=rehearsal@localhost', ...args]).trim()
run(scratch, 'git', ['clone', '-q', repo, src])
git('remote', 'remove', 'origin')
execFileSync('bash', ['-c', `git -C "$1" ls-files -z | (cd "$1" && xargs -0 rm -f) && cd "$0" && git ls-files -coz --exclude-standard | while IFS= read -r -d '' f; do [ ! -e "$f" ] || printf '%s\\0' "$f"; done | tar -c --null -T - | tar -x -C "$1"`, repo, src])
// push's ci scripts, at the version the workflow pins.
const workflow = readFileSync(join(src, '.github/workflows/ci.yml'), 'utf8')
const pin = /repository: michaelquigley\/push\s+ref: '([0-9a-f]{40})'/.exec(workflow)
if (!pin) throw new Error('no push commit pinned in ci.yml')
run(scratch, 'git', ['clone', '-q', '--no-checkout', 'https://github.com/michaelquigley/push.git', at('push')])
run(at('push'), 'git', ['checkout', '-q', '--detach', pin[1]])
run(src, 'npm', ['--prefix', 'ui', 'ci', '--no-audit', '--no-fund'])
run(src, 'npm', ['--prefix', 'ui', 'run', 'build'])

const shim = join(src, 'shim/claude/shim.mjs')
const script = readFileSync(shim, 'utf8')
const marker = at('bridge-ran')
// build commits the clone with its bridge marked, builds it as the workflow
// does, and archives it and unpacks the archive under the build's name.
const build = (name, ref) => {
  // on the line after the shebang.
  writeFileSync(shim, script.replace('\n', `\nimport { writeFileSync as mark } from 'node:fs'; mark(${JSON.stringify(marker)}, '${name}');\n`))
  git('add', '-A')
  git('commit', '-qm', `rehearsal ${name}`)
  if (ref.startsWith('refs/tags/')) git('tag', ref.slice('refs/tags/'.length))
  const env = { CGO_ENABLED: '0', GOOS: 'linux', GOARCH: 'amd64', GITHUB_REF: ref, GITHUB_REF_NAME: ref.replace(/^refs\/\w+\//, ''), GITHUB_REPOSITORY: 'michaelquigley/mega' }
  const dir = at(name)
  mkdirSync(dir)
  run(src, 'go', ['build', '-ldflags', run(src, at('push/ci/ldflags.sh'), [], env).trim(), '-o', at('mega'), './cmd/mega'], env)
  run(dir, join(src, 'ci/archive.sh'), [at('mega'), at('push/ci/archive.sh')], env)
  run(dir, 'tar', ['-xzf', 'mega-linux-amd64.tar.gz'])
  const built = { name, mega: join(dir, 'mega'), bridge: readFileSync(shim), ...JSON.parse(readFileSync(join(dir, 'build.json'), 'utf8')) }
  console.log(`${name}: ${JSON.stringify({ version: built.version, commit: built.commit, ref: built.ref, target: built.target })}`)
  return built
}
const A = build('A', 'refs/heads/main')
const B = build('B', 'refs/heads/main')
run(join(src, 'shim/claude'), 'npm', ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--save-exact', `@anthropic-ai/claude-agent-sdk@${otherSDK}`])
const C = build('C', `refs/tags/${tag}`)
renameSync(src, at('src-out-of-reach'))

// push's config, where `make push` finds it as push's default.
const pushConfig = at('config/push/config.yaml')
writeFileSync(pushConfig, `depot: ${at('depot')}\ninstall_path: ${at('bin')}\nstate_dir: ${at('pushstate')}\nbuilds:\n  - name: mega\n`)
mkdirSync(at('depot'))
const installed = at('bin/mega')
const sync = () => run(scratch, 'push', ['sync', '--config', pushConfig])
const deliver = (b) => {
  run(scratch, 'push', ['vendor', b.mega, 'mega', '--version', b.version, '--config', pushConfig])
  sync()
  check(readFileSync(installed).equals(readFileSync(b.mega)), `${b.name} delivered: the installed file is the archive's, byte for byte`)
}

// the machine: the operator's own HOME and login, everything of mega's in
// scratch, and an npm that is counted.
const npm = run(scratch, 'bash', ['-c', 'command -v npm']).trim()
writeFileSync(at('npm/npm'), `#!/bin/sh\necho "$*" >>'${at('npm-calls')}'\nexec '${npm}' "$@"\n`, { mode: 0o755 })
writeFileSync(at('npm-calls'), '')
const npmCalls = () => readFileSync(at('npm-calls'), 'utf8').split('\n').filter(Boolean).length
const config = at('mega.yaml')
writeFileSync(config, `listen: 127.0.0.1:${port}\nname: rehearsal\ndata: ${at('data')}\nsnapshots:\n  keep: 0\n`)
const env = { ...process.env, PATH: `${at('npm')}:${process.env.PATH}`, XDG_CONFIG_HOME: at('config'), XDG_STATE_HOME: at('state'), XDG_DATA_HOME: at('share') }
const mega = (...args) => {
  const ran = spawnSync(installed, [...args, '--config', config], { cwd: at('bin'), env, encoding: 'utf8' })
  return { ok: ran.status === 0, said: `${ran.stdout}${ran.stderr}` }
}
let service = null
const start = async () => {
  const log = openSync(at('service.log'), 'a')
  service = spawn(installed, ['--config', config], { cwd: at('bin'), env, stdio: ['ignore', log, log] })
  await until('mega to answer', async () => (await fetch(`${url}/api/version`).catch(() => null))?.ok === true)
}
const stop = async () => {
  if (!service || service.exitCode !== null) return
  const exited = new Promise((r) => service.once('exit', r))
  service.kill('SIGINT')
  await exited
  service = null
}
const api = async (method, path, body) => {
  const r = await fetch(url + path, { method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  if (!r.ok) throw new Error(`${method} ${path}: ${r.status} ${await r.text()}`)
  return r.json()
}
let project
// claudeWorks has the bridge list the stored sessions, which leaves its
// letter, then has Claude answer in a new conversation, and compares the
// script installed beside the dependencies with the build's own.
const claudeWorks = async (b, when) => {
  rmSync(marker, { force: true })
  await api('GET', `/api/projects/${project}/discover?harness=claude`)
  const ran = existsSync(marker) ? readFileSync(marker, 'utf8') : 'none'
  const { id } = await api('POST', `/api/projects/${project}/conversations`, { harness: 'claude', model: 'haiku', prompt: 'Reply with the one word ready, and use no tools.' })
  let events = []
  await until('the turn to end', async () => (events = (await api('GET', `/api/conversations/${id}/events`)).events).some((e) => e.kind === 'turn_end'), 120000)
  const reply = events.filter((e) => e.kind === 'assistant').map((e) => e.text).join(' ')
  const same = readFileSync(at('data/claude/shim.mjs')).equals(b.bridge)
  check(ran === b.name && same && /ready/i.test(reply), `${when}: discovery ran bridge ${ran}, the installed script is ${same ? '' : 'not '}${b.name}'s, and Claude answers "${reply}"`)
}
const sdk = async () => (await api('GET', '/api/version')).claude_sdk

const browser = await chromium.launch()
try {
  deliver(A)
  const first = mega('setup', 'claude')
  check(first.ok && npmCalls() === 1, `A's setup runs npm once: ${first.said.trim().split('\n').at(-1)}`)
  await start()
  project = (await api('POST', '/api/projects', { name: 'rehearsal', checkout: fixture })).id
  await claudeWorks(A, 'A started')

  deliver(B)
  check(mega('version').said.includes(`version:  ${B.version}\n`), `beside the running A, mega version says ${B.version}`)
  const page = await browser.newPage()
  await page.goto(url)
  await page.locator('.side-foot .version-label').click()
  const dialog = page.locator('dialog[open]')
  await until('a build in the version dialog', async () => /v\d+\.\d+\.\d+/.test(await dialog.textContent()))
  const says = await dialog.textContent()
  check(says.includes(A.version) && !says.includes(B.version), `and its version dialog says ${A.version}`)
  await page.close()
  await claudeWorks(A, 'B installed, A still running')
  await stop()
  await start()
  await claudeWorks(B, 'restarted as B')
  check(npmCalls() === 1, 'with no npm')

  deliver(C)
  const remedy = `run \`mega setup claude --config '${config}' --data '${at('data')}'\``
  const c = mega('version').said
  check(c.includes(`version:  ${tag}\n`) && c.includes('are not the ones this build of mega needs') && c.includes(remedy), `beside the running B, C's mega version says ${tag} and to run setup`)
  const pinned = await sdk()
  await claudeWorks(B, 'C installed, B still running')
  await stop()
  const last = mega('setup', 'claude')
  check(last.ok && npmCalls() === 2, `C's setup runs npm again: ${last.said.trim().split('\n').at(-1)}`)
  await start()
  await claudeWorks(C, 'restarted as C')
  check(pinned !== otherSDK && (await sdk()) === otherSDK, `the SDK went from ${pinned} to ${otherSDK}`)
  await stop()
  const again = mega('setup', 'claude')
  check(again.ok && again.said.includes('nothing to do') && npmCalls() === 2, 'setup run again has nothing to do')

  // the operator's own route into the same depot.
  renameSync(at('src-out-of-reach'), src)
  run(src, 'make', ['push'], { XDG_CONFIG_HOME: at('config'), GOBIN: at('gobin') })
  sync()
  const said = mega('version').said
  check(readFileSync(installed).equals(readFileSync(at('gobin/mega'))) && said.includes(`version:  ${tag}\n`), `make push in the same depot: its build is installed, and says ${tag}`)
} finally {
  await browser.close()
  await stop()
}
if (failed === 0) rmSync(scratch, { recursive: true, force: true })
console.log(failed === 0 ? 'rehearsed, scratch removed' : `${failed} failed; see ${scratch}`)
process.exit(failed === 0 ? 0 : 1)
