import { useEffect, useState } from 'react'
import { ApiError, request } from './api'
import { answerInTime } from './central'
import type { Owner } from './owners'
import type { View } from './workspaces'

// what central has seen of its machines over the last five minutes, for the
// Environments pages: read while one is watched, and counted here through the
// tab's workspace. it says nothing of standing, attention or what can be
// done, which are the state's.

// Series is one measure, oldest first, null where central saw nothing.
export type Series = (number | null)[]

// Activity is central's answer (GET /api/activity). every series of a machine
// has the same gaps. uptime_millis is central's own.
export interface Activity {
  run: string
  uptime_millis?: number
  interval_seconds: number
  end: string
  environments: MachineActivity[]
}

// MachineActivity is one machine's. generation is the one its newest sample
// was seen in, absent where that is a gap. the uptimes, its mega's and its
// link's, are there with a newest sample of the live machine, and its mega's
// only where it reports one. ranger_start_millis, on the read of one machine
// alone, is how long its mega had been up when it launched the Ranger that
// runs now.
export interface MachineActivity {
  id: string
  generation?: number
  uptime_millis?: number
  ranger_start_millis?: number
  link: { uptime_millis?: number; received: Series; sent: Series; round_trip_micros: Series }
  projects: ProjectActivity[]
}

// ProjectActivity counts a project's conversations in each interval, each in
// at most one of the three. conversations, on the read of one machine alone,
// says which, by their places in the series.
export interface ProjectActivity {
  id: string
  quiet: Series
  output: Series
  waiting: Series
  conversations?: { id: string; quiet: number[]; output: number[]; waiting: number[] }[]
}

// Observed is what a page holds of it. current says the last read answered,
// and nothing has interrupted the watching since: until then what is held is
// last known.
export interface Observed {
  activity: Activity | null
  current: boolean
  failed: boolean
}

const nothing: Observed = { activity: null, current: false, failed: false }

// useActivity reads the activity while it is watched: at once, then every two
// seconds, one read at a time. id is the machine whose page it is, '' for all
// of them; the caller is keyed by it. an answer from another run of central is
// not this page's.
export function useActivity(id: string, run: string | undefined, watched: boolean, onEnded: () => void): Observed {
  const [held, setHeld] = useState<{ run: string | undefined; seen: Observed }>({ run, seen: nothing })
  useEffect(() => {
    if (!watched) {
      return
    }
    const left = new AbortController()
    let reading = false
    const read = async () => {
      if (reading) {
        return
      }
      reading = true
      try {
        const path = id === '' ? '/api/activity' : `/api/activity?environment=${encodeURIComponent(id)}`
        const activity = await request<Activity>('GET', path, undefined, undefined, { signal: AbortSignal.any([left.signal, answerInTime()]) })
        if (!left.signal.aborted && activity.run === run) {
          setHeld({ run, seen: { activity, current: true, failed: false } })
        }
      } catch (failure) {
        if (left.signal.aborted) {
          return
        }
        if (failure instanceof ApiError && failure.code === 'signed_out') {
          onEnded()
          return
        }
        setHeld((was) => ({ run, seen: { activity: was.run === run ? was.seen.activity : null, current: false, failed: true } }))
      }
      reading = false
    }
    void read()
    const timer = window.setInterval(() => void read(), 2000)
    return () => {
      left.abort()
      window.clearInterval(timer)
      setHeld((was) => ({ run: was.run, seen: { ...was.seen, current: false, failed: false } }))
    }
  }, [id, run, watched, onEnded])
  return held.run === run ? held.seen : nothing
}

// Scope is which conversations the tab counts, by project: every one, or its
// workspace's alone. named is whether one may be named here, which those
// outside a workspace never are. label is the workspace the counts are of,
// null when they are everyone's.
export interface Scope {
  counts: (projectId: string) => boolean
  named: (projectId: string) => boolean
  label: string | null
  // an address whose workspace is not there counts nothing at all.
  empty: boolean
  // key changes with what is counted, for what is kept between reads.
  key: string
}

export function scopeOf(view: View, shows: (projectId: string) => boolean): Scope {
  const everyone = view.id === null || view.workspace?.show_outside === true
  return {
    counts: (id) => !view.unavailable && (everyone || shows(id)),
    named: (id) => view.id === null || shows(id),
    label: everyone ? null : view.name,
    empty: view.unavailable,
    key: everyone ? '' : JSON.stringify([view.id, view.unavailable, view.projects.map((p) => p.id)]),
  }
}

// Work is what one interval counts: conversations working, those of them with
// output, and those waiting for the operator. null is an interval nothing was
// seen in.
export interface Work {
  working: number
  output: number
  waiting: number
}

export type Trace = (Work | null)[]

const add = (a: Work, b: Work): Work => ({ working: a.working + b.working, output: a.output + b.output, waiting: a.waiting + b.waiting })
const none: Work = { working: 0, output: 0, waiting: 0 }

// workIn is a machine's trace, of the projects chosen.
export function workIn({ link, projects }: MachineActivity, chosen: (projectId: string) => boolean): Trace {
  const counted = projects.filter((p) => chosen(p.id))
  return link.received.map((seen, i) =>
    seen === null
      ? null
      : counted.reduce((sum, p) => add(sum, { working: (p.quiet[i] ?? 0) + (p.output[i] ?? 0), output: p.output[i] ?? 0, waiting: p.waiting[i] ?? 0 }), none),
  )
}

// together is the sum of several machines' traces. an interval none of them
// was seen in is a gap.
export function together(traces: Trace[]): Trace {
  return (traces[0] ?? []).map((_, i) => traces.reduce<Work | null>((sum, trace) => (trace[i] ? add(sum ?? none, trace[i]) : sum), null))
}

// trafficIn is a machine's link in both directions together.
export const trafficIn = ({ link }: MachineActivity): Series => link.received.map((received, i) => (received === null ? null : received + (link.sent[i] ?? 0)))

// peakOf is the most a trace reaches, working or waiting.
export const peakOf = (trace: Trace): number => Math.max(0, ...trace.map((work) => work?.working ?? 0))

// usePeak is a scale's top: room for least, grown to what has been seen since
// the page opened and never brought down, unless what is counted changes.
export function usePeak(least: number, seen: number, key = ''): number {
  const [held, setHeld] = useState({ key, peak: least })
  const peak = Math.max(least, seen, held.key === key ? held.peak : 0)
  if (held.key !== key || held.peak !== peak) {
    setHeld({ key, peak })
  }
  return peak
}

// isCurrent is whether a machine's newest sample can be read as how things
// stand: it was seen in the view of the machine that is live now.
export function isCurrent({ activity, current }: Observed, machine: MachineActivity | undefined, owner: Owner): boolean {
  return current && owner.view !== undefined && machine?.generation !== undefined && owner.view === `${activity?.run}.${machine.generation}`
}
