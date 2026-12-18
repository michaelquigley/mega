import { useSyncExternalStore } from 'react'
import { ApiError } from './api'

// drafts stay in the browser, per conversation, and never reach the service.
// they live in this tab's memory only, under the conversation's id as the
// page has it, so they survive collapsing the box, switching conversations
// and reconnects, and go with the page when its sign-in ends (central.ts).
//
// beside each draft is what is known of the last prompt sent from it: on its
// way, or sent with its answer lost, so that whether it arrived is not known.
// a refusal is the service's own answer, which the panel shows as any other.

export type Delivery = { kind: 'sending' } | { kind: 'uncertain'; warning: string }

export interface Kept {
  text: string
  delivery: Delivery | null
}

interface Entry extends Kept {
  // edits counts changes to the text, so that a send's answer clears only the
  // text it sent, never a newer edit.
  edits: number
}

const kept = new Map<string, Entry>()
const listeners = new Set<() => void>()
const empty: Entry = { text: '', delivery: null, edits: 0 }

function put(id: string, entry: Entry) {
  if (entry.text === '' && entry.delivery === null) {
    kept.delete(id)
  } else {
    kept.set(id, entry)
  }
  for (const listener of listeners) {
    listener()
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const keptFor = (id: string): Kept => kept.get(id) ?? empty

// useKept is a conversation's draft and its delivery, kept current whichever
// conversation is open when an answer comes.
export const useKept = (id: string): Kept => useSyncExternalStore(subscribe, () => keptFor(id))

export function edit(id: string, text: string) {
  const was = kept.get(id) ?? empty
  put(id, { ...was, text, edits: was.edits + 1 })
}

// forget drops a conversation's draft and what is known of its delivery, as
// when the conversation is removed.
export function forget(id: string) {
  put(id, empty)
}

// settle drops what is known of the last delivery, the draft kept: the
// operator has seen to it.
export function settle(id: string) {
  const was = kept.get(id) ?? empty
  put(id, { ...was, delivery: null })
}

// send delivers a prompt from a conversation's draft once, and never again on
// its own account. while it is on its way, Send waits, whichever conversation
// is open. an acceptance clears the draft only if it has not been edited
// since; a refusal keeps it and is thrown; an answer lost keeps it, with a
// warning (lost) that stays until the next send or until it is settled.
// accepted says whether the draft was cleared.
export async function send(id: string, deliver: () => Promise<unknown>, lost: (failure: unknown) => string | null): Promise<{ accepted: boolean; cleared: boolean }> {
  const was = kept.get(id) ?? empty
  if (was.delivery?.kind === 'sending') {
    return { accepted: false, cleared: false }
  }
  const edits = was.edits
  put(id, { ...was, delivery: { kind: 'sending' } })
  try {
    await deliver()
  } catch (failure) {
    const now = kept.get(id) ?? empty
    const warning = lost(failure)
    put(id, { ...now, delivery: warning === null ? null : { kind: 'uncertain', warning } })
    if (warning === null) {
      throw failure
    }
    return { accepted: false, cleared: false }
  }
  const now = kept.get(id) ?? empty
  const cleared = now.edits === edits
  put(id, { ...now, text: cleared ? '' : now.text, delivery: null })
  return { accepted: true, cleared }
}

// lostOn is the warning for a prompt whose fate is not known, naming the
// machine it was meant for and, where it is known, the link that lost its
// answer, or the harness that has not confirmed it; null for a failure that
// is a refusal, after which nothing was done.
export function lostOn(machine: string, harness: string, failure: unknown): string | null {
  let why: string
  if (failure instanceof ApiError && failure.code === 'prompt_unconfirmed') {
    return `Not known whether ${harness} took this prompt: ${machine} recorded it, and ${harness} has not confirmed it. Check the conversation before sending it again.`
  }
  if (!(failure instanceof ApiError)) {
    why = 'the connection to the page was lost before the answer came'
  } else if (failure.code === 'outcome_unknown') {
    why = `its answer was lost on the way from ${machine} to central`
  } else if (failure.code === 'unreadable' || failure.code === 'unknown') {
    // unknown is an error with no code of mega's, which is no answer of mega's.
    why = 'what came back was not its answer'
  } else {
    return null
  }
  return `Not known whether ${machine} took this prompt: ${why}. Check the conversation before sending it again.`
}
