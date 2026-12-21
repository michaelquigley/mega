import { useContext, useEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { select, type Selection } from '../selection'
import type { Knowledge } from '../stream'
import { treeGroups } from '../tree'
import type { Conversation, Project, ShutdownGate } from '../types'
import { RailGate } from './Gate'
import { ProjectRing } from './AttentionMark'
import { ringTitle } from '../attention'
import { missingReason } from '../checkout'
import { Icon, IconButton } from './Icon'
import { Owners, placed } from '../owners'
import { Owned, OwnerName } from './Owner'
import { contextGroups, inRowOrder, rowName } from '../naming'
import { lastInstructed } from '../instructed'
import { oneStop, onRowKey } from '../rows'
import { PopOut } from './PopOut'
import { RangerGlyph } from './RangerGlyph'
import { RowFace } from './Sidebar'
import type { Wait } from '../workspaces'

interface RailProps {
  projects: Project[]
  conversations: Conversation[]
  // the waiting conversations in the tab's workspace, and what they show:
  // the count is in a request's colour while any has one, else unread's.
  needsYou: string[]
  waits: Wait | null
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
  // whether a project is in the tab's workspace, for the gate's names.
  shows: (projectId: string) => boolean
  // why a new conversation in a project waits, or null, as its page's New
  // conversation says it; and the launch dialog for the project, opened.
  launchHeld: (project: Project) => string | null
  onLaunch: (projectId: string) => void
  // the workspace switcher's glyph, at the rail's head.
  switcher: ReactNode
  footer: ReactNode
}

// Rail is the collapsed side panel: the workspace switcher's glyph, how many
// conversations in the tab's workspace need the operator, a ring for each
// project starred there in tree order, and the footer. a ring has a segment
// for each of the project's conversations that is not at rest, in the order of
// its pop-out's rows; with no project starred, every project in the workspace
// has one. the ring of the project the operator is in has the selection's
// fill, as an open pop-out's ring has. the count is what
// the needs-you list shows, the workspace's alone; while it counts
// something, pressing it opens the next waiting conversation, as Ctrl+/ does,
// and it is in a request's colour while any of them has one, else unread's.
// pressing a ring opens a pop-out beside it of its project's active
// conversations, as the unfolded tree shows them with no filter, those at
// rest too. a row pressed closes it and opens its conversation, and the
// heading, the project's name, is a link to the project's page. beside its
// close control, New conversation closes it and opens the launch dialog for
// that project, on its own machine, waiting as the project's page does. one
// is open at a time. none of them expands the panel. the rings scroll
// between the count and the pinned footer.
export function Rail({ projects, conversations, needsYou, waits, selection, stale, loaded, knowledge, onExpand, onNextWaiting, gate, shutDownAt, shows, launchHeld, onLaunch, switcher, footer }: RailProps) {
  const ownerOf = useContext(Owners)
  // the starred projects, or every project while the workspace stars none.
  const { starred, rest } = treeGroups(projects)
  const ringed = starred.length > 0 ? starred : rest
  const waiting = needsYou.length
  // before the first read the count is unknown, never zero.
  let count = waiting === 0 ? 'Nothing needs you' : `${waiting} ${waiting === 1 ? 'conversation needs' : 'conversations need'} you`
  if (!loaded) {
    count =
      knowledge === 'unreachable'
        ? 'Not known: the service is unreachable'
        : knowledge === 'unreadable'
          ? 'Not known: the service could not read its state'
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
  // the project whose ring is filled: the one the tree would mark something
  // in, its own row, its Ranger or an active conversation's. an archived conversation is
  // not among conversations, so one open fills nothing.
  const openProject = selection?.kind === 'project' || selection?.kind === 'ranger' ? selection.id : selection?.kind === 'conversation' ? conversations.find((c) => c.id === selection.id)?.project_id : undefined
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
          <RowFace project={project} context={context} conversation={conversation} stale={stale || !ownerOf(project.owner).live} leftOff={leftOff} />
        </button>
      </li>
    )
  }
  return (
    <nav className="rail" aria-label="Side panel, collapsed">
      {switcher}
      {loaded && waiting > 0 ? (
        <button
          type="button"
          className={`rail-count waiting${waits === 'unread' ? ' unread' : ''}${stale ? ' stale' : ''}`}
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
      {!shutDownAt && <RailGate gate={gate} stale={stale} shows={shows} onExpand={onExpand} />}
      <ul className="rail-projects">
        {ringed.map((project) => {
          const inProject = conversations.filter((c) => c.project_id === project.id)
          const missing = missingReason(project)
          const owner = ownerOf(project.owner)
          const last = stale || !owner.live
          const name = placed(project.name, owner)
          const title = missing ? `${ringTitle(name, inProject, last)}. ${missing}` : ringTitle(name, inProject, last)
          // its rows as the tree's, unfolded and unfiltered (contextGroups),
          // which the ring's segments follow.
          const groups = contextGroups(inProject)
          const { unheaded, headings } = groups
          const held = launchHeld(project)
          return (
            <Owned key={project.id} owner={owner}>
              <li>
                <PopOut
                  face={{
                    className: `rail-mark${project.checkout_missing ? ' checkout-missing' : ''}`,
                    content: (
                      <>
                        <ProjectRing conversations={inRowOrder(groups)} stale={last} />
                        {missing && (
                          <span className="rail-missing">
                            <Icon name="error_outline" />
                          </span>
                        )}
                      </>
                    ),
                  }}
                  label={title}
                  current={project.id === openProject}
                  title={`Conversations in ${name}`}
                  heading={
                    // the hash is set here, in the press, as a row's is, so no
                    // read of the conversation left is posted in between.
                    <>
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
                      </a>{' '}
                      <OwnerName owner={owner} />
                    </>
                  }
                  actions={
                    <>
                      {project.ranger_project !== undefined && (
                        <RangerGlyph project={project} current={selection?.kind === 'ranger' && selection.id === project.id} onOpen={() => setOpenRing(null)} />
                      )}
                      <IconButton
                        icon="add_comment"
                        label={held ?? 'New conversation'}
                        disabled={held !== null}
                        onClick={() => {
                          setOpenRing(null)
                          onLaunch(project.id)
                        }}
                      />
                    </>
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
            </Owned>
          )
        })}
      </ul>
      {footer}
    </nav>
  )
}
