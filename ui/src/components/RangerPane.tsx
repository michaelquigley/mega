import { useEffect, useRef, useState } from 'react'
import { rangerFetch, type View } from '../api'
import { onCentral } from '../central'
import { asSentence } from '../harnesses'
import type { Owner } from '../owners'
import { rangerPrefix } from '../selection'
import type { Project } from '../types'
import { Icon, IconButton } from './Icon'
import { OwnerName } from './Owner'

// a project's Ranger in the main pane (docs/current/mega.md, "Ranger in the
// pane"): Ranger's own embedded module, loaded from the installed Ranger
// through the project's namespace, /api/projects/{id}/ranger/, and mounted
// with the project's name in Ranger, the address's prefix for its route and
// the page's fetch. Ranger draws everything below the heading that names the
// project, and keeps its own place in the address after the prefix. once
// opened it stays mounted while the pane shows something else, hidden, so
// its drafts, scroll and focus are kept; Ranger reads nothing while the
// address is not its own.

// rangerBase is the project's namespace, where its Ranger is served.
const rangerBase = (id: string) => `/api/projects/${encodeURIComponent(id)}/ranger/`

// the embedded entry's key in Ranger's manifest.
const entry = 'src/embed.tsx'

interface Mounted {
  unmount(): void
}

// a refusal's words: mega's and central's own carry a message, and anything
// else its status.
async function refusal(response: Response): Promise<string> {
  try {
    const said = (await response.json()) as { message?: string }
    if (said.message) {
      return said.message
    }
  } catch {
    // not one of mega's answers.
  }
  return `the answer was ${response.status}`
}

// load reads the manifest of the Ranger installed now and imports the module
// it names. a retry imports under a URL of its own, since a module that
// failed to load stays failed under its URL for the page's life.
async function load(id: string, attempt: number): Promise<{ mount: (element: HTMLElement, options: unknown) => Promise<Mounted> }> {
  const base = rangerBase(id)
  const response = await fetch(`${base}embed/manifest.json`, { cache: 'no-store' })
  if (!response.ok) {
    throw new Error(await refusal(response))
  }
  const file = ((await response.json()) as Record<string, { file?: string } | undefined>)[entry]?.file
  if (!file) {
    throw new Error('the installed Ranger has no embedded module')
  }
  const module = await import(/* @vite-ignore */ `${base}embed/${file}${attempt > 0 ? `?attempt=${attempt}` : ''}`)
  if (typeof module.mount !== 'function') {
    throw new Error('the installed Ranger’s module cannot be mounted')
  }
  return module
}

// RangerPane is one project's Ranger. shown is whether the pane shows it
// now. a change Ranger asks for carries the view of the project's machine the
// pane was opened from (rangerFetch), so after a break central refuses it,
// sending nothing, and Ranger keeps the draft open: the pane says so and
// offers Resume, which takes the live view for the next change the operator
// makes. nothing is asked again on its own.
export function RangerPane({ project, owner, shown }: { project: Project; owner: Owner; shown: boolean }) {
  const host = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [failed, setFailed] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  // the view changes are asked from, taken as the pane opens and as the
  // operator resumes, never on its own.
  const [opened, setOpened] = useState<View>(owner.view)
  const viewRef = useRef(opened)
  useEffect(() => {
    viewRef.current = opened
  }, [opened])
  const current = !onCentral || (opened !== undefined && opened === owner.view)
  // what had the keys in Ranger, given them again as it is shown.
  const focused = useRef<HTMLElement | null>(null)
  const name = project.ranger_project ?? ''

  useEffect(() => {
    const element = host.current
    if (!element) {
      return
    }
    let gone = false
    let mounted: Mounted | null = null
    setFailed(null)
    setReady(false)
    const onFocus = () => {
      const active = element.shadowRoot?.activeElement
      if (active instanceof HTMLElement) {
        focused.current = active
      }
    }
    element.addEventListener('focusin', onFocus)
    load(project.id, attempt)
      .then((ranger) =>
        // a pane gone before its module came mounts nothing: a Ranger mounted
        // only to be unmounted would still read the project.
        gone
          ? null
          : ranger.mount(element, {
              project: name,
              hashPrefix: rangerPrefix(project.id),
              fetch: (request: Request) => rangerFetch(request, viewRef.current),
            }),
      )
      .then(
        (view) => {
          if (gone) {
            view?.unmount()
          } else {
            mounted = view
            setReady(true)
          }
        },
        (failure: unknown) => {
          if (!gone) {
            setFailed(failure instanceof Error ? failure.message : String(failure))
          }
        },
      )
    return () => {
      gone = true
      element.removeEventListener('focusin', onFocus)
      mounted?.unmount()
      focused.current = null
    }
  }, [project.id, name, attempt])

  useEffect(() => {
    if (shown && ready) {
      focused.current?.focus({ preventScroll: true })
    }
  }, [shown, ready])

  const machine = owner.name ?? 'this mega'
  let notice: string | null = null
  if (!current) {
    notice = owner.live
      ? `${machine} has reconnected since this Ranger was opened, so a change from it is refused and your edits stay open. Resume, then save again.`
      : `${machine} can't be reached now. What Ranger shows is last known, and your edits stay open.`
  }
  return (
    <section className={shown ? 'ranger-pane' : 'ranger-pane ranger-hidden'} data-ranger-pane={project.id} aria-label={`Ranger for ${project.name}`}>
      <div className="ranger-head">
        <span className="head-place">
          <a className="head-project" href={`#/p/${encodeURIComponent(project.id)}`}>
            {project.name}
          </a>
          <OwnerName owner={owner} />
        </span>
        <span className="ranger-mark">
          <Icon name="binoculars" />
          Ranger
        </span>
      </div>
      {notice && (
        <p className="notice ranger-notice" role="status">
          {notice}
          {owner.live && <IconButton icon="sync" label="Resume on the current view" word="Resume" onClick={() => setOpened(owner.view)} />}
        </p>
      )}
      {failed !== null && (
        <div className="ranger-failed" role="alert">
          <p className="error">Ranger could not be opened. {asSentence(failed.replace(/[.\s]+$/, ''))}.</p>
          <IconButton icon="refresh" label="Try opening Ranger again" onClick={() => setAttempt((n) => n + 1)} />
        </div>
      )}
      {failed === null && !ready && (
        <p className="muted ranger-loading" role="status">
          Opening Ranger…
        </p>
      )}
      <div ref={host} className="ranger-host" />
    </section>
  )
}
