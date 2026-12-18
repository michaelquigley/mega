import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { App } from '../App'
import { ApiError, setCsrf } from '../api'
import { productName } from '../brand'
import { readLogin, signIn, startFresh, type Login } from '../central'
import { asSentence } from '../harnesses'
import { nextBackoff, RECONNECT_MIN_MS, type StreamSession } from '../stream'

const messageOf = (failure: unknown) => (failure instanceof Error ? failure.message : String(failure))

// Central is the page central serves. it asks who is signed in first, and
// starts nothing else until someone is. then it is mega's page, under that
// sign-in.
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
  return login === null ? <SignIn onSignedIn={adopt} /> : <SignedIn login={login} onEnded={onEnded} />
}

function SignedIn({ login, onEnded }: { login: Login; onEnded: () => void }) {
  const session = useMemo<StreamSession>(
    () => ({ id: login.id, stands: async () => (await readLogin())?.id === login.id, onEnded }),
    [login, onEnded],
  )
  return <App session={session} />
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
