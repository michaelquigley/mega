import { Fragment, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { getAbout, getAboutOn, restartRanger, startRanger, unanswered, type View } from '../api'
import { ago, dateTime, fullTime, parse } from '../zone'
import { newerLabel } from '../build'
import { useWallNow } from '../clock'
import { asSentence, harnesses } from '../harnesses'
import type { Owner } from '../owners'
import { LAST_KNOWN_STATEMENT, PageStale } from '../pageState'
import { isMachine, type About, type HarnessStatus, type MachineAbout, type RangerStatus } from '../types'
import { Dialog } from './Dialog'
import { IconButton } from './Icon'
import { Uptime } from './Uptime'
import { rangerReplaced, rangerReplacements } from '../rangers'

// AboutPanel is what 'mega version' prints, from the service's build
// information, with where it logs, and, while the service it is in touch with
// serves another interface than this page runs, that the page is out of date.
// a machine's service adds the Claude Agent SDK the shim runs, each harness's
// tested range and the version the service found, and where the configuration
// snapshots are and when the newest was taken;
// central has none of these, and its panel is its build alone. it reads the
// service again as it opens, since a snapshot may have been taken since the
// page connected. the harnesses come from the state when it has them,
// which the service announces again when a version read goes stale and is
// read anew, so the panel follows an update while it is open. it reads the
// service again each time the page is back too, since the one that came back
// may run another Ranger.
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
  const { read, current, failed, reread } = useVersion(getAbout, stale ? undefined : 'here')
  const about = read ?? connected
  return (
    <Dialog title="This mega" wide onClose={onClose}>
      <dl className="about">
        <BuildRows about={about} />
        {isMachine(about) && <MachineRows about={about} statuses={live ?? about.harnesses} />}
        {isMachine(about) && about.ranger && (
          <RangerRows status={about.ranger} name={about.name} view={undefined} current={current} onAnswered={reread} />
        )}
        {newer && !stale && (
          <>
            <dt>This page</dt>
            <dd>
              <span className="notice-text">{newerLabel}.</span>
            </dd>
          </>
        )}
      </dl>
      {/* while the page is stale the dialog says so itself, and what it opens
          on, until its first read answers, is not marked. */}
      <Reread name="this mega" failed={failed} lastKnown={!stale && !current && (read !== null || failed !== null)} onRetry={reread} />
    </Dialog>
  )
}

// useVersion is a version as it was last read, and whether that is current.
// view is the mega's own as it is now, or undefined while nothing can be asked
// of it. a reading is current only once read since the last thing that could
// have changed it: a new view, the way to it lost and back, or a command to
// its Ranger, from here or, as replaced counts them, from a page since left.
// each of those has it read once. a read that fails is not made again by
// itself: reread is for whoever asks for it, and for a command that ended.
// refresh reads what is current once more, and leaves it so meanwhile.
function useVersion<T>(ask: () => Promise<T>, view: View, replaced = 0) {
  const [answer, setAnswer] = useState<{ read: T | null; current: boolean; failed: string | null }>({ read: null, current: false, failed: null })
  const [asked, setAsked] = useState(0)
  const cause = `${view} ${replaced} ${asked}`
  const [was, setWas] = useState(cause)
  if (was !== cause) {
    setWas(cause)
    setAnswer({ read: answer.read, current: false, failed: null })
  }
  // a read that answers once its view has gone, or a later one was asked, is
  // dropped.
  const viewNow = useRef<View>(undefined)
  const latest = useRef(0)
  const refresh = useCallback(() => {
    const at = viewNow.current
    const mine = ++latest.current
    const holds = () => mine === latest.current && viewNow.current === at
    ask().then(
      (read) => {
        if (holds()) {
          setAnswer({ read, current: true, failed: null })
        }
      },
      (failure: unknown) => {
        if (holds()) {
          setAnswer((last) => ({ read: last.read, current: false, failed: asSentence(failure instanceof Error ? failure.message : String(failure)) }))
        }
      },
    )
  }, [ask])
  useEffect(() => {
    if (view === undefined) {
      return
    }
    viewNow.current = view
    refresh()
    return () => {
      viewNow.current = undefined
    }
  }, [view, replaced, asked, refresh])
  const reread = useCallback(() => setAsked((n) => n + 1), [])
  return { ...answer, reread, refresh }
}

// Reread says under a version that it is last known, and why the read of it
// failed, with the way to ask again.
function Reread({ name, failed, lastKnown, onRetry }: { name: string; failed: string | null; lastKnown: boolean; onRetry: () => void }) {
  return (
    <>
      {lastKnown && <p className="muted">{LAST_KNOWN_STATEMENT}</p>}
      {failed !== null && (
        <div className="version-unread">
          <p className="error" role="alert">
            The version on {name} could not be read. {failed}.
          </p>
          <IconButton icon="refresh" label={`Read the version on ${name} again`} onClick={onRetry} />
        </div>
      )}
    </>
  )
}

// MachineVersion is one machine's own version on its page at central, read
// from that machine through central and never anyone else's: its build and the
// machine's harnesses, snapshots and Ranger, all from one read, without This
// page, since central serves the page. while Ranger starts or stops it is read
// again every two seconds. what was read stays while the machine is out of
// reach. uptime and rangerStart are the page's current readings of how long
// this mega has been up, and had been when it launched the Ranger that runs.
export function MachineVersion({ id, owner, uptime, rangerStart }: { id: string; owner: Owner; uptime: number | undefined; rangerStart: number | undefined }) {
  const stale = useContext(PageStale)
  const name = owner.name ?? ''
  const view = stale ? undefined : owner.view
  const replaced = useSyncExternalStore(rangerReplacements.subscribe, rangerReplacements.get).get(id)
  const ask = useCallback(() => getAboutOn(id), [id])
  const { read, current, failed, reread, refresh } = useVersion(ask, view, replaced)
  const settling = current && (read?.ranger?.state === 'starting' || read?.ranger?.state === 'stopping')
  useEffect(() => {
    if (!settling) {
      return
    }
    const timer = window.setTimeout(refresh, 2000)
    return () => window.clearTimeout(timer)
  }, [settling, read, refresh])
  // mega answers while its Ranger still waits for the first list of projects,
  // so an idle one that a report has since shown running is read once more,
  // and once only for that launch, whatever is answered.
  const missed = current && read?.ranger?.state === 'idle' && rangerStart !== undefined ? `${view} ${rangerStart}` : null
  const tried = useRef<string | null>(null)
  useEffect(() => {
    if (missed !== null && tried.current !== missed) {
      tried.current = missed
      refresh()
    }
  }, [missed, refresh])
  // the two readings must be of one launch, or a replacement would look as old
  // as the Ranger before it.
  const same = current && uptime !== undefined && rangerStart !== undefined && rangerStart === read?.ranger_start_millis && uptime >= rangerStart

  return (
    <>
      {read === null && failed === null && <p className="muted">{view === undefined ? `The version on ${name} is read once it is live.` : `Reading the version on ${name}…`}</p>}
      {read !== null && (
        <dl className="about" aria-label={`Version on ${name}`}>
          <BuildRows about={read} />
          <MachineRows about={read} statuses={read.harnesses} />
          {read.ranger && <RangerRows status={read.ranger} machine={id} name={name} view={view} current={current} up={same ? uptime - rangerStart : undefined} onAnswered={reread} />}
        </dl>
      )}
      <Reread name={name} failed={failed} lastKnown={read !== null && !current} onRetry={reread} />
    </>
  )
}

// Built is how long ago a build was made, with the moment itself in the title.
// what is no time is shown as it came. a build is never from the future: the
// machine that made it may have had a faster clock.
function Built({ at }: { at: string }) {
  const now = useWallNow()
  const made = parse(at)
  return made ? <time dateTime={at} title={fullTime(made)}>{ago(Math.min(made.getTime(), now), now)}</time> : at
}

// BuildRows is what any mega, central included, says of its build. the log
// file is said not to be written where the log goes to a terminal instead.
function BuildRows({ about }: { about: About }) {
  return (
    <>
      {about.name && (
        <>
          <dt>Name</dt>
          <dd data-name="">{about.name}</dd>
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
          <dd data-built="">
            <Built at={about.built} />
          </dd>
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
        {!about.logs_to_file && <span className="muted">Not being written: the log is going to the terminal.</span>}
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
// that it waits for a project. status is always the last version read's, and a
// command may be asked only while that is current: what the command itself
// answered is not shown, since it may answer late, and however it went,
// onAnswered has the version read again. one whose answer was lost is never
// asked again. on central the machine is the id, its page names it on the
// command, and the command carries the view, so a machine lost or moved on
// since takes none. up is how long the Ranger shown has been running, which
// only a machine's page has a place for, and a command out leaves blank.
function RangerRows({
  status,
  machine,
  name,
  view,
  current,
  up,
  onAnswered,
}: {
  status: RangerStatus
  machine?: string
  name?: string
  view: View
  current: boolean
  up?: number
  onAnswered: () => void
}) {
  // busy is what the command out is doing, whatever the status turns to.
  const [busy, setBusy] = useState<string | null>(null)
  const [note, setNote] = useState<{ text: string; lost: boolean } | null>(null)
  const restarting = status.state === 'running'
  const verb = restarting ? 'restarted' : 'started'
  const act = async () => {
    setBusy(restarting ? 'Restarting…' : 'Starting…')
    setNote(null)
    let refused = false
    try {
      await (restarting ? restartRanger : startRanger)(machine, view)
    } catch (failure: unknown) {
      const lost = unanswered(name ?? 'this mega', failure)
      refused = lost === null
      setNote(
        lost !== null
          ? { text: `Whether Ranger ${verb} is not known: ${lost}.`, lost: true }
          : { text: `Ranger was not ${verb}. ${asSentence(failure instanceof Error ? failure.message : String(failure))}.`, lost: false },
      )
    }
    if (restarting && !refused) {
      // it was replaced, or may have been.
      rangerReplaced(machine ?? '')
    }
    onAnswered()
    setBusy(null)
  }
  const unable = busy !== null || !current
  const on = name ? ` on ${name}` : ''
  const command = restarting ? 'Restart Ranger' : 'Start Ranger'
  return (
    <>
      <dt>Ranger</dt>
      <dd data-ranger={status.state}>
        {status.state === 'running' && (
          <span className="ranger-build">
            <span data-ranger-build="">{status.build}</span>
            {machine !== undefined && <Uptime of="Ranger" millis={busy === null ? up : undefined} />}
          </span>
        )}
        {status.state === 'starting' && 'Starting…'}
        {status.state === 'stopping' && 'Stopping…'}
        {status.state === 'idle' && 'Starts when a project is registered.'}
        {status.state === 'failed' && <span className="notice-text">Not running. {asSentence(status.reason)}.</span>}
        {(status.state === 'running' || status.state === 'failed') && (
          <span className="ranger-command">
            <IconButton
              icon={restarting ? 'refresh' : 'play_arrow'}
              label={machine === undefined ? command : `${command}${on}`}
              word={busy}
              disabled={unable}
              onClick={() => void act()}
            />
            {restarting && <span className="muted">Save any Ranger edits{on} before restarting.</span>}
          </span>
        )}
        {note && (
          <span className="error" role="alert">
            {note.text}
            {note.lost && current && ' Its status was read again.'}
          </span>
        )}
      </dd>
    </>
  )
}
