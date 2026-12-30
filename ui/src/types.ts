// wire types shared with the service's JSON API. keep in step with internal/server.

export interface Project {
  id: string
  name: string
  checkout: string
  // the project's star in all projects, whose starred projects form their
  // own group at the top of the tree; a named workspace has its own.
  starred: boolean
  untrusted: boolean
  // checkout_missing: why the checkout cannot be worked in now ("does not
  // exist", "not a directory", "not readable"), computed on every read;
  // absent when it can.
  checkout_missing?: string
  // the project's environment as it stands now; it comes with the state
  // read.
  environment?: ProjectEnvironment
  // owner is the machine the project is on, by its environment's id, on
  // central's page; absent on a standalone mega's, which is the one machine.
  owner?: string
  // ranger_project is the project's name in the Ranger its machine runs,
  // where that machine has Ranger enabled, running or not; absent where it
  // has not, or is too old to say.
  ranger_project?: string
  // mcp_profile is the MCP profile the project prefers for new conversations;
  // absent where it follows its machine's default.
  mcp_profile?: string
  // suspension: suspended while the project is put away on its machine; absent
  // where that machine's mega is older than suspension, whose projects are
  // active and offer neither Suspend nor Resume.
  suspension?: 'active' | 'suspended'
}

// McpProfile is one of a machine's MCP profiles, by its name and its
// servers' names, which are all a page is told of them.
export interface McpProfile {
  name: string
  servers: string[]
}

// ProjectEnvironment is a project's shell environment: the repository's
// .mega/environment.yaml as read now, the operator's approval (a fingerprint
// and when) and override, where the activation comes from, whether work may
// start, the latest resolution (names and a fingerprint, never values), and
// what each harness cannot find in it.
export interface ProjectEnvironment {
  file: {
    path: string
    present: boolean
    content?: string
    // the full sha256 an approval binds, and its short form for display.
    digest?: string
    fingerprint?: string
    modified_at?: string
    malformed?: string
  }
  // the approval: its full digest (absent for one stored in the old short
  // form, which no longer counts), its short fingerprint, when, and the names
  // the activation changed then, once known.
  approved?: { digest?: string; fingerprint: string; at: string; changed: string[]; names_known: boolean }
  override?: { ignore: boolean; activate?: string }
  // none (no file), file, ignored (the override ignores the file), override.
  source: 'none' | 'file' | 'ignored' | 'override'
  status: 'ready' | 'unapproved' | 'changed' | 'malformed' | 'names_changed'
  refusal?: { code: string; message: string }
  // the latest resolution of the activation that would run now, absent
  // before one; added and removed are the names it changed beyond, and short
  // of, the approval's, when they differ.
  resolved?: { at: string; source: string; changed: string[]; fingerprint?: string; error?: string; added?: string[]; removed?: string[] }
  missing: { harness: string; executable: string; reason: string }[]
}

// a running runtime's launch environment: names and fingerprints only.
export interface RuntimeEnvironment {
  source: string
  activation?: string
  changed: string[]
  fingerprint: string
}

// what a conversation asks of the operator, computed by the service.
export type Attention = 'request' | 'unsupervised' | 'running' | 'error' | 'unread' | 'idle'

// the runtime as the service sees it now.
export type ConversationState = 'none' | 'starting' | 'running' | 'stopping' | 'unsupervised'

export interface PendingRequest {
  id: string
  kind: 'permission' | 'question'
  payload: RequestPayload | null
  // when the request was recorded, which is when its wait began.
  at?: string
}

// plain data the adapter builds for the operator; harness-specific but not protocol.
export interface RequestPayload {
  tool?: string
  input?: Record<string, unknown>
  questions?: Question[]
  title?: string
  display_name?: string
  description?: string
  decision_reason?: string
  blocked_path?: string
  // the mode the request was raised in.
  permission_mode?: string
  // an MCP tool approval: the server and tool, the parameters as the harness
  // displays them, and whether the harness offers approval for the session.
  mcp_server?: string
  mcp_tool?: string
  parameters?: { name: string; value: unknown; display_name?: string }[]
  allow_session?: boolean
  // a typed form an MCP server asked for: its message and fields.
  message?: string
  fields?: FormField[]
  // a pi dialog: which kind (select, confirm, input, editor), and that the
  // operator may dismiss it, which sends pi's own cancel.
  dialog?: string
  dismiss?: boolean
}

export interface FormField {
  name: string
  type: 'string' | 'number' | 'integer' | 'boolean' | 'enum'
  title?: string
  description?: string
  required: boolean
  options?: { value: string; label: string }[]
  default?: unknown
  // multiline: a pi editor dialog's text, edited over several lines.
  multiline?: boolean
}

export interface Question {
  question: string
  header?: string
  options?: { label: string; description?: string }[]
  multiSelect?: boolean
}

// one piece of work a runtime keeps running outside a turn: a backgrounded
// command or subagent (claude), or a command left running as a terminal
// session (codex). started_at is when mega first saw it.
export interface BackgroundJob {
  id: string
  description: string
  kind: string
  started_at?: string
}

export interface Conversation {
  id: string
  project_id: string
  // name is the stored name, which may be empty: the service fills it only at
  // a launch with no type or working context, and on adoption. title is what
  // it is called, worked out by the service: its first working context and
  // then its name, else its name, its types or its harness. the page shows
  // title, but for a row in the side tree (rowName).
  name: string
  title: string
  // what it is and what it is on, the operator's names, in order; [] for
  // none (naming.ts).
  types: string[]
  working_contexts: string[]
  harness: string
  native_id: string
  mode: string
  state: ConversationState
  turn_active: boolean
  // an interrupt has begun and the turn has not ended: answers that would let
  // work go on are refused, deny and dismiss are not. absent otherwise.
  interrupting?: boolean
  // when the turn in flight began, from the service's memory; absent when no
  // turn is in flight.
  turn_started_at?: string
  // when the operator last instructed it, with a prompt sent through mega or
  // a question answered; absent when neither was. a fact about the operator,
  // never attention.
  instructed_at?: string
  // when the operator archived it; absent while it is active. an archived
  // conversation is read, renamed, removed or re-activated, and nothing else.
  archived_at?: string
  attention: Attention
  read_seq: number
  last_seq: number
  model?: string
  version?: string
  // the running mode, as the runtime last reported or mega last confirmed
  // it.
  permission_mode?: string
  // the running harness reported a read-only sandbox (codex); absent
  // otherwise, and with no runtime.
  sandbox_read_only?: boolean
  // the request: what every launch (and, for codex, every prompt) passes.
  // concrete from creation; effort_choice is absent only for a model that
  // takes no effort level (or, rarely, one still to be chosen), and
  // permission_mode_choice for codex.
  permission_mode_choice?: string
  model_choice?: string
  effort_choice?: string
  // the MCP profile every launch asks for, absent for none. what the harness
  // then reports is mcp, below.
  mcp_profile?: string
  // the effort the harness reported, where it reports one (codex). claude
  // never does, so its effort is only ever what was requested.
  effort?: string
  // what the turn in flight asked for and, from its first output, ran with,
  // and where the two differ. a finished turn carries its own on its
  // turn_end event.
  turn_asked?: TurnSettings
  turn_ran?: TurnSettings
  turn_differs?: string[]
  pending: PendingRequest[]
  // the runtime's background jobs; absent when none, or when there is no
  // runtime to ask (unknown, for an unsupervised conversation).
  background?: BackgroundJob[]
  // what the running runtime was launched with; absent with no runtime.
  environment?: RuntimeEnvironment
  // the runtime would start in another environment now.
  environment_stale?: boolean
  // the runtime's MCP servers, counted by status; absent until it has
  // reported them, and with no runtime. the servers are on their own read.
  mcp?: McpSummary
  // how much of the model's context window the session held at its
  // runtime's last report, and when that arrived; absent when no runtime has
  // reported one since mega started. it outlives the runtime.
  context?: ContextUse
}

// a conversation's context use. window is absent where the harness named
// none, and percent, the share of the whole window, then means nothing.
// compact_at and auto_compact are Claude's: where it says it will compact
// the session, and whether it will.
export interface ContextUse {
  tokens: number
  window?: number
  percent: number
  compact_at?: number
  auto_compact?: boolean
  at: string
}

export interface McpSummary {
  servers: number
  connected: number
  connecting: number
  failed: number
  needs_sign_in: number
  disabled: number
}

export type McpStatus = 'connected' | 'connecting' | 'failed' | 'needs_sign_in' | 'disabled'

// ConversationMcp is a conversation's MCP servers in full
// (GET /api/conversations/{id}/mcp): read only, and from memory.
export interface ConversationMcp {
  running: boolean
  reported: boolean
  servers: McpServer[]
}

export interface McpServer {
  name: string
  status: McpStatus
  error?: string
  tools: { name: string; description?: string }[]
}

// one model a harness offers, and the effort levels it takes (none for a
// model without effort levels).
export interface ModelOption {
  id: string
  resolved?: string
  display_name?: string
  description?: string
  efforts: string[]
  default_effort?: string
  is_default: boolean
}

// what a harness offers for a checkout, and what a new conversation there
// copies from the harness's settings. need_effort: the copied model takes an
// effort level and the settings name none, so the operator chooses one.
export interface Models {
  version?: string
  models: ModelOption[]
  copy: { model?: string; effort?: string; mode?: string; need_effort?: boolean }
}

// a turn's model, effort and (claude) permission mode.
export interface TurnSettings {
  model?: string
  effort?: string
  mode?: string
}

// what a turn asked for and what the harness reported it ran with; differs
// names the fields where they are not the same.
export interface TurnRecord {
  asked: TurnSettings
  ran: TurnSettings
  differs?: string[]
}

// About is what a mega says of its own build: what 'mega version' prints,
// where it logs and the identity of the interface it serves. it is all
// central answers on GET /api/version. it is not mega's state.
export interface About {
  version: string
  developer: boolean
  commit?: string
  built?: string
  branch?: string
  go: string
  target: string
  log_file: string
  logs_to_file: boolean
  interface: string
  // what this mega is called, so megas open side by side are not mistaken
  // for each other: the config's name, or the machine's hostname, as
  // name_from says; both absent where there is none, as at central.
  name?: string
  name_from?: 'config' | 'hostname'
}

// MachineAbout is what a machine's service answers on GET /api/version, on
// its own page or through central for one environment: its build, with the
// Claude Agent SDK beside the shim, each harness's tested range by name
// ("2.1.318 to 2.1.326") and what the service's start-up check found, each
// version against it.
export interface MachineAbout extends About {
  claude_sdk: string
  tested: Record<string, string>
  harnesses?: HarnessStatus[]
  // where the configuration snapshots are and when the newest was taken, by
  // name and time only; absent when none are kept (snapshots.keep: 0).
  snapshots?: { dir: string; count: number; newest?: { name: string; taken: string; reason: string } }
  // the Ranger this machine runs over its projects; absent where it is not
  // enabled, as from a mega built before it.
  ranger?: RangerStatus
  // how long this mega had been up when it launched the Ranger that runs now;
  // absent while none runs, and from a mega built before it.
  ranger_start_millis?: number
}

// RangerStatus is a machine's Ranger as it stands: idle with no project to
// serve, starting, running the build it announced, stopping as mega stops it,
// or failed, with why.
export interface RangerStatus {
  state: 'idle' | 'starting' | 'running' | 'stopping' | 'failed'
  build?: string
  reason?: string
}

// isMachine is whether a version answer is a machine's, not central's.
export const isMachine = (about: About): about is MachineAbout => 'tested' in about

// State is everything this mega holds, as the service last confirmed it.
export interface State {
  projects: Project[]
  conversations: Conversation[]
  // the conversations waiting on the operator, in the order to take them.
  needs_you: string[]
  // the "shut down when idle" gate and what is in its way.
  shutdown?: ShutdownGate
  // whether each harness can run in the operator's shell environment, as
  // mega's start-up check found it; absent until that check has run.
  harnesses?: HarnessStatus[]
  // the zone the service runs in, such as America/New_York, which the page
  // says every time in (clock.ts); absent when the service cannot name it.
  time_zone?: string
  // the types the launch dialog offers, as mega's config names them; on
  // central each machine's own are with it, in environments.
  types?: string[]
  // the machine's MCP profiles, by name, [] for none, and the one it suggests
  // for a new conversation; both absent from a mega built before them, and at
  // central, where each machine's own are with it, in environments.
  mcp_profiles?: McpProfile[]
  mcp_default?: string
  // the named workspaces, in the order they were created; [] for none. All
  // projects is not among them: its members are every project, and its
  // stars are each project's own.
  workspaces: Workspace[]
  // the rest is central's alone (central.ts). run is this run of central,
  // within which a machine's generation means something.
  run?: string
  enroll_at?: string
  protocol?: number
  environments?: Environment[]
}

// Environment is one machine enrolled with central. connected is its link
// alone. live says what is shown of it is current, and otherwise it is last
// known, as of reported_at, absent when it has reported nothing since central
// started. generation orders what is heard of it (owners.ts). mismatched is
// the protocol it speaks, when that keeps it out.
export interface Environment {
  id: string
  name: string
  connected: boolean
  live: boolean
  generation: number
  // stopping: central has sent it a shutdown whose outcome is open.
  stopping?: boolean
  reported_at?: string
  mismatched?: number
  harnesses?: HarnessStatus[]
  types: string[]
  // the machine's MCP profiles, as State has a standalone mega's.
  mcp_profiles?: McpProfile[]
  mcp_default?: string
  // shutdown is the machine's own gate, as it last reported it.
  shutdown?: ShutdownGate
}

// Workspace is a named grouping of projects a tab can show alone: its
// members in the order they joined, each with its star there, and whether
// the page counts what waits outside it.
export interface Workspace {
  id: string
  name: string
  show_outside: boolean
  members: { project_id: string; starred: boolean }[]
}

// HarnessStatus is one harness: where its programs were found (where names
// every program, for the log; path the harness's own), or why it cannot run.
export interface HarnessStatus {
  name: string
  found: boolean
  where?: string
  path?: string
  reason?: string
  // the version its --version printed, its tested range, where the version
  // stands (tested, newer, older or unknown) and the sentence for one that
  // needs a look, older or unknown; absent until the version has been read.
  version?: string
  tested?: string
  standing?: string
  note?: string
  // the plan's limits as the harness's conversations last reported them;
  // absent until one has reported since mega started.
  limits?: LimitWindow[]
}

// one window of a plan's limits, as the harness last reported it, in the
// adapter's words: its id, opaque, for telling windows apart; its name, such
// as "Weekly" or "5-hour"; its length in minutes, absent when not known; how
// full (absent when the report gave no figure); when it resets; where it
// stands, such as "near the limit", absent when there is nothing to say;
// and when the report arrived.
export interface LimitWindow {
  id: string
  name?: string
  minutes?: number
  percent?: number
  resets_at?: string
  status?: string
  at: string
}

// Blocker is one conversation holding the shutdown gate, by kind.
export interface Blocker {
  conversation_id: string
  project_id: string
  // what the conversation is called (Conversation.title).
  title: string
  turn: boolean
  requests: number
  background: number
  // settling: a runtime starting.
  settling?: string
}

// ShutdownGate is held by the service in memory: armed, since when, whether
// nothing is in the way, and what is.
export interface ShutdownGate {
  armed: boolean
  armed_at?: string
  idle: boolean
  blockers: Blocker[]
}

export type EventKind =
  | 'runtime'
  | 'user'
  | 'assistant'
  | 'tool_use'
  | 'tool_result'
  | 'request'
  | 'request_resolved'
  | 'turn_end'
  | 'native'

// History is a stretch of a conversation's history, from through through.
// native events come only when asked for, but the stretch covers them.
// earlier is present for a read by turns: what lies before from.
export interface History {
  events: ConversationEvent[]
  from: number
  through: number
  earlier?: { turns: number; events: number }
}

// Invocation is what an action invoked, as its harness's adapter reads it
// from the recorded event: a shell command whole, or a tool's input as named
// fields, each value as text. recorded is false where the event holds
// nothing the adapter can read, and summary, the action's one line, is then
// all there is.
export interface Invocation {
  tool: string
  command?: string
  fields?: { name: string; value: string }[]
  recorded: boolean
  summary?: string
}

export interface ConversationEvent {
  seq: number
  at: string
  kind: EventKind
  origin: 'managed' | 'native' | 'service'
  text?: string
  native_id?: string
  status?: string
  tool?: string
  tool_use_id?: string
  req?: { id: string; kind: string; payload?: RequestPayload | null; outcome?: string }
  // standing, tested and version_note: on a runtime's start, where its
  // version stood against the tested range then, the range, and the
  // sentence for an older or unreadable version.
  facts?: {
    session?: string
    model?: string
    effort?: string
    version?: string
    permission_mode?: string
    cwd?: string
    standing?: string
    tested?: string
    version_note?: string
  }
  // turn: on a turn_end, what the turn asked for and ran with; absent on
  // turns recorded before mega kept it, and where the harness said nothing.
  turn?: TurnRecord
  raw?: unknown
}

export interface StreamFrame {
  // from central alone, on a socket's first message: the sign-in it is under,
  // and this run of central.
  session?: string
  run?: string
  // and on what a machine said: which, and its generation then.
  owner?: string
  generation?: number
  heartbeat?: string
  state_changed?: boolean
  conversation_id?: string
  event?: ConversationEvent
  delta?: string
  // an orderly shutdown's last word, before the stream closes.
  shutdown_finished?: boolean
}
