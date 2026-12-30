import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { isFilterFocus } from '../filter'
import { isSwitcherKey, type View, type Wait } from '../workspaces'
import { dialogOpen } from '../modal'
import { clampWidth, readCollapsed, readWidth, saveCollapsed, saveWidth } from '../prefs'
import type { Selection } from '../selection'
import type { Knowledge, StreamState } from '../stream'
import type { About, Conversation, HarnessStatus, Project, ShutdownGate, Workspace } from '../types'
import type { Waiting } from '../waiting'
import { AboutPanel } from './About'
import { Rail } from './Rail'
import { Sidebar } from './Sidebar'
import { SideFooter } from './SideFooter'
import { SuspendedLink, WorkspaceSwitcher } from './Workspaces'

interface SidePanelProps {
  // the tab's workspace, and what it shows: its projects that are not
  // suspended, which the view has too, their active conversations, the waiting
  // ones among them, and whether a project is in
  // it; the view says how many more wait outside it, for the switcher.
  view: View
  projects: Project[]
  conversations: Conversation[]
  needsYou: string[]
  shows: (projectId: string) => boolean
  // the named workspaces, for the switcher, and what its choices do; and
  // which workspaces need the operator, for its open list alone.
  workspaces: Workspace[]
  needs: ReadonlyMap<string | null, Wait>
  onSwitch: (id: string | null) => void
  // absent on central, which has none to manage yet.
  onManage?: () => void
  onNew?: () => void
  // whether the switcher is open, kept by the page.
  switcherOpen: boolean
  onSwitcherOpen: (open: boolean) => void
  selection: Selection | null
  // whether a switch in the switcher restored the selection (selection.ts),
  // which leaves the tree as the operator left it in that workspace.
  restored: boolean
  streamState: StreamState
  stale: boolean
  loaded: boolean
  knowledge: Knowledge
  // what the page is waiting for while it has no connection or no state.
  waiting: Waiting[]
  onRegister: () => void
  // the rail's New conversation: why it waits for a project, or null, and
  // the launch dialog for the project.
  launchHeld: (project: Project) => string | null
  onLaunch: (projectId: string) => void
  // the rail's count: the next waiting conversation, as Ctrl+/ opens it.
  onNextWaiting: () => void
  // the footer's Search, as Ctrl+Shift+Space opens it.
  onSearch: () => void
  // the shutdown gate, the page's own shutdown, and the gate's controls.
  gate: ShutdownGate | undefined
  shutDownAt: Date | null
  // the page heard mega say its shutdown finished, before contact was lost.
  shutDownHeard: boolean
  gateBusy: boolean
  onArm: () => void
  onCancelShutdown: () => void
  // what the service says of its build, and whether it now serves another
  // interface than this page's.
  about: About | null
  newer: boolean
  // the harnesses as the state last said them, which follows an update
  // without the panel reading the service again.
  harnesses: HarnessStatus[] | undefined
  // the config's types, the filter's toggles.
  types: string[]
  // the machines that have reported nothing since central started, by name.
  unreported: string[]
  // on central's page, no machine is live to register on.
  noneLive: boolean
}

// panelShortcut shows and hides the side panel, as its controls' titles say.
export const panelShortcut = "Ctrl+'"

// isPanelToggle is ctrl+', by physical key so it holds across layouts, from
// anywhere, the reply box included. it needs ctrl, so it never takes a
// keystroke that would type; alt chords are not used, since the operator's
// browser takes them before the page sees them.
function isPanelToggle(event: globalThis.KeyboardEvent): boolean {
  return event.ctrlKey && !event.altKey && !event.metaKey && event.code === 'Quote'
}

// SidePanel is the side panel at the width this browser remembers, resized by
// a handle on its right edge, or collapsed to the rail, by its controls or
// ctrl+'. width and collapse are preferences of this browser, not mega's
// state. ctrl+` puts the cursor in the filter's box, opening the panel
// first from the rail, and does nothing while a dialog is open. ctrl+| opens
// the workspace switcher and puts the cursor in it, below its line on the
// panel or beside the rail, which it leaves collapsed, or closes it; it does
// nothing while a dialog is open or before the state is read.
export function SidePanel(props: SidePanelProps) {
  const [width, setWidth] = useState(readWidth)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [showingAbout, setShowingAbout] = useState(false)
  const aboutPanel = showingAbout && props.about && <AboutPanel about={props.about} harnesses={props.harnesses} newer={props.newer} onClose={() => setShowingAbout(false)} />

  // the switcher closes as the panel collapses or expands, since its item
  // moves.
  const { switcherOpen, onSwitcherOpen: setSwitcherOpen } = props
  const collapse = (next: boolean) => {
    setCollapsed(next)
    saveCollapsed(next)
    setSwitcherOpen(false)
  }

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isPanelToggle(event)) {
        return
      }
      event.preventDefault()
      setCollapsed(!collapsed)
      saveCollapsed(!collapsed)
      setSwitcherOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [collapsed, setSwitcherOpen])

  // the filter's box, and whether its key is waiting for it: from the rail
  // the box is there a render after the panel opens.
  const filterInput = useRef<HTMLInputElement>(null)
  const focusFilter = useRef(false)
  // the box is not there before the state is read or while there are no
  // projects, and then the key does nothing, now or later.
  const toFilter = () => {
    if (focusFilter.current) {
      focusFilter.current = false
      filterInput.current?.focus()
      filterInput.current?.select()
    }
  }
  useEffect(toFilter)
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isFilterFocus(event)) {
        return
      }
      event.preventDefault()
      if (dialogOpen()) {
        return
      }
      focusFilter.current = true
      if (collapsed) {
        setCollapsed(false)
        saveCollapsed(false)
      } else {
        toFilter()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [collapsed])

  const loaded = props.loaded
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isSwitcherKey(event)) {
        return
      }
      event.preventDefault()
      if (dialogOpen() || !loaded) {
        return
      }
      setSwitcherOpen(!switcherOpen)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [loaded, switcherOpen, setSwitcherOpen])

  const onDragStart = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    const startX = event.clientX
    const startWidth = width
    const target = event.currentTarget
    target.setPointerCapture(event.pointerId)
    let latest = startWidth
    const move = (e: globalThis.PointerEvent) => {
      latest = clampWidth(startWidth + e.clientX - startX)
      setWidth(latest)
    }
    const up = () => {
      target.removeEventListener('pointermove', move)
      target.removeEventListener('pointerup', up)
      saveWidth(latest)
    }
    target.addEventListener('pointermove', move)
    target.addEventListener('pointerup', up)
  }
  const onDragKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === 'ArrowRight' ? 16 : event.key === 'ArrowLeft' ? -16 : 0
    if (step) {
      event.preventDefault()
      const next = clampWidth(width + step)
      setWidth(next)
      saveWidth(next)
    }
  }

  const footer = <SideFooter {...props} collapsed={collapsed} onToggle={() => collapse(!collapsed)} onAbout={() => setShowingAbout(true)} />
  const switcher = loaded && (
    <WorkspaceSwitcher
      workspaces={props.workspaces}
      view={props.view}
      needs={props.needs}
      stale={props.stale}
      rail={collapsed}
      open={switcherOpen}
      onOpenChange={setSwitcherOpen}
      onSwitch={props.onSwitch}
      onManage={props.onManage}
      onNew={props.onNew}
    />
  )
  let empty: ReactNode = props.view.id !== null ? 'no projects here.' : props.unreported.length > 0 ? null : 'no projects yet.'
  if (props.view.projects.length > 0) {
    empty = (
      <>
        no active projects. <SuspendedLink>Find suspended projects</SuspendedLink>
      </>
    )
  }
  if (collapsed) {
    return (
      <div className="side collapsed">
        <Rail {...props} waits={props.view.waits} switcher={switcher} footer={footer} onExpand={() => collapse(false)} />
        {aboutPanel}
      </div>
    )
  }
  return (
    <div className="side" style={{ width }}>
      <Sidebar {...props} workspace={props.view.id} unavailable={props.view.unavailable} switcher={switcher} empty={empty} footer={footer} filterInput={filterInput} />
      {aboutPanel}
      <div
        className="side-handle"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize the side panel"
        title="Drag to resize the side panel"
        aria-valuenow={width}
        aria-valuemin={200}
        aria-valuemax={480}
        tabIndex={0}
        onPointerDown={onDragStart}
        onKeyDown={onDragKey}
      />
    </div>
  )
}
