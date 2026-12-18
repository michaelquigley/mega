import { createContext } from 'react'
import { readOnly } from './central'
import type { Environment, HarnessStatus, State } from './types'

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
  harnesses?: HarnessStatus[]
  types: string[]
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

const standalone: Owner = { live: true, lost: null, connected: true, waits: null, types: [] }

// OwnerOf finds a project's machine by its owner.
export type OwnerOf = (id: string | undefined) => Owner

// ownersOf is the lookup for a state: on a standalone page the service's own
// fields, whatever is asked.
export function ownersOf(state: State | null, standings: Standings): OwnerOf {
  const local: Owner = { ...standalone, harnesses: state?.harnesses, types: state?.types ?? [] }
  const owners = new Map((state?.environments ?? []).map((environment) => [environment.id, ownerFrom(environment, standings.get(environment.id))]))
  return (id) => (id === undefined ? local : owners.get(id)) ?? local
}

function ownerFrom(environment: Environment, standing: Standing | undefined): Owner {
  const { name, harnesses, types } = environment
  const live = standing?.lost === null
  const connected = standing && environment.generation < standing.generation ? null : environment.connected
  let waits = null
  if (connected === null) {
    waits = `Waiting for ${name}'s next report. What is shown is last known.`
  } else if (!live) {
    waits = connected ? `Catching up with ${name}.` : `${name} is offline. What is shown is last known.`
  } else if (readOnly) {
    waits = `Central is read-only for now. Use mega on ${name}.`
  }
  return { name, live, lost: standing?.lost ?? null, connected, waits, harnesses, types }
}

// Owners gives the page's lookup to what it shows.
export const Owners = createContext<OwnerOf>(() => standalone)

// placed is a project's name with its machine's, where that has one.
export const placed = (project: string, owner: Owner) => (owner.name === undefined ? project : `${project} on ${owner.name}`)
