// a citation: a message, or a fenced block in one, copied with where it came
// from written above it, so it can be pasted into another conversation, a
// terminal or a note and still say whose words it holds. it is plain text
// and nothing else: no id, address or time, and nothing sent anywhere.
import { createContext } from 'react'
import { identity, spoken } from './naming'

// credit is the line above the quote: "reply from" for the agent's words,
// "prompt to" for the operator's, then the project and the title as the
// control bar's title gives them, the types in words in parentheses, and a
// colon. types are those the title does not say (unsaidTypes); with none,
// there are no parentheses.
export function credit(from: 'reply' | 'prompt', project: string, title: string, types: string[]): string {
  const lead = from === 'reply' ? 'reply from' : 'prompt to'
  return `${lead} ${identity(project, title)}${types.length > 0 ? ` (${spoken(types)})` : ''}:`
}

// quoted is text under its credit: the credit, a blank line, every line of
// the text led by "> ", an empty one as ">", and a blank line after, so what
// is typed after a paste is outside the quote. blank lines at the text's
// ends are dropped. every line carries the mark, so nothing in the text can
// end the quote early or pass for a second credit outside it.
export function quoted(credit: string, text: string): string {
  const lines = text.split(/\r?\n/)
  const blank = (line: string) => line.trim() === ''
  while (lines.length > 0 && blank(lines[0])) {
    lines.shift()
  }
  while (lines.length > 0 && blank(lines[lines.length - 1])) {
    lines.pop()
  }
  return `${credit}\n\n${lines.map((line) => (line === '' ? '>' : `> ${line}`)).join('\n')}\n\n`
}

// fenced is a block's text in a fence of its own, with its language: three
// backticks, or one more than the longest run of backticks inside, so the
// text cannot close it.
export function fenced(text: string, language?: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  const fence = '`'.repeat(Math.max(3, longest + 1))
  return `${fence}${language ?? ''}\n${text}\n${fence}`
}

// Citing is the credit of the landed message a rendering is in, which
// EventList provides around each one so a fenced block (Markdown's CodeBlock)
// can be cited under it. null, as with no provider, is no citation: the
// streaming reply has none.
export const Citing = createContext<string | null>(null)
