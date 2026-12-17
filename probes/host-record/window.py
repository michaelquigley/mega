# read-only: everything agents ran on this host around one killed runtime, commands in full.
import glob, json, os, re, subprocess, sys
from datetime import datetime

def when(at):
    m = re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?(Z|[+-]\d\d:\d\d)$', at or '')
    return datetime.fromisoformat(m[1] + m[2].replace('Z', '+00:00')) if m else None

since, until = when(sys.argv[1]), when(sys.argv[2])
root = os.path.expanduser(sys.argv[3] if len(sys.argv) > 3 else '~/.local/share/mega')

print('## every kernel and system journal line in the window')
r = subprocess.run(['journalctl', '--no-pager', '-o', 'short-iso', '--since', f'@{int(since.timestamp())}', '--until', f'@{int(until.timestamp())}'], capture_output=True, text=True)
print((r.stdout + r.stderr)[-6000:])

print('## tool calls and runtime events in the window, every conversation')
for path in sorted(glob.glob(root + '/conversations/*/events.jsonl')):
    conv = os.path.basename(os.path.dirname(path))[:8]
    for line in open(path, errors='replace'):
        try:
            e = json.loads(line)
        except ValueError:
            continue
        at = when(e.get('at'))
        if not at or not since <= at <= until or e.get('kind') not in ('tool_use', 'tool_result', 'runtime', 'turn_end'):
            continue
        body = e.get('text') or ''
        if e['kind'] == 'tool_use':
            body = json.dumps(e.get('raw'))
            blocks = ((e.get('raw') or {}).get('message') or {}).get('content') if isinstance(e.get('raw'), dict) else None
            if isinstance(blocks, list):
                inputs = [b.get('input') for b in blocks if isinstance(b, dict) and b.get('type') == 'tool_use' and b.get('id') == e.get('tool_use_id', b.get('id'))]
                body = '\n'.join(i.get('command') or json.dumps(i) for i in inputs if isinstance(i, dict)) or body
            body = body[:6000]
        else:
            body = body[:1200]
        print(f"\n--- {e['at']} {conv} {e['kind']} {e.get('status') or ''} {e.get('tool') or ''}\n{body}")
