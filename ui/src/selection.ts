import { onCentral } from './central'

// the tab's address says what it shows: the workspace in the query,
// ?workspace=<id>, none for all projects, and the selected project or
// conversation, or a workspace's own page, in the hash, so a reload, a
// bookmark or a second tab opens the same place. folds and filters are kept
// out of it.

// a selection: a project or a conversation by id; a project's Ranger, by the
// project's id (ranger), whose own route follows in the hash, as
// #/r/<id>/i/<slug>; the management page of the tab's workspace (workspace,
// id ''); or the page that creates one (new-workspace, id ''). central also
// has the page of its machines (environments, id ''), and a page for each, by
// its enrollment's id (environments).
export type Selection = { kind: 'project' | 'conversation' | 'ranger' | 'workspace' | 'new-workspace' | 'environments'; id: string }

// rangerPrefix is the start of a project's Ranger address, which Ranger is
// given as its hash prefix: its route continues it with / or ?.
export const rangerPrefix = (id: string) => `#/r/${encodeURIComponent(id)}`

// rangerOf is the project whose Ranger a hash is, or null.
function rangerOf(hash: string): string | null {
  const match = /^#\/r\/([^/?#]+)(?:[/?#]|$)/.exec(hash)
  return match ? decodeURIComponent(match[1]) : null
}

export function parseHash(): Selection | null {
  const environments = onCentral && /^#\/environments(?:\/(.+))?$/.exec(window.location.hash)
  if (environments) {
    return { kind: 'environments', id: decodeURIComponent(environments[1] ?? '') }
  }
  if (window.location.hash === '#/w') {
    return { kind: 'workspace', id: '' }
  }
  if (window.location.hash === '#/w/new') {
    return { kind: 'new-workspace', id: '' }
  }
  const ranger = rangerOf(window.location.hash)
  if (ranger !== null) {
    return { kind: 'ranger', id: ranger }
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
      return selection.id === '' ? '#/environments' : `#/environments/${encodeURIComponent(selection.id)}`
    case 'ranger':
      return rangerPrefix(selection.id)
    default:
      return `#/${selection.kind === 'project' ? 'p' : 'c'}/${encodeURIComponent(selection.id)}`
  }
}

export function select(selection: Selection) {
  remember()
  window.location.hash = hashOf(selection)
}

// each project's last place in its Ranger in this tab: the hash and the
// history entry's state together, since Ranger keeps in the state the list an
// item was opened from, which its Save returns to. it is noted whenever the
// page reads an address that is a Ranger's, and as mega itself moves the tab
// away, and is kept for this page's life only.
const places = new Map<string, { hash: string; state: unknown }>()

function remember() {
  const id = rangerOf(window.location.hash)
  if (id !== null) {
    places.set(id, { hash: window.location.hash, state: window.history.state })
  }
}

// openRanger opens a project's Ranger where this tab left it, with that
// place's history state, in a new history entry, or at its start if it has
// not been opened here; the tab's workspace stays as it is. Ranger and the
// page both hear of it as of Back or Forward.
export function openRanger(id: string) {
  remember()
  const place = places.get(id) ?? { hash: rangerPrefix(id), state: null }
  if (window.location.hash === place.hash) {
    return
  }
  window.history.pushState(place.state, '', window.location.pathname + window.location.search + place.hash)
  window.dispatchEvent(new PopStateEvent('popstate', { state: place.state }))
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
  remember()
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
  remember()
  window.history.pushState(null, '', workspaceHref(id) + (restore ? hashOf(restore) : ''))
  href = window.location.href
  current = { workspace: addressedWorkspace(), selection: parseHash(), restored: restore?.kind === 'conversation' }
  notify()
}

// replaceSelection moves the tab to another selection in the history entry it
// is in, so that Back passes over the one left.
export function replaceSelection(selection: Selection) {
  remember()
  window.history.replaceState(null, '', window.location.pathname + window.location.search + hashOf(selection))
  notify()
}
