import { useState, useSyncExternalStore } from 'react'
import { ApiError, resumeProject, suspendProject, unanswered, type View } from './api'
import { asSentence } from './harnesses'
import type { Project } from './types'

// a suspended project is put away on its machine: it keeps its place in its
// workspaces and its history, runs nothing, and is left out of the side panel
// and the rail (docs/current/mega.md, "Suspended projects").

// isSuspended is whether a project is reported suspended. a machine whose mega
// is older than suspension says nothing, and its projects are all active.
export const isSuspended = (project: Project | undefined): boolean => project?.suspension === 'suspended'

// useSuspensionSeen is whether what calls it has seen its project suspended.
// it stays true once the project is active again, so nothing left open goes
// back to work because Resume was pressed somewhere else, until the operator
// comes to it anew: visit is another then (selection.ts). a dialog has no
// visits, and is opened again.
export function useSuspensionSeen(suspended: boolean, visit = 0): boolean {
  const [seen, setSeen] = useState<number | null>(suspended ? visit : null)
  let next = seen
  if (suspended) {
    next = visit
  } else if (seen !== visit) {
    next = null
  }
  if (next !== seen) {
    setSeen(next)
  }
  return next !== null
}

// suspendedMeanwhile is what a launch or adoption dialog says from then on.
export const suspendedMeanwhile = 'This project was suspended while this was open, so nothing here is asked or sent. What you typed can be copied. Once the project is resumed, close this and open it again.'

// Asked is a Suspend or a Resume pressed in this tab: on its way, or what came
// of it, said beside the control where the project may not have got there.
// refused is the machine's no: a project that gets there after one was brought
// there by another press, not this. it is
// kept here and not on the page, since a release can take half a minute and
// the page may be left and come back to meanwhile: one is asked at a time.
export interface Asked {
  command: 'suspend' | 'resume'
  sending: boolean
  refused: boolean
  said: string | null
}

const asked = new Map<string, Asked>()
const listeners = new Set<() => void>()

function put(id: string, next: Asked | null) {
  if (next) {
    asked.set(id, next)
  } else {
    asked.delete(id)
  }
  for (const listener of listeners) {
    listener()
  }
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export const useAsked = (id: string): Asked | null => useSyncExternalStore(subscribe, () => asked.get(id) ?? null)

// settleAsked drops what came of a press, once the operator has left the page
// that said it or the project got there. one on its way stays.
export function settleAsked(id: string) {
  if (asked.get(id)?.sending === false) {
    put(id, null)
  }
}

// ask presses Suspend or Resume once, from the view the operator pressed it
// in, and never again on its own. the page says a project is suspended or
// active only as its machine reports it, so an answer is followed by a read,
// and the press is over once that has come. a refusal is the machine's own
// words. an answer lost leaves it unknown whether it was done, which is said.
export async function ask(id: string, command: Asked['command'], machine: string, view: View, refresh: () => Promise<unknown>) {
  if (asked.get(id)?.sending) {
    return
  }
  put(id, { command, sending: true, refused: false, said: null })
  let refused = false
  let said: string | null = null
  try {
    await (command === 'suspend' ? suspendProject : resumeProject)(id, view)
  } catch (failure) {
    const why = unanswered(machine, failure)
    if (why === null) {
      refused = true
      said = `${asSentence(failure instanceof ApiError ? failure.message : String(failure))}.`
    } else {
      said = `Not known whether ${machine} ${command === 'suspend' ? 'suspended' : 'resumed'} this project: ${why}. It is not asked again on its own. The project shows here as ${machine} last reported it.`
    }
  }
  await refresh()
  // kept when it was done too, until the page has shown the project there.
  put(id, { command, sending: false, refused, said })
}
