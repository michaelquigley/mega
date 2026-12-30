import { useLayoutEffect, useRef, useState } from 'react'
import { useWallNow } from '../clock'
import { place, useLatest } from '../latest'
import type { ConversationLog } from '../log'
import type { Conversation, Project } from '../types'
import { waitingLabel, type Waiting } from '../waiting'
import { EventList } from './EventList'
import { Icon, IconButton } from './Icon'
import type { Owner } from '../owners'
import { OwnerName } from './Owner'
import { Types, WorkingContexts } from './Naming'
import { unsaid, unsaidTypes } from '../naming'
import { InputPanel } from './InputPanel'
import { harnessLabel, harnessOf } from '../harnesses'
import { fullTime, shortTime } from '../zone'
import { isSuspended, useSuspensionSeen } from '../suspension'

interface ConversationViewProps {
  conversation: Conversation
  project: Project
  // the machine it is on; why every command to it waits, or null; and whether
  // its history can be read now.
  owner: Owner
  waits: string | null
  readable: boolean
  log: ConversationLog | null
  // the opening read, or a reconnect's read that has failed, and a read of
  // earlier history, while the page waits on them.
  loading: Waiting | null
  loadingEarlier: Waiting | null
  // load the ten turns before what is shown, or everything before it.
  onEarlier: (all: boolean) => void
  // show or hide native events; showing them refetches what is shown.
  onShowNative: (show: boolean) => void
  stale: boolean
  // the state is current and the history is not yet: what the page missed is
  // still being read, so no tool it shows unfinished is known to be running.
  behind: boolean
  onRemoved: () => void
  // why new work waits, or null: prompts and starts wait, and say so.
  heldBy: string | null
  // onFollowing hears whether the view follows the newest output (latest.ts),
  // which the page reads by.
  onFollowing: (following: boolean) => void
  // the types the config names and the working contexts the project's
  // active conversations hold, which the naming dialog offers.
  types: string[]
  held: string[]
  // which visit of the tab's this is (selection.ts).
  visit: number
}

const stateLabels: Record<Conversation['state'], string> = {
  none: 'No runtime',
  starting: 'Starting',
  running: 'Running',
  stopping: 'Stopping',
  unsupervised: 'Supervision lost',
}

// ConversationView is one conversation: a read-only header of identity and
// what the harness reports, the history, and the input panel pinned below
// it, where every control and every pending request lives.
export function ConversationView(props: ConversationViewProps) {
  const { conversation, project, owner, waits, readable, log, loading, loadingEarlier, onEarlier, onShowNative, stale, behind, onRemoved, heldBy, onFollowing, types, held, visit } = props
  // history: this view has seen the project suspended, so it reads what was
  // said and asks nothing of the checkout until the operator opens the
  // conversation anew on an active project. the notice of it stands in the
  // reply box's place, in view, and nothing above the history moves.
  const suspended = isSuspended(project)
  const history = useSuspensionSeen(suspended, visit) ? (suspended ? 'suspended' : 'resumed') : null
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const showNative = log?.native ?? false
  const articleRef = useRef<HTMLElement>(null)

  // history counts as loaded on the same gate the reading position uses: the
  // opening read has landed, and what it covers reaches the newest event held.
  const delta = log?.delta ?? ''
  const loaded = log !== null && log.loaded && log.through >= (log.events.at(-1)?.seq ?? 0)
  const activity = `${log?.events.at(-1)?.seq ?? 0}:${delta.length}:${conversation.pending.map((request) => request.id).join(',')}`
  const dockRef = useRef<HTMLDivElement>(null)
  const { newer, toLatest, isFollowing } = useLatest(conversation.id, articleRef, dockRef, loaded, activity, onFollowing)

  // loading earlier history keeps the view where it was: the first row in view
  // is noted before the read, and once the rows above it are in, the view
  // moves by however far that row moved.
  const anchor = useRef<{ seq: string; top: number } | null>(null)
  const earlierPage = (all: boolean) => {
    const scroller = articleRef.current?.closest<HTMLElement>('.main')
    if (scroller && articleRef.current) {
      const top = scroller.getBoundingClientRect().top
      const rows = articleRef.current.querySelectorAll<HTMLElement>('.events [data-seq]')
      const first = [...rows].find((row) => row.getBoundingClientRect().bottom > top)
      anchor.current = first ? { seq: first.dataset.seq ?? '', top: first.getBoundingClientRect().top } : null
    }
    onEarlier(all)
  }
  const from = log?.from ?? 0
  useLayoutEffect(() => {
    const held = anchor.current
    const scroller = articleRef.current?.closest<HTMLElement>('.main')
    if (!held || !scroller || !articleRef.current) {
      return
    }
    const row = articleRef.current.querySelector<HTMLElement>(`.events [data-seq="${held.seq}"]`)
    if (row) {
      place(scroller, scroller.scrollTop + row.getBoundingClientRect().top - held.top)
    }
    anchor.current = null
  }, [from])

  const attempt = async (action: () => Promise<unknown>) => {
    setError(null)
    setBusy(true)
    try {
      await action()
      return true
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      return false
    } finally {
      setBusy(false)
    }
  }

  const { state, turn_active: active, pending } = conversation

  return (
    <article className="conversation" ref={articleRef}>
      <header className="conversation-head">
        {/* where it is and what runs it: the project, which opens its page,
            and the harness and the version it reported, in words. what the
            operator acts on or needs to notice (the model, effort and
            permission mode, the context use, the MCP servers, an
            environment that needs attention) is on the control bar, which
            is always in view. */}
        <div className="head-strip">
          <span className="head-place">
            <a className="head-project" href={`#/p/${encodeURIComponent(project.id)}`}>
              {project.name}
            </a>
            <OwnerName owner={owner} />
          </span>
          <span className="facts">{[harnessLabel(conversation.harness), conversation.version && `v${conversation.version}`].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="title-row">
          {/* the title and its types wrap together; the state keeps to the
              right of the first line. */}
          <div className="head-title">
            <h1>{conversation.title}</h1>
            <Types types={conversation.types} />
          </div>
          {conversation.archived_at ? (
            // archived: at rest, so its runtime state says nothing; when it
            // was archived does.
            <span className={`state state-archived${stale ? ' stale' : ''}`} title={`Archived ${fullTime(new Date(conversation.archived_at))}`}>
              Archived {shortTime(new Date(conversation.archived_at))}
              {stale && ' (last known)'}
            </span>
          ) : (
            <span className={`state state-${state}${stale ? ' stale' : ''}`}>
              {stale ? `${stateLabels[state]} (last known)` : stateLabels[state]}
            </span>
          )}
        </div>
        {unsaid(conversation).length > 0 && (
          <p className="also-on">
            <span className="also-on-label">also on</span>
            <WorkingContexts conversation={conversation} />
          </p>
        )}
        {/* identity, rarely consulted, closed at first: the checkout, the
            native session's id, which selects whole for pasting into Adopt,
            and, while a runtime runs, the environment it started in, names
            and a fingerprint, never values. */}
        <details className="session-details">
          <summary>
            <Icon name="chevron_right" />
            Session details
          </summary>
          <dl>
            <dt>Checkout</dt>
            <dd>
              <code>{project.checkout}</code>
            </dd>
            {conversation.native_id && (
              <>
                <dt>Session ID</dt>
                <dd>
                  <code className="native-id">{conversation.native_id}</code>
                </dd>
              </>
            )}
            {conversation.environment && (
              <>
                <dt>Environment</dt>
                <dd className="session-environment">
                  {conversation.environment.fingerprint}
                  {conversation.environment.changed.length > 0 && ` · ${conversation.environment.changed.join(', ')}`}
                </dd>
              </>
            )}
          </dl>
        </details>
      </header>

      {state === 'unsupervised' && (
        <p className="notice" role="note">
          The service restarted without seeing this conversation&apos;s runtime exit. It may have kept
          working on its own, so its execution is uncertain. Make sure nothing else holds the session,
          then choose Resume from the More menu to acknowledge the loss.
        </p>
      )}
      {harnessOf(conversation.harness)?.notice && (
        <p className="harness-notice" role="note">
          {harnessOf(conversation.harness)?.notice}
        </p>
      )}
      {project.untrusted && !project.checkout_missing && conversation.harness === 'claude' && (
        <p className="notice" role="note">
          Claude has not been trusted in this checkout, so it ignores the project&apos;s permission rules
          until you run <code>claude</code> there once and accept the trust dialog.
        </p>
      )}

      {log?.loaded && log.earlier && log.earlier.turns > 0 && (
        <Earlier turns={log.earlier.turns} events={log.earlier.events} loading={loadingEarlier} readable={readable} onEarlier={earlierPage} />
      )}
      <EventList
        events={log?.events ?? []}
        pending={pending}
        turnActive={active}
        stale={stale || behind}
        showNative={showNative}
        delta={delta}
        projectId={project.id}
        conversationId={conversation.id}
        harness={conversation.harness}
        quiet={history !== null}
        projectName={project.name}
        title={conversation.title}
        types={unsaidTypes(conversation)}
        inFlight={
          conversation.turn_asked && conversation.turn_ran
            ? { asked: conversation.turn_asked, ran: conversation.turn_ran, differs: conversation.turn_differs }
            : undefined
        }
      />
      {!readable && !log?.loaded ? (
        <p className="muted loading" role="status">
          The history is read once {owner.name} is back.
        </p>
      ) : (
        (log === null || !log.loaded || loading) && <Loading waiting={loading} />
      )}

      <InputPanel
        conversation={conversation}
        project={project}
        history={history}
        owner={owner}
        waits={waits}
        readable={readable}
        log={behind ? null : log}
        stale={stale}
        busy={busy}
        error={error}
        attempt={attempt}
        onOrphaned={setError}
        showNative={showNative}
        onShowNative={onShowNative}
        onRemoved={onRemoved}
        newer={newer}
        onLatest={toLatest}
        dock={dockRef}
        isFollowing={isFollowing}
        heldBy={heldBy}
        types={types}
        held={held}
      />
    </article>
  )
}

// Earlier says how much history lies above what is shown, with the two ways
// to reach it: the ten turns before, or all of it. nothing loads on scroll.
function Earlier({ turns, events, loading, readable, onEarlier }: { turns: number; events: number; loading: Waiting | null; readable: boolean; onEarlier: (all: boolean) => void }) {
  const busy = !readable || (loading !== null && loading.error === null)
  return (
    <div className="earlier">
      <span className="muted">
        {turns === 1 ? '1 earlier turn' : `${turns} earlier turns`} ({events === 1 ? '1 event' : `${events} events`})
      </span>
      <IconButton icon="arrow_upward" label="Show the ten turns before these" word="Show earlier" disabled={busy} onClick={() => onEarlier(false)} />
      <IconButton icon="vertical_align_top" label="Show the whole history" word="Show all" disabled={busy} onClick={() => onEarlier(true)} />
      {loading && <Loading waiting={loading} />}
    </div>
  )
}

// Loading says what the history is waiting for: which request, for how long,
// which attempt, and the last error.
function Loading({ waiting }: { waiting: Waiting | null }) {
  if (!waiting) {
    return <p className="muted">Loading history…</p>
  }
  return <TimedLoading waiting={waiting} />
}

function TimedLoading({ waiting }: { waiting: Waiting }) {
  const now = useWallNow()
  return (
    <p className="muted loading" role="status">
      Loading history: {waitingLabel(waiting, now)}
    </p>
  )
}
