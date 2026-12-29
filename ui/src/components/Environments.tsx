import { useContext, useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode } from 'react'
import { ApiError, unanswered } from '../api'
import { addEnvironment, shutDownCentral, signOut, type Invitation } from '../central'
import { clockTime, gateLine, type MachineStop } from '../gate'
import { asSentence, harnesses } from '../harnesses'
import { isCurrent, peakOf, scopeOf, together, trafficIn, useActivity, usePeak, workIn, type Scope } from '../observations'
import type { Owner, OwnerOf } from '../owners'
import { PageStale } from '../pageState'
import { hashOf } from '../selection'
import type { StreamState } from '../stream'
import type { Environment, State } from '../types'
import type { View } from '../workspaces'
import { CopyButton } from './Copy'
import { Dialog } from './Dialog'
import { IconButton } from './Icon'
import { LimitMeters } from './Limits'
import { linkFloor, LinkRates, MachinePage, Standing, workFloor, type ShutDownOn } from './Machine'
import { Owned } from './Owner'
import { Inspect, LinkTrace, PointedTime, TraceScale, WorkCounts, WorkTrace } from './Trace'
import { Uptime } from './Uptime'

// the link between this browser and central, said only while the page waits
// for it.
const linkLabels: Record<StreamState, string | null> = {
  connecting: 'Connecting to central',
  connected: null,
  disconnected: 'Reconnecting to central',
}

// teamFloor is how many conversations the team's trace has room for at least.
const teamFloor = 12

interface EnvironmentsProps {
  // the machine whose page this is, by its enrollment, or '' for the grid.
  id: string
  state: State
  owners: OwnerOf
  stale: boolean
  link: StreamState
  // whether the tab is in view: what is watched is read (observations.ts).
  visible: boolean
  // the tab's workspace, which chooses the conversations counted here, and
  // whether a project is in it, whose conversations alone are named.
  view: View
  shows: (projectId: string) => boolean
  // the shutdowns this tab has asked of central, by machine.
  stops: ReadonlyMap<string, MachineStop>
  onShutDown: ShutDownOn
  // what came of shutting central itself down from this tab, until another run
  // of it is read.
  ended: string | null
  onShutDownCentral: (said: string) => void
  onEnded: () => void
}

// Environments is central's pages of the machines enrolled with it: the grid
// of them all, with adding one, shutting central down and signing out, and a
// page for each.
export function Environments(props: EnvironmentsProps) {
  const { id, state, owners, stale, visible, view, shows, stops, onShutDown, onEnded } = props
  const [error, setError] = useState<string | null>(null)
  // at is the page shown, and from the machine whose page the grid was
  // returned to from.
  const [{ at, from }, setAt] = useState({ at: id, from: '' })
  if (at !== id) {
    setAt({ at: id, from: at })
    setError(null)
  }

  // attempt makes one change and says why where it was not made. a refusal
  // for the sign-in is one that has ended already or been replaced.
  const attempt = async (what: string, action: () => Promise<void>): Promise<boolean> => {
    setError(null)
    try {
      await action()
      return true
    } catch (failure) {
      if (failure instanceof ApiError && (failure.code === 'signed_out' || failure.code === 'forbidden')) {
        onEnded()
      } else {
        setError(`${what} failed: ${failure instanceof Error ? failure.message : String(failure)}`)
      }
      return false
    }
  }
  const scope = scopeOf(view, shows)
  const watched = visible && !stale
  const alert = error && (
    <p className="error" role="alert">
      {error}
    </p>
  )
  if (id !== '') {
    return (
      <MachinePage id={id} state={state} owners={owners} stale={stale} watched={watched} scope={scope} attempt={attempt} shows={shows} stops={stops} onShutDown={onShutDown} onEnded={onEnded}>
        {alert}
      </MachinePage>
    )
  }
  return <Grid {...props} watched={watched} scope={scope} from={from} attempt={attempt} alert={alert} />
}

export type Attempt = (what: string, action: () => Promise<void>) => Promise<boolean>

// Grid is every machine on one page: the team's work over all of them, then
// each in the order it was enrolled, on the same scales.
function Grid({
  state,
  owners,
  stale,
  link,
  stops,
  ended,
  onShutDownCentral,
  onEnded,
  watched,
  scope,
  from,
  attempt,
  alert,
}: EnvironmentsProps & { watched: boolean; scope: Scope; from: string; attempt: Attempt; alert: ReactNode }) {
  const { environments = [], protocol = 0, enroll_at = '' } = state
  const [leaving, setLeaving] = useState(false)
  const [ending, setEnding] = useState(false)
  const [adding, setAdding] = useState(false)
  const observed = useActivity('', state.run, watched && environments.length > 0, onEnded)
  const machines = environments.map((environment) => {
    const owner = owners(environment.id)
    const seen = observed.activity?.environments.find((e) => e.id === environment.id)
    const trace = seen && !scope.empty ? workIn(seen, scope.counts) : []
    const current = isCurrent(observed, seen, owner)
    return { environment, owner, seen, trace, traffic: seen ? trafficIn(seen) : [], now: current ? trace.at(-1) : null, current }
  })
  const team = together(machines.map((m) => m.trace).filter((trace) => trace.length > 0))
  const now = together(machines.flatMap((m) => (m.now ? [[m.now]] : []))).at(-1)
  const teamTop = usePeak(teamFloor, peakOf(team), scope.key)
  const top = usePeak(workFloor, Math.max(0, ...machines.map((m) => peakOf(m.trace))), scope.key)
  const linkTop = usePeak(linkFloor, Math.max(0, ...machines.flatMap((m) => m.traffic.map((bytes) => bytes ?? 0))))
  const reports = environments.some((e) => e.harnesses?.some((h) => h.limits?.length && harnesses.some((known) => known.value === h.name && known.reportsLimits)))

  // back from a machine's page, the keys go on from its place here.
  const list = useRef<HTMLUListElement>(null)
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-environment="${CSS.escape(from)}"]`)?.focus()
  }, [from])

  const leave = async () => {
    setLeaving(true)
    if (await attempt('Signing out', signOut)) {
      onEnded()
    }
    setLeaving(false)
  }

  return (
    <section className="central-page">
      <header>
        <h1>Environments</h1>
        <span className="muted" role="status">
          {link === 'connected' && stale ? 'Catching up with central' : linkLabels[link]}
        </span>
        <span className="central-commands">
          <IconButton icon="power_settings_new" label="Shut down Central" disabled={stale} onClick={() => setEnding(true)} />
          <IconButton icon="logout" label="Sign out" disabled={leaving} onClick={() => void leave()} />
        </span>
      </header>
      {ended !== null && (
        <p className="notice" role="status">
          {ended}
        </p>
      )}
      {alert}
      {environments.length === 0 ? (
        <p className="muted">No environments yet.</p>
      ) : (
        <Inspect>
          <p className="central-uptime">
            <Uptime of="central" millis={observed.current ? observed.activity?.uptime_millis : undefined} />
          </p>
          <section className="team" aria-label="All environments">
            <div className="trace-head">
              <strong>All environments</strong>
              {scope.label !== null && <span className="muted">{scope.empty ? scope.label : `Activity in ${scope.label}`}</span>}
              <span className="work-counts">
                <span className="muted">
                  {stale && 'Last known: '}
                  {machines.filter((m) => m.owner.live).length} of {machines.length} live
                </span>
                {observed.failed && <span className="muted">Activity unavailable</span>}
                <WorkCounts work={now} />
              </span>
            </div>
            <WorkTrace trace={team} top={teamTop} label={`Conversations on every environment${scope.label === null ? '' : ` in ${scope.label}`} over five minutes`} />
            <TraceScale current={observed.current} />
            <div className="trace-key">
              <span>
                <i />
                Working
              </span>
              <span>
                <i className="key-output" />
                Output or tool activity
              </span>
              <span>
                <i className="key-waiting" />
                Waiting for you
              </span>
              <span>
                <i className="key-traffic" />
                Link traffic
              </span>
              {reports && (
                <span>
                  <i className="key-pace" />
                  Plan used · mark shows time elapsed
                </span>
              )}
              <PointedTime current={observed.current} />
            </div>
          </section>
          {/* one column for two machines, up to two for five, and then up to
              four, as many as the pane has room for. */}
          <ul ref={list} className={`machines${environments.length <= 2 ? ' few' : ''}`} aria-label="Environments" style={{ '--most': environments.length <= 2 ? 1 : environments.length <= 5 ? 2 : 4 } as CSSProperties}>
            {machines.map(({ environment, owner, seen, trace, traffic, now, current }) => {
              const { id, name } = environment
              const gate = gateLine(name, environment.shutdown, stops.get(id), owner.live && !stale)
              return (
                <li key={id}>
                  <a className={`machine${owner.live && !stale ? '' : ' away'}`} href={hashOf({ kind: 'environments', id })} data-environment={id} aria-labelledby={`machine-${id}`}>
                    <span className="trace-head">
                      <strong id={`machine-${id}`} className="environment-name">
                        {name}
                      </strong>
                      <Standing environment={environment} owner={owner} protocol={protocol} stale={stale} />
                      <Uptime of="mega" millis={current ? seen?.uptime_millis : undefined} />
                      <span className="work-counts">
                        <WorkCounts work={now} />
                      </span>
                    </span>
                    {gate && <span className="machine-gate">{gate}</span>}
                    <WorkTrace trace={trace} top={top} label={`Conversations on ${name}${scope.label === null ? '' : ` in ${scope.label}`} over five minutes`} />
                    <LinkRates seen={seen} current={current} />
                    <LinkTrace traffic={traffic} top={linkTop} name={name} />
                    <Meters environment={environment} owner={owner} />
                  </a>
                </li>
              )
            })}
          </ul>
        </Inspect>
      )}
      <IconButton icon="add" label="Add an environment" word={environments.length === 0 && 'Add environment'} disabled={stale} onClick={() => setAdding(true)} />
      {adding && <AddEnvironment environments={environments} enrollAt={enroll_at} onEnded={onEnded} onClose={() => setAdding(false)} />}
      {ending && <ShutDownCentral onAsked={onShutDownCentral} onEnded={onEnded} onClose={() => setEnding(false)} />}
    </section>
  )
}

// Meters is a machine's plan limits on the grid, whose clock stands still
// while the machine is out of reach.
function Meters({ environment, owner }: { environment: Environment; owner: Owner }) {
  return (
    <Owned owner={owner}>
      <LimitMeters statuses={environment.harnesses} />
    </Owned>
  )
}

// ShutDownCentral confirms ending central itself, which waits for no agent.
// whether it is started again is up to what runs it. onAsked is told what came
// of it, once central took it or may have.
function ShutDownCentral({ onAsked, onEnded, onClose }: { onAsked: (said: string) => void; onEnded: () => void; onClose: () => void }) {
  const stale = useContext(PageStale)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const confirm = async () => {
    setBusy(true)
    setError(null)
    try {
      await shutDownCentral()
      onAsked(`Central was asked to shut down at ${clockTime(new Date())}. This page comes back by itself when Central starts again.`)
    } catch (failure) {
      if (failure instanceof ApiError && (failure.code === 'signed_out' || failure.code === 'forbidden')) {
        onEnded()
        return
      }
      const lost = unanswered('Central', failure)
      if (lost === null) {
        setError(`${asSentence(failure instanceof Error ? failure.message : String(failure))}.`)
        setBusy(false)
        return
      }
      onAsked(`Whether Central is shutting down is not known: ${lost}.`)
    }
    onClose()
  }
  return (
    <Dialog title="Shut down Central" onClose={onClose}>
      <p>Your agents keep working on their own machines. This page is out of reach until Central&apos;s service manager starts it again.</p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <IconButton icon="power_settings_new" label="Shut down Central now" word="Shut down" disabled={busy || stale} onClick={() => void confirm()} />
      </div>
    </Dialog>
  )
}

// AddEnvironment names a machine and shows its token, which is held here
// alone and is gone when the dialog closes.
function AddEnvironment({ environments, enrollAt, onEnded, onClose }: { environments: Environment[]; enrollAt: string; onEnded: () => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const joined = invitation !== null && environments.some((environment) => environment.id === invitation.id)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      setInvitation(await addEnvironment(name))
    } catch (failure) {
      if (failure instanceof ApiError && (failure.code === 'signed_out' || failure.code === 'forbidden')) {
        onEnded()
        return
      }
      setError(`${asSentence(failure instanceof Error ? failure.message : String(failure))}.`)
    }
    setBusy(false)
  }

  const command = `mega enroll ${enrollAt}`
  return (
    <Dialog title="Add environment" onClose={onClose}>
      {invitation === null ? (
        <form onSubmit={(event) => void submit(event)}>
          <label>
            Name
            <input autoFocus required placeholder="What to call the machine here" value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <div className="actions">
            <button type="submit" disabled={busy || name.trim() === ''}>
              Get a token
            </button>
          </div>
        </form>
      ) : joined ? (
        <p role="status">
          <strong>{invitation.name}</strong> has joined.
        </p>
      ) : (
        <>
          <p>
            On <strong>{invitation.name}</strong>, run this command:
          </p>
          <div className="enroll-line">
            <code>{command}</code>
            <CopyButton text={command} label="Copy the command" />
          </div>
          <p>Paste this token when it asks:</p>
          <div className="enroll-line">
            <code>{invitation.token}</code>
            <CopyButton text={invitation.token} label="Copy the token" />
          </div>
          <p className="muted">The token works once, within ten minutes. If it&apos;s lost, or Central restarts first, add the environment again under the same name.</p>
        </>
      )}
    </Dialog>
  )
}
