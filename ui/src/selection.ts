import { onCentral } from './central'

// the tab's address says what it shows: the workspace in the query,
// ?workspace=<id>, none for all projects, and the selected project or
// conversation, or a workspace's own page, in the hash, so a reload, a
// bookmark or a second tab opens the same place. folds and filters are kept
// out of it.

// a selection: a project or a conversation by id; the management page of the
// tab's workspace (workspace, id ''); or the page that creates one
// (new-workspace, id ''). central has the page of its machines (environments,
// id '') and no workspaces of its own to manage yet.
export type Selection = { kind: 'project' | 'conversation' | 'workspace' | 'new-workspace' | 'environments'; id: string }

export function parseHash(): Selection | null {
  if (onCentral && window.location.hash === '#/environments') {
    return { kind: 'environments', id: '' }
  }
  if (!onCentral && window.location.hash === '#/w') {
    return { kind: 'workspace', id: '' }
  }
  if (!onCentral && window.location.hash === '#/w/new') {
    return { kind: 'new-workspace', id: '' }
  }
  const match = /^#\/(p|c)\/(.+)$/.exec(window.location.hash)
  if (!match) {
    return null
  }
  return { kind: match[1] === 'p' ? 'project' : 'conversation', id: decodeURIComponent(match[2]) }
}

export function hashOf(selection: Selection): string {
  switch (selection.kind) {
    case 'workspace':
      return '#/w'
    case 'new-workspace':
      return '#/w/new'
    case 'environments':
      return '#/environments'
    default:
      return `#/${selection.kind === 'project' ? 'p' : 'c'}/${encodeURIComponent(selection.id)}`
  }
}

export function select(selection: Selection) {
  window.location.hash = hashOf(selection)
}

// the workspace the address names, or null for all projects.
export function addressedWorkspace(): string | null {
  return new URLSearchParams(window.location.search).get('workspace') || null
}

// workspaceHref is a workspace's address with nothing selected: what a
// choice in the switcher links to, so a modified press opens it in a new tab.
export function workspaceHref(id: string | null): string {
  return id === null ? window.location.pathname : `${window.location.pathname}?workspace=${encodeURIComponent(id)}`
}

// Address is the workspace and the selection, read together, and whether a
// switch in the tab restored that selection (switchWorkspace): true from the
// switch until the address next moves, by a press, a link, Back or Forward,
// and never after a reload.
export interface Address {
  workspace: string | null
  selection: Selection | null
  restored: boolean
}

let href = ''
let current: Address = { workspace: null, selection: null, restored: false }
const listeners = new Set<() => void>()

function read(): Address {
  if (window.location.href !== href) {
    href = window.location.href
    current = { workspace: addressedWorkspace(), selection: parseHash(), restored: false }
  }
  return current
}

const notify = () => {
  for (const listener of listeners) {
    listener()
  }
}

// address is the tab's address, as React reads it: a press, a link, Back
// and Forward all move it.
export const address = {
  subscribe(listener: () => void) {
    if (listeners.size === 0) {
      window.addEventListener('hashchange', notify)
      window.addEventListener('popstate', notify)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) {
        window.removeEventListener('hashchange', notify)
        window.removeEventListener('popstate', notify)
      }
    }
  },
  get: read,
}

// switchWorkspace moves the tab to another workspace in place, with the
// address and the selection moving together in one history entry: restore is
// what the destination opens, or null to clear the main column. only a
// conversation it opens is marked restored.
export function switchWorkspace(id: string | null, restore: Selection | null) {
  window.history.pushState(null, '', workspaceHref(id) + (restore ? hashOf(restore) : ''))
  href = window.location.href
  current = { workspace: addressedWorkspace(), selection: parseHash(), restored: restore?.kind === 'conversation' }
  notify()
}
