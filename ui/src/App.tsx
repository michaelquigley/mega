import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { setZone } from './zone'
import { ApiError, armShutdown, cancelShutdown, getAbout, getHistory, getWorkspace, historyPath, readConversation, shutDown, shuttingDown, type HistoryRead } from './api'
import { isNewer } from './build'
import { freezeClock, useWallNow } from './clock'
import { parseHash, select, type Selection } from './selection'
import { connectionLabel, serviceAddress, useStream, type Knowledge } from './stream'
import { caughtUp, earlier, emptyLog, opened, received, withNative, withoutNative, type ConversationLog } from './log'
import type { About, StreamFrame, Workspace } from './types'
import { AdoptDialog } from './components/AdoptDialog'
import { ConversationView } from './components/ConversationView'
import { LaunchDialog } from './components/LaunchDialog'
import { FirstRun } from './components/FirstRun'
import { ProjectDetail } from './components/ProjectDetail'
import { RegisterProjectDialog } from './components/RegisterProjectDialog'
import { SidePanel } from './components/SidePanel'
import { WorkspacePage } from './components/WorkspacePage'
import { ShutdownBanner } from './components/Gate'
import { pendingReason, shutdownPhase, shutdownReasons } from './gate'
import { claudeCannotRun, environmentReason, missingReason } from './checkout'
import { showTab, tabState } from './favicon'
import { productName } from './brand'
import { waitingLabel, type Waiting } from './waiting'
import { dialogOpen, popOutOpen, useDialogOpen, usePopOutOpen } from './modal'
import { defaultTypes, heldContexts } from './naming'
import { heldTags, narrowing, tags, waitingShown } from './tags'

// how many turns a conversation opens with, and how many more Show earlier adds.
const TURNS = 10

export function App() {
  const [workspace, setWorkspace] = useState<Workspace | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  // answered: the last failed workspace read was answered by the service with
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
  const [selection, setSelection] = useState<Selection | null>(parseHash)
  const [registering, setRegistering] = useState(false)
  const [launching, setLaunching] = useState<string | null>(null)
  const [adopting, setAdopting] = useState<string | null>(null)
  const [log, setLog] = useState<ConversationLog | null>(null)
  // what the service says of its build, read on each connection, and the
  // identity of the interface it serves, from every workspace read.
  const [about, setAbout] = useState<About | null>(null)
  const [serviceBuild, setServiceBuild] = useState('')

  const selectedConversationId = selection?.kind === 'conversation' ? selection.id : null
  const selectedRef = useRef(selectedConversationId)
  const logRef = useRef(log)
  useEffect(() => {
    selectedRef.current = selectedConversationId
    logRef.current = log
  })

  useEffect(() => {
    const onHash = () => setSelection(parseHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  // synced is true once the workspace has been re-read on the current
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

  // refreshes are numbered and coalesced: at most one workspace fetch is in
  // flight, changes announced meanwhile get one follow-up fetch, and only the
  // newest response sent is applied. an older response can never land after a
  // newer one and bring back a request the service no longer lists as pending.
  const refreshing = useRef<{ current: Promise<boolean> | null; again: boolean; sent: number }>({
    current: null,
    again: false,
    sent: 0,
  })

  // what the workspace read is waiting on, while the page has no workspace or
  // a read has failed: when the run of attempts began, how many, the last error.
  const workspaceWait = useRef<{ since: number; attempts: number; error: string | null } | null>(null)
  const haveWorkspace = useRef(false)
  const [workspaceWaiting, setWorkspaceWaiting] = useState<Waiting | null>(null)

  const refresh = useCallback((): Promise<boolean> => {
    const state = refreshing.current
    if (state.current) {
      state.again = true
      return state.current
    }
    const run = async () => {
      let ok = false
      do {
        state.again = false
        const number = ++state.sent
        const sentOn = connection.current
        const wait = (workspaceWait.current ??= { since: Date.now(), attempts: 0, error: null })
        wait.attempts++
        if (wait.attempts > 1 || !haveWorkspace.current) {
          setWorkspaceWaiting({ what: 'GET /api/workspace', since: wait.since, attempts: wait.attempts, error: wait.error })
        }
        try {
          const { workspace: fetched, build } = await getWorkspace()
          if (number === state.sent) {
            setServiceBuild(build)
            workspaceWait.current = null
            haveWorkspace.current = true
            setWorkspaceWaiting(null)
            setZone(fetched.time_zone)
            setWorkspace(fetched)
            setLoadError(null)
            const asked = attemptRef.current
            if (asked && fetched.shutdown && (!fetched.shutdown.armed || fetched.shutdown.armed_at !== asked.gate)) {
              setShutdown(null)
            }
            ok = true
            // caught up only on the current connection, and only when no
            // change announced during this read has queued another.
            if (sentOn === connection.current && !state.again) {
              setSynced(true)
            }
          }
        } catch (error) {
          if (number === state.sent && shuttingDown(error)) {
            // the service has closed: what the page shows is last known, and
            // the shutdown is no failed read.
            setSynced(false)
            ok = false
          } else if (number === state.sent) {
            // what the page shows is now only last known, until a refresh on
            // the current connection succeeds.
            const message = error instanceof Error ? error.message : String(error)
            wait.error = message
            setWorkspaceWaiting({ what: 'GET /api/workspace', since: wait.since, attempts: wait.attempts, error: message })
            setLoadError(message)
            setAnswered(error instanceof ApiError)
            setSynced(false)
            ok = false
          }
        }
      } while (state.again)
      state.current = null
      return ok
    }
    state.current = run()
    return state.current
  }, [setShutdown])

  // opening or switching to a conversation reads its newest turns and the turn
  // in flight, never the whole history. a read that fails is tried again, after
  // 1 s and then doubling to at most 8 s, and historyWaiting says what the
  // page is waiting for meanwhile.
  const [historyWaiting, setHistoryWaiting] = useState<(Waiting & { id: string }) | null>(null)
  useEffect(() => {
    const id = selectedConversationId
    if (!id) {
      return
    }
    let cancelled = false
    let timer: number | undefined
    const read: HistoryRead = { turns: TURNS, native: false }
    const since = Date.now()
    let attempts = 0
    let error: string | null = null
    const attempt = () => {
      attempts++
      setHistoryWaiting({ id, what: `GET ${historyPath(id, read)}`, since, attempts, error })
      getHistory(id, read)
        .then((history) => {
          if (!cancelled) {
            setLog((current) => opened(current && current.id === id ? current : emptyLog(id, false), history))
            setHistoryWaiting(null)
          }
        })
        .catch((failure: unknown) => {
          if (!cancelled) {
            error = failure instanceof Error ? failure.message : String(failure)
            setHistoryWaiting({ id, what: `GET ${historyPath(id, read)}`, since, attempts, error })
            timer = window.setTimeout(attempt, Math.min(1000 * 2 ** (attempts - 1), 8000))
          }
        })
    }
    setLog((current) => (current && current.id === id ? current : emptyLog(id, false)))
    attempt()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [selectedConversationId])

  // a reconnect fetches only what the page missed: everything after the
  // newest event it has been given. a read that fails is tried again on the
  // opening read's schedule, saying so in historyWaiting, until one succeeds,
  // the connection changes, or the conversation is no longer the open one.
  const catchUp = useCallback((id: string) => {
    const sentOn = connection.current
    const since = Date.now()
    let attempts = 0
    let error: string | null = null
    // shown is the waiting line this read last set; done takes it away, and
    // never a line another read has set since.
    let shown: (Waiting & { id: string }) | null = null
    const show = (waiting: Waiting & { id: string }) => {
      shown = waiting
      setHistoryWaiting(waiting)
    }
    const done = () => setHistoryWaiting((waiting) => (waiting !== null && waiting === shown ? null : waiting))
    const open = () => {
      const log = logRef.current
      return sentOn === connection.current && selectedRef.current === id && log !== null && log.id === id && log.loaded ? log : null
    }
    const attempt = async () => {
      const log = open()
      if (!log) {
        done()
        return
      }
      attempts++
      const read: HistoryRead = { since: log.through, native: log.native }
      const what = `GET ${historyPath(id, read)}`
      if (error !== null) {
        show({ id, what, since, attempts, error })
      }
      try {
        const history = await getHistory(id, read)
        setLog((current) => (current && current.id === id ? caughtUp(current, history) : current))
        done()
      } catch (failure) {
        if (shuttingDown(failure)) {
          if (sentOn === connection.current) {
            // the service has closed: as a dropped stream, the connection is
            // over, so no workspace read sent on it can mark the page current.
            connection.current++
            setSynced(false)
          }
          done()
        } else if (open()) {
          error = failure instanceof Error ? failure.message : String(failure)
          show({ id, what, since, attempts, error })
          window.setTimeout(() => void attempt(), Math.min(1000 * 2 ** (attempts - 1), 8000))
        } else {
          done()
        }
      }
    }
    void attempt()
  }, [])

  // Show earlier and Show all: the turns before what is shown, or everything.
  const [earlierWaiting, setEarlierWaiting] = useState<(Waiting & { id: string }) | null>(null)
  const onEarlier = useCallback(async (all: boolean) => {
    const current = logRef.current
    if (!current || !current.loaded || current.from <= 1) {
      return
    }
    const id = current.id
    const read: HistoryRead = { before: current.from, turns: all ? undefined : TURNS, native: current.native }
    const what = `GET ${historyPath(id, read)}`
    setEarlierWaiting({ id, what, since: Date.now(), attempts: 1, error: null })
    try {
      const history = await getHistory(id, read)
      setLog((log) => (log && log.id === id && log.from === current.from ? earlier(log, history) : log))
      setEarlierWaiting(null)
    } catch (failure) {
      setEarlierWaiting((waiting) => waiting && { ...waiting, error: failure instanceof Error ? failure.message : String(failure) })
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
    if (!show) {
      setLog((log) => (log && log.id === id ? withoutNative(log) : log))
      return
    }
    try {
      const read = await getHistory(id, { since: current.from - 1, native: true })
      setLog((log) => (log && log.id === id ? withNative(log, read) : log))
    } catch (failure) {
      setLoadError(failure instanceof Error ? failure.message : String(failure))
    }
  }, [])

  // every connection re-reads confirmed state; the service never replays on
  // its own, so whatever was missed comes from the workspace and the log.
  const onOpen = useCallback(() => {
    connection.current++
    openStreamRef.current = ++streams.current
    setOpenStream(openStreamRef.current)
    setSynced(false)
    void refresh()
    // a service that came back may be another build.
    getAbout().then(setAbout, () => undefined)
    const id = selectedRef.current
    const current = logRef.current
    // a log still waiting for its opening read gets it from the retry above.
    if (id && current && current.id === id && current.loaded) {
      catchUp(id)
    }
  }, [refresh, catchUp])

  const onFrame = useCallback(
    (frame: StreamFrame) => {
      if (frame.workspace_changed) {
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
      } else if (frame.delta) {
        const delta = frame.delta
        setLog((current) => (current && current.id === id ? { ...current, delta: current.delta + delta } : current))
      }
    },
    [refresh, setShutdown],
  )

  const onClose = useCallback(() => {
    connection.current++
    openStreamRef.current = null
    setOpenStream(null)
    setSynced(false)
  }, [])
  const { state: streamState, waiting: streamWaiting } = useStream(onOpen, onFrame, onClose)
  const stale = streamState !== 'connected' || !synced

  // a workspace read that fails while the stream is up is tried again, with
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
  // read (stale). an empty workspace is shown only when a successful read
  // returned one.
  let knowledge: Knowledge
  if (workspace === null) {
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
    } else if (streamState === 'connected' && workspaceWaiting && workspaceWaiting.error !== null) {
      retryKnowledge = 'unreadable'
    }
    staleRetry = connectionLabel(retryKnowledge, streamState)
  }
  // elapsed labels stand still while the page shows only last-known state.
  useEffect(() => freezeClock(stale), [stale])

  // the shutdown gate. while armed, new work waits; at idle the page says so
  // in its title and with a notification, once, so nobody has to watch.
  const gate = workspace?.shutdown
  // the banner and the controls it holds back say one phase, from the same
  // evidence.
  const phase = shutdown && shutDownAt ? shutdownPhase(shutdown.heard, shutdown.stream !== null && shutdown.stream === openStream, streamState === 'connected', stale) : null
  const heldBy = phase ? shutdownReasons[phase] : gate?.armed ? pendingReason : null
  const gateAction = async (action: () => Promise<void>, asking = false): Promise<boolean> => {
    if (asking && 'Notification' in window && Notification.permission === 'default') {
      // asked on the press that arms, the one gesture the page gets.
      void Notification.requestPermission().catch(() => undefined)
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
  // operator, live only, whatever tags are pressed; the shutdown gate's title
  // wins while it applies. the title leads with the pressed tags.
  const waitingCount = workspace?.needs_you.length ?? 0
  const tagState = useSyncExternalStore(tags.subscribe, tags.get)
  const pressedLead = narrowing(tagState.pressed, workspace?.projects ?? []).join(', ')
  useEffect(() => {
    showTab(tabState(waitingCount, ready, stale || workspace === null, about?.name, pressedLead))
  }, [waitingCount, ready, stale, workspace, about?.name, pressedLead])
  useEffect(() => {
    if (workspace === null) {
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
  }, [ready, workspace, about?.name])

  const projects = workspace?.projects ?? []
  const conversations = workspace?.conversations ?? []
  // the side panel shows active conversations only: an archived one is on its
  // project's page.
  const active = conversations.filter((c) => !c.archived_at)
  // the types the dialogs offer: the config's, once the workspace is read.
  const offeredTypes = workspace?.types ?? defaultTypes
  const needsYou = workspace?.needs_you ?? []

  // a pressed tag no project holds any more is dropped, once the workspace
  // has said which they hold.
  useEffect(() => {
    if (workspace) {
      tags.keep(heldTags(workspace.projects))
    }
  }, [workspace])

  // next-waiting walks the needs-you list as the side panel shows it, from
  // the selected conversation; it only moves the selection, so a reply in
  // progress keeps its place. ctrl+/ works anywhere but in a dialog, opening
  // nothing behind one; the key is taken either way.
  const shownWaitingRef = useRef(() => waitingShown(needsYou, active, projects, tags.get()).shown)
  useEffect(() => {
    shownWaitingRef.current = () => waitingShown(needsYou, active, projects, tags.get()).shown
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
  // again at the next workspace read, or after a wait that grows from two
  // seconds to thirty, never in a tight loop, and only while all of that
  // still holds.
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
  useEffect(() => {
    const id = selectedConversationId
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
    readConversation(id, loggedSeq).then(
      () => {
        readFailures.current = 0
      },
      () => {
        posted.current = null
        const wait = Math.min(2000 * 2 ** readFailures.current, 30000)
        readFailures.current++
        window.clearTimeout(readTimer.current)
        readTimer.current = window.setTimeout(() => setReadAgain((n) => n + 1), wait)
      },
    )
  }, [selectedConversationId, loggedSeq, openReadSeq, visible, covered, popped, following, stale, workspace, readAgain])
  // a selected conversation that leaves the workspace, removed here or from
  // another browser, hands the selection to its project. the project is taken
  // from the last workspace that listed the conversation.
  const lastProjectOf = useRef<{ id: string; project: string } | null>(null)
  useEffect(() => {
    const id = selectedConversationId
    if (!id || !workspace) {
      return
    }
    const listed = workspace.conversations.find((c) => c.id === id)
    if (listed) {
      lastProjectOf.current = { id, project: listed.project_id }
      return
    }
    const last = lastProjectOf.current
    if (last && last.id === id) {
      lastProjectOf.current = null
      if (workspace.projects.some((p) => p.id === last.project)) {
        select({ kind: 'project', id: last.project })
      }
    }
  }, [selectedConversationId, workspace])
  const selectedProject = selection?.kind === 'project' ? projects.find((p) => p.id === selection.id) : undefined
  const selectedConversation = selectedConversationId
    ? conversations.find((c) => c.id === selectedConversationId)
    : undefined
  const conversationProject = selectedConversation
    ? projects.find((p) => p.id === selectedConversation.project_id)
    : undefined

  let main
  if (selectedConversation && conversationProject) {
    main = (
      <ConversationView
        key={selectedConversation.id}
        conversation={selectedConversation}
        project={conversationProject}
        types={offeredTypes}
        held={heldContexts(active, selectedConversation.project_id)}
        log={log && log.id === selectedConversation.id ? log : null}
        loading={historyWaiting && historyWaiting.id === selectedConversation.id ? historyWaiting : null}
        loadingEarlier={earlierWaiting && earlierWaiting.id === selectedConversation.id ? earlierWaiting : null}
        onEarlier={(all) => void onEarlier(all)}
        onShowNative={(show) => void onShowNative(show)}
        stale={stale}
        onRemoved={() => select({ kind: 'project', id: selectedConversation.project_id })}
        heldBy={heldBy ?? missingReason(conversationProject) ?? environmentReason(conversationProject)}
        onFollowing={(now) => setFollowed({ id: selectedConversation.id, following: now })}
      />
    )
  } else if (selectedProject) {
    main = (
      <ProjectDetail
        key={selectedProject.id}
        project={selectedProject}
        projects={projects}
        conversations={conversations.filter((c) => c.project_id === selectedProject.id)}
        stale={stale}
        onLaunch={() => setLaunching(selectedProject.id)}
        onAdopt={() => setAdopting(selectedProject.id)}
        heldBy={heldBy ?? missingReason(selectedProject) ?? environmentReason(selectedProject)}
        claudeCannotRun={claudeCannotRun(selectedProject, workspace?.harnesses)}
      />
    )
  } else if (workspace === null) {
    main = <Unknown knowledge={knowledge} error={loadError} waiting={[streamWaiting, workspaceWaiting]} />
  } else {
    main = projects.length === 0 ? <FirstRun status={workspace.harnesses} /> : <p className="placeholder">Select a project or a conversation.</p>
  }

  return (
    <WorkspacePage stale={stale} retry={staleRetry}>
      <SidePanel
        projects={projects}
        conversations={active}
        needsYou={needsYou}
        selection={selection}
        streamState={streamState}
        stale={stale}
        loaded={workspace !== null}
        knowledge={knowledge}
        waiting={[streamWaiting, workspaceWaiting].filter((wait) => wait !== null)}
        onRegister={() => setRegistering(true)}
        onNextWaiting={openNextWaiting}
        gate={gate}
        shutDownAt={shutDownAt}
        shutDownHeard={shutDownHeard}
        gateBusy={gateBusy}
        onArm={() => void gateAction(armShutdown, true)}
        onCancelShutdown={() => void gateAction(cancelShutdown)}
        about={about}
        newer={isNewer(serviceBuild)}
        harnesses={workspace?.harnesses}
        types={offeredTypes}
      />
      {/* the main column takes focus, never by Tab, so that Escape from the
          reply box hands the keys to the history and they scroll it. */}
      <main className="main" tabIndex={-1}>
        <ShutdownBanner
          gate={gate}
          shutDownAt={shutDownAt}
          phase={phase}
          stale={stale}
          busy={gateBusy}
          error={gateError}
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
        {loadError && workspace !== null && shutDownAt === null && <p className="error main-error">The workspace could not be read: {loadError}</p>}
        {main}
      </main>
      {registering && (
        <RegisterProjectDialog
          onClose={() => setRegistering(false)}
          onRegistered={(project) => {
            setRegistering(false)
            select({ kind: 'project', id: project.id })
          }}
        />
      )}
      {adopting && (
        <AdoptDialog
          projectId={adopting}
          onClose={() => setAdopting(null)}
          onAdopted={(conversation) => {
            setAdopting(null)
            select({ kind: 'conversation', id: conversation.id })
          }}
        />
      )}
      {launching && (
        <LaunchDialog
          projectId={launching}
          unavailable={Object.fromEntries((projects.find((p) => p.id === launching)?.environment?.missing ?? []).map((m) => [m.harness, m.reason]))}
          types={offeredTypes}
          held={heldContexts(active, launching)}
          onClose={() => setLaunching(null)}
          onLaunched={(conversation) => {
            setLaunching(null)
            select({ kind: 'conversation', id: conversation.id })
          }}
        />
      )}
    </WorkspacePage>
  )
}

// the next-waiting shortcut: ctrl+/, by physical key so it holds across
// layouts, from anywhere, the reply box included. it needs ctrl, so it never
// takes a keystroke that would type.
function isNextWaiting(event: KeyboardEvent): boolean {
  return event.ctrlKey && event.code === 'Slash'
}

// Unknown is the main column before the page has read the workspace once: it
// says the page is connecting, that the service is unreachable, or that the
// service answered but could not read the workspace, and that it is still
// trying, and where. it never says there is nothing. below that it lists what
// it is waiting for: the stream and the workspace read, each with how long,
// how many attempts and the last error.
function Unknown({ knowledge, error, waiting }: { knowledge: Knowledge; error: string | null; waiting: (Waiting | null)[] }) {
  const waits = <WaitingList waiting={waiting} />
  if (knowledge === 'unreadable') {
    return (
      <section className="unknown unknown-unreadable" role="status">
        <h1>The service could not read the workspace</h1>
        <p>
          {`The service at ${serviceAddress()} answered, but could not read the workspace. mega keeps trying, and your projects and conversations appear as soon as a read succeeds.`}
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
