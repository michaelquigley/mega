import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconButton, type IconName } from './Icon'

// PopOut is an item that opens a small panel beside it: the side panel's
// pop-outs, of which the plan limits are the first. it is not a dialog: it
// covers nothing, holds nothing back, and the page goes on behind it (the
// page's test for a modal dialog, modal.ts, never counts it). it opens
// upward from the side panel's foot, or to the right of the rail, placed on
// the page so no column clips it, and closes on its own button, Escape,
// its close control or a press outside it. it takes focus as it opens, and
// gives it back to its button as it closes by the keyboard.
export function PopOut({
  icon,
  label,
  title,
  side,
  className,
  children,
}: {
  icon: IconName
  // label names the item; title heads the panel.
  label: string
  title: string
  // up from the side panel's foot, or right of the rail.
  side: 'up' | 'right'
  className?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [place, setPlace] = useState<{ left: number; bottom: number } | null>(null)
  const wrapRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const id = useId()

  const close = (refocus: boolean) => {
    setOpen(false)
    setPlace(null)
    if (refocus) {
      wrapRef.current?.querySelector<HTMLButtonElement>('button')?.focus()
    }
  }

  // placed against the item's button, inside the window: above it, from its
  // left edge, or beside the column it sits in, level with its foot.
  useLayoutEffect(() => {
    if (!open) {
      return
    }
    const measure = () => {
      const button = wrapRef.current?.querySelector('button')
      const panel = panelRef.current
      if (!button || !panel) {
        return
      }
      const at = button.getBoundingClientRect()
      const width = panel.offsetWidth
      // beside the column the item sits in, the rail, not over its edge.
      const column = wrapRef.current?.closest('nav')?.getBoundingClientRect().right ?? at.right
      const left = side === 'up' ? at.left : Math.max(at.right, column) + 6
      const bottom = side === 'up' ? window.innerHeight - at.top + 6 : window.innerHeight - at.bottom
      // never past the window's top either: a panel taller than the room
      // above an item high on the rail rises only as far as the window allows.
      const highest = window.innerHeight - panel.offsetHeight - 6
      setPlace({ left: Math.max(6, Math.min(left, window.innerWidth - width - 6)), bottom: Math.max(6, Math.min(bottom, highest)) })
    }
    measure()
    // and again as the panel grows or shrinks with what it shows.
    const sized = new ResizeObserver(measure)
    if (panelRef.current) {
      sized.observe(panelRef.current)
    }
    window.addEventListener('resize', measure)
    return () => {
      sized.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [open, side])

  // focus moves in once the panel is placed: until then it is hidden, and a
  // hidden element takes no focus.
  const placed = place !== null
  useEffect(() => {
    if (open && placed) {
      panelRef.current?.focus({ preventScroll: true })
    }
  }, [open, placed])

  useEffect(() => {
    if (!open) {
      return
    }
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        close(false)
      }
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  return (
    <span className={`pop-out${className ? ` ${className}` : ''}`} ref={wrapRef}>
      <IconButton icon={icon} label={label} aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => (open ? close(false) : setOpen(true))} />
      {open && (
        <div
          id={id}
          ref={panelRef}
          className={`pop-out-panel pop-out-${side}`}
          role="dialog"
          aria-label={title}
          tabIndex={-1}
          style={place ? { left: place.left, bottom: place.bottom } : { visibility: 'hidden' }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              close(true)
            }
          }}
        >
          <div className="pop-out-head">
            <h2>{title}</h2>
            <IconButton icon="close" label={`Close ${title.toLowerCase()}`} onClick={() => close(true)} />
          </div>
          {children}
        </div>
      )}
    </span>
  )
}
