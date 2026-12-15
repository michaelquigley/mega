// Stdio MCP fixture for scenarios/mcp-hints.json. Both forms of lookup return
// one constant. Only the advertised annotations differ between runs.
import { createInterface } from 'node:readline'

const read = process.env.HINTS === 'read'
const lookup = {
  name: 'lookup',
  description: 'Return the fixed fixture marker.',
  inputSchema: { type: 'object', properties: {} },
  annotations: {
    readOnlyHint: read, destructiveHint: !read, idempotentHint: read, openWorldHint: !read,
  },
}

for await (const line of createInterface({ input: process.stdin })) {
  if (!line.trim()) continue
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) continue
  let result
  if (method === 'initialize') {
    result = { protocolVersion: params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: 'hints', version: '1' } }
  } else if (method === 'tools/list') {
    result = { tools: [lookup] }
  } else if (method === 'tools/call' && params.name === lookup.name) {
    result = { content: [{ type: 'text', text: 'FIXTURE-LOOKUP-63c9' }] }
  } else if (method === 'ping') {
    result = {}
  } else {
    console.log(JSON.stringify({ jsonrpc: '2.0', id, error: { code: -32601, message: 'unknown method or tool' } }))
    continue
  }
  console.log(JSON.stringify({ jsonrpc: '2.0', id, result }))
}
