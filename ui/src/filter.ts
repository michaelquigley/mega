// the side panel's filter (a-filter-in-the-side-panel): what is typed in its
// box and the types pressed beside it, which narrow the projects to the
// conversations that match. it is the page's alone: kept for the tab in its
// sessionStorage, read when the page loads and written as it changes, so a
// reload keeps it and a new tab starts with none. a browser that keeps
// nothing starts with no filter.
import type { Conversation } from './types'

// filterShortcut puts the cursor in the filter's box, as its title says.
export const filterShortcut = 'Ctrl+`'

// isFilterFocus is ctrl+`, by physical key so it holds across layouts, from
// anywhere on the page, the reply box included. it needs ctrl, so it never
// takes a keystroke that would type, and takes no alt, which the operator's
// browser takes before the page sees it.
export function isFilterFocus(event: KeyboardEvent): boolean {
  return event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'Backquote'
}

export interface Filter {
  text: string
  types: string[]
}

const none: Filter = { text: '', types: [] }

// words is what is typed, each word lowercased, so a match is without regard
// to case.
const words = (text: string): string[] => text.toLowerCase().split(/\s+/).filter((word) => word !== '')

// holds is whether every word typed is found in one of said, without regard to
// case. nothing typed is found in anything.
export function holds(text: string, said: string[]): boolean {
  const lowered = said.map((s) => s.toLowerCase())
  return words(text).every((word) => lowered.some((s) => s.includes(word)))
}

// filterOn is whether the filter narrows anything: a word in the box, or a
// type pressed.
export const filterOn = (filter: Filter): boolean => words(filter.text).length > 0 || filter.types.length > 0

// matches is whether a conversation is kept: every word typed is found in
// what it is called, one of its working contexts, one of its types' names or
// one of its project's names, and, with types pressed, it holds one of them.
// a project's names are its own and, on central's page, its machine's.
export function matches(conversation: Conversation, project: string[], filter: Filter): boolean {
  if (filter.types.length > 0 && !conversation.types.some((type) => filter.types.includes(type))) {
    return false
  }
  return holds(filter.text, [conversation.title, ...conversation.working_contexts, ...conversation.types, ...project])
}

// named is whether a project's names, its own and its machine's, hold every
// word typed between them, with no type pressed, which shows it though none
// of its conversations is kept: so a project with none is found by its name,
// and on central's page by its machine's too. a pressed type still keeps only
// the projects holding a conversation of that type.
export function named(project: string[], filter: Filter): boolean {
  return filter.types.length === 0 && words(filter.text).length > 0 && holds(filter.text, project)
}

// contextsShown is the working contexts a conversation is shown under in the
// side tree: those whose names hold a word typed, or, when none does, since
// it is kept for something else or nothing is typed, all of them.
export function contextsShown(conversation: Conversation, filter: Filter): string[] {
  const typed = words(filter.text)
  const found = conversation.working_contexts.filter((context) => typed.some((word) => context.toLowerCase().includes(word)))
  return found.length > 0 ? found : conversation.working_contexts
}

const key = 'mega.sidePanelFilter'

function read(): Filter {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(key) ?? 'null')
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const { text, types } = parsed as Record<string, unknown>
      return {
        text: typeof text === 'string' ? text : '',
        types: Array.isArray(types) ? types.filter((t): t is string => typeof t === 'string') : [],
      }
    }
  } catch {
    // unreadable, or nothing kept: no filter.
  }
  return none
}

function write(filter: Filter) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(filter))
  } catch {
    // only for the tab: it is simply not kept.
  }
}

let current = read()
const listeners = new Set<() => void>()

function set(next: Filter) {
  current = next
  write(next)
  for (const listener of listeners) {
    listener()
  }
}

// filter is the tab's filter: the box and the toggles write it, the tree
// reads it.
export const filter = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  get: () => current,
  setText: (text: string) => set({ ...current, text }),
  // toggle presses a type, or lets it go; pressed types keep the config's
  // order.
  toggle(type: string, offered: string[]) {
    const pressed = current.types.includes(type) ? current.types.filter((t) => t !== type) : [...current.types, type]
    set({ ...current, types: offered.filter((t) => pressed.includes(t)) })
  },
  clear: () => set(none),
  // keep drops a pressed type the config no longer names, once the state
  // has said which it names.
  keep(offered: string[]) {
    if (current.types.some((type) => !offered.includes(type))) {
      set({ ...current, types: current.types.filter((type) => offered.includes(type)) })
    }
  },
}
