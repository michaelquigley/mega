import { useContext, useEffect, useState } from 'react'
import {
  ApiError,
  approveEnvironment,
  clearEnvironmentOverride,
  getApprovedVersion,
  resolveEnvironment,
  setEnvironmentOverride,
  type ApprovedVersion,
  type Resolved,
} from '../api'
import { Viewing } from '../owners'
import { dateTime } from '../zone'
import type { Project, ProjectEnvironment } from '../types'
import { IconButton } from './Icon'

const when = (at?: string) => (at ? dateTime(new Date(at)) : 'unknown')

// EnvironmentSection is the project's shell environment on its page: the
// repository's .mega/environment.yaml and whether it is approved, both
// versions side by side when it changed after approval, the local override,
// the variables the activation changes (their values only on request, from a
// live resolution held in this page alone), when it last resolved, and what a
// harness cannot find in it. it is there while its disclosure is closed, so an
// override being typed is kept, but the approved version is looked up in Git
// only with compare, which the page gives while the disclosure is open on a
// live report of an active project: reaching the project's page runs nothing
// in the checkout.
export function EnvironmentSection({ project, compare }: { project: Project; compare: boolean }) {
  const env = project.environment
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [values, setValues] = useState<Resolved | null>(null)
  const [draft, setDraft] = useState(project.environment?.override?.activate ?? '')
  // what it changes carries the view of the project's machine (owners.ts).
  const view = useContext(Viewing)?.view

  if (!env) {
    return null
  }
  // values belong to the resolution they were read with; once the service
  // reports another, they are not drawn and the control offers them again.
  const r = env.resolved
  const shown = values && r && !r.error && values.at === r.at && values.source === r.source && values.fingerprint === r.fingerprint ? values : null

  const attempt = async (action: () => Promise<unknown>) => {
    setError(null)
    setBusy(true)
    try {
      await action()
      return true
    } catch (failure) {
      // a resolution refused for the names it changes is the section's own
      // notice already; it is not also an error.
      if (!(failure instanceof ApiError && failure.code === 'environment_names_changed')) {
        setError(failure instanceof Error ? failure.message : String(failure))
      }
      return false
    } finally {
      setBusy(false)
    }
  }
  const showValues = () =>
    void attempt(async () => {
      setValues(await resolveEnvironment(project.id, true, view))
    })

  return (
    <section className="environment" aria-label="Environment">
      <div className="environment-head">
        <Summary env={env} />
        <span className="environment-actions">
          <IconButton icon="refresh" label="Resolve the environment now" disabled={busy || (!!env.refusal && env.status !== 'names_changed')} onClick={() => void attempt(() => resolveEnvironment(project.id, false, view))} />
          {shown ? (
            <IconButton icon="visibility_off" label="Hide the values" onClick={() => setValues(null)} />
          ) : (
            <IconButton icon="visibility" label="Show the values of the variables the activation changes" disabled={busy || !!env.refusal} onClick={showValues} />
          )}
        </span>
      </div>
      {env.status === 'names_changed' && <NamesChanged env={env} />}
      {env.status === 'changed' && compare ? (
        <Compare projectId={project.id} env={env} busy={busy} onApprove={(digest) => void attempt(() => approveEnvironment(project.id, digest, view))} />
      ) : (
        env.file.present && (
          <FileBox
            env={env}
            onApprove={env.status === 'unapproved' || env.status === 'names_changed' ? (digest) => void attempt(() => approveEnvironment(project.id, digest, view)) : undefined}
            busy={busy}
          />
        )
      )}
      <Resolution env={env} values={shown} />
      {env.missing.length > 0 && (
        <ul className="env-missing">
          {env.missing.map((m) => (
            <li key={m.harness} className="notice">
              {m.reason}
            </li>
          ))}
        </ul>
      )}
      <details className="env-override" open={!!env.override}>
        <summary>Local override</summary>
        <p className="muted">
          Kept in this mega, not the repository, and needs no approval.
        </p>
        {env.override ? (
          <p>
            {env.override.ignore ? 'The repository’s file is ignored here.' : 'This activation runs in place of the repository’s file:'}
            {!env.override.ignore && <pre className="env-file">{env.override.activate}</pre>}
          </p>
        ) : null}
        <span className="actions-row">
          {env.override ? (
            <IconButton icon="undo" label="Use the repository's file again" word="Use the file" disabled={busy} onClick={() => void attempt(() => clearEnvironmentOverride(project.id, view))} />
          ) : null}
          {!env.override?.ignore && (
            <IconButton icon="block" label="Ignore the repository's file here" word="Ignore the file" disabled={busy} onClick={() => void attempt(() => setEnvironmentOverride(project.id, { ignore: true }, view))} />
          )}
        </span>
        <label className="env-activate">
          Another activation, run in the checkout
          <textarea rows={2} value={draft} placeholder="devprj" onChange={(event) => setDraft(event.target.value)} />
        </label>
        <IconButton
          icon="save"
          label="Save this activation as the local override, to run in place of the repository's file"
          disabled={busy || draft.trim() === '' || draft.trim() === (env.override?.activate ?? '')}
          onClick={() => void attempt(() => setEnvironmentOverride(project.id, { ignore: false, activate: draft }, view))}
        />
      </details>
      {error && <p className="error">{error}</p>}
    </section>
  )
}

// EnvironmentNotice says, above the project's list, what the environment
// keeps from starting: a refusal, a failed resolution, a harness that cannot
// run, each said once, with a way straight to the details. nothing when all
// is well.
export function EnvironmentNotice({ project, onShow }: { project: Project; onShow: () => void }) {
  const env = project.environment
  if (!env || project.checkout_missing) {
    return null
  }
  const lines = [
    env.refusal?.message,
    env.resolved?.error && `The last resolution, ${when(env.resolved.at)}, failed: ${env.resolved.error}`,
    ...env.missing.map((m) => m.reason),
  ].filter((line): line is string => !!line)
  if (lines.length === 0) {
    return null
  }
  return (
    <div className="notice env-notice" role={env.refusal ? 'alert' : 'note'}>
      <div className="env-notice-lines">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <button type="button" className="env-notice-show" onClick={onShow}>
        Environment details
      </button>
    </div>
  )
}

// Summary says where the environment comes from, in a sentence.
function Summary({ env }: { env: ProjectEnvironment }) {
  switch (env.source) {
    case 'none':
      return (
        <p>
          No <code>.mega/environment.yaml</code> in the checkout: agents here run in your shell&apos;s own environment.
        </p>
      )
    case 'ignored':
      return <p>The repository&apos;s file is ignored here: agents run in your shell&apos;s own environment.</p>
    case 'override':
      return <p>A local activation, your override, runs in place of the repository&apos;s file.</p>
    default:
      if (env.status === 'ready' || env.status === 'names_changed') {
        return (
          <p>
            From <code>{env.file.path}</code>, approved {when(env.approved?.at)}.
          </p>
        )
      }
      return (
        <p>
          From <code>{env.file.path}</code>, which mega will not run until you approve it.
        </p>
      )
  }
}

// FileBox is the file as it is now: its content, its fingerprint, when it
// last changed, and Approve while it waits on approval.
function FileBox({ env, onApprove, busy }: { env: ProjectEnvironment; onApprove?: (digest: string) => void; busy: boolean }) {
  return (
    <div className="env-version">
      <p className="facts">
        {fileApproval(env)} · changed {when(env.file.modified_at)} · {env.file.fingerprint}
      </p>
      <pre className="env-file">{env.file.content}</pre>
      {env.approved?.names_known && (
        <p className="facts">
          approved as changing {env.approved.changed.length === 0 ? 'nothing' : env.approved.changed.join(', ')}
        </p>
      )}
      {onApprove && env.file.digest && (
        <IconButton
          icon="task_alt"
          label={env.status === 'names_changed' ? 'Approve again, with the names it changes now' : 'Approve this version, so mega runs it'}
          word={env.status === 'names_changed' ? 'Approve again' : 'Approve'}
          disabled={busy}
          onClick={() => onApprove(env.file.digest!)}
        />
      )}
    </div>
  )
}

// fileApproval says whether the file as it is now is the approved one, from
// its fingerprint alone: an override that makes the environment ready says
// nothing about the file.
function fileApproval(env: ProjectEnvironment): string {
  if (env.file.malformed) {
    return 'cannot be used'
  }
  if (!env.approved) {
    return 'not approved'
  }
  if (!env.approved.digest) {
    return 'approved under the old short fingerprint, which no longer counts'
  }
  return env.approved.digest === env.file.digest ? 'approved' : 'changed since it was approved'
}

// Compare shows the approved version beside the current one, so the change
// is seen before it is approved. the approved version is found in the
// checkout's git history by its fingerprint; it is never stored.
function Compare({ projectId, env, busy, onApprove }: { projectId: string; env: ProjectEnvironment; busy: boolean; onApprove: (digest: string) => void }) {
  const [approved, setApproved] = useState<ApprovedVersion | null>(null)
  const [error, setError] = useState<string | null>(null)
  const key = `${env.approved?.digest}:${env.file.digest}`
  useEffect(() => {
    let cancelled = false
    getApprovedVersion(projectId)
      .then((version) => !cancelled && setApproved(version))
      .catch((failure: unknown) => !cancelled && setError(failure instanceof Error ? failure.message : String(failure)))
    return () => {
      cancelled = true
    }
  }, [projectId, key])
  return (
    <div className="env-compare">
      <div className="env-version">
        <h3>Approved {when(env.approved?.at)}</h3>
        <p className="facts">{env.approved?.fingerprint}{approved?.found ? ` · from ${approved.found}` : ''}</p>
        {approved?.available ? (
          <pre className="env-file">{approved.content}</pre>
        ) : (
          <p className="muted">
            {error ??
              (approved
                ? 'This version is not in the checkout’s git history, so it cannot be shown; mega keeps only its fingerprint.'
                : 'Looking for it in git history…')}
          </p>
        )}
      </div>
      <div className="env-version">
        <h3>Now, changed {when(env.file.modified_at)}</h3>
        <p className="facts">{env.file.fingerprint}</p>
        <pre className="env-file">{env.file.content}</pre>
        {env.file.digest && (
          <IconButton icon="task_alt" label="Approve the changed version, so mega runs it" word="Approve" disabled={busy} onClick={() => onApprove(env.file.digest!)} />
        )}
      </div>
    </div>
  )
}

// NamesChanged says what the approved activation changes now that it did not
// when approved, and what it no longer changes: names only. the file's text is
// the same; something it reads is not.
function NamesChanged({ env }: { env: ProjectEnvironment }) {
  const added = env.resolved?.added ?? []
  const removed = env.resolved?.removed ?? []
  return (
    <div className="env-names-changed">
      <p>
        The file is the one you approved, but its activation now changes other variables, so something it reads has changed.
      </p>
      {added.length > 0 && (
        <p className="facts">
          now also changes <span className="env-added">{added.join(', ')}</span>
        </p>
      )}
      {removed.length > 0 && (
        <p className="facts">
          no longer changes <span className="env-removed">{removed.join(', ')}</span>
        </p>
      )}
    </div>
  )
}

// Resolution is the latest resolution: when, its fingerprint and the names
// the activation changed, or why it failed; and the values, only while the
// operator has asked to see them.
function Resolution({ env, values }: { env: ProjectEnvironment; values: Resolved | null }) {
  const r = env.resolved
  if (!r) {
    return (
      <p className="muted">Not resolved yet.</p>
    )
  }
  if (r.error) {
    return (
      <p className="notice" role="note">
        Last resolution, {when(r.at)}: {r.error}
      </p>
    )
  }
  return (
    <div className="env-resolution">
      <p className="facts">
        Last resolved {when(r.at)} · {r.fingerprint} · {r.changed.length === 0 ? 'the activation changes nothing' : `changes ${r.changed.join(', ')}`}
      </p>
      {values && (
        <table className="env-values">
          <tbody>
            {values.changed.map((name) => (
              <tr key={name}>
                <th scope="row">{name}</th>
                <td>
                  <code>{values.values?.[name] ?? '(unset)'}</code>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  )
}
