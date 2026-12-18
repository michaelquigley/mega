import { useContext, type ReactNode } from 'react'
import { StoppedAt, PageStale } from '../pageState'
import { Viewing, type Owner } from '../owners'
import { Icon } from './Icon'

// Owned is what belongs to one machine. while the machine is out of reach its
// clocks stand where they were and nothing in it moves; the rest of the page
// goes on. what it does carries the machine's view (Viewing).
export function Owned({ owner, children }: { owner: Owner; children: ReactNode }) {
  const stale = useContext(PageStale)
  return (
    <PageStale value={stale || !owner.live}>
      <StoppedAt value={owner.lost}>
        <Viewing value={{ view: owner.view }}>{children}</Viewing>
      </StoppedAt>
    </PageStale>
  )
}

// OwnerName is the machine's name beside what it owns, marked while it is out
// of reach. a standalone page has none to say.
export function OwnerName({ owner, lead }: { owner: Owner; lead?: string }) {
  if (owner.name === undefined) {
    return null
  }
  return (
    <span className={owner.live ? 'owner-name' : 'owner-name owner-away'} title={owner.live ? owner.name : (owner.waits ?? undefined)}>
      {lead && `${lead} `}
      {owner.name}
      {!owner.live && (
        <span role="img" aria-label={owner.waits ?? ''}>
          <Icon name="link_off" />
        </span>
      )}
    </span>
  )
}

// Away is the main column for an address whose project or conversation is on
// a machine out of reach, or may be: what it names is not known to be gone.
// away is the machines it could be on.
export function Away({ kind, away, known }: { kind: 'project' | 'conversation'; away: Owner[]; known: boolean }) {
  const names = new Intl.ListFormat('en', { type: 'disjunction' }).format(away.map((owner) => owner.name ?? ''))
  return (
    <section className="workspace-empty" role="status">
      <h1>{kind === 'project' ? 'Project' : 'Conversation'} unavailable</h1>
      <p className="muted">
        {known ? `This ${kind} is on ${names}, which can't be reached now.` : `No live machine has this ${kind}. It may be on ${names}, which can't be reached now.`} It opens here once the machine is back.
      </p>
    </section>
  )
}
