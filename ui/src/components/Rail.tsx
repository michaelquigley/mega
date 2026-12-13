import { useEffect, useRef, useState, useSyncExternalStore, type FocusEvent, type ReactNode } from 'react'
import { select, type Selection } from '../selection'
import type { Knowledge } from '../stream'
import { treeGroups } from '../tree'
import type { Conversation, Project, ShutdownGate } from '../types'
import { RailGate } from './Gate'
import { ProjectRing } from './AttentionMark'
import { ringTitle } from '../attention'
import { missingReason } from '../checkout'
import { Icon } from './Icon'
import { holds, narrowing, tags, waitingShown } from '../tags'
import { contextGroups, rowName } from '../naming'
import { lastInstructed } from '../instructed'
import { oneStop, onRowKey } from '../rows'
import { PopOut } from './PopOut'
import { RowFace } from './Sidebar'

interface RailProps {
  projects: Project[]
  conversations: Conversation[]
  needsYou: string[]
  selection: Selection | null
  stale: boolean
  loaded: boolean
  knowledge: Knowledge
  onExpand: () => void
  // opens the next waiting conversation the needs-you list shows, as Ctrl+/
  // does, with the panel left collapsed.
  onNextWaiting: () => void
  gate: ShutdownGate | undefined
  shutDownAt: Date | null
  footer: ReactNode
}

// Rail is the collapsed side panel: how many
// conversations need the operator, a ring for each starred project in tree
// order, and the footer. a ring has a segment for each of the project's
// conversations that is not at rest; with no project starred, every project
// has one. while tags are pressed, the rings are the projects holding one,
// as the panel's are. the count is what the needs-you list shows, with how
// many more wait elsewhere beneath it while its line is closed, which counts
// only what waits there; while it counts something, pressing it opens the
// next waiting conversation, as Ctrl+/ does. pressing a ring opens a pop-out
// beside it of its project's active conversations, as the unfolded tree
// shows them with no filter, those at rest too. a row pressed closes it
// and opens its conversation, and the heading, the
// project's name, is a link to the project's page. one is open at a time.
// none of them expands the panel. the rings scroll between the count and
// the pinned footer.
export function Rail({ projects, conversations, needsYou, selection, stale, loaded, knowledge, onExpand, onNextWaiting, gate, shutDownAt, footer }: RailProps) {
  const tagState = useSyncExternalStore(tags.subscribe, tags.get)
  const narrow = narrowing(tagState.pressed, projects)
  // the starred projects, or every project while the workspace stars none.
  const { starred, rest } = treeGroups(projects.filter((project) => holds(project, narrow)))
  const anyStarred = projects.some((project) => project.starred)
  const ringed = anyStarred ? starred : rest
  const list = waitingShown(needsYou, conversations, projects, tagState)
  const waiting = list.shown.length
  // what waits elsewhere and is not counted: the line is closed.
  const more = tagState.open ? 0 : list.elsewhere.length
  // before the first read the count is unknown, never zero.
  let count = waiting === 0 ? 'Nothing needs you' : `${waiting} ${waiting === 1 ? 'conversation needs' : 'conversations need'} you`
  if (more > 0) {
    count = `${waiting === 0 ? 'Nothing needs you' : count} in ${narrow.join(', ')}; ${more} more ${more === 1 ? 'waits' : 'wait'} outside`
  }
  if (!loaded) {
    count =
      knowledge === 'unreachable'
        ? 'Not known: the service is unreachable'
        : knowledge === 'unreadable'
          ? 'Not known: the service could not read the workspace'
          : 'Not known yet: connecting'
  }
  // what the count says, title and accessible name alike: only last known
  // while the page has lost mega.
  const said = loaded && stale ? `Last known: ${count.charAt(0).toLowerCase()}${count.slice(1)}` : count

  // the project whose pop-out is open, while its ring is on the rail.
  const [openRing, setOpenRing] = useState<string | null>(null)
  if (openRing !== null && !ringed.some((project) => project.id === openRing)) {
    setOpenRing(null)
  }
  // the open pop-out's rows are one stop for Tab, and the arrow keys move
  // between them, as in the tree (rows.ts).
  const rowsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (rowsRef.current) {
      oneStop(rowsRef.current)
    }
  })
  const rowKeys = {
    onKeyDown: onRowKey,
    onFocus: (event: FocusEvent<HTMLElement>) => oneStop(event.currentTarget),
    onBlur: (event: FocusEvent<HTMLElement>) => oneStop(event.currentTarget),
  }
  const leftOff = lastInstructed(conversations)
  const row = (project: Project, context: string | null, conversation: Conversation) => {
    const current = selection?.kind === 'conversation' && selection.id === conversation.id
    return (
      <li key={conversation.id} data-conversation={conversation.id}>
        <button
          type="button"
          className={current ? 'tree-item selected' : 'tree-item'}
          aria-current={current ? 'true' : undefined}
          // a row with no words says its types in its title, as in the tree.
          title={rowName(conversation) === null ? conversation.types.join(' · ') : undefined}
          onClick={() => {
            setOpenRing(null)
            select({ kind: 'conversation', id: conversation.id })
          }}
        >
          <RowFace project={project} context={context} conversation={conversation} stale={stale} leftOff={leftOff} />
        </button>
      </li>
    )
  }
  return (
    <nav className="rail" aria-label="Side panel, collapsed">
      {loaded && waiting > 0 ? (
        <button
          type="button"
          className={`rail-count waiting${stale ? ' stale' : ''}`}
          title={`${said}. Open the next (Ctrl+/)`}
          aria-label={`${said}. Open the next (Ctrl+/)`}
          onClick={onNextWaiting}
        >
          {waiting}
        </button>
      ) : (
        <span
          className={`rail-count${!loaded ? ' unknown' : ''}${loaded && stale ? ' stale' : ''}`}
          title={said}
          aria-label={said}
        >
          {loaded ? waiting : '?'}
        </span>
      )}
      {loaded && more > 0 && (
        <span className="rail-more muted" aria-hidden="true">
          +{more}
        </span>
      )}
      {!shutDownAt && <RailGate gate={gate} stale={stale} onExpand={onExpand} />}
      <ul className="rail-projects">
        {ringed.map((project) => {
          const inProject = conversations.filter((c) => c.project_id === project.id)
          const missing = missingReason(project)
          const title = missing ? `${ringTitle(project.name, inProject, stale)}. ${missing}` : ringTitle(project.name, inProject, stale)
          // its rows as the tree's, unfolded and unfiltered (contextGroups).
          const { unheaded, headings } = contextGroups(inProject)
          return (
            <li key={project.id}>
              <PopOut
                face={{
                  className: `rail-mark${project.checkout_missing ? ' checkout-missing' : ''}`,
                  content: (
                    <>
                      <ProjectRing conversations={inProject} stale={stale} />
                      {missing && (
                        <span className="rail-missing">
                          <Icon name="error_outline" />
                        </span>
                      )}
                    </>
                  ),
                }}
                label={title}
                title={`Conversations in ${project.name}`}
                heading={
                  // the hash is set here, in the press, as a row's is, so no
                  // read of the conversation left is posted in between.
                  <a
                    className="head-project"
                    href={`#/p/${encodeURIComponent(project.id)}`}
                    onClick={(event) => {
                      event.preventDefault()
                      setOpenRing(null)
                      select({ kind: 'project', id: project.id })
                    }}
                  >
                    {project.name}
                  </a>
                }
                side="beside"
                className="ring-pop-out"
                open={openRing === project.id}
                onOpenChange={(open) => setOpenRing(open ? project.id : null)}
              >
                {inProject.length === 0 ? (
                  <p className="muted ring-none">No active conversations</p>
                ) : (
                  <div className="ring-rows" ref={rowsRef} {...rowKeys}>
                    {unheaded.length > 0 && <ul className="tree-children">{unheaded.map((conversation) => row(project, null, conversation))}</ul>}
                    {headings.length > 0 && (
                      <ul className="tree-contexts">
                        {headings.map(({ context, held }) => (
                          <li key={context}>
                            <div className="context-heading" title={context}>
                              {context}
                            </div>
                            <ul className="tree-children" aria-label={context}>
                              {held.map((conversation) => row(project, context, conversation))}
                            </ul>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </PopOut>
            </li>
          )
        })}
      </ul>
      {footer}
    </nav>
  )
}
