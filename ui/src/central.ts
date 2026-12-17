import { request } from './api'

// the page is the same on a standalone mega and on central, whose service
// marks it (ui/middleware.go). central's page asks who is signed in before
// anything else starts.
export const onCentral = document.querySelector('meta[name="mega-central"]') !== null

// Login is the sign-in a page runs under: an id that tells it from any other,
// which grants nothing, and the token its changes carry.
export interface Login {
  id: string
  csrf: string
}

interface SessionStatus {
  signed_in: boolean
  id?: string
  csrf?: string
}

const STATUS_TIMEOUT_MS = 20_000

function loginOf(status: SessionStatus): Login | null {
  if (status.signed_in === false) {
    return null
  }
  if (!status.id || !status.csrf) {
    throw new Error('central answered with something else')
  }
  return { id: status.id, csrf: status.csrf }
}

// readLogin asks central who this browser is signed in as now, null for no
// one. a failure says nothing either way. the timeout covers the body too.
export const readLogin = async () =>
  loginOf(await request<SessionStatus>('GET', '/api/session', undefined, undefined, { cache: 'no-store', signal: AbortSignal.timeout(STATUS_TIMEOUT_MS) }))

export const signIn = async (username: string, password: string) => loginOf(await request<SessionStatus>('POST', '/api/session', { username, password }))

export const signOut = () => request<void>('DELETE', '/api/session')

// startFresh leaves the page a sign-in has ended under for a new one at the
// same address, which asks who is signed in now. what the old page held, its
// drafts and any answer still on its way, goes with it, and so does what it
// kept for the tab.
export function startFresh() {
  window.sessionStorage.clear()
  window.location.replace(window.location.pathname + window.location.search)
}
