import { useId, useState, useSyncExternalStore } from 'react'
import { heldTags, narrowing, pressedWord, tags, tagsShortcut } from '../tags'
import type { Project } from '../types'
import { Icon, IconButton } from './Icon'
import { PopOut } from './PopOut'

// PressedWord is the pressed tags as the control and the line say them: the
// first one's name, which gives way with an ellipsis where the line is
// short, and how many more, which always shows.
function PressedWord({ narrow }: { narrow: string[] }) {
  const { name, more } = pressedWord(narrow)
  return (
    <span className="pressed-word">
      <span className="pressed-name">{name}</span>
      {more && ' '}
      {more && <span className="pressed-more">{more}</span>}
    </span>
  )
}

// TagsControl is the side panel's control for project tags, on the needs-you
// heading's line: the sell glyph while nothing is pressed, and the pressed
// tags as "music +1", shown as pressed, while any are. it opens downward to
// every tag any project holds, each a toggle, and stays open while several
// are pressed. whether it is open is the side panel's, so its key can open
// it.
export function TagsControl({ projects, open, onOpenChange }: { projects: Project[]; open: boolean; onOpenChange: (open: boolean) => void }) {
  const state = useSyncExternalStore(tags.subscribe, tags.get)
  const held = heldTags(projects)
  const narrow = narrowing(state.pressed, projects)
  const label = narrow.length === 0 ? `Narrow the side panel to projects by tag (${tagsShortcut})` : `Pressed tags: ${narrow.join(', ')} (${tagsShortcut})`
  return (
    <PopOut
      icon="sell"
      label={label}
      title="Tags"
      side="down"
      word={narrow.length > 0 ? <PressedWord narrow={narrow} /> : undefined}
      pressed={narrow.length > 0}
      className="tags-control"
      open={open}
      onOpenChange={onOpenChange}
    >
      <p className="muted tags-note">Pressed, a tag shows only the projects holding it.</p>
      <div className="tag-toggles" role="group" aria-label="Tags">
        {held.map((tag) => (
          <button key={tag} type="button" className="tag-toggle" aria-pressed={narrow.includes(tag)} onClick={() => tags.toggle(tag, held)}>
            {tag}
          </button>
        ))}
      </div>
    </PopOut>
  )
}

// ElsewhereLine is the needs-you list's line while tags narrow it and
// something waits in a project they hide: how many, naming the pressed tags
// as the control does. pressing it shows those conversations after the
// others, and again hides them.
export function ElsewhereLine({ count, narrow }: { count: number; narrow: string[] }) {
  const state = useSyncExternalStore(tags.subscribe, tags.get)
  const title = `${state.open ? 'Hide' : 'Show'} the ${count === 1 ? 'conversation' : `${count} conversations`} waiting outside ${narrow.join(', ')}`
  return (
    <button type="button" className="waiting-elsewhere" aria-expanded={state.open} title={title} onClick={() => tags.setOpen(!state.open)}>
      <Icon name={state.open ? 'expand_more' : 'chevron_right'} />
      <span className="elsewhere-count">{count} more outside</span> <PressedWord narrow={narrow} />
    </button>
  )
}

// TagsField is the project page's tags: each a chip with a control that
// takes it off, one input that adds what is typed on Enter, and the tags
// other projects hold, each a button that adds itself. every change is saved
// at once, as the star is, and sends the one tag added or taken off; the page
// never decides a change from its own copy of the tags, and the service, which
// accepts a held tag added as changing nothing, decides. so two made before
// the stream brings the first both land. the chips follow the project as the
// stream gives it, and the offered tags, suggestions only, are filtered by it.
export function TagsField({ project, projects, onAdd, onTakeOff }: { project: Project; projects: Project[]; onAdd: (tag: string) => void; onTakeOff: (tag: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState('')
  const offered = heldTags(projects.filter((p) => p.id !== project.id)).filter((tag) => !project.tags.includes(tag))
  const add = (tag: string) => {
    const name = tag.trim()
    if (name !== '') {
      onAdd(name)
    }
  }
  return (
    <div className="tags-field">
      <label htmlFor={id}>Tags</label>
      {project.tags.length > 0 && (
        <ul className="context-chips" aria-label="The project's tags">
          {project.tags.map((tag) => (
            <li key={tag} className="context-chip">
              <span className="working-context">{tag}</span>
              <IconButton icon="close" label={`Take off ${tag}`} onClick={() => onTakeOff(tag)} />
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={draft}
        placeholder={project.tags.length === 0 ? 'A part of the work, such as music' : 'Another'}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            add(draft)
            setDraft('')
          }
        }}
      />
      {offered.length > 0 && (
        <div className="held-contexts" role="group" aria-label="Tags other projects hold">
          {offered.map((tag) => (
            <button key={tag} type="button" className="held-context" title={`Add ${tag}`} onClick={() => add(tag)}>
              {tag}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
