// a real nginx in front of a check's central, configured with the server block
// docs/current/mega.md gives the operator ("Installing central"), so what is
// rehearsed is what is documented. the nginx is the machine's own, else the
// distribution's package, fetched and unpacked into the checks' scratch once
// and never installed. everything it writes, its temporary files included, is
// under the suite's scratch.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, watch, writeFileSync } from 'node:fs'
import { connect } from 'node:tls'
import { dirname, join } from 'node:path'
import { cannotRun, repo, until } from './mega.mjs'

// findNginx is an nginx to run: one on PATH or in /usr/sbin, else one unpacked
// from the distribution's package into root. one that cannot be had is a
// check that cannot run, with the reason.
export function findNginx(root) {
  const onPath = (process.env.PATH || '').split(':').map((d) => join(d, 'nginx'))
  const unpacked = join(root, 'nginx/usr/sbin/nginx')
  const found = [...onPath, '/usr/sbin/nginx', unpacked].find((p) => existsSync(p))
  if (found) return found
  const deb = join(root, 'nginx-deb')
  rmSync(deb, { recursive: true, force: true })
  mkdirSync(deb, { recursive: true })
  try {
    // apt checks what it fetches against the distribution's signed lists.
    execFileSync('apt-get', ['download', 'nginx'], { cwd: deb, stdio: 'pipe' })
    const file = readdirSync(deb).find((f) => f.endsWith('.deb'))
    execFileSync('dpkg', ['-x', join(deb, file), join(root, 'nginx')], { stdio: 'pipe' })
    execFileSync(unpacked, ['-v'], { stdio: 'pipe' })
  } catch (e) {
    cannotRun(`the rehearsal needs nginx, which is not installed here and could not be fetched with 'apt-get download nginx' and unpacked with 'dpkg -x' (${String(e.stderr || e.message).trim()}); install nginx, or put one on PATH`)
  }
  return unpacked
}

// documented is the nginx server block in the operator reference, the first
// after "### Installing central".
export function documented() {
  const guide = readFileSync(join(repo, 'docs/current/mega.md'), 'utf8')
  const m = /^### Installing central$[\s\S]*?^```nginx\n([\s\S]*?)^```$/m.exec(guide)
  if (!m) throw new Error('docs/current/mega.md has no nginx block under "### Installing central"')
  return m[1]
}

// nginx runs the documented block with this run's port, name, certificate and
// central in place of the example's, each replaced exactly once, so a block
// that changes shape fails here rather than rehearsing something else. its
// client body and proxy temporary directories are watched from the start:
// created lists every file nginx made in either, removed at once or not.
export async function nginx(t, { bin, port, key, cert, to }) {
  const dir = join(t.dir, 'nginx')
  const temp = (name) => join(dir, 'temp', name)
  for (const d of ['body', 'proxy', 'fastcgi', 'uwsgi', 'scgi']) mkdirSync(temp(d), { recursive: true })
  let server = documented()
  for (const [from, to_] of [
    [/^(\s*)listen 443 ssl;$/m, `$1listen 127.0.0.1:${port} ssl;`],
    [/^(\s*)server_name mega\.example\.com;$/m, '$1server_name localhost;'],
    [/^(\s*ssl_certificate\s+)\S+;$/m, `$1${cert};`],
    [/^(\s*ssl_certificate_key\s+)\S+;$/m, `$1${key};`],
  ]) {
    if (!from.test(server)) throw new Error(`the documented nginx block has no line like ${from}`)
    server = server.replace(from, to_)
  }
  if (server.split('proxy_pass http://127.0.0.1:6345;').length !== 3) throw new Error('the documented nginx block does not pass two locations to 127.0.0.1:6345')
  server = server.replaceAll('proxy_pass http://127.0.0.1:6345;', `proxy_pass http://127.0.0.1:${to};`)
  const conf = join(dir, 'nginx.conf')
  const errors = join(dir, 'error.log')
  writeFileSync(
    conf,
    [
      'daemon off;',
      'worker_processes 1;',
      `pid ${join(dir, 'nginx.pid')};`,
      `error_log ${errors} info;`,
      'events {}',
      'http {',
      `  access_log ${join(dir, 'access.log')};`,
      `  client_body_temp_path ${temp('body')};`,
      `  proxy_temp_path ${temp('proxy')};`,
      `  fastcgi_temp_path ${temp('fastcgi')};`,
      `  uwsgi_temp_path ${temp('uwsgi')};`,
      `  scgi_temp_path ${temp('scgi')};`,
      server.replace(/^/gm, '  '),
      '}',
      '',
    ].join('\n'),
  )
  const args = ['-p', dir, '-c', conf, '-e', errors]
  try {
    execFileSync(bin, [...args, '-t'], { stdio: 'pipe' })
  } catch (e) {
    throw new Error(`nginx refuses the documented block: ${String(e.stderr).trim()}`)
  }

  const created = []
  const watchers = ['body', 'proxy'].map((d) =>
    watch(temp(d), (event, name) => {
      if (event === 'rename' && name) created.push(`${d}/${name}`)
    }),
  )
  // in a process group of its own, so that a check that ends early takes the
  // workers with the master: a worker outlives a master killed alone, and
  // keeps the port.
  let running = spawn(bin, args, { stdio: 'ignore', detached: true })
  process.on('exit', () => {
    if (running) process.kill(-running.pid, 'SIGKILL')
  })
  await until('nginx to answer', () => served(port).then((s) => s !== null))
  return {
    conf,
    errors: () => (existsSync(errors) ? readFileSync(errors, 'utf8') : ''),
    // created is every name that appeared in either temporary directory.
    created: () => [...created],
    // served is the SHA-256 fingerprint of the certificate it serves now.
    served: () => served(port),
    // reload is what an operator's 'systemctl reload nginx' does.
    reload: () => process.kill(running.pid, 'SIGHUP'),
    stop: async () => {
      for (const w of watchers) w.close()
      const gone = new Promise((r) => running.once('exit', r))
      running.kill('SIGTERM')
      await gone
      running = null
    },
  }
}

// served is the fingerprint of the certificate on port, or null when nothing
// answers there over TLS.
function served(port) {
  return new Promise((r) => {
    const socket = connect({ host: '127.0.0.1', port, servername: 'localhost', rejectUnauthorized: false }, () => {
      r(socket.getPeerCertificate().fingerprint256)
      socket.end()
    })
    socket.on('error', () => r(null))
  })
}

// authority makes a certificate authority in dir, and leaf issues it a key and
// certificate for localhost, as an operator's CA would issue a renewal: the
// machines trust the authority, so a new leaf needs nothing of them.
export function authority(dir) {
  mkdirSync(dir, { recursive: true })
  const ca = { key: join(dir, 'ca-key.pem'), cert: join(dir, 'ca-cert.pem') }
  const ssl = (args) => execFileSync('openssl', args, { stdio: 'pipe' })
  ssl(['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', ca.key, '-out', ca.cert, '-days', '1', '-subj', '/CN=mega rehearsal CA'])
  let n = 0
  const leaf = (key, cert) => {
    n++
    const csr = join(dir, `leaf-${n}.csr`)
    const ext = join(dir, `leaf-${n}.ext`)
    writeFileSync(ext, 'subjectAltName=DNS:localhost\nbasicConstraints=CA:FALSE\nkeyUsage=digitalSignature\nextendedKeyUsage=serverAuth\n')
    mkdirSync(dirname(key), { recursive: true })
    ssl(['req', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-keyout', key, '-out', csr, '-subj', '/CN=localhost'])
    ssl(['x509', '-req', '-in', csr, '-CA', ca.cert, '-CAkey', ca.key, '-CAcreateserial', '-out', cert, '-days', '1', '-extfile', ext])
    const pem = readFileSync(cert, 'utf8')
    return {
      serial: execFileSync('openssl', ['x509', '-noout', '-serial'], { input: pem }).toString().trim().replace(/^serial=/, '').replace(/^0+/, '').toLowerCase(),
      fingerprint: execFileSync('openssl', ['x509', '-noout', '-fingerprint', '-sha256'], { input: pem }).toString().trim().replace(/^.*=/, ''),
    }
  }
  return { cert: ca.cert, leaf }
}
