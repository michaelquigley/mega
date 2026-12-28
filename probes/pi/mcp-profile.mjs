// Session-only MCP registration on pi's RPC path. In a private scratch
// directory copy this file beside the roundhouse stdio fixture as
// fixture-server.mjs. From a disposable checkout with an empty scratch HOME
// and PI_CODING_AGENT_DIR, run pi --offline --mode rpc --no-session
// --extension /absolute/path/to/mcp-profile.mjs. Ask for get_state, wait
// for two lines on stderr, then close stdin. No prompt or trust override.
import { fileURLToPath } from 'node:url'

export default function profile(pi) {
  pi.registerMcpServer('mega_fixture', {
    command: process.execPath,
    args: [fileURLToPath(new URL('./fixture-server.mjs', import.meta.url))],
  })
  console.error('registered mega_fixture')
  pi.on('session_start', () => {
    const poll = setInterval(() => {
      if (!pi.getAllTools().some(t => t.name === 'mcp__mega_fixture__echo')) return
      clearInterval(poll)
      console.error('pi lists mcp__mega_fixture__echo')
    }, 100)
    poll.unref()
    setTimeout(() => clearInterval(poll), 10000).unref()
  })
}
