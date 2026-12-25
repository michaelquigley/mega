import { uptimeOf } from '../clock'

// Uptime is how long a component has been running or the link connected, in
// words. it keeps its place with nothing to say, so that a figure which comes
// and goes moves nothing around it. it is never in a live region.
export function Uptime({ of, millis }: { of: string; millis: number | undefined }) {
  return <span className="uptime">{millis !== undefined && `${of} up ${uptimeOf(millis)}`}</span>
}
