import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { Place } from './api'

// threshold is how far the pointer travels, in pixels, before a press on a row
// becomes a drag, so a click stays a click.
const threshold = 5

// Landing is where a drop would put the dragged conversation: just before or
// just after a sibling in its list.
export interface Landing {
  target: string
  place: 'before' | 'after'
}

// landingAt is where a drop at (x, y) lands among the rows of one list, each
// an li naming its conversation in data-conversation: before or
// after the row under the pointer, by its half. it is null outside the list's
// box, across as well as down, so a row taken out into the main pane lands
// nowhere, and where the drop would leave the order as it is. only the part of
// the list the projects' scrolling region shows counts, so a pointer over the
// footer lands on no row hidden beneath it; and since the line is drawn on a
// row's edge, a row whose edge the region cuts off, by more than a pixel's
// rounding, takes no drop there.
function landingAt(list: HTMLElement, id: string, x: number, y: number): Landing | null {
  const box = list.getBoundingClientRect()
  const shown = (list.closest('.project-scroll') ?? list).getBoundingClientRect()
  if (x < box.left || x > box.right || y < Math.max(box.top, shown.top) || y > Math.min(box.bottom, shown.bottom)) {
    return null
  }
  const rows = [...list.querySelectorAll<HTMLElement>(':scope > li[data-conversation]')]
  if (rows.length === 0) {
    return null
  }
  let index = rows.findIndex((row) => y < row.getBoundingClientRect().bottom)
  if (index < 0) {
    index = rows.length - 1
  }
  const rect = rows[index].getBoundingClientRect()
  const place = y < rect.top + rect.height / 2 ? 'before' : 'after'
  if ((place === 'before' && rect.top < shown.top - 1) || (place === 'after' && rect.bottom > shown.bottom + 1)) {
    return null
  }
  const from = rows.findIndex((row) => row.dataset.conversation === id)
  if (index === from || (place === 'after' && index === from - 1) || (place === 'before' && index === from + 1)) {
    return null
  }
  return { target: rows[index].dataset.conversation!, place }
}

// useReorder drags a conversation's row within its own list, which the caller
// names: a working context's in a project, or the project's own. a
// conversation may have a row in several, and only the one pressed is
// dragged. a press that travels past the threshold is a drag: the row being
// moved and where it would land are shown while it lasts, Escape abandons it,
// and a release over that list sends the move; one anywhere else sends
// nothing. one rule
// serves the line and the move: landingAt, from where the pointer is and the
// rows as they are now. so the line follows the pointer, and the panel
// scrolling under a still pointer, and the release reckons the landing again
// from where it happens. the order shown is only ever the confirmed one, which
// the workspace read brings back. the click that ends a drag opens nothing, so
// the selection stays where it was.
export function useReorder(move: (id: string, place: Place) => void) {
  const [dragging, setDragging] = useState<{ id: string; list: string } | null>(null)
  const [landing, setLanding] = useState<Landing | null>(null)
  const dropped = useRef(false)
  const stopping = useRef<(() => void) | null>(null)
  useEffect(() => () => stopping.current?.(), [])

  const onPointerDown = (event: PointerEvent<HTMLElement>, id: string, listName: string) => {
    if (event.button !== 0 || !event.isPrimary) {
      return
    }
    const list = event.currentTarget.closest('ul')
    if (!list || list.querySelectorAll(':scope > li[data-conversation]').length < 2) {
      return
    }
    stopping.current?.()
    const startX = event.clientX
    const startY = event.clientY
    let active = false
    let abandoned = false
    // where the pointer was last seen, for a scroll that moves the rows under it.
    let lastX = startX
    let lastY = startY
    const clear = () => {
      setDragging(null)
      setLanding(null)
    }
    const onMove = (e: globalThis.PointerEvent) => {
      if (abandoned) {
        return
      }
      if (!active) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) < threshold) {
          return
        }
        active = true
        setDragging({ id, list: listName })
      }
      lastX = e.clientX
      lastY = e.clientY
      setLanding(landingAt(list, id, lastX, lastY))
    }
    // a scroll moves the rows under a pointer that stays put, so the line is
    // reckoned again where the pointer was last seen.
    const onScroll = () => {
      if (active && !abandoned) {
        setLanding(landingAt(list, id, lastX, lastY))
      }
    }
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && active && !abandoned) {
        e.preventDefault()
        e.stopPropagation()
        abandoned = true
        clear()
      }
    }
    const onUp = (e: globalThis.PointerEvent) => {
      stop()
      if (!active) {
        return
      }
      // the click this release makes, if it makes one, comes before the
      // timer: it is the drag's, and opens nothing.
      dropped.current = true
      window.setTimeout(() => {
        dropped.current = false
      }, 0)
      clear()
      const at = abandoned ? null : landingAt(list, id, e.clientX, e.clientY)
      if (at) {
        move(id, at.place === 'before' ? { before: at.target } : { after: at.target })
      }
    }
    const onCancel = () => {
      stop()
      clear()
    }
    const stop = () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('scroll', onScroll, true)
      stopping.current = null
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('keydown', onKey, true)
    // capturing, since a scroll of the panel does not bubble.
    window.addEventListener('scroll', onScroll, true)
    stopping.current = stop
  }

  // endsDrag is whether a click on a row is the end of a drag, not a choice.
  const endsDrag = () => dropped.current

  return { dragging, landing, onPointerDown, endsDrag }
}
