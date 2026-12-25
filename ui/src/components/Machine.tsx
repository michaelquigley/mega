import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { armShutdownOn, cancelShutdownOn, type View } from '../api'
import { renameEnvironment, revokeEnvironment } from '../central'
import { askToNotify, clockTime, gateCounts, type MachineStop } from '../gate'
import { dialogOpen, popOutOpen } from '../modal'
import { isCurrent, peakOf, trafficIn, useActivity, usePeak, workIn, type MachineActivity, type Scope } from '../observations'
import type { Owner, OwnerOf } from '../owners'
import { address, hashOf, replaceSelection } from '../selection'
import type { Environment, State } from '../types'
import { MachineVersion } from './About'
import type { Attempt } from './Environments'
import { BlockerList } from './Gate'
import { Icon, IconButton } from './Icon'
import { MachineLimits } from './Limits'
import { Owned } from './Owner'
import { Inspect, LaneTrace, LinkTrace, PointedTime, TraceScale, WorkCounts, WorkTrace, type Doing } from './Trace'
import { Uptime } from './Uptime'

// ShutDownOn asks central to shut one machine down, under the gate armed at
// armedAt: it settles once central has answered, or rejects with a refusal.
export type ShutDownOn = (id: string, name: string, armedAt: string, view: View) => Promise<void>

// workFloor is how many conversations a machine's trace has room for at
// least, and linkFloor its link's bytes a second, the same for every machine
// on the page.
export const workFloor = 6
export const linkFloor = 44 * 1024

const grid = hashOf({ kind: 'environments', id: '' })

interface MachinePageProps {
  id: string
  state: State
  owners: OwnerOf
  stale: boolean
  // whether the page is watched, and so its activity read.
  watched: boolean
  scope: Scope
  attempt: Attempt
  shows: (projectId: string) => boolean
  stops: ReadonlyMap<string, MachineStop>
  onShutDown: ShutDownOn
  onEnded: () => void
  // what the last change made here could not do.
  children: ReactNode
}

// MachinePage is one machine's page at central, at the address of its
// enrollment: what it has been doing, its conversations, link and plan
// limits, and what can be done to it. the chevrons and the arrow keys move
// between the machines in the order of the grid, within one entry of the
// tab's history, so Back returns to where the tour began.
export function MachinePage({ id, state, children, ...rest }: MachinePageProps) {
  const { environments = [] } = state
  const place = environments.findIndex((e) => e.id === id)
  const environment = environments[place]
  const page = useRef<HTMLElement>(null)
  const neighbour = (step: number) => environments[(place + step + environments.length) % environments.length]?.id
  const previous = place < 0 ? undefined : neighbour(-1)
  const next = place < 0 ? undefined : neighbour(1)
  const alone = environments.length < 2

  useEffect(() => {
    page.current?.closest('.main')?.scrollTo(0, 0)
  }, [id])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const to = event.key === 'ArrowLeft' ? previous : event.key === 'ArrowRight' ? next : undefined
      if (to === undefined || to === id || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || !free(event.target, page.current)) {
        return
      }
      event.preventDefault()
      replaceSelection({ kind: 'environments', id: to })
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [id, previous, next])

  if (environment === undefined) {
    return (
      <section className="workspace-empty" role="status">
        <h1>Environment unavailable</h1>
        <p className="muted">
          No environment is enrolled with central at this address. It may have been revoked. <a href={grid}>See every environment</a>.
        </p>
      </section>
    )
  }
  const owner = rest.owners(id)
  return (
    <section ref={page} className="machine-page">
      <a className="machine-back" href={grid}>
        <Icon name="west" />
        Environments
      </a>
      <header>
        <MachineName key={id} environment={environment} owner={owner} protocol={state.protocol ?? 0} stale={rest.stale} attempt={rest.attempt} />
        <span className="machine-tour">
          <IconButton className="machine-previous" icon="chevron_right" label="Previous environment" disabled={alone} onClick={() => previous !== undefined && replaceSelection({ kind: 'environments', id: previous })} />
          <IconButton icon="chevron_right" label="Next environment" disabled={alone} onClick={() => next !== undefined && replaceSelection({ kind: 'environments', id: next })} />
        </span>
      </header>
      {children}
      <Owned owner={owner}>
        <MachineBody key={id} environment={environment} owner={owner} state={state} {...rest} />
      </Owned>
    </section>
  )
}

// free is whether a key pressed on target is the page's to take: nothing is
// open over the page, no answer is being asked for on it, and the target is
// neither typed in nor a widget with arrow keys of its own, which only what is
// outside the page may be.
function free(target: EventTarget | null, page: HTMLElement | null): boolean {
  if (!(target instanceof Element) || page === null || dialogOpen() || popOutOpen() || page.querySelector('form, .environment-revoke')) {
    return false
  }
  return target === document.body || target.matches('.main') || page.contains(target)
}

function MachineName({ environment, owner, protocol, stale, attempt }: { environment: Environment; owner: Owner; protocol: number; stale: boolean; attempt: Attempt }) {
  const { id, name } = environment
  const [draft, setDraft] = useState<string | null>(null)
  if (draft !== null) {
    const rename = (event: FormEvent) => {
      event.preventDefault()
      void attempt(`Renaming ${name}`, () => renameEnvironment(id, draft)).then((ok) => ok && setDraft(null))
    }
    return (
      <form className="inline-form" onSubmit={rename}>
        <input aria-label="Environment name" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} />
        <IconButton type="submit" icon="edit" label={`Rename ${name}`} word="Rename" disabled={stale || draft.trim() === '' || draft.trim() === name} />
        <IconButton icon="close" label="Cancel" word="Cancel" onClick={() => setDraft(null)} />
      </form>
    )
  }
  return (
    <div className="machine-identity">
      <h1>{name}</h1>
      <IconButton icon="edit" label={`Rename ${name}`} disabled={stale} onClick={() => setDraft(name)} />
      <Standing environment={environment} owner={owner} protocol={protocol} stale={stale} />
    </div>
  )
}

function MachineBody({
  environment,
  owner,
  state,
  stale,
  watched,
  scope,
  attempt,
  shows,
  stops,
  onShutDown,
  onEnded,
}: Omit<MachinePageProps, 'id' | 'owners' | 'children'> & { environment: Environment; owner: Owner }) {
  const { id, name } = environment
  const observed = useActivity(id, state.run, watched, onEnded)
  const seen = observed.activity?.environments.find((e) => e.id === id)
  const current = isCurrent(observed, seen, owner)
  const trace = seen && !scope.empty ? workIn(seen, scope.counts) : []
  const outside = seen && !scope.empty ? workIn(seen, (project) => scope.counts(project) && !scope.named(project)) : []
  const traffic = seen ? trafficIn(seen) : []
  const top = usePeak(workFloor, peakOf(trace), scope.key)
  const linkTop = usePeak(linkFloor, Math.max(0, ...traffic.map((bytes) => bytes ?? 0)))
  const lanes = seen && !scope.empty ? lanesOf(seen, state, scope) : []
  const others = outside.some((work) => work !== null && work.working + work.waiting > 0)
  const elsewhere = 'Outside this workspace'
  const [revoking, setRevoking] = useState(false)
  const stop = stops.get(id)

  return (
    <Inspect>
      <div className={owner.live && !stale ? undefined : 'away'}>
        <div className="trace-head">
          <span className="work-counts">
            {scope.label !== null && <span className="muted">{scope.empty ? scope.label : `Activity in ${scope.label}`}</span>}
            {observed.failed && <span className="muted">Activity unavailable</span>}
            <WorkCounts work={current ? trace.at(-1) : null} />
          </span>
          <PointedTime current={observed.current} />
        </div>
        <WorkTrace trace={trace} top={top} label={`Conversations on ${name}${scope.label === null ? '' : ` in ${scope.label}`} over five minutes`} />
        <TraceScale current={observed.current} />
        <section aria-label="Conversations">
          <h2>Conversations</h2>
          {lanes.map(({ conversation, title, lane, unsupervised }) => (
            <div key={conversation} className="machine-lane">
              <div className="trace-head">
                <a href={hashOf({ kind: 'conversation', id: conversation })}>{title}</a>
                <span className="lane-state">{current ? (unsupervised ? 'Unsupervised' : doingWords[lane.at(-1) ?? 'none']) : 'Last known'}</span>
              </div>
              <LaneTrace lane={lane} label={`Activity of ${title} over five minutes`} />
            </div>
          ))}
          {others && (
            <div className="machine-lane outside">
              <div className="trace-head">
                <span>{elsewhere}</span>
                <span className="lane-state">{current ? <WorkCounts work={outside.at(-1)} /> : 'Last known'}</span>
              </div>
              <WorkTrace trace={outside} top={top} label={`Conversations on ${name} outside this workspace over five minutes`} />
            </div>
          )}
          {lanes.length === 0 && !others && <p className="muted">{current ? 'No recent conversations.' : 'No recent observations.'}</p>}
        </section>
        <section aria-label="Link">
          <h2>Link</h2>
          <LinkRates seen={seen} current={current} />
          <LinkTrace traffic={traffic} top={linkTop} name={name} />
        </section>
      </div>
      <section aria-label="Plan limits">
        <h2>Plan limits</h2>
        <MachineLimits statuses={environment.harnesses} owner={owner} />
      </section>
      <section aria-label="Environment">
        <div className="machine-identity">
          <h2>Environment</h2>
          <ArmGate environment={environment} owner={owner} stale={stale || stop !== undefined} attempt={attempt} />
          <IconButton icon="link_off" label={`Revoke the enrollment of ${name}`} disabled={stale || revoking} onClick={() => setRevoking(true)} />
          <Uptime of="mega" millis={current ? seen?.uptime_millis : undefined} />
        </div>
        <MachineGate environment={environment} owner={owner} stale={stale} attempt={attempt} shows={shows} stop={stop} onShutDown={onShutDown} />
        {revoking && (
          <div className="environment-revoke">
            <p>
              Revoke <strong>{name}</strong>? Central forgets it, and it can come back only as a new environment. Its projects, conversations and running agents stay as they are on that machine.
            </p>
            <span className="actions-row">
              <IconButton
                icon="link_off"
                label={`Revoke ${name}`}
                word="Revoke enrollment"
                disabled={stale}
                onClick={() =>
                  void attempt(`Revoking ${name}`, () => revokeEnvironment(id)).then((ok) => {
                    // the operator may have moved on before central answered.
                    const at = address.get().selection
                    if (ok && at?.kind === 'environments' && at.id === id) {
                      replaceSelection({ kind: 'environments', id: '' })
                    }
                  })
                }
              />
              <IconButton icon="close" label="Cancel" word="Cancel" onClick={() => setRevoking(false)} />
            </span>
          </div>
        )}
        <MachineVersion id={id} owner={owner} uptime={current ? seen?.uptime_millis : undefined} rangerStart={current ? seen?.ranger_start_millis : undefined} />
      </section>
    </Inspect>
  )
}

const doingWords: Record<Doing | 'none', string> = { none: 'No activity', quiet: 'Working', output: 'Output or tool', waiting: 'Waiting' }

// lanesOf is the conversations that can be named among those the machine's
// trace counts, in the order it reports them. one removed or archived since
// has no line, and still counts. one that mega lost track of is not counted
// from then, and is said to be so, never to have no activity.
function lanesOf(seen: MachineActivity, state: State, scope: Scope): { conversation: string; title: string; lane: (Doing | null)[]; unsupervised: boolean }[] {
  const recent = new Map(seen.projects.filter((p) => scope.named(p.id)).flatMap((p) => (p.conversations ?? []).map((c) => [c.id, c])))
  return state.conversations.flatMap((conversation) => {
    const counted = recent.get(conversation.id)
    const project = state.projects.find((p) => p.id === conversation.project_id)
    if (!counted || !project || conversation.archived_at) {
      return []
    }
    const lane = seen.link.received.map((): Doing | null => null)
    for (const doing of ['quiet', 'output', 'waiting'] as const) {
      for (const at of counted[doing]) {
        lane[at] = doing
      }
    }
    return [{ conversation: conversation.id, title: `${project.name} / ${conversation.title}`, lane, unsupervised: conversation.state === 'unsupervised' }]
  })
}

// LinkRates is the newest sample of a machine's link in words, from central's
// end of it, and how long it has been connected.
export function LinkRates({ seen, current }: { seen: MachineActivity | undefined; current: boolean }) {
  const received = seen?.link.received.at(-1) ?? null
  if (!seen || !current || received === null) {
    return <span className="link-rates">{seen?.link.received.some((bytes) => bytes !== null) ? 'Last known' : '\u00a0'}</span>
  }
  return (
    <span className="link-rates">
      <span title="Received from it by central">↓ {rate(received)}</span>
      <span title="Sent to it by central">↑ {rate(seen.link.sent.at(-1) ?? 0)}</span>
      <span title="Estimated round-trip time">{((seen.link.round_trip_micros.at(-1) ?? 0) / 1000).toFixed(1)} ms RTT</span>
      <Uptime of="link" millis={seen.link.uptime_millis} />
    </span>
  )
}

const rate = (bytes: number) => (bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KiB/s` : `${(bytes / 1024 / 1024).toFixed(1)} MiB/s`)

// Standing is what central can say of a machine, with a mark while it is live.
export function Standing({ environment, owner, protocol, stale }: { environment: Environment; owner: Owner; protocol: number; stale: boolean }) {
  return (
    <span className="muted environment-standing">
      <i className={owner.live && !stale ? 'standing-dot live' : 'standing-dot'} />
      <span>
        {stale && 'Last known: '}
        {standingOf(environment, owner, protocol)}
      </span>
    </span>
  )
}

// standingOf is what central can say of a machine.
function standingOf({ mismatched, name, stopping }: Environment, { live, connected }: Owner, protocol: number): string {
  if (stopping) {
    return 'Asked to shut down'
  }
  if (live) {
    return 'Live'
  }
  if (connected === null) {
    return 'Awaiting report'
  }
  if (connected) {
    return 'Catching up'
  }
  if (mismatched === undefined) {
    return 'Offline'
  }
  return `Not connected. It speaks protocol ${mismatched} and central speaks ${protocol}. Update ${mismatched < protocol ? `mega on ${name}` : 'central'}.`
}

// ArmGate offers to arm a machine's gate, which one that has not reported a
// gate has none of. once armed it keeps its place, so that nothing else comes
// under the pointer that pressed it.
function ArmGate({ environment, owner, stale, attempt }: { environment: Environment; owner: Owner; stale: boolean; attempt: Attempt }) {
  const { id, name, shutdown: gate } = environment
  const [busy, setBusy] = useState(false)
  if (!gate) {
    return null
  }
  const arm = async () => {
    askToNotify()
    setBusy(true)
    await attempt(`Arming the shutdown of ${name}`, () => armShutdownOn(id, owner.view))
    setBusy(false)
  }
  return <IconButton icon="power_settings_new" label={`Shut down ${name} when every agent there is idle`} disabled={busy || stale || !owner.live || gate.armed} onClick={() => void arm()} />
}

// MachineGate is one machine's shutdown gate once armed, named for the
// machine at every step: what it waits for in the tab's workspace by name
// and elsewhere on the machine by count, the shutdown once every agent there
// is idle, and what came of a shutdown this tab asked for. what is not live
// is last known, and nothing is offered on it.
function MachineGate({
  environment,
  owner,
  stale,
  attempt,
  shows,
  stop,
  onShutDown,
}: {
  environment: Environment
  owner: Owner
  stale: boolean
  attempt: Attempt
  shows: (projectId: string) => boolean
  stop: MachineStop | undefined
  onShutDown: ShutDownOn
}) {
  const { id, name, shutdown: gate } = environment
  const [busy, setBusy] = useState(false)
  const act = async (what: string, action: () => Promise<void>) => {
    setBusy(true)
    await attempt(what, action)
    setBusy(false)
  }
  if (stop) {
    const at = clockTime(stop.at)
    return (
      <div className="environment-gate shut-down" role="status" aria-label={`Shutdown of ${name}`}>
        {stop.outcome === 'asking' ? (
          <p>
            <strong>
              A shutdown of {name} was asked for from this page at {at}
            </strong>
            , waiting for central&apos;s answer.
          </p>
        ) : stop.outcome === 'confirmed' ? (
          <p>
            <strong>
              {name} was shut down from this page.
            </strong>{' '}
            It comes back by itself, in its places here, when its service starts again.
          </p>
        ) : (
          <p>
            <strong>
              A shutdown of {name} was asked for from this page at {at}.
            </strong>{' '}
            {stop.why} Central shows {name} again as it next reports.
          </p>
        )}
      </div>
    )
  }
  if (!gate?.armed) {
    return null
  }
  const offered = owner.live && !stale
  const known = offered ? '' : 'Last known: '
  const armedAt = gate.armed_at ?? ''
  return (
    <div className={`environment-gate${gate.idle ? ' idle' : ''}${offered ? '' : ' stale'}`} role="status" aria-label={`Shutdown of ${name}`}>
      <div className="environment-gate-head">
        <strong>
          {known}
          {gate.idle ? `Every agent on ${name} is idle` : `Waiting to shut down ${name}: ${gateCounts(gate)}`}
        </strong>
        <span className="actions-row">
          {gate.idle && offered && (
            <IconButton
              icon="power_settings_new"
              label={`Shut down ${name} now`}
              word="Shut down"
              disabled={busy}
              onClick={() => void act(`Asking to shut down ${name}`, () => onShutDown(id, name, armedAt, owner.view))}
            />
          )}
          <IconButton icon="close" label={`Cancel the shutdown of ${name}`} word="Cancel" disabled={busy || !offered} onClick={() => void act(`Cancelling the shutdown of ${name}`, () => cancelShutdownOn(id, owner.view))} />
        </span>
      </div>
      {!gate.idle && (
        <>
          <p className="muted">No new work starts on {name} until the shutdown or a cancel. Nothing is answered, interrupted or released for you.</p>
          <BlockerList gate={gate} shows={shows} />
        </>
      )}
    </div>
  )
}
