import { useState, type FormEvent } from 'react'
import { select } from '../selection'
import { addProjectTag, reactivateConversation, removeProject, removeProjectTag, renameProject, starProject } from '../api'
import type { Conversation, Project } from '../types'
import { AttentionMark } from './AttentionMark'
import { EnvironmentSection } from './EnvironmentSection'
import { LastInstructed } from './LastInstructed'
import { lastInstructed } from '../instructed'
import { IconButton } from './Icon'
import { HarnessIcon } from './HarnessIcon'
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
  // the workspace has no conversation yet, so New conversation says so in a
  // word as well as its icon.
  firstConversation: boolean
  // why Claude Code cannot run here, or null: the trust notice waits for it.
  claudeCannotRun: string | null
}

export function ProjectDetail({ project, projects, conversations, stale, onLaunch, onAdopt, heldBy, firstConversation, claudeCannotRun }: ProjectDetailProps) {
  const [name, setName] = useState(project.name)
  const [error, setError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  // conversations whose runtime is in any state other than none; the service
  // refuses the removal while any remains.
  const unsettled = conversations.filter((conversation) => conversation.state !== 'none')
  // the active conversations, and under them the archived ones, newest
  // archived first.
  const active = conversations.filter((conversation) => !conversation.archived_at)
  const archived = conversations
    .filter((conversation) => conversation.archived_at)
    .sort((a, b) => (Date.parse(b.archived_at ?? '') || 0) - (Date.parse(a.archived_at ?? '') || 0))
  // where the operator left off here, among the active; not attention.
  const leftOff = lastInstructed(active)

  const attempt = async (action: () => Promise<unknown>) => {
    setError(null)
    try {
      await action()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
  }

  const onRename = (event: FormEvent) => {
    event.preventDefault()
    void attempt(() => renameProject(project.id, name))
  }

  return (
    <article className="detail">
      <header>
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
        <code>{project.checkout}</code>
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
        // the environment section lists what is missing only once the
        // project has a resolution; before one, the reason is the start-up
        // check's, and the notice gives it itself.
        <p className="notice" role="note">
          Claude Code cannot run here yet, so there is nothing to trust: {project.environment?.resolved ? 'the environment section below says what is missing' : claudeCannotRun}. Once it
          can run, it asks once, in a terminal, whether to trust this checkout; mega will not accept that for you.
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <EnvironmentSection key={project.id} project={project} />
      <section>
        <div className="section-head">
          <h2>Conversations</h2>
          <span className="section-actions">
            <IconButton icon="download" label={heldBy ??  'Adopt a session'} disabled={heldBy !== null} onClick={onAdopt} />
            <IconButton
              icon="add_comment"
              label={heldBy ?? 'New conversation'}
              word={firstConversation ? 'New conversation' : undefined}
              disabled={heldBy !== null}
              onClick={onLaunch}
            />
          </span>
        </div>
        {active.length === 0 ? (
          <p className="muted">{archived.length === 0 ? 'No conversations yet.' : 'No active conversations.'}</p>
        ) : (
          <ul className="conversation-list">
            {active.map((conversation) => (
              <li key={conversation.id}>
                <button
                  type="button"
                  className="tree-item"
                  onClick={() => select({ kind: 'conversation', id: conversation.id })}
                >
                  <AttentionMark conversation={conversation} stale={stale} />
                  <span className="tree-label">{conversation.title}</span>
                  <Types types={conversation.types} />
                  <WorkingContexts conversation={conversation} />
                  {leftOff.has(conversation.id) && <LastInstructed conversation={conversation} />}
                  <span className="muted">{conversation.harness}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
      {archived.length > 0 && (
        <section className="archived">
          <div className="section-head">
            <h2>Archived</h2>
          </div>
          <ul className="conversation-list archived-list">
            {archived.map((conversation) => {
              const at = new Date(conversation.archived_at ?? '')
              return (
                <li key={conversation.id}>
                  <button
                    type="button"
                    className="tree-item"
                    onClick={() => select({ kind: 'conversation', id: conversation.id })}
                  >
                    <HarnessIcon harness={conversation.harness} />
                    <span className="tree-label">{conversation.title}</span>
                    <Types types={conversation.types} />
                    <WorkingContexts conversation={conversation} />
                    <span className="muted archived-at" title={`Archived ${fullTime(at)}`}>
                      archived {shortTime(at)}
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
        </section>
      )}
      <form className="inline-form" onSubmit={onRename}>
        <label htmlFor="project-name">Name</label>
        <input id="project-name" value={name} onChange={(event) => setName(event.target.value)} />
        <IconButton type="submit" icon="edit" label="Rename the project" word="Rename" disabled={name.trim() === '' || name.trim() === project.name} />
      </form>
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
    </article>
  )
}
