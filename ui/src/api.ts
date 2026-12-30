import { onCentral } from './central'
import type { About, Conversation, ConversationMcp, History, Invocation, MachineAbout, Models, Project, RangerStatus, State, Workspace } from './types'

export class ApiError extends Error {
  readonly code: string

  constructor(code: string, message: string) {
    super(message)
    this.code = code
  }
}

// the token central wants with every change, which belongs to the sign-in
// this page runs under (central.ts). a standalone mega has none.
let csrf = ''
export const setCsrf = (token: string) => {
  csrf = token
}

// View is the view of a machine an action was asked from: on central's
// page, this run of central and the machine's generation, which central
// checks before anything reaches the machine (Mega-Generation). a standalone
// page has none, and sends none.
export type View = string | undefined

// viewed is what an action sends for the view it was asked from.
const viewed = (view: View): RequestInit | undefined => (view === undefined ? undefined : { headers: { 'Mega-Generation': view } })

// lookup is how the reads that can run a checkout's activation are asked:
// on central they are POSTs, with a change's guards, and carry the view.
const lookup = () => (onCentral ? 'POST' : 'GET')

export async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  onResponse?: (response: Response) => void,
  init?: RequestInit,
): Promise<T> {
  const response = await fetch(path, {
    ...init,
    method,
    headers: {
      ...(init?.headers as Record<string, string> | undefined),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(csrf ? { 'Mega-CSRF': csrf } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  onResponse?.(response)
  const text = await response.text()
  if (response.ok && text === '') {
    return undefined as T
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    throw new ApiError('unreadable', text || `request failed with status ${response.status}`)
  }
  if (!response.ok) {
    const failure = parsed as { code?: string; message?: string }
    throw new ApiError(failure.code ?? 'unknown', failure.message ?? `request failed with status ${response.status}`)
  }
  return parsed as T
}

// shuttingDown is a read refused as unavailable: the service has closed in
// an orderly stop and answers nothing more before it stops. the page keeps
// what it last read, and the refusal is the shutdown, not a failed read.
export const shuttingDown = (error: unknown) => error instanceof ApiError && error.code === 'unavailable'

// buildHeader carries, on every state read, the identity of the interface
// the service now serves.
const buildHeader = 'Mega-Interface-Build'

// getState reads everything this mega holds, and the identity of the
// interface the service serves, which the page compares with its own.
export async function getState(signal?: AbortSignal): Promise<{ state: State; build: string }> {
  let build = ''
  const state = await request<State>('GET', '/api/state', undefined, (response) => {
    build = response.headers.get(buildHeader) ?? ''
  }, { signal })
  return { state, build }
}

// getAbout reads what the service says of its own build: a machine's on its
// own page, and central's own on central's.
export const getAbout = () => request<About | MachineAbout>('GET', '/api/version')

// getAboutOn reads one machine's own build through central, while it is live.
export const getAboutOn = (machine: string) => request<MachineAbout>('GET', `/api/environments/${encodeURIComponent(machine)}/version`)

// the Ranger a machine runs: this mega's on its own page, and on central's
// the machine's the id names, from the view the dialog was opened in. each
// answers how Ranger stands after it. start leaves a running Ranger alone;
// restart replaces it.
const rangerPath = (machine: string | undefined) => (machine === undefined ? '/api/ranger' : `/api/environments/${encodeURIComponent(machine)}/ranger`)
export const startRanger = (machine: string | undefined, view: View) => request<RangerStatus>('POST', `${rangerPath(machine)}/start`, undefined, undefined, viewed(view))
export const restartRanger = (machine: string | undefined, view: View) => request<RangerStatus>('POST', `${rangerPath(machine)}/restart`, undefined, undefined, viewed(view))

// rangerFetch is the fetch a project's Ranger is mounted with (RangerPane):
// its reads go as Ranger asks them, and a change carries central's token and
// the view it was asked from, as any action of the page's does, so central
// sends nothing from a view of the machine that is out of date. a standalone
// page adds nothing.
export function rangerFetch(request: Request, view: View): Promise<Response> {
  if (request.method === 'GET' || request.method === 'HEAD' || (!csrf && view === undefined)) {
    return fetch(request)
  }
  const headers = new Headers(request.headers)
  if (csrf) {
    headers.set('Mega-CSRF', csrf)
  }
  if (view !== undefined) {
    headers.set('Mega-Generation', view)
  }
  return fetch(new Request(request, { headers }))
}

// createProject registers a checkout, and with a workspace's id admits it
// there in the same write.
export const createProject = (name: string, checkout: string, workspaceId?: string) =>
  request<Project>('POST', '/api/projects', workspaceId ? { name, checkout, workspace_id: workspaceId } : { name, checkout })

// Folders is one folder as the register dialog's picker shows it: its
// folders, each marked a git checkout or registered, the way up (absent at
// the projects root) and whether the listing stopped at its bound. paths
// are shown with ~ for the home directory.
export interface Folders {
  path: string
  full: string
  parent?: string
  root: string
  entries: { name: string; git: boolean; registered?: string }[]
  stopped: boolean
  // note says why nothing is listed: outside the root, missing, unreadable.
  note?: string
}

// getFolders lists a folder inside the projects root; '' is the root. on
// central it is the root of the machine named.
export const getFolders = (path: string, machine = '') =>
  request<Folders>('GET', `${onCentral ? `/api/environments/${encodeURIComponent(machine)}` : '/api'}/folders?path=${encodeURIComponent(path)}`)

// Registered is what came of a registration on a machine at central: the
// project, whether central holds a report that names it, whether it joined
// the workspace asked for, and whether that workspace was gone by then.
export interface Registered {
  project: Project
  reported: boolean
  joined: boolean
  workspace_gone: boolean
}

// registerOn registers a checkout on a machine from central's page, from the
// view of it the operator chose it in, and asks central to add it to its own
// workspace once the machine reports it.
export const registerOn = (machine: string, name: string, checkout: string, workspaceId: string | undefined, view: View) =>
  request<Registered>(
    'POST',
    `/api/environments/${encodeURIComponent(machine)}/projects`,
    workspaceId ? { name, checkout, workspace_id: workspaceId } : { name, checkout },
    undefined,
    viewed(view),
  )

// unanswered is why what was asked of a machine may or may not have been
// done, or null for a refusal, after which nothing was.
export function unanswered(machine: string, failure: unknown): string | null {
  if (!(failure instanceof ApiError)) {
    return 'the connection to the page was lost before the answer came'
  }
  if (failure.code === 'outcome_unknown') {
    return `its answer was lost on the way from ${machine} to central`
  }
  // unknown is an error with no code of mega's, which is no answer of mega's.
  if (failure.code === 'unreadable' || failure.code === 'unknown') {
    return 'what came back was not its answer'
  }
  return null
}

export const renameProject = (id: string, name: string, view: View) =>
  request<Project>('PATCH', `/api/projects/${encodeURIComponent(id)}`, { name }, undefined, viewed(view))

// setProjectMcpProfile sets the MCP profile a project prefers for new
// conversations, '' to follow its machine's default.
export const setProjectMcpProfile = (id: string, name: string, view: View) =>
  request<Project>('PUT', `/api/projects/${encodeURIComponent(id)}/mcp-profile`, { mcp_profile: name }, undefined, viewed(view))

// a star in all projects is the project's own: the service writes it, and
// every browser learns of it through the stream's state_changed. central's
// are its own, and never reach a machine.
export const starProject = (id: string, starred: boolean) =>
  onCentral
    ? request<void>(starred ? 'PUT' : 'DELETE', `/api/stars/${encodeURIComponent(id)}`)
    : request<Project>('PATCH', `/api/projects/${encodeURIComponent(id)}`, { starred })

// the named workspaces. each command changes one workspace, and one member,
// applied by the service to what it holds then, and answers with the
// workspace as written; every browser learns of it through state_changed.
const workspacePath = (id: string) => `/api/workspaces/${encodeURIComponent(id)}`
const memberPath = (id: string, projectId: string) => `${workspacePath(id)}/projects/${encodeURIComponent(projectId)}`

export const createWorkspace = (name: string) => request<Workspace>('POST', '/api/workspaces', { name })

export const renameWorkspace = (id: string, name: string) => request<Workspace>('PATCH', workspacePath(id), { name })

export const showOutside = (id: string, show: boolean) => request<Workspace>('PATCH', workspacePath(id), { show_outside: show })

export const deleteWorkspace = (id: string) => request<void>('DELETE', workspacePath(id))

export const joinWorkspace = (id: string, projectId: string) => request<Workspace>('PUT', memberPath(id, projectId))

export const leaveWorkspace = (id: string, projectId: string) => request<Workspace>('DELETE', memberPath(id, projectId))

// starInWorkspace never admits the project: the service refuses a star for
// one that is not a member.
export const starInWorkspace = (id: string, projectId: string, starred: boolean) => request<Workspace>('PATCH', memberPath(id, projectId), { starred })

export const removeProject = (id: string, view: View) =>
  request<void>('DELETE', `/api/projects/${encodeURIComponent(id)}`, undefined, undefined, viewed(view))

const conversationPath = (id: string) => `/api/conversations/${encodeURIComponent(id)}`

// Place is where a move puts a conversation: just before or just after a
// sibling in its project.
export type Place = { before: string } | { after: string }

// moving a conversation sets its project's order for every browser: the
// service applies it to the order as it stands, and every page learns the
// confirmed order through the stream's state_changed.
export const moveConversation = (id: string, place: Place, view: View) => request<void>('POST', `${conversationPath(id)}/move`, place, undefined, viewed(view))

// getMcp reads a conversation's MCP servers in full. it is read only.
export const getMcp = (id: string) => request<ConversationMcp>('GET', `${conversationPath(id)}/mcp`)

// what the operator chose at launch. the launch dialog sends concrete values;
// a field left empty is copied once from the harness's settings.
export interface LaunchChoice {
  permissionMode: string
  model: string
  effort: string
  // '' for none, which is sent as nothing at all.
  mcpProfile: string
  types: string[]
  workingContexts: string[]
}

export const startConversation = (projectId: string, harness: string, name: string, prompt: string, choice: LaunchChoice, view: View) =>
  request<Conversation>('POST', `/api/projects/${encodeURIComponent(projectId)}/conversations`, {
    harness,
    name,
    prompt,
    permission_mode: choice.permissionMode,
    model: choice.model,
    effort: choice.effort,
    ...(choice.mcpProfile ? { mcp_profile: choice.mcpProfile } : {}),
    types: choice.types,
    working_contexts: choice.workingContexts,
  }, undefined, viewed(view))

export const getModels = (projectId: string, harness: string, view: View) =>
  request<Models>(lookup(), `/api/projects/${encodeURIComponent(projectId)}/models?harness=${encodeURIComponent(harness)}`, undefined, undefined, viewed(view))

// getInvocation reads what the action at seq invoked, as its harness's
// adapter reads it from the recorded event: asked for when the row is
// expanded, never stored again.
export const getInvocation = (conversationId: string, seq: number) =>
  request<Invocation>('GET', `/api/conversations/${encodeURIComponent(conversationId)}/events/${seq}/invocation`)

// paths in a project's checkout matching q, best first, at most twenty;
// directories end in a slash. for q starting with ~/ or /, with directories
// named beyond the checkout (config path_search), paths under them instead,
// files before directories and a directory's own files first, newest first,
// shown with ~, and full holds each one's absolute path; stopped names each
// named directory whose listing stopped at its bound. names only: the
// service reads no file.
export const getPaths = (projectId: string, q: string, view: View) =>
  request<{ paths: string[]; full?: string[]; stopped?: string[] }>(lookup(), `/api/projects/${encodeURIComponent(projectId)}/paths?q=${encodeURIComponent(q)}`, undefined, undefined, viewed(view))

// the harness's answer to a switch. only a confirmed switch moves the live mode,
// and only once the runtime's report of it is recorded. next_prompt is a model
// or effort change codex takes with the next prompt.
export interface ModeOutcome {
  outcome: 'confirmed' | 'refused' | 'unconfirmed' | 'stored' | 'next_prompt'
  message?: string
}

export const setModel = (id: string, model: string, effort: string, view: View) =>
  request<ModeOutcome>('POST', `${conversationPath(id)}/model`, { model, effort }, undefined, viewed(view))

export const setPermissionMode = (id: string, mode: string, view: View) =>
  request<ModeOutcome>('POST', `${conversationPath(id)}/permission-mode`, { mode }, undefined, viewed(view))

// setConversationMcpProfile sets the MCP profile a stopped conversation's next
// start asks for, '' for none. it starts nothing.
export const setConversationMcpProfile = (id: string, name: string, view: View) =>
  request<Conversation>('PUT', `${conversationPath(id)}/mcp-profile`, { mcp_profile: name }, undefined, viewed(view))

// updateConversation replaces a conversation's name, types and working
// contexts, each whole.
export const updateConversation = (id: string, name: string, types: string[], workingContexts: string[], view: View) =>
  request<Conversation>('PATCH', conversationPath(id), { name, types, working_contexts: workingContexts }, undefined, viewed(view))

export const removeConversation = (id: string, view: View) => request<void>('DELETE', conversationPath(id), undefined, undefined, viewed(view))

// archiveConversation takes a conversation off the active list, kept whole,
// releasing an idle runtime first and answering once it has exited;
// reactivateConversation brings it back, in its place.
export const archiveConversation = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/archive`, undefined, undefined, viewed(view))
export const reactivateConversation = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/reactivate`, undefined, undefined, viewed(view))

// HistoryRead names a part of a conversation's history: the newest turns
// (turns alone), the turns before a seq (before, with turns), everything
// before a seq (before alone), or everything after one (since).
export interface HistoryRead {
  turns?: number
  before?: number
  since?: number
  native: boolean
}

// historyPath is the request a history read makes, which the page also shows
// while it waits.
export function historyPath(id: string, read: HistoryRead): string {
  const query = new URLSearchParams()
  if (read.since !== undefined) {
    query.set('since', String(read.since))
  }
  if (read.before !== undefined) {
    query.set('before', String(read.before))
  }
  if (read.turns !== undefined) {
    query.set('turns', String(read.turns))
  }
  if (read.native) {
    query.set('native', '1')
  }
  return `${conversationPath(id)}/events?${query.toString()}`
}

export const getHistory = (id: string, read: HistoryRead, signal: AbortSignal) => request<History>('GET', historyPath(id, read), undefined, undefined, { signal })

// accepted posts what is accepted only by mega's own acceptance, a 202: any
// other success came from something in between, and says nothing of it.
async function accepted(path: string, body: unknown, view: View): Promise<void> {
  let status = 0
  await request<void>('POST', path, body, (response) => (status = response.status), viewed(view))
  if (status !== 202) {
    throw new ApiError('unreadable', `a ${status} came back in place of mega's acceptance`)
  }
}

export const sendPrompt = (id: string, text: string, view: View) => accepted(`${conversationPath(id)}/prompt`, { text }, view)

// suspending a project releases its idle runtimes and is answered once they
// have exited, which can take half a minute; resuming one starts nothing.
export const suspendProject = (id: string, view: View) => accepted(`/api/projects/${encodeURIComponent(id)}/suspend`, undefined, view)
export const resumeProject = (id: string, view: View) => accepted(`/api/projects/${encodeURIComponent(id)}/resume`, undefined, view)

export interface Answer {
  // dismiss: a pi dialog's own cancel, sent only when the operator presses
  // Dismiss, where the request offers it.
  decision?: 'allow' | 'deny' | 'allow_session' | 'dismiss'
  message?: string
  answers?: Record<string, string>
}

export const answerRequest = (id: string, requestId: string, answer: Answer, view: View) =>
  request<void>('POST', `${conversationPath(id)}/answer`, { request_id: requestId, ...answer }, undefined, viewed(view))

export const interruptConversation = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/interrupt`, undefined, undefined, viewed(view))

export const releaseConversation = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/release`, undefined, undefined, viewed(view))

export const resumeConversation = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/resume`, undefined, undefined, viewed(view))

// startRuntime starts a stopped conversation's runtime on its session, sending
// nothing.
export const startRuntime = (id: string, view: View) => request<void>('POST', `${conversationPath(id)}/start`, undefined, undefined, viewed(view))

export interface DiscoveredSession {
  native_id: string
  preview: string
  created_at?: string
  updated_at?: string
}

// discoverSessions lists the sessions in the checkout no conversation holds,
// and how many it left out because one does.
export const discoverSessions = (projectId: string, harness: string, view: View) =>
  request<{ sessions: DiscoveredSession[]; held: number }>(
    lookup(),
    `/api/projects/${encodeURIComponent(projectId)}/discover?harness=${encodeURIComponent(harness)}`,
    undefined,
    undefined,
    viewed(view),
  )

// Look is how a session began and left off, bounded, read when a row is
// picked in the adopt dialog and shown nowhere else. cut names the parts cut
// short: first, last or reply.
export interface Look {
  first_prompt: string
  last_prompt?: string
  last_reply?: string
  prompts: number
  cut?: string[]
}

export const getLook = (projectId: string, harness: string, session: string, view: View) =>
  request<Look>(
    lookup(),
    `/api/projects/${encodeURIComponent(projectId)}/look?harness=${encodeURIComponent(harness)}&session=${encodeURIComponent(session)}`,
    undefined,
    undefined,
    viewed(view),
  )

export const adoptSession = (projectId: string, harness: string, nativeId: string, name: string, view: View) =>
  request<Conversation>('POST', `/api/projects/${encodeURIComponent(projectId)}/adopt`, {
    harness,
    native_id: nativeId,
    name,
  }, undefined, viewed(view))

export const readConversation = (id: string, seq: number, view: View) =>
  request<void>('POST', `${conversationPath(id)}/read`, { seq }, undefined, viewed(view))

// the "shut down when idle" gate. arm and cancel are announced to every page;
// shut down is refused unless armed and idle, and then stops the service as a
// signal does.
export const armShutdown = () => request<void>('POST', '/api/shutdown/arm')
export const cancelShutdown = () => request<void>('POST', '/api/shutdown/cancel')
export const shutDown = () => request<void>('POST', '/api/shutdown')

// on central's page each machine has its own gate, asked from the view of it
// the operator acted on. the shutdown names the armed_at of the gate the
// operator confirmed, and central answers it only once it has heard the
// machine stop.
const gateOf = (machine: string) => `/api/environments/${encodeURIComponent(machine)}/shutdown`
export const armShutdownOn = (machine: string, view: View) => request<void>('POST', `${gateOf(machine)}/arm`, undefined, undefined, viewed(view))
export const cancelShutdownOn = (machine: string, view: View) => request<void>('POST', `${gateOf(machine)}/cancel`, undefined, undefined, viewed(view))
// central confirms with a 200 alone: any other success came from something
// in between, and says nothing of the shutdown.
export async function shutDownOn(machine: string, armedAt: string, view: View): Promise<void> {
  let status = 0
  await request<void>('POST', gateOf(machine), { armed_at: armedAt }, (response) => (status = response.status), viewed(view))
  if (status !== 200) {
    throw new ApiError('unreadable', `a ${status} came back in place of central's confirmation`)
  }
}

// the operator approves the file at the full digest of the version the page
// showed; a file that has changed since is refused.
export const approveEnvironment = (projectId: string, digest: string, view: View) =>
  request<Project>('POST', `/api/projects/${encodeURIComponent(projectId)}/environment/approve`, { digest }, undefined, viewed(view))

// the operator's local override: ignore the repository's file, or run another
// activation in its place.
export const setEnvironmentOverride = (projectId: string, override: { ignore: boolean; activate?: string }, view: View) =>
  request<Project>('PUT', `/api/projects/${encodeURIComponent(projectId)}/environment/override`, override, undefined, viewed(view))

export const clearEnvironmentOverride = (projectId: string, view: View) =>
  request<Project>('DELETE', `/api/projects/${encodeURIComponent(projectId)}/environment/override`, undefined, undefined, viewed(view))

// a live resolution: names and a fingerprint, and the changed variables'
// values only when asked for. the values live in the asking page's memory.
export interface Resolved {
  at: string
  source: string
  changed: string[]
  fingerprint: string
  values?: Record<string, string>
}

export const resolveEnvironment = (projectId: string, values: boolean, view: View) =>
  request<Resolved>('POST', `/api/projects/${encodeURIComponent(projectId)}/environment/resolve${values ? '?values=1' : ''}`, undefined, undefined, viewed(view))

// the approved version, found in the checkout's git history by its
// fingerprint; nothing but the fingerprint is stored.
export interface ApprovedVersion {
  digest?: string
  fingerprint?: string
  at: string
  available: boolean
  content?: string
  found?: string
}

export const getApprovedVersion = (projectId: string) =>
  request<ApprovedVersion>('GET', `/api/projects/${encodeURIComponent(projectId)}/environment/approved`)
