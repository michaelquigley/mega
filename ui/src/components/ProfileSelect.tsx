import { useId } from 'react'
import { noProfile, profileGone, profileLabel, profileRequests } from '../profiles'
import type { McpProfile } from '../types'

// ProfileSelect is the one control for an MCP profile: the machine's by
// name, after the choice of none, with what the choice requests under it. a
// name the machine no longer holds stays, marked, until another is chosen.
// fallback, where a project follows its machine, is the default it follows.
export function ProfileSelect({ label, profiles, value, fallback, disabled, onChange }: { label: string; profiles: McpProfile[] | undefined; value: string; fallback?: string; disabled?: boolean; onChange: (name: string) => void }) {
  const requests = useId()
  return (
    <div className="profile-field">
      <label>
        {label}
        <select value={value} disabled={disabled} aria-describedby={requests} onChange={(event) => onChange(event.target.value)}>
          <option value="">{fallback === undefined ? noProfile : `Machine default (${profileLabel(profiles, fallback)})`}</option>
          {profileGone(profiles, value) && <option value={value}>{profileLabel(profiles, value)}</option>}
          {profiles?.map((profile) => (
            <option key={profile.name} value={profile.name}>
              {profile.name}
            </option>
          ))}
        </select>
      </label>
      <p id={requests} className={profileGone(profiles, value) ? 'notice' : 'muted'}>
        {profileRequests(profiles, value || (fallback ?? ''))}
      </p>
    </div>
  )
}
