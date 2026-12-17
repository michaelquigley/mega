# read-only: prints what this host recorded about failed turns and killed runtimes.
import glob, json, os, re, subprocess, sys
from datetime import datetime, timedelta

def sh(title, cmd):
    print(f'\n## {title}')
    try:
        r = subprocess.run(['bash', '-lc', cmd], capture_output=True, text=True, timeout=60)
        print((r.stdout + r.stderr).strip() or '(nothing)')
    except Exception as e:
        print(f'could not run: {e}')

sh('host', 'hostname; date; uptime; nproc; free -h; swapon --show')
sh('versions', 'mega version; claude --version; codex --version')
sh('largest processes', "ps -eo pid,ppid,rss,etimes,comm --sort=-rss | head -16")
sh('kernel oom kills, 30 days', "(journalctl -k --since '30 days ago' -o short-iso --no-pager; journalctl -k -b -1 -o short-iso --no-pager) 2>&1 | grep -iE 'out of memory|oom-kill|oom_reaper|killed process|not seeing messages|permission' | sort -u | tail -40")
sh('systemd-oomd', "systemctl is-active systemd-oomd; journalctl -u systemd-oomd --since '30 days ago' -o short-iso --no-pager 2>&1 | grep -E 'Killed |Marked ' | tail -20")
sh('mega log warnings', "grep -h 'claude shim for' ~/.local/state/mega/mega.log ~/.local/state/mega/mega.log.1 2>/dev/null | cut -c1-900 | tail -40")

root = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/.local/share/mega')
short = lambda v, n=220: ' '.join(str(v).split())[:n]
def when(at):
    # go writes up to nine fractional digits; keep the seconds and the zone.
    m = re.match(r'(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?(Z|[+-]\d\d:\d\d)$', at)
    return datetime.fromisoformat(m[1] + m[2].replace('Z', '+00:00'))
kills, deaths = [], []
print('\n## failed turns and runtime errors')
for path in sorted(glob.glob(root + '/conversations/*/events.jsonl')):
    conv, recent = os.path.basename(os.path.dirname(path))[:8], []
    for line in open(path, errors='replace'):
        try:
            e = json.loads(line)
        except ValueError:
            continue
        kind, status, raw = e.get('kind'), e.get('status'), e.get('raw')
        raw = raw if isinstance(raw, dict) else {}
        if kind == 'tool_use':
            said = str(e.get('text') or '') + ' ' + json.dumps(raw)
            if any(k in said for k in ('pkill', 'killall', 'kill -9', 'kill -KILL', 'SIGKILL')):
                kills.append((e.get('at'), conv, said))
        failed = (kind == 'turn_end' and status == 'error') or (kind == 'runtime' and status == 'error')
        if failed:
            print(f"\n{e.get('at')} {conv} {kind}/{status}: {short(e.get('text'), 400)}")
            for k in ('subtype', 'terminal_reason', 'api_error_status', 'stop_reason', 'num_turns', 'duration_ms', 'errors', 'error', 'result'):
                if raw.get(k) not in (None, '', []):
                    print(f'    {k}: {short(raw[k], 400)}')
            nested = (raw.get('turn') or {}).get('error') if isinstance(raw.get('turn'), dict) else None
            if nested:
                print(f'    turn.error: {short(json.dumps(nested), 600)}')
            elif not raw.get('subtype') and raw:
                print(f'    raw: {short(json.dumps(raw), 600)}')
            for p in recent[-4:]:
                print(f"    before: {p.get('at')} {p.get('kind')} {p.get('status') or ''} {short(p.get('tool') or '')} {short(p.get('text') or '', 160)}")
            if 'SIGKILL' in str(e.get('text')):
                deaths.append(e)
        if kind != 'native':
            recent = (recent + [e])[-6:]
print('\n## kill commands agents ran within 2 minutes before a SIGKILL')
for d in deaths:
    for at, conv, said in kills:
        try:
            gap = when(d['at']) - when(at)
        except Exception:
            continue
        if timedelta(0) <= gap <= timedelta(minutes=2):
            print(d['at'], '<-', at, conv, short(said, 4000))
