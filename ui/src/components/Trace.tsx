import { createContext, useContext, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import type { Series, Trace, Work } from '../observations'

// the traces of the Environments pages: five minutes of samples, a bar for
// each, the newest at the right. a sample is one unit across, and the
// stylesheet gives each trace its size.

type Bars = { at: number; height: number }[]

const bars = (all: Bars, base: number, width = 1) =>
  all
    .filter(({ height }) => height > 0)
    .map(({ at, height }) => `M${at} ${base}v${-height}h${width}v${height}z`)
    .join('')

function Plot({ of, top, className, children }: { of: unknown[]; top: number; className?: string; children: ReactNode }) {
  return (
    <svg className={className} viewBox={`0 0 ${of.length} ${top}`} preserveAspectRatio="none" aria-hidden="true">
      {children}
    </svg>
  )
}

// WorkTrace is conversations at work: the height is how many, the stronger
// part of it those with output, and the marks along the foot those waiting
// for the operator. a gap breaks it; nothing at work is its baseline. top is
// how many its height has room for.
export function WorkTrace({ trace, top, label }: { trace: Trace; top: number; label: string }) {
  const of = (measure: (work: Work) => number): Bars => trace.map((work, at) => ({ at, height: work ? measure(work) : 0 }))
  let edge = ''
  trace.forEach((work, i) => {
    if (work) {
      edge += `${trace[i - 1] ? `V${top - work.working}` : `M${i} ${top - work.working}`}H${i + 1}`
    }
  })
  return (
    <span className="trace history" role="img" aria-label={`${label}. ${workWords(trace)}`}>
      <Plot of={trace} top={top}>
        <path className="trace-quiet" d={bars(of((w) => w.working), top)} />
        <path className="trace-output" d={bars(of((w) => w.output), top, 0.9)} />
        <path className="trace-edge" d={edge} />
      </Plot>
      <Plot of={trace} top={5} className="trace-asks">
        <path className="trace-waiting" d={bars(of((w) => Math.min(5, w.waiting * 2)), 5)} />
      </Plot>
    </span>
  )
}

// workWords is a trace in words, for whoever does not see it drawn.
function workWords(trace: Trace): string {
  const seen = trace.filter((work) => work !== null)
  if (seen.length === 0) {
    return 'Nothing observed.'
  }
  const most = (measure: (work: Work) => number) => Math.max(...seen.map(measure))
  return `At most ${most((w) => w.working)} working and ${most((w) => w.waiting)} waiting.${seen.length < trace.length ? ' Some of it was not observed.' : ''}`
}

// Lane is what one conversation was doing in each interval.
export type Doing = 'quiet' | 'output' | 'waiting'

export function LaneTrace({ lane, label }: { lane: (Doing | null)[]; label: string }) {
  const of = (doing: Doing): Bars => lane.map((now, at) => ({ at, height: now === doing ? 1 : 0 }))
  return (
    <span className="trace lane" role="img" aria-label={label}>
      <Plot of={lane} top={1}>
        <path className="trace-quiet" d={bars(of('quiet'), 1)} />
        <path className="trace-output" d={bars(of('output'), 1)} />
        <path className="trace-waiting" d={bars(of('waiting'), 1)} />
      </Plot>
    </span>
  )
}

// LinkTrace is the bytes that crossed a machine's link to central, both ways.
export function LinkTrace({ traffic, top, name }: { traffic: Series; top: number; name: string }) {
  return (
    <span className="trace link-trace" role="img" aria-label={`Link traffic of ${name} over five minutes.${traffic.includes(null) ? ' Some of it was not observed.' : ''}`}>
      <Plot of={traffic} top={top}>
        <path className="trace-traffic" d={bars(traffic.map((bytes, at) => ({ at, height: bytes ?? 0 })), top, 0.88)} />
      </Plot>
    </span>
  )
}

// TraceScale is the time under a trace. what is last known ends when it was
// last read, not now, and its times are before that.
export function TraceScale({ current }: { current: boolean }) {
  return (
    <span className="trace-scale" aria-hidden="true">
      {[current ? '5m ago' : '5m before', '4m', '3m', '2m', '1m', current ? 'now' : 'last known'].map((at) => (
        <span key={at}>{at}</span>
      ))}
    </span>
  )
}

const Pointed = createContext<number | null>(null)

// Inspect marks the instant under the pointer on every trace within it. it is
// a convenience for a mouse or a pen: nothing is read from it alone.
export function Inspect({ children }: { children: ReactNode }) {
  const [at, setAt] = useState<number | null>(null)
  const point = (event: PointerEvent) => {
    const trace = event.pointerType !== 'touch' && event.target instanceof Element ? event.target.closest('.trace') : null
    if (!trace) {
      setAt(null)
      return
    }
    const { left, width } = trace.getBoundingClientRect()
    setAt(Math.min(1, Math.max(0, (event.clientX - left) / width)))
  }
  return (
    <div className={at === null ? undefined : 'inspecting'} style={{ '--at': `${(at ?? 0) * 100}%` } as CSSProperties} onPointerMove={point} onPointerLeave={() => setAt(null)}>
      <Pointed value={at}>{children}</Pointed>
    </div>
  )
}

// PointedTime is how long ago the instant under the pointer was, or how long
// before the last reading where that is last known.
export function PointedTime({ current }: { current: boolean }) {
  const at = useContext(Pointed)
  const before = Math.round(300 * (1 - (at ?? 1)))
  return (
    <span className="trace-pointed" aria-hidden="true">
      {at !== null && `${Math.floor(before / 60)}m ${before % 60}s ${current ? 'ago' : 'before last known'}`}
    </span>
  )
}

// WorkCounts is the newest sample in words.
export function WorkCounts({ work }: { work: Work | null | undefined }) {
  if (!work) {
    return null
  }
  return (
    <>
      <span>{work.working} working</span>
      {work.waiting > 0 && <span className="work-waiting">{work.waiting} waiting</span>}
    </>
  )
}
