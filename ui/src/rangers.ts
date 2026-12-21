// a Ranger replaced by this tab's own Restart Ranger (About.tsx): every
// project's pane loaded from the Ranger the machine ran before is discarded,
// with anything unsaved in it, as the button says, and the replacement's
// build is loaded as each is shown again. the count of replacements is kept
// per machine, '' for a standalone mega, and the page compares each pane's
// with it (App).

let replaced: ReadonlyMap<string, number> = new Map()
const listeners = new Set<() => void>()

export const rangerReplacements = {
  subscribe(listener: () => void) {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
  get: () => replaced,
}

// rangerReplaced says the Ranger on machine, '' for a standalone mega's own,
// may have been replaced.
export function rangerReplaced(machine: string) {
  replaced = new Map(replaced).set(machine, (replaced.get(machine) ?? 0) + 1)
  for (const listener of listeners) {
    listener()
  }
}
