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

// READ_TIMEOUT_MS is how long central has to answer a read in full.
const READ_TIMEOUT_MS = 20_000

const read = <T>(path: string) =>
  request<T>('GET', path, undefined, undefined, { cache: 'no-store', signal: AbortSignal.timeout(READ_TIMEOUT_MS) })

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
// one. a failure says nothing either way.
export const readLogin = async () => loginOf(await read<SessionStatus>('/api/session'))

export const signIn = async (username: string, password: string) => loginOf(await request<SessionStatus>('POST', '/api/session', { username, password }))

export const signOut = () => request<void>('DELETE', '/api/session')

// CentralState is what central knows. enroll_at is what a machine is given to
// reach it ('mega enroll'), and protocol what it speaks with machines.
export interface CentralState {
  enroll_at: string
  protocol: number
  environments: Environment[]
}

// Environment is one enrolled machine. connected says only that its link to
// central is up. mismatched is the protocol it speaks, when that keeps it out.
export interface Environment {
  id: string
  name: string
  connected: boolean
  mismatched?: number
}

export const readState = () => read<CentralState>('/api/state')

// Invitation is a name central is holding, the id the machine that takes it
// up will have, and the token it needs, which is in no other answer.
export interface Invitation {
  id: string
  name: string
  token: string
}

const environmentPath = (id: string) => `/api/environments/${encodeURIComponent(id)}`

export const addEnvironment = (name: string) => request<Invitation>('POST', '/api/environments', { name })
export const renameEnvironment = (id: string, name: string) => request<void>('PATCH', environmentPath(id), { name })
export const revokeEnvironment = (id: string) => request<void>('DELETE', environmentPath(id))

// startFresh leaves the page a sign-in has ended under for a new one at the
// same address, which asks who is signed in now. what the old page held, its
// drafts and any answer still on its way, goes with it, and so does what it
// kept for the tab.
export function startFresh() {
  window.sessionStorage.clear()
  window.location.replace(window.location.pathname + window.location.search)
}
