"""Offline counts from a mega data directory. Requires PyYAML and Python 3.11+."""
import argparse
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from statistics import median
import json
import re

import yaml


def collect_scope(params, starts):
    """Match only an earlier structured start in this runtime. Never report a name or id."""
    if not isinstance(params, dict):
        return "unknown", None
    project = params.get("project")
    review = params.get("review_id")
    scope = "with project" if project else "without project"
    if not review:
        return "list " + scope, None
    matched = review in starts and (not project or starts[review] == project)
    return "fetch " + scope, matched


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("data", type=Path)
parser.add_argument("--before", type=datetime.fromisoformat, help="exclusive ISO timestamp with zone")
parser.add_argument("--shell", action="store_true", help="include shell groups in completed turns")
args = parser.parse_args()
if args.before and not args.before.tzinfo:
    parser.error("--before needs a time zone")

shells = None
if args.shell:
    from shell_requests import ShellSurvey
    shells = ShellSurvey()

registry = yaml.safe_load((args.data / "registry.yaml").read_bytes())
categories, outcomes, turns = Counter(), Counter(), Counter()
completed_by_sandbox = defaultdict(Counter)
collect_requests, fetch_matches = Counter(), Counter()
matched_waits = []
first_mcp, answered = set(), []
conversations = completed = 0
for conversation in registry["conversations"]:
    if conversation["harness"] != "codex":
        continue
    cid = conversation["id"]
    if not re.fullmatch(r"[\w-]+", cid):
        raise ValueError("invalid conversation id")
    pending = {}
    starts = {}
    current = Counter()
    if shells:
        shells.begin_turn()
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
                starts.clear()
                current.clear()
                if shells:
                    shells.begin_turn()
                # Historical mega logs carry a summary only. Keep unknowns separate.
                mode = event.get("facts", {}).get("permission_mode", "")
                sandbox = {"approval on-request, sandbox readOnly": "read-only",
                           "approval on-request, sandbox workspaceWrite": "workspace-write"}.get(mode, "unknown")
            if kind == "turn_end":
                # Use only completed turns for rates, including those with zero requests.
                group = completed_by_sandbox[sandbox]
                count = current.total()
                if shells:
                    shells.finish_turn(count)
                group["turns"] += 1
                group["affected"] += count > 0
                group["requests"] += count
                group["MCP"] += current["MCP"]
                if count >= 5:
                    group["turns with 5+ requests"] += 1
                    group["requests on those turns"] += count
                    group["MCP on those turns"] += current["MCP"]
                current.clear()
                turn += 1
                completed += 1
            if shells and kind == "tool_use":
                shells.tool_use(event.get("tool"), event.get("raw"))
            if runtime and kind == "tool_use" and event.get("tool") == "terminus.start_review":
                # Use only structured results. A missing match says nothing about who started it.
                raw = event.get("raw") or {}
                result = raw.get("result") or {}
                info = result.get("structuredContent") or {}
                if raw.get("status") == "completed" and info.get("review_id") and info.get("project"):
                    starts[info["review_id"]] = info["project"]
            req = event.get("req")
            if not req or req["kind"] != "permission":
                continue
            if kind == "request":
                payload = req["payload"]
                matched = None
                category = payload.get("tool")
                if "mcp_server" in payload:
                    first_mcp.add((cid, runtime, payload["mcp_server"], payload["mcp_tool"]))
                    category = "MCP"
                    if (payload["mcp_server"], payload["mcp_tool"]) == ("terminus", "collect_review"):
                        scope, matched = collect_scope(payload.get("input"), starts)
                        collect_requests[scope] += 1
                        if matched is not None:
                            fetch_matches["matched" if matched else "unmatched"] += 1
                elif category not in ("shell", "edit", "permissions"):
                    category = "other"
                categories[category, sandbox] += 1
                current[category] += 1
                turns[cid, turn] += 1
                shell = None
                if shells and category == "shell":
                    month = at.astimezone(args.before.tzinfo if args.before else None).strftime("%Y-%m")
                    shell = shells.request(payload, cid, sandbox, month)
                pending[req["id"]] = at, matched, shell
            elif kind == "request_resolved":
                start, matched, shell = pending.pop(req["id"])
                outcomes[req["outcome"]] += 1
                if req["outcome"] == "answered":
                    seconds = (at - start).total_seconds()
                    answered.append(seconds)
                    if matched:
                        matched_waits.append(seconds)
                    if shell:
                        shell.wait = seconds
    outcomes["unresolved"] += len(pending)

print("Conversations started or resumed", conversations, "completed turns", completed)
print("Requests", categories.total(), "by type and sandbox", dict(categories))
for sandbox, counts in completed_by_sandbox.items():
    print("Completed turns", sandbox, dict(counts), "requests per turn", round(counts["requests"] / counts["turns"], 2))
print("First MCP requests per tool per runtime", len(first_mcp))
print("Terminus collect_review requests", collect_requests.total(), dict(collect_requests))
print("Fetch requests by earlier structured start match in this runtime", dict(fetch_matches))
if matched_waits:
    print("Median seconds to answer matched fetches", round(median(matched_waits), 1))
print("Requests per affected turn (including open turns)", dict(sorted(Counter(turns.values()).items())))
print("Outcomes", dict(outcomes))
if answered:
    print("Median seconds to answer", round(median(answered), 1))
if shells:
    shells.report()
