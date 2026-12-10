import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type Ref } from 'react'
import { moveConversation, type Place } from '../api'
import { folds, isFolded, palette } from '../prefs'
import { useReorder } from '../reorder'
import { oneStop, onRowKey } from '../rows'
import { select, type Selection } from '../selection'
import { connectionLabel, connectionOf, failing, liveTitle, serviceAddress, type Knowledge, type StreamState } from '../stream'
import { useWallNow } from '../clock'
import { waitingLabel, type Waiting } from '../waiting'
import { treeGroups } from '../tree'
import type { About, Conversation, HarnessStatus, Project, ShutdownGate } from '../types'
import { AttentionMark, BackgroundLabel, Elapsed, ProjectMark } from './AttentionMark'
import { LastInstructed } from './LastInstructed'
import { lastInstructed } from '../instructed'
import { FooterGate } from './Gate'
import { PlanLimits } from './Limits'
import { KeyboardShortcuts } from './Shortcuts'
import { Icon, IconButton } from './Icon'
import { missingReason } from '../checkout'
import { panelShortcut } from './SidePanel'
import { aboutTitle, newerLabel } from '../build'
import { shutDownFooter } from '../gate'
import { Types } from './Naming'
import { heldContexts, rowName } from '../naming'
import { contextsShown, filter, filterOn, matches, named } from '../filter'
import { FilterBox } from './Filter'
import { heldTags, holds, narrowing, tags, waitingShown } from '../tags'
import { ElsewhereLine, TagsControl } from './Tags'

interface SidebarProps {
  projects: Project[]
  // the active conversations: an archived one is on its project's page only.
  conversations: Conversation[]
  needsYou: string[]
  selection: Selection | null
  streamState: StreamState
  stale: boolean
  // whether the workspace has been read at least once, so a project missing
  // from it is really gone.
  loaded: boolean
  // what the page knows; before the first read, nothing, and it says so.
  knowledge: Knowledge
  // what the page is waiting for, named in the connection label's title.
  waiting: Waiting | null
  onRegister: () => void
  onCollapse: () => void
  // the harnesses as the workspace last said them, with their plan limits.
  harnesses: HarnessStatus[] | undefined
  gate: ShutdownGate | undefined
  shutDownAt: Date | null
  shutDownHeard: boolean
  gateBusy: boolean
  onArm: () => void
  onCancelShutdown: () => void
  about: About | null
  newer: boolean
  onAbout: () => void
  // the config's types, the filter's toggles; and the filter's box, which
  // its key puts the cursor in.
  types: string[]
  filterInput: Ref<HTMLInputElement>
  // whether the tags' pop-out is open, which the side panel keeps so that
  // its key can open it.
  tagsOpen: boolean
  onTagsOpen: (open: boolean) => void
}

// Sidebar is the expanded side panel: the needs-you list, then the projects,
// starred first, each group by name, each project folding to its row and its
// rollup mark, then the armed gate and the footer. under a project are its
// conversations with no working context, then each working context its
// conversations hold, a heading with those that hold it beneath, so one on
// several has several rows. the panel itself does not
// scroll: the needs-you list takes up to a third of it and scrolls within
// that, the projects scroll in what is left, and the footer stays at the
// foot. a starred project is unfolded and any other folded, until the
// operator folds or unfolds it himself, which this browser keeps. a star is
// set on the project's page, and the tree has none. a project's order of
// conversations is workspace state, written through the service, which a
// row dragged within its list sets. the pressed
// tags, from the control on the needs-you heading's line, narrow the
// projects to those holding one, and the needs-you list to theirs, with a
// line for what waits elsewhere. the filter, at the head of the projects,
// narrows those to the conversations that match, each project with a match
// showing them whatever its fold; the needs-you list is never filtered.
export function Sidebar(props: SidebarProps) {
  const { projects, conversations, needsYou, selection, streamState, stale, loaded, knowledge, onRegister, onCollapse } = props
  const { gate, shutDownAt, shutDownHeard, gateBusy, onArm, onCancelShutdown } = props
  const { waiting: waitingFor, about, newer, onAbout, types, filterInput, tagsOpen, onTagsOpen } = props
  // before the first read the page knows nothing, and says so, never "none".
  const unknownText =
    knowledge === 'unreachable'
      ? `Not known: the service at ${serviceAddress()} is unreachable.`
      : knowledge === 'unreadable'
        ? `Not known: the service at ${serviceAddress()} could not read the workspace.`
        : 'Not known yet: connecting.'
  const unknown = !loaded ? <p className="muted unknown-line">{unknownText}</p> : null
  const foldState = useSyncExternalStore(folds.subscribe, folds.get)
  // a refused move, said above the projects; the tree keeps the confirmed
  // state.
  const [treeError, setTreeError] = useState<string | null>(null)
  const shownPalette = useSyncExternalStore(palette.subscribe, palette.get)
  const isSelected = (kind: Selection['kind'], id: string) => selection?.kind === kind && selection.id === id
  const byId = new Map(conversations.map((conversation) => [conversation.id, conversation]))
  const projectNames = new Map(projects.map((project) => [project.id, project.name]))
  // the pressed tags that some project holds, and the projects holding one,
  // which are all the tree shows while any is pressed; the needs-you list as
  // shown, inside them and, while the line is open, elsewhere.
  const tagState = useSyncExternalStore(tags.subscribe, tags.get)
  const narrow = narrowing(tagState.pressed, projects)
  const tagged = projects.filter((project) => holds(project, narrow))
  const taggedIds = new Set(tagged.map((project) => project.id))
  const list = waitingShown(needsYou, conversations, projects, tagState)
  const conversationsOf = (ids: string[]) => ids.map((id) => byId.get(id)).filter((c): c is Conversation => c !== undefined)
  const waiting = conversationsOf(list.shown)
  const inside = conversationsOf(list.inside)
  const elsewhere = conversationsOf(list.elsewhere)
  // the filter, while on: the conversations it keeps within those projects,
  // matched on their project's name too, and the projects that hold one or
  // are named by what is typed, which are all the tree shows.
  const filterState = useSyncExternalStore(filter.subscribe, filter.get)
  const filtering = filterOn(filterState)
  const kept = new Set(
    conversations
      .filter((conversation) => taggedIds.has(conversation.project_id))
      .filter((conversation) => !filtering || matches(conversation, projectNames.get(conversation.project_id) ?? '', filterState))
      .map((conversation) => conversation.id),
  )
  const shownProjects = filtering
    ? tagged.filter((project) => named(project.name, filterState) || conversations.some((c) => c.project_id === project.id && kept.has(c.id)))
    : tagged
  const { starred, rest } = treeGroups(shownProjects)
  // where the connection status is: a page running an older interface than
  // the service serves says so while it is connected; it never reloads
  // itself.
  const down = shutDownAt !== null && streamState !== 'connected'
  const showNewer = newer && !down && connectionOf(knowledge, streamState) === 'connected' && !failing(knowledge)
  const connection = failing(knowledge) || down ? 'disconnected' : showNewer ? 'newer' : connectionOf(knowledge, streamState)

  // a pressed type the config no longer names is dropped, once the workspace
  // has said which it names.
  useEffect(() => {
    if (loaded) {
      filter.keep(types)
    }
  }, [loaded, types])

  // a fold choice for a project that no longer exists is forgotten, once the
  // workspace has been read and its absence means something.
  useEffect(() => {
    if (loaded) {
      folds.forget(new Set(projects.map((project) => project.id)))
    }
  }, [loaded, projects])

  // navigation never lands on something hidden: selecting a conversation, by
  // the needs-you list, the next-waiting shortcut or a link, unfolds its
  // project, each time, so one folded since the last selection in it opens
  // again. that is viewing, not a choice, so nothing is recorded.
  const selectedKind = selection?.kind
  const selectedId = selection?.id
  const selectedProject = selection?.kind === 'conversation' ? byId.get(selection.id)?.project_id : undefined
  useEffect(() => {
    if (selectedProject) {
      folds.view(selectedProject)
    }
  }, [selectedProject, selectedId])

  // and a new selection is brought into view, in each region that shows it,
  // by the first of its rows, once that is there: a project's conversations
  // appear a render after the unfold above, and a page opened on a link has
  // no rows until the first read. after that the operator's own scrolling is
  // left alone.
  const nav = useRef<HTMLElement>(null)
  const reveal = useRef<Selection | null>(null)
  useEffect(() => {
    reveal.current = selectedKind && selectedId ? { kind: selectedKind, id: selectedId } : null
  }, [selectedKind, selectedId])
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
    // not in the workspace read at all, or one the tags or the filter hide,
    // and a project they hide.
    const unshown =
      loaded &&
      (wanted.kind === 'conversation'
        ? !byId.has(wanted.id) || !kept.has(wanted.id)
        : (filtering || narrow.length > 0) && !shownProjects.some((project) => project.id === wanted.id))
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

  // where the operator left off in each project; not attention.
  const leftOff = lastInstructed(conversations)
  // a row while one is dragged in its list: the one moving, and where it
  // would land.
  const rowPlace = (list: string, id: string) =>
    reorder.dragging?.list !== list
      ? undefined
      : [reorder.dragging.id === id && 'dragging', reorder.landing?.target === id && `drop-${reorder.landing.place}`].filter(Boolean).join(' ') || undefined
  // conversationRow is a conversation's row, one line, the same in whichever
  // list it sits: its mark, its types and its name, then where the operator
  // left off, a turn's time and its background work.
  const conversationRow = (list: string, conversation: Conversation) => {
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
          <AttentionMark conversation={conversation} stale={stale} />
          <Types types={conversation.types} />
          {name !== null && <span className="tree-label">{name}</span>}
          {leftOff.has(conversation.id) && <LastInstructed conversation={conversation} />}
          <Elapsed conversation={conversation} />
          <BackgroundLabel conversation={conversation} stale={stale} />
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
    // filter is on, only those each is shown under (contextsShown).
    const unheaded = rows.filter((conversation) => conversation.working_contexts.length === 0)
    const headings = heldContexts(conversations, project.id)
      .map((context) => ({ context, held: rows.filter((conversation) => contextsShown(conversation, filterState).includes(context)) }))
      .filter(({ held }) => held.length > 0)
    const folded = !filtering && isFolded(foldState, project)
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
            onClick={() => folds.toggle(project)}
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
        {!folded && unheaded.length > 0 && <ul className="tree-children">{unheaded.map((conversation) => conversationRow(project.id, conversation))}</ul>}
        {!folded && headings.length > 0 && (
          <ul className="tree-contexts">
            {headings.map(({ context, held }) => (
              <li key={context}>
                <div className="context-heading" title={context}>
                  {context}
                </div>
                <ul className="tree-children" aria-label={context}>
                  {held.map((conversation) => conversationRow(`${project.id}/${context}`, conversation))}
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
      <section className="needs-you">
        <div className="section-head">
          <h2>{!unknown && inside.length > 0 ? `Needs you (${inside.length})` : 'Needs you'}</h2>
          {loaded && heldTags(projects).length > 0 && <TagsControl projects={projects} open={tagsOpen} onOpenChange={onTagsOpen} />}
        </div>
        {unknown ?? (inside.length === 0 && elsewhere.length === 0 ? (
          <p className="muted">nothing waiting.</p>
        ) : waiting.length > 0 && (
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
        {!unknown && elsewhere.length > 0 && <ElsewhereLine count={elsewhere.length} narrow={narrow} />}
      </section>
      <section className="projects">
        <div className="section-head">
          <h2>Projects</h2>
          <IconButton
            icon="create_new_folder"
            label={loaded ? 'Register a project' : 'Register a project (waiting for the service)'}
            // a word as well as the icon while there is nothing yet, so the
            // first page can name the control it points to.
            word={loaded && projects.length === 0 ? 'Register' : undefined}
            disabled={!loaded}
            onClick={onRegister}
          />
        </div>
        {treeError && <p className="error">{treeError}</p>}
        {unknown}
        {loaded && projects.length === 0 && <p className="muted">no projects yet.</p>}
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
      {!shutDownAt && <FooterGate gate={gate} stale={stale} busy={gateBusy} onCancel={onCancelShutdown} />}
      <footer className="side-foot">
        {/* three rows, each centred: the controls, the status and the name,
            and the version. */}
        <span className="side-foot-actions">
          <IconButton
            className="palette-toggle"
            icon={shownPalette === 'dark' ? 'light_mode' : 'dark_mode'}
            label={shownPalette === 'dark' ? 'Switch to the light palette' : 'Switch to the dark palette'}
            onClick={palette.toggle}
          />
          <PlanLimits statuses={props.harnesses} side="up" />
          <KeyboardShortcuts side="up" />
          {!gate?.armed && !shutDownAt && (
            <IconButton icon="power_settings_new" label="Shut down when every agent is idle" disabled={gateBusy || !loaded || stale} onClick={onArm} />
          )}
          <IconButton icon="keyboard_double_arrow_left" label={`Collapse the side panel (${panelShortcut})`} onClick={onCollapse} />
        </span>
        <span className="side-foot-status">
          <ConnectionStatus
            className={`stream stream-${connection}`}
            label={down ? shutDownFooter(shutDownHeard) : showNewer ? newerLabel : connectionLabel(knowledge, streamState)}
            live={connection === 'connected'}
            waiting={waitingFor}
          />
          {about?.name && (
            <span className="mega-name" title={`This mega is ${about.name}`}>
              {about.name}
            </span>
          )}
        </span>
        {about && (
          <button type="button" className="version-label" title={aboutTitle(about)} aria-label={aboutTitle(about)} onClick={onAbout}>
            {about.version}
          </button>
        )}
      </footer>
    </nav>
  )
}

// ConnectionStatus is the footer's connection label. the healthy connection
// is a glyph, named "Live", and every other state says itself in words. while
// the page waits on something, its title names it, timed; only then does it
// read the clock.
function ConnectionStatus({ className, label, live, waiting }: { className: string; label: string; live: boolean; waiting: Waiting | null }) {
  if (!waiting) {
    return <StatusLabel className={className} label={label} live={live} title={live ? liveTitle() : undefined} />
  }
  return <TimedStatus className={className} label={label} live={live} waiting={waiting} />
}

function TimedStatus({ className, label, live, waiting }: { className: string; label: string; live: boolean; waiting: Waiting }) {
  const now = useWallNow()
  const waitLine = waitingLabel(waiting, now)
  return <StatusLabel className={className} label={label} live={live} title={live ? `${liveTitle()}\n${waitLine}` : waitLine} />
}

function StatusLabel({ className, label, live, title }: { className: string; label: string; live: boolean; title: string | undefined }) {
  if (live) {
    return (
      <span className={`${className} stream-glyph`} role="img" aria-label={label} title={title}>
        <Icon name="link" />
      </span>
    )
  }
  return (
    <span className={className} title={title}>
      {label}
    </span>
  )
}
