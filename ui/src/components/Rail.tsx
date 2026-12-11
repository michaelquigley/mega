import { useSyncExternalStore, type ReactNode } from 'react'
import { select } from '../selection'
import type { Knowledge } from '../stream'
import { treeGroups } from '../tree'
import type { Conversation, Project, ShutdownGate } from '../types'
import { RailGate } from './Gate'
import { ProjectRing } from './AttentionMark'
import { ringTitle } from '../attention'
import { missingReason } from '../checkout'
import { Icon } from './Icon'
import { holds, narrowing, tags, waitingShown } from '../tags'

interface RailProps {
  projects: Project[]
  conversations: Conversation[]
  needsYou: string[]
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
// next waiting conversation, as Ctrl+/ does. pressing a ring opens its
// project's page. neither expands the panel. the rings scroll between the
// count and the pinned footer.
export function Rail({ projects, conversations, needsYou, stale, loaded, knowledge, onExpand, onNextWaiting, gate, shutDownAt, footer }: RailProps) {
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
          return (
            <li key={project.id}>
              <button
                type="button"
                className={`rail-mark${project.checkout_missing ? ' checkout-missing' : ''}`}
                title={title}
                aria-label={title}
                onClick={() => select({ kind: 'project', id: project.id })}
              >
                <ProjectRing conversations={inProject} stale={stale} />
                {missing && (
                  <span className="rail-missing">
                    <Icon name="error_outline" />
                  </span>
                )}
              </button>
            </li>
          )
        })}
      </ul>
      {footer}
    </nav>
  )
}
