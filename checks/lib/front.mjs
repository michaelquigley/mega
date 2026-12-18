// the HTTPS proxy in front of a check's central, in nginx's place: it ends TLS
// with a certificate made for this run, in the suite's scratch, and passes
// requests and WebSocket upgrades on as they came. a suite can take it down,
// or hold one answer or one upgrade on its way through. relay stands the same
// way between a machine and central's UDP port.
import { execFileSync } from 'node:child_process'
import { createSocket } from 'node:dgram'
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
  const answers = []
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
    const at = req.method === 'GET' ? answers.findIndex(({ path }) => path.test(req.url)) : -1
    const held = at < 0 ? null : answers.splice(at, 1)[0]
    const onward = request({ host: '127.0.0.1', port: to, method: req.method, path: req.url, headers: req.headers }, async (answer) => {
      if (held?.part === 'some') {
        // the first of the answer goes on, and no more is taken from central.
        res.writeHead(answer.statusCode, answer.headers)
        answer.once('data', (chunk) => {
          answer.pause()
          res.write(chunk)
          held.arrive(chunk.length)
        })
        res.on('close', () => {
          onward.destroy()
          held.release(answer.complete)
        })
        return
      }
      const chunks = []
      for await (const chunk of answer) chunks.push(chunk)
      const body = Buffer.concat(chunks)
      const sent = held?.part === 'half' ? body.length >> 1 : 0
      res.writeHead(answer.statusCode, answer.headers)
      if (held) {
        // central has answered, and the browser has the headers alone, or
        // half the body.
        res.flushHeaders()
        if (sent) res.write(body.subarray(0, sent))
        held.arrive()
        await held.released
      }
      res.end(body.subarray(sent))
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
    // holdAnswer keeps back the body of the next answer to a GET of path: all
    // of it, or, for part 'half', its second half. for part 'some' only the
    // first of it ever comes, and released settles when the browser gives it
    // up, with whether central had sent it all by then. holdUpgrade keeps back
    // the next WebSocket upgrade, before central sees it.
    holdAnswer: (path, part) => {
      const held = { ...hold(), path, part }
      answers.push(held)
      return held
    },
    holdStatus() {
      return this.holdAnswer(/^\/api\/session$/)
    },
    holdUpgrade: () => (upgrade = hold()),
    // streams is how many upgraded connections are open through it now.
    streams: () => streams.size,
    close: () => {
      for (const socket of sockets) socket.destroy()
      server.close()
    },
  }
}

// relay passes a machine's datagrams on to central's UDP port and back, and
// can lose them all for a while, as a network would.
export async function relay({ port, to }) {
  let down = false
  const onward = new Map()
  const inbound = createSocket('udp4')
  inbound.on('message', (message, from) => {
    const key = `${from.address}:${from.port}`
    if (!onward.has(key)) {
      const socket = createSocket('udp4')
      socket.on('message', (answer) => down || inbound.send(answer, from.port, from.address))
      onward.set(key, socket)
    }
    if (!down) onward.get(key).send(message, to, '127.0.0.1')
  })
  await new Promise((r, fail) => inbound.once('error', fail).bind(port, '127.0.0.1', r))
  return {
    lose: () => (down = true),
    restore: () => (down = false),
    close: () => {
      for (const socket of [inbound, ...onward.values()]) socket.close()
    },
  }
}
