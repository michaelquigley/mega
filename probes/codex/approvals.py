"""Offline counts from a mega data directory. Requires PyYAML and Python 3.11+."""
import argparse
from collections import Counter
from datetime import datetime
from pathlib import Path
from statistics import median
import json
import re

import yaml

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("data", type=Path)
parser.add_argument("--before", type=datetime.fromisoformat, help="exclusive ISO timestamp with zone")
args = parser.parse_args()
if args.before and not args.before.tzinfo:
    parser.error("--before needs a time zone")

registry = yaml.safe_load((args.data / "registry.yaml").read_bytes())
categories, outcomes, turns = Counter(), Counter(), Counter()
first_mcp, answered = set(), []
conversations = completed = 0
for conversation in registry["conversations"]:
    if conversation["harness"] != "codex":
        continue
    cid = conversation["id"]
    if not re.fullmatch(r"[\w-]+", cid):
        raise ValueError("invalid conversation id")
    pending = {}
    runtime = turn = 0
    sandbox = "unknown"
    with (args.data / "conversations" / cid / "events.jsonl").open("rb") as log:
        for line in log:
            if not line.endswith(b"\n"):
                raise ValueError("partial event, retry after the write completes")
            event = json.loads(line)
            at = datetime.fromisoformat(event["at"])
            if args.before and at >= args.before:
                continue
            kind = event["kind"]
            if kind == "runtime" and event.get("status") == "started":
                if runtime == 0:
                    conversations += 1
                runtime += 1
                # Historical mega logs carry a summary only. Keep unknowns separate.
                mode = event.get("facts", {}).get("permission_mode", "")
                sandbox = {"approval on-request, sandbox readOnly": "read-only",
                           "approval on-request, sandbox workspaceWrite": "workspace-write"}.get(mode, "unknown")
            if kind == "turn_end":
                turn += 1
                completed += 1
            req = event.get("req")
            if not req or req["kind"] != "permission":
                continue
            if kind == "request":
                payload = req["payload"]
                category = payload.get("tool")
                if "mcp_server" in payload:
                    first_mcp.add((cid, runtime, payload["mcp_server"], payload["mcp_tool"]))
                    category = "MCP"
                elif category not in ("shell", "edit", "permissions"):
                    category = "other"
                categories[category, sandbox] += 1
                turns[cid, turn] += 1
                pending[req["id"]] = at
            elif kind == "request_resolved":
                start = pending.pop(req["id"])
                outcomes[req["outcome"]] += 1
                if req["outcome"] == "answered":
                    answered.append((at - start).total_seconds())
    outcomes["unresolved"] += len(pending)

print("Conversations started or resumed", conversations, "completed turns", completed)
print("Requests", categories.total(), "by type and sandbox", dict(categories))
print("First MCP requests per tool per runtime", len(first_mcp))
print("Requests per affected turn (including open turns)", dict(sorted(Counter(turns.values()).items())))
print("Outcomes", dict(outcomes))
if answered:
    print("Median seconds to answer", round(median(answered), 1))
