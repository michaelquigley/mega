import { useContext, useEffect, useState, type FormEvent } from 'react'
import { getMcp, setConversationMcpProfile } from '../api'
import { harnessOf } from '../harnesses'
import { harnessName, mcpRunning, mcpStatusLabels, signInHint } from '../mcp'
import type { Opened, Owner } from '../owners'
import { PageStale } from '../pageState'
import { profileGone, profileOffered } from '../profiles'
import type { Conversation, ConversationMcp } from '../types'
import { Dialog } from './Dialog'
import { IconButton } from './Icon'
import { ProfileSelect } from './ProfileSelect'

// McpPanel is the conversation's MCP, opened from the More menu on the control
// bar: the profile it asks for, where its machine offers any, and under it the
// servers its harness reports. with no runtime to ask, or on pi, which reports
// none, the profile stands alone.
export function McpPanel({ conversation, owner, busy, onClose }: { conversation: Conversation; owner: Owner; busy: boolean; onClose: () => void }) {
  const offered = profileOffered(owner.mcpProfiles, conversation.mcp_profile ?? '')
  const lists = harnessOf(conversation.harness)?.listsMcp
  const reports = lists && (!offered || mcpRunning(conversation))
  const editable = conversation.state === 'none' && !conversation.archived_at
  const stale = useContext(PageStale)
  return (
    <Dialog title={reports ? 'MCP servers' : 'MCP profile'} onClose={onClose}>
      {(opened) => (
        <>
          {/* keyed on the stored choice and on whether it can change, so an
              edit is dropped where a runtime starts under it. */}
          {offered && <ProfileChoice key={`${conversation.mcp_profile ?? ''}\n${editable}`} conversation={conversation} owner={owner} editable={editable} waiting={busy || !opened.current} view={opened.view} onSaved={onClose} />}
          {/* keyed on the profile, so servers reported under one are never
              shown under another, and dropped while the page is out of touch,
              since another runtime may be up once it is back. */}
          {reports && stale && <p className="muted">The servers are read again once the connection is back.</p>}
          {reports && !stale && <ServerReport key={conversation.mcp_profile ?? ''} conversation={conversation} headed={offered} />}
          {!lists && <p className="muted">{harnessName(conversation.harness)} does not report its MCP servers to mega, so whether they connected is not shown here.</p>}
        </>
      )}
    </Dialog>
  )
}

// ProfileChoice is the profile a conversation's next start asks for, changed
// on Save while it is stopped. saving starts nothing.
function ProfileChoice({ conversation, owner, editable, waiting, view, onSaved }: { conversation: Conversation; owner: Owner; editable: boolean; waiting: boolean; view: Opened['view']; onSaved: () => void }) {
  const saved = conversation.mcp_profile ?? ''
  const [name, setName] = useState(saved)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const held = !editable || waiting || saving || name === saved || profileGone(owner.mcpProfiles, name)
  const onSubmit = async (event: FormEvent) => {
    event.preventDefault()
    if (held) {
      return
    }
    setSaving(true)
    setError(null)
    try {
      await setConversationMcpProfile(conversation.id, name, view)
      onSaved()
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure))
      setSaving(false)
    }
  }
  let when = 'Saving starts nothing: the next Start or prompt uses it.'
  if (conversation.archived_at) {
    when = 'Re-activate the conversation to change it.'
  } else if (conversation.state === 'unsupervised') {
    when = 'Resume the conversation before changing it.'
  } else if (!editable) {
    when = 'Release the conversation to change it.'
  }
  return (
    <form className="profile-form" onSubmit={(event) => void onSubmit(event)}>
      <ProfileSelect label="MCP profile" profiles={owner.mcpProfiles} value={name} disabled={!editable || saving} onChange={setName} />
      <p className="muted">{when}</p>
      {error && <p className="error">{error}</p>}
      {editable && (
        <div className="actions">
          <IconButton type="submit" icon="check" label="Save the MCP profile" word="Save" disabled={held} />
        </div>
      )}
    </form>
  )
}

// ServerReport is the MCP servers the harness reports: each with its status
// and its error, and its tools on expansion; a server that needs signing in
// says where that is done. it reads the list when it opens and again whenever
// the state read's summary changes while it is open. it is read only, and never
// attention. headed, it is told apart from the profile above it.
function ServerReport({ conversation, headed }: { conversation: Conversation; headed: boolean }) {
  const [read, setRead] = useState<ConversationMcp | null>(null)
  const [error, setError] = useState<string | null>(null)
  const changed = `${conversation.state}:${JSON.stringify(conversation.mcp ?? null)}`
  useEffect(() => {
    let current = true
    getMcp(conversation.id).then(
      (next) => {
        if (current) {
          setRead(next)
          setError(null)
        }
      },
      (failure: unknown) => {
        if (current) {
          setError(failure instanceof Error ? failure.message : String(failure))
        }
      },
    )
    return () => {
      current = false
    }
  }, [conversation.id, changed])
  const harness = harnessName(conversation.harness)
  let body
  if (error) {
    body = <p className="error">The servers could not be read: {error}</p>
  } else if (!read) {
    body = <p className="muted">Reading the servers.</p>
  } else if (!read.running || !mcpRunning(conversation)) {
    body = <p>This conversation is not running, so there are no servers to ask. Start it from the input panel to see them.</p>
  } else if (!read.reported) {
    body = <p className="muted">Waiting for {harness} to report its servers.</p>
  } else if (read.servers.length === 0) {
    body = <p>{harness} has no MCP servers in this conversation.</p>
  } else {
    body = (
      <ul className="mcp-servers">
        {read.servers.map((server) => (
          <li key={server.name} className={`mcp-server mcp-${server.status}`}>
            <details>
              <summary>
                <span className="mcp-name">{server.name}</span>
                <span className="mcp-status">{mcpStatusLabels[server.status] ?? server.status}</span>
                <span className="muted mcp-count">
                  {server.tools.length} {server.tools.length === 1 ? 'tool' : 'tools'}
                </span>
              </summary>
              {server.tools.length === 0 ? (
                <p className="muted">No tools{server.status === 'connected' ? '' : ' while it is not connected'}.</p>
              ) : (
                <ul className="mcp-tools">
                  {server.tools.map((tool) => (
                    <li key={tool.name}>
                      <code>{tool.name}</code>
                      {tool.description && <span className="muted"> {tool.description}</span>}
                    </li>
                  ))}
                </ul>
              )}
            </details>
            {server.error && <p className="error">{server.error}</p>}
            {server.status === 'needs_sign_in' && <p className="notice">{signInHint(conversation.harness, server.name)}</p>}
          </li>
        ))}
      </ul>
    )
  }
  return (
    <>
      {headed && <h3 className="mcp-reported">Reported by {harness}</h3>}
      {body}
      <p className="muted">
        {headed ? 'This list is read' : 'Read'} only: reconnecting, enabling and disabling servers are done in {harness} itself.
      </p>
    </>
  )
}
