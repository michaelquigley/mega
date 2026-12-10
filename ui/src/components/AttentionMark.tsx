import { elapsedSince, shortElapsed, useNow } from '../clock'
import { backgroundOnly, liveIdle, projectTitles, segmentOf, type Segment } from '../attention'
import type { Attention, Conversation } from '../types'

const titles: Record<Attention, string> = {
  request: 'Waiting for your answer',
  unsupervised: 'Supervision lost; execution uncertain',
  running: 'Working',
  error: 'The runtime ended in an error',
  unread: 'Unread output',
  idle: 'Nothing waiting',
}

// Mark is the one shape vocabulary for attention: a square for a request, a
// filled red dot for supervision lost, a red ring for an error, a filled dot
// for unread, the pulse for working, a dot that breathes with a ring leaving
// it (muted when the work is only in the background), a small grey dot for
// idle, in the live colour while the
// harness is running between turns. a stale mark is only last known:
// dimmed, and never moving.
function Mark({ attention, title, stale, quiet = false, live = false }: { attention: Attention; title: string; stale: boolean; quiet?: boolean; live?: boolean }) {
  const shown = stale ? `Last known: ${title.charAt(0).toLowerCase()}${title.slice(1)}` : title
  return <span className={`mark mark-${attention}${quiet ? ' mark-background' : ''}${live ? ' mark-live' : ''}${stale ? ' mark-stale' : ''}`} title={shown} aria-label={shown} role="img" />
}

const jobs = (n: number) => `${n} background ${n === 1 ? 'job' : 'jobs'} running`

// AttentionMark shows what a conversation asks of the operator, as the
// service computes it.
export function AttentionMark({ conversation, stale }: { conversation: Conversation; stale: boolean }) {
  const attention = conversation.attention
  if (backgroundOnly(conversation)) {
    // otherwise idle, but not doing nothing: the pulse, muted.
    return <Mark attention="running" quiet title={jobs(conversation.background!.length)} stale={stale} />
  }
  if (liveIdle(conversation)) {
    return <Mark attention="idle" live title="Harness running, idle" stale={stale} />
  }
  let title = titles[attention]
  if (attention === 'request' && conversation.pending.length > 1) {
    title = `${conversation.pending.length} requests are waiting for your answer`
  }
  return <Mark attention={attention} title={title} stale={stale} />
}

// the project mark's order: what needs the operator outranks working, so the
// mark answers "does this project need me, and if not, is it busy".
const projectOrder: Attention[] = ['request', 'unsupervised', 'error', 'unread', 'running', 'idle']

// ProjectMark is one mark for a project: the most urgent attention among its
// conversations, derived from their confirmed attention, titled with how
// many share it. an idle project takes the live colour when any of its
// harnesses is running.
export function ProjectMark({ conversations, stale }: { conversations: Conversation[]; stale: boolean }) {
  // background work counts as running for the project's order.
  const effective = (c: Conversation): Attention => (backgroundOnly(c) ? 'running' : c.attention)
  const attention = projectOrder.find((state) => conversations.some((c) => effective(c) === state)) ?? 'idle'
  const count = conversations.filter((c) => effective(c) === attention).length
  const live = attention === 'idle' ? conversations.filter(liveIdle).length : 0
  if (live > 0) {
    return <Mark attention="idle" live title={`${count} idle, ${live} with the harness running`} stale={stale} />
  }
  const title = conversations.length === 0 ? 'No conversations' : projectTitles[attention](count)
  return <Mark attention={attention} title={title} stale={stale} />
}

// Elapsed is a time beside a conversation's name: on one waiting for the
// operator, how long its oldest pending request has waited; otherwise how
// long its turn in flight has run; nothing when neither applies.
export function Elapsed({ conversation }: { conversation: Conversation }) {
  const clock = useNow()
  // the oldest by parsed time: the service's timestamps trim trailing zeros,
  // so their text does not sort.
  let raised: string | undefined
  for (const request of conversation.pending) {
    if (request.at && (!raised || Date.parse(request.at) < Date.parse(raised))) {
      raised = request.at
    }
  }
  const waiting = conversation.pending.length > 0
  const elapsed = waiting ? elapsedSince(raised, clock) : elapsedSince(conversation.turn_started_at, clock)
  if (elapsed === null) {
    return null
  }
  return (
    <span className="elapsed" title={waiting ? 'How long the request has waited for you' : 'How long the current turn has run'}>
      {shortElapsed(elapsed)}
    </span>
  )
}

// Spinner is the pulse at the size of the text around it, for something live
// in flight: the activity line and a running tool's row.
export function Spinner({ label }: { label: string }) {
  return <span className="spinner" role="img" aria-label={label} title={label} />
}

// BackgroundLabel is "2 bg" after a conversation's name, so background work
// shows whatever its mark says; nothing when the mark is already the muted
// pulse for it, or when there is none.
export function BackgroundLabel({ conversation, stale }: { conversation: Conversation; stale: boolean }) {
  const n = conversation.background?.length ?? 0
  if (n === 0 || backgroundOnly(conversation)) {
    return null
  }
  const title = stale ? `Last known: ${jobs(n)}` : jobs(n)
  return (
    <span className={stale ? 'bg-label mark-stale' : 'bg-label'} role="img" title={title} aria-label={title}>
      {n} bg
    </span>
  )
}

const RING = 22
const RADIUS = 8.5
const GAP = 3

// arc is the path of a segment, clockwise from the top, as fractions of the
// circle.
function arc(from: number, to: number): string {
  const at = (f: number) => {
    const a = 2 * Math.PI * f - Math.PI / 2
    return `${(RING / 2 + RADIUS * Math.cos(a)).toFixed(3)} ${(RING / 2 + RADIUS * Math.sin(a)).toFixed(3)}`
  }
  return `M ${at(from)} A ${RADIUS} ${RADIUS} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}`
}

// ProjectRing is a project's mark on the rail: a ring with a segment for
// each of its conversations that is not at rest, in the project's order of
// conversations, each in its mark's colour; only working breathes, in time
// with the pulse. a project with none shows the small idle dot. a stale ring
// is only last known: dimmed, and never moving. what it says is the title of
// the control around it (ringTitle).
export function ProjectRing({ conversations, stale }: { conversations: Conversation[]; stale: boolean }) {
  const segments = conversations.map(segmentOf).filter((s): s is Segment => s !== null)
  if (segments.length === 0) {
    return <span className={`ring ring-idle${stale ? ' mark-stale' : ''}`} aria-hidden="true" />
  }
  const circumference = 2 * Math.PI * RADIUS
  const gap = segments.length === 1 ? 0 : GAP / circumference
  const share = 1 / segments.length
  return (
    <svg className={`ring${stale ? ' mark-stale' : ''}`} width={RING} height={RING} viewBox={`0 0 ${RING} ${RING}`} aria-hidden="true">
      {segments.length === 1 ? (
        <circle className={`ring-segment ring-${segments[0]}`} cx={RING / 2} cy={RING / 2} r={RADIUS} />
      ) : (
        segments.map((segment, i) => <path key={i} className={`ring-segment ring-${segment}`} d={arc(i * share + gap / 2, (i + 1) * share - gap / 2)} />)
      )}
    </svg>
  )
}
