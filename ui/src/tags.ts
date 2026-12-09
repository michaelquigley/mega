// project tags (project-tags): the tags pressed in the side panel's control,
// which narrow the panel to the projects holding any of them, the needs-you
// list included. they are the page's alone: kept for the tab in its
// sessionStorage, apart from the filter's, read when the page loads and
// written as they change, so a reload keeps them and a new tab starts with
// none. a browser that keeps nothing starts with none. beside them, in memory
// only, is whether the needs-you list's line for what waits elsewhere is
// open, so a reload closes it and collapsing to the rail does not.
import type { Conversation, Project } from './types'

// tagsShortcut opens the tags' pop-out, as its control's title says.
export const tagsShortcut = 'Ctrl+|'

// isTagsKey is ctrl+|: ctrl and shift with the physical backslash key, and no
// alt, which the operator's browser takes before the page sees it.
export function isTagsKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && event.code === 'Backslash'
}

// heldTags is every tag any project holds, once, by name without regard to
// case.
export function heldTags(projects: Project[]): string[] {
  const held = [...new Set(projects.flatMap((project) => project.tags))]
  return held.sort((a, b) => {
    const left = a.toLowerCase()
    const right = b.toLowerCase()
    return left !== right ? (left < right ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0
  })
}

// narrowing is the pressed tags that some project still holds: what narrows
// the panel, worked out where it is read, so a tag no project holds any more
// never hides anything, even before the store has dropped it.
export const narrowing = (pressed: string[], projects: Project[]): string[] => pressed.filter((tag) => projects.some((project) => project.tags.includes(tag)))

// holds is whether a project is shown while tags narrow: it holds one of them.
export const holds = (project: Project, narrow: string[]): boolean => narrow.length === 0 || narrow.some((tag) => project.tags.includes(tag))

// pressedWord is what the control and the line say of the pressed tags: the
// first one's name and how many more, as "music +1".
export const pressedWord = (narrow: string[]): { name: string; more: string } => ({ name: narrow[0] ?? '', more: narrow.length > 1 ? `+${narrow.length - 1}` : '' })

export interface WaitingShown {
  // the waiting conversations whose project holds a pressed tag, or all of
  // them while nothing narrows, in the service's order.
  inside: string[]
  // the rest, waiting in projects the tags hide.
  elsewhere: string[]
  // what the list shows: inside, then elsewhere only while the line is open.
  shown: string[]
}

// waitingShown is what the needs-you list shows, the one function the list,
// the rail's count and ctrl+/ read. needsYou is the service's list, in its
// order; conversations and projects say whose each is.
export function waitingShown(needsYou: string[], conversations: Conversation[], projects: Project[], tagState: TagState): WaitingShown {
  const narrow = narrowing(tagState.pressed, projects)
  if (narrow.length === 0) {
    return { inside: needsYou, elsewhere: [], shown: needsYou }
  }
  const projectOf = new Map(conversations.map((conversation) => [conversation.id, conversation.project_id]))
  const shownProjects = new Set(projects.filter((project) => holds(project, narrow)).map((project) => project.id))
  const inside = needsYou.filter((id) => shownProjects.has(projectOf.get(id) ?? ''))
  const elsewhere = needsYou.filter((id) => !shownProjects.has(projectOf.get(id) ?? ''))
  return { inside, elsewhere, shown: tagState.open ? [...inside, ...elsewhere] : inside }
}

export interface TagState {
  // the pressed tags, in the order the control lists them.
  pressed: string[]
  // whether the line for what waits elsewhere is open.
  open: boolean
}

const key = 'mega.sidePanelTags'

function read(): string[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
    if (Array.isArray(parsed)) {
      return parsed.filter((tag): tag is string => typeof tag === 'string')
    }
  } catch {
    // unreadable, or nothing kept: none pressed.
  }
  return []
}

function write(pressed: string[]) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(pressed))
  } catch {
    // only for the tab: they are simply not kept.
  }
}

let current: TagState = { pressed: read(), open: false }
const listeners = new Set<() => void>()

function set(next: TagState) {
  if (next.pressed !== current.pressed) {
    write(next.pressed)
  }
  current = next
  for (const listener of listeners) {
    listener()
  }
}

// tags is the tab's pressed tags and the line's flag: the control and the
// line write them; the side panel, the rail, the tab's title and ctrl+/ read
// them.
export const tags = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  get: () => current,
  // toggle presses a tag, or lets it go; pressed tags keep the order of
  // held, the control's list. letting the last go closes the line.
  toggle(tag: string, held: string[]) {
    const pressed = current.pressed.includes(tag) ? current.pressed.filter((t) => t !== tag) : [...current.pressed, tag]
    const ordered = held.filter((t) => pressed.includes(t))
    set({ pressed: ordered, open: ordered.length > 0 && current.open })
  },
  setOpen: (open: boolean) => set({ ...current, open }),
  // keep drops a pressed tag no project holds any more, once the workspace
  // has said which they hold.
  keep(held: string[]) {
    if (current.pressed.some((tag) => !held.includes(tag))) {
      const pressed = current.pressed.filter((tag) => held.includes(tag))
      set({ pressed, open: pressed.length > 0 && current.open })
    }
  },
}
