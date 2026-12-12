import { harnessLabel } from './harnesses'
import { spoken } from './naming'
import type { ProjectEnvironment } from './types'

// environmentState is the environment in a few words, for its disclosure's
// summary on the project's page: where it comes from and whether it is
// ready, and whether that keeps work from starting or needs a look.
export function environmentState(env: ProjectEnvironment): { words: string; warning: boolean } {
  const trouble = !!env.refusal || !!env.resolved?.error || env.missing.length > 0
  const from =
    env.source === 'none'
      ? 'your shell’s own environment'
      : env.source === 'ignored'
        ? 'the file ignored here'
        : env.source === 'override'
          ? 'your local override'
          : '.mega/environment.yaml'
  const standing =
    env.source !== 'file'
      ? null
      : env.status === 'ready'
        ? 'approved'
        : env.status === 'unapproved'
          ? 'not approved'
          : env.status === 'changed'
            ? 'changed since approved'
            : env.status === 'malformed'
              ? 'cannot be used'
              : 'approved, but what it changes has changed'
  const after = env.resolved?.error ? 'resolution failed' : env.missing.length > 0 ? `${spoken(env.missing.map((m) => harnessLabel(m.harness)))} cannot run` : null
  return { words: [from, standing, after].filter(Boolean).join(' · '), warning: trouble }
}
