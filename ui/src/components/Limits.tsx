import { useNow } from '../clock'
import { harnesses } from '../harnesses'
import { limitLine, windowOrder } from '../limits'
import type { HarnessStatus } from '../types'
import { PopOut } from './PopOut'

// PlanLimits is the side panel's plan limits item and its pop-out: a section
// for each harness that reports its plan's limits, with each window as its
// conversations last reported it. it is never attention, and reads nothing:
// the workspace carries the limits on each harness as they arrive.
export function PlanLimits({ statuses, side }: { statuses: HarnessStatus[] | undefined; side: 'up' | 'right' }) {
  return (
    <PopOut icon="data_usage" label="Plan limits" title="Plan limits" side={side} className="plan-limits">
      <p className="muted limits-note">As each harness last reported them, from whichever of its conversations ran.</p>
      {harnesses
        .filter((h) => h.reportsLimits)
        .map((h) => (
          <HarnessLimits key={h.value} label={h.label} status={statuses?.find((s) => s.name === h.value)} />
        ))}
    </PopOut>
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
                {/* the share used, drawn; the figure beside it says it in
                    words, so the bar is hidden from assistive technology. */}
                {line.bar !== null && (
                  <span className="limit-bar" aria-hidden="true">
                    <span className="limit-bar-used" style={{ width: `${line.bar}%` }} />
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
