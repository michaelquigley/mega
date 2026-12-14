// workspaces: the tab shows one workspace at a time, the one its address
// names (selection.ts), or all projects, every registered project, when it
// names none. what the tab shows of this mega is worked out here, once, from
// the confirmed state and the address, and the side panel, the rail, the
// main column, ctrl+/ and the tab's title all read it. a workspace is
// presentation only: it keeps unrelated projects out of sight and guards
// nothing.
import type { Conversation, Project, State, Workspace } from './types'
import type { Selection } from './selection'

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
  // the projects shown, in the state's order, each with its star here.
  projects: Project[]
  // the waiting conversations in those projects, in the service's order.
  waiting: string[]
  // how many wait in projects outside, counted only while the workspace
  // shows activity outside it; 0 in all projects, which has no outside.
  outside: number
}

// viewOf is the view of state through the workspace id; before the first
// read there is nothing to show.
export function viewOf(state: State | null, id: string | null): View {
  if (state === null) {
    return { id, workspace: null, unavailable: false, name: id === null ? allProjects : '', projects: [], waiting: [], outside: 0 }
  }
  if (id === null) {
    return { id, workspace: null, unavailable: false, name: allProjects, projects: state.projects, waiting: state.needs_you, outside: 0 }
  }
  const workspace = state.workspaces.find((w) => w.id === id) ?? null
  if (workspace === null) {
    return { id, workspace: null, unavailable: true, name: 'Workspace unavailable', projects: [], waiting: [], outside: 0 }
  }
  const stars = new Map(workspace.members.map((m) => [m.project_id, m.starred]))
  const projects = state.projects.filter((p) => stars.has(p.id)).map((p) => ({ ...p, starred: stars.get(p.id) === true }))
  const inside = new Set(projects.map((p) => p.id))
  const projectOf = new Map(state.conversations.map((c) => [c.id, c.project_id]))
  const waiting = state.needs_you.filter((id) => inside.has(projectOf.get(id) ?? ''))
  return { id, workspace, unavailable: false, name: workspace.name, projects, waiting, outside: workspace.show_outside ? state.needs_you.length - waiting.length : 0 }
}

// shows is whether the view holds a project.
export const shows = (view: View, projectId: string): boolean => view.projects.some((p) => p.id === projectId)

// showsConversation is whether the view holds a conversation's project.
export function showsConversation(view: View, conversations: Conversation[], id: string): boolean {
  const conversation = conversations.find((c) => c.id === id)
  return conversation !== undefined && shows(view, conversation.project_id)
}

// shown is the selection as the main column may show it: a project or a
// conversation outside the view is not shown, nor read, and the column is
// left clear; the workspace's own pages are shown while it exists.
export function shown(view: View, conversations: Conversation[], selection: Selection | null): Selection | null {
  switch (selection?.kind) {
    case 'project':
      return shows(view, selection.id) ? selection : null
    case 'conversation':
      return showsConversation(view, conversations, selection.id) ? selection : null
    case 'workspace':
      return view.unavailable ? null : selection
    default:
      return selection ?? null
  }
}

// restoring is what a switch to the workspace id opens: its last
// conversation in the tab (remembered), while that is still active there,
// else nothing. nothing carries over from the workspace left.
export function restoring(state: State | null, id: string | null, remembered: string | null): Selection | null {
  const conversation = state?.conversations.find((c) => c.id === remembered)
  if (!conversation || conversation.archived_at || !shows(viewOf(state, id), conversation.project_id)) {
    return null
  }
  return { kind: 'conversation', id: conversation.id }
}

// needing is the workspaces whose needs-you list holds anything, by id, null
// for all projects: the projects of what waits, a request or unread output
// alike, and each named workspace with any of them as a member, so a shared
// project marks every workspace it is in; all projects whenever anything
// waits, in a project of no named workspace too. it is for the switcher's
// list, which asks about every workspace whatever the tab's workspace shows
// of activity outside it, and widens nothing the panel shows.
export function needing(state: State | null): ReadonlySet<string | null> {
  const found = new Set<string | null>()
  if (!state || state.needs_you.length === 0) {
    return found
  }
  found.add(null)
  const projectOf = new Map(state.conversations.map((c) => [c.id, c.project_id]))
  const waiting = new Set(state.needs_you.map((id) => projectOf.get(id)))
  for (const workspace of state.workspaces) {
    if (workspace.members.some((m) => waiting.has(m.project_id))) {
      found.add(workspace.id)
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
