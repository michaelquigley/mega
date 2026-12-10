import { useEffect, useState, type ReactNode } from 'react'
import { LAST_KNOWN_STATEMENT, PageStale } from '../pageState'

const NOTICE_DELAY_MS = 1000

export function WorkspacePage({ stale, retry, children }: { stale: boolean; retry: string | null; children: ReactNode }) {
  const [delayed, setDelayed] = useState(false)
  const lastKnown = retry !== null
  if (!lastKnown && delayed) {
    setDelayed(false)
  }
  useEffect(() => {
    if (!lastKnown) {
      return
    }
    const timer = window.setTimeout(() => setDelayed(true), NOTICE_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [lastKnown])

  const show = lastKnown && delayed
  return (
    <PageStale value={lastKnown}>
      <div className={stale ? 'app page-stale' : 'app'}>
        <div className={show ? 'stale-bar' : 'visually-hidden'}>
          {/* Announce the loss once. The retry phase stays readable as it changes. */}
          <strong role="status">{show && LAST_KNOWN_STATEMENT}</strong>
          {show && <span>{retry}</span>}
        </div>
        {children}
      </div>
    </PageStale>
  )
}
