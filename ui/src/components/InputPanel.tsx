import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FocusEvent, type FormEvent, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { contextLabel, contextTitle } from '../context'
import { archiveConversation, interruptConversation, reactivateConversation, releaseConversation, removeConversation, resumeConversation, sendPrompt, setModel, setPermissionMode, startRuntime, updateConversation } from '../api'
import { select } from '../selection'
import { fullTime, shortTime } from '../zone'
import { harnessLabel, harnessOf, harnesses } from '../harnesses'
import { place } from '../latest'
import type { ConversationLog } from '../log'
import type { Conversation, Project } from '../types'
import { describeActivity } from '../activity'
import { usePathSearch } from '../mention'
import { ActivityLine } from './ActivityLine'
import { ModeControl, ModelControl } from './Controls'
import { ContextsField, Types, TypeToggles } from './Naming'
import { identity, names, withContext } from '../naming'
import { PathList } from './PathList'
import { Dialog } from './Dialog'
import { Icon, IconButton } from './Icon'
import { type Owner } from '../owners'
import { RequestCard } from './RequestCard'
import { HarnessIcon } from './HarnessIcon'
import { McpPanel } from './Mcp'
import { mcpItemText, mcpTrouble, mcpTroubleText } from '../mcp'
import { profileGone, profileOffered } from '../profiles'
import { environmentReason } from '../checkout'
import { dialogOpen } from '../modal'
import { edit, forget, lostOn, send, settle, useKept } from '../drafts'

// the reply box's remembered height: one size for every conversation, a
// preference kept in this browser only.
const heightKey = 'mega.replyHeight'
const defaultHeight = 120
const minHeight = 48

function readHeight(): number {
  try {
    const stored = Number(window.localStorage.getItem(heightKey))
    return Number.isFinite(stored) && stored >= minHeight ? stored : defaultHeight
  } catch {
    return defaultHeight
  }
}

function saveHeight(height: number) {
  try {
    window.localStorage.setItem(heightKey, String(Math.round(height)))
  } catch {
    // a browser that keeps nothing still works; the size is only a preference.
  }
}

const maxHeight = () => Math.round(window.innerHeight * 0.6)

const clampHeight = (height: number) => Math.min(Math.max(height, minHeight), maxHeight())

// settleMs is how long a docked request waits before a key can answer it.
const settleMs = 500

// replyShortcut puts the cursor in the reply box, as the box's title says.
export const replyShortcut = 'Ctrl+Space'

// isReplyFocus is ctrl+space, by physical key so it holds across layouts, from
// anywhere on the page. some desktops keep it for switching input methods and
// never pass it on; the operator's browser is to be confirmed by hand.
function isReplyFocus(event: globalThis.KeyboardEvent): boolean {
  return event.ctrlKey && !event.altKey && !event.metaKey && !event.shiftKey && event.code === 'Space'
}

// typingIn is whether focus is in a field that takes text, which opening a
// conversation never takes the focus from.
function typingIn(element: Element | null): boolean {
  if (element instanceof HTMLTextAreaElement || (element instanceof HTMLElement && element.isContentEditable)) {
    return true
  }
  return element instanceof HTMLInputElement && !['button', 'checkbox', 'radio', 'submit', 'reset', 'range', 'color', 'file', 'image'].includes(element.type)
}

// historyOf is the column the history scrolls in: what Escape hands the keys
// to, and, like the page itself, somewhere focus goes nowhere in particular.
const historyOf = (cluster: HTMLElement | null) => cluster?.closest<HTMLElement>('.main') ?? null

// why a docked request waits while the page is stale: it shows only what it
// last read, and cannot stand behind that pending set.
const heldWhileStale = "Held until the page has caught up with mega: what it shows is only last known, and an answer waits for mega's state to be read again."

// why the answers that would let work go on wait while a stop is under way:
// the service refuses them then, and Deny and Dismiss stay live.
const heldWhileStopping = 'The turn is stopping, so answers that would let work go on are held. Deny or Dismiss can still be pressed.'

// codex alone reports a sandbox, so the words name it.
const readOnly = 'Codex is running read-only. Editing this checkout may need your approval.'

// the words the header used for a runtime started in an older environment.
const staleEnvironment = 'started in an older environment: the project’s has changed since, and the next start picks it up'


interface InputPanelProps {
  conversation: Conversation
  project: Project
  // history: the view has seen the project suspended (ConversationView), and
  // whether it still is. a notice stands in place of everything that would
  // work in the checkout until the conversation is opened again. it says when
  // a request waits, made since the project was resumed: the card comes with
  // the controls, the permission mode among them, and never without.
  history: 'suspended' | 'resumed' | null
  // the machine it is on; why every command to it waits, or null, which the
  // panel says once, above the reply box; and whether its history can be read.
  owner: Owner
  waits: string | null
  readable: boolean
  log: ConversationLog | null
  stale: boolean
  busy: boolean
  error: string | null
  attempt: (action: () => Promise<unknown>) => Promise<boolean>
  // onOrphaned shows what went wrong with an answer whose card had gone by
  // the time it failed.
  onOrphaned: (message: string) => void
  showNative: boolean
  onShowNative: (show: boolean) => void
  onRemoved: () => void
  newer: boolean
  onLatest: () => void
  // dock is the panel's own element, which the conversation watches for size;
  // isFollowing says whether the view follows the bottom (latest.ts).
  dock: RefObject<HTMLDivElement | null>
  isFollowing: () => boolean
  // why new work waits (a shutdown armed, or done from this page), or null:
  // Send and Start wait, and say so.
  heldBy: string | null
  // the types the config names and the working contexts the project's
  // active conversations hold, which the naming dialog offers.
  types: string[]
  held: string[]
}

type Open = 'release' | 'naming' | 'remove' | 'mcp' | null

// InputPanel is the conversation's control cluster, pinned to the bottom of
// the column: the pending requests docked above everything else, the
// activity line, the reply box, and the control bar. the pending cards here
// are the one place a request can be answered, driven by the service's
// current pending set; the history keeps only a row for each. the reply box
// is one line at rest, takes the focus when the conversation is opened, and
// opens once it holds a draft and focus is anywhere in the cluster.
export function InputPanel(props: InputPanelProps) {
  const { conversation, project, history, owner, waits, readable, log, stale, error, attempt, onOrphaned, showNative, onShowNative, onRemoved, newer, onLatest, dock, isFollowing, types, held } = props
  // a command waits while another is out, or for the machine.
  const busy = props.busy || waits !== null
  // what a command asks carries the view it was pressed in (owners.ts).
  const view = owner.view
  // the draft and its delivery are the tab's (drafts.ts): a prompt on its way
  // holds Send even after the conversation was left and opened again.
  const { text: draft, delivery } = useKept(conversation.id)
  const sending = delivery?.kind === 'sending'
  const [expanded, setExpanded] = useState(false)
  const [height, setHeight] = useState(readHeight)
  const [menu, setMenu] = useState(false)
  const [open, setOpen] = useState<Open>(null)
  const clusterRef = dock
  const boxRef = useRef<HTMLTextAreaElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  // fitted: the box has been sized once, so later changes move the view;
  // toLatestAfterSend: a sent prompt's view change waits for the box to close.
  const fitted = useRef(false)
  const toLatestAfterSend = useRef(false)
  // onLatest is a new function each render; the sizing reads the newest.
  const latest = useRef(onLatest)
  useEffect(() => {
    latest.current = onLatest
  })
  const changeDraft = (text: string) => edit(conversation.id, text)

  const reading = history !== null

  // opening a conversation, however it was opened, puts the cursor in its
  // reply box, at the end of any draft: never while a dialog is open, and
  // never taking the focus from a field the operator is typing in. focus
  // alone leaves the box at one line, so the history does not move; a draft
  // kept from before opens it. opened again from its history, it is the same;
  // turned to history, the keys that were in the box go to the history.
  useEffect(() => {
    const box = boxRef.current
    if (reading && !dialogOpen() && document.activeElement === document.body) {
      historyOf(clusterRef.current)?.focus({ preventScroll: true })
    }
    if (!box || dialogOpen() || typingIn(document.activeElement)) {
      return
    }
    box.focus({ preventScroll: true })
    box.setSelectionRange(box.value.length, box.value.length)
  }, [reading, clusterRef])

  // ctrl+space puts the cursor in the reply box from anywhere on the page,
  // and does nothing while a dialog is open or with the cursor already there.
  // the key is taken either way, so a space never presses the button that has
  // the focus, such as a dialog's close.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isReplyFocus(event)) {
        return
      }
      event.preventDefault()
      const box = boxRef.current
      if (box && box !== document.activeElement && !dialogOpen()) {
        setMenu(false)
        box.focus({ preventScroll: true })
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // the @ list: a path picked from the checkout goes into the draft, with the
  // @ kept only where the harness attaches the file it names.
  const keepAt = harnesses.find((h) => h.value === conversation.harness)?.attachesMentions ?? false
  const search = usePathSearch(project.id, keepAt, boxRef, changeDraft, undefined, reading)
  const listId = useId()
  // a path being typed as the view turned to history is not looked up on
  // return: the caret asks again.
  const { close: closeSearch } = search
  useEffect(() => {
    if (reading) {
      closeSearch()
    }
  }, [reading, closeSearch])

  // the menu takes focus when it opens, and closes on Escape or on a press
  // anywhere outside it.
  useEffect(() => {
    if (!menu) {
      return
    }
    moreRef.current?.querySelector<HTMLButtonElement>('.menu button:not(:disabled)')?.focus()
    const outside = (event: globalThis.PointerEvent) => {
      if (!moreRef.current?.contains(event.target as Node)) {
        setMenu(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [menu])

  const { state, turn_active: active, pending } = conversation
  // the profile the next start would ask for, where the machine no longer
  // holds it: a start would be refused, so every way of starting waits for
  // another to be chosen. a running conversation takes prompts as before.
  const profile = conversation.mcp_profile ?? ''
  const lostProfile = state === 'none' && profileGone(owner.mcpProfiles, profile)
  const heldBy = props.heldBy ?? (lostProfile ? `Its MCP profile, ${profile}, is unavailable: choose another in More` : null)
  const background = conversation.background ?? []
  const docked = reading ? [] : [...pending].sort((a, b) => (Date.parse(a.at ?? '') || 0) - (Date.parse(b.at ?? '') || 0))
  // the approval the keys answer: the oldest docked, never a question, so
  // never a pi dialog either.
  const keyed = docked.find((request) => request.kind === 'permission' && !request.payload?.dialog)
  const hasRuntime = state === 'running' || state === 'stopping'
  // a stop under way: an interrupt not yet answered by the turn's end, or a
  // release.
  const stopping = state === 'stopping' || !!conversation.interrupting
  const blocked = state === 'unsupervised' || state === 'starting' || state === 'stopping' || active
  const activity = describeActivity(conversation, log, stale)
  // the placeholder says what is true: the activity line's own words while a
  // prompt cannot be sent.
  const placeholder = blocked && activity ? activity.text : heldBy ?? (waits !== null ? 'Draft a reply' : 'Reply (Ctrl+Enter to send)')

  // expanded, the box opens to the remembered height and grows with its
  // content to 60% of the viewport, then scrolls. collapsed, it is one line
  // showing the start of any draft.
  //
  // when the box opens, closes, grows or is dragged, a view following the
  // bottom stays there, as for any change in the panel's height (latest.ts).
  // a reader who is not at the bottom keeps their place: the history scrolls
  // by exactly how far the panel's top edge moved, so the line just above the
  // panel stays just above it. after a send, once the box has closed, the
  // view goes to the newest activity and follows it.
  //
  // fit pins a following view itself, rather than leaving it to the
  // conversation's resize observer: measuring the box's content collapses it
  // for a moment, which can clamp the column's scroll. pinned here, and
  // recorded through place, the scroll event that clamp queues finds the view
  // where mega left it. whether the view follows is the conversation's one
  // reckoning (isFollowing), taken before the box changes.
  const fit = useCallback(() => {
    const box = boxRef.current
    if (!box) {
      return
    }
    const cluster = clusterRef.current
    const scroller = cluster?.closest<HTMLElement>('.main') ?? null
    const topBefore = cluster?.getBoundingClientRect().top ?? 0
    const following = isFollowing()
    if (!expanded) {
      box.style.height = ''
      box.scrollTop = 0
    } else {
      box.style.height = '0px'
      const content = box.scrollHeight + (box.offsetHeight - box.clientHeight)
      box.style.height = `${Math.min(Math.max(height, content), maxHeight())}px`
    }
    if (scroller && cluster && fitted.current) {
      // mega's own moves, recorded through place (latest.ts), so the scroll
      // events they queue are never read as the reader's.
      if (following) {
        place(scroller, scroller.scrollHeight)
      } else {
        place(scroller, scroller.scrollTop + topBefore - cluster.getBoundingClientRect().top)
      }
    }
    fitted.current = true
    if (toLatestAfterSend.current) {
      toLatestAfterSend.current = false
      latest.current()
    }
  }, [expanded, height, isFollowing, clusterRef])
  useLayoutEffect(fit, [fit, draft])
  useEffect(() => {
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [fit])

  // a press outside the cluster leaves it too, even where focus had already
  // fallen to the page body without a blur the cluster could see.
  useEffect(() => {
    if (!expanded) {
      return
    }
    const outside = (event: globalThis.PointerEvent) => {
      const target = event.target as Element | null
      if (!clusterRef.current?.contains(target) && !target?.closest('dialog')) {
        setExpanded(false)
      }
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [expanded, clusterRef])

  // the box opens at the first character typed, and when focus enters the
  // reply box or the control bar while it holds a draft; focus alone on an
  // empty box leaves it at one line. emptied, it stays open until focus
  // leaves. it closes only when focus leaves the whole cluster: the menu and
  // the dialogs opened from it are inside. focus on a docked card neither
  // opens nor closes it, since either would move the card under the pointer
  // mid-press.
  const onFocus = (event: FocusEvent) => {
    if (draft !== '' && formRef.current?.contains(event.target as Node)) {
      setExpanded(true)
    }
  }
  // focus that goes nowhere (an answered card removed under it, the window
  // losing focus, a press on the history, which takes focus itself so its
  // keys scroll) is not leaving: a press outside closes the box, and so do
  // Escape and a send.
  const onBlur = (event: FocusEvent) => {
    const to = event.relatedTarget as Node | null
    if (to !== null && to !== historyOf(clusterRef.current) && !clusterRef.current?.contains(to)) {
      setExpanded(false)
      setMenu(false)
    }
  }

  const onDragStart = (event: PointerEvent<HTMLDivElement>) => {
    // keep focus where it is, so dragging never collapses the box.
    event.preventDefault()
    const startY = event.clientY
    const startHeight = boxRef.current?.offsetHeight ?? height
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    let latest = startHeight
    const move = (e: globalThis.PointerEvent) => {
      latest = clampHeight(startHeight + startY - e.clientY)
      setHeight(latest)
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      saveHeight(latest)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }
  const onDragKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowUp' ? 16 : event.key === 'ArrowDown' ? -16 : 0
    if (step) {
      event.preventDefault()
      const next = clampHeight((boxRef.current?.offsetHeight ?? height) + step)
      setHeight(next)
      saveHeight(next)
    }
  }

  // when each docked request first appeared on this page, so a key pressed
  // for something else cannot answer one that docked under it.
  const dockedAt = useRef(new Map<string, number>())
  useLayoutEffect(() => {
    const seen = dockedAt.current
    const now = performance.now()
    const ids = new Set(reading ? [] : pending.map((request) => request.id))
    for (const id of ids) {
      if (!seen.has(id)) {
        seen.set(id, now)
      }
    }
    for (const id of seen.keys()) {
      if (!ids.has(id)) {
        seen.delete(id)
      }
    }
  }, [pending, reading])

  // allowByKey answers the keyed approval as its own button does, by pressing
  // it: Ctrl+Enter its Allow, Ctrl+Shift+Enter its "Allow this tool for the
  // session", which a request that does not offer it has not, so the key does
  // nothing there. only a deliberate press from an empty reply box or the
  // page itself, with no dialog open: never a repeat, never on a request
  // docked less than settleMs before, and one request per press, since a
  // card being answered has its buttons disabled.
  const allowByKey = (event: globalThis.KeyboardEvent) => {
    if (event.repeat || event.isComposing || event.altKey || draft !== '' || !keyed || stale || waits !== null || stopping) {
      return
    }
    if (dialogOpen()) {
      return
    }
    const at = dockedAt.current.get(keyed.id)
    // the press's own time, on the same clock as performance.now().
    if (at === undefined || event.timeStamp - at < settleMs) {
      return
    }
    const decision = event.shiftKey ? 'allow_session' : 'allow'
    clusterRef.current?.querySelector<HTMLButtonElement>(`[data-request="${CSS.escape(keyed.id)}"] button[data-answer="${decision}"]`)?.click()
  }
  // the page itself: focus on nothing in particular, or on the history's
  // column, which takes focus so its keys scroll. anywhere else, another
  // field, a button, a menu, the keys are left alone.
  const allowRef = useRef(allowByKey)
  useEffect(() => {
    allowRef.current = allowByKey
  })
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      const focus = document.activeElement
      const page = focus === null || focus === document.body || focus === document.documentElement || focus === historyOf(clusterRef.current)
      if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || !page) {
        return
      }
      event.preventDefault()
      allowRef.current(event)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  },[clusterRef])

  const onSend = async (event?: FormEvent) => {
    event?.preventDefault()
    const text = draft.trim()
    // the button is not the only way to send: Ctrl+Enter comes here too, and
    // what holds the button holds it.
    if (!text || blocked || waits !== null || heldBy !== null || sending) {
      return
    }
    // a send the service refuses changes nothing: the box stays open with the
    // draft, and the error shows. one whose answer is lost keeps the draft
    // too, with a warning naming the machine, and is never sent again but by
    // the operator.
    let cleared = false
    await attempt(async () => {
      cleared = (await send(conversation.id, () => sendPrompt(conversation.id, text, view), (failure) => lostOn(owner.name ?? 'mega', harnessLabel(conversation.harness), failure))).cleared
    })
    if (cleared) {
      // sent: the box closes, focus leaves it so it stays closed, and the view
      // goes to the newest activity, following the reply as it arrives.
      toLatestAfterSend.current = true
      boxRef.current?.blur()
      setExpanded(false)
    }
  }

  const switchMode = (mode: string) =>
    void attempt(async () => {
      const { outcome, message } = await setPermissionMode(conversation.id, mode, view)
      if (outcome === 'refused') {
        throw new Error(`Claude refused the switch: ${message ?? 'no reason given'}`)
      }
      if (outcome === 'unconfirmed') {
        throw new Error(message ?? 'Claude did not confirm the switch in time.')
      }
    })
  const applyModel = (model: string, effort: string) =>
    attempt(async () => {
      const { outcome, message } = await setModel(conversation.id, model, effort, view)
      const name = harnessLabel(conversation.harness)
      if (outcome === 'refused') {
        throw new Error(`${name} refused the change: ${message ?? 'no reason given'}`)
      }
      if (outcome === 'unconfirmed') {
        throw new Error(message ?? `${name} did not confirm the change in time.`)
      }
    })

  const settling = state === 'starting' || state === 'stopping'
  const canResume = state === 'unsupervised'
  // why the request controls wait on an unsupervised conversation.
  const resumeFirst = 'Resume it before changing it'
  // start: a stopped conversation with a session to resume, sending nothing.
  // never while unsupervised, which Resume settles first, and never on its
  // own: only this gesture starts a runtime without a prompt.
  const canStart = state === 'none' && !!conversation.native_id
  const harness = harnessOf(conversation.harness)
  const mcpItem = mcpItemText(conversation, owner.mcpProfiles)
  // a pi dialog holds pi open: closing its input does not stop it, so a
  // release ends its process, and the command the dialog gates never runs.
  const piDialogPending = conversation.harness === 'pi' && pending.length > 0
  // the environment is on the bar only when it needs attention: the runtime
  // started in an older environment than the project's now, or the project's
  // environment refuses new work. the fingerprint and the names stay in the
  // header, where they are identity.
  const environmentNote = conversation.environment_stale ? staleEnvironment : environmentReason(project)
  // a dialog opened from the menu hands focus back to the More button when it
  // closes, so focus stays in the cluster.
  const choose = (next: Open) => {
    moreRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    setMenu(false)
    setOpen(next)
  }
  // archived: read, renamed, removed or re-activated, and nothing else. the
  // reply box and its bar give way to a line saying so, with Re-activate.
  const archivedAt = conversation.archived_at ? new Date(conversation.archived_at) : null
  // why Archive waits, or null. a conversation at rest is archived, and so
  // is one whose runtime is running idle: the service releases the runtime
  // and archives it once it has exited. unread output is no reason to wait.
  const archiveWait =
    pending.length > 0
      ? 'Answer its pending request before archiving it'
      : state === 'unsupervised'
        ? 'Resume it before archiving it'
        : state === 'starting'
          ? 'Wait for its runtime to start before archiving it'
          : state === 'stopping'
            ? 'Wait for its runtime to stop before archiving it'
            : active
              ? 'Wait for its turn to finish before archiving it'
              : background.length > 0
                ? 'Wait for its background work to finish before archiving it'
                : null
  const reactivate = () => {
    setMenu(false)
    void attempt(() => reactivateConversation(conversation.id, view))
  }
  const archive = () => {
    setMenu(false)
    // archived, the conversation leaves the side panel, and the page goes to
    // its project's, where it is listed under Archived. an idle runtime is
    // released first, so the answer comes once it has exited; a refusal, or
    // a runtime that would not stop, leaves the conversation open with the
    // reason.
    void attempt(() => archiveConversation(conversation.id, view)).then((archived) => {
      if (archived) {
        select({ kind: 'project', id: conversation.project_id })
      }
    })
  }

  const more = (
    <div
      className="more"
      ref={moreRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menu) {
          event.preventDefault()
          setMenu(false)
          moreRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
        }
      }}
    >
      <IconButton icon="more_vert" label="More" aria-haspopup="menu" aria-expanded={menu} onClick={() => setMenu(!menu)} />
      {!archivedAt && !reading && harness?.listsMcp && mcpTrouble(conversation) && <span className="more-mark" role="img" aria-label={mcpTroubleText} title={mcpTroubleText} />}
      {menu && (
        <div className="menu" role="menu">
          {archivedAt ? (
            <MenuItem icon="unarchive" word="Re-activate" disabled={busy} onClick={reactivate} />
          ) : (
            <>
              {mcpItem !== null && !reading && <MenuItem icon="extension" word={mcpItem} disabled={waits !== null} onClick={() => choose('mcp')} />}
              {/* Start is the input panel's control, offered here beside
                  Release and enabled exactly when that control is. */}
              {!reading && (
                <MenuItem
                  icon="power_settings_new"
                  word="Start"
                  why={canStart ? (heldBy ?? undefined) : undefined}
                  disabled={busy || !canStart || heldBy !== null}
                  onClick={() => {
                    setMenu(false)
                    void attempt(() => startRuntime(conversation.id, view))
                  }}
                />
              )}
              {(!reading || state === 'running') && <MenuItem icon="logout" word="Release" disabled={busy || state !== 'running'} onClick={() => choose('release')} />}
              {canResume && (
                <MenuItem
                  icon="play_arrow"
                  word="Resume"
                  disabled={busy}
                  onClick={() => {
                    setMenu(false)
                    void attempt(() => resumeConversation(conversation.id, view))
                  }}
                />
              )}
            </>
          )}
          <MenuItem icon="edit" word={namingTitle} disabled={waits !== null} onClick={() => choose('naming')} />
          {!archivedAt && <MenuItem icon="archive" word="Archive" why={archiveWait ?? undefined} disabled={busy || archiveWait !== null} onClick={archive} />}
          <MenuItem icon="delete" word="Remove from mega" disabled={waits !== null} onClick={() => choose('remove')} />
          <button
            type="button"
            role="menuitemcheckbox"
            aria-checked={showNative}
            title="Show the harness's own events in the history"
            aria-label="Native events"
            className="menu-item"
            disabled={!log?.loaded || (!showNative && !readable)}
            onClick={() => {
              setMenu(false)
              onShowNative(!showNative)
            }}
          >
            <Icon name="visibility" />
            <span className="word">Native events</span>
            <span className="check">{showNative ? <Icon name="check" /> : null}</span>
          </button>
        </div>
      )}
    </div>
  )

  return (
    <div className={`panel-cluster${expanded && !reading ? ' expanded' : ''}`} ref={clusterRef} onFocus={onFocus} onBlur={onBlur}>
      {newer && (
        <div className="newer">
          <IconButton icon="arrow_downward" label="Newer activity below" onClick={onLatest} />
        </div>
      )}
      {docked.length > 0 && (
        <div className="docked">
          {docked.map((request) => (
            <RequestCard key={request.id} conversationId={conversation.id} request={request} owner={owner} keyed={request.id === keyed?.id} held={waits !== null ? '' : stale ? heldWhileStale : null} stopping={stopping ? heldWhileStopping : null} onOrphaned={onOrphaned} />
          ))}
        </div>
      )}
      {error && <p className="error">{error}</p>}
      {delivery?.kind === 'uncertain' && (
        <div className="notice delivery-warning" role="status">
          <span>{delivery.warning}</span>
          <IconButton icon="close" label="Dismiss this warning" onClick={() => settle(conversation.id)} />
        </div>
      )}
      {waits !== null && (
        <p className="muted waits" role="status">
          {waits}
        </p>
      )}
      {reading ? (
        <div className="archived-bar suspended-bar">
          <span className="archived-line">
            <span role="status">
              <a className="plain-link" href={`#/p/${encodeURIComponent(project.id)}`}>
                {project.name}
              </a>{' '}
              {history === 'suspended' ? 'is suspended. This is its history; nothing runs here until the project is resumed.' : pending.length > 0 ? 'is active again, and this conversation is waiting for you. Open it to answer.' : 'is active again. This stays as history until you open the conversation.'}
            </span>
            {archivedAt && <span title={`Archived ${fullTime(archivedAt)}`}> Archived {shortTime(archivedAt)}.</span>}
            {draft !== '' && ' Your draft reply is kept.'}
          </span>
          <span className="archived-actions">
            {history === 'resumed' && <IconButton icon="reply" label="Open conversation" word="Open conversation" onClick={() => select({ kind: 'conversation', id: conversation.id })} />}
            {more}
          </span>
        </div>
      ) : archivedAt ? (
        <div className="archived-bar">
          <span className="archived-line" title={`Archived ${fullTime(archivedAt)}`}>
            Archived {shortTime(archivedAt)}: it takes no prompt until it is re-activated.
          </span>
          <span className="archived-actions">
            <IconButton icon="unarchive" label="Re-activate this conversation" disabled={busy} onClick={reactivate} />
            {more}
          </span>
        </div>
      ) : (
        <>
        {lostProfile && (
          <p className="notice profile-lost" role="status">
            This conversation&apos;s MCP profile, {profile}, is no longer in the machine&apos;s mega.yaml, so it cannot start. Choose another or No profile in More, or put {profile} back and restart mega.
          </p>
        )}
        <ActivityLine conversation={conversation} log={log} stale={stale} />
        <form className="reply" ref={formRef} onSubmit={(event) => void onSend(event)}>
          {expanded && (
            <div
              className="drag-handle"
              role="separator"
              aria-orientation="horizontal"
              aria-label="Resize the reply box"
              title="Drag to resize the reply box"
              tabIndex={0}
              onPointerDown={onDragStart}
              onKeyDown={onDragKey}
            />
          )}
          <textarea
            ref={boxRef}
            rows={1}
            aria-label="Reply"
            title={`Reply: ${replyShortcut} puts the cursor here from anywhere on the page, Escape leaves it for the history, and Ctrl+Enter sends`}
            aria-keyshortcuts="Control+Space"
            placeholder={placeholder}
            value={draft}
            aria-autocomplete="list"
            aria-controls={search.mention && search.paths.length > 0 ? listId : undefined}
            aria-activedescendant={search.mention && search.paths.length > 0 ? `${listId}-${search.selected}` : undefined}
            onChange={(event) => {
              changeDraft(event.target.value)
              if (event.target.value !== '') {
                setExpanded(true)
              }
              search.track()
            }}
            onSelect={search.track}
            onScroll={search.track}
            onBlur={search.close}
            onKeyDown={(event) => {
              // Ctrl+Enter always sends a draft, list or no list; from an
              // empty box it answers the oldest docked approval (allowByKey).
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault()
                if (draft === '') {
                  allowByKey(event.nativeEvent)
                } else {
                  void onSend()
                }
                return
              }
              if (search.onKeyDown(event)) {
                event.preventDefault()
                event.stopPropagation()
                return
              }
              const plain = !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && !event.nativeEvent.isComposing
              // Escape, with the path list closed (it took the key above),
              // leaves the box for the history, so the keys scroll it. the box
              // closes as it would for any press outside, its draft kept.
              if (event.key === 'Escape' && plain) {
                const history = historyOf(clusterRef.current)
                if (history) {
                  event.preventDefault()
                  setExpanded(false)
                  setMenu(false)
                  history.focus({ preventScroll: true })
                }
                return
              }
              // Page Up and Page Down read the history while the box is empty:
              // the reader's own scroll, which ends following the bottom as a
              // wheel does (latest.ts). with a draft they are the box's.
              if ((event.key === 'PageUp' || event.key === 'PageDown') && plain && draft === '') {
                const history = historyOf(clusterRef.current)
                if (history) {
                  event.preventDefault()
                  const page = Math.max(history.clientHeight - (clusterRef.current?.offsetHeight ?? 0), 40) * 0.875
                  history.scrollBy({ top: event.key === 'PageUp' ? -page : page, behavior: 'instant' })
                }
              }
            }}
          />
          <PathList search={search} id={listId} />
          <div className="control-bar">
            <div className="bar-start">
              {/* which harness this conversation runs on, always first. */}
              <HarnessIcon harness={conversation.harness} />
              <IconButton
                type="submit"
                icon="send"
                label={heldBy ?? waits ?? 'Send (Ctrl+Enter)'}
                disabled={busy || sending || blocked || draft.trim() === '' || heldBy !== null}
              />
              {canStart && (
                <IconButton
                  icon="power_settings_new"
                  label={heldBy ?? waits ?? 'Start the runtime on this session, sending nothing'}
                  disabled={busy || heldBy !== null}
                  onClick={() => void attempt(() => startRuntime(conversation.id, view))}
                />
              )}
              {hasRuntime && (active || pending.length > 0) && (
                <IconButton icon="stop" label="Interrupt" disabled={busy} onClick={() => void attempt(() => interruptConversation(conversation.id, view))} />
              )}
              {conversation.sandbox_read_only && (
                <span className="bar-mark read-only-mark" role="img" aria-label={readOnly} title={readOnly}>
                  <Icon name="edit_off" />
                </span>
              )}
              {environmentNote && (
                <span className="bar-mark env-mark" role="img" aria-label={environmentNote} title={environmentNote}>
                  <Icon name="warning_amber" />
                  <span className="word">environment</span>
                </span>
              )}
            </div>
            <div className="bar-identity" title={identity(project.name, conversation.title)}>
              <Types types={conversation.types} />
              <span className="bar-project">{project.name}</span>
              <span className="bar-title">{conversation.title}</span>
            </div>
            <div className="bar-end">
              <ContextMeter conversation={conversation} />
              {/* unsupervised, the request shows, disabled, saying to resume
                  first: it is what the next launch uses, and the service
                  refuses a change until then. */}
              {harness?.permissionModes && (
                <ModeControl
                  mode={conversation.permission_mode_choice ?? ''}
                  disabled={busy || stale || settling || canResume || (state === 'running' && !conversation.permission_mode)}
                  why={canResume ? resumeFirst : undefined}
                  onChange={switchMode}
                />
              )}
              {/* keyed on the stored pair and on being unsupervised, so a
                  draft is dropped there and the stored pair shows. */}
              <ModelControl
                key={`${conversation.model_choice ?? ''}\n${conversation.effort_choice ?? ''}\n${canResume}`}
                conversation={conversation}
                projectId={project.id}
                disabled={busy || stale || settling || canResume || (state === 'running' && !conversation.model)}
                why={canResume ? resumeFirst : undefined}
                onApply={applyModel}
              />
              {more}
            </div>
          </div>
        </form>
        </>
      )}

      {open === 'mcp' && <McpPanel conversation={conversation} owner={owner} busy={busy} onClose={() => setOpen(null)} />}
      {open === 'release' && (
        <Dialog title="Release this conversation" onClose={() => setOpen(null)}>
          {(opened) => (
            <>
            <p>
              Release stops the runtime. The next prompt or Start brings the conversation back on the same session.
              {(active || pending.length > 0) && ' The turn in flight is interrupted first.'}
              {profileOffered(owner.mcpProfiles, profile) && ' While it is stopped, More can change its MCP profile.'}
            </p>
            {piDialogPending && (
              <p className="notice release-pi-dialog">
                A pi dialog is waiting for your answer. pi cannot be stopped politely while it waits, so releasing ends its process, and the
                command the dialog gates does not run. The dialog is recorded as never answered.
              </p>
            )}
            {background.length > 0 && (
              <div className="release-background">
                <p>
                  {background.length === 1 ? '1 background job is' : `${background.length} background jobs are`} running:
                </p>
                <ul>
                  {background.map((job) => (
                    <li key={job.id}>
                      <code>{job.description}</code>
                    </li>
                  ))}
                </ul>
                <p>
                  {conversation.harness === 'claude'
                    ? 'Claude waits for them before it stops, and when they finish it takes one more turn on its own, so the release lasts until then.'
                    : 'Codex is not asked to wait for them. Any still running when it exits are reported in the history.'}
                </p>
              </div>
            )}
            <div className="actions">
              <IconButton
                icon="logout"
                label="Release"
                word="Release"
                disabled={busy || !opened.current || state !== 'running'}
                onClick={() => {
                  setOpen(null)
                  void attempt(() => releaseConversation(conversation.id, opened.view))
                }}
              />
            </div>
            </>
          )}
        </Dialog>
      )}
      {open === 'naming' && (
        <Dialog title={namingTitle} onClose={() => setOpen(null)}>
          {(opened) => (
            <NamingForm
              conversation={conversation}
              types={types}
              held={held}
              waiting={!opened.current || waits !== null}
              onSave={async (name, chosenTypes, contexts) => {
                if (await attempt(() => updateConversation(conversation.id, name, chosenTypes, contexts, opened.view))) {
                  setOpen(null)
                }
              }}
            />
          )}
        </Dialog>
      )}
      {open === 'remove' && (
        <Dialog title="Remove from mega" onClose={() => setOpen(null)}>
          {(opened) => (
            <>
            <p>
              mega forgets this conversation: its own copy of the history and its reading position are deleted. The
              checkout and the native session stay untouched, and the session can be adopted again from the project.
            </p>
            {state === 'unsupervised' && <p className="muted">Resume it first; its runtime may still be working.</p>}
            {state !== 'none' && state !== 'unsupervised' && <p className="muted">Release its runtime first.</p>}
            <div className="actions">
              <IconButton
                icon="delete"
                label="Remove from mega"
                word="Remove"
                disabled={busy || !opened.current || state !== 'none'}
                onClick={() =>
                  void attempt(() => removeConversation(conversation.id, opened.view)).then((removed) => {
                    if (removed) {
                      forget(conversation.id)
                      setOpen(null)
                      onRemoved()
                    }
                  })
                }
              />
            </div>
            </>
          )}
        </Dialog>
      )}
    </div>
  )
}

function ContextMeter({ conversation }: { conversation: Conversation }) {
  const use = conversation.context
  if (!use) return null

  const label = contextLabel(use)
  const title = contextTitle(conversation, use)
  if (!use.window) {
    return <span className="context-use" title={title}>{label}</span>
  }
  const percent = Math.min(100, Math.max(0, use.percent))
  return (
    <span
      className={`context-use context-ring${use.percent >= 80 ? ' context-high' : ''}`}
      role="meter"
      aria-label="Context used"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={label}
      style={{ '--context-share': `${percent}%` } as CSSProperties}
      title={title}
    />
  )
}

// MenuItem is one item of the More menu; why, when given, says why it waits,
// in its title and its accessible description.
function MenuItem({ icon, word, why, disabled, onClick }: { icon: 'power_settings_new' | 'logout' | 'play_arrow' | 'edit' | 'delete' | 'extension' | 'notes' | 'archive' | 'unarchive'; word: string; why?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" role="menuitem" className="menu-item" title={why ? `${word}: ${why}` : word} aria-label={word} aria-description={why} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
      <span className="word">{word}</span>
    </button>
  )
}

// namingTitle is the More menu's item for the name, the types and the
// working contexts, and its dialog's title.
const namingTitle = 'Name, types and contexts'

// NamingForm changes a conversation's name, types and working contexts,
// each saved whole. the name may be empty, and the conversation is then
// called by the rest, as the service works it out; Save waits only when
// nothing would be left to call it by.
function NamingForm({
  conversation,
  types,
  held,
  waiting,
  onSave,
}: {
  conversation: Conversation
  types: string[]
  held: string[]
  // waiting: Save waits, for the machine or for the dialog to be opened
  // again from what is current.
  waiting: boolean
  onSave: (name: string, types: string[], contexts: string[]) => Promise<void>
}) {
  const [name, setName] = useState(conversation.name)
  const [chosenTypes, setChosenTypes] = useState(conversation.types)
  const [contexts, setContexts] = useState(conversation.working_contexts)
  const [draft, setDraft] = useState('')
  const nextContexts = withContext(contexts, draft)
  const same = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i])
  const unchanged = name.trim() === conversation.name && same(names(chosenTypes), conversation.types) && same(nextContexts, conversation.working_contexts)
  const nothing = name.trim() === '' && names(chosenTypes).length === 0 && nextContexts.length === 0
  return (
    <form
      className="dialog-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (!nothing && !unchanged && !waiting) {
          void onSave(name, names(chosenTypes), nextContexts)
        }
      }}
    >
      <label>
        Name
        <input placeholder="Optional" value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <TypeToggles offered={types} kept={conversation.types} chosen={chosenTypes} onChange={setChosenTypes} />
      <ContextsField contexts={contexts} draft={draft} held={held} onChange={setContexts} onDraft={setDraft} />
      {nothing && (
        <p className="muted naming-nothing" role="note">
          Give a name, a type or a working context: a conversation needs one to be called by.
        </p>
      )}
      <div className="actions">
        <IconButton type="submit" icon="check" label="Save the name, types and working contexts" disabled={nothing || unchanged || waiting} />
      </div>
    </form>
  )
}
