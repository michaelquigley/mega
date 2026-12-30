import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { startConversation } from '../api'
import { harnessOf, harnesses } from '../harnesses'
import { usePathSearch } from '../mention'
import { effortsFor, useModels } from '../models'
import { names, withContext } from '../naming'
import { permissionModes } from '../permissions'
import { profileGone, profileOffered } from '../profiles'
import type { Conversation } from '../types'
import { ModelPicker } from './ModelPicker'
import { ContextsField, TypeToggles } from './Naming'
import { PathList } from './PathList'
import { ProfileSelect } from './ProfileSelect'
import { IconButton } from './Icon'
import { DialogStaleNotice } from './DialogStaleNotice'
import { useOpened, type Owner } from '../owners'
import { OwnerName } from './Owner'
import { useSuspensionSeen } from '../suspension'

interface LaunchDialogProps {
  projectId: string
  // where the conversation starts, said under the heading: the project's
  // name, while the page lists it, and its machine on central.
  project: string | undefined
  owner: Owner
  // whether the project is suspended now.
  suspended: boolean
  // the MCP profile the project prefers, absent where it follows its machine.
  preferred: string | undefined
  // why each harness that cannot run from mega's environment cannot, by
  // harness; such a harness is offered disabled, with its reason.
  unavailable: Record<string, string>
  // the types the config names, which the dialog offers, and the working
  // contexts the project's active conversations hold, which it offers too.
  types: string[]
  held: string[]
  onClose: () => void
  onLaunched: (conversation: Conversation) => void
}

// a new conversation's model, effort and (claude) permission mode are
// concrete from the start. the dialog preselects what the harness's settings
// name, as the service copies them, read afresh each time it opens, and
// offers only concrete values, except claude's mode with no copy (below),
// which the service copies at creation. claude settings that name no effort level
// preselect none, and Launch waits until one is chosen.
export function LaunchDialog({ projectId, project, owner, suspended, preferred, unavailable, types, held, onClose, onLaunched }: LaunchDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const promptRef = useRef<HTMLTextAreaElement>(null)
  const [harness, setHarness] = useState(() => harnesses.find((h) => !unavailable[h.value])?.value ?? 'claude')
  // the launch, and the model list it is made from, are of the view the
  // dialog was opened from (owners.ts). once it has seen the project suspended
  // it asks and sends nothing more, even after Resume.
  const away = useSuspensionSeen(suspended)
  const from = useOpened()
  const opened = { view: from.view, current: from.current && !away }
  const { models, error: modelsError, errorCode: modelsCode } = useModels(projectId, harness, true, opened)
  // a harness whose models were refused because it cannot run here is marked
  // as one the project lists as missing.
  const missing: Record<string, string> =
    modelsCode === 'executable_missing' && modelsError && !unavailable[harness] ? { ...unavailable, [harness]: modelsError } : unavailable
  const cannotRun = missing[harness]
  // what the operator has picked; an unpicked field shows the copy.
  const [picked, setPicked] = useState<{ harness: string; mode?: string; model?: string; effort?: string }>({ harness })
  const own = picked.harness === harness ? picked : { harness }
  const copy = models?.copy
  // the mode the operator picked, else the copy's. with neither, as when the
  // model list failed, the selector shows "As your settings name it" and the
  // launch sends none, so the service copies the mode claude's settings name,
  // as the list would have (permissions-never-weakened). ask stays a choice.
  const chosenMode = own.mode ?? copy?.mode
  const model = own.model ?? copy?.model ?? ''
  const effort = own.effort ?? copy?.effort ?? ''
  const needsEffort = model !== '' && effort === '' && effortsFor(models, model).length > 0
  // the MCP profile suggested as the dialog opened, and the operator's from
  // then on, whatever the harness: a preference changed elsewhere meanwhile is
  // for the next dialog.
  const [suggested] = useState(preferred ?? owner.mcpDefault ?? '')
  const [profile, setProfile] = useState(suggested)
  const profileMissing = profileGone(owner.mcpProfiles, profile)
  const [name, setName] = useState('')
  const [chosenTypes, setChosenTypes] = useState<string[]>([])
  const [contexts, setContexts] = useState<string[]>([])
  const [draft, setDraft] = useState('')
  const [prompt, setPrompt] = useState('')
  const search = usePathSearch(projectId, harnessOf(harness)?.attachesMentions ?? false, promptRef, setPrompt, opened)
  const listId = useId()
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const launchDisabled = submitting || !opened.current || prompt.trim() === '' || !!cannotRun || (models === null && !modelsError) || needsEffort || profileMissing

  // showModal moves the focus to the dialog's first control, its close
  // button, so the prompt is focused after it.
  useEffect(() => {
    dialogRef.current?.showModal()
    promptRef.current?.focus()
  }, [])

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    // Ctrl+Enter requests a form submission even when the button is disabled.
    if (launchDisabled) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      onLaunched(
        await startConversation(projectId, harness, name, prompt, {
          permissionMode: harnessOf(harness)?.permissionModes ? (chosenMode ?? '') : '',
          model,
          effort,
          mcpProfile: profile,
          types: names(chosenTypes),
          workingContexts: withContext(contexts, draft),
        }, opened.view),
      )
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      setSubmitting(false)
    }
  }

  let launchLabel = 'Launch'
  if (cannotRun) {
    launchLabel = cannotRun
  } else if (models === null && !modelsError) {
    launchLabel = 'Waiting for the harness to list its models'
  } else if (needsEffort) {
    launchLabel = 'Choose an effort level first'
  } else if (profileMissing) {
    launchLabel = 'Choose an MCP profile first'
  }

  return (
    <dialog ref={dialogRef} className="wide" onClose={onClose}>
      <form onSubmit={(event) => void onSubmit(event)}>
        <div className="dialog-head">
          <h2>New conversation</h2>
          <IconButton icon="close" label="Cancel" onClick={onClose} />
        </div>
        <DialogStaleNotice suspended={away} />
        {project !== undefined && (
          <p className="launch-destination">
            {project} <OwnerName owner={owner} />
          </p>
        )}
        {/* the harness and its permission mode share a row, and the model
            and its effort another, the model the wider; each pair stacks
            in a narrow window, and one with a control left out is the
            other alone, at the row's width. */}
        <div className="field-row harness-row">
          <label>
            Harness
            <select
              value={harness}
              onChange={(event) => setHarness(event.target.value)}
            >
              {harnesses.map((h) => (
                <option key={h.value} value={h.value} disabled={!!missing[h.value]} title={missing[h.value]}>
                  {missing[h.value] ? `${h.label} (cannot run)` : h.label}
                </option>
              ))}
            </select>
          </label>
          {harnessOf(harness)?.permissionModes && (
            <label>
              Permission mode
              <select value={chosenMode ?? ''} onChange={(event) => setPicked({ ...own, mode: event.target.value })}>
                {chosenMode === undefined && <option value="">As your settings name it</option>}
                {permissionModes.map((mode) => (
                  <option key={mode.value} value={mode.value}>
                    {mode.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {Object.entries(missing).map(([name, reason]) => (
          <p key={name} className="notice harness-missing" role="note">
            {reason}.{' '}
            {/* a configured path's reason already says what to do. */}
            {!reason.includes('; install ') && (
              <>
                mega cannot start {harnesses.find((h) => h.value === name)?.label ?? name} until it can be found in the
                project&apos;s environment, which the project page shows.
              </>
            )}
          </p>
        ))}
        {harnessOf(harness)?.notice && !cannotRun && (
          <p className="harness-notice" role="note">
            {harnessOf(harness)?.notice}
          </p>
        )}
        <div className="field-row model-row">
          <ModelPicker
            models={models}
            model={model}
            effort={effort}
            disabled={models === null}
            unavailable={modelsError !== null}
            loneEffort={harnessOf(harness)?.loneEffort}
            onChange={(nextModel, nextEffort) => setPicked({ ...own, model: nextModel, effort: nextEffort })}
          />
        </div>
        {models === null && !modelsError && !cannotRun && !away && <p className="muted">Asking the harness for its models…</p>}
        {modelsError && !cannotRun && (
          <p className="muted">
            The harness did not list its models: {modelsError}. A launch asks for the list again. It takes what you left unchosen from
            your settings, and from the list if it can be read then, and is refused if the model or its effort level is still unsettled.
            {harnessOf(harness)?.permissionModes && ' Unless you choose a permission mode, it starts in the one your settings name.'}
          </p>
        )}
        {needsEffort && (
          <p className="muted" role="note">
            Your settings name no effort level for this model, so choose one.
          </p>
        )}
        {profileOffered(owner.mcpProfiles, profile || suggested) && <ProfileSelect label="MCP profile" profiles={owner.mcpProfiles} value={profile} onChange={setProfile} />}
        <div className="opening-prompt">
          <label>
            Opening prompt
            <textarea
              ref={promptRef}
              required
              rows={6}
              value={prompt}
              aria-autocomplete="list"
              aria-controls={search.mention && search.paths.length > 0 ? listId : undefined}
              aria-activedescendant={search.mention && search.paths.length > 0 ? `${listId}-${search.selected}` : undefined}
              onChange={(event) => {
                setPrompt(event.target.value)
                search.track()
              }}
              onSelect={search.track}
              onScroll={search.track}
              onBlur={search.close}
              onKeyDown={(event) => {
                if (search.onKeyDown(event)) {
                  // Escape dismisses the list before it can cancel the dialog.
                  event.preventDefault()
                  event.stopPropagation()
                } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                  event.preventDefault()
                  event.currentTarget.form?.requestSubmit()
                }
              }}
            />
          </label>
          <PathList search={search} id={listId} inDialog />
        </div>
        <TypeToggles offered={types} chosen={chosenTypes} onChange={setChosenTypes} />
        <ContextsField contexts={contexts} draft={draft} held={held} onChange={setContexts} onDraft={setDraft} />
        <label>
          Name
          <input
            placeholder="Optional"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="actions">
          <IconButton
            type="submit"
            icon="rocket_launch"
            label={launchLabel}
            disabled={launchDisabled}
          />
        </div>
      </form>
    </dialog>
  )
}
