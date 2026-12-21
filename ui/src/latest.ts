import { useCallback, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { parseHash } from './selection'

// how far from the bottom still counts as at the bottom, for rounding and for
// the last line settling.
const slack = 32

// the main column is what scrolls; a conversation is one element inside it.
function scrollerOf(content: HTMLElement | null): HTMLElement | null {
  return content?.closest<HTMLElement>('.main') ?? null
}

// where the view was left last, by a scroll the page read or by mega's own
// move, per scrolling column. a scroll event that finds the view higher than
// this was the reader's: mega moves a following view only through place,
// which records where it put it, so a stale scroll event queued by one of
// mega's own moves finds the view where mega left it.
const left = new WeakMap<HTMLElement, number>()

// place moves the view as mega does, to top, and records where it ended:
// every move of mega's own goes through it. a move to the end of a column
// whose content has shrunk lands higher than the view was, which the scroll
// event it queues must not read as the reader's.
export function place(scroller: HTMLElement, top: number) {
  scroller.scrollTop = top
  left.set(scroller, scroller.scrollTop)
}

function atBottom(scroller: HTMLElement): boolean {
  return scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= slack
}

// where a conversation's view was left as the pane turned to a Ranger
// (RangerPane), by conversation: whether it followed the newest output, the
// first row in view and how far below the column's top it stood, and the
// activity it had seen. the conversation is shown there again the next time
// it opens, and only then.
const parked = new Map<string, { following: boolean; seq: string; offset: number; activity: string }>()

// park notes where a conversation's view is as the pane leaves it for a
// Ranger, and forgets it as the pane leaves it for anything else.
function park(id: string, content: HTMLElement, scroller: HTMLElement, following: boolean, activity: string) {
  if (parseHash()?.kind !== 'ranger') {
    parked.delete(id)
    return
  }
  const top = scroller.getBoundingClientRect().top
  const rows = content.querySelectorAll<HTMLElement>('.events [data-seq]')
  const first = [...rows].find((row) => row.getBoundingClientRect().bottom > top)
  parked.set(id, { following, seq: first?.dataset.seq ?? '', offset: first ? first.getBoundingClientRect().top - top : 0, activity })
}

// unpark moves the view back to where it was parked, when it did not follow
// and that row is shown, and gives the activity seen then if it did.
function unpark(id: string, content: HTMLElement, scroller: HTMLElement): string | null {
  const was = parked.get(id)
  parked.delete(id)
  if (!was || was.following) {
    return null
  }
  const row = content.querySelector<HTMLElement>(`.events [data-seq="${was.seq}"]`)
  if (!row) {
    return null
  }
  place(scroller, scroller.scrollTop + row.getBoundingClientRect().top - scroller.getBoundingClientRect().top - was.offset)
  return was.activity
}

// moveToLatest scrolls to the newest activity and reports whether the view
// ended at the bottom. pending request cards are docked in the input panel,
// which stays in view, so the bottom of the history is all there is to reach.
function moveToLatest(scroller: HTMLElement): boolean {
  place(scroller, scroller.scrollHeight)
  return atBottom(scroller)
}

// useLatest keeps an open conversation at its newest activity. content is the
// conversation's element inside the scrolling main column, and dock the input
// panel pinned to its foot. the view starts at the top, so nothing carries
// over from whatever was shown before; once the history has loaded it moves to
// the newest event, unless the conversation, id, was left scrolled up for a
// Ranger, when it goes back to the passage it was left at (parked), and
// follows nothing until then; pending request cards are docked in the input
// panel, always in view. after that, new activity (a change in activity) is
// followed only while the view is at the bottom: a reader who scrolled up
// stays put, and newer is true until they return, by scrolling or through
// toLatest.
//
// the dock changes height with no new activity: the activity line appears as
// a turn starts, a request docks or leaves, the reply box opens, closes or
// grows. while the view follows the bottom, any change in the dock's size, or
// in the scrolling column's, keeps it at the bottom; a reader who scrolled up
// is not moved.
//
// following is the one reckoning of whether the view follows. it ends when
// a scroll event finds the view higher than where it was left last (left)
// and not at the bottom: a move up that was not mega's, whatever made it, a
// wheel, a key, the scrollbar, a touch, the find bar. nothing else ends it:
// content growing under the view moves nothing, so the scroll event queued
// by mega's own pin and read after the content grew, which once found the
// view off the bottom and ended following for good, finds it where mega
// left it and ends nothing. once the history is placed, it begins whenever a
// scroll finds the view at the bottom, however it got there. it is set by
// scrolling alone, so it still
// holds the state from before the dock changed, which fires no scroll event,
// and a tall docked request cannot read as having scrolled away.
//
// onFollowing hears each change in following, and its value as the
// conversation opens: the page reads a conversation only while its view
// follows the newest output (App), so this one reckoning is also what says
// the newest output is on screen.
export function useLatest(
  id: string,
  content: RefObject<HTMLElement | null>,
  dock: RefObject<HTMLElement | null>,
  loaded: boolean,
  activity: string,
  onFollowing?: (following: boolean) => void,
) {
  // a conversation parked up the page opens not following, so that nothing
  // reads it before its history loads and the passage is restored.
  const following = useRef(parked.get(id)?.following !== false)
  const seen = useRef<string | null>(null)
  const [newer, setNewer] = useState(false)
  // the newest onFollowing, which is a new function each render.
  const heard = useRef(onFollowing)
  useLayoutEffect(() => {
    heard.current = onFollowing
  })
  // follow sets following, and says so when it changes.
  const follow = useCallback((now: boolean) => {
    const was = following.current
    following.current = now
    if (now !== was) {
      heard.current?.(now)
    }
  }, [])
  useLayoutEffect(() => {
    heard.current?.(following.current)
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollerOf(content.current)
    if (!scroller) {
      return
    }
    place(scroller, 0)
    const onScroll = () => {
      const top = scroller.scrollTop
      const higher = top < (left.get(scroller) ?? top) - 1
      left.set(scroller, top)
      // until the history has loaded and been moved to, the column is not the
      // conversation's yet, and its bottom says nothing.
      if (seen.current === null) {
        return
      }
      if (atBottom(scroller)) {
        follow(true)
        setNewer(false)
      } else if (higher) {
        follow(false)
      }
    }
    scroller.addEventListener('scroll', onScroll, { passive: true })
    const shown = content.current
    return () => {
      scroller.removeEventListener('scroll', onScroll)
      // a layout effect's cleanup runs before its elements leave the page,
      // so the rows are still where the reader left them.
      if (shown && seen.current !== null) {
        park(id, shown, scroller, following.current, seen.current)
      }
    }
  }, [id, content, follow])

  useLayoutEffect(() => {
    const scroller = scrollerOf(content.current)
    if (!content.current || !scroller || !loaded || seen.current === activity) {
      return
    }
    const first = seen.current === null
    seen.current = activity
    let below = false
    if (first) {
      // back at a parked passage, activity since it was parked is newer, as
      // it is for a reader who stayed.
      const was = unpark(id, content.current, scroller)
      if (was === null) {
        follow(moveToLatest(scroller))
      } else {
        follow(false)
        below = was !== activity
      }
    } else if (following.current) {
      place(scroller, scroller.scrollHeight)
    } else {
      below = true
    }
    if (below) {
      setNewer(true)
    }
  }, [id, content, loaded, activity, follow])

  // a ResizeObserver's callbacks run after layout and before paint, so the
  // re-pin lands in the same frame as the change: no line slides under the
  // dock and back. its first callback, as observing begins, pins nothing
  // until the history has loaded and been moved to.
  useLayoutEffect(() => {
    const scroller = scrollerOf(content.current)
    const panel = dock.current
    if (!scroller || !panel) {
      return
    }
    const observer = new ResizeObserver(() => {
      if (seen.current !== null && following.current) {
        place(scroller, scroller.scrollHeight)
      }
    })
    observer.observe(panel)
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [content, dock])

  const toLatest = () => {
    const scroller = scrollerOf(content.current)
    if (content.current && scroller) {
      follow(moveToLatest(scroller))
    }
    setNewer(false)
  }

  // isFollowing tells the input panel whether the view follows the bottom, so
  // it keeps the reader's place only when it does not. it is the same
  // function for the conversation's life.
  const isFollowing = useCallback(() => following.current, [])

  return { newer, toLatest, isFollowing }
}
