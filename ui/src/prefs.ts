// browser preferences: how this window arranges the side panel. the width,
// the collapse and the palette are kept in this browser's localStorage, like
// the reply box's height; the folds and each workspace's last conversation
// are the tab's, in its sessionStorage, as the filter is. none is mega's
// state, and a browser that keeps nothing still works with the defaults.

const keys = {
  width: 'mega.panelWidth',
  collapsed: 'mega.panelCollapsed',
  // folds: the fold choices, for the tab, by workspace and project. the
  // browser-wide choices kept before workspaces, under the same name in
  // localStorage, are not read.
  folds: 'mega.projectFolds',
  // last: the conversation each workspace last showed in the tab, by
  // workspace.
  last: 'mega.lastConversations',
  // palette: 'light' or 'dark' once the operator has chosen; none follows the
  // system. index.html reads the same key before the first paint.
  palette: 'mega.palette',
}

export const panelWidth = { min: 200, max: 480, initial: 280 }

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // only a preference: it is simply not kept.
  }
}

export const clampWidth = (width: number) => Math.min(Math.max(Math.round(width), panelWidth.min), panelWidth.max)

export function readWidth(): number {
  const stored = Number(read(keys.width))
  return stored ? clampWidth(stored) : panelWidth.initial
}

export const saveWidth = (width: number) => write(keys.width, String(clampWidth(width)))

export const readCollapsed = () => read(keys.collapsed) === 'true'

export const saveCollapsed = (collapsed: boolean) => write(keys.collapsed, String(collapsed))

// a project's fold is the operator's choice when he has made one, kept for
// the tab: folded or unfolded, one choice for each workspace and project, all
// projects among the workspaces, so each tree is as he left it. with no
// choice, a project starred in the workspace is unfolded and any other
// folded. a reload keeps the choices, and a new tab starts with none.
export type FoldChoice = 'folded' | 'unfolded'

// a workspace's key in the folds: its id, or '' for all projects, which no
// workspace's id is.
const workspaceKey = (workspace: string | null) => workspace ?? ''

// Choices are the operator's fold choices by workspace key, then project id.
type Choices = Record<string, Record<string, FoldChoice>>

// the record is read as one object of workspaces, each an object of choices;
// anything else in it, such as a record from a build that kept one choice
// per project, is not a choice.
function readChoices(): Choices {
  const choices: Choices = {}
  const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value)
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(keys.folds) ?? 'null')
    if (isRecord(parsed)) {
      for (const [workspace, projects] of Object.entries(parsed)) {
        if (!isRecord(projects)) {
          continue
        }
        choices[workspace] = {}
        for (const [id, choice] of Object.entries(projects)) {
          if (choice === 'folded' || choice === 'unfolded') {
            choices[workspace][id] = choice
          }
        }
      }
    }
  } catch {
    // unreadable, or nothing kept: no choices.
  }
  return choices
}

function writeChoices(choices: Choices) {
  try {
    window.sessionStorage.setItem(keys.folds, JSON.stringify(choices))
  } catch {
    // only for the tab: they are simply not kept.
  }
}

// Folds is what the tree needs to fold a project: the operator's choices,
// and the projects shown unfolded only because a conversation in them was
// opened, which is viewing, not a choice, and is never kept. both are by
// workspace: viewing holds the workspace's key and the project's id
// together.
export interface Folds {
  choices: Choices
  viewing: ReadonlySet<string>
}

const viewingKey = (workspace: string | null, id: string) => JSON.stringify([workspaceKey(workspace), id])

let current: Folds = { choices: readChoices(), viewing: new Set() }
const foldListeners = new Set<() => void>()

function setFolds(next: Folds, store: boolean) {
  current = next
  if (store) {
    writeChoices(next.choices)
  }
  for (const listener of foldListeners) {
    listener()
  }
}

// isFolded is whether the tree of the workspace (null for all projects)
// folds a project: unfolded while viewed there, else the operator's choice
// there, else the default from its star there.
export function isFolded(state: Folds, workspace: string | null, project: { id: string; starred: boolean }): boolean {
  if (state.viewing.has(viewingKey(workspace, project.id))) {
    return false
  }
  const choice = state.choices[workspaceKey(workspace)]?.[project.id]
  return choice ? choice === 'folded' : !project.starred
}

// the folds: one record for the tab, kept in its sessionStorage, which the tree
// reads, the fold control writes, and navigation that must not land on
// something hidden marks as viewed, each in the workspace the tree shows.
export const folds = {
  subscribe(listener: () => void) {
    foldListeners.add(listener)
    return () => foldListeners.delete(listener)
  },
  get: () => current,
  // toggle records the operator's choice in the workspace: the opposite of
  // what its tree shows.
  toggle(workspace: string | null, project: { id: string; starred: boolean }) {
    const choice: FoldChoice = isFolded(current, workspace, project) ? 'unfolded' : 'folded'
    const viewing = new Set(current.viewing)
    viewing.delete(viewingKey(workspace, project.id))
    const key = workspaceKey(workspace)
    setFolds({ choices: { ...current.choices, [key]: { ...current.choices[key], [project.id]: choice } }, viewing }, true)
  },
  // view unfolds a project in the workspace for now, recording nothing.
  view(workspace: string | null, id: string) {
    const key = viewingKey(workspace, id)
    if (!current.viewing.has(key)) {
      setFolds({ choices: current.choices, viewing: new Set([...current.viewing, key]) }, false)
    }
  },
}

// each workspace's last conversation: the one the tab last showed in it, all
// projects among the workspaces, kept for the tab by the workspace's key, as
// the folds are. a switch in the switcher reopens it (App.tsx). a reload
// keeps the record, and a new tab starts with none.
function readLast(): Record<string, string> {
  const last: Record<string, string> = {}
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(keys.last) ?? 'null')
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [workspace, id] of Object.entries(parsed)) {
        if (typeof id === 'string') {
          last[workspace] = id
        }
      }
    }
  } catch {
    // unreadable, or nothing kept: none.
  }
  return last
}

export const lastConversation = {
  get: (workspace: string | null): string | null => readLast()[workspaceKey(workspace)] ?? null,
  set(workspace: string | null, id: string) {
    const last = readLast()
    if (last[workspaceKey(workspace)] === id) {
      return
    }
    last[workspaceKey(workspace)] = id
    try {
      window.sessionStorage.setItem(keys.last, JSON.stringify(last))
    } catch {
      // only for the tab: it is simply not kept.
    }
  },
}

// the palette: the system's preference until the operator chooses one with
// the footer's toggle, then his choice, kept in this browser. the choice is
// data-palette on the document's root, which the stylesheet's color-scheme
// follows; with none, color-scheme follows the system.
export type Palette = 'light' | 'dark'

const systemDark = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches

function readPalette(): Palette | null {
  const stored = read(keys.palette)
  return stored === 'light' || stored === 'dark' ? stored : null
}

let chosen = readPalette()
const paletteListeners = new Set<() => void>()

function showPalette() {
  if (chosen) {
    document.documentElement.dataset.palette = chosen
  } else {
    delete document.documentElement.dataset.palette
  }
}
showPalette()

// palette is the page's palette: the choice, else the system's, which a
// change of the system's preference moves while nothing is chosen.
export const palette = {
  subscribe(listener: () => void) {
    paletteListeners.add(listener)
    const query = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null
    query?.addEventListener('change', listener)
    return () => {
      paletteListeners.delete(listener)
      query?.removeEventListener('change', listener)
    }
  },
  get: (): Palette => chosen ?? (systemDark() ? 'dark' : 'light'),
  // toggle chooses the other palette, and keeps the choice.
  toggle() {
    chosen = palette.get() === 'dark' ? 'light' : 'dark'
    write(keys.palette, chosen)
    showPalette()
    for (const listener of paletteListeners) {
      listener()
    }
  },
}
