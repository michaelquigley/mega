import { useContext, useState, type FormEvent, type MouseEvent, type ReactNode } from 'react'
import { createWorkspace, deleteWorkspace, joinWorkspace, leaveWorkspace, renameWorkspace, showOutside, starInWorkspace, starProject } from '../api'
import { onCentral } from '../central'
import { hashOf, openSuspended, ordinaryPress, workspaceHref } from '../selection'
import { isSuspended } from '../suspension'
import { Owners, placed } from '../owners'
import { byName } from '../tree'
import type { Project, State, Workspace } from '../types'
import { allProjects, switcherShortcut, workspaceOrder, type View, type Wait } from '../workspaces'
import { Icon, IconButton } from './Icon'
import { OwnerName } from './Owner'
import { PopOut } from './PopOut'

interface SwitcherProps {
  workspaces: Workspace[]
  view: View
  // what waits in each workspace whose needs-you list holds anything
  // (needing), marked in the list while it is open, and whether the state is
  // last known.
  needs: ReadonlyMap<string | null, Wait>
  stale: boolean
  // on the rail: a glyph alone, its list beside the rail; else a line with
  // the workspace's name, its list below it.
  rail: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  // an ordinary press on a choice switches the tab in place.
  onSwitch: (id: string | null) => void
  // the glyphs under the list.
  onManage?: () => void
  onNew?: () => void
}

// WorkspaceSwitcher is the side panel's line above the needs-you list, and
// the rail's glyph at its head: the tab's workspace, which opens the list of
// them, all projects first and the named workspaces by name, each that needs
// the operator marked with a square at its left, in a request's colour while
// one waits there and unread's while only output does, the current
// one checked at its right, then Manage workspace and New workspace as two
// glyphs side by side. the marks are only in the open list. closed, the
// switcher says of other workspaces only what waits outside this one, while
// it shows activity outside it (view.outside): a small square at the layers
// glyph's upper right, coloured the same by what waits outside
// (view.outsideWaits), and the count in its title and accessible name. each
// choice is a link
// to the workspace's address, so a middle or modified press opens it in a
// new tab with nothing selected, and an ordinary press switches in place.
export function WorkspaceSwitcher({ workspaces, view, needs, stale, rail, open, onOpenChange, onSwitch, onManage, onNew }: SwitcherProps) {
  const outside = view.outside > 0
  const outsideText = `${stale ? 'Last known: ' : ''}${view.outside} waiting outside this workspace`
  const label = `${view.name}. Switch workspace (${switcherShortcut})${outside ? `. ${outsideText}` : ''}`
  const glyph = (
    <span className="workspace-glyph">
      <Icon name="layers" />
      {outside && <span className={`workspace-outside-mark${view.outsideWaits === 'unread' ? ' unread' : ''}${stale ? ' mark-stale' : ''}`} aria-hidden="true" />}
    </span>
  )
  const choice = (id: string | null, name: string) => {
    const current = id === view.id
    // the square, said as the choice's description; a quiet row keeps its
    // place empty, so the names line up.
    const needed = needs.get(id)
    const needsText = stale ? 'Last known: needs you' : 'Needs you'
    const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
      if (!ordinaryPress(event)) {
        return
      }
      event.preventDefault()
      onOpenChange(false)
      if (!current) {
        onSwitch(id)
      }
    }
    return (
      <li key={id ?? ''}>
        <a className="workspace-choice" href={workspaceHref(id)} aria-current={current ? 'true' : undefined} aria-description={needed ? needsText : undefined} onClick={onClick}>
          <span className="workspace-needs">{needed && <span className={`mark mark-needs-you${needed === 'unread' ? ' unread' : ''}${stale ? ' mark-stale' : ''}`} title={needsText} aria-hidden="true" />}</span>
          <span className="workspace-choice-name">{name}</span>
          {current && <Icon name="check" />}
        </a>
      </li>
    )
  }
  return (
    <PopOut
      face={{
        className: rail ? 'workspace-switch rail-switch' : 'workspace-switch',
        content: rail ? (
          glyph
        ) : (
          <>
            {glyph}
            <span className="workspace-switch-name">{view.name}</span>
            <Icon name="expand_more" />
          </>
        ),
      }}
      label={label}
      title="Workspaces"
      side={rail ? 'beside' : 'down'}
      className="workspace-pop-out"
      open={open}
      onOpenChange={onOpenChange}
    >
      <ul className="workspace-choices">
        {choice(null, allProjects)}
        {workspaceOrder(workspaces).map((w) => choice(w.id, w.name))}
      </ul>
      {onNew && (
        <div className="workspace-actions">
          {!view.unavailable && onManage && (
            <IconButton
              icon="settings"
              label="Manage workspace"
              onClick={() => {
                onOpenChange(false)
                onManage()
              }}
            />
          )}
          <IconButton
            icon="add"
            label="New workspace"
            onClick={() => {
              onOpenChange(false)
              onNew()
            }}
          />
        </div>
      )}
    </PopOut>
  )
}

// Unavailable is the main column for an address naming a workspace this mega
// does not hold, a deleted one or a stale bookmark: it says so and offers the
// switcher, and never shows all projects in its place.
export function Unavailable({ onChoose }: { onChoose: () => void }) {
  return (
    <section className="workspace-empty" role="status">
      <h1>Workspace unavailable</h1>
      <p className="muted">This address names a workspace that does not exist here.</p>
      <IconButton icon="layers" label={`Choose a workspace (${switcherShortcut})`} word="Choose a workspace" onClick={onChoose} />
    </section>
  )
}

// EmptyWorkspace is the main column for a workspace that holds no project.
export function EmptyWorkspace({ name, onManage }: { name: string; onManage: () => void }) {
  return (
    <section className="workspace-empty">
      <h1>{name}</h1>
      <p className="muted">No projects here yet.</p>
      <IconButton icon="settings" label="Manage workspace" word="Manage workspace" onClick={onManage} />
    </section>
  )
}

// SuspendedLink opens Search for the tab's workspace's suspended projects.
export function SuspendedLink({ children }: { children: ReactNode }) {
  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (ordinaryPress(event)) {
      event.preventDefault()
      openSuspended()
    }
  }
  return (
    <a className="plain-link" href={hashOf({ kind: 'search', id: '' })} onClick={onClick}>
      {children}
    </a>
  )
}

// NoActiveProjects is the main column while every project in the tab's
// workspace is suspended. unreported names central's machines that have yet to
// say what they hold.
export function NoActiveProjects({ view, unreported }: { view: View; unreported: string[] }) {
  return (
    <section className="workspace-empty">
      <h1>No active projects</h1>
      <p className="muted">{view.workspace ? `Every project shown in ${view.name} is suspended.` : 'Every project shown here is suspended.'}</p>
      <p>
        <SuspendedLink>Find suspended projects</SuspendedLink>
      </p>
      {unreported.map((name) => (
        <p key={name} className="muted unreported">
          {name} hasn&apos;t reported yet.
        </p>
      ))}
    </section>
  )
}

// NewWorkspace is the main column's form for a new workspace: a name, which
// the service checks, and then the new workspace's own page. onCreated opens
// that page once a read of mega's state holds the workspace, and says
// whether it could. when it could not, the workspace is still made: the form
// goes, so nothing invites making it again, and the page says so.
export function NewWorkspace({ onCreated, onCancel }: { onCreated: (workspace: Workspace) => Promise<boolean>; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [created, setCreated] = useState<Workspace | null>(null)
  const [unopened, setUnopened] = useState(false)
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    setBusy(true)
    let workspace: Workspace
    try {
      workspace = await createWorkspace(name)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      setBusy(false)
      return
    }
    setCreated(workspace)
    if (!(await onCreated(workspace))) {
      setUnopened(true)
    }
  }
  return (
    <article className="detail workspace-page">
      <h1>New workspace</h1>
      {created === null ? (
        <form className="inline-form" onSubmit={(event) => void onSubmit(event)}>
          <input aria-label="Workspace name" placeholder="Workspace name" autoFocus value={name} onChange={(event) => setName(event.target.value)} />
          <IconButton type="submit" icon="add" label="Create the workspace" disabled={busy || name.trim() === ''} />
          <IconButton icon="close" label="Cancel" onClick={onCancel} />
        </form>
      ) : (
        unopened && (
          <>
            <p className="workspace-created" role="status">
              Created <strong>{created.name}</strong>, but mega&rsquo;s state could not be read, so it cannot be opened yet. Choose it from the switcher once the page has caught up.
            </p>
            <IconButton icon="close" label="Close" onClick={onCancel} />
          </>
        )
      )}
      {error && <p className="error">{error}</p>}
    </article>
  )
}

// ManageWorkspace is a workspace's own page, in the main column: its name,
// whether it counts what waits outside it, and every registered project by
// name, each with its checkout and, on central, its machine, whether it is
// a member, whether it is suspended, and its star here, offered only beside a
// member. every change is
// saved at once, as one command for one project, and the page shows what the
// service confirmed;
// a refusal is said under the head. all projects holds every project, so
// only its stars change. a named workspace can be deleted, which leaves its
// projects and their conversations in mega.
export function ManageWorkspace({ state, view, onDeleted }: { state: State; view: View; onDeleted: () => void }) {
  const [error, setError] = useState<string | null>(null)
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const workspace = view.workspace
  const attempt = async (action: () => Promise<unknown>): Promise<boolean> => {
    setError(null)
    try {
      await action()
      return true
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      return false
    }
  }
  const members = new Map(workspace?.members.map((m) => [m.project_id, m.starred]) ?? state.projects.map((p) => [p.id, p.starred]))
  const projects = [...state.projects].sort(byName)
  const ownerOf = useContext(Owners)
  const star = (project: Project) => {
    const starred = members.get(project.id) === true
    return (
      <IconButton
        className="star"
        icon={starred ? 'star' : 'star_border'}
        label={`${starred ? 'Unstar' : 'Star'} ${placed(project.name, ownerOf(project.owner))} in ${view.name}`}
        aria-pressed={starred}
        onClick={() => void attempt(() => (workspace ? starInWorkspace(workspace.id, project.id, !starred) : starProject(project.id, !starred)))}
      />
    )
  }
  return (
    <article className="detail workspace-page">
      <header className="workspace-head">
        <h2>Workspace</h2>
        {renaming && workspace ? (
          <RenameWorkspace workspace={workspace} onDone={() => setRenaming(false)} attempt={attempt} />
        ) : (
          <div className="project-title">
            <h1>{view.name}</h1>
            {workspace && <IconButton className="star" icon="edit" label="Rename the workspace" onClick={() => setRenaming(true)} />}
          </div>
        )}
      </header>
      {workspace && (
        <label className="workspace-outside">
          <input type="checkbox" checked={workspace.show_outside} onChange={(event) => void attempt(() => showOutside(workspace.id, event.target.checked))} />
          <span>
            Show activity outside this workspace
            <span className="muted workspace-note">
              Mark the switcher when something waits elsewhere and include it in the tab count.{onCentral && ' Include it, without names, in the activity on Environments.'}
            </span>
          </span>
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <section className="workspace-projects" aria-label="Projects">
        <div className="workspace-projects-head">
          <h2>Projects</h2>
          <span className="muted">
            {/* the members shown: central keeps a member whose machine has not
                reported since it started, and shows it once it does. */}
            {view.projects.length} of {projects.length}
          </span>
          <span className="workspace-star-head">Star</span>
        </div>
        {projects.length === 0 ? (
          <p className="muted">{onCentral ? 'No projects to show yet.' : 'No projects are registered yet.'}</p>
        ) : (
          <ul className="workspace-list">
            {projects.map((project) => {
              const member = members.has(project.id)
              return (
                <li key={project.id} className={member ? 'member' : undefined}>
                  <label>
                    <input
                      type="checkbox"
                      aria-label={`Include ${placed(project.name, ownerOf(project.owner))}`}
                      checked={member}
                      disabled={!workspace}
                      onChange={(event) =>
                        void attempt(() => (event.target.checked ? joinWorkspace(workspace!.id, project.id) : leaveWorkspace(workspace!.id, project.id)))
                      }
                    />
                    <span className="workspace-project-name">
                      {project.name}
                      <OwnerName owner={ownerOf(project.owner)} />
                      {isSuspended(project) && <span className="tag">Suspended</span>}
                    </span>
                    <code className="workspace-project-checkout">{project.checkout}</code>
                  </label>
                  <span className="workspace-star">{member && star(project)}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
      {workspace && (
        <section className="danger">
          {confirming ? (
            <>
              <p>
                Delete <strong>{workspace.name}</strong>? Its projects and their conversations stay in mega.
              </p>
              <span className="actions-row">
                <IconButton
                  icon="delete"
                  label="Delete the workspace"
                  word="Delete workspace"
                  onClick={() =>
                    void attempt(() => deleteWorkspace(workspace.id)).then((ok) => {
                      if (ok) {
                        onDeleted()
                      }
                    })
                  }
                />
                <IconButton icon="close" label="Cancel" word="Cancel" onClick={() => setConfirming(false)} />
              </span>
            </>
          ) : (
            <IconButton icon="delete" label="Delete workspace" word="Delete workspace" onClick={() => setConfirming(true)} />
          )}
        </section>
      )}
    </article>
  )
}

function RenameWorkspace({ workspace, onDone, attempt }: { workspace: Workspace; onDone: () => void; attempt: (action: () => Promise<unknown>) => Promise<boolean> }) {
  const [name, setName] = useState(workspace.name)
  const onSubmit = (event: FormEvent) => {
    event.preventDefault()
    void attempt(() => renameWorkspace(workspace.id, name)).then((ok) => ok && onDone())
  }
  return (
    <form className="inline-form" onSubmit={onSubmit}>
      <input aria-label="Workspace name" autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      <IconButton type="submit" icon="check" label="Rename the workspace" disabled={name.trim() === '' || name.trim() === workspace.name} />
      <IconButton icon="close" label="Cancel" onClick={onDone} />
    </form>
  )
}
