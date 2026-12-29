// a central of a suite's own, and the machines that enroll with it, for the
// suites that check central's page: run as the suite's mega is, with scratch
// HOME and XDG directories, behind the HTTPS front (front.mjs), with a
// certificate made for the run. the machines are megas with the fakes, each
// with its own data, log and port.
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { certificate } from './front.mjs'
import { until, withMCP } from './mega.mjs'

export const username = 'the-operator'

// central makes one under the suite's scratch, to listen on port and be
// reached at frontPort. it starts nothing. its certificate is made for the
// run, unless tls gives a key, a certificate and the root the machines are to
// trust it by. it is the suite's binary unless bin names another, and lives in
// the scratch directory name.
export function central(t, { port: centralPort, frontPort, tls, bin = t.bin, name = 'central' }) {
  const origin = `https://localhost:${frontPort}`
  const dir = join(t.dir, name)
  mkdirSync(dir)
  const { key, cert, trust = cert } = tls ?? certificate(dir)
  const config = join(dir, 'central.yaml')
  const record = join(dir, 'data/record.yaml')
  writeFileSync(
    config,
    [`origin: ${origin}`, `listen: 127.0.0.1:${centralPort}`, `data: ${join(dir, 'data')}`, 'quic:', `  listen: 127.0.0.1:${centralPort}`, `  certificate: ${cert}`, `  key: ${key}`, ''].join('\n'),
  )
  const env = {
    ...process.env,
    HOME: join(t.dir, 'home'),
    XDG_STATE_HOME: join(t.dir, 'xdg/state'),
    XDG_CONFIG_HOME: join(t.dir, 'xdg/config'),
    XDG_DATA_HOME: join(t.dir, 'xdg/data'),
  }
  const setPassword = (to, name = username) =>
    spawnSync(bin, ['central', 'password', '--config', config], { env, input: `${name}\n${to}\n${to}\n`, encoding: 'utf8' })

  let running = null
  const out = openSync(join(dir, 'central.out'), 'a')
  // start runs bin, or another build on the same config and data.
  const start = async (build = bin) => {
    running = spawn(build, ['central', '--config', config], { env, stdio: ['ignore', out, out] })
    const started = running
    await until('central to answer', async () => {
      if (started.exitCode !== null) throw new Error(`central exited ${started.exitCode}; see ${dir}/central.out`)
      // any answer will do: it refuses a request that did not come by the front.
      return (await fetch(`http://127.0.0.1:${centralPort}/api/session`).catch(() => null)) !== null
    })
  }
  const stop = async () => {
    const stopping = running
    running = null
    const gone = new Promise((r) => stopping.once('exit', (code) => r(code)))
    stopping.kill('SIGINT')
    return gone
  }
  // ended waits for a central that stops by itself, as its page's Shut down
  // stops it, and gives its exit status.
  const ended = async () => {
    const stopping = running
    const code = stopping.exitCode ?? (await new Promise((r) => stopping.once('exit', r)))
    running = null
    return code
  }
  process.on('exit', () => running?.kill('SIGKILL'))

  // the machines: megas as the suite's own is, each with its data, log and
  // trust in this run's certificate, or the root tls named. ranger names the
  // Ranger binary of a machine of a suite that enables one, and mcp is its
  // MCP profiles (withMCP).
  const machine = (name, port, { types = [], bin: machineBin = bin, ranger, mcp = null } = {}) => {
    const at = join(t.dir, name)
    mkdirSync(at)
    const settings = join(at, 'mega.yaml')
    writeFileSync(
      settings,
      withMCP(readFileSync(join(t.dir, 'mega.yaml'), 'utf8'), mcp)
        .replace(/^listen: .*$/m, `listen: 127.0.0.1:${port}`)
        .replace(/^data: .*$/m, `data: ${join(at, 'data')}`)
        .replace(/^name: .*$/m, `name: ${name}`)
        .replace(/^(ranger:\n  enabled: true\n  binary: ).*$/m, (line, head) => (ranger ? `${head}${ranger}` : line)) + (types.length > 0 ? ['types:', ...types.map((type) => `  - ${type}`), ''].join('\n') : ''),
    )
    const its = { ...env, XDG_STATE_HOME: join(at, 'state'), SSL_CERT_FILE: trust }
    let running = null
    process.on('exit', () => running?.kill('SIGKILL'))
    const url = `http://127.0.0.1:${port}`
    return {
      url,
      // where its enrollment is kept, and the environment it runs in.
      enrollment: join(at, 'data/enrollment.yaml'),
      env: its,
      log: () => readFileSync(join(at, 'state/mega/mega.log'), 'utf8'),
      credential: () => /^credential: (\S+)$/m.exec(readFileSync(join(at, 'data/enrollment.yaml'), 'utf8'))[1],
      // start runs the machine's binary, or another build on its data.
      start: async (build = machineBin) => {
        running = spawn(build, ['--config', settings], { env: its, stdio: 'ignore' })
        running.exited = new Promise((r) => running.once('exit', (code) => r(code)))
        await until(`${name} to answer`, async () => (await fetch(`${url}/api/state`)).ok)
      },
      // ended waits for a mega that stops by itself, as a shutdown asked of
      // it from central stops it, and gives its exit status.
      ended: async () => {
        const code = await running.exited
        running = null
        return code
      },
      stop: async () => {
        const gone = new Promise((r) => running.once('exit', r))
        running.kill('SIGINT')
        await gone
        running = null
      },
      // through has the machine, stopped, reach central at another port, where
      // a relay stands.
      through: (other) => {
        const held = join(at, 'data/enrollment.yaml')
        writeFileSync(held, readFileSync(held, 'utf8').replace(/^(central: .*):\d+$/m, `$1:${other}`))
      },
      // the command as the page gives it, with the token pasted at its prompt.
      enroll: (command, token) => spawnSync(machineBin, [...command.split(' ').slice(1), '--config', settings], { env: its, input: `${token}\n`, encoding: 'utf8' }),
    }
  }

  return { origin, key, cert, config, record, env, setPassword, start, stop, ended, machine }
}
