import { harnessLabel } from './harnesses'
import type { ContextUse, Conversation } from './types'
import { shortTime } from './zone'

// tokens is a count of tokens, short: 950, 8.5k, 41k, 200k, 1M, 1.5M.
export function tokens(n: number): string {
  const short = (value: number, unit: string) => `${Number.isInteger(value) ? value : value.toFixed(1)}${unit}`
  if (n >= 1_000_000) {
    return short(Math.round(n / 100_000) / 10, 'M')
  }
  if (n >= 10_000) {
    return `${Math.round(n / 1000)}k`
  }
  if (n >= 1000) {
    return short(Math.round(n / 100) / 10, 'k')
  }
  return String(n)
}

// contextLabel is the control bar's short label: the share of the whole window and the
// window's size, or the tokens alone where the harness named no window.
export function contextLabel(use: ContextUse): string {
  if (!use.window) {
    return `context ${tokens(use.tokens)} tokens`
  }
  return `context ${use.percent}% of ${tokens(use.window)}`
}

// contextTitle gives the ring's short label, the figures in full, when they
// were reported, whether the runtime has stopped since, and, for Claude,
// where it will compact.
export function contextTitle(conversation: Conversation, use: ContextUse): string {
  const harness = harnessLabel(conversation.harness)
  const full = (n: number) => n.toLocaleString()
  const parts = use.window
    ? [`${contextLabel(use)}.`, `${full(use.tokens)} of ${full(use.window)} tokens in use.`]
    : [`${full(use.tokens)} tokens in use; ${harness} named no window.`]
  const stopped = conversation.state === 'none'
  parts.push(`Reported at ${shortTime(new Date(use.at))}${stopped ? ', and the runtime has stopped since' : ''}.`)
  if (conversation.harness === 'claude') {
    parts.push(use.auto_compact && use.compact_at ? `Claude compacts at ${full(use.compact_at)} tokens.` : 'Claude does not compact on its own.')
  }
  return parts.join(' ')
}
