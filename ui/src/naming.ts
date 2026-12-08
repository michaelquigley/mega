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
// in the order they show, each once: what the contexts field offers.
export const heldContexts = (conversations: Conversation[], projectId: string): string[] =>
  names(conversations.filter((c) => c.project_id === projectId).flatMap((c) => c.working_contexts))

// unsaid is the working contexts a conversation's title does not already
// say, which the side tree's second line holds.
export const unsaid = (conversation: Conversation): string[] => conversation.working_contexts.filter((c) => c !== conversation.title)

// withDraft is the working contexts with the text left in the field's input
// taken as one more, as a dialog sends them.
export const withDraft = (contexts: string[], draft: string): string[] => names([...contexts, draft])
