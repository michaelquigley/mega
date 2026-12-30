import { useContext, useEffect, useId, useRef, useSyncExternalStore, type MouseEvent, type RefObject } from 'react'
import { onCentral } from '../central'
import { holds } from '../filter'
import { dialogOpen } from '../modal'
import { Owners } from '../owners'
import { PageStale } from '../pageState'
import { hashOf, ordinaryPress, search, switchWorkspace, workspaceHref, type Selection, type Which } from '../selection'
import { isSuspended } from '../suspension'
import type { Project } from '../types'
import { shows, type View } from '../workspaces'
import { OwnerName } from './Owner'

// searchShortcut opens Search, as its button's title says.
export const searchShortcut = 'Ctrl+Shift+Space'

const byText = (a: string, b: string) => (a === b ? 0 : a < b ? -1 : 1)

interface SearchPageProps {
  // the tab's workspace, whose projects a search starts with, and every
  // project, which it takes in only once the operator asks.
  view: View
  everyProject: Project[]
  // the machines that have reported nothing since central started, by name.
  unreported: string[]
  // the search field, which the page's key and button put the cursor in.
  field: RefObject<HTMLInputElement | null>
}

// SearchPage is Search, in the main column: the projects whose name, checkout
// and machine hold every word typed between them, each a link to its page.
// a suspended one is among them, marked, and only which says otherwise: all,
// the active ones, or the suspended. what is typed, the scope and which are the
// history entry's (search in
// selection.ts), so Back from a result finds the search as it was left, with
// the focus on that result. finding a project does nothing to it and reads
// none of its conversations.
export function SearchPage({ view, everyProject, unreported, field }: SearchPageProps) {
  const ownerOf = useContext(Owners)
  const { text, everywhere, only, replaced } = useSyncExternalStore(search.subscribe, search.get)
  const list = useRef<HTMLUListElement>(null)
  const scopeLabel = useId()
  const whichLabel = useId()
  const stale = useContext(PageStale)

  // each search come to has the focus where it was left: on the result opened
  // from it, or else in the field.
  useEffect(() => {
    if (dialogOpen()) {
      return
    }
    const { opened } = search.get()
    const link = opened === null ? undefined : [...(list.current?.querySelectorAll('a') ?? [])].find((a) => a.dataset.project === opened)
    ;(link ?? field.current)?.focus()
  }, [replaced, field])

  const broad = view.workspace !== null && everywhere
  const projects = (broad ? everyProject : view.projects).filter((project) => only === 'all' || isSuspended(project) === (only === 'suspended'))
  const machine = (project: Project) => ownerOf(project.owner).name ?? ''
  const found = projects
    .filter((project) => holds(text, [project.name, project.checkout, machine(project)]))
    .sort((a, b) => byText(a.name.toLowerCase(), b.name.toLowerCase()) || byText(machine(a), machine(b)) || byText(a.id, b.id))
  // the machines last known only: what they hold now may differ.
  const away = [...new Set(projects.filter((project) => !ownerOf(project.owner).live).map(machine))].sort(byText)

  const typed = text.trim()
  const place = view.workspace !== null && !broad ? ` in ${view.name}` : ''
  const kind = only === 'all' ? '' : `${only} `
  let said = `${typed === '' ? '' : `${found.length} of `}${projects.length} ${kind}${projects.length === 1 ? 'project' : 'projects'}${place}`
  if (projects.length === 0) {
    said = unreported.length > 0 ? `No ${kind}projects to show${place} yet.` : `No ${kind}projects${place}${only === 'all' ? ' yet' : ''}.`
  } else if (found.length === 0) {
    said = `No ${kind}project${place} matches “${typed}”.`
  }

  const result = (project: Project) => {
    const selection: Selection = { kind: 'project', id: project.id }
    const outside = !shows(view, project.id)
    const lastKnown = stale || !ownerOf(project.owner).live
    const standing = isSuspended(project) ? (lastKnown ? 'Suspended, last known' : 'Suspended') : lastKnown ? 'Last known' : null
    const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!ordinaryPress(event)) {
        return
      }
      search.set({ opened: project.id })
      // the link to all projects has another query, which the browser would
      // load as a new page, without the tab's drafts.
      if (outside) {
        event.preventDefault()
        switchWorkspace(null, selection)
      }
    }
    return (
      <li key={project.id}>
        <a href={outside ? workspaceHref(null) + hashOf(selection) : hashOf(selection)} data-project={project.id} onClick={onClick}>
          <span className="search-name">{project.name}</span>
          <OwnerName owner={ownerOf(project.owner)} />
          {standing && <span className="search-standing">{standing}</span>}
          {outside && <span className="search-outside">Opens in All projects</span>}
          <code>{project.checkout}</code>
        </a>
      </li>
    )
  }
  const scope = (name: string, value: boolean) => (
    <label>
      <input type="radio" name="search-scope" checked={everywhere === value} onChange={() => search.set({ everywhere: value, opened: null })} />
      <span>{name}</span>
    </label>
  )
  const which = (name: string, value: Which) => (
    <label>
      <input type="radio" name="search-which" checked={only === value} onChange={() => search.set({ only: value, opened: null })} />
      <span>{name}</span>
    </label>
  )
  return (
    <article className="detail search-page">
      <h1>Search</h1>
      <label className="search-field">
        Find a project by name{onCentral ? ', checkout path or machine' : ' or checkout path'}
        <input ref={field} type="search" value={text} spellCheck={false} autoComplete="off" aria-keyshortcuts="Control+Shift+Space" onChange={(event) => search.set({ text: event.target.value, opened: null })} />
      </label>
      {view.workspace !== null && (
        <div className="search-scope" role="radiogroup" aria-labelledby={scopeLabel}>
          <span id={scopeLabel}>Scope</span>
          {scope(view.name, false)}
          {scope('All projects', true)}
        </div>
      )}
      <div className="search-scope" role="radiogroup" aria-labelledby={whichLabel}>
        <span id={whichLabel}>Projects</span>
        {which('All', 'all')}
        {which('Active', 'active')}
        {which('Suspended', 'suspended')}
      </div>
      <section aria-label="Projects found">
        <p className="muted search-said" role="status">
          {said}
        </p>
        {away.map((name) => (
          <p key={name} className="muted unreported">
            What is shown of {name} is last known.
          </p>
        ))}
        {found.length > 0 && (
          <ul className="search-results" ref={list}>
            {found.map(result)}
          </ul>
        )}
        {unreported.map((name) => (
          <p key={name} className="muted unreported">
            {name} hasn&apos;t reported yet.
          </p>
        ))}
      </section>
    </article>
  )
}
