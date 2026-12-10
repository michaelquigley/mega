import type { Attention, Conversation } from './types'

// what the marks and the rail's rings derive from a conversation's
// attention, apart from how they are drawn.

// backgroundOnly is a conversation with nothing else to show but background
// work: its attention is idle, and the harness keeps jobs running.
export const backgroundOnly = (c: Conversation) => c.attention === 'idle' && (c.background?.length ?? 0) > 0

// liveIdle is a conversation that would show the grey idle dot while its
// harness is still running between turns: nothing asks of the operator, and
// the runtime has not been released or ended.
export const liveIdle = (c: Conversation) => c.attention === 'idle' && !backgroundOnly(c) && c.state === 'running'

export const projectTitles: Record<Attention, (n: number) => string> = {
  request: (n) => `${n} waiting for your answer`,
  unsupervised: (n) => `${n} with supervision lost`,
  error: (n) => `${n} ended in an error`,
  unread: (n) => `${n} unread`,
  running: (n) => `${n} working`,
  idle: (n) => `${n} idle`,
}

// a segment of a project's ring on the rail: one conversation that is not at
// rest, in its mark's colour. working is the accent and background-only work
// the muted grey; each breathes while it moves, and is drawn as dashes when
// still, so it is told from a solid unread or live segment with nothing
// moving.
export type Segment = 'request' | 'error' | 'unread' | 'working' | 'background' | 'live'

export const segmentOf = (c: Conversation): Segment | null => {
  if (backgroundOnly(c)) return 'background'
  if (liveIdle(c)) return 'live'
  switch (c.attention) {
    case 'request':
      return 'request'
    case 'unsupervised':
    case 'error':
      return 'error'
    case 'unread':
      return 'unread'
    case 'running':
      return 'working'
    default:
      return null
  }
}

// the ring's title, in the words a project's mark uses, most urgent first.
const ringOrder: [Attention | 'live', (n: number) => string][] = [
  ['request', projectTitles.request],
  ['unsupervised', projectTitles.unsupervised],
  ['error', projectTitles.error],
  ['unread', projectTitles.unread],
  ['running', projectTitles.running],
  ['live', (n) => `${n} idle with the harness running`],
]

// ringTitle says what a project's ring shows: its name, then how many of its
// conversations are in each state, most urgent first, in the words its mark
// in the tree uses; led by "Last known:" on a stale page.
export function ringTitle(name: string, conversations: Conversation[], stale: boolean): string {
  const counts = new Map<string, number>()
  for (const c of conversations) {
    const key = backgroundOnly(c) ? 'running' : liveIdle(c) ? 'live' : c.attention
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const said = ringOrder.filter(([key]) => counts.has(key)).map(([key, words]) => words(counts.get(key)!))
  const title = `${name}: ${said.length > 0 ? said.join(', ') : conversations.length === 0 ? 'no conversations' : `${conversations.length} idle`}`
  return stale ? `Last known: ${title}` : title
}
