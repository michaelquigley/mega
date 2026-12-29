import { useSyncExternalStore } from 'react'
import { aboutTitle, newerLabel } from '../build'
import { onCentral } from '../central'
import { useWallNow } from '../clock'
import { palette } from '../prefs'
import { select, type Selection } from '../selection'
import type { View } from '../workspaces'
import { connectionLabels, footerConnection, serviceAddress, type Knowledge, type StreamState } from '../stream'
import type { About, HarnessStatus, ShutdownGate } from '../types'
import { waitingLabel, type Waiting } from '../waiting'
import { Icon, IconButton, type IconName } from './Icon'
import { PlanLimits } from './Limits'
import { searchShortcut } from './Search'
import { KeyboardShortcuts } from './Shortcuts'
import { panelShortcut } from './SidePanel'

interface SideFooterProps {
  collapsed: boolean
  onToggle: () => void
  onAbout: () => void
  onSearch: () => void
  view: View
  about: About | null
  harnesses: HarnessStatus[] | undefined
  gate: ShutdownGate | undefined
  gateBusy: boolean
  onArm: () => void
  shutDownAt: Date | null
  shutDownHeard: boolean
  loaded: boolean
  stale: boolean
  newer: boolean
  knowledge: Knowledge
  streamState: StreamState
  waiting: Waiting[]
  selection: Selection | null
}

type Status = ReturnType<typeof footerConnection>

const labels = {
  ...connectionLabels,
  newer: newerLabel,
  'shut-down': 'Shut down from here, retrying',
  'shutdown-contact-lost': 'Shutdown asked, contact lost, retrying',
}

const glyphs: Record<Status, { icon: IconName; tone: 'muted' | 'error' | 'amber' }> = {
  connecting: { icon: 'hourglass_empty', tone: 'muted' },
  connected: { icon: 'link', tone: 'muted' },
  'catching-up': { icon: 'sync', tone: 'muted' },
  disconnected: { icon: 'link_off', tone: 'error' },
  unreachable: { icon: 'link_off', tone: 'error' },
  unreadable: { icon: 'sync_problem', tone: 'error' },
  newer: { icon: 'refresh', tone: 'amber' },
  'shut-down': { icon: 'power_settings_new', tone: 'muted' },
  'shutdown-contact-lost': { icon: 'link_off', tone: 'error' },
}

// SideFooter is the side panel's foot. on central the machines' page stands
// where a standalone mega's own limits and shutdown are: each machine has its
// own.
export function SideFooter(props: SideFooterProps) {
  const { collapsed, onToggle, onAbout, onSearch, view, about, harnesses, gate, gateBusy, onArm, shutDownAt, shutDownHeard } = props
  const { loaded, stale, newer, knowledge, streamState, waiting, selection } = props
  const shownPalette = useSyncExternalStore(palette.subscribe, palette.get)
  const side = collapsed ? 'right' : 'up'
  const status = footerConnection(knowledge, streamState, shutDownAt, shutDownHeard, newer)
  const host = `${onCentral ? 'central' : 'mega'}${about?.name ? ` ${about.name}` : ''} at ${serviceAddress()}`
  const title = aboutTitle(about)
  return (
    <footer className="side-foot">
      <div className="side-foot-actions">
        <IconButton
          className={selection?.kind === 'search' ? 'pressed' : undefined}
          icon="search"
          label={view.unavailable ? 'Search (this workspace is unavailable)' : `Search (${searchShortcut})`}
          aria-current={selection?.kind === 'search' ? 'true' : undefined}
          disabled={view.unavailable}
          onClick={onSearch}
        />
        <IconButton
          className="palette-toggle"
          icon={shownPalette === 'dark' ? 'light_mode' : 'dark_mode'}
          label={shownPalette === 'dark' ? 'Switch to the light palette' : 'Switch to the dark palette'}
          onClick={palette.toggle}
        />
        {onCentral ? (
          <IconButton className={selection?.kind === 'environments' ? 'pressed' : undefined} icon="dns" label="Environments" onClick={() => select({ kind: 'environments', id: '' })} />
        ) : (
          <PlanLimits statuses={harnesses} side={side} />
        )}
        <KeyboardShortcuts side={side} />
        {!onCentral && !gate?.armed && !shutDownAt && (
          <IconButton icon="power_settings_new" label="Shut down when every agent is idle" disabled={gateBusy || !loaded || stale} onClick={onArm} />
        )}
        <IconButton
          icon={collapsed ? 'keyboard_double_arrow_right' : 'keyboard_double_arrow_left'}
          label={`${collapsed ? 'Expand' : 'Collapse'} the side panel (${panelShortcut})`}
          onClick={onToggle}
        />
      </div>
      <div className="side-foot-status">
        {waiting.length > 0 ? <TimedStatus status={status} host={host} waiting={waiting} /> : <StatusGlyph status={status} details={host} />}
        {!collapsed && about?.name && <span className="mega-name" title={`This mega is ${about.name}`}>{about.name}</span>}
      </div>
      {collapsed ? (
        <IconButton className="rail-version" icon="info" label={title} disabled={!about} onClick={onAbout} />
      ) : about && (
        <button type="button" className="version-label" title={title} aria-label={title} onClick={onAbout}>
          {about.version}
        </button>
      )}
    </footer>
  )
}

// only subscribe to the wall clock while there is a wait to report.
function TimedStatus({ status, host, waiting }: { status: Status; host: string; waiting: Waiting[] }) {
  const now = useWallNow()
  return <StatusGlyph status={status} details={[host, ...waiting.map((wait) => waitingLabel(wait, now))].join('\n')} />
}

function StatusGlyph({ status, details }: { status: Status; details: string }) {
  const { icon, tone } = glyphs[status]
  const label = labels[status]
  return (
    <span className={`stream stream-${status} stream-${tone}`} role="img" aria-label={label} aria-description={details} title={`${label}\n${details}`}>
      <Icon name={icon} />
    </span>
  )
}
