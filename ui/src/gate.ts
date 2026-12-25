import type { Blocker, ShutdownGate } from './types'

// pendingReason is why new work waits while the gate is armed: the title of
// every control it holds back.
export const pendingReason = 'Waiting to shut down once every agent is idle; cancel the shutdown to start new work'

// ShutdownPhase is where a shutdown this page asked for, and the service
// accepted, stands as far as the page can say. underway: the stream that was
// open when it asked is still open, or a current read still shows the gate it
// shut down under. checking: back in touch on a later stream, reading the
// state. done: that first stream said the shutdown finished, and then
// closed. lost: it closed without saying so.
export type ShutdownPhase = 'underway' | 'checking' | 'done' | 'lost'

// shutdownPhase says the phase from what the page has seen: heard, the
// asking stream's last word; original, that stream still open; connected
// and stale, the stream open now and whether its state has been read.
// only the asking stream's last word confirms: a later stream's comes from
// whatever service answers now, which may be another one. the shutdown is
// done only once that stream has closed too, as the footer says it.
export function shutdownPhase(heard: boolean, original: boolean, connected: boolean, stale: boolean): ShutdownPhase {
  if (original) {
    return 'underway'
  }
  if (connected && stale) {
    return 'checking'
  }
  if (heard) {
    return 'done'
  }
  return connected ? 'underway' : 'lost'
}

// shutdownReasons is why new work waits on the page that asked for a
// shutdown, in each phase: the title of every control it holds back, which
// says no more than the banner does.
export const shutdownReasons: Record<ShutdownPhase, string> = {
  underway: 'mega is shutting down, as asked from this page; new work waits for the service to start again',
  checking: "A shutdown was asked for from this page; new work waits while the page reads mega's state again",
  done: 'mega was shut down from this page; new work waits for the service to start again',
  lost: 'A shutdown was asked for from this page and contact was lost, so whether mega shut down is not known; new work waits until mega answers again',
}

// askToNotify asks leave to notify, on the press that arms a gate: the one
// gesture the page gets.
export function askToNotify() {
  if ('Notification' in window && Notification.permission === 'default') {
    void Notification.requestPermission().catch(() => undefined)
  }
}

// MachineStop is a shutdown of one machine this tab asked of central: when
// it was asked, where the tab knew it then, and what came of it
// as far as the tab can say. asking until central answers; confirmed once
// central has said the machine stopped, whatever the tab has heard of the
// machine meanwhile; unknown when that answer did not come, with why. it
// stands until the machine is live again (App.tsx), and a refusal leaves
// none.
export interface MachineStop {
  at: Date
  // the run of central, and the machine's generation in it.
  run: string | undefined
  generation: number
  outcome: 'asking' | 'confirmed' | 'unknown'
  // why, as a sentence, for one not known; after, the number of the last
  // state read sent before its answer.
  why?: string
  after?: number
}

// machineHold is why new work on one machine waits on central's page: its
// gate armed, or a shutdown of it this tab asked for. null holds nothing.
export function machineHold(name: string, gate: ShutdownGate | undefined, stop: MachineStop | undefined): string | null {
  if (stop?.outcome === 'asking') {
    return `A shutdown of ${name} was asked for from this page; new work there waits for central's answer`
  }
  if (stop?.outcome === 'confirmed') {
    return `${name} was shut down from this page; new work there waits for its service to start again`
  }
  if (stop?.outcome === 'unknown') {
    return `A shutdown of ${name} was asked for from this page and whether it happened is not known; new work there waits until ${name} reports again`
  }
  if (gate?.armed) {
    return `Waiting to shut down ${name} once every agent there is idle; cancel the shutdown to start new work there`
  }
  return null
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// blockerKinds names what one conversation holds the gate with. a request is
// the operator's to answer, since nothing else will clear it; the turn it
// holds open is not named again beside it.
export function blockerKinds(b: Blocker): string[] {
  const kinds: string[] = []
  if (b.requests > 0) {
    kinds.push(b.requests === 1 ? 'a request for you to answer' : `${b.requests} requests for you to answer`)
  }
  if (b.turn && b.requests === 0) {
    kinds.push('a turn in flight')
  }
  if (b.background > 0) {
    kinds.push(plural(b.background, 'background job', 'background jobs'))
  }
  if (b.settling) {
    kinds.push(b.settling)
  }
  return kinds
}

// blockersShown is what the gate waits for, parted by the tab's workspace:
// the conversations in it, named, and how many outside it, counted only.
export function blockersShown(gate: ShutdownGate, shows: (projectId: string) => boolean): { inside: Blocker[]; elsewhere: number } {
  const inside = gate.blockers.filter((b) => shows(b.project_id))
  return { inside, elsewhere: gate.blockers.length - inside.length }
}

// elsewhereWords says how many conversations hold the gate outside the tab's
// workspace.
export const elsewhereWords = (n: number, more: boolean) =>
  `${more ? `and ${n} more` : plural(n, 'conversation', 'conversations')} in ${n === 1 && !more ? 'another workspace' : 'other workspaces'}`

// gateCounts is what the gate waits for, by kind, across this mega.
export function gateCounts(gate: ShutdownGate): string {
  let turns = 0
  let requests = 0
  let background = 0
  let settling = 0
  for (const b of gate.blockers) {
    turns += b.turn && b.requests === 0 ? 1 : 0
    requests += b.requests
    background += b.background
    settling += b.settling ? 1 : 0
  }
  const parts = [
    requests > 0 && plural(requests, 'request for you to answer', 'requests for you to answer'),
    turns > 0 && plural(turns, 'turn in flight', 'turns in flight'),
    background > 0 && plural(background, 'background job', 'background jobs'),
    settling > 0 && plural(settling, 'conversation starting', 'conversations starting'),
  ].filter(Boolean)
  return parts.join(' · ')
}

// gateLine is a machine's armed gate, or what came of a shutdown this tab
// asked for, in a line for the grid, whose link opens the page it is settled
// on; null while there is neither.
export function gateLine(name: string, gate: ShutdownGate | undefined, stop: MachineStop | undefined, offered: boolean): string | null {
  switch (stop?.outcome) {
    case 'asking':
      return `A shutdown of ${name} was asked for from this page, waiting for central's answer`
    case 'confirmed':
      return `${name} was shut down from this page`
    case 'unknown':
      return `A shutdown of ${name} was asked for from this page; whether it happened is not known`
  }
  if (!gate?.armed) {
    return null
  }
  return `${offered ? '' : 'Last known: '}${gate.idle ? `Every agent on ${name} is idle, ready to shut down` : `Waiting to shut down ${name}: ${gateCounts(gate)}`}`
}

// gateSummary is the gate in one line, for a title or a label: what holds it
// in the tab's workspace by name, and what holds it elsewhere by count.
export function gateSummary(gate: ShutdownGate, shows: (projectId: string) => boolean): string {
  if (gate.idle) {
    return 'Every agent is idle: ready to shut down'
  }
  const { inside, elsewhere } = blockersShown(gate, shows)
  const named = inside.map((b) => `${b.title} (${blockerKinds(b).join(', ')})`)
  if (elsewhere > 0) {
    named.push(elsewhereWords(elsewhere, inside.length > 0))
  }
  return `Waiting to shut down: ${named.join('; ')}`
}

// clockTime is a time of day as the page shows it, in the service's zone.
export { clockTime } from './zone'
