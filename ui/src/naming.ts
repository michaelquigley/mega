// a conversation's types and working contexts, as the page treats them: the
// operator's names for what it is and what it is on. the service trims them,
// drops an empty one and keeps one given twice once; the page does the same
// before it sends, so what is shown is what is stored.
import type { Conversation } from './types'
import type { IconName } from './components/Icon'

// the glyph each of mega's own types shows. a type of the operator's own,
// named in the config, shows its first letter.
export const typeGlyphs: Record<string, IconName> = {
  design: 'lightbulb',
  planning: 'format_list_bulleted',
  implementation: 'build',
}

// the sets of mega's own types one glyph stands for, held exactly, in any
// order: design with planning is a brain, and all three are Godzilla. any
// other set, one with a type of the operator's own among them, shows each
// type's glyph.
export const combinedGlyphs: { types: string[]; glyph: 'brain' | 'godzilla' }[] = [
  { types: ['design', 'planning'], glyph: 'brain' },
  { types: ['design', 'planning', 'implementation'], glyph: 'godzilla' },
]

// combinedGlyph is the one glyph a conversation's types show together, or
// null when they show one each.
export function combinedGlyph(types: string[]): 'brain' | 'godzilla' | null {
  const held = new Set(types)
  const found = combinedGlyphs.find((set) => set.types.length === held.size && set.types.every((type) => held.has(type)))
  return found?.glyph ?? null
}

// spoken is a list of names in words: "design and planning", "design,
// planning and implementation".
export function spoken(list: string[]): string {
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
}

// the types the launch dialog offers when the service has not said its own.
export const defaultTypes = ['design', 'planning', 'implementation']

// names is a list of names as the service keeps it: trimmed, empties
// dropped, a repeat kept once, in order.
export function names(given: string[]): string[] {
  const out: string[] = []
  for (const name of given.map((n) => n.trim())) {
    if (name !== '' && !out.includes(name)) {
      out.push(name)
    }
  }
  return out
}

// heldContexts is every working context the project's conversations hold,
// in the order they show, each once: the side tree's headings, and what the
// contexts field offers.
export const heldContexts = (conversations: Conversation[], projectId: string): string[] =>
  names(conversations.filter((c) => c.project_id === projectId).flatMap((c) => c.working_contexts))

// ContextGroups is a project's conversations as the side tree and the
// project's page show them: those that hold no working context, then a
// heading for each context, with the conversations that hold it beneath.
export interface ContextGroups {
  unheaded: Conversation[]
  headings: { context: string; held: Conversation[] }[]
}

// contextGroups puts each of shown, in its order, straight into its groups:
// with no working context into the unheaded, else under each context under()
// says it is shown under, which is all it holds unless the side panel's filter
// says fewer. the headings are in the order the project's conversations, all,
// first name them, and a heading with nothing under it is left out. a
// conversation on two contexts is under both, so it is counted once by
// counting the conversations, never the rows.
export function contextGroups(all: Conversation[], shown: Conversation[] = all, under: (conversation: Conversation) => string[] = (c) => c.working_contexts): ContextGroups {
  const groups = new Map<string, Conversation[]>(names(all.flatMap((c) => c.working_contexts)).map((context) => [context, []]))
  const unheaded: Conversation[] = []
  for (const conversation of shown) {
    if (conversation.working_contexts.length === 0) {
      unheaded.push(conversation)
      continue
    }
    for (const context of new Set(under(conversation))) {
      groups.get(context)?.push(conversation)
    }
  }
  return { unheaded, headings: [...groups].filter(([, held]) => held.length > 0).map(([context, held]) => ({ context, held })) }
}

// inRowOrder is the conversations of those groups as their rows run, top to
// bottom, each once, at the first of its rows: the order a project's ring
// takes its segments in, so the ring matches its pop-out.
export const inRowOrder = ({ unheaded, headings }: ContextGroups): Conversation[] => [...new Set([...unheaded, ...headings.flatMap(({ held }) => held)])]

// unsaid is the working contexts a conversation's title does not say: those
// after the first, which the title leads with.
export const unsaid = (conversation: Conversation): string[] => conversation.working_contexts.slice(1)

// unsaidTypes is the types a conversation's title does not say: all of them,
// unless the title is its types, which it is with no working context and no
// name, as the service works the title out.
export const unsaidTypes = (conversation: Conversation): string[] =>
  conversation.working_contexts.length === 0 && conversation.name === '' ? [] : conversation.types

// identity is a conversation as it is named among others: its project's
// name and its title, "mega / copy-with-citation". the control bar's title
// and a citation's credit (citation.ts) both say it.
export const identity = (project: string, title: string): string => `${project} / ${title}`

// withContext is the working contexts with one more, which goes first: the
// work the conversation is on now. an empty one, or one already held, changes
// nothing.
export function withContext(contexts: string[], added: string): string[] {
  const context = added.trim()
  return context === '' || contexts.includes(context) ? contexts : [context, ...contexts]
}

// rowName is what a conversation's row in the side tree says after its type
// glyphs: its name, or, with no name and no type, its harness. null is a row
// its glyphs say alone.
export function rowName(conversation: Conversation): string | null {
  if (conversation.name !== '') {
    return conversation.name
  }
  return conversation.types.length > 0 ? null : `${conversation.harness} session`
}
