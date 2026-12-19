import { useSyncExternalStore, type Ref } from 'react'
import { onCentral } from '../central'
import { filter, filterOn, filterShortcut } from '../filter'
import { IconButton } from './Icon'
import { TypeGlyph } from './Naming'

// FilterBox is the side panel's filter: a box for what is typed, a control
// that clears the filter while it is on, and a toggle for each of the
// config's types, its glyph or its letter, named in its title. Escape in the
// box clears the filter and leaves it. search over what was said is to grow
// from this box.
export function FilterBox({ types, inputRef }: { types: string[]; inputRef: Ref<HTMLInputElement> }) {
  const current = useSyncExternalStore(filter.subscribe, filter.get)
  const on = filterOn(current)
  return (
    <div className="side-filter" role="search">
      <span className="filter-field">
        <input
          ref={inputRef}
          type="text"
          value={current.text}
          placeholder="Filter"
          aria-label="Filter the conversations"
          title={`Filter the conversations by title, type, working context${onCentral ? ', project or environment' : ' or project'}: ${filterShortcut} puts the cursor here, and Escape clears it`}
          spellCheck={false}
          autoComplete="off"
          onChange={(event) => filter.setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
              event.preventDefault()
              filter.clear()
              event.currentTarget.blur()
            }
          }}
        />
        {on && <IconButton className="filter-clear" icon="close" label="Clear the filter" onClick={filter.clear} />}
      </span>
      {types.length > 0 && (
        <span className="filter-types" role="group" aria-label="Filter by type">
          {types.map((type) => (
            <button
              key={type}
              type="button"
              className="filter-type"
              title={type}
              aria-label={type}
              aria-pressed={current.types.includes(type)}
              onClick={() => filter.toggle(type, types)}
            >
              <TypeGlyph type={type} named={false} />
            </button>
          ))}
        </span>
      )}
    </div>
  )
}
