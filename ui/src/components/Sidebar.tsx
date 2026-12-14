import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type ReactNode, type Ref } from 'react'
import { moveConversation, type Place } from '../api'
import { folds, isFolded } from '../prefs'
import { useReorder } from '../reorder'
import { oneStop, onRowKey } from '../rows'
import { select, type Selection } from '../selection'
import { serviceAddress, type Knowledge } from '../stream'
import { treeGroups } from '../tree'
import type { Conversation, Project, ShutdownGate } from '../types'
import { AttentionMark, BackgroundLabel, Elapsed, ProjectMark } from './AttentionMark'
import { LastInstructed } from './LastInstructed'
import { lastInstructed, type LeftOff } from '../instructed'
import { FooterGate } from './Gate'
import { Icon, IconButton } from './Icon'
import { missingReason } from '../checkout'
import { Types } from './Naming'
import { contextGroups, rowName } from '../naming'
import { contextsShown, filter, filterOn, matches, named } from '../filter'
import { FilterBox } from './Filter'

interface SidebarProps {
  projects: Project[]
  // the active conversations: an archived one is on its project's page only.
  conversations: Conversation[]
  // the waiting conversations in the tab's workspace, in the service's order,
  // and how many more wait outside it, counted only while it shows them.
  needsYou: string[]
  outside: number
  selection: Selection | null
  // the tab's workspace, null for all projects, whose folds the tree shows;
  // and whether the selection was carried into it by a switch, not made in
  // it, which leaves the tree as it was.
  workspace: string | null
  carried: boolean
  stale: boolean
  // whether mega's state has been read at least once, so a project missing
  // from it is really gone.
  loaded: boolean
  // what the page knows; before the first read, nothing, and it says so.
  knowledge: Knowledge
  onRegister: () => void
  // the address names a workspace this mega does not hold: Register waits,
  // since a project registered here would join no workspace at all.
  unavailable: boolean
  footer: ReactNode
  gate: ShutdownGate | undefined
  shutDownAt: Date | null
  gateBusy: boolean
  onCancelShutdown: () => void
  // whether a project is in the tab's workspace, for the gate's names.
  shows: (projectId: string) => boolean
  // the config's types, the filter's toggles; and the filter's box, which
  // its key puts the cursor in.
  types: string[]
  filterInput: Ref<HTMLInputElement>
  // the workspace switcher, on its own line above the needs-you list, and
  // what the tree says when the workspace holds no project.
  switcher: ReactNode
  empty: string
}

interface RowFaceProps {
  project: Project
  context: string | null
  conversation: Conversation
  stale: boolean
  leftOff: LeftOff
}

// The tree and the rail's pop-outs show the same row. A conversation on
// two contexts can carry the arrow under one heading and not the other.
export function RowFace({ project, context, conversation, stale, leftOff }: RowFaceProps) {
  const name = rowName(conversation)
  return (
    <>
      <AttentionMark conversation={conversation} stale={stale} />
      <Types types={conversation.types} />
      {name !== null && <span className="tree-label">{name}</span>}
      {leftOff.has(project.id, context, conversation.id) && <LastInstructed conversation={conversation} project={project.name} context={context} />}
      <Elapsed conversation={conversation} />
      <BackgroundLabel conversation={conversation} stale={stale} />
    </>
  )
}

// Sidebar is the expanded side panel: the needs-you list, then the projects,
// starred first, each group by name, each project folding to its row and its
// rollup mark, then the armed gate and the footer. under a project are its
// conversations with no working context, then each working context its
// conversations hold, a heading with those that hold it beneath, so one on
// several has several rows. the switcher, on its own line at the head, says
// the tab's workspace, and everything under it is that workspace's: the
// needs-you list, with a muted count of what waits elsewhere while the
// workspace shows activity outside it, and the projects, starred here first.
// the panel itself does not
// scroll: the needs-you list takes up to a third of it and scrolls within
// that, the projects scroll in what is left, and the footer stays at the
// foot. a starred project is unfolded and any other folded, until the
// operator folds or unfolds it himself, which this browser keeps. a star is
// set on the project's page, and the tree has none. a project's order of
// conversations is mega's state, written through the service, which a
// row dragged within its list sets. the filter, at the head of the projects,
// narrows those to the conversations that match, each project with a match
// showing them whatever its fold; the needs-you list is never filtered.
export function Sidebar(props: SidebarProps) {
  const { projects, conversations, needsYou, outside, selection, stale, loaded, knowledge, onRegister, unavailable, footer } = props
  const { gate, shutDownAt, gateBusy, onCancelShutdown, shows } = props
  const { types, filterInput, switcher, empty, workspace, carried } = props
  // before the first read the page knows nothing, and says so, never "none".
  const unknownText =
    knowledge === 'unreachable'
      ? `Not known: the service at ${serviceAddress()} is unreachable.`
      : knowledge === 'unreadable'
        ? `Not known: the service at ${serviceAddress()} could not read its state.`
        : 'Not known yet: connecting.'
  const unknown = !loaded ? <p className="muted unknown-line">{unknownText}</p> : null
  const foldState = useSyncExternalStore(folds.subscribe, folds.get)
  // a refused move, said above the projects; the tree keeps the confirmed
  // state.
  const [treeError, setTreeError] = useState<string | null>(null)
  const isSelected = (kind: Selection['kind'], id: string) => selection?.kind === kind && selection.id === id
  const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]))
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  const waiting = needsYou.map((id) => byId.get(id)).filter((c): c is Conversation => c !== undefined)
  // the filter, while on: the conversations it keeps, matched on their
  // project's name too, and the projects that hold one or are named by what
  // is typed, which are all the tree shows.
  const filterState = useSyncExternalStore(filter.subscribe, filter.get)
  const filtering = filterOn(filterState)
  const kept = new Set(
    conversations
      .filter((conversation) => !filtering || matches(conversation, projectNames.get(conversation.project_id) ?? '', filterState))
      .map((conversation) => conversation.id),
  )
  const shownProjects = filtering
    ? projects.filter((project) => named(project.name, filterState) || conversations.some((c) => c.project_id === project.id && kept.has(c.id)))
    : projects
  const { starred, rest } = treeGroups(shownProjects)

  // a pressed type the config no longer names is dropped, once the state
  // has said which it names.
  useEffect(() => {
    if (loaded) {
      filter.keep(types)
    }
  }, [loaded, types])

  // navigation never lands on something hidden: selecting a conversation, by
  // the needs-you list, the next-waiting shortcut or a link, unfolds its
  // project in the workspace, each time, so one folded since the last
  // selection in it opens again. that is viewing, not a choice, so nothing
  // is recorded. one carried over a switch unfolds nothing.
  const selectedKind = selection?.kind
  const selectedId = selection?.id
  const selectedProject = selection?.kind === 'conversation' ? byId.get(selection.id)?.project_id : undefined
  useEffect(() => {
    if (selectedProject && !carried) {
      folds.view(workspace, selectedProject)
    }
  }, [selectedProject, selectedId, workspace, carried])

  // and a new selection is brought into view, in each region that shows it,
  // by the first of its rows, once that is there: a project's conversations
  // appear a render after the unfold above, and a page opened on a link has
  // no rows until the first read. after that the operator's own scrolling is
  // left alone.
  const nav = useRef<HTMLElement>(null)
  const reveal = useRef<Selection | null>(null)
  useEffect(() => {
    reveal.current = selectedKind && selectedId && !carried ? { kind: selectedKind, id: selectedId } : null
  }, [selectedKind, selectedId, carried])
  useEffect(() => {
    const wanted = reveal.current
    if (!wanted || !nav.current) {
      return
    }
    for (const region of nav.current.querySelectorAll('.needs-you, .projects')) {
      region.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest' })
    }
    // the tree's row is the last to appear; once it has, this one is done.
    // so is one the tree never shows: a conversation that is archived, or
    // not in the workspace at all, or one the filter hides, and a project it
    // hides.
    const unshown =
      loaded &&
      (wanted.kind === 'conversation'
        ? !byId.has(wanted.id) || !kept.has(wanted.id)
        : filtering && !shownProjects.some((project) => project.id === wanted.id))
    if (unshown || nav.current.querySelector('.project-scroll [aria-current="true"]')) {
      reveal.current = null
    }
  })

  // the tree and the needs-you list are each one stop for Tab, and the arrow
  // keys move between a list's rows (rows.ts). which row is the stop is
  // settled again with each render, as rows come and go.
  useEffect(() => {
    for (const region of nav.current?.querySelectorAll('.needs-you > ul, .project-scroll') ?? []) {
      oneStop(region)
    }
  })
  const rowKeys = {
    onKeyDown: onRowKey,
    onFocus: (event: FocusEvent<HTMLElement>) => oneStop(event.currentTarget),
    onBlur: (event: FocusEvent<HTMLElement>) => oneStop(event.currentTarget),
  }

  const attempt = async (action: () => Promise<unknown>) => {
    setTreeError(null)
    try {
      await action()
    } catch (failure) {
      setTreeError(failure instanceof Error ? failure.message : String(failure))
    }
  }
  const reorder = useReorder((id: string, place: Place) => void attempt(() => moveConversation(id, place)))

  // where the operator left off in each group of each project, a working
  // context or those with none, reckoned from every active conversation
  // before the filter hides any; not attention.
  const leftOff = lastInstructed(conversations)
  // a row while one is dragged in its list: the one moving, and where it
  // would land.
  const rowPlace = (list: string, id: string) =>
    reorder.dragging?.list !== list
      ? undefined
      : [reorder.dragging.id === id && 'dragging', reorder.landing?.target === id && `drop-${reorder.landing.place}`].filter(Boolean).join(' ') || undefined
  // conversationRow is a conversation's row, the same in whichever list it
  // sits (RowFace), with where the operator left off in that list's group.
  // context is the heading the row is under, or null for the rows with none.
  const conversationRow = (project: Project, context: string | null, conversation: Conversation) => {
    const list = context === null ? project.id : `${project.id}/${context}`
    const selected = isSelected('conversation', conversation.id)
    const name = rowName(conversation)
    return (
      <li key={conversation.id} data-conversation={conversation.id} className={rowPlace(list, conversation.id)}>
        <button
          type="button"
          className={selected ? 'tree-item selected' : 'tree-item'}
          aria-current={selected ? 'true' : undefined}
          // a row with no words says its types in its title.
          title={name === null ? conversation.types.join(' · ') : undefined}
          // a place among the rows the filter shows is not a place among all
          // of them, so none is dragged while it is on.
          onPointerDown={filtering ? undefined : (event) => reorder.onPointerDown(event, conversation.id, list)}
          onClick={() => {
            if (!reorder.endsDrag()) {
              select({ kind: 'conversation', id: conversation.id })
            }
          }}
        >
          <RowFace project={project} context={context} conversation={conversation} stale={stale} leftOff={leftOff} />
        </button>
      </li>
    )
  }
  const projectItem = (project: Project) => {
    // the mark says all of the project's conversations; the rows, while the
    // filter is on, only those it keeps, whatever the fold, which is left as
    // it was.
    const inProject = conversations.filter((conversation) => conversation.project_id === project.id)
    const rows = filtering ? inProject.filter((conversation) => kept.has(conversation.id)) : inProject
    // those that hold no working context, then each context's, the contexts
    // in the order the project's conversations first name them; while the
    // filter is on, only those each is shown under (contextsShown). the
    // project's page groups them by the same rule (contextGroups).
    const { unheaded, headings } = contextGroups(inProject, rows, (conversation) => contextsShown(conversation, filterState))
    const folded = !filtering && isFolded(foldState, workspace, project)
    return (
      <li key={project.id}>
        <div className={isSelected('project', project.id) ? 'project-row selected' : 'project-row'}>
          <IconButton
            className="fold"
            icon={folded ? 'chevron_right' : 'expand_more'}
            label={
              filtering
                ? `The filter shows the conversations in ${project.name} that match; clear it to fold the project`
                : folded
                  ? `Show the conversations in ${project.name}`
                  : `Hide the conversations in ${project.name}`
            }
            aria-expanded={!folded}
            // the row's Left and Right fold it from the keyboard.
            tabIndex={-1}
            disabled={filtering}
            onClick={() => folds.toggle(workspace, project)}
          />
          <button
            type="button"
            className="tree-item project-item"
            aria-current={isSelected('project', project.id) ? 'true' : undefined}
            onClick={() => select({ kind: 'project', id: project.id })}
          >
            <ProjectMark conversations={inProject} stale={stale} />
            <span className="tree-label">{project.name}</span>
            {project.checkout_missing && (
              <span className="checkout-missing-mark" title={missingReason(project) ?? ''} aria-label={missingReason(project) ?? ''} role="img">
                <Icon name="error_outline" />
              </span>
            )}
          </button>
        </div>
        {!folded && unheaded.length > 0 && <ul className="tree-children">{unheaded.map((conversation) => conversationRow(project, null, conversation))}</ul>}
        {!folded && headings.length > 0 && (
          <ul className="tree-contexts">
            {headings.map(({ context, held }) => (
              <li key={context}>
                <div className="context-heading" title={context}>
                  {context}
                </div>
                <ul className="tree-children" aria-label={context}>
                  {held.map((conversation) => conversationRow(project, context, conversation))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </li>
    )
  }

  return (
    <nav ref={nav} className={reorder.dragging ? 'sidebar reordering' : 'sidebar'}>
      <div className="workspace-line">{switcher}</div>
      <section className="needs-you">
        <div className="section-head">
          <h2>{!unknown && waiting.length > 0 ? `Needs you (${waiting.length})` : 'Needs you'}</h2>
        </div>
        {unknown ?? (waiting.length === 0 ? (
          <p className="muted">nothing waiting.</p>
        ) : (
          <ul {...rowKeys}>
            {waiting.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  className={isSelected('conversation', conversation.id) ? 'tree-item waiting selected' : 'tree-item waiting'}
                  aria-current={isSelected('conversation', conversation.id) ? 'true' : undefined}
                  // the project's name gives way where there is no room for it.
                  title={`${conversation.title}, in ${projectNames.get(conversation.project_id) ?? conversation.project_id}`}
                  onClick={() => select({ kind: 'conversation', id: conversation.id })}
                >
                  <AttentionMark conversation={conversation} stale={stale} />
                  <Types types={conversation.types} />
                  <span className="tree-label">{conversation.title}</span>
                  <Elapsed conversation={conversation} />
                  <BackgroundLabel conversation={conversation} stale={stale} />
                  <span className="muted waiting-project">{projectNames.get(conversation.project_id)}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
        {!unknown && outside > 0 && (
          <p className="muted waiting-outside" title={`${outside} waiting in projects outside this workspace; switch to all projects to see them`}>
            {outside} more elsewhere
          </p>
        )}
      </section>
      <section className="projects">
        <div className="section-head">
          <h2>Projects</h2>
          <IconButton
            icon="create_new_folder"
            label={!loaded ? 'Register a project (waiting for the service)' : unavailable ? 'Register a project (this workspace is unavailable)' : 'Register a project'}
            // a word as well as the icon while there is nothing yet, so the
            // first page can name the control it points to.
            word={loaded && !unavailable && projects.length === 0 ? 'Register' : undefined}
            disabled={!loaded || unavailable}
            onClick={onRegister}
          />
        </div>
        {treeError && <p className="error">{treeError}</p>}
        {unknown}
        {loaded && projects.length === 0 && <p className="muted">{empty}</p>}
        {loaded && projects.length > 0 && <FilterBox types={types} inputRef={filterInput} />}
        <div className="project-scroll" {...rowKeys}>
          {loaded && projects.length > 0 && filtering && shownProjects.length === 0 && <p className="muted filter-none">no conversation matches the filter.</p>}
          {starred.length > 0 && (
            <ul className="project-group starred-group" aria-label="Starred projects">
              {starred.map(projectItem)}
            </ul>
          )}
          {rest.length > 0 && (
            <ul className="project-group" aria-label={starred.length > 0 ? 'Other projects' : 'Projects'}>
              {rest.map(projectItem)}
            </ul>
          )}
        </div>
      </section>
      {!shutDownAt && <FooterGate gate={gate} stale={stale} busy={gateBusy} shows={shows} onCancel={onCancelShutdown} />}
      {footer}
    </nav>
  )
}
