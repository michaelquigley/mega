// the plumbing every browser check shares: a scratch mega on a scratch port,
// with scratch data, scratch XDG directories and a scratch HOME, running the
// committed fakes in place of the harnesses; the browser; and the steps.
//
//   import { suite } from './lib/mega.mjs'
//   const t = await suite('requests')
//   ... t.check(ok, 'what it shows') ...
//   await t.done()
//
// a suite is its steps and nothing else. everything it writes goes under its
// scratch directory, MEGA_CHECKS_DIR/<suite> (default $TMPDIR/mega-checks),
// emptied first and left afterwards for its log and screenshots. the binary
// is MEGA_CHECK_BIN, or one built into the scratch directory. the port is
// MEGA_CHECK_PORT, default 18470; 6342, the operator's default, and 8470, the
// default before 2026-11-18, are refused.
import { execFileSync, spawn } from 'node:child_process'
import { createConnection } from 'node:net'
import { existsSync, mkdirSync, openSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

export const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')

// tested is a harness's tested range as mega says it, "2.1.318 to 2.1.326",
// read from harness.Tested in the source the check builds from, so that a
// range `make e2e` widens needs no change in the checks.
export function tested(harness) {
  const name = { claude: 'Claude', codex: 'Codex', pi: 'Pi' }[harness]
  const source = readFileSync(join(repo, 'internal/harness/versions.go'), 'utf8')
  const m = new RegExp(`model\\.Harness${name}:\\s*\\{Low: "([^"]+)", High: "([^"]+)"\\}`).exec(source)
  if (!m) throw new Error(`harness.Tested names no range for ${harness}`)
  return `${m[1]} to ${m[2]}`
}

// exit codes the runner reads: a failed step, and a check that could not run.
export const FAILED = 1
export const CANNOT_RUN = 3

// cannotRun stops a check that could not even start, saying why.
export function cannotRun(why) {
  console.error(`cannot run: ${why}`)
  process.exit(CANNOT_RUN)
}

// browserPath is the Chromium the pinned Playwright drives. a missing browser
// is a failure with the command that installs it, never a silent skip.
export function browserPath() {
  const path = chromium.executablePath()
  if (!existsSync(path)) {
    cannotRun(`the Chromium build Playwright expects is not installed (${path}); run 'make checks-browser' once`)
  }
  return path
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// until waits on a condition, checking it every 50 ms, and fails with what it
// waited for when the condition never holds. it is the only wait a check
// uses: never a fixed delay.
export async function until(what, pred, ms = 20000) {
  const end = Date.now() + ms
  let last
  while (Date.now() < end) {
    try {
      if (await pred()) return
    } catch (e) {
      last = e
    }
    await sleep(50)
  }
  throw new Error(`timed out waiting for ${what}${last ? ` (last error: ${last.message})` : ''}`)
}

// rowRoom is the room either side of a pop-out menu's row, to the inside
// edge of what scrolls it, or of the menu where nothing in it scrolls, which the menus share, 10px (index.css); whether
// that scrolls now; and how far its right edge sits from the menu's inside
// edge, 0 when a scroll bar would be at the menu's edge, past the room.
export function rowRoom(row) {
  return row.evaluate((r) => {
    // what scrolls the row inside the menu, or the menu itself.
    const menu = r.closest('.pop-out-panel, .menu, .path-list')
    let scroller = r.parentElement
    while (scroller !== menu && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) scroller = scroller.parentElement
    const box = r.getBoundingClientRect()
    const s = scroller.getBoundingClientRect()
    const m = menu.getBoundingClientRect()
    const inner = s.left + scroller.clientLeft
    return {
      left: Math.round(box.left - inner),
      right: Math.round(inner + scroller.clientWidth - box.right),
      scrolls: scroller.scrollHeight > scroller.clientHeight,
      edge: scroller === menu ? 0 : Math.round(m.right - menu.clientLeft - s.right),
    }
  })
}

// ringPlaces is where the middle of each of a ring's segments sits, in the
// order drawn, as a share of the circle clockwise from the top: 0.25 is the
// right, 0.75 the left. ringOrder is where n segments sit when the first ends
// at the top and the rest follow clockwise.
export function ringPlaces(ring) {
  return ring.locator('path.ring-segment').evaluateAll((paths) =>
    paths.map((path) => {
      const { x, y } = path.getPointAtLength(path.getTotalLength() / 2)
      return Number(((Math.atan2(x - 11, 11 - y) / (2 * Math.PI) + 1) % 1).toFixed(3))
    }),
  )
}
export const ringOrder = (n) => Array.from({ length: n }, (_, i) => Number((((i - 0.5) / n + 1) % 1).toFixed(3)))
export const ringPlaced = (places) => places.length > 1 && ringOrder(places.length).every((at, i) => Math.abs(at - places[i]) < 0.005)

// the room every pop-out menu's rows share.
export const roomOK = (room) => room.left === 10 && room.right === 10 && room.edge === 0

// both footers give the connection glyph its state as an accessible name.
export async function footStatus(page) {
  return page.locator('.side-foot .stream[role="img"]').evaluateAll(([status]) =>
    status?.querySelector('svg') && !status.textContent ? status.getAttribute('aria-label') : null)
}

// check the Material file itself, the rendered tone and size, and the title
// in both layouts. leave the page in the layout it started in.
export async function checkFootStatus(t, page, label, material, tone, { name, wait = [] } = {}) {
  const svg = readFileSync(join(repo, 'ui/node_modules/@material-design-icons/svg', `${material}.svg`), 'utf8')
  const host = `mega${name ? ` ${name}` : ''} at ${new URL(t.url).host}`
  const layouts = await page.locator('nav.rail').count() ? ['collapsed', 'expanded'] : ['expanded', 'collapsed']
  const footerIn = (layout) => page.locator(`nav.${layout === 'collapsed' ? 'rail' : 'sidebar'} .side-foot`)
  for (const layout of layouts) {
    const footer = footerIn(layout)
    const status = footer.getByRole('img', { name: label, exact: true })
    await status.waitFor()
    const actual = await status.evaluate((e, { svg, tone }) => {
      const pathData = (icon) => [...icon.querySelectorAll('path')].map((path) => path.getAttribute('d')).join('|')
      const expected = new DOMParser().parseFromString(svg, 'image/svg+xml')
      const icon = e.querySelector('svg')
      const color = document.createElement('span')
      color.style.color = tone
      e.append(color)
      const sameColor = getComputedStyle(icon.querySelector('path')).fill === getComputedStyle(color).color
      color.remove()
      const { width, height } = icon.getBoundingClientRect()
      return {
        matches: pathData(icon) === pathData(expected) && sameColor && width === 16 && height === 16 && !e.textContent,
        title: e.title,
        description: e.getAttribute('aria-description'),
      }
    }, { svg, tone })
    const [state, address, ...waits] = actual.title.split('\n')
    t.check(
      actual.matches && state === label && address === host
        && actual.description === [address, ...waits].join('\n')
        && wait.every((pattern) => waits.some((line) => pattern.test(line))),
      `${layout} footer: ${label} uses the 16px ${material} glyph, with title "${actual.title.replaceAll('\n', ' / ')}"`,
    )
    await page.keyboard.press('Control+Quote')
  }
  await footerIn(layouts[0]).waitFor()
}

// suite sets up a check: its scratch directory, the binary, the fakes, the
// service and the browser.
//
// { bare: true } sets up a newcomer's machine instead: no fakes, no Claude
// settings, a config that names no harness path, so mega looks where its
// defaults say, and a PATH, mega's own and the scratch HOME's profile, that
// holds this node, the fake npm and the system directories and no harness.
// Claude's bridge is the one mega manages, which waits for `mega setup
// claude`. nothing a bare suite starts can reach a real harness, since none
// can be found.
const systemPath = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'
// { tz } runs the service in that time zone, with TZ, so a suite can give
// its pages another and check that times are said in the service's.
// { searchDirs } names directories beyond the checkout for the reply box's @
// search (path_search.directories), written as given, ~ for the suite's
// scratch HOME. { megaName } is what the service is called on its pages,
// mega-check by default, so the machine's own hostname never lands in a
// screenshot or a step; false leaves it out of the config, for a step about
// the default, which must print and save nothing that shows it.
// { projectsRoot } is where the register dialog's folder picker starts,
// projects_root, written as given, ~ for the suite's scratch HOME.
// { types } are the types the config names, for a suite that needs one of
// the operator's own; none leaves the config's default.
// reserved is whether a port is the operator's mega's: 6342, the default,
// or 8470, the default before 2026-11-18, which a mega not yet restarted may
// still serve. no suite serves on either.
const reserved = (port) => port === 6342 || port === 8470

// reconnectable lets a check drop a page's stream, as a network blip would,
// without stopping the service, so pending requests stay pending. the
// state read the page makes on reconnecting is held until catchUp, so
// the page is connected and catching up for as long as the check needs.
// install it before the page loads. watch, when given, is text the page
// itself counts the stream frames holding, as it receives them.
export async function reconnectable(p, { watch } = {}) {
  let current = null
  let held = null
  // a read made after catchUp, while the route is still being taken away,
  // goes straight through.
  const hold = (route) => (held ? held.push(route) : route.continue())
  // dropping, when set, is a test of a frame the service sends that the page
  // never receives; holding, a test of a frame kept back until deliver, and
  // with it the service's close of that stream. every other frame is
  // forwarded as it comes, and given lists each frame the page was given.
  let dropping = null
  let holding = null
  let heldFrames = []
  let heldClose = null
  const given = []
  // a close is passed on with the service's code and reason, as the route
  // passes it on by itself while no handler is set.
  const closePage = (ws, code, reason) => ws.close({ code, reason })
  await p.routeWebSocket(/\/api\/stream/, (ws) => {
    const server = ws.connectToServer()
    server.onMessage((message) => {
      const frame = String(message)
      if (dropping && dropping(frame)) return
      if (holding && holding(frame)) {
        heldFrames.push({ ws, message })
        return
      }
      ws.send(message)
      given.push(frame)
    })
    server.onClose((code, reason) => {
      if (holding) heldClose = { ws, code, reason }
      else closePage(ws, code, reason)
    })
    current = ws
  })
  // the page's own count of frames it was given holding watch: a listener on
  // the stream it opens, added before the page's own handler, so once the
  // count is seen the page has handled that frame.
  if (watch) {
    await p.addInitScript((watch) => {
      window.__watched = 0
      const Socket = window.WebSocket
      window.WebSocket = class extends Socket {
        constructor(...args) {
          super(...args)
          this.addEventListener('message', (message) => {
            if (String(message.data).includes(watch)) window.__watched++
          })
        }
      }
    }, watch)
  }
  return {
    // dropFrames keeps the frames for which test is true from the page, from
    // now on; null forwards everything again.
    dropFrames(test) {
      dropping = test
    },
    // holdFrames keeps back the frames for which test is true, and the
    // service's close of their stream, so the page stays connected until
    // deliver.
    holdFrames(test) {
      holding = test
    },
    // heldFrames is how many frames are kept back.
    heldFrames: () => heldFrames.length,
    // deliverFrames gives the page the frames kept back, still holding the
    // close and any frame like them after.
    deliverFrames() {
      for (const { ws, message } of heldFrames) {
        ws.send(message)
        given.push(String(message))
      }
      heldFrames = []
    },
    // deliver gives the page the frames kept back, then the close if the
    // service has closed, and holds nothing more.
    deliver() {
      holding = null
      this.deliverFrames()
      if (heldClose) closePage(heldClose.ws, heldClose.code, heldClose.reason)
      heldClose = null
    },
    // received is how many frames holding watch the page has handled.
    received: () => p.evaluate(() => window.__watched),
    // given is how many frames for which test is true the page was given.
    given: (test) => given.filter(test).length,
    // hold holds the page's state reads from now on, with the stream left
    // as it is: for a stream that drops by itself, as when the service stops.
    async hold() {
      held = []
      await p.route('**/api/state', hold)
    },
    // drop closes the page's end of the stream and holds the reads after it.
    async drop() {
      await this.hold()
      await current.close({ code: 4000, reason: 'dropped by the check' })
    },
    // held is how many state reads wait.
    held: () => held?.length ?? 0,
    // releaseOne lets the oldest held read go, and holds those after it.
    async releaseOne() {
      const route = held?.shift()
      if (route) await route.continue().catch(() => undefined)
    },
    // catchUp lets the held reads go, and the ones after them.
    async catchUp() {
      const waiting = held ?? []
      held = null
      await p.unroute('**/api/state', hold)
      for (const route of waiting) await route.continue().catch(() => undefined)
    },
  }
}

// checkPort is the port a suite serves on: MEGA_CHECK_PORT, else 18470.
export const checkPort = () => Number(process.env.MEGA_CHECK_PORT || 18470)

// requireScratchPort ends the run, as cannotRun does, unless a port a suite
// would start another mega on beyond its own is free to: not one of the
// operator's, and nothing already answering there, where the scratch mega
// would fail to bind and a step would read whatever does. call it before
// suite() starts anything, so ending the run leaves nothing behind.
export async function requireScratchPort(port) {
  if (reserved(port)) {
    cannotRun(`port ${port} is the operator’s mega, the default or the one before it; checks use others (MEGA_CHECK_PORT)`)
  }
  // free only when a connection is refused: a listener that answers, in any
  // protocol, or no answer at all within a second, is not.
  const outcome = await new Promise((done) => {
    const socket = createConnection({ host: '127.0.0.1', port })
    const end = (result) => {
      socket.destroy()
      done(result)
    }
    socket.setTimeout(1000)
    socket.once('connect', () => end('taken'))
    socket.once('timeout', () => end('no answer'))
    socket.once('error', (error) => end(error.code === 'ECONNREFUSED' ? 'free' : (error.code ?? 'an error')))
  })
  if (outcome === 'taken') {
    cannotRun(`something already listens on 127.0.0.1:${port}, which a check would start a mega on; stop it, or set MEGA_CHECK_PORT`)
  }
  if (outcome !== 'free') {
    cannotRun(`127.0.0.1:${port}, which a check would start a mega on, could not be shown to be free (${outcome}); set MEGA_CHECK_PORT`)
  }
  return port
}

// withMCP is a mega.yaml's text with these MCP profiles in place of any it
// has: { profiles: { name: [server, ...] }, default: name }, or null for none.
// every server is /bin/false, which the fakes name and never start.
export function withMCP(text, mcp) {
  const without = text.replace(/^mcp:\n(?:  .*\n)*/m, '')
  if (!mcp) return without
  const servers = [...new Set(Object.values(mcp.profiles).flat())]
  return `${without}${[
    'mcp:',
    '  servers:',
    ...servers.map((server) => `    ${server}: { command: /bin/false }`),
    '  profiles:',
    ...Object.entries(mcp.profiles).map(([name, members]) => `    ${JSON.stringify(name)}: [${members.join(', ')}]`),
    ...(mcp.default ? [`  default: ${JSON.stringify(mcp.default)}`] : []),
  ].join('\n')}\n`
}

// ranger enables the Ranger the mega runs, with its binary at
// <dir>/ranger/bin/ranger, where the suite installs one (lib/ranger.mjs).
export async function suite(name, { bare = false, tz, searchDirs = [], megaName = 'mega-check', projectsRoot, types = [], ranger = false, mcp = null } = {}) {
  const port = checkPort()
  if (reserved(port)) {
    cannotRun(`port ${port} is the operator’s mega, the default or the one before it; checks use another (MEGA_CHECK_PORT)`)
  }
  // the port is asked before the scratch is emptied: a suite that will not
  // run must not take the scratch of one running there.
  await requireScratchPort(port)
  const url = `http://127.0.0.1:${port}`
  const root = resolve(process.env.MEGA_CHECKS_DIR || join(tmpdir(), 'mega-checks'))
  const dir = join(root, name)
  rmSync(dir, { recursive: true, force: true })
  for (const d of ['checkouts', 'data', 'shots', 'fakeshim', 'home', 'xdg/state', 'xdg/config', 'xdg/data', 'claudecfg']) {
    mkdirSync(join(dir, d), { recursive: true })
  }
  const chrome = browserPath()

  let bin = process.env.MEGA_CHECK_BIN
  if (!bin) {
    bin = join(root, 'mega')
    if (!existsSync(join(repo, 'ui/dist/index.html')) || !existsSync(join(repo, 'shim/claude/node_modules'))) {
      cannotRun("the UI build or the shim's dependencies are missing; run 'make checks', which builds them")
    }
    execFileSync('go', ['build', '-o', bin, './cmd/mega'], { cwd: repo, stdio: 'inherit' })
  }
  if (!existsSync(bin)) {
    cannotRun(`no mega binary at ${bin}`)
  }

  const config = join(dir, 'mega.yaml')
  const snapshots = process.env.MEGA_CHECK_DISABLE_SNAPSHOTS === '1' ? ['snapshots:', '  keep: 0'] : []
  let servicePath = process.env.PATH
  if (bare) {
    // node, with the fake npm (shim/claude/fake/npm), in a directory of its
    // own: the one node is installed in may hold harnesses installed with
    // npm -g. the scratch HOME's profile puts it on PATH, as a newcomer's own
    // profile would, and holds nothing else; there are no Claude settings.
    mkdirSync(join(dir, 'bin'))
    symlinkSync(process.execPath, join(dir, 'bin/node'))
    symlinkSync(join(repo, 'shim/claude/fake/npm'), join(dir, 'bin/npm'))
    servicePath = `${join(dir, 'bin')}:${systemPath}`
    writeFileSync(join(dir, 'home/.profile'), `export PATH="${join(dir, 'bin')}:$PATH"\n`)
    writeFileSync(
      config,
      [`listen: 127.0.0.1:${port}`, `data: ${join(dir, 'data')}`, ...(megaName ? [`name: ${megaName}`] : []), ...snapshots, 'environment:', '  shell: /bin/bash', ''].join('\n'),
    )
  } else {
    // the fake claude shim, beside the real shim's dependencies, since mega's
    // preflight checks for the sdk; the fake codex is run where it is.
    symlinkSync(join(repo, 'shim/claude/fake/shim.mjs'), join(dir, 'fakeshim/shim.mjs'))
    symlinkSync(join(repo, 'shim/claude/node_modules'), join(dir, 'fakeshim/node_modules'))

    // a scratch HOME: project environments resolve through a login shell from
    // it, so the operator's shell start-up files and Claude settings are never
    // read. its profile puts this node, which the fakes run on, on PATH.
    writeFileSync(join(dir, 'home/.profile'), `export PATH="${dirname(process.execPath)}:$PATH"\n`)
    // the scratch Claude settings, both where the override points Claude and in
    // the scratch HOME, name an effort level, as Michael's do: claude's model
    // list names no default effort, so a new conversation copies this one.
    // they name no model and no mode, so a new conversation copies the list's
    // default model and the manual mode.
    const claudeSettings = JSON.stringify({ effortLevel: 'medium' }) + '\n'
    writeFileSync(join(dir, 'claudecfg/settings.json'), claudeSettings)
    mkdirSync(join(dir, 'home/.claude'), { recursive: true })
    writeFileSync(join(dir, 'home/.claude/settings.json'), claudeSettings)
    writeFileSync(
      config,
      [
        `listen: 127.0.0.1:${port}`,
        `data: ${join(dir, 'data')}`,
        ...(megaName ? [`name: ${megaName}`] : []), ...snapshots,
        'claude:',
        '  node: node',
        `  shim: ${join(dir, 'fakeshim')}`,
        '  executable: /bin/false',
        'codex:',
        `  binary: ${join(repo, 'internal/harness/codex/fake/codex')}`,
        'pi:',
        `  binary: ${join(repo, 'internal/harness/pi/fake/pi')}`,
        'environment:',
        '  shell: /bin/bash',
        ...(searchDirs.length > 0 ? ['path_search:', '  directories:', ...searchDirs.map((d) => `    - ${d}`)] : []),
        ...(projectsRoot ? [`projects_root: ${projectsRoot}`] : []),
        ...(types.length > 0 ? ['types:', ...types.map((type) => `  - ${type}`)] : []),
        ...(ranger ? ['ranger:', '  enabled: true', `  binary: ${join(dir, 'ranger/bin/ranger')}`] : []),
        '',
      ].join('\n'),
    )
  }

  // setMCP writes the config's MCP profiles, for the next start.
  const setMCP = (next) => writeFileSync(config, withMCP(readFileSync(config, 'utf8'), next))
  if (mcp) setMCP(mcp)

  const steps = { passed: 0, failed: [] }
  const say = (s) => console.log(`[${new Date().toISOString().slice(11, 19)}] ${s}`)
  const check = (ok, what) => {
    say(`${ok ? 'ok  ' : 'FAIL'} ${what}`)
    if (ok) steps.passed++
    else steps.failed.push(what)
  }
  // must is a step the suite cannot go past when it fails: before any Allow,
  // what is about to be allowed is checked with it, so nothing unexpected is
  // ever approved.
  const must = (ok, what) => {
    check(ok, what)
    if (!ok) throw new Error(`stopped before going on: ${what}`)
  }

  // the service, which a suite may stop and start again on the same data.
  let svc = null
  let exited = null
  const log = openSync(join(dir, 'service.log'), 'a')
  const answers = async () => {
    try {
      return (await fetch(`${url}/api/state`)).ok
    } catch {
      return false
    }
  }
  const start = async () => {
    if (await answers()) {
      cannotRun(`something already answers at ${url}; stop it, or set MEGA_CHECK_PORT`)
    }
    svc = spawn(bin, ['--config', config], {
      stdio: ['ignore', log, log],
      env: {
        ...process.env,
        PATH: servicePath,
        HOME: join(dir, 'home'),
        XDG_STATE_HOME: join(dir, 'xdg/state'),
        XDG_CONFIG_HOME: join(dir, 'xdg/config'),
        XDG_DATA_HOME: join(dir, 'xdg/data'),
        ...(tz ? { TZ: tz } : {}),
      },
    })
    exited = new Promise((r) => svc.once('exit', (code, signal) => r({ code, signal })))
    let gone = false
    exited.then(() => (gone = true))
    await until('the service to answer', async () => {
      if (gone) throw new Error(`the service exited at start; see ${join(dir, 'service.log')}`)
      return answers()
    }, 30000)
  }
  // stop asks the service to stop as a terminal's Ctrl+C does and waits for
  // it to exit; one that will not is killed and counted as a failure.
  const stop = async () => {
    if (!svc) return
    const running = svc
    svc = null
    if (running.exitCode === null && running.signalCode === null) {
      running.kill('SIGINT')
    }
    const settled = await Promise.race([exited, sleep(30000).then(() => null)])
    if (!settled) {
      running.kill('SIGKILL')
      check(false, 'the service stopped within 30 s of SIGINT')
    }
  }
  // stopped waits for a service that was asked to stop some other way (a
  // shutdown from the page) to exit, and reports how it ended.
  const stopped = async (ms = 30000) => {
    if (!svc) return null
    const settled = await Promise.race([exited, sleep(ms).then(() => null)])
    if (settled) svc = null
    return settled
  }
  await start()

  const api = async (method, path, body) => {
    const r = await fetch(url + path, { method, headers: { 'Content-Type': 'application/json', Origin: url }, body: body ? JSON.stringify(body) : undefined })
    const text = await r.text()
    return { status: r.status, body: text ? JSON.parse(text) : null }
  }
  const readState = async () => (await api('GET', '/api/state')).body
  const projectOf = async (id) => (await readState()).projects.find((p) => p.id === id)
  const convOf = async (id) => (await readState()).conversations.find((c) => c.id === id)

  // checkout makes a scratch checkout, a git repository when asked.
  const checkout = (name, { git = false } = {}) => {
    const path = join(dir, 'checkouts', name)
    mkdirSync(path, { recursive: true })
    if (git) {
      execFileSync('git', ['init', '-q'], { cwd: path })
    }
    return path
  }
  // register adds a project. unless asked not to, it gives the project the
  // override activation that points Claude at the scratch settings, since
  // mega's own environment does not reach what it starts.
  const register = async (name, path, { override = true } = {}) => {
    const r = await api('POST', '/api/projects', { name, checkout: path })
    if (r.status !== 201) throw new Error(`registering ${name}: ${r.status} ${JSON.stringify(r.body)}`)
    if (override) {
      const o = await api('PUT', `/api/projects/${r.body.id}/environment/override`, { activate: `export CLAUDE_CONFIG_DIR=${join(dir, 'claudecfg')}` })
      if (o.status !== 200) throw new Error(`overriding ${name}'s environment: ${o.status} ${JSON.stringify(o.body)}`)
    }
    return r.body
  }
  // launch starts a conversation and waits until its first turn has ended.
  const launch = async (projectId, harness, prompt, extra = {}) => {
    const r = await api('POST', `/api/projects/${projectId}/conversations`, { harness, prompt, ...extra })
    if (r.status !== 201) throw new Error(`launching: ${r.status} ${JSON.stringify(r.body)}`)
    return r.body
  }
  // idle waits for a conversation to finish its turn: running, with no turn
  // open and no prompt after its last recorded turn end. the harness opens
  // the turn a moment after the prompt, so no turn open alone can be that
  // moment.
  const idle = (id) =>
    until(`conversation ${id} to finish its turn`, async () => {
      const c = await convOf(id)
      if (!c || c.state !== 'running' || c.turn_active) return false
      const evs = (await api('GET', `/api/conversations/${id}/events?turns=1`)).body?.events ?? []
      const prompt = evs.findLastIndex((e) => e.kind === 'user')
      return prompt < 0 || evs.findLastIndex((e) => e.kind === 'turn_end') > prompt
    })

  // pages share one browser; each records page errors and any request that
  // leaves loopback.
  const browser = await chromium.launch({ executablePath: chrome })
  const errors = []
  const offsite = []
  const consoleErrors = []
  const pages = []
  // timezoneId gives the page a zone of its own, as a hardened browser that
  // tells a page it is in UTC does.
  // scale draws the page at that many device pixels to one, for a
  // screenshot of something small enough to need a closer look.
  // fixtureTLS accepts the certificate a suite made for itself (lib/front.mjs).
  // beside opens another tab of that page's browser, with its cookies.
  const page = async ({ width = 1280, height = 900, colorScheme = 'light', init, initArg, timezoneId, scale, fixtureTLS = false, beside } = {}) => {
    const ctx = beside
      ? beside.context()
      : await browser.newContext({ viewport: { width, height }, colorScheme, ignoreHTTPSErrors: fixtureTLS, ...(timezoneId ? { timezoneId } : {}), ...(scale ? { deviceScaleFactor: scale } : {}) })
    if (init) await ctx.addInitScript(init, initArg)
    const p = await ctx.newPage()
    pages.push(p)
    p.on('pageerror', (e) => errors.push(`${e}${e.stack ? `\n${e.stack}` : ''}`))
    p.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text())
    })
    p.on('request', (r) => {
      const u = r.url()
      // any mega a suite starts serves on loopback; firstrun starts more
      // than one, on ports of their own.
      // the central suite's HTTPS front end is on localhost.
      if (/^(https|wss):\/\/localhost:/.test(u)) return
      if (!u.startsWith('http://127.0.0.1:') && !u.startsWith('ws://127.0.0.1:') && !u.startsWith('data:')) offsite.push(u)
    })
    return p
  }
  const shot = (p, name) => p.screenshot({ path: join(dir, 'shots', `${name}.png`), fullPage: true })

  // done closes everything, adds the page-wide checks, prints the summary the
  // runner reads, and exits.
  const done = async () => {
    check(errors.length === 0, `no page errors${errors.length ? `: ${errors.join('; ')}` : ''}`)
    check(offsite.length === 0, `nothing fetched off 127.0.0.1${offsite.length ? `: ${offsite.join(', ')}` : ''}`)
    await browser.close().catch(() => {})
    await stop()
    const total = steps.passed + steps.failed.length
    say(steps.failed.length ? `${steps.failed.length} of ${total} steps failed` : `all ${total} steps passed`)
    console.log(`RESULT ${JSON.stringify({ suite: name, steps: total, failed: steps.failed.length })}`)
    process.exit(steps.failed.length ? FAILED : 0)
  }

  // a crash ends the check as a failure, the service stopped first.
  // each open page is saved as it stood, a screenshot and its text, so a
  // crash can be read afterwards.
  process.on('uncaughtException', async (e) => {
    console.log(`crashed: ${e.stack}`)
    steps.failed.push(`crashed: ${e.message}`)
    if (errors.length) console.log(`page errors:\n${errors.join('\n')}`)
    if (consoleErrors.length) console.log(`console errors:\n${consoleErrors.join('\n')}`)
    for (const [i, p] of pages.entries()) {
      if (p.isClosed()) continue
      await p.screenshot({ path: join(dir, 'shots', `crash-${i}.png`), fullPage: true, timeout: 5000 }).catch(() => {})
      const text = await p.evaluate(() => document.body.innerText).catch((err) => `(unreadable: ${err.message})`)
      writeFileSync(join(dir, `crash-${i}.txt`), `${p.url()}\n\n${text}\n`)
      console.log(`page ${i} (${p.url()}) saved to crash-${i}.png and crash-${i}.txt`)
    }
    await browser.close().catch(() => {})
    await stop()
    console.log(`RESULT ${JSON.stringify({ suite: name, steps: steps.passed + steps.failed.length, failed: steps.failed.length })}`)
    process.exit(FAILED)
  })
  process.on('unhandledRejection', (e) => {
    throw e
  })

  return {
    name,
    url,
    port,
    dir,
    repo,
    // the binary, its config, and mega's own PATH, for a step that runs
    // another mega beside the suite's.
    bin,
    config,
    setMCP,
    servicePath,
    say,
    check,
    must,
    until,
    api,
    readState,
    projectOf,
    convOf,
    checkout,
    register,
    launch,
    idle,
    page,
    shot,
    start,
    stop,
    stopped,
    done,
  }
}
