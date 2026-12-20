import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { IconButton, type IconName } from './Icon'

// PopOut is an item that opens a small panel beside it: the side panel's
// pop-outs, of which the plan limits are the first. it is not a dialog: it
// covers nothing, holds nothing back, and the page goes on behind it (the
// page's test for a modal dialog, modal.ts, never counts it). it opens
// upward from the side panel's foot, downward from the panel's head, or to
// the right of the rail, level with its item's foot or, beside a ring, its
// heading level with the ring, placed on the page so no column clips it, and
// closes on its own button, Escape, its close control or a press outside it.
// it takes focus as it opens, and gives it back to its button as it closes
// by the keyboard. it keeps whether it is open itself, unless given open and
// onOpenChange, as the tags' control is so that its key can open it; closed
// that way with the focus inside it, it gives the focus back to its button
// too. its item is a glyph, or a face of its own, as a project's ring is;
// its heading is its title, or what heading gives in its place, as a link,
// and beside its close control stand any actions it is given.
export function PopOut({
  icon,
  face,
  label,
  title,
  heading,
  actions,
  side,
  word,
  pressed,
  current,
  className,
  open: given,
  onOpenChange,
  children,
}: {
  // the item's glyph, or, given face, what the item shows in its place, and
  // the item's class.
  icon?: IconName
  face?: { content: ReactNode; className: string }
  // label names the item; title names the panel, and heads it unless
  // heading is given.
  label: string
  title: string
  heading?: ReactNode
  // controls in the heading, before its close control.
  actions?: ReactNode
  // up from the side panel's foot, down from its head, or right of the rail:
  // right, level with the item's foot; beside, with the heading level with
  // the item.
  side: 'up' | 'down' | 'right' | 'beside'
  // a word beside the item's glyph, and whether the item shows as pressed.
  word?: ReactNode
  pressed?: boolean
  // whether a face stands for where the page is, as a selected row does.
  current?: boolean
  className?: string
  open?: boolean
  onOpenChange?: (open: boolean) => void
  children: ReactNode
}) {
  const [own, setOwn] = useState(false)
  const open = given ?? own
  const setOpen = (next: boolean) => (onOpenChange ? onOpenChange(next) : setOwn(next))
  const [place, setPlace] = useState<{ left: number; top?: number; bottom?: number } | null>(null)
  const wrapRef = useRef<HTMLSpanElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  // whether the focus is inside the panel, so a close from outside it, by
  // the key, can give the focus back to the button.
  const focusInside = useRef(false)
  const id = useId()
  const toButton = () => wrapRef.current?.querySelector<HTMLButtonElement>('button')?.focus()

  // closed from outside, by its key, it is placed afresh when it opens again.
  if (!open && place !== null) {
    setPlace(null)
  }

  // its own closes say for themselves where the focus goes: a press outside
  // leaves it where the press puts it.
  const close = (refocus: boolean) => {
    focusInside.current = false
    setOpen(false)
    setPlace(null)
    if (refocus) {
      toButton()
    }
  }

  // placed against the item's button, inside the window: above it, from its
  // left edge; below it, to its right edge; or beside the column it sits in,
  // level with its foot, or with the heading level with the item.
  useLayoutEffect(() => {
    if (!open) {
      if (focusInside.current) {
        focusInside.current = false
        toButton()
      }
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
      const left = side === 'up' ? at.left : side === 'down' ? at.right - width : Math.max(at.right, column) + 6
      const inside = Math.max(6, Math.min(left, window.innerWidth - width - 6))
      if (side === 'down' || side === 'beside') {
        const head = panel.querySelector<HTMLElement>('.pop-out-head')
        const top = side === 'down' ? at.bottom + 6 : at.top + at.height / 2 - (head ? head.offsetTop + head.offsetHeight / 2 : 0)
        // never past the window's foot: it rises only as far as the top.
        setPlace({ left: inside, top: Math.max(6, Math.min(top, window.innerHeight - panel.offsetHeight - 6)) })
        return
      }
      const bottom = side === 'up' ? window.innerHeight - at.top + 6 : window.innerHeight - at.bottom
      // never past the window's top either: a panel taller than the room
      // above an item high on the rail rises only as far as the window allows.
      const highest = window.innerHeight - panel.offsetHeight - 6
      setPlace({ left: inside, bottom: Math.max(6, Math.min(bottom, highest)) })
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

  // a press outside closes it through the latest close, which follows
  // onOpenChange.
  const latestClose = useRef(close)
  useEffect(() => {
    latestClose.current = close
  })
  useEffect(() => {
    if (!open) {
      return
    }
    const onPointer = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        latestClose.current(false)
      }
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [open])

  const item = {
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    onClick: () => (open ? close(false) : setOpen(true)),
  }
  return (
    <span className={`pop-out${className ? ` ${className}` : ''}`} ref={wrapRef}>
      {face !== undefined ? (
        <button type="button" title={label} aria-label={label} aria-current={current ? 'true' : undefined} className={face.className} {...item}>
          {face.content}
        </button>
      ) : (
        icon && <IconButton icon={icon} label={label} word={word} className={pressed ? 'pressed' : undefined} {...item} />
      )}
      {open && (
        <div
          id={id}
          ref={panelRef}
          className={`pop-out-panel pop-out-${side}`}
          role="dialog"
          aria-label={title}
          tabIndex={-1}
          style={place ? { left: place.left, top: place.top, bottom: place.bottom } : { visibility: 'hidden' }}
          onFocus={() => (focusInside.current = true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
              focusInside.current = false
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault()
              event.stopPropagation()
              close(true)
            }
          }}
        >
          <div className="pop-out-head">
            <h2>{heading ?? title}</h2>
            {actions}
            <IconButton icon="close" label={`Close ${title.charAt(0).toLowerCase()}${title.slice(1)}`} onClick={() => close(true)} />
          </div>
          {children}
        </div>
      )}
    </span>
  )
}
