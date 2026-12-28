// the pi profile round trip's own extension, put in the fixture for the
// test's life (EchoServersExtension, fixture_e2e.go). pi reports its MCP
// tools to extensions alone, so this appends the names of the servers whose
// echo tool pi lists, each time they change, to pi-servers.jsonl in the
// XDG_RUNTIME_DIR the test gave the project, with the session's id and this
// pi's process.
import { appendFileSync } from "node:fs";
import { join } from "node:path";

export default function (pi: any) {
  pi.on("session_start", (_event: any, ctx: any) => {
    let last: string | undefined;
    setInterval(() => {
      const names = pi.getAllTools().map((t: any) => /^mcp__(.+)__echo$/.exec(t.name)?.[1]).filter(Boolean).sort();
      const now = names.join(" ");
      if (now === last) return;
      last = now;
      const session = ctx.sessionManager.getSessionId();
      appendFileSync(join(process.env.XDG_RUNTIME_DIR!, "pi-servers.jsonl"), JSON.stringify({ session, pid: process.pid, servers: names }) + "\n");
    }, 100).unref();
  });
}
