import { useNow } from '../clock'
import { harnesses } from '../harnesses'
import { hasReset, limitLine, windowOrder, type LimitLine } from '../limits'
import type { Owner } from '../owners'
import type { HarnessStatus } from '../types'
import { PopOut } from './PopOut'

// PlanLimits is the side panel's plan limits item and its pop-out: a section
// for each harness that reports its plan's limits, with each window as its
// conversations last reported it. it is never attention, and reads nothing:
// the state carries the limits on each harness as they arrive.
export function PlanLimits({ statuses, side }: { statuses: HarnessStatus[] | undefined; side: 'up' | 'right' }) {
  return (
    <PopOut icon="data_usage" label="Plan limits" title="Plan limits" side={side} className="plan-limits">
      <p className="muted limits-note">As each harness last reported them, from whichever of its conversations ran. The mark shows how much of the window has elapsed.</p>
      <HarnessSections statuses={statuses} />
    </PopOut>
  )
}

// MachineLimits is one machine's limits in full, on its page at central.
export function MachineLimits({ statuses, owner }: { statuses: HarnessStatus[] | undefined; owner: Owner }) {
  return (
    <>
      <p className="muted limits-note">
        {!owner.live && 'Last known. '}As last reported on {owner.name}. The mark shows how much of the window has elapsed.
      </p>
      <div className="machine-columns">
        <HarnessSections statuses={statuses} />
      </div>
    </>
  )
}

// LimitMeters is a machine's limits in little, for its place on the grid: a
// line for each harness that has reported, with each window's name, bar and
// figure, or what stands in the figure's place. the rest of the reading is in
// the title, and in full on the machine's page.
export function LimitMeters({ statuses }: { statuses: HarnessStatus[] | undefined }) {
  const now = useNow()
  const reports = harnesses.flatMap((h) => {
    const windows = h.reportsLimits ? windowOrder(statuses?.find((s) => s.name === h.value)?.limits ?? []) : []
    return windows.length > 0 ? [{ harness: h.value, label: h.label, lines: windows.map((w) => ({ id: w.id, passed: hasReset(w, now), ...limitLine(w, now) })) }] : []
  })
  if (reports.length === 0) {
    return <span className="meters">No plan reports</span>
  }
  return (
    <span className="meters">
      {reports.map((report) => (
        <span key={report.harness} className="meter-set">
          <span>{report.label}</span>
          {report.lines.map((line) => (
            <span key={line.id} className="meter" title={[line.figure, line.status, line.pace, line.left, line.reported].filter(Boolean).join(' · ')}>
              <span>{line.label}</span>
              {line.bar === null ? (
                <span>{line.passed ? 'reset' : 'no figure'}</span>
              ) : (
                <>
                  <LimitBar line={line} />
                  <span className="meter-value">{Math.round(line.bar)}%</span>
                </>
              )}
            </span>
          ))}
        </span>
      ))}
    </span>
  )
}

function HarnessSections({ statuses }: { statuses: HarnessStatus[] | undefined }) {
  return harnesses
    .filter((h) => h.reportsLimits)
    .map((h) => <HarnessLimits key={h.value} label={h.label} status={statuses?.find((s) => s.name === h.value)} />)
}

// LimitBar is the share used, drawn, and the mark for the share of the window
// elapsed. the words beside it say both, so it is hidden from assistive
// technology.
function LimitBar({ line }: { line: LimitLine }) {
  return (
    <span className="limit-bar" aria-hidden="true">
      <span className="limit-bar-used" style={{ width: `${line.bar}%` }} />
      {line.mark !== null && <span className="limit-bar-mark" style={{ left: `${line.mark}%` }} />}
    </span>
  )
}

function HarnessLimits({ label, status }: { label: string; status: HarnessStatus | undefined }) {
  const now = useNow()
  const windows = windowOrder(status?.limits ?? [])
  return (
    <section className="limits-harness" aria-label={label}>
      <h3>{label}</h3>
      {windows.length === 0 ? (
        <p className="muted">No report since mega started.</p>
      ) : (
        <ul className="limits-windows">
          {windows.map((w) => {
            const line = limitLine(w, now)
            return (
              <li key={w.id} className="limit" data-window={w.id}>
                <span className="limit-label">{line.label}</span>
                <span className={`limit-figure${line.stale ? ' stale' : ''}`}>{line.figure}</span>
                {line.status && <span className="limit-status">{line.status}</span>}
                {line.bar !== null && <LimitBar line={line} />}
                {line.left && (
                  <span className="limit-pace">
                    {line.pace && <span className="limit-elapsed">{line.pace}</span>}
                    <span className="limit-left">{line.left}</span>
                  </span>
                )}
                <span className="limit-times muted">{[line.resets, line.reported].filter(Boolean).join(' · ')}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
