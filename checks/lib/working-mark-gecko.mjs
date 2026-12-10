// Run the working mark in a local Firefox-family browser through geckodriver.
import { spawn } from 'node:child_process'
import { once } from 'node:events'

export async function checkGeckoWorkingMark(t, conversationId) {
  const driver = spawn(process.env.MEGA_CHECK_GECKODRIVER, ['--port', '0', '--profile-root', t.dir], {
    env: { ...process.env, HOME: `${t.dir}/home`, TMPDIR: t.dir },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(driver, 'spawn')
  const exited = once(driver, 'exit')
  let address
  driver.stdout.on('data', (chunk) => {
    address ??= /Listening on (127\.0\.0\.1:\d+)/.exec(chunk.toString())?.[1]
  })
  let session
  const request = async (method, path, body) => {
    const response = await fetch(`http://${address}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      ...(body ? { body: JSON.stringify(body) } : {}),
    })
    const { value } = await response.json()
    if (!response.ok) throw new Error(value.message)
    return value
  }
  const start = async (reduce) => {
    const prefs = { 'ui.prefersReducedMotion': reduce ? 1 : 0 }
    // LibreWolf masks this preference with fingerprinting resistance. Let
    // the reduced-motion test's scratch profile report the requested value.
    if (reduce) prefs['privacy.resistFingerprinting'] = false
    const firefox = { args: ['-headless'], prefs }
    if (process.env.MEGA_CHECK_GECKO_BINARY) firefox.binary = process.env.MEGA_CHECK_GECKO_BINARY
    const { sessionId } = await request('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': firefox } } })
    session = `/session/${sessionId}`
    await request('POST', `${session}/url`, { url: `${t.url}/#/c/${conversationId}` })
  }
  const sample = () => request('POST', `${session}/execute/sync`, {
    args: [conversationId],
    script: `
      const row = document.querySelector('[data-conversation="' + arguments[0] + '"] .mark-running');
      const path = row?.querySelector('.working-shape path');
      if (!path) return null;
      return {
        width: path.getBBox().width,
        animated: Boolean(path.querySelector('animate')),
        stale: row.classList.contains('mark-stale'),
        reducedMotion: matchMedia('(prefers-reduced-motion: reduce)').matches,
      };
    `,
  })
  try {
    await t.until('geckodriver listening', () => address)
    await start(true)
    await t.until('Gecko holds the infinity under reduced motion', async () => {
      const shape = await sample()
      return shape?.reducedMotion && shape.width === 14 && !shape.animated
    })
    t.check(true, 'Gecko holds the infinity under reduced motion')
    await request('DELETE', session)
    session = undefined
    await start(false)
    await t.until('Gecko draws the working path', async () => (await sample())?.animated)
    const first = await sample()
    await t.until('Gecko morphs the working path', async () => Math.abs((await sample()).width - first.width) > 0.5)
    t.check(true, 'Gecko morphs the working path')
    // Keep the browser's last workspace while the service shuts down.
    await request('POST', `${session}/execute/sync`, {
      args: [],
      script: `
        const fetchFromService = window.fetch.bind(window);
        window.fetch = (url, options) => url === '/api/workspace'
          ? Promise.reject(new TypeError('Workspace connection lost by the check'))
          : fetchFromService(url, options);
      `,
    })
    await t.stop()
    await t.until('Gecko holds the stale infinity', async () => {
      const shape = await sample()
      return shape?.stale && shape.width === 14 && !shape.animated
    })
    t.check(true, 'Gecko holds the infinity on a stale row')
  } finally {
    if (session) await request('DELETE', session).catch(() => {})
    driver.kill()
    await exited
  }
}
