import { useSyncExternalStore } from 'react'
import { select } from '../selection'
import { connectionLabel, connectionOf, failing, type Knowledge, type StreamState } from '../stream'
import { treeGroups } from '../tree'
import type { About, Conversation, HarnessStatus, Project, ShutdownGate } from '../types'
import { RailGate } from './Gate'
import { PlanLimits } from './Limits'
import { KeyboardShortcuts } from './Shortcuts'
import { ProjectMark } from './AttentionMark'
import { missingReason } from '../checkout'
import { IconButton } from './Icon'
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
// conversations need the operator, one mark per project in tree order, and the
// connection. collapsing hides no mark of attention or activity that the
// expanded panel shows: each project's mark is the same rollup the tree shows,
// working arc included. while tags are pressed, the marks are the projects
// holding one, as the panel's are, so work running in a project the tags hide
// has no mark here or in the tree; the count is what the needs-you list
// shows, with how many more wait elsewhere beneath it while its line is
// closed, which counts only what waits there.
export function Rail({ projects, conversations, needsYou, streamState, stale, loaded, knowledge, onExpand, gate, shutDownAt, shutDownHeard, about, newer, onAbout, harnesses }: RailProps) {
  const tagState = useSyncExternalStore(tags.subscribe, tags.get)
  const narrow = narrowing(tagState.pressed, projects)
  const { starred, rest } = treeGroups(projects.filter((project) => holds(project, narrow)))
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
  const down = shutDownAt !== null && streamState !== 'connected'
  const showNewer = newer && !down && connectionOf(knowledge, streamState) === 'connected' && !failing(knowledge)
  const connection = down ? shutDownFooter(shutDownHeard) : showNewer ? newerLabel : connectionLabel(knowledge, streamState)
  return (
    <nav className="rail" aria-label="Side panel, collapsed">
      <IconButton icon="keyboard_double_arrow_right" label={`Expand the side panel (${panelShortcut})`} onClick={onExpand} />
      <span
        className={`rail-count${!loaded ? ' unknown' : waiting > 0 ? ' waiting' : ''}${loaded && stale ? ' stale' : ''}`}
        title={loaded && stale ? `Last known: ${count.toLowerCase()}` : count}
        aria-label={count}
      >
        {loaded ? waiting : '?'}
      </span>
      {loaded && more > 0 && (
        <span className="rail-more muted" aria-hidden="true">
          +{more}
        </span>
      )}
      {!shutDownAt && <RailGate gate={gate} stale={stale} onExpand={onExpand} />}
      <ul className="rail-projects">
        {[...starred, ...rest].map((project) => (
          <li key={project.id}>
            <button
              type="button"
              className={`rail-mark${project.checkout_missing ? ' checkout-missing' : ''}`}
              title={project.checkout_missing ? `${project.name}: ${missingReason(project)}` : project.name}
              aria-label={project.checkout_missing ? `${project.name}: ${missingReason(project)}` : project.name}
              onClick={() => {
                onExpand()
                select({ kind: 'project', id: project.id })
              }}
            >
              <ProjectMark conversations={conversations.filter((c) => c.project_id === project.id)} stale={stale} />
            </button>
          </li>
        ))}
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
