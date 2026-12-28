import { createContext, useContext, useState } from 'react'
import type { View } from './api'
import { onCentral } from './central'
import type { Environment, HarnessStatus, McpProfile, State } from './types'

// the machines behind the page. on central's page a project belongs to the
// environment its owner names; a standalone mega is the one machine itself,
// always live, and goes unnamed.

// Owner is a machine as the page stands by it now.
export interface Owner {
  // absent on a standalone page.
  name?: string
  // live says what is shown of it is current. otherwise it is last known,
  // and lost is when it stopped being current, in milliseconds.
  live: boolean
  lost: number | null
  // connected is whether its link to central is up, as the report shown says,
  // or null when the page has heard of a break that report predates.
  connected: boolean | null
  // waits says why every command to it waits, or null.
  waits: string | null
  // view is what an action asked of it now carries (api.ts): on central's
  // page this run and its generation, only while it is live. a standalone
  // page has none.
  view: View
  harnesses?: HarnessStatus[]
  types: string[]
  // its MCP profiles, absent where its mega was built before them, and the
  // one it suggests.
  mcpProfiles?: McpProfile[]
  mcpDefault?: string
}

// Standing is the newest generation heard of a machine, in a state read or on
// the stream, and since when it has been out of reach, null while it is live.
export interface Standing {
  generation: number
  lost: number | null
}

export type Standings = ReadonlyMap<string, Standing>

// heard is the standings once something is heard of a machine at a
// generation: live only from a state read that says so. central advances the
// generation as a machine stops being live, so within one it can only become
// live. whatever else is said of that generation is older, whichever way it
// came and however late. what changes nothing returns the same map.
export function heard(standings: Standings, id: string, generation: number, live: boolean, at: number): Standings {
  const was = standings.get(id)
  if (was && (generation < was.generation || (generation === was.generation && (!live || was.lost === null)))) {
    return standings
  }
  return new Map(standings).set(id, { generation, lost: live ? null : (was?.lost ?? at) })
}

const standalone: Owner = { live: true, lost: null, connected: true, waits: null, view: undefined, types: [] }

// OwnerOf finds a project's machine by its owner.
export type OwnerOf = (id: string | undefined) => Owner

// ownersOf is the lookup for a state: on a standalone page the service's own
// fields, whatever is asked.
export function ownersOf(state: State | null, standings: Standings): OwnerOf {
  const local: Owner = { ...standalone, harnesses: state?.harnesses, types: state?.types ?? [], mcpProfiles: state?.mcp_profiles, mcpDefault: state?.mcp_default }
  const owners = new Map((state?.environments ?? []).map((environment) => [environment.id, ownerFrom(environment, standings.get(environment.id), state?.run)]))
  return (id) => (id === undefined ? local : owners.get(id)) ?? local
}

function ownerFrom(environment: Environment, standing: Standing | undefined, run: string | undefined): Owner {
  const { name, harnesses, types, mcp_profiles: mcpProfiles, mcp_default: mcpDefault } = environment
  const live = standing?.lost === null
  const connected = standing && environment.generation < standing.generation ? null : environment.connected
  let waits = null
  if (environment.stopping) {
    waits = `Central has asked ${name} to shut down; every command to it waits for the outcome.`
  } else if (connected === null) {
    waits = `Waiting for ${name}'s next report. What is shown is last known.`
  } else if (!live) {
    waits = connected ? `Catching up with ${name}.` : `${name} is offline. What is shown is last known.`
  }
  // a view that is not live has none: what is opened from it has nothing to
  // act with, and is opened again once the machine is live.
  const view = live && run !== undefined && standing ? `${run}.${standing.generation}` : undefined
  return { name, live, lost: standing?.lost ?? null, connected, waits, view, harnesses, types, mcpProfiles, mcpDefault }
}

// Owners gives the page's lookup to what it shows.
export const Owners = createContext<OwnerOf>(() => standalone)

// Viewing is the view of the machine that owns what is shown (Owned), which
// what it does carries; null for what no machine owns.
export const Viewing = createContext<{ view: View } | null>(null)

// Opened is the view a dialog or form was opened from: what it asks carries
// that view, never a newer one, and current says it is still the machine's
// view now. once a newer report has come, what it shows may not stand: it
// acts no more and is opened again. a standalone page is always current.
export interface Opened {
  view: View
  current: boolean
}

// useOpened keeps the view at the moment the caller mounted, which for a
// dialog is when it opened. what no machine owns, central's own, is always
// current.
export function useOpened(): Opened {
  const owned = useContext(Viewing)
  const now = owned?.view
  const [view] = useState(now)
  return { view, current: !onCentral || owned === null || (view !== undefined && view === now) }
}

// movedOn is what a dialog says once it is no longer current.
export const movedOn = 'This was opened from an earlier report of its machine. Close it and open it again to act on what is current.'

// placed is a project's name with its machine's, where that has one.
export const placed = (project: string, owner: Owner) => (owner.name === undefined ? project : `${project} on ${owner.name}`)
