import { shortTime } from '../zone'
import type { Conversation } from '../types'
import { Icon } from './Icon'

// LastInstructed is the small muted arrow after the name of the conversation
// the operator last instructed in its group in the side tree (lastInstructed),
// pointing back at it: where he left off. the group is the working context
// whose heading the row is under, or, with context null, the project's
// conversations with no working context. its title names the group and says
// when, in the service's zone, with the date when it was another day. it is
// not attention, and takes no mark from that set.
export function LastInstructed({ conversation, project, context }: { conversation: Conversation; project: string; context: string | null }) {
  if (!conversation.instructed_at) {
    return null
  }
  const group = context === null ? `the conversations in ${project} with no working context` : `the conversations on ${context} in ${project}`
  const label = `Of ${group}, you last instructed this one, at ${shortTime(new Date(conversation.instructed_at))}`
  return (
    <span className="last-instructed" role="img" title={label} aria-label={label}>
      <Icon name="west" />
    </span>
  )
}
