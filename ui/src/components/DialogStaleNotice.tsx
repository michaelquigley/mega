import { useContext } from 'react'
import { LAST_KNOWN_STATEMENT, PageStale } from '../pageState'
import { movedOn, useOpened } from '../owners'
import { suspendedMeanwhile } from '../suspension'

// A native modal makes the last-known bar inert. Keep its own status region
// mounted so it can announce a disconnect while the dialog is open. It also
// says when the dialog was opened from a view of its machine that is no
// longer current (owners.ts), mounted as the dialog opens: both, while both
// hold, since what the dialog shows is last known either way.
// suspended says so first where the dialog has seen its project suspended.
export function DialogStaleNotice({ suspended = false }: { suspended?: boolean }) {
  const stale = useContext(PageStale)
  const opened = useOpened()
  const says = [suspended && suspendedMeanwhile, stale && LAST_KNOWN_STATEMENT, !opened.current && movedOn].filter(Boolean).join(' ')
  return <p role="status" className={says ? 'notice' : 'visually-hidden'}>{says}</p>
}
