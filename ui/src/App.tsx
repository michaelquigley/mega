import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { setZone } from './zone'
import { answerInTime } from './central'
import { ApiError, armShutdown, cancelShutdown, getAbout, getHistory, getState, historyPath, readConversation, shutDown, shutDownOn, shuttingDown, unanswered, type HistoryRead, type View } from './api'
import { isNewer } from './build'
import { freezeClock, useWallNow } from './clock'
import { address, parseHash, replaceSelection, select, switchWorkspace, type Selection } from './selection'
import { connectionLabel, serviceAddress, useStream, type Knowledge, type StreamSession } from './stream'
import { broken, caughtUp, earlier, emptyLog, opened, received, streamed, withNative, withoutNative, type ConversationLog } from './log'
import { heard, Owners, ownersOf, type Standings } from './owners'
import type { About, History, Project, State, StreamFrame } from './types'
import { AdoptDialog } from './components/AdoptDialog'
import { Away, Owned } from './components/Owner'
import { Environments } from './components/Environments'
import { ConversationView } from './components/ConversationView'
import { LaunchDialog } from './components/LaunchDialog'
import { FirstRun } from './components/FirstRun'
import { ProjectDetail } from './components/ProjectDetail'
import { RegisterProjectDialog } from './components/RegisterProjectDialog'
import { SearchPage } from './components/Search'
import { SidePanel } from './components/SidePanel'
import { PageFrame } from './components/PageFrame'
import { EmptyWorkspace, ManageWorkspace, NewWorkspace, NoActiveProjects, Unavailable } from './components/Workspaces'
import { ShutdownBanner } from './components/Gate'
import { askToNotify, machineHold, pendingReason, shutdownPhase, shutdownReasons, type MachineStop } from './gate'
import { claudeCannotRun, environmentReason, missingReason } from './checkout'
import { showTab, tabState } from './favicon'
import { productName } from './brand'
import { asSentence } from './harnesses'
import { waitingLabel, type Waiting } from './waiting'
import { dialogOpen, popOutOpen, useDialogOpen, usePopOutOpen } from './modal'
import { defaultTypes, heldContexts } from './naming'
import { needing, restoring, shown, viewOf } from './workspaces'
import { lastConversation } from './prefs'
import { isSuspended } from './suspension'
import { RangerPane } from './components/RangerPane'
import { rangerReplacements } from './rangers'

// how many turns a conversation opens with, and how many more Show earlier adds.
const TURNS = 10

// App is mega's page, the same on a standalone mega and on central, which
// gives it the sign-in it runs under and has several machines behind it
// (owners.ts) where a standalone mega is the one.
export function App({ session }: { session?: StreamSession }) {
  const [read, setState] = useState<State | null>(null)
  // standings is what has been heard of each machine in run, this run of
  // central: the refs are for the handlers, which see a change at once.
  const [standings, setStandings] = useState<Standings>(new Map())
  const standingsRef = useRef<Standings>(standings)
  const runRef = useRef<string | undefined>(undefined)
  const owners = useMemo(() => ownersOf(read, standings), [read, standings])
  // the state the page shows: nothing on a machine out of reach waits for the
  // operator, from the moment the page hears of it.
  const state = useMemo(() => {
    if (!session || read === null) {
      return read
    }
    const reachable = new Set(read.projects.filter((p) => owners(p.owner).live).map((p) => p.id))
    const waits = new Set(read.conversations.filter((c) => reachable.has(c.project_id)).map((c) => c.id))
    return { ...read, needs_you: read.needs_you.filter((id) => waits.has(id)) }
  }, [session, read, owners])
  const [loadError, setLoadError] = useState<string | null>(null)
  // answered: the last failed state read was answered by the service with
  // an error, rather than reaching nothing.
  const [answered, setAnswered] = useState(false)
  // shutdown: this page's shutdown, from the press of Shut down. it stands
  // until the service refuses it, or a read finds the gate it shut down under
  // gone: unarmed, or armed afresh (another armed_at), which only a new service
  // can say, since the gate is memory and a restart is what clears it.
  // attemptRef is the same, for the handlers, which see it at once.
  const [shutdown, setShutdownState] = useState<ShutdownAttempt | null>(null)
  const attemptRef = useRef<ShutdownAttempt | null>(null)
  const attempts = useRef(0)
  const setShutdown = useCallback((next: ShutdownAttempt | null) => {
    attemptRef.current = next
    setShutdownState(next)
  }, [])
  const shutDownAt = shutdown?.at ?? null
  const shutDownHeard = shutdown?.heard ?? false
  const [gateBusy, setGateBusy] = useState(false)
  const [gateError, setGateError] = useState<string | null>(null)
  const [registering, setRegistering] = useState(false)
  const [launching, setLaunching] = useState<string | null>(null)
  const [adopting, setAdopting] = useState<string | null>(null)
  const [log, setLog] = useState<ConversationLog | null>(null)
  // what the service says of its build, read on each connection, and the
  // identity of the interface it serves, from every state read.
  const [about, setAbout] = useState<About | null>(null)
  // central shut down from this tab: the run of it, and what came of that.
  const [centralEnded, setCentralEnded] = useState<{ run: string | undefined; said: string } | null>(null)
  const [serviceBuild, setServiceBuild] = useState('')

  // the tab's address: its workspace, and what is selected. the view is what
  // the tab shows of this mega through that workspace, worked out once, and
  // the selection is only what the view holds: a project or a conversation
  // outside it is neither shown nor read, and the main column is left clear.
  // before the first read the view holds nothing, so nothing outside a named
  // workspace is shown while it is resolved.
  const addressed = useSyncExternalStore(address.subscribe, address.get)
  const view = useMemo(() => viewOf(state, addressed.workspace), [state, addressed.workspace])
  const selection = shown(view, state?.conversations ?? [], addressed.selection)
  // a suspended project's Ranger address, a bookmark's too, becomes its page's.
  const putAway = addressed.selection?.kind === 'ranger' && selection?.kind === 'project' ? selection.id : null
  useEffect(() => {
    if (putAway !== null) {
      replaceSelection({ kind: 'project', id: putAway })
    }
  }, [putAway])
  const selectedConversationId = selection?.kind === 'conversation' ? selection.id : null
  const selectedRef = useRef(selectedConversationId)
  const logRef = useRef(log)
  // the open conversation's machine, '' on a standalone page.
  const selectedOwnerId = ownerOfConversation(state, selectedConversationId) ?? ''
  const selectedOwner = owners(selectedOwnerId || undefined)
  const ownerRef = useRef(selectedOwnerId)
  useEffect(() => {
    selectedRef.current = selectedConversationId
    logRef.current = log
    ownerRef.current = selectedOwnerId
  })

  // synced is true once the state has been re-read on the current
  // connection; until then runtime state on the page is only last known.
  const [synced, setSynced] = useState(false)

  // connection numbers each stream connection, so only a refresh sent on the
  // current one can mark the page up to date: one still out when its
  // connection dropped lands on a page that has moved on, and changes nothing.
  const connection = useRef(0)
  // openStream is the number of the stream socket open now, null while none
  // is; streams counts the sockets opened. unlike connection, it changes only when a socket opens or closes, so
  // a frame can be told by the socket it came on.
  const streams = useRef(0)
  const openStreamRef = useRef<number | null>(null)
  const [openStream, setOpenStream] = useState<number | null>(null)

  // after a break a reply's streaming text would have a hole in it, so a
  // machine that has had one streams only the conversations in its set: those
  // where a turn has ended, or a prompt been sent, on the stream since. a
  // machine with no set has had no break. a standalone mega's key is ''.
  const streaming = useRef(new Map<string, Set<string>>())
  const broke = useCallback((owner: string) => {
    streaming.current.set(owner, new Set())
    if (ownerRef.current === owner) {
      setLog((log) => log && broken(log))
    }
  }, [])
  const hear = useCallback(
    (owner: string, generation: number, live: boolean, at: number) => {
      const was = standingsRef.current.get(owner)
      const next = heard(standingsRef.current, owner, generation, live, at)
      if (next === standingsRef.current) {
        return
      }
      standingsRef.current = next
      setStandings(next)
      if (was && generation > was.generation) {
        broke(owner)
      }
    },
    [broke],
  )

  // refreshes are numbered and coalesced: at most one state fetch is in
  // flight, changes announced meanwhile get one follow-up fetch, and only the
  // newest response sent is applied. an older response can never land after a
  // newer one and bring back a request the service no longer lists as pending.
  const refreshing = useRef<{ current: Promise<State | null> | null; again: boolean; sent: number }>({
    current: null,
    again: false,
    sent: 0,
  })

  // what the state read is waiting on, while the page has no state or a read
  // has failed: when the run of attempts began, how many, the last error.
  const stateWait = useRef<{ since: number; attempts: number; error: string | null } | null>(null)
  // applied is the number of the last state read the page applied.
  const applied = useRef(0)
  const haveState = useRef(false)
  const [stateWaiting, setStateWaiting] = useState<Waiting | null>(null)

  // refresh resolves with the state it read and applied, null when the read
  // failed, which a caller can take for whether it succeeded.
  const refresh = useCallback((): Promise<State | null> => {
    const flight = refreshing.current
    if (flight.current) {
      flight.again = true
      return flight.current
    }
    const run = async () => {
      let read: State | null = null
      do {
        flight.again = false
        const number = ++flight.sent
        const sentOn = connection.current
        const wait = (stateWait.current ??= { since: Date.now(), attempts: 0, error: null })
        wait.attempts++
        if (wait.attempts > 1 || !haveState.current) {
          setStateWaiting({ what: 'GET /api/state', since: wait.since, attempts: wait.attempts, error: wait.error })
        }
        try {
          const { state: fetched, build } = await getState(session && answerInTime())
          // central's answer counts only on the connection it was asked on,
          // and from the run that connection is to.
          if (session && (sentOn !== connection.current || fetched.run !== runRef.current)) {
            // nor does what an earlier pass of this refresh read.
            read = null
            continue
          }
          if (number === flight.sent) {
            // what a read says of a machine is as of its last report: a
            // machine it finds out of reach stands still from then.
            for (const { id, generation, live, reported_at } of fetched.environments ?? []) {
              const at = reported_at ? Date.parse(reported_at) : Date.now()
              hear(id, generation, live, at)
            }
            setServiceBuild(build)
            stateWait.current = null
            haveState.current = true
            setStateWaiting(null)
            setZone(fetched.time_zone)
            applied.current = number
            setState(fetched)
            setLoadError(null)
            const asked = attemptRef.current
            if (asked && fetched.shutdown && (!fetched.shutdown.armed || fetched.shutdown.armed_at !== asked.gate)) {
              setShutdown(null)
            }
            read = fetched
            // caught up only on the current connection, and only when no
            // change announced during this read has queued another.
            if (sentOn === connection.current && !flight.again) {
              setSynced(true)
            }
          }
        } catch (error) {
          if (number === flight.sent && shuttingDown(error)) {
            // the service has closed: what the page shows is last known, and
            // the shutdown is no failed read.
            setSynced(false)
            read = null
          } else if (number === flight.sent) {
            // what the page shows is now only last known, until a refresh on
            // the current connection succeeds.
            const message = error instanceof Error ? error.message : String(error)
            wait.error = message
            setStateWaiting({ what: 'GET /api/state', since: wait.since, attempts: wait.attempts, error: message })
            setLoadError(message)
            setAnswered(error instanceof ApiError)
            setSynced(false)
            read = null
          }
        }
      } while (flight.again)
      flight.current = null
      return read
    }
    flight.current = run()
    return flight.current
  }, [session, hear, setShutdown])

  // link is the connection the open conversation's history is read on: the
  // stream's, and on central its machine's generation as well, null while
  // either is down.
  let link = openStream === null ? null : String(openStream)
  if (session && link !== null) {
    link = selectedOwner.live ? `${link}:${standings.get(selectedOwnerId)?.generation}` : null
  }
  // a standalone page tries its opening read whether or not the stream is up.
  const readable = !session || link !== null

  // opening or switching to a conversation reads its newest turns and the turn
  // in flight, never the whole history; each new link reads only what the page
  // missed, everything after the newest event it has been given. a read that
  // fails is tried again, after 1 s and then doubling to at most 8 s, and
  // historyWaiting says what the page is waiting for meanwhile. a link or a
  // selection that ends takes its reads with it, and nothing is said of them.
  const [historyWaiting, setHistoryWaiting] = useState<(Waiting & { id: string }) | null>(null)
  // caughtUpOn is the conversation and link whose reads have landed.
  const [caughtUpOn, setCaughtUpOn] = useState<{ id: string; link: string | null } | null>(null)
  useEffect(() => {
    const id = selectedConversationId
    if (!id) {
      // the pieces of a reply that come while it is closed are not kept,
      // nor is it caught up any longer: its events go unheard meanwhile.
      setLog((log) => log && broken(log))
      setCaughtUpOn(null)
      return
    }
    const kept = logRef.current?.id === id ? logRef.current : null
    if (!kept) {
      setLog(emptyLog(id, false))
    }
    if (!readable || (kept?.loaded && link === null)) {
      return
    }
    const ending = new AbortController()
    let timer: number | undefined
    // follow makes one read until it succeeds. quiet says nothing of it until
    // it has failed.
    const follow = (read: () => HistoryRead, quiet: boolean, apply: (history: History, asked: HistoryRead) => void) => {
      const since = Date.now()
      let attempts = 0
      let error: string | null = null
      const attempt = () => {
        attempts++
        const asked = read()
        const what = `GET ${historyPath(id, asked)}`
        if (!quiet || error !== null) {
          setHistoryWaiting({ id, what, since, attempts, error })
        }
        getHistory(id, asked, ending.signal).then(
          (history) => {
            if (!ending.signal.aborted) {
              setHistoryWaiting(null)
              apply(history, asked)
            }
          },
          (failure: unknown) => {
            if (ending.signal.aborted) {
              return
            }
            if (quiet && !session && shuttingDown(failure)) {
              // the service has closed: as a dropped stream, the connection is
              // over, so no state read sent on it can mark the page current.
              connection.current++
              setSynced(false)
              setHistoryWaiting(null)
              return
            }
            error = failure instanceof Error ? failure.message : String(failure)
            setHistoryWaiting({ id, what, since, attempts, error })
            timer = window.setTimeout(attempt, Math.min(1000 * 2 ** (attempts - 1), 8000))
          },
        )
      }
      attempt()
    }
    const open = (native: boolean) =>
      follow(
        () => ({ turns: TURNS, native }),
        false,
        (history) => {
          setLog((current) => (current && current.id === id ? opened(current, history) : current))
          setCaughtUpOn({ id, link })
        },
      )
    if (!kept?.loaded) {
      open(false)
    } else {
      follow(
        () => ({ since: (logRef.current ?? kept).through, native: (logRef.current ?? kept).native }),
        true,
        (history, asked) => {
          if (history.through < asked.since!) {
            // the log is shorter than what the page was given of it, so it is
            // another: start again from its newest turns.
            setLog(emptyLog(id, asked.native))
            open(asked.native)
            return
          }
          setLog((current) => (current && current.id === id ? caughtUp(current, history) : current))
          setCaughtUpOn({ id, link })
        },
      )
    }
    return () => {
      ending.abort()
      window.clearTimeout(timer)
      setHistoryWaiting(null)
    }
  }, [selectedConversationId, readable, link, session])

  // the reads the operator asks for in the open conversation end with it, and
  // on central with its link.
  const asking = useRef(new AbortController())
  const [earlierWaiting, setEarlierWaiting] = useState<(Waiting & { id: string }) | null>(null)
  const askingLink = session ? link : null
  useEffect(() => {
    const ending = new AbortController()
    asking.current = ending
    return () => {
      ending.abort()
      setEarlierWaiting(null)
    }
  }, [selectedConversationId, askingLink])

  // Show earlier and Show all: the turns before what is shown, or everything.
  const onEarlier = useCallback(async (all: boolean) => {
    const current = logRef.current
    if (!current || !current.loaded || current.from <= 1) {
      return
    }
    const id = current.id
    const { signal } = asking.current
    const read: HistoryRead = { before: current.from, turns: all ? undefined : TURNS, native: current.native }
    const what = `GET ${historyPath(id, read)}`
    setEarlierWaiting({ id, what, since: Date.now(), attempts: 1, error: null })
    try {
      const history = await getHistory(id, read, signal)
      if (!signal.aborted) {
        setLog((log) => (log && log.id === id && log.from === current.from ? earlier(log, history) : log))
        setEarlierWaiting(null)
      }
    } catch (failure) {
      if (!signal.aborted) {
        setEarlierWaiting((waiting) => waiting && { ...waiting, error: failure instanceof Error ? failure.message : String(failure) })
      }
    }
  }, [])

  // the native events toggle: showing them refetches what is shown with them;
  // hiding them drops them, fetching nothing.
  const onShowNative = useCallback(async (show: boolean) => {
    const current = logRef.current
    if (!current || !current.loaded) {
      return
    }
    const id = current.id
    const { signal } = asking.current
    if (!show) {
      setLog((log) => (log && log.id === id ? withoutNative(log) : log))
      return
    }
    try {
      const read = await getHistory(id, { since: current.from - 1, native: true }, signal)
      if (!signal.aborted) {
        setLog((log) => (log && log.id === id ? withNative(log, read) : log))
      }
    } catch (failure) {
      if (!signal.aborted) {
        setLoadError(failure instanceof Error ? failure.message : String(failure))
      }
    }
  }, [])

  // every connection re-reads confirmed state; the service never replays on
  // its own, so whatever was missed comes from the state and the log.
  const onOpen = useCallback((of?: string) => {
    if (runRef.current !== of) {
      runRef.current = of
      standingsRef.current = new Map()
      setStandings(standingsRef.current)
    }
    connection.current++
    openStreamRef.current = ++streams.current
    setOpenStream(openStreamRef.current)
    setSynced(false)
    void refresh()
    // a service that came back may be another build. a read a later
    // connection overtook is of a service that may be gone.
    const at = connection.current
    getAbout().then(
      (read) => {
        if (connection.current === at) {
          setAbout(read)
        }
      },
      () => undefined,
    )
  }, [refresh])

  const onFrame = useCallback(
    (frame: StreamFrame) => {
      const owner = frame.owner ?? ''
      if (frame.generation !== undefined) {
        if (frame.generation < (standingsRef.current.get(owner)?.generation ?? 0)) {
          return
        }
        hear(owner, frame.generation, false, Date.now())
      }
      // nothing streams on a machine that is only last known, and what would
      // start it again counts once it is live.
      const live = !session || standingsRef.current.get(owner)?.lost === null
      const held = streaming.current.get(owner)
      if (held && live && frame.conversation_id && (frame.event?.kind === 'turn_end' || (frame.event?.kind === 'user' && frame.event.origin === 'managed'))) {
        held.add(frame.conversation_id)
      }
      if (frame.state_changed) {
        void refresh()
      }
      // only the last word of the stream this page asked on confirms its
      // shutdown: a later stream's is from whatever service answers now.
      const asked = attemptRef.current
      if (frame.shutdown_finished && asked && !asked.heard && asked.stream !== null && asked.stream === openStreamRef.current) {
        setShutdown({ ...asked, heard: true })
      }
      if (!frame.conversation_id || frame.conversation_id !== selectedRef.current) {
        return
      }
      const id = frame.conversation_id
      if (frame.event) {
        const event = frame.event
        setLog((current) => (current && current.id === id ? received(current, event) : current))
      } else if (frame.delta && live && (!held || held.has(id))) {
        const delta = frame.delta
        setLog((current) => (current && current.id === id ? streamed(current, delta) : current))
      }
    },
    [session, refresh, hear, setShutdown],
  )

  const onClose = useCallback(() => {
    connection.current++
    if (openStreamRef.current !== null) {
      for (const owner of session ? standingsRef.current.keys() : ['']) {
        broke(owner)
      }
    }
    openStreamRef.current = null
    setOpenStream(null)
    setSynced(false)
  }, [session, broke])
  const { state: streamState, waiting: streamWaiting } = useStream(onOpen, onFrame, onClose, session)
  const stale = streamState !== 'connected' || !synced

  // a state read that fails while the stream is up is tried again, with
  // backoff, until one succeeds: nothing else would ask again until the
  // service announced a change, and a page that has never loaded would wait
  // on that forever.
  const [retryIn, setRetryIn] = useState(0)
  useEffect(() => {
    if (streamState !== 'connected' || synced || loadError === null) {
      return
    }
    const delay = Math.min(1000 * 2 ** retryIn, 8000)
    const timer = window.setTimeout(() => {
      void refresh().then((ok) => setRetryIn((n) => (ok ? 0 : n + 1)))
    }, delay)
    return () => window.clearTimeout(timer)
  }, [streamState, synced, loadError, retryIn, refresh])

  // what the page knows: nothing yet (connecting; unreachable once the stream
  // or a read has reached nothing; unreadable once the service answered a read
  // with an error), the service's current state, or only the last state it
  // read (stale). an empty mega is shown only when a successful read
  // returned one.
  let knowledge: Knowledge
  if (state === null) {
    if (streamState === 'disconnected') {
      knowledge = 'unreachable'
    } else if (loadError !== null) {
      knowledge = answered ? 'unreadable' : 'unreachable'
    } else {
      knowledge = 'connecting'
    }
  } else {
    knowledge = stale ? 'stale' : 'current'
  }
  let staleRetry: string | null = null
  if (knowledge === 'stale') {
    let retryKnowledge: Knowledge = 'stale'
    if (streamState === 'disconnected' && (streamWaiting?.attempts ?? 0) > 1) {
      retryKnowledge = 'unreachable'
    } else if (streamState === 'connected' && stateWaiting && stateWaiting.error !== null) {
      retryKnowledge = 'unreadable'
    }
    staleRetry = connectionLabel(retryKnowledge, streamState)
  }
  // elapsed labels stand still while the page shows only last-known state.
  useEffect(() => freezeClock(stale), [stale])

  // the shutdown gate. while armed, new work waits; at idle the page says so
  // in its title and with a notification, once, so nobody has to watch.
  const gate = state?.shutdown
  // the banner and the controls it holds back say one phase, from the same
  // evidence.
  const phase = shutdown && shutDownAt ? shutdownPhase(shutdown.heard, shutdown.stream !== null && shutdown.stream === openStream, streamState === 'connected', stale) : null
  const heldBy = phase ? shutdownReasons[phase] : gate?.armed ? pendingReason : null
  const gateAction = async (action: () => Promise<void>, asking = false): Promise<boolean> => {
    if (asking) {
      askToNotify()
    }
    setGateError(null)
    setGateBusy(true)
    try {
      await action()
      return true
    } catch (failure) {
      setGateError(failure instanceof Error ? failure.message : String(failure))
      return false
    } finally {
      setGateBusy(false)
    }
  }
  // ready only on a current read: a page that has lost the service knows only
  // what it last read, and says so instead.
  const ready = !!gate?.armed && gate.idle && shutDownAt === null && !stale
  const wasReady = useRef<boolean | null>(null)
  // the tab: the needs-you mark and count while anything waits on the
  // operator, live only: everything waiting in this mega while the tab's
  // workspace shows activity outside it, else what waits in the workspace
  // alone. the shutdown gate's title wins while it applies. the title leads
  // with a named workspace's name.
  const waitingCount = view.workspace && !view.workspace.show_outside ? view.waiting.length : (state?.needs_you.length ?? 0)
  const lead = view.id === null ? '' : view.name
  useEffect(() => {
    showTab(tabState(waitingCount, ready, stale || state === null, about?.name, lead))
  }, [waitingCount, ready, stale, state, about?.name, lead])
  useEffect(() => {
    if (state === null) {
      return
    }
    // a page that opens on an idle gate is already showing it; only the
    // change to idle is announced.
    if (wasReady.current === false && ready && 'Notification' in window && Notification.permission === 'granted') {
      try {
        // titled with the mega's name, as the tab is, to say which one is idle.
        new Notification(about?.name ? `${productName} · ${about.name}` : productName, { body: 'Every agent is idle. Shut down from the banner when you are ready.', tag: 'mega-shutdown' })
      } catch {
        // a browser that refuses notifications still has the title and banner.
      }
    }
    wasReady.current = ready
  }, [ready, state, about?.name])

  // what the tab's workspace holds: its projects, with their stars there,
  // and their conversations. the side panel and the rail show the projects that
  // are not suspended, and their active conversations; a suspended project is
  // found by Search and shown on its page, as an archived conversation is.
  const projects = view.projects
  const inView = useMemo(() => new Set(projects.map((p) => p.id)), [projects])
  const shows = useCallback((projectId: string) => inView.has(projectId), [inView])
  const conversations = (state?.conversations ?? []).filter((c) => inView.has(c.project_id))
  const active = conversations.filter((c) => !c.archived_at)
  const listedProjects = projects.filter((p) => !isSuspended(p))
  const listedIds = new Set(listedProjects.map((p) => p.id))
  const listedConversations = active.filter((c) => listedIds.has(c.project_id))
  // the types the filter offers: the config's, once the state is read, or on
  // central every machine's.
  const machines = session ? (state?.environments ?? []) : []
  const unreported = machines.filter((m) => !m.reported_at).map((m) => m.name)

  // on central's page each machine has its own gate, shown and acted on from
  // Environments. a shutdown this tab asked of central stands apart from what
  // the tab hears of the machine since: only central's answer says what came
  // of it, and an offline report that comes first changes nothing.
  const [stops, setStops] = useState<ReadonlyMap<string, MachineStop>>(new Map())
  const stopMachine = useCallback(
    async (id: string, name: string, armedAt: string, view: View) => {
      const asked: MachineStop = { at: new Date(), run: runRef.current, generation: standingsRef.current.get(id)?.generation ?? 0, outcome: 'asking' }
      // only this press's own record is changed by its answer.
      const settle = (stop: MachineStop | null) =>
        setStops((was) => {
          if (was.get(id) !== asked) {
            return was
          }
          const next = new Map(was)
          if (stop) {
            next.set(id, stop)
          } else {
            next.delete(id)
          }
          return next
        })
      setStops((was) => new Map(was).set(id, asked))
      try {
        await shutDownOn(id, armedAt, view)
        settle({ ...asked, outcome: 'confirmed' })
      } catch (failure) {
        // central says why a shutdown's outcome is not known; a reply lost
        // on its way to the page is the page's to say.
        const lost = unanswered(name, failure)
        if (lost !== null) {
          const why = failure instanceof ApiError && failure.code === 'outcome_unknown' ? `${asSentence(failure.message)}.` : `Whether it happened is not known: ${lost}.`
          // only a read sent after the answer, and applied, says whether the
          // machine is still there.
          settle({ ...asked, outcome: 'unknown', why, after: refreshing.current.sent })
          void refresh()
          return
        }
        // refused: nothing was done, and the gate is read again.
        settle(null)
        void refresh()
        throw failure
      }
    },
    [refresh],
  )
  // a shutdown answered stands until its machine is live again, which for
  // one confirmed is at a later generation or under a later run of central,
  // which numbers its generations afresh, or until the machine is gone from
  // central. one not known goes once a read sent after the answer, and
  // applied, has the machine live, as it stays where the answer was lost
  // before central sent it on; a read that fails leaves it, and any later
  // one can still clear it. each is weighed as it is answered too, since the machine
  // may be back before the answer reaches the tab.
  useEffect(() => {
    setStops((was) => {
      const kept = new Map(
        [...was].filter(([id, stop]) => {
          const standing = standings.get(id)
          const enrolled = read?.environments?.some((e) => e.id === id) ?? true
          const back = standing?.lost === null && (stop.outcome === 'unknown' ? applied.current > (stop.after ?? Infinity) : read?.run !== stop.run || standing.generation > stop.generation)
          return enrolled && (stop.outcome === 'asking' || !back)
        }),
      )
      return kept.size === was.size ? was : kept
    })
  }, [standings, read, stops])
  // heldOn is why new work waits on a machine of central's: its gate, while
  // it is live to say so, or a shutdown this tab asked of it.
  const heldOn = (owner: string | undefined): string | null => {
    const machine = machines.find((m) => m.id === owner)
    return machine ? machineHold(machine.name, owners(machine.id).live ? machine.shutdown : undefined, stops.get(machine.id)) : null
  }
  // launchHeld is why a new conversation in a project waits, or null: the
  // project page's New conversation and the rail's say the same.
  const launchHeld = (project: Project): string | null =>
    heldBy ?? heldOn(project.owner) ?? owners(project.owner).waits ?? missingReason(project) ?? environmentReason(project)
  // a machine whose gate turns idle while the tab watches is announced once
  // for each arming, by name; one already idle when the tab opens is not.
  // an arming is told by its armed_at, and the last announced is kept for
  // each machine through any gap, such as this tab's own shutdown of it, so
  // the same arming back is not announced again, and one cancelled and
  // armed again between two reads is.
  // only a current read can say a gate is idle: while the page shows last
  // known, nothing is announced or marked announced.
  const readyOn = stale
    ? null
    : JSON.stringify(machines.filter((m) => m.shutdown?.armed && m.shutdown.idle && owners(m.id).live && !stops.has(m.id)).map((m) => [m.id, m.shutdown?.armed_at ?? '', m.name]))
  const announcedOn = useRef<Map<string, string> | null>(null)
  useEffect(() => {
    if (!session || read === null || readyOn === null) {
      return
    }
    const now = JSON.parse(readyOn) as [string, string, string][]
    const seeding = announcedOn.current === null
    const announced = (announcedOn.current ??= new Map())
    for (const [id, arming, name] of now) {
      if (announced.get(id) === arming) {
        continue
      }
      announced.set(id, arming)
      if (!seeding && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification(`${productName} · ${name}`, { body: `Every agent on ${name} is idle. Shut it down from Environments when you are ready.`, tag: `mega-shutdown-${id}` })
        } catch {
          // a browser that refuses notifications still has the page.
        }
      }
    }
  }, [session, read, readyOn])
  const offeredTypes = session ? [...new Set(machines.flatMap((m) => m.types))] : (state?.types ?? defaultTypes)

  // next-waiting walks the needs-you list as the side panel shows it, the
  // tab's workspace's alone, from the selected conversation; it only moves
  // the selection, so a reply in progress keeps its place. ctrl+/ works
  // anywhere but in a dialog, opening nothing behind one; the key is taken
  // either way.
  const shownWaitingRef = useRef(() => view.waiting)
  useEffect(() => {
    shownWaitingRef.current = () => view.waiting
  })
  // the rail's count opens the next by the same function, so the two cannot
  // differ.
  const openNextWaiting = useCallback(() => {
    const list = shownWaitingRef.current()
    if (list.length === 0 || dialogOpen()) {
      return
    }
    const at = list.indexOf(selectedRef.current ?? '')
    select({ kind: 'conversation', id: list[(at + 1) % list.length] })
  }, [])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isNextWaiting(event)) {
        return
      }
      event.preventDefault()
      openNextWaiting()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openNextWaiting])

  // Search, from its button or ctrl+shift+space, by physical key so it holds
  // across layouts: a fresh one in the tab's workspace, or, with one open, the
  // cursor back in its field with what it holds selected. it does nothing
  // behind a dialog, where the key is taken all the same, nor in a workspace
  // that is not there to search. a key that is part of composing text is the
  // input method's.
  const searchField = useRef<HTMLInputElement>(null)
  const searchable = !view.unavailable
  const openSearch = useCallback(() => {
    if (dialogOpen() || !searchable) {
      return
    }
    if (searchField.current) {
      searchField.current.focus()
      searchField.current.select()
    } else {
      select({ kind: 'search', id: '' })
    }
  }, [searchable])
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!isSearchKey(event) || event.isComposing) {
        return
      }
      event.preventDefault()
      openSearch()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openSearch])

  // opening a conversation acknowledges what is on screen: once its history is
  // loaded and current, the reading position moves to its last event. this
  // never touches a pending request, which stays until it is answered.
  // nothing is on screen while the tab is hidden, while a modal dialog
  // covers the conversation, or while its view is scrolled up from the
  // newest output, "Newer activity below" showing: then the read is held,
  // and posted once the last dialog closes and the view is back at the
  // newest output, if the conversation is still open, loaded and current and
  // the tab visible. covered is the page's one test for a dialog (modal.ts),
  // so a dialog added later holds the read without being named here;
  // following is the view's own reckoning (latest.ts), which opening a
  // conversation starts at the newest output. a read that fails is tried
  // again at the next state read, or after a wait that grows from two
  // seconds to thirty, never in a tight loop, and only while all of that
  // still holds. on central a read whose answer is lost is not sent again,
  // nor any refused: only a newer reading position or newly shown output
  // decides afresh. it carries the view of the conversation's machine, and
  // waits while that machine is out of reach.
  const [visible, setVisible] = useState(() => document.visibilityState === 'visible')
  useEffect(() => {
    const onVisibility = () => setVisible(document.visibilityState === 'visible')
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])
  const covered = useDialogOpen()
  const popped = usePopOutOpen()
  const [followed, setFollowed] = useState<{ id: string; following: boolean } | null>(null)
  const following = followed !== null && followed.id === selectedConversationId && followed.following
  const [readAgain, setReadAgain] = useState(0)
  const readFailures = useRef(0)
  const readTimer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(readTimer.current), [])
  const posted = useRef<{ id: string; seq: number } | null>(null)
  const openConversation = conversations.find((c) => c.id === selectedConversationId)
  const openReadSeq = openConversation?.read_seq ?? 0
  // what counts as on screen is the newest event the page has been given in one
  // unbroken run since its opening read: native events it was not sent, or
  // dropped, count as given, and history before the loaded tail does not
  // matter. a live event that arrived while the tail was still loading proves
  // nothing about the events before it.
  const loggedSeq = log && log.id === selectedConversationId && log.loaded ? log.through : 0
  const readView = selectedOwner.view
  const readLive = selectedOwner.live
  useEffect(() => {
    const id = selectedConversationId
    if (!readLive) {
      return
    }
    // covered is the render's view; a dialog a child opened in this same
    // commit has called showModal before this effect runs, so the page is
    // asked again at the moment of posting. a pop-out holds the read as a
    // dialog does, and the same way.
    if (!id || !visible || covered || dialogOpen() || popped || popOutOpen() || !following || stale || loggedSeq <= openReadSeq) {
      return
    }
    // and the address is asked too: a row in a pop-out that opens another
    // conversation closes the pop-out and sets the hash in one press, and the
    // page hears the hash only later, so for a moment the conversation left
    // would look open, uncovered, to a read never seen.
    const addressed = parseHash()
    if (addressed?.kind !== 'conversation' || addressed.id !== id) {
      return
    }
    if (posted.current && posted.current.id === id && posted.current.seq >= loggedSeq) {
      return
    }
    posted.current = { id, seq: loggedSeq }
    readConversation(id, loggedSeq, readView).then(
      () => {
        readFailures.current = 0
      },
      () => {
        if (session) {
          return
        }
        posted.current = null
        const wait = Math.min(2000 * 2 ** readFailures.current, 30000)
        readFailures.current++
        window.clearTimeout(readTimer.current)
        readTimer.current = window.setTimeout(() => setReadAgain((n) => n + 1), wait)
      },
    )
  }, [selectedConversationId, loggedSeq, openReadSeq, visible, covered, popped, following, stale, state, readAgain, readView, readLive, session])
  // a selected conversation removed from mega, here or from another browser,
  // hands the selection to its project. the project is taken from the last
  // state that listed the conversation.
  // one the state does not list is not removed while its machine is out of
  // reach, or, never seen here, while any machine it could be on is: away is
  // those machines, and the page waits for them.
  const target = addressed.selection?.kind === 'conversation' || addressed.selection?.kind === 'project' || addressed.selection?.kind === 'ranger' ? addressed.selection : null
  const listed = target && projectAt(state, target)
  const [last, setLast] = useState<{ id: string; project: string; owner?: string } | null>(null)
  if (target && listed && last?.id !== target.id) {
    setLast({ id: target.id, project: listed.id, owner: listed.owner })
  }
  const lastHere = last !== null && last.id === target?.id ? last : null
  const away = target && state && !listed ? machines.filter((m) => !owners(m.id).live && (!lastHere || m.id === lastHere.owner)).map((m) => owners(m.id)) : []
  const removedFrom = target?.kind === 'conversation' && state && !listed && away.length === 0 ? (lastHere?.project ?? null) : null
  const projectRemains = removedFrom !== null && !!state?.projects.some((p) => p.id === removedFrom)
  useEffect(() => {
    if (projectRemains && removedFrom) {
      select({ kind: 'project', id: removedFrom })
    }
  }, [projectRemains, removedFrom])

  // a switch in the switcher reopens the destination's last conversation in
  // the tab while it is still active there, in a project that is not
  // suspended, and otherwise clears the main column; nothing carries over from
  // the workspace left, and a reopened conversation keeps its draft and is read
  // as any open one is. manage opens the tab's workspace's own page.
  const onSwitch = (id: string | null) => switchWorkspace(id, restoring(state, id, lastConversation.get(id)))
  const onManage = () => select({ kind: 'workspace', id: '' })
  // whether the workspace switcher is open, on the panel or the rail: here,
  // so that the unavailable view's button can open it too.
  const [switcherOpen, setSwitcherOpen] = useState(false)
  const selectedProject = selection?.kind === 'project' ? projects.find((p) => p.id === selection.id) : undefined
  // the project the launch dialog starts a conversation in.
  const launchProject = launching ? projects.find((p) => p.id === launching) : undefined
  const selectedConversation = selectedConversationId
    ? conversations.find((c) => c.id === selectedConversationId)
    : undefined
  const conversationProject = selectedConversation
    ? projects.find((p) => p.id === selectedConversation.project_id)
    : undefined

  // the workspace's last conversation is the one it last showed: an address
  // it hides, a project's page and its own pages leave it as it was.
  const shownConversationId = selectedConversation && conversationProject ? selectedConversation.id : null
  useEffect(() => {
    if (shownConversationId) {
      lastConversation.set(view.id, shownConversationId)
    }
  }, [view.id, shownConversationId])

  // the projects whose Ranger this tab has opened, each kept mounted in the
  // main pane while it shows something else, and the one shown. a pane goes
  // once its project is gone from the state or suspended, edits and all, or
  // its machine stops offering Ranger; one loaded from a Ranger this tab has
  // since restarted goes too, or is mounted afresh if it is the one shown
  // (rangers.ts).
  const rangerProject = selection?.kind === 'ranger' ? projects.find((p) => p.id === selection.id) : undefined
  const rangerShown = rangerProject?.ranger_project ? rangerProject.id : null
  const replacements = useSyncExternalStore(rangerReplacements.subscribe, rangerReplacements.get)
  const [rangers, setRangers] = useState<{ id: string; epoch: number }[]>([])
  if (state !== null) {
    const epochOf = (project: Project) => replacements.get(project.owner ?? '') ?? 0
    const kept: { id: string; epoch: number }[] = []
    for (const pane of rangers) {
      const project = state.projects.find((p) => p.id === pane.id)
      if (project?.ranger_project && !isSuspended(project) && (pane.epoch === epochOf(project) || pane.id === rangerShown)) {
        kept.push({ id: pane.id, epoch: epochOf(project) })
      }
    }
    if (rangerProject && rangerShown && !kept.some((pane) => pane.id === rangerShown)) {
      kept.push({ id: rangerShown, epoch: epochOf(rangerProject) })
    }
    if (kept.length !== rangers.length || kept.some((pane, i) => pane.id !== rangers[i].id || pane.epoch !== rangers[i].epoch)) {
      setRangers(kept)
    }
  }

  const endedHere = centralEnded !== null && centralEnded.run === state?.run ? centralEnded.said : null
  let main
  if (rangerShown) {
    main = null
  } else if (rangerProject) {
    const owner = owners(rangerProject.owner)
    main = (
      <section className="workspace-empty" role="status">
        <h1>Ranger is not enabled</h1>
        <p className="muted">
          {owner.name ? `${owner.name} does not run Ranger` : 'This mega does not run Ranger'}, so <a href={`#/p/${encodeURIComponent(rangerProject.id)}`}>{rangerProject.name}</a> has no roadmap view here.
          {owner.name ? ' It is enabled in each machine’s own config.' : ' Set ranger.enabled in its config and restart it.'}
        </p>
      </section>
    )
  } else if (selectedConversation && conversationProject) {
    const { live, waits, types } = selectedOwner
    // until what the page missed is read, it is still catching up.
    const behind = session !== undefined && !!log?.loaded && !(caughtUpOn?.id === selectedConversation.id && caughtUpOn.link === link)
    main = (
      <Owned owner={selectedOwner}>
        <ConversationView
          key={selectedConversation.id}
          conversation={selectedConversation}
          project={conversationProject}
          owner={selectedOwner}
          waits={live && behind ? `Catching up with ${selectedOwner.name}.` : waits}
          readable={readable}
          types={types}
          held={heldContexts(active, selectedConversation.project_id)}
          log={log && log.id === selectedConversation.id ? log : null}
          loading={historyWaiting && historyWaiting.id === selectedConversation.id ? historyWaiting : null}
          loadingEarlier={earlierWaiting && earlierWaiting.id === selectedConversation.id ? earlierWaiting : null}
          onEarlier={(all) => void onEarlier(all)}
          onShowNative={(show) => void onShowNative(show)}
          stale={stale || !live}
          behind={behind}
          onRemoved={() => select({ kind: 'project', id: selectedConversation.project_id })}
          heldBy={heldBy ?? heldOn(conversationProject.owner) ?? missingReason(conversationProject) ?? environmentReason(conversationProject)}
          onFollowing={(now) => setFollowed({ id: selectedConversation.id, following: now })}
          visit={addressed.visit}
        />
      </Owned>
    )
  } else if (selectedProject) {
    const owner = owners(selectedProject.owner)
    main = (
      <Owned owner={owner}>
        <ProjectDetail
          key={selectedProject.id}
          project={selectedProject}
          owner={owner}
          workspace={view.workspace}
          workspaces={state?.workspaces ?? []}
          conversations={conversations.filter((c) => c.project_id === selectedProject.id)}
          stale={stale || !owner.live}
          onLaunch={() => setLaunching(selectedProject.id)}
          onAdopt={() => setAdopting(selectedProject.id)}
          heldBy={launchHeld(selectedProject)}
          claudeCannotRun={claudeCannotRun(selectedProject, owner.harnesses)}
          stopping={phase ? shutdownReasons[phase] : machineHold(owner.name ?? '', undefined, stops.get(selectedProject.owner ?? ''))}
          refresh={refresh}
        />
      </Owned>
    )
  } else if (state === null) {
    main = <Unknown knowledge={knowledge} error={loadError} waiting={[streamWaiting, stateWaiting]} />
  } else if (target && away.length > 0) {
    main = <Away kind={target.kind === 'conversation' ? 'conversation' : 'project'} away={away} known={lastHere !== null} />
  } else if (selection?.kind === 'search') {
    main = <SearchPage view={view} everyProject={state.projects} unreported={unreported} field={searchField} />
  } else if (selection?.kind === 'workspace') {
    main = <ManageWorkspace key={view.id ?? ''} state={state} view={view} onDeleted={() => switchWorkspace(null, null)} />
  } else if (selection?.kind === 'new-workspace') {
    main = (
      <NewWorkspace
        onCreated={(created) =>
          // the new workspace is opened only once a read holds it, so its
          // address never shows it unavailable. a refresh asked while one is
          // in flight resolves with the follow-up it queues, which starts
          // after the create was confirmed, so a success has read it.
          refresh().then((read) => {
            if (read) {
              switchWorkspace(created.id, { kind: 'workspace', id: '' })
            }
            return read !== null
          })
        }
        onCancel={() => switchWorkspace(view.id, null)}
      />
    )
  } else if (session && (selection?.kind === 'environments' || state.projects.length === 0)) {
    main = (
      <Environments
        id={selection?.kind === 'environments' ? selection.id : ''}
        state={state}
        owners={owners}
        stale={stale}
        link={streamState}
        visible={visible}
        view={view}
        shows={shows}
        stops={stops}
        onShutDown={stopMachine}
        ended={endedHere}
        onShutDownCentral={(said) => setCentralEnded({ run: state.run, said })}
        onEnded={session.onEnded}
      />
    )
  } else if (view.unavailable) {
    main = <Unavailable onChoose={() => setSwitcherOpen(true)} />
  } else if (state.projects.length === 0) {
    main = <FirstRun status={state.harnesses} />
  } else if (projects.length === 0) {
    main = <EmptyWorkspace name={view.name} onManage={onManage} />
  } else if (listedProjects.length === 0) {
    main = <NoActiveProjects view={view} unreported={unreported} />
  } else {
    main = <p className="placeholder">Select a project or a conversation.</p>
  }

  return (
    <PageFrame stale={stale} retry={staleRetry}>
      <Owners value={owners}>
        <SidePanel
          view={view}
          workspaces={state?.workspaces ?? []}
          needs={needing(state)}
          onSwitch={onSwitch}
          onManage={onManage}
          onNew={() => select({ kind: 'new-workspace', id: '' })}
          switcherOpen={switcherOpen}
          onSwitcherOpen={setSwitcherOpen}
          projects={listedProjects}
          conversations={listedConversations}
          needsYou={view.waiting}
          shows={shows}
          selection={selection}
          restored={addressed.restored}
          streamState={streamState}
          stale={stale}
          loaded={state !== null}
          knowledge={knowledge}
          waiting={[streamWaiting, stateWaiting].filter((wait) => wait !== null)}
          onRegister={() => {
            // an unavailable workspace offers no Register: a project registered
            // there would silently join all projects alone.
            if (!view.unavailable) {
              setRegistering(true)
            }
          }}
          onNextWaiting={openNextWaiting}
          onSearch={openSearch}
          launchHeld={launchHeld}
          onLaunch={setLaunching}
          gate={gate}
          shutDownAt={shutDownAt}
          shutDownHeard={shutDownHeard}
          gateBusy={gateBusy}
          onArm={() => void gateAction(armShutdown, true)}
          onCancelShutdown={() => void gateAction(cancelShutdown)}
          about={about}
          newer={isNewer(serviceBuild)}
          harnesses={state?.harnesses}
          types={offeredTypes}
          unreported={unreported}
          noneLive={session !== undefined && !machines.some((m) => owners(m.id).live)}
        />
        {/* the main column takes focus, never by Tab, so that Escape from the
            reply box hands the keys to the history and they scroll it. */}
        <main className={rangerShown ? 'main ranger-main' : 'main'} tabIndex={-1}>
          <ShutdownBanner
            gate={gate}
            shutDownAt={shutDownAt}
            phase={phase}
            stale={stale}
            busy={gateBusy}
            error={gateError}
            shows={shows}
            onShutDown={() => {
              // observed from the press: the stream's last word can reach the
              // page before the service's answer does. a refusal discards the
              // attempt, and an answer to one a read has since cleared, or a
              // later press replaced, changes nothing.
              const id = ++attempts.current
              setShutdown({ id, stream: openStreamRef.current, gate: gate?.armed_at, at: null, heard: false })
              void gateAction(shutDown).then((ok) => {
                const asked = attemptRef.current
                if (asked?.id === id) {
                  setShutdown(ok ? { ...asked, at: new Date() } : null)
                }
              })
            }}
            onCancel={() => void gateAction(cancelShutdown)}
          />
          {loadError && state !== null && shutDownAt === null && endedHere === null && <p className="error main-error">{session ? "central's" : "mega's"} state could not be read: {loadError}</p>}
          {main}
          {rangers.map(({ id, epoch }) => {
            const project = state?.projects.find((p) => p.id === id)
            const owner = owners(project?.owner)
            return (
              project && (
                <Owned key={`${id} ${epoch}`} owner={owner}>
                  <RangerPane project={project} owner={owner} shown={id === rangerShown} />
                </Owned>
              )
            )
          })}
        </main>
        {registering && (
          <RegisterProjectDialog
            workspace={view.workspace}
            machines={machines}
            refresh={refresh}
            onClose={() => setRegistering(false)}
            onSelect={(id) => select({ kind: 'project', id })}
          />
        )}
        {adopting && (
          <Owned owner={owners(projects.find((p) => p.id === adopting)?.owner)}>
            <AdoptDialog
              projectId={adopting}
              suspended={isSuspended(projects.find((p) => p.id === adopting))}
              onClose={() => setAdopting(null)}
              onAdopted={(conversation) => {
                setAdopting(null)
                select({ kind: 'conversation', id: conversation.id })
              }}
            />
          </Owned>
        )}
        {launching && (
          <Owned owner={owners(launchProject?.owner)}>
            <LaunchDialog
              projectId={launching}
              project={launchProject?.name}
              owner={owners(launchProject?.owner)}
              suspended={isSuspended(launchProject)}
              preferred={launchProject?.mcp_profile}
              unavailable={Object.fromEntries((launchProject?.environment?.missing ?? []).map((m) => [m.harness, m.reason]))}
              types={session ? owners(launchProject?.owner).types : offeredTypes}
              held={heldContexts(active, launching)}
              onClose={() => setLaunching(null)}
              onLaunched={(conversation) => {
                setLaunching(null)
                select({ kind: 'conversation', id: conversation.id })
              }}
            />
          </Owned>
        )}
      </Owners>
    </PageFrame>
  )
}

// projectAt is the project a selection is, or is in, while the state lists it.
function projectAt(state: State | null, { kind, id }: Selection): Project | undefined {
  const project = kind === 'conversation' ? state?.conversations.find((c) => c.id === id)?.project_id : id
  return state?.projects.find((p) => p.id === project)
}

// ownerOfConversation is the machine a conversation's project is on.
const ownerOfConversation = (state: State | null, id: string | null) => (id === null ? undefined : projectAt(state, { kind: 'conversation', id })?.owner)

// the next-waiting shortcut: ctrl+/, by physical key so it holds across
// layouts, from anywhere, the reply box included. it needs ctrl, so it never
// takes a keystroke that would type.
function isNextWaiting(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.code === 'Slash'
}

// the search shortcut: ctrl+shift+space, by physical key. a browser resisting
// fingerprinting, as LibreWolf ships, hides the shift on a space and tells the
// page ctrl+space, the reply box's key (probes/search). the button is there.
function isSearchKey(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.shiftKey && !event.altKey && !event.metaKey && event.code === 'Space'
}

// Unknown is the main column before the page has read mega's state once: it
// says the page is connecting, that the service is unreachable, or that the
// service answered but could not read its state, and that it is still
// trying, and where. it never says there is nothing. below that it lists what
// it is waiting for: the stream and the state read, each with how long,
// how many attempts and the last error.
function Unknown({ knowledge, error, waiting }: { knowledge: Knowledge; error: string | null; waiting: (Waiting | null)[] }) {
  const waits = <WaitingList waiting={waiting} />
  if (knowledge === 'unreadable') {
    return (
      <section className="unknown unknown-unreadable" role="status">
        <h1>The service could not read its state</h1>
        <p>
          {`The service at ${serviceAddress()} answered, but could not read its state. mega keeps trying, and your projects and conversations appear as soon as a read succeeds.`}
        </p>
        {error && <p className="muted">Error: {error}</p>}
        {waits}
      </section>
    )
  }
  const unreachable = knowledge === 'unreachable'
  return (
    <section className={`unknown unknown-${knowledge}`} role="status">
      <h1>{unreachable ? 'The service is unreachable' : 'Connecting'}</h1>
      <p>
        {unreachable
          ? `mega cannot reach the service at ${serviceAddress()}. It keeps trying, and your projects and conversations appear as soon as it answers.`
          : `Reaching the service at ${serviceAddress()} to read your projects and conversations.`}
      </p>
      {unreachable && error && <p className="muted">Last error: {error}</p>}
      {waits}
    </section>
  )
}

// WaitingList names what the page is waiting for, one line each, on a clock
// that keeps time while the page is stale.
function WaitingList({ waiting }: { waiting: (Waiting | null)[] }) {
  const now = useWallNow()
  const waits = waiting.filter((wait): wait is Waiting => wait !== null)
  if (waits.length === 0) {
    return null
  }
  return (
    <ul className="waiting-list" aria-label="Waiting for">
      {waits.map((wait) => (
        <li key={wait.what}>{waitingLabel(wait, now)}</li>
      ))}
    </ul>
  )
}

// ShutdownAttempt is a shutdown this page asked for: which press it was; the
// stream open when the operator pressed Shut down, whose last word alone can confirm it; the
// armed_at of the gate it was asked under; when the service accepted it, null
// while the request is out; and whether that stream's last word said it
// finished, which outlasts the stream.
interface ShutdownAttempt {
  id: number
  stream: number | null
  gate: string | undefined
  at: Date | null
  heard: boolean
}
