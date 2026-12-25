import type { LimitWindow } from './types'
import { shortTime } from './zone'

// the plan's limits, as the side panel's pop-out shows them: the order the
// windows come in, and the line each gets. the adapters name each window and
// say where it stands in words, so nothing here knows a harness's own names.
// a window is shown as the harness last reported it, with when; one whose
// reset has passed says so, and not its old figure. beside a current figure
// is how much of the window has gone by at now, the gap between the two, and
// the time left until the reset.

// windowLabel is a window's name, or a stand-in where no report has named it.
export const windowLabel = (w: LimitWindow): string => w.name || 'Unnamed window'

// windowOrder puts the shorter windows first, then any whose length is not
// known, each by name.
export function windowOrder(windows: LimitWindow[]): LimitWindow[] {
  const length = (w: LimitWindow) => w.minutes || Number.POSITIVE_INFINITY
  return [...windows].sort((a, b) => length(a) - length(b) || windowLabel(a).localeCompare(windowLabel(b)))
}

// hasReset is whether a window's reset has passed at now, so that its figure
// is of the window before.
export const hasReset = (w: LimitWindow, now: number): boolean => !!w.resets_at && new Date(w.resets_at).getTime() <= now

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
  // how much of the window has gone by, 0 to 100, for the mark across the
  // bar, and the same in words with the figure's gap from it: "40% elapsed ·
  // 20 points over pace". null where the window's length, its figure or its
  // reset is not known, or where the window it implies has yet to start.
  mark: number | null
  pace: string | null
  // the time until the reset, while it is to come: "3h left".
  left: string | null
  // when it resets, and when the report arrived.
  resets: string | null
  reported: string
}

// limitLine is one window's line at now.
export function limitLine(w: LimitWindow, now: number): LimitLine {
  const resetsAt = w.resets_at ? new Date(w.resets_at) : null
  const passed = hasReset(w, now)
  let figure = w.percent !== undefined ? `${w.percent}% used` : 'no figure reported'
  if (passed && resetsAt) {
    figure = `reset at ${shortTime(resetsAt, new Date(now))}, not reported since`
  }
  const current = resetsAt !== null && !passed
  const elapsed = current ? elapsedShare(w, resetsAt.getTime(), now) : null
  return {
    label: windowLabel(w),
    figure,
    stale: passed || w.percent === undefined,
    bar: passed || w.percent === undefined ? null : Math.min(100, Math.max(0, w.percent)),
    status: passed ? null : (w.status ?? null),
    mark: elapsed,
    pace: elapsed === null || w.percent === undefined ? null : paceWords(w.percent, elapsed),
    left: current ? `${timeLeft(resetsAt.getTime() - now)} left` : null,
    resets: resetsAt && !passed ? `resets ${shortTime(resetsAt, new Date(now))}` : null,
    reported: `reported ${shortTime(new Date(w.at), new Date(now))}`,
  }
}

// elapsedShare is how much of the window has gone by at now, 0 to 100, or
// null. the reports give the next reset and the window's length, never the
// last reset, so its start is the reset less the length, an inference the
// page does not show as a reset that happened. timestamps, not wall clocks,
// so two hours of five is 40% across a change of the clocks too.
function elapsedShare(w: LimitWindow, reset: number, now: number): number | null {
  if (!w.minutes || w.percent === undefined) {
    return null
  }
  const length = w.minutes * 60_000
  const gone = now - (reset - length)
  return gone < 0 ? null : Math.min(100, (100 * gone) / length)
}

// paceWords is the elapsed share in whole points and the figure's gap from
// it, the figure less the elapsed share as shown, so the numbers agree.
function paceWords(percent: number, elapsed: number): string {
  const shown = Math.round(elapsed)
  const points = percent - shown
  const gap = points === 0 ? 'on pace' : `${Math.abs(points)} ${Math.abs(points) === 1 ? 'point' : 'points'} ${points > 0 ? 'over' : 'under'} pace`
  return `${shown}% elapsed · ${gap}`
}

// timeLeft is the time to a reset in its largest unit and the next, the next
// left out at zero, rounded up to the minute so that it never says none while
// some is left: 3h, 2d 23h, 1h 5m, 1d.
function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  const parts: [number, string][] = [
    [Math.floor(minutes / 1440), 'd'],
    [Math.floor(minutes / 60) % 24, 'h'],
    [minutes % 60, 'm'],
  ]
  const first = parts.findIndex(([n]) => n > 0)
  return parts
    .slice(first, first + 2)
    .filter(([n]) => n > 0)
    .map(([n, unit]) => `${n}${unit}`)
    .join(' ')
}
