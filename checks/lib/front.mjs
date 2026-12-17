// the HTTPS proxy in front of a check's central, in nginx's place: it ends TLS
// with a certificate made for this run, in the suite's scratch, and passes
// requests and WebSocket upgrades on as they came. a suite can take it down,
// or hold one status read or one upgrade on its way through.
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { request } from 'node:http'
import { createServer } from 'node:https'
import { connect } from 'node:net'
import { join } from 'node:path'

// certificate makes a key and a self-signed certificate for localhost in dir.
export function certificate(dir) {
  const key = join(dir, 'front-key.pem')
  const cert = join(dir, 'front-cert.pem')
  execFileSync(
    'openssl',
    ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', key, '-out', cert, '-days', '1', '-subj', '/CN=localhost', '-addext', 'subjectAltName=DNS:localhost'],
    { stdio: 'ignore' },
  )
  return { key, cert }
}

// a hold is one thing stopped on its way: arrived settles when it is there,
// and release lets it go on.
function hold() {
  let arrive, release
  const arrived = new Promise((r) => (arrive = r))
  const released = new Promise((r) => (release = r))
  return { arrived, released, arrive, release }
}

export async function front({ key, cert, port, to }) {
  let down = false
  let status = null
  let upgrade = null
  const sockets = new Set()
  const streams = new Set()
  const server = createServer({ key: readFileSync(key), cert: readFileSync(cert) })
  server.on('connection', (socket) => {
    if (down) {
      socket.destroy()
      return
    }
    sockets.add(socket)
    socket.on('close', () => sockets.delete(socket))
  })
  server.on('request', (req, res) => {
    const held = req.method === 'GET' && req.url === '/api/session' ? status : null
    if (held) status = null
    const onward = request({ host: '127.0.0.1', port: to, method: req.method, path: req.url, headers: req.headers }, async (answer) => {
      const body = []
      for await (const chunk of answer) body.push(chunk)
      res.writeHead(answer.statusCode, answer.headers)
      if (held) {
        // central has answered, and the browser has the headers alone.
        res.flushHeaders()
        held.arrive()
        await held.released
      }
      res.end(Buffer.concat(body))
    })
    onward.on('error', () => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' })
      res.end('central is not there')
    })
    req.pipe(onward)
  })
  server.on('upgrade', async (req, socket) => {
    socket.on('error', () => {})
    const held = upgrade
    if (held) {
      upgrade = null
      held.arrive()
      await held.released
    }
    streams.add(socket)
    socket.on('close', () => streams.delete(socket))
    const onward = connect(to, '127.0.0.1', () => {
      const headers = []
      for (let i = 0; i < req.rawHeaders.length; i += 2) headers.push(`${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}`)
      onward.write(`${req.method} ${req.url} HTTP/1.1\r\n${headers.join('\r\n')}\r\n\r\n`)
      socket.pipe(onward).pipe(socket)
    })
    onward.on('error', () => socket.destroy())
    onward.on('close', () => socket.destroy())
    socket.on('close', () => onward.destroy())
  })
  await new Promise((r, fail) => server.once('error', fail).listen(port, '127.0.0.1', r))
  return {
    // lose drops every connection and refuses more until restore.
    lose: () => {
      down = true
      for (const socket of sockets) socket.destroy()
    },
    restore: () => {
      down = false
    },
    // holdStatus keeps back the body of the next answer to a status read, and
    // holdUpgrade the next WebSocket upgrade, before central sees it.
    holdStatus: () => (status = hold()),
    holdUpgrade: () => (upgrade = hold()),
    // streams is how many upgraded connections are open through it now.
    streams: () => streams.size,
    close: () => {
      for (const socket of sockets) socket.destroy()
      server.close()
    },
  }
}
