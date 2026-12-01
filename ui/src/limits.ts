import type { LimitWindow } from './types'
import { shortTime } from './zone'

// the plan's limits, as the side panel's pop-out shows them: the order the
// windows come in, and the line each gets. the adapters name each window and
// say where it stands in words, so nothing here knows a harness's own names.
// a window is shown as the harness last reported it, with when; one whose
// reset has passed says so, and not its old figure.

// windowLabel is a window's name, or a stand-in where no report has named it.
export const windowLabel = (w: LimitWindow): string => w.name || 'Unnamed window'

// windowOrder puts the shorter windows first, then any whose length is not
// known, each by name.
export function windowOrder(windows: LimitWindow[]): LimitWindow[] {
  const length = (w: LimitWindow) => w.minutes || Number.POSITIVE_INFINITY
  return [...windows].sort((a, b) => length(a) - length(b) || windowLabel(a).localeCompare(windowLabel(b)))
}

export interface LimitLine {
  label: string
  // how full it is, or what is known in its place: the reset that has passed
  // since the report, or that the report gave no figure.
  figure: string
  // a figure that is not one: past its reset, or not given.
  stale: boolean
  // the share used, 0 to 100, for the bar beside the figure; null where the
  // figure is not current, which has no bar.
  bar: number | null
  // where it stands, as the adapter says it, while the figure is current.
  status: string | null
  // when it resets, and when the report arrived.
  resets: string | null
  reported: string
}

// limitLine is one window's line at now.
export function limitLine(w: LimitWindow, now: number): LimitLine {
  const resetsAt = w.resets_at ? new Date(w.resets_at) : null
  const passed = resetsAt !== null && resetsAt.getTime() <= now
  let figure = w.percent !== undefined ? `${w.percent}% used` : 'no figure reported'
  if (passed && resetsAt) {
    figure = `reset at ${shortTime(resetsAt, new Date(now))}, not reported since`
  }
  return {
    label: windowLabel(w),
    figure,
    stale: passed || w.percent === undefined,
    bar: passed || w.percent === undefined ? null : Math.min(100, Math.max(0, w.percent)),
    status: passed ? null : (w.status ?? null),
    resets: resetsAt && !passed ? `resets ${shortTime(resetsAt, new Date(now))}` : null,
    reported: `reported ${shortTime(new Date(w.at), new Date(now))}`,
  }
}
