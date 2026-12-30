import { useContext, useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { createProject, getFolders, registerOn, unanswered, type Folders, type View } from '../api'
import { onCentral } from '../central'
import { Owners } from '../owners'
import type { Environment, State, Workspace } from '../types'
import { shows, viewOf } from '../workspaces'
import { IconButton } from './Icon'
import { DialogStaleNotice } from './DialogStaleNotice'

interface RegisterProjectDialogProps {
  // the tab's named workspace as the dialog opens, which the project joins
  // as it is registered, or null for all projects, where it starts alone.
  // the dialog keeps the one it opened with: a workspace deleted meanwhile
  // is refused by the service, never turned into a registration into All
  // projects. central refuses one gone before it registers too; one gone
  // while central waits for the machine's report leaves the project
  // registered, in all projects alone, and the dialog says so.
  workspace: Workspace | null
  // the machines central's page can register on, none on a standalone page.
  machines: Environment[]
  // refresh reads the page's state again, and resolves with what it read,
  // null when it could not.
  refresh: () => Promise<State | null>
  onClose: () => void
  // onSelect shows a project the dialog registered, as it closes.
  onSelect: (id: string) => void
}

// Chosen is the machine a registration goes to on central's page, with the
// view of it the operator chose it in: what the dialog lists and registers
// is of that view, and stops when the machine's view is another. a
// standalone page has the one machine, always current.
interface Chosen {
  id: string
  view: View
}

// where a checkout field's text points: the folder to list, and the start
// of the name being typed in it. "~/Repos/al" lists ~/Repos for names
// starting "al"; "~/Repos/" lists ~/Repos whole.
function pointsAt(text: string): { dir: string; prefix: string } | null {
  const cut = text.lastIndexOf('/')
  if (cut < 0) {
    return null
  }
  return { dir: cut === 0 ? '/' : text.slice(0, cut), prefix: text.slice(cut + 1) }
}

const join = (dir: string, name: string) => (dir === '/' ? `/${name}` : `${dir}/${name}`)

// the folder a checkout names, without a trailing slash.
const trimmed = (text: string) => (text.length > 1 && text.endsWith('/') ? text.slice(0, -1) : text).trim()

const baseName = (text: string) => {
  const path = trimmed(text)
  return path.slice(path.lastIndexOf('/') + 1)
}

// RegisterProjectDialog registers a checkout as a project. its field takes a
// path, ~ for the home directory, and completes it from the service: below
// it, the folder being looked at, its folders to click through, and a way up
// that stops at the projects root (config projects_root). a path typed in
// full is registered wherever it is; only what is listed is confined to the
// root. the name follows the folder until it is changed by hand.
//
// on central's page the operator first chooses a live machine, the only one
// if there is one, and the folders are that machine's. the registration and
// the place in central's workspace are two steps, and the dialog says what
// came of each: it closes only when the project is to be seen where the tab
// is, and a registration whose answer was lost is never asked again for the
// operator.
export function RegisterProjectDialog({ workspace: opened, machines, refresh, onClose, onSelect }: RegisterProjectDialogProps) {
  const [workspace] = useState(opened)
  const owners = useContext(Owners)
  const live = machines.filter((m) => owners(m.id).live)
  const [chosen, setChosen] = useState<Chosen | null>(() =>
    !onCentral ? { id: '', view: undefined } : live.length === 1 ? { id: live[0].id, view: owners(live[0].id).view } : null,
  )
  const owner = chosen && owners(chosen.id || undefined)
  const machine = owner?.name ?? ''
  const current = chosen !== null && owner !== null && (!onCentral || (owner.view !== undefined && owner.view === chosen.view))
  const [outcome, setOutcome] = useState<string | null>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const checkoutRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()
  const [name, setName] = useState('')
  const [named, setNamed] = useState(false)
  const [checkout, setCheckout] = useState('')
  const [listing, setListing] = useState<{ dir: string; folders: Folders | null; error: string | null } | null>(null)
  const [selected, setSelected] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // showModal moves the focus to the dialog's first control, its close
  // button, so the field is focused after it.
  useEffect(() => {
    dialogRef.current?.showModal()
    checkoutRef.current?.focus()
  }, [])

  // the field starts at the chosen machine's projects root. what a machine
  // answers after another is chosen is dropped.
  useEffect(() => {
    if (chosen === null) {
      return
    }
    let current = true
    getFolders('', chosen.id).then(
      (root) => {
        if (current) {
          setCheckout((text) => text || `${root.path}/`)
          setListing({ dir: root.path, folders: root, error: null })
        }
      },
      (failure: unknown) => current && setListing({ dir: '', folders: null, error: failure instanceof Error ? failure.message : String(failure) }),
    )
    return () => {
      current = false
    }
  }, [chosen])

  // choosing a machine, or the same one again from its view now, starts the
  // dialog over on it.
  const choose = (id: string) => {
    setChosen({ id, view: owners(id).view })
    setCheckout('')
    setListing(null)
    setName('')
    setNamed(false)
    setSelected(0)
    setError(null)
    setOutcome(null)
  }

  // the folder the field points at is listed, a moment after typing settles.
  const at = pointsAt(checkout)
  const dir = at?.dir ?? null
  useEffect(() => {
    if (chosen === null || dir === null || dir === listing?.dir) {
      return
    }
    let current = true
    const timer = window.setTimeout(() => {
      getFolders(dir, chosen.id).then(
        (folders) => current && setListing({ dir, folders, error: null }),
        (failure: unknown) => current && setListing({ dir, folders: null, error: failure instanceof Error ? failure.message : String(failure) }),
      )
    }, 80)
    return () => {
      current = false
      window.clearTimeout(timer)
    }
  }, [chosen, dir, listing?.dir])

  const prefix = (at?.prefix ?? '').toLowerCase()
  const shown = listing?.dir === dir && listing.folders ? listing.folders.entries.filter((f) => f.name.toLowerCase().startsWith(prefix)) : []
  const pick = Math.min(selected, Math.max(shown.length - 1, 0))
  // a folder the field names exactly, as listed: registered or not.
  const exact = listing?.dir === dir && at ? listing.folders?.entries.find((f) => f.name === at.prefix) : undefined
  const registeredAs = exact?.registered
  const shownName = named ? name : baseName(checkout)

  const go = (to: string) => {
    setCheckout(`${to}/`)
    setSelected(0)
  }
  const goIn = (index: number) => {
    const folder = shown[index]
    if (folder && !folder.registered && dir !== null) {
      go(join(dir, folder.name))
    }
  }
  const goUp = () => {
    const parent = listing?.folders?.parent
    if (parent) {
      go(parent)
    }
  }

  // the field: Down into the list, Tab to complete the name being typed.
  const onFieldKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' && shown.length > 0) {
      event.preventDefault()
      setSelected(0)
      listRef.current?.focus()
    } else if (event.key === 'Tab' && !event.shiftKey && prefix !== '' && shown.length > 0 && !shown[pick].registered && dir !== null) {
      event.preventDefault()
      go(join(dir, shown[pick].name))
    }
  }
  // the list: arrows move, Enter or Right goes in, Left or Backspace goes up,
  // Up from the first row goes back to the field.
  const onListKey = (event: KeyboardEvent<HTMLUListElement>) => {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        setSelected(Math.min(pick + 1, shown.length - 1))
        break
      case 'ArrowUp':
        event.preventDefault()
        if (pick === 0) {
          checkoutRef.current?.focus()
        } else {
          setSelected(pick - 1)
        }
        break
      case 'Enter':
      case 'ArrowRight':
        event.preventDefault()
        goIn(pick)
        break
      case 'ArrowLeft':
      case 'Backspace':
        event.preventDefault()
        goUp()
        break
    }
  }

  const registered = (id: string) => {
    onSelect(id)
    onClose()
  }
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (chosen === null) {
      return
    }
    setSubmitting(true)
    setError(null)
    const asked = shownName
    if (!onCentral) {
      try {
        registered((await createProject(asked, trimmed(checkout), workspace?.id)).id)
      } catch (failure) {
        setError(failure instanceof Error ? failure.message : String(failure))
        setSubmitting(false)
      }
      return
    }
    try {
      const got = await registerOn(chosen.id, asked, trimmed(checkout), workspace?.id, chosen.view)
      // central's answer says what was done; the page's read after it says
      // what can be seen now, and so what the operator can do next. if that
      // read fails, the answer stands in for it, and the dialog says so.
      const read = await refresh()
      const id = got.project.id
      const ws = workspace?.name
      const inAll = read ? shows(viewOf(read, null), id) : got.reported
      const held = !workspace || (read ? read.workspaces.some((w) => w.id === workspace.id) : !got.workspace_gone)
      const inWs = !!workspace && held && (read ? shows(viewOf(read, workspace.id), id) : got.joined)
      if (read && (workspace ? inWs : inAll)) {
        registered(id)
        return
      }
      const says = [`Registered ${got.project.name} on ${machine}.`]
      if (!held) {
        says.push(`${ws} was deleted meanwhile.`, inAll ? 'You can find it in All projects.' : `It appears in All projects once ${machine} reports it.`)
      } else if (ws && !inWs) {
        says.push(got.joined ? `It is not in ${ws} now.` : `Couldn't add it to ${ws}.`)
        says.push(inAll ? 'You can add it from All projects.' : `Once ${machine} reports the project, you can add it to ${ws} from All projects.`)
      } else if (ws) {
        says.push(`Added it to ${ws}.`)
      }
      if (!inAll && held && !(ws && !inWs)) {
        says.push(`It appears in All projects once ${machine} reports it.`)
      }
      if (!read) {
        says.push("The page could not read central's state after it, so this is as central answered.")
      }
      setOutcome(says.join(' '))
    } catch (failure) {
      const why = unanswered(machine, failure)
      if (why !== null) {
        // what is known now is read before the operator is told to look: the
        // page's state, and the folder the checkout is in, which marks it
        // registered when it can be listed.
        setCheckout(trimmed(checkout))
        setListing(null)
        await refresh()
        setError(
          `Not known whether ${machine} registered ${asked}: ${why}. Look for it in All projects, or in the folder list below if the checkout is listed there, before registering it again.`,
        )
      } else {
        setError(failure instanceof Error ? failure.message : String(failure))
      }
    }
    setSubmitting(false)
  }

  const folders = listing?.dir === dir ? listing.folders : null
  return (
    <dialog ref={dialogRef} onClose={onClose} className="register-dialog">
      <form onSubmit={(event) => void onSubmit(event)}>
        <div className="dialog-head">
          <h2>Register a project</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <DialogStaleNotice />
        {/* once the outcome is known, it alone says where the project is. */}
        {workspace && !outcome && <p className="muted register-joins">The project joins {workspace.name} and all projects.</p>}
        {onCentral && (
          <label>
            Machine
            <select value={chosen?.id ?? ''} disabled={submitting} onChange={(event) => choose(event.target.value)}>
              {chosen === null && (
                <option value="" disabled>
                  {live.length === 0 ? 'No machine is live' : 'Choose a machine'}
                </option>
              )}
              {machines.map((m) => (
                <option key={m.id} value={m.id} disabled={!owners(m.id).live}>
                  {owners(m.id).live ? m.name : `${m.name} (not live)`}
                </option>
              ))}
            </select>
          </label>
        )}
        {onCentral && chosen !== null && !current && (
          <p role="status" className="notice">
            {owner?.waits ?? `${machine} has reported again since it was chosen.`}{' '}
            {owner?.live && (
              <IconButton icon="refresh" label="Look again" disabled={submitting} onClick={() => choose(chosen.id)} />
            )}
          </p>
        )}
        <label>
          Checkout
          <input
            ref={checkoutRef}
            required
            placeholder="~/path/to/checkout"
            value={checkout}
            spellCheck={false}
            autoComplete="off"
            aria-controls={listId}
            onChange={(event) => {
              setCheckout(event.target.value)
              setSelected(0)
            }}
            onKeyDown={onFieldKey}
          />
        </label>
        <div className="folder-picker">
          <div className="folder-head">
            <IconButton icon="arrow_upward" label="Up a folder (Left or Backspace in the list)" disabled={!folders?.parent} onClick={goUp} />
            <span className="folder-at">{folders ? folders.path : dir ?? ''}</span>
          </div>
          {/* the list stays in the page whatever it holds, so focus in it
              survives going into an empty folder or one being read. */}
          <ul
            ref={listRef}
            id={listId}
            className="folder-list"
            role="listbox"
            tabIndex={0}
            aria-label={`Folders in ${folders?.path ?? dir ?? 'the projects root'}`}
            aria-activedescendant={shown.length > 0 ? `${listId}-${pick}` : undefined}
            onKeyDown={onListKey}
          >
            {listing?.dir === dir && listing.error ? (
              <li role="presentation" className="muted folder-note">
                {listing.error}
              </li>
            ) : !folders ? (
              <li role="presentation" className="muted folder-note">
                Looking…
              </li>
            ) : folders.note ? (
              <li role="presentation" className="muted folder-note">
                {folders.note}
              </li>
            ) : shown.length === 0 ? (
              <li role="presentation" className="muted folder-note">
                {prefix ? 'No folder here starts with that.' : 'No folders here.'}
              </li>
            ) : (
              shown.map((folder, index) => (
                <li
                  key={folder.name}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === pick}
                  aria-disabled={folder.registered ? true : undefined}
                  className={`${index === pick ? 'selected' : ''}${folder.registered ? ' registered' : ''}`}
                  title={folder.registered ? `Already registered as ${folder.registered}` : `Look in ${folder.name}`}
                  onPointerDown={(event) => event.preventDefault()}
                  onClick={() => {
                    setSelected(index)
                    goIn(index)
                  }}
                >
                  <span className="folder-name">{folder.name}</span>
                  {folder.git && <span className="tag">git</span>}
                  {folder.registered && <span className="muted folder-registered">registered as {folder.registered}</span>}
                </li>
              ))
            )}
          </ul>
          {folders?.stopped && <p className="muted folder-note">Listed only the first 2,000 folders here; type more of a name to narrow them.</p>}
        </div>
        <label>
          Name
          <input
            placeholder="Defaults to the folder's name"
            value={shownName}
            onChange={(event) => {
              setName(event.target.value)
              setNamed(true)
            }}
          />
        </label>
        {registeredAs && <p className="error">This folder is already registered as {registeredAs}. Find that project in Search, where a suspended one is listed too.</p>}
        {error && <p className="error">{error}</p>}
        {outcome && (
          <p role="status" className="notice">
            {outcome}
          </p>
        )}
        <div className="actions">
          {outcome ? (
            <button type="button" onClick={onClose}>
              Close
            </button>
          ) : (
            <IconButton type="submit" icon="create_new_folder" label="Register" disabled={submitting || !!registeredAs || !current} />
          )}
        </div>
      </form>
    </dialog>
  )
}
