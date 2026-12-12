import { useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { select } from '../selection'
import { addProjectTag, reactivateConversation, removeProject, removeProjectTag, renameProject, starProject } from '../api'
import { environmentReason, missingReason } from '../checkout'
import { harnessLabel } from '../harnesses'
import { contextGroups, rowName } from '../naming'
import type { Conversation, Project } from '../types'
import { AttentionMark } from './AttentionMark'
import { environmentState } from '../environment'
import { EnvironmentNotice, EnvironmentSection } from './EnvironmentSection'
import { Icon, IconButton } from './Icon'
import { fullTime, shortTime } from '../zone'
import { Types, WorkingContexts } from './Naming'
import { TagsField } from './Tags'

interface ProjectDetailProps {
  project: Project
  // every project, for the tags the others hold.
  projects: Project[]
  conversations: Conversation[]
  stale: boolean
  onLaunch: () => void
  onAdopt: () => void
  // why new work waits, or null: launches and adoptions wait, and say so.
  heldBy: string | null
  // why Claude Code cannot run here, or null: the trust notice waits for it.
  claudeCannotRun: string | null
}

// ProjectDetail is a project's page: its name, star and checkout, with Adopt
// and New conversation; what keeps work from starting here, said above the
// list; its active conversations, grouped by working context as the side
// tree groups them; and under them three disclosures, closed at first: the
// archive, the environment, whose summary says where it comes from and
// whether it is ready, and the project's settings.
export function ProjectDetail({ project, projects, conversations, stale, onLaunch, onAdopt, heldBy, claudeCannotRun }: ProjectDetailProps) {
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [open, setOpen] = useState({ archived: false, environment: false, settings: false })
  const toggle = (part: keyof typeof open) => (now: boolean) => setOpen((was) => (was[part] === now ? was : { ...was, [part]: now }))
  // the environment's disclosure, which the notice above the list opens,
  // brings into view and puts the focus on.
  const environment = useRef<HTMLDetailsElement>(null)
  const showEnvironment = () => {
    flushSync(() => setOpen((was) => ({ ...was, environment: true })))
    environment.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    environment.current?.querySelector('summary')?.focus({ preventScroll: true })
  }
  // conversations whose runtime is in any state other than none; the service
  // refuses the removal while any remains.
  const unsettled = conversations.filter((conversation) => conversation.state !== 'none')
  // the active conversations, and under them the archived ones, newest
  // archived first.
  const active = conversations.filter((conversation) => !conversation.archived_at)
  const archived = conversations
    .filter((conversation) => conversation.archived_at)
    .sort((a, b) => (Date.parse(b.archived_at ?? '') || 0) - (Date.parse(a.archived_at ?? '') || 0))
  const { unheaded, headings } = contextGroups(active)
  // why work waits, said by the actions unless a notice on the page already
  // says it: a missing checkout and an environment's refusal have their own.
  const heldHere = heldBy !== null && heldBy !== missingReason(project) && heldBy !== environmentReason(project) ? heldBy : null

  const attempt = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }

  const row = (conversation: Conversation) => {
    const name = rowName(conversation)
    return (
      <li key={conversation.id} data-conversation={conversation.id}>
        <button
          type="button"
          className="tree-item page-row"
          // a row with no words says its types in its title, as in the tree.
          title={name === null ? conversation.types.join(' · ') : undefined}
          onClick={() => select({ kind: 'conversation', id: conversation.id })}
        >
          <span className="row-mark">
            <AttentionMark conversation={conversation} stale={stale} />
          </span>
          <span className="row-types">
            <Types types={conversation.types} />
          </span>
          <span className="row-name">{name !== null && <span className="tree-label">{name}</span>}</span>
          <span className="row-harness">{harnessLabel(conversation.harness)}</span>
        </button>
      </li>
    )
  }

  return (
    <article className="detail project-page">
      <header className="project-head">
        {/* the star, by the name: saved at once, and a refusal is said
            below, as the page's other refusals are. starred, the project
            heads the side panel's tree. */}
        <div className="project-title">
          <h1>{project.name}</h1>
          <IconButton
            className="star"
            icon={project.starred ? 'star' : 'star_border'}
            label={project.starred ? `Unstar ${project.name}` : `Star ${project.name}`}
            aria-pressed={project.starred}
            onClick={() => void attempt(() => starProject(project.id, !project.starred))}
          />
        </div>
        <span className="section-actions project-actions">
          <IconButton icon="download" label={heldBy ?? 'Adopt a session'} word="Adopt" disabled={heldBy !== null} onClick={onAdopt} />
          <IconButton icon="add_comment" label={heldBy ?? 'New conversation'} word="New conversation" disabled={heldBy !== null} onClick={onLaunch} />
        </span>
        <code className="project-checkout">{project.checkout}</code>
        {heldHere && <p className="held-reason">{heldHere}</p>}
      </header>
      {project.checkout_missing && (
        <p className="notice checkout-missing-notice" role="alert">
          The checkout <code>{project.checkout}</code> {project.checkout_missing === 'not readable' ? 'is not readable' : project.checkout_missing === 'not a directory' ? 'is not a directory' : 'does not exist'}, so nothing can start here: no new conversation, adoption, prompt or Start. The
          conversations and their history are still here. Put the checkout back at that path, or remove the project and register it again where it is now.
        </p>
      )}
      {project.untrusted && !project.checkout_missing && !claudeCannotRun && (
        <p className="notice" role="note">
          Claude has not been trusted in this checkout, so it ignores the project&apos;s permission
          rules. Run <code>claude</code> here once and accept the trust dialog; mega will not
          accept it for you.
        </p>
      )}
      {project.untrusted && !project.checkout_missing && claudeCannotRun && (
        // the environment lists what is missing only once the project has a
        // resolution; before one, the reason is the start-up check's, and the
        // notice gives it itself.
        <p className="notice" role="note">
          Claude Code cannot run here yet, so there is nothing to trust: {project.environment?.resolved ? 'the environment, below, says what is missing' : claudeCannotRun}. Once it
          can run, it asks once, in a terminal, whether to trust this checkout; mega will not accept that for you.
        </p>
      )}
      <EnvironmentNotice project={project} onShow={showEnvironment} />
      {error && <p className="error">{error}</p>}
      <section className="project-conversations" aria-label="Conversations">
        <h2>
          Conversations{active.length > 0 && <span className="count">{active.length}</span>}
        </h2>
        {active.length === 0 ? (
          <p className="muted">{archived.length === 0 ? 'No conversations yet.' : 'No active conversations.'}</p>
        ) : (
          <>
            {unheaded.length > 0 && <ul className="conversation-list">{unheaded.map(row)}</ul>}
            {headings.length > 0 && (
              <ul className="conversation-list page-contexts">
                {headings.map(({ context, held }) => (
                  <li key={context}>
                    <div className="context-heading">{context}</div>
                    <ul className="page-group" aria-label={context}>
                      {held.map(row)}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
      <div className="project-parts">
        {archived.length > 0 && (
          <Disclosure className="archived" label="Archived" summary={<span className="count">{archived.length}</span>} open={open.archived} onToggle={toggle('archived')}>
            <ul className="conversation-list archived-list">
              {archived.map((conversation) => {
                const at = new Date(conversation.archived_at ?? '')
                return (
                  <li key={conversation.id}>
                    <button type="button" className="tree-item page-row" onClick={() => select({ kind: 'conversation', id: conversation.id })}>
                      <span className="row-types">
                        <Types types={conversation.types} />
                      </span>
                      <span className="row-name">
                        <span className="tree-label">{conversation.title}</span>
                        <WorkingContexts conversation={conversation} />
                      </span>
                      <span className="row-harness">
                        {harnessLabel(conversation.harness)} ·{' '}
                        <span className="archived-at" title={`Archived ${fullTime(at)}`}>
                          archived {shortTime(at)}
                        </span>
                      </span>
                    </button>
                    <IconButton
                      icon="unarchive"
                      label={`Re-activate ${conversation.title}`}
                      word="Re-activate"
                      onClick={() => void attempt(() => reactivateConversation(conversation.id))}
                    />
                  </li>
                )
              })}
            </ul>
          </Disclosure>
        )}
        {project.environment && (
          <Disclosure
            ref={environment}
            className="environment-disclosure"
            label="Environment"
            summary={<EnvironmentSummary project={project} />}
            open={open.environment}
            onToggle={toggle('environment')}
          >
            <EnvironmentSection key={project.id} project={project} />
          </Disclosure>
        )}
        <Disclosure
          className="settings"
          label="Project settings"
          summary={project.tags.length > 0 && <span className="settings-tags">{project.tags.join(' · ')}</span>}
          open={open.settings}
          onToggle={toggle('settings')}
        >
          <RenameField key={project.name} project={project} onRename={(name) => void attempt(() => renameProject(project.id, name))} />
          <TagsField
            project={project}
            projects={projects}
            onAdd={(tag) => void attempt(() => addProjectTag(project.id, tag))}
            onTakeOff={(tag) => void attempt(() => removeProjectTag(project.id, tag))}
          />
          <section className="danger">
            {confirming ? (
              <>
                <p>
                  mega forgets this project and its conversations: its own copy of their history and their
                  reading positions are deleted. The checkout and the native sessions stay untouched, and the sessions
                  can be adopted again if the checkout is registered again.
                </p>
                {unsettled.length > 0 && (
                  <p className="muted">
                    Release or resume first: {unsettled.map((conversation) => conversation.title).join(', ')}.
                  </p>
                )}
                <span className="actions-row">
                  <IconButton
                    icon="delete"
                    label="Remove the project from the workspace"
                    word="Remove"
                    disabled={unsettled.length > 0}
                    onClick={() => void attempt(() => removeProject(project.id))}
                  />
                  <IconButton icon="close" label="Cancel" onClick={() => setConfirming(false)} />
                </span>
              </>
            ) : (
              <IconButton icon="delete" label="Remove from workspace" word="Remove from workspace" onClick={() => setConfirming(true)} />
            )}
          </section>
        </Disclosure>
      </div>
    </article>
  )
}

// EnvironmentSummary is what the environment's disclosure says while closed:
// where it comes from and whether it is ready, in the notice colour when it
// keeps work from starting.
function EnvironmentSummary({ project }: { project: Project }) {
  const state = environmentState(project.environment!)
  return <span className={state.warning ? 'notice-text' : undefined}>{state.words}</span>
}

// RenameField is the project's name, renamed on Save. it is keyed by the
// name, so it starts again from the name the stream brings.
function RenameField({ project, onRename }: { project: Project; onRename: (name: string) => void }) {
  const [name, setName] = useState(project.name)
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    onRename(name)
  }
  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <label htmlFor="project-name">Name</label>
      <input id="project-name" value={name} onChange={(event) => setName(event.target.value)} />
      <IconButton type="submit" icon="edit" label="Rename the project" word="Rename" disabled={name.trim() === '' || name.trim() === project.name} />
    </form>
  )
}

// Disclosure is one of the page's parts below the list: a summary line with
// its name and what it holds, which opens it, and its body.
function Disclosure({
  ref,
  className,
  label,
  summary,
  open,
  onToggle,
  children,
}: {
  ref?: Ref<HTMLDetailsElement>
  className: string
  label: string
  summary?: ReactNode
  open: boolean
  onToggle: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <details ref={ref} className={`disclosure ${className}`} open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary>
        <Icon name="chevron_right" />
        <span className="disclosure-label">{label}</span>
        {summary && <span className="disclosure-summary">{summary}</span>}
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  )
}
