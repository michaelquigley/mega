// a fake Ranger for the suites that enable one: a shell script that takes
// what mega runs, 'ranger serve --config FILE --port 0 --announce-json',
// writes its pid beside itself, announces the build it was installed with
// and waits to be stopped. one installed to fail says why on stderr and
// exits without announcing. installing replaces the file, as installing a
// new build does, so a restart finds the new one.
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

export function installRanger(path, build, { fail } = {}) {
  mkdirSync(dirname(path), { recursive: true })
  const script = [
    '#!/bin/sh',
    '# a fake Ranger for the browser checks (checks/lib/ranger.mjs).',
    'if [ "$1 $2 $4 $5 $6" != "serve --config --port 0 --announce-json" ]; then',
    '  echo "error: unexpected arguments: $*" >&2',
    '  exit 2',
    'fi',
    'echo $$ > "$0.pid"',
    ...(fail ? [`echo "error: ${fail}" >&2`, 'exit 1'] : []),
    'echo "serving the projects in $3" >&2',
    "trap 'exit 0' TERM INT",
    `printf '{"build":"%s","url":"http://127.0.0.1:9"}\\n' '${build}'`,
    'while :; do sleep 1 </dev/null >/dev/null 2>&1 & wait $!; done',
    '',
  ].join('\n')
  // a new file in the old one's place, never the old one rewritten: the
  // shell reads a running script as it goes.
  writeFileSync(`${path}.new`, script)
  chmodSync(`${path}.new`, 0o755)
  renameSync(`${path}.new`, path)
}

// rangerPid is the pid the fake last started with, or null.
export const rangerPid = (path) => (existsSync(`${path}.pid`) ? Number(readFileSync(`${path}.pid`, 'utf8').trim()) : null)

// alive is whether a process with pid runs.
export function alive(pid) {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
