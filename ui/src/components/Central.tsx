import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ApiError, setCsrf } from '../api'
import { productName } from '../brand'
import { readLogin, signIn, signOut, startFresh, type Login } from '../central'
import { asSentence } from '../harnesses'
import { palette } from '../prefs'
import { nextBackoff, RECONNECT_MIN_MS, useStream, type StreamSession, type StreamState } from '../stream'
import { IconButton } from './Icon'

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : String(failure))

// Central is the page central serves. it asks who is signed in first, and
// starts nothing else until someone is.
export function Central() {
  // undefined until central has answered, null once it says no one is.
  const [login, setLogin] = useState<Login | null>()
  const [error, setError] = useState<string | null>(null)
  const [ended, setEnded] = useState(false)

  // the token is taken with the sign-in this page runs under, and never from
  // a later status read: a page left behind by a replacement must not act
  // under it.
  const adopt = useCallback((found: Login | null) => {
    setCsrf(found?.csrf ?? '')
    setLogin(found)
  }, [])

  useEffect(() => {
    let stopped = false
    let timer: number | undefined
    let backoff = RECONNECT_MIN_MS
    const read = () => {
      readLogin().then(
        (found) => {
          if (!stopped) {
            adopt(found)
          }
        },
        (failure: unknown) => {
          if (!stopped) {
            setError(messageOf(failure))
            timer = window.setTimeout(read, backoff)
            backoff = nextBackoff(backoff)
          }
        },
      )
    }
    read()
    return () => {
      stopped = true
      window.clearTimeout(timer)
    }
  }, [adopt])

  // nothing of the page stays up while the fresh one loads.
  const onEnded = useCallback(() => {
    setEnded(true)
    startFresh()
  }, [])

  if (ended || (login === undefined && error === null)) {
    return null
  }
  if (login === undefined) {
    return (
      <main className="central-entry" role="status">
        <h1>Central can&apos;t be reached</h1>
        <p className="muted">Trying again. The last try failed: {error}</p>
      </main>
    )
  }
  return login === null ? <SignIn onSignedIn={adopt} /> : <Environments login={login} onEnded={onEnded} />
}

function SignIn({ onSignedIn }: { onSignedIn: (login: Login | null) => void }) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      onSignedIn(await signIn(username, password))
    } catch (failure) {
      setError(failure instanceof ApiError && failure.code !== 'unreadable' ? `${asSentence(failure.message)}.` : "Central can't be reached.")
      setBusy(false)
    }
  }

  return (
    <main className="central-entry">
      <h1>{productName}</h1>
      <form onSubmit={submit}>
        <label>
          Username
          <input autoFocus required autoComplete="username" autoCapitalize="none" value={username} onChange={(e) => setUsername(e.target.value)} />
        </label>
        <label>
          Password
          <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={busy}>
          Sign in
        </button>
      </form>
    </main>
  )
}

const nothing = () => {}

// the link between this browser and central, which is all this page can say
// of it: Live is kept for a machine.
const linkLabels: Record<StreamState, string> = {
  connecting: 'Connecting to central',
  connected: 'Connected to central',
  disconnected: 'Reconnecting to central',
}

// Environments is the first page after signing in: the machines central
// knows, none until they can enroll.
function Environments({ login, onEnded }: { login: Login; onEnded: () => void }) {
  const session = useMemo<StreamSession>(
    () => ({ id: login.id, stands: async () => (await readLogin())?.id === login.id, onEnded }),
    [login, onEnded],
  )
  const { state } = useStream(nothing, nothing, nothing, session)
  const shownPalette = useSyncExternalStore(palette.subscribe, palette.get)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const leave = async () => {
    setBusy(true)
    setError(null)
    try {
      await signOut()
      onEnded()
    } catch (failure) {
      // a refusal here is a sign-in that has ended already or been replaced.
      if (failure instanceof ApiError && (failure.code === 'signed_out' || failure.code === 'forbidden')) {
        onEnded()
        return
      }
      setError(`Signing out failed: ${messageOf(failure)}`)
      setBusy(false)
    }
  }

  return (
    <main className="central-page">
      <header>
        <h1>Environments</h1>
        <span className="muted" role="status">
          {linkLabels[state]}
        </span>
        <IconButton
          icon={shownPalette === 'dark' ? 'light_mode' : 'dark_mode'}
          label={shownPalette === 'dark' ? 'Switch to the light palette' : 'Switch to the dark palette'}
          onClick={palette.toggle}
        />
        <button type="button" disabled={busy} onClick={leave}>
          Sign out
        </button>
      </header>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <p className="muted">No environments yet.</p>
    </main>
  )
}
