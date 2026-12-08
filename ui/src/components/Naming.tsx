import { useId } from 'react'
import { typeGlyphs, unsaid } from '../naming'
import type { Conversation } from '../types'
import { Icon, IconButton } from './Icon'

// the one representation of a conversation's types and working contexts,
// wherever a conversation shows them (types-and-working-contexts): a type is
// its glyph, or its first letter for a type of the operator's own, named in
// its title; a working context is its name, in the mono face, muted.

// TypeGlyph is one type as a glyph, or its first letter. named is whether it
// carries the type's name itself, as on a row; a toggle beside the word does
// not.
export function TypeGlyph({ type, named = true }: { type: string; named?: boolean }) {
  // the table's own entries only: a name such as constructor is a letter.
  const glyph = Object.hasOwn(typeGlyphs, type) ? typeGlyphs[type] : undefined
  const naming = named ? { role: 'img', title: type, 'aria-label': type } : { 'aria-hidden': true }
  return (
    <span className={glyph ? 'type-glyph' : 'type-glyph type-letter'} {...naming}>
      {glyph ? <Icon name={glyph} /> : Array.from(type)[0]}
    </span>
  )
}

// Types is a conversation's types, in order; nothing when it holds none.
export function Types({ types }: { types: string[] }) {
  if (types.length === 0) {
    return null
  }
  return (
    <span className="types">
      {types.map((type) => (
        <TypeGlyph key={type} type={type} />
      ))}
    </span>
  )
}

// WorkingContexts is the working contexts a conversation's title does not
// already say, every one, in order, as the header and the project's page show
// them: the side tree's rule (unsaid), with room for all and no count.
// nothing when the title says them all.
export function WorkingContexts({ conversation }: { conversation: Conversation }) {
  const contexts = unsaid(conversation)
  if (contexts.length === 0) {
    return null
  }
  return (
    <span className="working-contexts">
      {contexts.map((context) => (
        <span key={context} className="working-context">
          {context}
        </span>
      ))}
    </span>
  )
}

// RowContexts is the side tree's second line: the first working context the
// conversation's title does not already say, then how many more, with every
// context in its tooltip. nothing when the title says them all.
export function RowContexts({ conversation }: { conversation: Conversation }) {
  const rest = unsaid(conversation)
  if (rest.length === 0) {
    return null
  }
  return (
    <span className="row-contexts" title={conversation.working_contexts.join(', ')}>
      <span className="working-context">{rest[0]}</span>
      {rest.length > 1 && <span className="row-more">+{rest.length - 1}</span>}
    </span>
  )
}

// TypeToggles is the dialogs' types: each a toggle with its glyph and its
// name. offered is the config's list; kept is what the conversation held
// when the dialog opened, so a type the config no longer names is offered on
// that conversation, to be taken off. what is chosen keeps the offered order.
export function TypeToggles({ offered, kept = [], chosen, onChange }: { offered: string[]; kept?: string[]; chosen: string[]; onChange: (types: string[]) => void }) {
  const all = [...offered, ...kept.filter((type) => !offered.includes(type))]
  const toggle = (type: string) => {
    const next = chosen.includes(type) ? chosen.filter((t) => t !== type) : [...chosen, type]
    onChange(all.filter((t) => next.includes(t)))
  }
  return (
    <fieldset className="type-toggles">
      <legend>Types</legend>
      {all.map((type) => (
        <button key={type} type="button" className="type-toggle" aria-pressed={chosen.includes(type)} onClick={() => toggle(type)}>
          <TypeGlyph type={type} named={false} />
          <span>{type}</span>
        </button>
      ))}
    </fieldset>
  )
}

// firstContextTitle is the first chip's title: what being first means.
const firstContextTitle = 'First: what the conversation is called when it has no name, and the context shown first'

// ContextsField is the dialogs' working contexts: each chosen one a chip, in
// order, with a control to take it off and, on each but the first, one that
// makes it first, the rest keeping their order; one input that adds what is
// typed on Enter, which never submits the dialog; and the contexts the
// project's conversations hold, each a button that adds itself and leaves the
// row once chosen. text left in the input is the caller's to take at submit
// (withDraft), so a context typed and not entered is not lost.
export function ContextsField({
  contexts,
  draft,
  held,
  onChange,
  onDraft,
}: {
  contexts: string[]
  draft: string
  held: string[]
  onChange: (contexts: string[]) => void
  onDraft: (draft: string) => void
}) {
  const id = useId()
  const offered = held.filter((context) => !contexts.includes(context))
  const add = (context: string) => {
    const name = context.trim()
    if (name !== '' && !contexts.includes(name)) {
      onChange([...contexts, name])
    }
  }
  return (
    <div className="contexts-field">
      <label htmlFor={id}>Working contexts</label>
      {contexts.length > 0 && (
        <ul className="context-chips" aria-label="Chosen working contexts">
          {contexts.map((context, index) => (
            <li key={context} className="context-chip" title={index === 0 ? firstContextTitle : undefined}>
              <span className="working-context">{context}</span>
              {index > 0 && (
                <IconButton icon="vertical_align_top" label={`Make ${context} first`} onClick={() => onChange([context, ...contexts.filter((c) => c !== context)])} />
              )}
              <IconButton icon="close" label={`Take off ${context}`} onClick={() => onChange(contexts.filter((c) => c !== context))} />
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={draft}
        placeholder={contexts.length === 0 ? 'A name for the work, such as a roadmap item' : 'Another'}
        onChange={(event) => onDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            if (draft.trim() !== '') {
              add(draft)
              onDraft('')
            }
          }
        }}
      />
      {offered.length > 0 && (
        <div className="held-contexts" role="group" aria-label="Working contexts held in this project">
          {offered.map((context) => (
            <button key={context} type="button" className="held-context" title={`Add ${context}`} onClick={() => add(context)}>
              {context}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
