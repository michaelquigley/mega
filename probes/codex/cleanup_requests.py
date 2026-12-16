"""Offline follow-up to shell-checks.md. Report evidence about paths, never execute a logged command."""
from collections import Counter, defaultdict
from datetime import datetime
import json
from pathlib import Path
import re
import shlex

STUDY = "node checks/design/workspaces.mjs"
UNKNOWN = "unclassified"


def unwrap(command):
    try:
        words = shlex.split(command)
    except ValueError:
        return ""
    if len(words) == 3 and words[0].split("/")[-1] in ("bash", "sh", "zsh") and words[1] in ("-lc", "-c"):
        return words[2]
    return command


def targets(command):
    """The December sample uses literal paths and one simple unquoted list of PNG names."""
    first = re.split(r"&&|\n", unwrap(command).strip(), maxsplit=1)[0].split()
    if first[:2] not in (["rm", "-rf"], ["rm", "-f"]):
        return []
    operands = first[3:] if first[2:3] == ["--"] else first[2:]
    paths = []
    for word in operands:
        group = re.fullmatch(r"(/tmp/[\w.-]+/[\w.-]*)\{([\w.,-]+)\}([\w.-]*\.png)", word)
        if group:
            paths.extend(group[1] + name + group[3] for name in group[2].split(","))
        elif re.fullmatch(r"/tmp/[\w.-]+(?:/[\w.-]+)*", word):
            paths.append(word)
        else:
            return []
    if any(part in (".", "..") for p in paths for part in p.split("/")):
        return []
    return paths


def state_under(root, command):
    """Recognize the two XDG_STATE_HOME spellings seen here, without evaluating shell text."""
    if "XDG_STATE_HOME=" + root + "/" in command:
        return True
    for name in re.findall(r"\b(\w+)=" + re.escape(root) + r"(?=[;\s])", command):
        if "XDG_STATE_HOME=$" + name + "/" in command:
            return True
    return False


def classify(paths, history):
    if not paths:
        return UNKNOWN
    if all(p.endswith(".png") for p in paths):
        parents = {p.rsplit("/", 1)[0] for p in paths}
        if len(parents) != 1:
            return UNKNOWN
        assignment = re.compile(r"\bTMPDIR=" + re.escape(parents.pop()) + r"(?=\s|$)")
        ran = False
        for tool, text in history:
            if tool == "shell" and STUDY in text and assignment.search(text):
                ran = True
            if ran and tool == "image" and text in paths:
                return "design study followed by a view of a targeted PNG"
        return UNKNOWN
    commands = [text for tool, text in history if tool == "shell"]
    if len(paths) == 2:
        for path in paths:
            dest = re.compile(r"(?m)^rsync .* \./ " + re.escape(path) + r"/\s*$")
            if not any(dest.search(c) for c in commands):
                return UNKNOWN
        return "two rsync destinations"
    if len(paths) != 1 or paths[0].count("/") != 2:
        return UNKNOWN
    root = paths[0]
    for test in ("make test", "go test"):
        if any(test in c and state_under(root, c) for c in commands):
            return "root for XDG state with " + test
    if ("clone output", root) in history:
        return "root printed by mktemp and git clone setup"
    return UNKNOWN


def report(data, survey, cleanup, before):
    """Join only unambiguous requests to earlier activity in the same conversation."""
    commands = {number: key for key, number in survey.commands.items()}
    by_conversation = defaultdict(Counter)
    for record in cleanup:
        by_conversation[record.conversation][commands[record.command_number]] += 1
    counts = Counter()
    for cid, wanted in by_conversation.items():
        history = []
        matches = defaultdict(list)
        with (Path(data) / "conversations" / cid / "events.jsonl").open("rb") as events:
            for line in events:
                event = json.loads(line)
                if datetime.fromisoformat(event["at"]) >= before:
                    continue
                kind = event["kind"]
                if kind == "request":
                    request = event["req"]
                    payload = request.get("payload") or {}
                    if request["kind"] != "permission" or payload.get("tool") != "shell":
                        continue
                    item = payload.get("input") or {}
                    key = item.get("command"), item.get("cwd")
                    if key in wanted:
                        matches[key].append(classify(targets(key[0]), history))
                elif kind == "native":
                    raw = event.get("raw")
                    if isinstance(raw, dict) and raw.get("type") == "imageView":
                        history.append(("image", raw.get("path")))
                elif kind == "tool_use" and event.get("tool") == "shell":
                    raw = event.get("raw") or {}
                    if raw.get("status") != "completed":
                        continue
                    cmd = raw.get("command") or ""
                    if "/tmp/" in cmd:
                        history.append(("shell", unwrap(cmd)))
                    if "mktemp" in cmd and "git clone" in cmd:
                        for output in (raw.get("aggregatedOutput") or "").splitlines():
                            if re.fullmatch(r"/tmp/[\w.-]+", output):
                                history.append(("clone output", output))
        for key, n in wanted.items():
            label = matches[key][0] if n == len(matches[key]) == 1 else UNKNOWN
            counts[label] += n
    print("Earlier evidence for cleanup requests", dict(sorted(counts.items())))
