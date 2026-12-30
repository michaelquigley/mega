import type { MouseEvent } from 'react'
import { onCentral } from './central'

// the tab's address says what it shows: the workspace in the query,
// ?workspace=<id>, none for all projects, and the selected project or
// conversation, or a workspace's own page, in the hash, so a reload, a
// bookmark or a second tab opens the same place. folds and filters are kept
// out of it.

// a selection: a project or a conversation by id; a project's Ranger, by the
// project's id (ranger), whose own route follows in the hash, as
// #/r/<id>/i/<slug>; Search in the tab's workspace (search, id ''), whose text
// and scope are on its history entry; the management page of the tab's
// workspace (workspace, id ''); or the page that creates one (new-workspace,
// id ''). central also
// has the page of its machines (environments, id ''), and a page for each, by
// its enrollment's id (environments).
export type Selection = { kind: 'project' | 'conversation' | 'ranger' | 'search' | 'workspace' | 'new-workspace' | 'environments'; id: string }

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
  if (window.location.hash === '#/search') {
    return { kind: 'search', id: '' }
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
    case 'search':
      return '#/search'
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
  const hash = hashOf(selection)
  if (window.location.hash === hash) {
    // what is open already, chosen again: the address stands, and the visit is
    // a new one.
    current = { ...read(), visit: current.visit + 1 }
    notify()
    return
  }
  window.location.hash = hash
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
// and never after a reload. visit numbers the tab's visits to what it shows:
// it is another each time the address moves, and each time what is open already
// is chosen again (select).
export interface Address {
  workspace: string | null
  selection: Selection | null
  restored: boolean
  visit: number
}

// Which is which projects a search looks through, by whether they are
// suspended.
export type Which = 'all' | 'active' | 'suspended'

// Search is what the tab's history entry holds of a search: what is typed,
// whether it looks in every project rather than the tab's workspace alone,
// which of those it looks through, and the project last opened from it, which
// Back gives the focus to. an entry that holds none is a fresh search. replaced
// counts the times an entry held a search other than the one shown, so the page
// can tell that from its own changes.
export interface Search {
  text: string
  everywhere: boolean
  only: Which
  opened: string | null
  replaced: number
}

let href = ''
let current: Address = { workspace: null, selection: null, restored: false, visit: 0 }
let held: Search = { text: '', everywhere: false, only: 'all', opened: null, replaced: 0 }
const listeners = new Set<() => void>()

function readSearch() {
  const kept = (window.history.state as { search?: Partial<Record<keyof Search, unknown>> } | null)?.search
  const text = typeof kept?.text === 'string' ? kept.text : ''
  const everywhere = kept?.everywhere === true
  const only = kept?.only === 'active' || kept?.only === 'suspended' ? kept.only : 'all'
  const opened = typeof kept?.opened === 'string' ? kept.opened : null
  if (text !== held.text || everywhere !== held.everywhere || only !== held.only || opened !== held.opened) {
    held = { text, everywhere, only, opened, replaced: held.replaced + 1 }
  }
}

function read(): Address {
  if (window.location.href !== href) {
    href = window.location.href
    current = { workspace: addressedWorkspace(), selection: parseHash(), restored: false, visit: current.visit + 1 }
    readSearch()
  }
  remember()
  return current
}

const notify = () => {
  for (const listener of listeners) {
    listener()
  }
}

// two history entries can have one address and hold different searches, so
// Back and Forward read the search again even where the address is the same.
const moved = () => {
  if (window.location.href === href) {
    readSearch()
  }
  notify()
}

// address is the tab's address, as React reads it: a press, a link, Back
// and Forward all move it.
export const address = {
  subscribe(listener: () => void) {
    if (listeners.size === 0) {
      window.addEventListener('hashchange', notify)
      window.addEventListener('popstate', moved)
    }
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
      if (listeners.size === 0) {
        window.removeEventListener('hashchange', notify)
        window.removeEventListener('popstate', moved)
      }
    }
  },
  get: read,
}

// search is the search the tab's history entry holds. a change is written to
// that entry, so Back passes over no step for each character typed.
export const search = {
  subscribe: address.subscribe,
  get: () => {
    read()
    return held
  },
  set(change: Partial<Omit<Search, 'replaced'>>) {
    held = { ...held, ...change }
    const { text, everywhere, only, opened } = held
    try {
      window.history.replaceState({ search: { text, everywhere, only, opened } }, '')
    } catch {
      // a browser can refuse many changes in a short time: the page has this
      // one, and the entry takes it with the next.
    }
    notify()
  },
}

// openSuspended opens a fresh search of the tab's workspace for its suspended
// projects, in a new history entry.
export function openSuspended() {
  remember()
  window.history.pushState({ search: { only: 'suspended' } }, '', window.location.pathname + window.location.search + hashOf({ kind: 'search', id: '' }))
  moved()
}

// ordinaryPress is a press on a link that the page may follow in place: a
// middle or modified one is the browser's, for a new tab.
export const ordinaryPress = (event: MouseEvent) => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey

// switchWorkspace moves the tab to another workspace in place, with the
// address and the selection moving together in one history entry: restore is
// what the destination opens, or null to clear the main column. only a
// conversation it opens is marked restored.
export function switchWorkspace(id: string | null, restore: Selection | null) {
  remember()
  window.history.pushState(null, '', workspaceHref(id) + (restore ? hashOf(restore) : ''))
  href = window.location.href
  current = { workspace: addressedWorkspace(), selection: parseHash(), restored: restore?.kind === 'conversation', visit: current.visit + 1 }
  notify()
}

// replaceSelection moves the tab to another selection in the history entry it
// is in, so that Back passes over the one left.
export function replaceSelection(selection: Selection) {
  remember()
  window.history.replaceState(null, '', window.location.pathname + window.location.search + hashOf(selection))
  notify()
}
