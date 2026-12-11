import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { isFilterFocus } from '../filter'
import { heldTags, isTagsKey } from '../tags'
import { dialogOpen } from '../modal'
import { clampWidth, readCollapsed, readWidth, saveCollapsed, saveWidth } from '../prefs'
import type { Selection } from '../selection'
import type { Knowledge, StreamState } from '../stream'
import type { About, Conversation, HarnessStatus, Project, ShutdownGate } from '../types'
import type { Waiting } from '../waiting'
import { AboutPanel } from './About'
import { Rail } from './Rail'
import { Sidebar } from './Sidebar'
import { SideFooter } from './SideFooter'

interface SidePanelProps {
  projects: Project[]
  conversations: Conversation[]
  needsYou: string[]
  selection: Selection | null
  streamState: StreamState
  stale: boolean
  loaded: boolean
  knowledge: Knowledge
  // what the page is waiting for while it has no connection or no workspace.
  waiting: Waiting[]
  onRegister: () => void
  // the rail's count: the next waiting conversation, as Ctrl+/ opens it.
  onNextWaiting: () => void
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
  // the harnesses as the workspace last said them, which follows an update
  // without the panel reading the service again.
  harnesses: HarnessStatus[] | undefined
  // the config's types, the filter's toggles.
  types: string[]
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
// ctrl+'. width and collapse are preferences of this browser, not workspace
// state. ctrl+` puts the cursor in the filter's box, opening the panel
// first from the rail, and does nothing while a dialog is open. ctrl+| opens
// the tags' pop-out and puts the cursor in it, opening the panel first from
// the rail, or closes it; it does nothing while a dialog is open, and
// nothing, now or later, while there is no control.
export function SidePanel(props: SidePanelProps) {
  const [width, setWidth] = useState(readWidth)
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const [showingAbout, setShowingAbout] = useState(false)
  const aboutPanel = showingAbout && props.about && <AboutPanel about={props.about} harnesses={props.harnesses} newer={props.newer} onClose={() => setShowingAbout(false)} />

  // whether the tags' pop-out is open: here, so that its key reaches it.
  // it is open only while its control is there.
  const [tagsOpen, setTagsOpen] = useState(false)
  const hasTagsControl = props.loaded && heldTags(props.projects).length > 0
  if (tagsOpen && (collapsed || !hasTagsControl)) {
    setTagsOpen(false)
  }

  const collapse = (next: boolean) => {
    setCollapsed(next)
    saveCollapsed(next)
  }

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isPanelToggle(event)) {
        return
      }
      event.preventDefault()
      setCollapsed(!collapsed)
      saveCollapsed(!collapsed)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [collapsed])

  // the filter's box, and whether its key is waiting for it: from the rail
  // the box is there a render after the panel opens.
  const filterInput = useRef<HTMLInputElement>(null)
  const focusFilter = useRef(false)
  // the box is not there before the workspace is read or while there are no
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

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (!isTagsKey(event)) {
        return
      }
      event.preventDefault()
      if (dialogOpen() || !hasTagsControl) {
        return
      }
      if (collapsed) {
        setCollapsed(false)
        saveCollapsed(false)
        setTagsOpen(true)
      } else {
        setTagsOpen((open) => !open)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [collapsed, hasTagsControl])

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
  if (collapsed) {
    return (
      <div className="side collapsed">
        <Rail {...props} footer={footer} onExpand={() => collapse(false)} />
        {aboutPanel}
      </div>
    )
  }
  return (
    <div className="side" style={{ width }}>
      <Sidebar {...props} footer={footer} filterInput={filterInput} tagsOpen={tagsOpen} onTagsOpen={setTagsOpen} />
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
