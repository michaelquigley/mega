# MCP server profiles

Two conversations are open in the baab checkout. One is changing the code. In the other, Michael wants to try a musical idea in the running studio and look something up in Hive. The first uses the machine's **Development** profile with its review tools. In New conversation he picks **Studio** for the second and sees the two additions before he sends the prompt. They can run side by side, even on the same harness.

Release both, restart mega and come back to each. The first still gets Development. The second asks for Studio again, whether Michael presses Start to have it ready or writes his next prompt. The harness keeps its session. The studio itself runs separately. A connection to the baab adapter says nothing about which studio is open or which session it has selected.

## One list on the machine that runs the work

The operator defines local stdio servers once in the machine's `mega.yaml`. Development lists terminus and mercurius. Studio lists those same two servers plus baab and hive. Each list stands on its own. Any profile can be the machine's default for new conversations. **No profile** gives the harness no additions.

Use mega as the one place to maintain these definitions. When moving a server into mega, the operator removes the duplicate entry in each native configuration. mega neither imports nor edits those files. This also means a plain terminal launch loses those tools unless the operator provides them separately.

On each start mega passes just the chosen group's definitions to that harness, for that runtime. It runs no server of its own. Each harness keeps its normal configuration, trust, permissions and session store. The requested group is the same across the three. A harness may also load servers from a checkout, plugin or native setting. The total can differ.

A profile comes from the operator. Only the machine's configuration can define a profile command. The chooser sends a name. The catalog sent to the page contains only profile and server names. Central shows the profiles of the project's machine, even when another machine has a profile by the same name.

## Three places to choose

- **Project settings** holds the preferred MCP profile for new conversations. By default it follows the machine's default, or No profile if there is none. A project can prefer a named profile or go back to following the machine. A change here affects the next dialog opened, including one opened from the rail.
- **New conversation** starts with that preference. The choice stays put when switching harnesses and is independent of permission mode, model, effort, types, working contexts and the opening prompt. Launch saves the choice on the conversation and leaves the preference alone.
- **More** in a conversation shows the choice and the servers it asks for. Release the runtime to change it. Saving a change leaves the conversation stopped. Start or send a prompt when ready. Resume after a loss of supervision only acknowledges the uncertainty, as it does today. An archived conversation keeps its choice through reactivation.

An older conversation and a newly adopted session start with No profile. Both can choose a profile while stopped. If there are no profiles or saved selections, the pages look as they do today.

## What lasts

The conversation holds the name. On every new runtime the environment service looks it up in the configuration it read at startup. Edit Studio, restart the service and the next start uses the edited Studio. Changing a default or project preference never retargets a conversation, even one launched with No profile. Switching back to No profile must also work on the same native session. Old messages and tool results remain in its history.

A removed name stays visible as unavailable. When a project's saved profile is unavailable, the new dialog waits for an explicit choice. A conversation whose profile is gone can still be read and released. Starting it waits for the operator to choose another profile or No profile, or restore the definition and restart mega. A missing profile stops the start before any prompt goes out. The operator decides when to try again.

## What the agent gets

Show the requested additions separately from what the harness reports. For Claude Code and Codex, keep the existing live list, including other servers, failures, sign-in and individual tools. A requested name alone earns no connected mark. When stopped, show what the next start will ask for. For pi, show the request and say that pi does not report its live list to mega. Its own notices still come through. pi still runs tools without asking unless an extension asks.

An invalid selection or an adapter unable to pass it stops the start. A server failing to connect after the harness takes the configuration is the usual MCP failure. It does not hold the conversation or grant permission to try a tool. mega never approves a tool, changes trust, writes native settings or switches a harness's home to make a profile work.

## When a name is already in use

Suppose the harness already knows a server called `hive` for one library. Studio supplies another `hive` with a different build directory. The [fixture checks](stages/runtime-additions.md#what-we-have-tried) show that harnesses can choose differently, and a live list saying “hive connected” cannot identify the library.

Use the operator's names verbatim. For consistent behavior, give each profile server a name free in all three harnesses, including any disabled entries. When both libraries are wanted, call the second one `hive_studio`. A collision is a configuration mistake. Native precedence applies. mega cannot detect every collision or assure which command is behind a reported name. An automatic prefix would also change the names the operator sees in permissions and tool calls, and the prefixed name could itself be taken.

When the command behind a name changes, mega leaves saved native approvals alone. The harness decides whether an earlier approval still applies. Check its permissions when repurposing a name.

## Deferred (and why)

- A separate startup protocol for old Claude development shims would add a handshake to every profiled launch. mega supplies the matching bridge. An operator using the `claude.shim` development override must update it with mega. A stale override can fail after mega records the launch, as a broken shim can today.
- [MCP profiles in the terminal](../mcp-profiles-in-the-terminal/index.md) can wait until a real session needs them. Writing terminal defaults into native files would feed those servers straight back into mega.
- Filtering or replacing native servers would require different guarantees for each harness. In the [selection checks](../../journal/2026-12-28.md#can-an-mcp-profile-just-switch-configured-servers), Claude's toggle affected the next conversation and pi started a server even with its tools excluded. A profile gives no isolation.
- [Approval for project MCP servers and hooks](../project-mcp-servers-and-hooks-run-without-approval/index.md) remains a separate decision. In particular, headless Claude may still start a checkout's servers and hooks without a question, even with No profile selected. Choosing a profile approves none of them.
- Both baab servers use stdio. Web transports, credentials, account selection and [shared plan limits](../plan-limits-across-accounts-and-environments/index.md) need their own examples. The operator can keep using existing native connections.
- Editing commands in the browser would give the page a new way to execute code. Keep that work in the machine's configuration. Live switching would require new lifecycle and permission rules. Release already supplies a clean point to change the choice.
