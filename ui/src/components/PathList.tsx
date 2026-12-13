import { useLayoutEffect, useRef } from 'react'
import type { PathSearch } from '../mention'

// PathList shows @ matches above the caret in the order the service
// returns them, with the current selection highlighted. Picking a path
// keeps focus in the prompt.
export function PathList({ search, id, inDialog }: { search: PathSearch; id: string; inDialog?: boolean }) {
  const { mention, paths, error, selected, outside, stopped } = search
  const list = useRef<HTMLDivElement>(null)
  // The dialog itself may be scrolled. Keep the list in view while typing,
  // and the selected path in view inside it when using the arrow keys.
  useLayoutEffect(() => {
    if (inDialog) {
      list.current?.scrollIntoView({ block: 'nearest' })
    }
  }, [inDialog, mention, paths.length, error])
  useLayoutEffect(() => {
    list.current?.querySelector('.selected')?.scrollIntoView({ block: 'nearest' })
  }, [selected, mention, paths.length])
  if (!mention || !search.ready) {
    return null
  }
  return (
    <div
      className="path-list"
      ref={list}
      style={{
        left: `max(0px, min(${mention.left}px, calc(100% - var(--path-list-width))))`,
        bottom: `calc(100% - ${mention.top}px + 12px)`,
      }}
    >
      {error ? (
        <p className="path-note">Could not search {outside ? 'the named directories' : 'the checkout'}: {error}</p>
      ) : paths.length === 0 ? (
        <p className="path-note">{mention.query ? 'No matching paths' : 'No paths'}</p>
      ) : (
        <ul role="listbox" id={id} aria-label={outside ? 'Paths in the directories named beyond the checkout' : 'Paths in the checkout'}>
          {paths.map((path, index) => {
            const cut = path.lastIndexOf('/', path.length - 2) + 1
            return (
              <li
                key={path}
                id={`${id}-${index}`}
                role="option"
                aria-selected={index === selected}
                className={index === selected ? 'selected' : undefined}
                onPointerDown={(event) => event.preventDefault()}
                onPointerMove={() => index !== selected && search.hover(index)}
                onClick={() => search.pick(path)}
              >
                <span className="path-dir">{path.slice(0, cut)}</span>
                <span className="path-base">{path.slice(cut)}</span>
              </li>
            )
          })}
        </ul>
      )}
      {!error && stopped.length > 0 && (
        <p className="path-note path-stopped">
          Listed only part of {stopped.join(' and ')}, which hold{stopped.length === 1 ? 's' : ''} more than the search reads. Type a folder&rsquo;s path to look in it.
        </p>
      )}
    </div>
  )
}
