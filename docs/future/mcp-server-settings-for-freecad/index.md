---
title: MCP server settings for FreeCAD
state: inbox
created: 2026-12-30
tags: [enhancement]
---

Let me choose a FreeCAD MCP server profile for one conversation, work on a model in the open FreeCAD window and come back to the same tools and approval prompts after Release. A second conversation in the same checkout should be able to work without FreeCAD.

## What the profile loses today

The [machine configuration](../../current/mega.md#mcp-profiles) can supply the command, arguments and names of environment variables to pass through. The modeling trial in the incubator repo (`freecad/native/README.md`) used a few more settings.

- Limit the tools to the 17 in `enabled_tools`. Setting `FREECAD_ALLOW_UNSAFE_CODE=true` for the FreeCAD server alone makes `execute_python` available, but also registers macro and other execution tools the list excludes. Keep the flag out of the rest of the conversation's environment.
- Give tool calls 360 seconds. The FreeCAD workbench allows 295 seconds to review the Python source before execution.
- Codex asks before `execute_python` and the workbench separately asks Michael to review the source. His native settings allow `set_placement` and `edit_object` without a prompt.

## What to settle

Which settings can mega carry across Codex, Claude Code and pi, and which belong in native configuration? Keep approvals with the operator and harness. If a harness cannot enforce the tool list or review prompts, how should mega explain that before exposing any extra tools?

Try starting and resuming both conversations, then switch the modeling conversation away from FreeCAD and check its tools again.

## FreeCAD in Codex

The original project override relied on a command in the user configuration. When that command disappeared, Codex refused to resume with `invalid transport`. This copy from `freecad/freecad-dotcodex-config.toml` in the incubator repo includes the command and can stand alone in a working directory.

```toml
[mcp_servers.freecad]
command = "/home/michael/.local/bin/freecad-mcp"
args = ["--transport", "stdio", "--mode", "socket", "--host", "127.0.0.1"]
enabled = true
tool_timeout_sec = 360
enabled_tools = [
    "get_connection_status", "get_freecad_version",
    "list_documents", "get_active_document", "create_document",
    "list_objects", "inspect_object", "get_selection", "get_undo_redo_status",
    "get_screenshot_image", "fit_all", "set_view_angle",
    "create_box", "edit_object", "set_placement",
    "get_sketch_info", "execute_python",
]

[mcp_servers.freecad.env]
FREECAD_ALLOW_UNSAFE_CODE = "true"

[mcp_servers.freecad.tools.set_placement]
approval_mode = "approve"

[mcp_servers.freecad.tools.edit_object]
approval_mode = "approve"

[mcp_servers.freecad.tools.execute_python]
approval_mode = "prompt"
```
