// workspaces: the tab shows one workspace at a time, the one its address
// names (selection.ts), or all projects, every registered project, when it
// names none. what the tab shows of this mega is worked out here, once, from
// the confirmed state and the address, and the side panel, the rail, the
// main column, ctrl+/ and the tab's title all read it. a workspace is
// presentation only: it keeps unrelated projects out of sight and guards
// nothing.
import type { Conversation, Project, State, Workspace } from './types'
import type { Selection } from './selection'
import { isSuspended } from './suspension'

export const allProjects = 'all projects'

// switcherShortcut opens the workspace switcher, as its control's title says.
export const switcherShortcut = 'Ctrl+|'

// isSwitcherKey is ctrl+|: ctrl and shift with the physical backslash key,
// and no alt, which the operator's browser takes before the page sees it.
export function isSwitcherKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && event.code === 'Backslash'
}

// View is what the tab shows of this mega.
export interface View {
  // the workspace the address names, null for all projects.
  id: string | null
  // that workspace, while it exists.
  workspace: Workspace | null
  // the address names a workspace this mega does not hold: deleted, or never
  // there. nothing is shown, never all projects in its place.
  unavailable: boolean
  // what the switcher and the tab's title call it: its name, all projects,
  // or Workspace unavailable.
  name: string
  // the projects in it, in the state's order, each with its star here. the
  // suspended ones are among them: Search, their pages and their history take
  // in every one, and the side panel and the rail leave them out (App).
  projects: Project[]
  // the waiting conversations in those projects, in the service's order.
  waiting: string[]
  // what those show (Wait), the rail's count in its colour.
  waits: Wait | null
  // how many wait in projects outside, counted only while the workspace
  // shows activity outside it; 0 in all projects, which has no outside.
  outside: number
  // what those outside show, null while none is counted.
  outsideWaits: Wait | null
}

// Wait is what an indicator over some waiting conversations shows, in the
// colour of the mark it names: request while any of them has a pending
// request, and unread while all that waits is output. with nothing waiting
// it shows nothing (null).
export type Wait = 'request' | 'unread'

// waitsOf is what the waiting conversations ids show, by their attention in
// state.
function waitsOf(state: State, ids: string[]): Wait | null {
  if (ids.length === 0) {
    return null
  }
  const asking = new Set(ids)
  return state.conversations.some((c) => c.attention === 'request' && asking.has(c.id)) ? 'request' : 'unread'
}

// viewOf is the view of state through the workspace id; before the first
// read there is nothing to show.
export function viewOf(state: State | null, id: string | null): View {
  if (state === null) {
    return { id, workspace: null, unavailable: false, name: id === null ? allProjects : '', projects: [], waiting: [], waits: null, outside: 0, outsideWaits: null }
  }
  if (id === null) {
    return { id, workspace: null, unavailable: false, name: allProjects, projects: state.projects, waiting: state.needs_you, waits: waitsOf(state, state.needs_you), outside: 0, outsideWaits: null }
  }
  const workspace = state.workspaces.find((w) => w.id === id) ?? null
  if (workspace === null) {
    return { id, workspace: null, unavailable: true, name: 'Workspace unavailable', projects: [], waiting: [], waits: null, outside: 0, outsideWaits: null }
  }
  const stars = new Map(workspace.members.map((m) => [m.project_id, m.starred]))
  const projects = state.projects.filter((p) => stars.has(p.id)).map((p) => ({ ...p, starred: stars.get(p.id) === true }))
  const inside = new Set(projects.map((p) => p.id))
  const projectOf = new Map(state.conversations.map((c) => [c.id, c.project_id]))
  const waiting = state.needs_you.filter((id) => inside.has(projectOf.get(id) ?? ''))
  const outside = workspace.show_outside ? state.needs_you.filter((id) => !inside.has(projectOf.get(id) ?? '')) : []
  return { id, workspace, unavailable: false, name: workspace.name, projects, waiting, waits: waitsOf(state, waiting), outside: outside.length, outsideWaits: waitsOf(state, outside) }
}

// shows is whether the view holds a project.
export const shows = (view: View, projectId: string): boolean => view.projects.some((p) => p.id === projectId)

// showsConversation is whether the view holds a conversation's project.
export function showsConversation(view: View, conversations: Conversation[], id: string): boolean {
  const conversation = conversations.find((c) => c.id === id)
  return conversation !== undefined && shows(view, conversation.project_id)
}

// shown is the selection as the main column may show it: a project, its
// Ranger or a conversation outside the view is not shown, nor read, and the
// column is left clear; the workspace's own pages and Search are shown while
// it exists. a suspended project's Ranger is closed, and its address shows the
// project's page.
export function shown(view: View, conversations: Conversation[], selection: Selection | null): Selection | null {
  switch (selection?.kind) {
    case 'project':
      return shows(view, selection.id) ? selection : null
    case 'ranger': {
      const project = view.projects.find((p) => p.id === selection.id)
      if (!project) {
        return null
      }
      return isSuspended(project) ? { kind: 'project', id: project.id } : selection
    }
    case 'conversation':
      return showsConversation(view, conversations, selection.id) ? selection : null
    case 'workspace':
    case 'search':
      return view.unavailable ? null : selection
    default:
      return selection ?? null
  }
}

// restoring is what a switch to the workspace id opens: its last
// conversation in the tab (remembered), while that is still active there and
// its project is not suspended, else nothing. nothing carries over from the workspace left.
export function restoring(state: State | null, id: string | null, remembered: string | null): Selection | null {
  const conversation = state?.conversations.find((c) => c.id === remembered)
  if (!conversation || conversation.archived_at) {
    return null
  }
  const project = viewOf(state, id).projects.find((p) => p.id === conversation.project_id)
  if (!project || isSuspended(project)) {
    return null
  }
  return { kind: 'conversation', id: conversation.id }
}

// needing is what waits in each workspace whose needs-you list holds
// anything (waitsOf), by id, null for all projects: a named workspace's is
// what waits in its members' projects, so a shared project marks every
// workspace it is in, and all projects' is everything that waits, in a
// project of no named workspace too. it is for the switcher's list, which
// asks about every workspace whatever the tab's workspace shows of activity
// outside it, and widens nothing the panel shows.
export function needing(state: State | null): ReadonlyMap<string | null, Wait> {
  const found = new Map<string | null, Wait>()
  if (!state || state.needs_you.length === 0) {
    return found
  }
  found.set(null, waitsOf(state, state.needs_you)!)
  const projectOf = new Map(state.conversations.map((c) => [c.id, c.project_id]))
  for (const workspace of state.workspaces) {
    const members = new Set(workspace.members.map((m) => m.project_id))
    const waits = waitsOf(state, state.needs_you.filter((id) => members.has(projectOf.get(id) ?? '')))
    if (waits !== null) {
      found.set(workspace.id, waits)
    }
  }
  return found
}

// workspaceOrder is the named workspaces by name, the same name in another
// case by id; the switcher lists them after all projects, which it adds
// itself, and Project settings lists them alone.
export function workspaceOrder(workspaces: Workspace[]): Workspace[] {
  return [...workspaces].sort((a, b) => {
    const left = a.name.toLowerCase()
    const right = b.name.toLowerCase()
    return left !== right ? (left < right ? -1 : 1) : a.id < b.id ? -1 : 1
  })
}
