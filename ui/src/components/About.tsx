import { Fragment, useContext, useEffect, useRef, useState } from 'react'
import { getAbout, getAboutOn, restartRanger, startRanger, unanswered, type View } from '../api'
import { dateTime } from '../zone'
import { newerLabel } from '../build'
import { asSentence, harnesses } from '../harnesses'
import type { Owner } from '../owners'
import { PageStale } from '../pageState'
import { isMachine, type About, type HarnessStatus, type MachineAbout, type RangerStatus } from '../types'
import { Dialog } from './Dialog'
import { IconButton } from './Icon'
import { Owned } from './Owner'
import { rangerReplaced } from '../rangers'

// AboutPanel is what 'mega version' prints, from the service's build
// information, with where it logs, and whether this page runs the interface
// the service now serves. a machine's service adds the Claude Agent SDK the
// shim runs, each harness's tested range and the version the service found,
// and where the configuration snapshots are and when the newest was taken;
// central has none of these, and its panel is its build alone. it reads the
// service again as it opens, since a snapshot may have been taken since the
// page connected. the harnesses come from the state when it has them,
// which the service announces again when a version read goes stale and is
// read anew, so the panel follows an update while it is open. it takes the
// version the page reads again on each connection, since a service that came
// back may run another Ranger. Ranger's commands wait while the page is last
// known, and after it, until a version read made since has come.
export function AboutPanel({
  about: connected,
  harnesses: live,
  newer,
  onClose,
}: {
  about: About
  harnesses: HarnessStatus[] | undefined
  newer: boolean
  onClose: () => void
}) {
  const stale = useContext(PageStale)
  const [about, setAbout] = useState(connected)
  // confirmed: what is shown was read since the page was last last-known.
  const [confirmed, setConfirmed] = useState(false)
  const [wasStale, setWasStale] = useState(stale)
  if (wasStale !== stale) {
    setWasStale(stale)
    if (stale) {
      setConfirmed(false)
    }
  }
  const [given, setGiven] = useState(connected)
  if (given !== connected) {
    setGiven(connected)
    setAbout(connected)
    setConfirmed(true)
  }
  // losses counts the times the page has gone last known, so a read asked
  // before one is not taken for what runs after it.
  const losses = useRef(0)
  useEffect(() => {
    if (stale) {
      losses.current++
    }
  }, [stale])
  useEffect(() => {
    const at = losses.current
    getAbout().then(
      (read) => {
        if (losses.current === at) {
          setAbout(read)
          setConfirmed(true)
        }
      },
      () => undefined,
    )
  }, [])
  return (
    <Dialog title="This mega" wide onClose={onClose}>
      <dl className="about">
        <BuildRows about={about} who="This mega" />
        {isMachine(about) && <MachineRows about={about} statuses={live ?? about.harnesses} />}
        {isMachine(about) && about.ranger && (
          <RangerRows
            initial={about.ranger}
            name={about.name}
            view={undefined}
            able={!stale && confirmed}
            reread={() => getAbout().then((again) => (isMachine(again) ? again.ranger : undefined))}
          />
        )}
        <dt>This page</dt>
        <dd>{newer ? newerLabel : 'Running the interface this mega serves.'}</dd>
      </dl>
    </Dialog>
  )
}

// EnvironmentAbout is one machine's own version on central's page, read from
// that machine through central as it opens, and never anyone else's: its
// build and the machine's harnesses and snapshots, all from that one read,
// without This page, since central serves the page. what was read stays,
// marked last known, if the machine goes out of reach; a read that fails says
// so.
export function EnvironmentAbout({ id, owner, onClose }: { id: string; owner: Owner; onClose: () => void }) {
  const name = owner.name ?? ''
  const [read, setRead] = useState<{ about: MachineAbout } | { failed: string } | null>(null)
  useEffect(() => {
    let open = true
    getAboutOn(id).then(
      (about) => open && setRead({ about }),
      (failure: unknown) => open && setRead({ failed: asSentence(failure instanceof Error ? failure.message : String(failure)) }),
    )
    return () => {
      open = false
    }
  }, [id])
  return (
    <Owned owner={owner}>
      <Dialog title={`Version on ${name}`} wide onClose={onClose}>
        {(opened) => (
          <>
            {read === null && <p className="muted">Reading the version on {name}…</p>}
            {read && 'failed' in read && (
              <p className="error" role="alert">
                The version on {name} could not be read. {read.failed}.
              </p>
            )}
            {read && 'about' in read && (
              <dl className="about">
                <BuildRows about={read.about} who={name} />
                <MachineRows about={read.about} statuses={read.about.harnesses} />
                {read.about.ranger && (
                  <RangerRows
                    initial={read.about.ranger}
                    machine={id}
                    name={name}
                    view={opened.view}
                    able={opened.current && opened.view !== undefined}
                    reread={() => getAboutOn(id).then((again) => again.ranger)}
                  />
                )}
              </dl>
            )}
          </>
        )}
      </Dialog>
    </Owned>
  )
}

// BuildRows is what any mega, central included, says of its build. who names
// the mega that writes the log file.
function BuildRows({ about, who }: { about: About; who: string }) {
  return (
    <>
      {about.name && (
        <>
          <dt>Name</dt>
          <dd data-name="">
            {about.name}
            <span className="muted">{about.name_from === 'config' ? 'Set as name in the config file.' : 'The machine’s hostname; set name in the config file to call it something else.'}</span>
          </dd>
        </>
      )}
      <dt>Version</dt>
      <dd>
        {about.version}
        {about.developer && ' (developer build)'}
      </dd>
      {about.commit && (
        <>
          <dt>Commit</dt>
          <dd>
            <code>{about.commit}</code>
          </dd>
        </>
      )}
      {about.built && (
        <>
          <dt>Built</dt>
          <dd>{about.built}</dd>
        </>
      )}
      {about.branch && (
        <>
          <dt>Branch</dt>
          <dd>{about.branch}</dd>
        </>
      )}
      <dt>Go</dt>
      <dd>{about.go}</dd>
      <dt>Target</dt>
      <dd>{about.target}</dd>
      <dt>Log file</dt>
      <dd>
        <code>{about.log_file}</code>
        <span className="muted">{about.logs_to_file ? `${who} is writing to it.` : 'Written when mega serves with no terminal; this one logs to its terminal.'}</span>
      </dd>
    </>
  )
}

// MachineRows is what only a machine's service says: the Claude Agent SDK,
// each harness against its tested range, and the configuration snapshots.
function MachineRows({ about, statuses }: { about: MachineAbout; statuses: HarnessStatus[] | undefined }) {
  const snapshots = about.snapshots
  return (
    <>
      <dt>Claude Agent SDK</dt>
      <dd>{about.claude_sdk}</dd>
      {harnesses.map((h) => {
        const status = statuses?.find((s) => s.name === h.value)
        return (
          <Fragment key={h.value}>
            <dt>{h.label}</dt>
            <dd data-harness={h.value}>
              {!status && `Tested ${about.tested[h.value] ?? 'with no range'}; not looked for yet.`}
              {status && !status.found && `Tested ${about.tested[h.value]}; cannot run: ${status.reason ?? ''}`}
              {status?.found && (
                <>
                  {status.version ? `Version ${status.version}` : status.standing ? 'Version unknown' : 'Version not read yet'}; tested {status.tested}
                  {status.standing === 'newer' ? ', so this build is newer.' : '.'}
                  {(status.standing === 'older' || status.standing === 'unknown') && <span className="notice-text"> {asSentence(status.note)}.</span>}
                </>
              )}
            </dd>
          </Fragment>
        )
      })}
      <dt>Configuration snapshots</dt>
      <dd data-snapshots="">
        {!snapshots && 'None are taken (snapshots.keep is 0).'}
        {snapshots?.newest && (
          <>
            Newest {dateTime(new Date(snapshots.newest.taken))}, at {snapshots.newest.reason === 'version' ? 'a version change' : 'start-up'}; {snapshots.count}{' '}
            kept, in <code>{snapshots.dir}</code>
          </>
        )}
        {snapshots && !snapshots.newest && (
          <>
            None yet, in <code>{snapshots.dir}</code>
          </>
        )}
      </dd>
    </>
  )
}

// RangerRows is the Ranger a machine runs: the build the running process
// announced, with Restart Ranger, or why none runs, with Start Ranger, or
// that it waits for a project. a command answers how Ranger stands after it.
// one whose answer was lost is never asked again: Ranger's status is read
// again instead. on central the machine is the id, and a command carries the
// view the dialog was opened from, so a machine lost or moved on since takes
// none, as the dialog's notice says. able is whether a command may be asked
// now, of what is shown.
function RangerRows({
  initial,
  machine,
  name,
  view,
  able,
  reread,
}: {
  initial: RangerStatus
  machine?: string
  name?: string
  view: View
  able: boolean
  reread: () => Promise<RangerStatus | undefined>
}) {
  const [status, setStatus] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  // a new read of the dialog's version brings Ranger's status with it.
  const [given, setGiven] = useState(initial)
  if (given !== initial) {
    setGiven(initial)
    setStatus(initial)
  }
  const restarting = status.state === 'running'
  const verb = restarting ? 'restarted' : 'started'
  const act = async () => {
    setBusy(true)
    setNote(null)
    try {
      setStatus(await (restarting ? restartRanger : startRanger)(machine, view))
      if (restarting) {
        rangerReplaced(machine ?? '')
      }
    } catch (failure: unknown) {
      const lost = unanswered(name ?? 'this mega', failure)
      if (restarting && lost) {
        // it may have been replaced.
        rangerReplaced(machine ?? '')
      }
      const why = failure instanceof Error ? failure.message : String(failure)
      const again = await reread().catch(() => undefined)
      if (again) {
        setStatus(again)
      }
      setNote(
        lost
          ? `Whether Ranger ${verb} is not known: ${lost}. ${again ? 'Its status was read again.' : 'Its status could not be read again.'}`
          : `Ranger was not ${verb}. ${asSentence(why)}.`,
      )
    }
    setBusy(false)
  }
  const unable = busy || !able
  const on = name ? ` on ${name}` : ''
  return (
    <>
      <dt>Ranger</dt>
      <dd data-ranger={status.state}>
        {status.state === 'running' && <span data-ranger-build="">{status.build}</span>}
        {status.state === 'starting' && 'Starting…'}
        {status.state === 'stopping' && 'Stopping…'}
        {status.state === 'idle' && 'Starts when a project is registered.'}
        {status.state === 'failed' && <span className="notice-text">Not running. {asSentence(status.reason)}.</span>}
        {(status.state === 'running' || status.state === 'failed') && (
          <span className="ranger-command">
            <IconButton
              icon={restarting ? 'refresh' : 'play_arrow'}
              label={restarting ? 'Restart Ranger' : 'Start Ranger'}
              word={busy ? (restarting ? 'Restarting…' : 'Starting…') : restarting ? 'Restart Ranger' : 'Start Ranger'}
              disabled={unable}
              onClick={() => void act()}
            />
            {restarting && <span className="muted">Save any Ranger edits{on} before restarting.</span>}
          </span>
        )}
        {note && (
          <span className="error" role="alert">
            {note}
          </span>
        )}
      </dd>
    </>
  )
}
