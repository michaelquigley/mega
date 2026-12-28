// mega's own pi extension, for one pi process: it registers the stdio MCP
// servers in servers.json beside it, for as long as that process runs. mega
// writes both into a directory of the process's own (servers.go) and removes
// it when pi exits. pi loads it again on a reload.
import { readFileSync, writeFileSync } from 'node:fs'

export default function servers(pi) {
  const list = JSON.parse(readFileSync(new URL('./servers.json', import.meta.url), 'utf8'))
  for (const { name, command, args } of list.servers) pi.registerMcpServer(name, { command, args })
  writeFileSync(new URL('./registered', import.meta.url), '')
}
