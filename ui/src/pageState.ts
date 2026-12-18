import { createContext } from 'react'

export const PageStale = createContext(false)

// StoppedAt is when the machine that owns this part of the page went out of
// reach, in milliseconds, or null: the clock there stands still from then.
export const StoppedAt = createContext<number | null>(null)

export const LAST_KNOWN_STATEMENT = 'Showing last known status.'
