import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { select } from '../selection'
import { joinWorkspace, leaveWorkspace, reactivateConversation, removeProject, renameProject, starInWorkspace, starProject, setProjectMcpProfile, type View } from '../api'
import { environmentReason, missingReason } from '../checkout'
import { harnessLabel } from '../harnesses'
import { contextGroups, rowName } from '../naming'
import type { Conversation, Project, Workspace } from '../types'
import { AttentionMark } from './AttentionMark'
import { environmentState } from '../environment'
import { EnvironmentNotice, EnvironmentSection } from './EnvironmentSection'
import { profileGone, profileOffered } from '../profiles'
import { ProfileSelect } from './ProfileSelect'
import { Icon, IconButton } from './Icon'
import { fullTime, shortTime } from '../zone'
import { Types, WorkingContexts } from './Naming'
import { onCentral } from '../central'
import { movedOn, type Owner } from '../owners'
import { ask, isSuspended, settleAsked, useAsked } from '../suspension'
import { OwnerName } from './Owner'
import { workspaceOrder } from '../workspaces'

interface ProjectDetailProps {
  // the project, with its star in the tab's workspace.
  project: Project
  // the machine it is on, for which every command may wait.
  owner: Owner
  // the tab's named workspace, whose star the page's star is, or null for
  // all projects, where it is the project's own; and every named workspace,
  // for the project's memberships.
  workspace: Workspace | null
  workspaces: Workspace[]
  conversations: Conversation[]
  stale: boolean
  onLaunch: () => void
  onAdopt: () => void
  // why new work waits, or null: launches and adoptions wait, and say so.
  heldBy: string | null
  // why Claude Code cannot run here, or null: the trust notice waits for it.
  claudeCannotRun: string | null
  // why Suspend and Resume wait for a shutdown of its machine asked for from
  // this page, or null. a gate only armed holds neither.
  stopping: string | null
  // reads mega's state again, after a Suspend or a Resume is answered.
  refresh: () => Promise<unknown>
}

// ProjectDetail is a project's page: its name, star and checkout, with Adopt
// and New conversation; what keeps work from starting here, said above the
// list; its active conversations, grouped by working context as the side
// tree groups them; and under them three disclosures, closed at first: the
// archive, the environment, whose summary says where it comes from and
// whether it is ready, and the project's settings. at its foot is Suspend. a
// suspended project's page says so in place of what keeps work from starting,
// with Resume, and offers nothing that would run in the checkout: a checkout
// that is gone is ordinary there.
export function ProjectDetail({ project, owner, workspace, workspaces, conversations, stale, onLaunch, onAdopt, heldBy, claudeCannotRun, stopping, refresh }: ProjectDetailProps) {
  const [error, setError] = useState<string | null>(null)
  // confirming holds the view Remove was first pressed in: the second press
  // acts from it, and waits once the machine's view has moved on.
  const [confirming, setConfirming] = useState<{ view: View } | null>(null)
  const confirmedFrom = confirming !== null && (!onCentral || (confirming.view !== undefined && confirming.view === owner.view))
  const [open, setOpen] = useState({ archived: false, settings: false })
  // the environment closes whenever the page sees the project suspended or
  // loses its machine, and stays closed once a live, active report is back:
  // looking up the approved version runs Git in the checkout, so it waits for
  // the operator to open it again.
  const suspended = isSuspended(project)
  const quiet = stale || suspended
  // turn numbers the changes between the two, and the environment is open only
  // in the turn it was opened in. a reset of its state in the render itself is
  // not enough: React can bring back a value a press had set (journal,
  // 2026-12-29).
  const [turns, setTurns] = useState({ quiet, turn: 0 })
  if (quiet !== turns.quiet) {
    setTurns({ quiet, turn: turns.turn + 1 })
  }
  const turn = quiet === turns.quiet ? turns.turn : turns.turn + 1
  const [environmentOpen, setEnvironmentOpen] = useState<number | null>(null)
  const showsEnvironment = environmentOpen === turn
  const toggle = (part: keyof typeof open) => (now: boolean) => setOpen((was) => (was[part] === now ? was : { ...was, [part]: now }))
  // the environment's disclosure, which the notice above the list opens,
  // brings into view and puts the focus on.
  const environment = useRef<HTMLDetailsElement>(null)
  const showEnvironment = () => {
    flushSync(() => setEnvironmentOpen(turn))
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
  // the named workspaces by name, and those the project is in.
  const named = workspaceOrder(workspaces)
  const memberOf = named.filter((w) => w.members.some((m) => m.project_id === project.id))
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

  const missing = suspended ? undefined : project.checkout_missing
  return (
    <article className="detail project-page">
      <header className="project-head">
        {/* the star, by the name, is the project's star in the tab's
            workspace, central's own on central: saved at once, and a
            refusal is said below, as the page's other refusals are.
            starred, the project heads the side panel's tree there. */}
        <div className="project-title">
          <h1>{project.name}</h1>
          <IconButton
            className="star"
            icon={project.starred ? 'star' : 'star_border'}
            label={`${project.starred ? 'Unstar' : 'Star'} ${project.name} in ${workspace?.name ?? 'all projects'}`}
            aria-pressed={project.starred}
            onClick={() => void attempt(() => (workspace ? starInWorkspace(workspace.id, project.id, !project.starred) : starProject(project.id, !project.starred)))}
          />
        </div>
        {!suspended && (
          <span className="section-actions project-actions">
            <IconButton icon="download" label={heldBy ?? 'Adopt a session'} word="Adopt" disabled={heldBy !== null} onClick={onAdopt} />
            <IconButton icon="add_comment" label={heldBy ?? 'New conversation'} word={conversations.length === 0 && 'New conversation'} disabled={heldBy !== null} onClick={onLaunch} />
          </span>
        )}
        <span className="project-checkout">
          <OwnerName owner={owner} />
          <code>{project.checkout}</code>
        </span>
        {heldHere && !suspended && <p className="held-reason">{heldHere}</p>}
      </header>
      {suspended && <Suspended project={project} owner={owner} stale={stale} stopping={stopping} refresh={refresh} />}
      {missing && (
        <p className="notice checkout-missing-notice" role="alert">
          The checkout <code>{project.checkout}</code> {missing === 'not readable' ? 'is not readable' : missing === 'not a directory' ? 'is not a directory' : 'does not exist'}, so nothing can start here: no new conversation, adoption, prompt or Start. The
          conversations and their history are still here. Put the checkout back at that path, or remove the project and register it again where it is now.
        </p>
      )}
      {project.untrusted && !suspended && !missing && !claudeCannotRun && (
        <p className="notice" role="note">
          Claude has not been trusted in this checkout, so it ignores the project&apos;s permission
          rules. Run <code>claude</code> here once and accept the trust dialog; mega will not
          accept it for you.
        </p>
      )}
      {project.untrusted && !suspended && !missing && claudeCannotRun && (
        // the environment lists what is missing only once the project has a
        // resolution; before one, the reason is the start-up check's, and the
        // notice gives it itself.
        <p className="notice" role="note">
          mega cannot launch Claude here yet: {project.environment?.resolved ? 'the environment, below, says what is missing' : claudeCannotRun}. If Claude Code
          is installed, you can already run <code>claude</code> in a terminal in this checkout and answer its trust prompt; mega will not accept it for you.
        </p>
      )}
      {!suspended && <EnvironmentNotice project={project} onShow={showEnvironment} />}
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
                      disabled={owner.waits !== null}
                      onClick={() => void attempt(() => reactivateConversation(conversation.id, owner.view))}
                    />
                  </li>
                )
              })}
            </ul>
          </Disclosure>
        )}
        {/* put away with the project and kept in the page, so an override
            being typed is there on return. */}
        {project.environment && (
          <Disclosure
            ref={environment}
            hidden={suspended}
            className="environment-disclosure"
            label="Environment"
            summary={<EnvironmentSummary project={project} />}
            open={showsEnvironment}
            onToggle={(now) => setEnvironmentOpen(now ? turn : null)}
          >
            <fieldset className="commands" disabled={owner.waits !== null}>
              <EnvironmentSection key={project.id} project={project} compare={showsEnvironment && !quiet} />
            </fieldset>
          </Disclosure>
        )}
        <Disclosure
          className="settings"
          label="Project settings"
          summary={memberOf.length > 0 && <span className="settings-workspaces">{memberOf.map((w) => w.name).join(' · ')}</span>}
          open={open.settings}
          onToggle={toggle('settings')}
        >
          <fieldset className="commands" disabled={owner.waits !== null}>
            <RenameField key={project.name} project={project} onRename={(name) => void attempt(() => renameProject(project.id, name, owner.view))} />
            {profileOffered(owner.mcpProfiles, project.mcp_profile ?? '') && <ProfileField key={project.mcp_profile ?? ''} project={project} owner={owner} />}
          </fieldset>
          {/* the workspaces are the page's own arrangement, central's on
              central, and never wait for the project's machine. */}
          {named.length > 0 && (
            <fieldset className="project-workspaces">
              <legend>Workspaces</legend>
              {named.map((w) => {
                const member = w.members.some((m) => m.project_id === project.id)
                return (
                  <label key={w.id}>
                    <input
                      type="checkbox"
                      checked={member}
                      onChange={(event) => void attempt(() => (event.target.checked ? joinWorkspace(w.id, project.id) : leaveWorkspace(w.id, project.id)))}
                    />
                    {w.name}
                  </label>
                )
              })}
            </fieldset>
          )}
          <fieldset className="commands" disabled={owner.waits !== null}>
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
                  {!confirmedFrom && <p className="notice">{movedOn}</p>}
                  <span className="actions-row">
                    <IconButton
                      icon="delete"
                      label="Remove the project from mega"
                      word="Remove"
                      disabled={unsettled.length > 0 || !confirmedFrom}
                      onClick={() => void attempt(() => removeProject(project.id, confirming.view))}
                    />
                    <IconButton icon="close" label="Cancel" onClick={() => setConfirming(null)} />
                  </span>
                </>
              ) : (
                <IconButton icon="delete" label="Remove from mega" word="Remove from mega" onClick={() => setConfirming({ view: owner.view })} />
              )}
            </section>
          </fieldset>
        </Disclosure>
      </div>
      {!suspended && project.suspension !== undefined && <Suspend project={project} owner={owner} stale={stale} stopping={stopping} refresh={refresh} />}
    </article>
  )
}

interface SuspensionProps {
  project: Project
  owner: Owner
  stale: boolean
  stopping: string | null
  refresh: () => Promise<unknown>
}

// useSuspension is the one press Suspend and Resume are: why it waits, or null
// once it can be pressed, whether either is on its way, which holds both,
// whether this one is, and what came of the last, until the page is left or the
// project gets where it was asked to be. it waits for the page to be current,
// for the machine and for a stop under way.
//
// the page can be long, and Suspend is at its foot, so what is said of a press
// is brought into view in the tab that pressed: that it is on its way, at the
// press, and why it was not done, whenever that comes. nothing else moves the
// page, so a change made in another tab leaves a reader where they are.
function useSuspension({ project, owner, stale, stopping, refresh }: SuspensionProps, command: 'suspend' | 'resume') {
  const { id } = project
  const last = useAsked(id)
  // what came of the other command, whose control this one stands in place of,
  // is past.
  const past = last !== null && !last.sending && last.command !== command
  useEffect(() => {
    if (past) {
      settleAsked(id)
    }
  }, [past, id])
  useEffect(() => () => settleAsked(id), [id])
  const sending = last?.sending ?? false
  const waits = stopping ?? owner.waits ?? (stale ? 'Waiting for the page to catch up with mega' : null)
  const progress = useRef<HTMLParagraphElement>(null)
  const refusal = useRef<HTMLParagraphElement>(null)
  const press = () => {
    if (!sending && waits === null) {
      flushSync(() => void ask(id, command, owner.name ?? 'mega', owner.view, refresh))
      progress.current?.scrollIntoView({ block: 'nearest' })
    }
  }
  const said = past ? null : (last?.said ?? null)
  useLayoutEffect(() => {
    if (said !== null) {
      refusal.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [said])
  // the page can hear the project is suspended before the Suspend is answered,
  // and its Resume is not what is on its way then.
  const under = sending && last?.command === command
  return { last, sending, under, waits, said, press, progress, refusal }
}

// Suspend puts the project away, from the foot of its page: what that does,
// what to save first, and the machine's refusal, which names what is at work.
function Suspend(props: SuspensionProps) {
  const { project, owner } = props
  const { sending, under, waits, said, press, progress, refusal } = useSuspension(props, 'suspend')
  return (
    <section className="danger project-suspend" aria-label="Suspend project">
      <p>
        Put this project away until you resume it. Suspending releases its idle agents on {owner.name ?? 'this machine'} across every workspace, and takes the project off the side panel. Its history stays, here and in Search.
      </p>
      {project.ranger_project && <p>Save Ranger edits first. Suspending closes this project&apos;s Ranger panes and discards unsaved edits.</p>}
      <span className="actions-row">
        <IconButton icon="pause" label={waits ?? 'Suspend project'} word="Suspend project" disabled={sending || waits !== null} onClick={press} />
      </span>
      {under && (
        <p ref={progress} className="muted" role="status">
          Suspending: waiting for its idle agents to stop, which can take half a minute.
        </p>
      )}
      {said && (
        <p ref={refusal} className="error" role="alert">
          {said}
        </p>
      )}
    </section>
  )
}

// Suspended says that a project is put away, what can be done meanwhile, what
// to look at before its checkout goes, and how to take it up again. the page's
// last report of a missing checkout does not hold Resume: the machine looks at
// that moment.
function Suspended(props: SuspensionProps) {
  const { owner, stale } = props
  const { last, sending, under, waits, said, press, progress, refusal } = useSuspension(props, 'resume')
  // put away from this tab, the page goes to its head, where this stands under
  // the project's name and path. put away from another, it stays.
  const panel = useRef<HTMLElement>(null)
  const pressedHere = last?.command === 'suspend' && !last.refused
  useLayoutEffect(() => {
    if (pressedHere) {
      panel.current?.closest('.main')?.scrollTo(0, 0)
      panel.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [pressedHere])
  return (
    <section ref={panel} className="project-suspended" aria-label="Suspended">
      <h2>{stale ? 'Suspended (last known)' : 'Suspended'}</h2>
      <p>
        Nothing runs here on {owner.name ?? 'this machine'} until you resume the project. You can read its conversations. If the checkout has been taken away, put it back at its path, whole, before you resume.
      </p>
      <p className="muted">Check earlier stop warnings, detached jobs and other writers before removing the checkout. mega can&apos;t tell whether its files are at rest.</p>
      <span className="actions-row">
        <IconButton icon="play_arrow" label={waits ?? 'Resume project'} word="Resume project" disabled={sending || waits !== null} onClick={press} />
      </span>
      {under && (
        <p ref={progress} className="muted" role="status">
          Resuming.
        </p>
      )}
      {said && (
        <p ref={refusal} className="error" role="alert">
          {said}
        </p>
      )}
    </section>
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
      <IconButton type="submit" icon="check" label="Rename the project" disabled={name.trim() === '' || name.trim() === project.name} />
    </form>
  )
}

// ProfileField is the MCP profile the project prefers for new conversations,
// changed on Save, with the machine's default as the choice of none. an edit
// is saved from the view it was begun in, and waits once the machine's view
// has moved on. it is keyed by the preference, so it starts again from the one
// the stream brings.
function ProfileField({ project, owner }: { project: Project; owner: Owner }) {
  const saved = project.mcp_profile ?? ''
  const [edit, setEdit] = useState<{ name: string; view: View } | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const name = edit?.name ?? saved
  const current = edit === null || !onCentral || (edit.view !== undefined && edit.view === owner.view)
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (edit === null || saving || !current || name === saved || profileGone(owner.mcpProfiles, name)) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      await setProjectMcpProfile(project.id, name, edit.view)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
    }
    setSaving(false)
  }
  return (
    <form className="profile-form" onSubmit={(event) => void onSubmit(event)}>
      <ProfileSelect
        label="MCP profile for new conversations"
        profiles={owner.mcpProfiles}
        value={name}
        fallback={owner.mcpDefault ?? ''}
        disabled={saving}
        onChange={(next) => setEdit({ name: next, view: edit ? edit.view : owner.view })}
      />
      {!current && <p className="notice">{movedOn}</p>}
      {error && <p className="error">{error}</p>}
      <span className="actions-row">
        <IconButton type="submit" icon="check" label="Save the MCP profile for new conversations" disabled={saving || !current || name === saved || profileGone(owner.mcpProfiles, name)} />
        {edit !== null && name !== saved && <IconButton icon="close" label="Cancel the change of MCP profile" disabled={saving} onClick={() => setEdit(null)} />}
      </span>
    </form>
  )
}

// Disclosure is one of the page's parts below the list: a summary line with
// its name and what it holds, which opens it, and its body.
function Disclosure({
  ref,
  hidden = false,
  className,
  label,
  summary,
  open,
  onToggle,
  children,
}: {
  ref?: Ref<HTMLDetailsElement>
  // hidden takes the part off the page and keeps what is in it.
  hidden?: boolean
  className: string
  label: string
  summary?: ReactNode
  open: boolean
  onToggle: (open: boolean) => void
  children: ReactNode
}) {
  return (
    <details ref={ref} hidden={hidden} className={`disclosure ${className}`} open={open} onToggle={(event) => onToggle(event.currentTarget.open)}>
      <summary>
        <Icon name="chevron_right" />
        <span className="disclosure-label">{label}</span>
        {summary && <span className="disclosure-summary">{summary}</span>}
      </summary>
      <div className="disclosure-body">{children}</div>
    </details>
  )
}
