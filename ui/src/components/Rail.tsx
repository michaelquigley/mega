import { useSyncExternalStore } from 'react'
import { select } from '../selection'
import { connectionLabel, connectionOf, failing, type Knowledge, type StreamState } from '../stream'
import { treeGroups } from '../tree'
import type { About, Conversation, HarnessStatus, Project, ShutdownGate } from '../types'
import { RailGate } from './Gate'
import { PlanLimits } from './Limits'
import { KeyboardShortcuts } from './Shortcuts'
import { ProjectRing } from './AttentionMark'
import { ringTitle } from '../attention'
import { missingReason } from '../checkout'
import { Icon, IconButton } from './Icon'
import { panelShortcut } from './SidePanel'
import { aboutTitle, newerLabel } from '../build'
import { shutDownFooter } from '../gate'
import { holds, narrowing, tags, waitingShown } from '../tags'

interface RailProps {
  projects: Project[]
  conversations: Conversation[]
  needsYou: string[]
  streamState: StreamState
  stale: boolean
  loaded: boolean
  knowledge: Knowledge
  onExpand: () => void
  // opens the next waiting conversation the needs-you list shows, as Ctrl+/
  // does, with the panel left collapsed.
  onNextWaiting: () => void
  gate: ShutdownGate | undefined
  shutDownAt: Date | null
  shutDownHeard: boolean
  about: About | null
  newer: boolean
  onAbout: () => void
  // the harnesses as the workspace last said them, with their plan limits.
  harnesses: HarnessStatus[] | undefined
}

// Rail is the collapsed side panel: the control to expand, how many
// conversations need the operator, a ring for each starred project in tree
// order, and the connection. a ring has a segment for each of the project's
// conversations that is not at rest; with no project starred, every project
// has one. while tags are pressed, the rings are the projects holding one,
// as the panel's are. the count is what the needs-you list shows, with how
// many more wait elsewhere beneath it while its line is closed, which counts
// only what waits there; while it counts something, pressing it opens the
// next waiting conversation, as Ctrl+/ does. pressing a ring opens its
// project's page. neither expands the panel. the plan limits and the keyboard
// shortcuts are at its foot, above the build and the connection, so the rings
// stand alone: flat, the plan limits' glyph could pass for one.
export function Rail({ projects, conversations, needsYou, streamState, stale, loaded, knowledge, onExpand, onNextWaiting, gate, shutDownAt, shutDownHeard, about, newer, onAbout, harnesses }: RailProps) {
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
  const down = shutDownAt !== null && streamState !== 'connected'
  const showNewer = newer && !down && connectionOf(knowledge, streamState) === 'connected' && !failing(knowledge)
  const connection = down ? shutDownFooter(shutDownHeard) : showNewer ? newerLabel : connectionLabel(knowledge, streamState)
  return (
    <nav className="rail" aria-label="Side panel, collapsed">
      <IconButton icon="keyboard_double_arrow_right" label={`Expand the side panel (${panelShortcut})`} onClick={onExpand} />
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
      <PlanLimits statuses={harnesses} side="right" />
      <KeyboardShortcuts side="right" />
      <IconButton className="rail-version" icon="info" label={aboutTitle(about)} disabled={!about} onClick={onAbout} />
      <span
        className={`rail-stream stream-${failing(knowledge) || down ? 'disconnected' : showNewer ? 'newer' : connectionOf(knowledge, streamState)}${loaded ? '' : ' unknown'}`}
        title={connection}
        aria-label={connection}
        role="img"
      />
    </nav>
  )
}
