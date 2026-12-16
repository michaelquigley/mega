import { useContext, useSyncExternalStore } from 'react'
import { elapsedSince, shortElapsed, useNow } from '../clock'
import { backgroundOnly, liveIdle, projectTitles, segmentOf, type Segment } from '../attention'
import { PageStale } from '../pageState'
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
// for unread, a morphing infinity for working (muted for background work),
// and a small grey dot for idle, in the live colour while the harness is
// running between turns. a stale mark is dimmed and still.
function Mark({ attention, title, stale, quiet = false, live = false }: { attention: Attention; title: string; stale: boolean; quiet?: boolean; live?: boolean }) {
  const shown = stale ? `Last known: ${title.charAt(0).toLowerCase()}${title.slice(1)}` : title
  return (
    <span className={`mark mark-${attention}${quiet ? ' mark-background' : ''}${live ? ' mark-live' : ''}${stale ? ' mark-stale' : ''}`} title={shown} aria-label={shown} role="img">
      {attention === 'running' && <WorkingShape still={stale} />}
    </span>
  )
}

const jobs = (n: number) => `${n} background ${n === 1 ? 'job' : 'jobs'} running`

// AttentionMark shows what a conversation asks of the operator, as the
// service computes it.
export function AttentionMark({ conversation, stale }: { conversation: Conversation; stale: boolean }) {
  const attention = conversation.attention
  if (backgroundOnly(conversation)) {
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

// The circle and the infinity are one ring seen as it turns over, a quarter
// turn apart; each reverse is its drawing flipped top to bottom, the ring
// half a turn on. Eight cubic curves in each drawing give the infinity round
// lobes, and let the left and right lobes fold in turn. Taken in this order
// the ring keeps turning the same way, so the place where the line crosses
// itself always travels from left to right. probes/working-mark/sketch.mjs
// --paths prints these drawings.
const circle = 'M 8 3 C 6.9 3 5.9 3.45 5.17 4.17 C 4.45 4.89 4 5.9 4 7 C 4 8.11 4.45 9.11 5.17 9.83 C 5.9 10.55 6.9 11 8 11 C 9.11 11 10.11 10.55 10.83 9.83 C 11.55 9.11 12 8.11 12 7 C 12 5.9 11.55 4.89 10.83 4.17 C 10.11 3.45 9.11 3 8 3 Z'
const reverseCircle = 'M 8 11 C 6.9 11 5.9 10.55 5.17 9.83 C 4.45 9.11 4 8.11 4 7 C 4 5.9 4.45 4.89 5.17 4.17 C 5.9 3.45 6.9 3 8 3 C 9.11 3 10.11 3.45 10.83 4.17 C 11.55 4.89 12 5.9 12 7 C 12 8.11 11.55 9.11 10.83 9.83 C 10.11 10.55 9.11 11 8 11 Z'
const infinity = 'M 8 7 C 7 5.89 6.55 3.5 4.1 3.5 C 2.39 3.5 1 5.07 1 7 C 1 8.93 2.39 10.5 4.1 10.5 C 6.55 10.5 7 8.11 8 7 C 9 5.89 9.45 3.5 11.9 3.5 C 13.61 3.5 15 5.07 15 7 C 15 8.93 13.61 10.5 11.9 10.5 C 9.45 10.5 9 8.11 8 7 Z'
const reverseInfinity = 'M 8 7 C 7 8.11 6.55 10.5 4.1 10.5 C 2.39 10.5 1 8.93 1 7 C 1 5.07 2.39 3.5 4.1 3.5 C 6.55 3.5 7 5.89 8 7 C 9 8.11 9.45 10.5 11.9 10.5 C 13.61 10.5 15 8.93 15 7 C 15 5.07 13.61 3.5 11.9 3.5 C 9.45 3.5 9 5.89 8 7 Z'
const workingShapes = [circle, reverseInfinity, reverseCircle, infinity, circle].join(';')
const workingEase = Array(4).fill('0.42 0 0.58 1').join(';')

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
const prefersReducedMotion = () => reducedMotion.matches
function subscribeToMotion(change: () => void) {
  reducedMotion.addEventListener('change', change)
  return () => reducedMotion.removeEventListener('change', change)
}

function WorkingShape({ still = false }: { still?: boolean }) {
  const stale = useContext(PageStale)
  const reduce = useSyncExternalStore(subscribeToMotion, prefersReducedMotion)
  return (
    <svg className="working-shape" viewBox="0 0 16 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={infinity}>
        {!stale && !still && !reduce && (
          <animate attributeName="d" values={workingShapes} dur="5s" repeatCount="indefinite" calcMode="spline" keyTimes="0;0.25;0.5;0.75;1" keySplines={workingEase} />
        )}
      </path>
    </svg>
  )
}

// Spinner is the working mark on the activity line and a running tool's row.
export function Spinner({ label }: { label: string }) {
  return <span className="spinner" role="img" aria-label={label} title={label}><WorkingShape /></span>
}

// BackgroundLabel is "2 bg" after a conversation's name, so background work
// shows whatever its mark says; nothing when the mark is already the muted
// working shape for it, or when there is none.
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
// circle; one below zero is left of the top.
function arc(from: number, to: number): string {
  const at = (f: number) => {
    const a = 2 * Math.PI * f - Math.PI / 2
    return `${(RING / 2 + RADIUS * Math.cos(a)).toFixed(3)} ${(RING / 2 + RADIUS * Math.sin(a)).toFixed(3)}`
  }
  return `M ${at(from)} A ${RADIUS} ${RADIUS} 0 ${to - from > 0.5 ? 1 : 0} 1 ${at(to)}`
}

// ProjectRing is a project's mark on the rail: a ring with a segment for
// each of its conversations that is not at rest, in the order given, the
// pop-out's rows top to bottom (inRowOrder), each in its mark's colour; only
// working breathes. the first segment ends at the top and the rest follow
// clockwise, so the first two sit either side of the top, left then right.
// a project with none shows the small idle dot. a stale ring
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
        segments.map((segment, i) => <path key={i} className={`ring-segment ring-${segment}`} d={arc((i - 1) * share + gap / 2, i * share - gap / 2)} />)
      )}
    </svg>
  )
}
