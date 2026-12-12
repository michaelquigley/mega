import type { Conversation } from './types'

// LeftOff says, for a row in the side tree, whether its conversation is the
// one the operator last instructed in the row's group: a working context in
// its project, or, for context null, the project's conversations with no
// working context.
export interface LeftOff {
  has(projectId: string, context: string | null, conversationId: string): boolean
}

// a group's key: its project and its working context, or none. a context is
// never empty (names), so '' cannot stand for one.
const groupKey = (projectId: string, context: string | null) => JSON.stringify([projectId, context ?? ''])

// lastInstructed is, for each group of a project's conversations, the one the
// operator most recently instructed: the one whose newest prompt sent through
// mega, or question answered, is the latest (instructed_at, kept by the
// service). a group is a working context, whose conversations are those that
// hold it, or the conversations that hold none, so one on two contexts
// competes in each and can lead in both, either or neither. a group where
// nothing was instructed has none, and neither has one with a single
// conversation, where the mark would say nothing. it is a fact about the
// operator, never attention: an agent's own work never moves it, and it
// orders and counts nothing. it is reckoned from the conversations given,
// before any filter, so a filter can hide the mark but never pass it on; and
// when the marked conversation leaves the workspace, the next most recent in
// its group takes the mark.
export function lastInstructed(conversations: Conversation[]): LeftOff {
  const newest = new Map<string, { id: string; at: number }>()
  const held = new Map<string, number>()
  for (const conversation of conversations) {
    const at = Date.parse(conversation.instructed_at ?? '')
    const groups = conversation.working_contexts.length > 0 ? conversation.working_contexts : [null]
    for (const context of new Set(groups)) {
      const key = groupKey(conversation.project_id, context)
      held.set(key, (held.get(key) ?? 0) + 1)
      if (Number.isNaN(at)) {
        continue
      }
      const latest = newest.get(key)
      if (!latest || at > latest.at) {
        newest.set(key, { id: conversation.id, at })
      }
    }
  }
  const winners = new Map([...newest].filter(([key]) => held.get(key)! > 1).map(([key, latest]) => [key, latest.id]))
  return { has: (projectId, context, conversationId) => winners.get(groupKey(projectId, context)) === conversationId }
}
