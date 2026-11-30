import type { RequestPayload } from './types'

// questionText is a question block as it was asked, to copy: for each
// question its header where it has one, its text, that it takes several
// choices where it does, and its choices with their descriptions; for a form,
// its message and each field's label, description and choices. as markdown
// the choices are a list with each label in bold; as plain text they are the
// same lines with no markup. the answer, the request's id and anything the
// card does not show are left out.
export function questionText(payload: RequestPayload | null | undefined, markdown: boolean): string {
  const choice = (label: string, description?: string) => `- ${markdown ? `**${label}**` : label}${description ? ` — ${description}` : ''}`
  const blocks: string[] = []
  if (payload?.fields) {
    if (payload.message) {
      blocks.push(payload.message)
    }
    for (const field of payload.fields) {
      const lines = [[field.title ?? field.name, field.description].filter(Boolean).join(' — ')]
      const options = field.options ?? []
      if (options.length > 0) {
        lines.push('', ...options.map((option) => choice(option.label)))
      }
      blocks.push(lines.join('\n'))
    }
    return blocks.join('\n\n')
  }
  for (const question of payload?.questions ?? []) {
    const lines = [question.header ? `${question.header}: ${question.question}` : question.question]
    if (question.multiSelect) {
      lines.push('Choose one or more.')
    }
    const options = question.options ?? []
    if (options.length > 0) {
      lines.push('', ...options.map((option) => choice(option.label, option.description)))
    }
    blocks.push(lines.join('\n'))
  }
  return blocks.join('\n\n')
}
