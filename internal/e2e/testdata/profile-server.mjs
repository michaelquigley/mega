#!/usr/bin/env node
// the stdio MCP server the profile round trips add at launch, with no
// dependencies:
//
//   node profile-server.mjs LOG NAME LABEL
//
// its one tool, echo {text}, answers "NAME LABEL TEXT". as it starts, and at
// each call, it appends a JSON line to LOG: which server it is, its process
// and its parent's, and the XDG_RUNTIME_DIR it was given.
import { appendFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const [log, name, label] = process.argv.slice(2)
const note = (event, text = '') =>
  appendFileSync(log, JSON.stringify({ event, name, label, text, pid: process.pid, ppid: process.ppid, runtime_dir: process.env.XDG_RUNTIME_DIR ?? '' }) + '\n')
note('start')

const tools = [{
  name: 'echo',
  description: `Echo the given text back from ${name}.`,
  inputSchema: { type: 'object', properties: { text: { type: 'string', description: 'Text to echo' } }, required: ['text'] },
}]

const answer = (method, params) => {
  switch (method) {
    case 'initialize':
      return { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name, version: '0.0.1' } }
    case 'tools/list':
      return { tools }
    case 'tools/call': {
      const text = String(params?.arguments?.text ?? '')
      note('call', text)
      return { content: [{ type: 'text', text: `${name} ${label} ${text}` }] }
    }
    case 'ping':
      return {}
  }
}

createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) return
  const { id, method, params } = JSON.parse(line)
  if (id === undefined) return
  const result = answer(method, params)
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, ...(result ? { result } : { error: { code: -32601, message: `method not found: ${method}` } }) }) + '\n')
})
