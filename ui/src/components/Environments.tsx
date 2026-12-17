import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ApiError } from '../api'
import { addEnvironment, readLogin, readState, renameEnvironment, revokeEnvironment, signOut, type CentralState, type Environment, type Invitation, type Login } from '../central'
import { asSentence } from '../harnesses'
import { palette } from '../prefs'
import { connectionLabel, nextBackoff, RECONNECT_MIN_MS, useStream, type StreamSession, type StreamState } from '../stream'
import type { StreamFrame } from '../types'
import { CopyButton } from './Copy'
import { Dialog } from './Dialog'
import { IconButton } from './Icon'
import { PageFrame } from './PageFrame'

// useCentralState follows central's state: read when the stream opens and at
// every change it tells of, and again while a read fails. current is whether
// what is known was read on the connection the page has now.
function useCentralState(session: StreamSession) {
  const [known, setKnown] = useState<CentralState | null>(null)
  const [current, setCurrent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // reads are numbered, and only the newest sent counts.
  const reads = useRef({ sent: 0, timer: 0, backoff: RECONNECT_MIN_MS })

  const refresh = useCallback(() => {
    const held = reads.current
    const send = () => {
      window.clearTimeout(held.timer)
      const number = ++held.sent
      readState().then(
        (state) => {
          if (number === held.sent) {
            held.backoff = RECONNECT_MIN_MS
            setKnown(state)
            setCurrent(true)
            setError(null)
          }
        },
        (failure: unknown) => {
          if (number === held.sent) {
            setCurrent(false)
            setError(failure instanceof Error ? failure.message : String(failure))
            held.timer = window.setTimeout(send, held.backoff)
            held.backoff = nextBackoff(held.backoff)
          }
        },
      )
    }
    send()
  }, [])
  const drop = useCallback(() => {
    reads.current.sent++
    window.clearTimeout(reads.current.timer)
    setCurrent(false)
    setError(null)
  }, [])
  useEffect(() => drop, [drop])

  const onFrame = useCallback(
    (frame: StreamFrame) => {
      if (frame.state_changed) {
        refresh()
      }
    },
    [refresh],
  )
  const { state: link } = useStream(refresh, onFrame, drop, session)
  return { known, current, error, link }
}

// the link between this browser and central, which is all the heading says:
// Live is kept for a machine.
const linkLabels: Record<StreamState, string> = {
  connecting: 'Connecting to central',
  connected: 'Connected to central',
  disconnected: 'Reconnecting to central',
}

// Environments is the first page after signing in: the machines enrolled
// with central, and adding, renaming and revoking them.
export function Environments({ login, onEnded }: { login: Login; onEnded: () => void }) {
  const session = useMemo<StreamSession>(
    () => ({ id: login.id, stands: async () => (await readLogin())?.id === login.id, onEnded }),
    [login, onEnded],
  )
  const { known, current, error: readError, link } = useCentralState(session)
  const shownPalette = useSyncExternalStore(palette.subscribe, palette.get)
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

  const stale = !current
  return (
    <PageFrame stale={stale} retry={known && stale ? connectionLabel(readError ? 'unreadable' : 'stale', link) : null}>
      <main className="central-page">
        <header>
          <h1>Environments</h1>
          <span className="muted" role="status">
            {link === 'connected' && stale ? 'Catching up with central' : linkLabels[link]}
          </span>
          <IconButton
            icon={shownPalette === 'dark' ? 'light_mode' : 'dark_mode'}
            label={shownPalette === 'dark' ? 'Switch to the light palette' : 'Switch to the dark palette'}
            onClick={palette.toggle}
          />
          <button type="button" disabled={leaving} onClick={() => void leave()}>
            Sign out
          </button>
        </header>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {readError && (
          <p className="error" role="alert">
            Central&apos;s state can&apos;t be read. Trying again. The last try failed: {readError}
          </p>
        )}
        {known && (
          <>
            {known.environments.length === 0 ? (
              <p className="muted">No environments yet.</p>
            ) : (
              <ul className="environment-list" aria-label="Environments">
                {known.environments.map((environment) => (
                  <EnvironmentRow key={environment.id} environment={environment} protocol={known.protocol} stale={stale} attempt={attempt} />
                ))}
              </ul>
            )}
            <IconButton icon="add" label="Add an environment" word="Add environment" disabled={stale} onClick={() => setAdding(true)} />
          </>
        )}
        {adding && known && <AddEnvironment known={known} onEnded={onEnded} onClose={() => setAdding(false)} />}
      </main>
    </PageFrame>
  )
}

// standingOf is what central can say of a machine: its link, and no more.
function standingOf({ connected, mismatched, name }: Environment, protocol: number): string {
  if (connected) {
    return 'Connected'
  }
  if (mismatched === undefined) {
    return 'Offline'
  }
  return `Not connected. It speaks protocol ${mismatched} and central speaks ${protocol}. Update ${mismatched < protocol ? `mega on ${name}` : 'central'}.`
}

function EnvironmentRow({
  environment,
  protocol,
  stale,
  attempt,
}: {
  environment: Environment
  protocol: number
  stale: boolean
  attempt: (what: string, action: () => Promise<void>) => Promise<boolean>
}) {
  const { id, name } = environment
  const [doing, setDoing] = useState<'rename' | 'revoke' | null>(null)
  const [draft, setDraft] = useState(name)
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
            {standingOf(environment, protocol)}
          </span>
          <IconButton
            icon="edit"
            label={`Rename ${name}`}
            disabled={stale}
            onClick={() => {
              setDraft(name)
              setDoing('rename')
            }}
          />
          <IconButton icon="link_off" label={`Revoke ${name}`} disabled={stale} onClick={() => setDoing('revoke')} />
        </div>
      )}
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

// AddEnvironment names a machine and shows its token, which is held here
// alone and is gone when the dialog closes.
function AddEnvironment({ known, onEnded, onClose }: { known: CentralState; onEnded: () => void; onClose: () => void }) {
  const [name, setName] = useState('')
  const [invitation, setInvitation] = useState<Invitation | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const joined = invitation !== null && known.environments.some((environment) => environment.id === invitation.id)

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

  const command = `mega enroll ${known.enroll_at}`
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
