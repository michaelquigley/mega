import { useRef, useState } from 'react'
import { quoted } from '../citation'
import { plainText } from '../plain'
import { questionText } from '../question'
import type { RequestPayload } from '../types'
import { IconButton, type IconName } from './Icon'

// CopyButton copies text to the clipboard, and confirms on itself: its icon
// turns to a check for a moment, or to an error mark if the copy failed. no
// toast. getText reads the text at the moment of the copy.
export function CopyButton({
  text,
  getText,
  icon = 'content_copy',
  label = 'Copy',
  className = 'copy',
}: {
  text?: string
  getText?: () => string
  icon?: IconName
  label?: string
  className?: string
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle')
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(getText ? getText() : (text ?? ''))
      setState('copied')
    } catch {
      setState('failed')
    }
    window.setTimeout(() => setState('idle'), 1500)
  }
  return (
    <IconButton
      className={className}
      icon={state === 'copied' ? 'check' : state === 'failed' ? 'error_outline' : icon}
      label={state === 'copied' ? 'Copied' : state === 'failed' ? 'Copy failed' : label}
      onClick={() => void copy()}
    />
  )
}

// BlockCopy is a message block's copy controls, at its top right: the
// recorded source, exactly, as markdown; what is rendered, as plain text;
// and, given the message's credit (citation.ts), the recorded source quoted
// under it.
export function BlockCopy({ source, credit }: { source: string; credit?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const rendered = () => {
    const markdown = ref.current?.closest('.message')?.querySelector('.markdown')
    return markdown ? plainText(markdown) : source
  }
  return (
    <div className="block-copy" ref={ref}>
      <CopyButton text={source} icon="code" label="Copy as markdown" />
      <CopyButton getText={rendered} icon="notes" label="Copy as plain text" />
      {credit !== undefined && <CopyButton getText={() => quoted(credit, source)} icon="format_quote" label="Copy with citation" />}
    </div>
  )
}

// QuestionCopy is a question block's two copy controls, the same two a
// message block has: the question as it was asked, as markdown and as plain
// text (questionText). on a pending question's card it sits at the card's
// top right; on its row in the history, after the row's words.
export function QuestionCopy({ payload, className = 'block-copy' }: { payload: RequestPayload | null | undefined; className?: string }) {
  return (
    <span className={className}>
      <CopyButton getText={() => questionText(payload, true)} icon="code" label="Copy as markdown" />
      <CopyButton getText={() => questionText(payload, false)} icon="notes" label="Copy as plain text" />
    </span>
  )
}
