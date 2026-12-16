"""Offline description of permission requests, never a command parser for authorization."""
from collections import Counter, defaultdict
from dataclasses import dataclass
from statistics import median
import re
import shlex

# Fixed reporting vocabulary. Never print an arbitrary command, flag, path or description.
PROGRAMS = {"go", "make", "python3", "git", "node", "npx", "rm", "cp", "cat", "mkdir", "terminus", "unfurl"}
GO_VERBS = {"test", "vet", "build", "run", "list"}
MAKE_TARGETS = {"test", "checks", "e2e"}
ASSIGN = re.compile(r"^[A-Za-z_]\w*=")
BROWSER = re.compile(r"browser|chromium|playwright|headless|chrome", re.I)
LOCAL = re.compile(r"loopback|localhost|127\.0\.0\.1|socket", re.I)
CHECK_COMMAND = "make checks or Node mentioning checks/ and .mjs"


def leading(command):
    """Describe the start of a script only. No expansion or evaluation."""
    try:
        argv = shlex.split(command)
        if len(argv) == 3 and argv[0].split("/")[-1] in {"bash", "sh", "zsh"} and argv[1] in {"-lc", "-c"}:
            command = argv[2]
        script = command.strip()
        # Skip simple export lines ending in newline or semicolon.
        script = re.sub(r"^(?:export[ \t]+[^;\n]+[;\n]\s*)+", "", script)
        tokens = shlex.shlex(script, posix=True, punctuation_chars=True)
        tokens.whitespace_split = True
        word = next(tokens, "")
        if word == "env":
            word = next(tokens, "")
        while ASSIGN.match(word):
            word = next(tokens, "")
        program = word.split("/")[-1]
        verbs = {"go": GO_VERBS, "make": MAKE_TARGETS}.get(program, set())
        verb = next(tokens, "") if verbs else ""
        return program if program in PROGRAMS else "other", verb if verb in verbs else ""
    except ValueError:
        return "other", ""


@dataclass
class Request:
    conversation: str
    turn_number: int
    command_number: int
    sandbox: str
    month: str
    program: str
    verb: str
    signals: set
    busy: bool = False
    wait: float | None = None


class ShellSurvey:
    def __init__(self):
        self.completed = []
        self.completed_turns = 0
        self.commands = {}

    def begin_turn(self):
        # A retry needs evidence from this turn. Distinct counts span turns.
        self.latest = {}
        self.asked = set()
        self.turn = []
        self.last_check = None
        self.edit_since_check = False
        self.failed_since_check = False

    def tool_use(self, tool, item):
        if not isinstance(item, dict):
            return
        if tool == "edit" and item.get("status") == "completed":
            self.edit_since_check = True
        if tool == "shell" and item.get("command"):
            key = item["command"], item.get("cwd")
            self.latest[key] = item.get("status")
            if key == self.last_check and item.get("status") == "failed":
                self.failed_since_check = True

    def request(self, payload, conversation, sandbox, month):
        data = payload.get("input") or {}
        command = data.get("command") or ""
        key = command, data.get("cwd")
        program, verb = leading(command)
        description = payload.get("description") or ""
        signals = set()
        if description:
            signals.add("has description")
        browser = BROWSER.search(description)
        local = LOCAL.search(description)
        if browser:
            signals.add("browser")
        if local:
            signals.add("loopback or socket")
        if browser or local:
            signals.add("browser or loopback/socket")
        if (program == "make" and verb == "checks") or (
            program == "node" and "checks/" in command and ".mjs" in command
        ):
            signals.add(CHECK_COMMAND)
            if self.last_check is not None:
                if self.edit_since_check:
                    signals.add("check after edit")
                if self.failed_since_check:
                    signals.add("check after failed pair")
                if not (self.edit_since_check or self.failed_since_check):
                    signals.add("check without recorded edit or failed pair")
            self.last_check = key
            self.edit_since_check = self.failed_since_check = False
        if "cache" in description.lower():
            signals.add("cache")
        if program == "go" and "cache" in description.lower():
            signals.add("Go with cache mention")
        if program == "go" and "GOCACHE=" in command:
            signals.add("Go mentioning GOCACHE=")
        if program == "go" and "CGO_ENABLED=" in command:
            signals.add("Go with CGO setting")
        if program == "rm" and "/tmp/" in command:
            signals.add("rm mentioning /tmp")
        if key in self.asked:
            signals.add("already requested")
        elif command and self.latest.get(key) == "failed":
            signals.add("prior failure on first request")
        self.asked.add(key)
        number = self.commands.setdefault(key, len(self.commands))
        rec = Request(conversation, self.completed_turns, number, sandbox, month, program, verb, signals)
        self.turn.append(rec)
        return rec

    def finish_turn(self, requests):
        for rec in self.turn:
            rec.busy = requests >= 5
        self.completed.extend(self.turn)
        self.completed_turns += 1
        self.begin_turn()

    def report(self):
        groups = defaultdict(list)
        for rec in self.completed:
            groups[rec.sandbox].append(rec)
        for sandbox, records in groups.items():
            busiest = Counter(r.conversation for r in records).most_common(1)[0][0]
            print("Shell permission requests in completed turns:", sandbox)
            summarize("whole sample", records)
            summarize("busiest conversation", [r for r in records if r.conversation == busiest])
            summarize("other conversations", [r for r in records if r.conversation != busiest])
            for month in sorted({r.month for r in records}):
                summarize(month, [r for r in records if r.month == month])


def summarize(label, records):
    if not records:
        return
    print(label, len(records), "requests across", len({r.conversation for r in records}), "conversations")
    print("  leading program", dict(Counter(r.program for r in records).most_common()))
    print("  distinct command and directory pairs", len({r.command_number for r in records}))
    for program in ("go", "make"):
        print(" ", program, dict(Counter(r.verb or "other" for r in records if r.program == program)))
    print("  overlapping signals", dict(sorted(Counter(s for r in records for s in r.signals).items())))
    busy = [r for r in records if r.busy]
    print("  on turns with 5+ permission requests", len(busy))
    for signal in ("browser or loopback/socket", "browser", CHECK_COMMAND,
                   "rm mentioning /tmp", "Go with cache mention"):
        subset = [r for r in records if signal in r.signals]
        if subset:
            by_turn = Counter(r.turn_number for r in subset)
            print(" ", signal, "conversations", len({r.conversation for r in subset}),
                  "turns", len(by_turn), "turns with multiple matches", sum(n > 1 for n in by_turn.values()),
                  "on busy turns", sum(r.busy for r in subset),
                  "distinct pairs", len({r.command_number for r in subset}))
    waits = [r.wait for r in records if r.wait is not None]
    if waits:
        print("  median seconds to answer", round(median(waits), 1))
