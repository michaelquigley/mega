import { useContext } from 'react'
import { LAST_KNOWN_STATEMENT, PageStale } from '../pageState'

// A native modal makes the last-known bar inert. Keep its own status region
// mounted so it can announce a disconnect while the dialog is open.
export function DialogStaleNotice() {
  const stale = useContext(PageStale)
  return <p role="status" className={stale ? 'notice' : 'visually-hidden'}>{stale && LAST_KNOWN_STATEMENT}</p>
}
