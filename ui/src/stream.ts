import { useEffect, useState } from 'react'
import type { StreamFrame } from './types'
import type { Waiting } from './waiting'

const HEARTBEAT_TIMEOUT_MS = 50_000
export const RECONNECT_MIN_MS = 500
const RECONNECT_MAX_MS = 8_000
export const nextBackoff = (backoff: number) => Math.min(backoff * 2, RECONNECT_MAX_MS)

export type StreamState = 'connecting' | 'connected' | 'disconnected'

// Knowledge is what the page knows of mega's state: nothing yet, while it is
// connecting, once nothing has answered (unreachable), or once the service
// answered a read with an error (unreadable); the service's current state; or
// only the last state it read (stale).
export type Knowledge = 'connecting' | 'unreachable' | 'unreadable' | 'current' | 'stale'

// Connection is the stream as the page can vouch for it. connected, it is
// live only once the state read on that connection has landed: until
// then it is still connecting on a first load, and, after a reconnect, when
// the page shows only what it knew before, catching up.
export type Connection = StreamState | 'catching-up'

const connectionOf = (knowledge: Knowledge, streamState: StreamState): Connection =>
  streamState !== 'connected' || knowledge === 'current' ? streamState : knowledge === 'stale' ? 'catching-up' : 'connecting'

function connectionStatus(knowledge: Knowledge, streamState: StreamState) {
  return knowledge === 'unreachable' || knowledge === 'unreadable' ? knowledge : connectionOf(knowledge, streamState)
}

// the connection as the page's last-known bar says it.
export const connectionLabel = (knowledge: Knowledge, streamState: StreamState) =>
  connectionLabels[connectionStatus(knowledge, streamState)]

// a shutdown this page asked for takes precedence while out of touch. a
// newer build only shows once this connection's state read is current.
export function footerConnection(knowledge: Knowledge, streamState: StreamState, shutDownAt: Date | null, shutDownHeard: boolean, newer: boolean) {
  if (shutDownAt !== null && streamState !== 'connected') {
    return shutDownHeard ? 'shut-down' : 'shutdown-contact-lost'
  }
  const status = connectionStatus(knowledge, streamState)
  return status === 'connected' && newer ? 'newer' : status
}

// serviceAddress is where the page reaches the service: the address it was
// served from.
export const serviceAddress = () => window.location.host

export const connectionLabels = {
  connecting: 'Connecting',
  connected: 'Live',
  'catching-up': 'Catching up',
  disconnected: 'Reconnecting',
  unreachable: 'Unreachable, retrying',
  unreadable: 'Read failed, retrying',
}

// StreamSession is the sign-in a page on central runs under, as the stream
// needs it.
export interface StreamSession {
  id: string
  // stands asks central whether this browser is still signed in under id. it
  // fails when central cannot be asked, which says nothing either way.
  stands: () => Promise<boolean>
  onEnded: () => void
}

// useStream keeps one WebSocket to the service. onOpen fires on every connection,
// because whatever happened while disconnected can only be recovered by re-reading
// confirmed state; the service never replays on its own. onClose fires when a
// connection drops, from which point what the page shows is only last known.
// waiting says, while there is no connection, what the page is waiting for:
// the stream's address, since when, how many attempts, and how the last one
// ended.
//
// on central's page, session is the sign-in the page runs under, and the
// stream serves no other: a socket counts as open only once its first message
// names that sign-in, and a lost one is not reopened until central says the
// sign-in still stands. once it does not, onEnded fires, and nothing after it.
// that message also names the run of central, which onOpen is given. session
// must be the same object on every render.
export function useStream(
  onOpen: (run?: string) => void,
  onFrame: (frame: StreamFrame) => void,
  onClose: () => void,
  session?: StreamSession,
): { state: StreamState; waiting: Waiting | null } {
  const [state, setState] = useState<StreamState>('connecting')
  const [waiting, setWaiting] = useState<Waiting | null>(null)

  useEffect(() => {
    let stopped = false
    let socket: WebSocket | null = null
    let reconnectTimer: number | undefined
    let watchdog: number | undefined
    let backoff = RECONNECT_MIN_MS
    let attempts = 0
    let since = Date.now()
    let lastError: string | null = null

    const armWatchdog = () => {
      window.clearTimeout(watchdog)
      watchdog = window.setTimeout(() => socket?.close(), HEARTBEAT_TIMEOUT_MS)
    }

    const connect = () => {
      const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
      const address = `${scheme}://${window.location.host}/api/stream`
      const current = new WebSocket(address)
      socket = current
      attempts++
      setWaiting({ what: `the stream at ${address}`, since, attempts, error: lastError })
      let identified = session === undefined
      const opened = (run?: string) => {
        backoff = RECONNECT_MIN_MS
        attempts = 0
        lastError = null
        setState('connected')
        setWaiting(null)
        onOpen(run)
      }
      current.onopen = () => {
        armWatchdog()
        if (identified) {
          opened()
        }
      }
      current.onmessage = (message) => {
        if (stopped) {
          return
        }
        armWatchdog()
        const frame = JSON.parse(message.data as string) as StreamFrame
        if (identified) {
          onFrame(frame)
        } else if (frame.session === session?.id) {
          identified = true
          opened(frame.run)
        } else {
          end()
        }
      }
      current.onclose = (closed) => {
        window.clearTimeout(watchdog)
        if (stopped) {
          return
        }
        if (attempts === 0) {
          // a connection that was up has dropped: the wait starts now.
          since = Date.now()
        }
        lastError = `the connection closed (code ${closed.code}${closed.reason ? `, ${closed.reason}` : ''})`
        setWaiting({ what: `the stream at ${current.url}`, since, attempts: Math.max(attempts, 1), error: lastError })
        onClose()
        setState('disconnected')
        if (session) {
          check(session)
        } else {
          later(connect)
        }
      }
    }

    const later = (next: () => void) => {
      reconnectTimer = window.setTimeout(next, backoff)
      backoff = nextBackoff(backoff)
    }

    const check = (session: StreamSession) => {
      session.stands().then(
        (stands) => {
          if (stopped) {
            return
          }
          if (stands) {
            later(connect)
          } else {
            end()
          }
        },
        (failure: unknown) => {
          if (stopped) {
            return
          }
          attempts++
          lastError = failure instanceof Error ? failure.message : String(failure)
          setWaiting({ what: `central at ${window.location.host}`, since, attempts, error: lastError })
          later(() => check(session))
        },
      )
    }

    const stop = () => {
      stopped = true
      window.clearTimeout(reconnectTimer)
      window.clearTimeout(watchdog)
      socket?.close()
    }

    const end = () => {
      stop()
      session?.onEnded()
    }

    connect()
    return stop
  }, [onOpen, onFrame, onClose, session])

  return { state, waiting }
}
