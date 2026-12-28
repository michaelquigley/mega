import type { McpProfile } from './types'

// a machine's MCP profiles, as a choice of one by name. '' is the choice of
// none: No profile for a conversation, the machine's own default for a
// project.

export const noProfile = 'No profile'

// profileOn is the machine's profile of a name, or undefined where it holds
// none, as once the operator has taken it out of mega.yaml.
export const profileOn = (profiles: McpProfile[] | undefined, name: string) => profiles?.find((profile) => profile.name === name)

// profileGone is whether a name chosen is one the machine no longer holds: a
// start with it is refused.
export const profileGone = (profiles: McpProfile[] | undefined, name: string) => name !== '' && !profileOn(profiles, name)

// profileLabel is a choice in words.
export const profileLabel = (profiles: McpProfile[] | undefined, name: string) => (name === '' ? noProfile : profileGone(profiles, name) ? `${name} (unavailable)` : name)

// profileOffered is whether there is anything to choose or to repair: a
// machine with no profiles, or a mega built before them, shows no control.
export const profileOffered = (profiles: McpProfile[] | undefined, saved: string) => saved !== '' || (profiles?.length ?? 0) > 0

const list = new Intl.ListFormat('en-GB', { type: 'conjunction' })

// profileRequests says what a choice asks the harness for, which is no word
// of what connects.
export function profileRequests(profiles: McpProfile[] | undefined, name: string): string {
  if (name === '') {
    return 'Requests no servers. The harness can still load its own.'
  }
  const profile = profileOn(profiles, name)
  return profile
    ? `Requests ${list.format(profile.servers)}. The harness can also load its own servers.`
    : `${name} is no longer in the machine's mega.yaml. Choose another, or put it back there and restart mega.`
}
