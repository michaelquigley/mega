import { useState, type FormEvent } from 'react'
import { ApiError, armShutdownOn, cancelShutdownOn, type View } from '../api'
import { addEnvironment, renameEnvironment, revokeEnvironment, signOut, type Invitation } from '../central'
import { askToNotify, clockTime, gateCounts, type MachineStop } from '../gate'
import { asSentence } from '../harnesses'
import type { Owner, OwnerOf } from '../owners'
import type { StreamState } from '../stream'
import type { Environment, State } from '../types'
import { EnvironmentAbout } from './About'
import { CopyButton } from './Copy'
import { Dialog } from './Dialog'
import { BlockerList } from './Gate'
import { IconButton } from './Icon'
import { PlanLimits } from './Limits'
import { Owned } from './Owner'

// the link between this browser and central, which is all the heading says.
const linkLabels: Record<StreamState, string> = {
  connecting: 'Connecting to central',
  connected: 'Connected to central',
  disconnected: 'Reconnecting to central',
}

// ShutDownOn asks central to shut one machine down, under the gate armed at
// armedAt: it settles once central has answered, or rejects with a refusal.
export type ShutDownOn = (id: string, name: string, armedAt: string, view: View) => Promise<void>

interface EnvironmentsProps {
  state: State
  owners: OwnerOf
  stale: boolean
  link: StreamState
  // whether a project is in the tab's workspace, whose conversations alone a
  // gate names.
  shows: (projectId: string) => boolean
  // the shutdowns this tab has asked of central, by machine.
  stops: ReadonlyMap<string, MachineStop>
  onShutDown: ShutDownOn
  onEnded: () => void
}

// Environments is central's page of the machines enrolled with it: adding,
// renaming and revoking them, shutting one down, each one's plan limits and
// version, and signing out.
export function Environments({ state, owners, stale, link, shows, stops, onShutDown, onEnded }: EnvironmentsProps) {
  const { environments = [], protocol = 0, enroll_at = '' } = state
  const [leaving, setLeaving] = useState(false)
  const [adding, setAdding] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
        <button type="button" disabled={leaving} onClick={() => void leave()}>
          Sign out
        </button>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {environments.length === 0 ? (
        <p className="muted">No environments yet.</p>
      ) : (
        <ul className="environment-list" aria-label="Environments">
          {environments.map((environment) => (
            <EnvironmentRow
              key={environment.id}
              environment={environment}
              owner={owners(environment.id)}
              protocol={protocol}
              stale={stale}
              attempt={attempt}
              shows={shows}
              stop={stops.get(environment.id)}
              onShutDown={onShutDown}
            />
          ))}
        </ul>
      )}
      <IconButton icon="add" label="Add an environment" word="Add environment" disabled={stale} onClick={() => setAdding(true)} />
      {adding && <AddEnvironment environments={environments} enrollAt={enroll_at} onEnded={onEnded} onClose={() => setAdding(false)} />}
    </section>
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

type Attempt = (what: string, action: () => Promise<void>) => Promise<boolean>

function EnvironmentRow({
  environment,
  owner,
  protocol,
  stale,
  attempt,
  shows,
  stop,
  onShutDown,
}: {
  environment: Environment
  owner: Owner
  protocol: number
  stale: boolean
  attempt: Attempt
  shows: (projectId: string) => boolean
  stop: MachineStop | undefined
  onShutDown: ShutDownOn
}) {
  const { id, name } = environment
  const [doing, setDoing] = useState<'rename' | 'revoke' | null>(null)
  const [draft, setDraft] = useState(name)
  const [showingVersion, setShowingVersion] = useState(false)
  const done = () => setDoing(null)

  const rename = (event: FormEvent) => {
    event.preventDefault()
    void attempt(`Renaming ${name}`, () => renameEnvironment(id, draft)).then((ok) => ok && done())
  }

  return (
    <li>
      {doing === 'rename' ? (
        <form className="inline-form" onSubmit={rename}>
          <input aria-label="Environment name" autoFocus value={draft} onChange={(event) => setDraft(event.target.value)} />
          <IconButton type="submit" icon="edit" label={`Rename ${name}`} word="Rename" disabled={stale || draft.trim() === '' || draft.trim() === name} />
          <IconButton icon="close" label="Cancel" word="Cancel" onClick={done} />
        </form>
      ) : (
        <div className="environment-row">
          <span className="environment-name">{name}</span>
          <span className="muted environment-standing">
            {stale && 'Last known: '}
            {standingOf(environment, owner, protocol)}
          </span>
          <Owned owner={owner}>
            <PlanLimits statuses={environment.harnesses} side="down" owner={owner} />
          </Owned>
          <IconButton icon="info" label={`Version on ${name}`} disabled={!owner.live} onClick={() => setShowingVersion(true)} />
          <IconButton
            icon="edit"
            label={`Rename ${name}`}
            disabled={stale}
            onClick={() => {
              setDraft(name)
              setDoing('rename')
            }}
          />
          {!stop && <ArmGate environment={environment} owner={owner} stale={stale} attempt={attempt} />}
          <IconButton icon="link_off" label={`Revoke ${name}`} disabled={stale} onClick={() => setDoing('revoke')} />
        </div>
      )}
      {showingVersion && <EnvironmentAbout id={id} owner={owner} onClose={() => setShowingVersion(false)} />}
      <MachineGate environment={environment} owner={owner} stale={stale} attempt={attempt} shows={shows} stop={stop} onShutDown={onShutDown} />
      {doing === 'revoke' && (
        <div className="environment-revoke">
          <p>
            Revoke <strong>{name}</strong>? Central forgets it, and it can come back only as a new environment. Its projects, conversations and running agents stay as they are on that machine.
          </p>
          <span className="actions-row">
            <IconButton
              icon="link_off"
              label={`Revoke the enrollment of ${name}`}
              word="Revoke enrollment"
              disabled={stale}
              onClick={() => void attempt(`Revoking ${name}`, () => revokeEnvironment(id)).then((ok) => ok && done())}
            />
            <IconButton icon="close" label="Cancel" word="Cancel" onClick={done} />
          </span>
        </div>
      )}
    </li>
  )
}

// ArmGate offers to arm a machine's gate, which one that has not reported a
// gate has none of.
function ArmGate({ environment, owner, stale, attempt }: { environment: Environment; owner: Owner; stale: boolean; attempt: Attempt }) {
  const { id, name, shutdown: gate } = environment
  const [busy, setBusy] = useState(false)
  if (!gate || gate.armed) {
    return null
  }
  const arm = async () => {
    askToNotify()
    setBusy(true)
    await attempt(`Arming the shutdown of ${name}`, () => armShutdownOn(id, owner.view))
    setBusy(false)
  }
  return <IconButton icon="power_settings_new" label={`Shut down ${name} when every agent there is idle`} disabled={busy || stale || !owner.live} onClick={() => void arm()} />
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
          <p className="muted">The token works once, within ten minutes, and isn&apos;t shown again. If it&apos;s lost, add the environment again under the same name. Requesting another token for the same name, or restarting central, invalidates this one.</p>
        </>
      )}
    </Dialog>
  )
}
