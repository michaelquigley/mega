import type { KeyboardEvent } from 'react'

// the keys of the side panel's two lists of rows, the tree and the needs-you
// list, each a region whose rows are its .tree-item buttons, in the order
// they are drawn. a heading is no row, so the keys pass over it. moving only
// moves the focus: a row opens by its own press, Enter or Space.
const rowsIn = (region: Element) => [...region.querySelectorAll<HTMLElement>('.tree-item')]

// oneStop makes a region one stop for Tab: the row the focus is on, or else
// the first of the selected conversation's or project's, or else the first.
export function oneStop(region: Element) {
  const rows = rowsIn(region)
  const stop = rows.find((row) => row === document.activeElement) ?? rows.find((row) => row.getAttribute('aria-current') === 'true') ?? rows[0]
  for (const row of rows) {
    row.tabIndex = row === stop ? 0 : -1
  }
}

// onRowKey moves between a region's rows: Up and Down, Home and End, and in
// the tree Right, which unfolds a project or goes to its first conversation,
// and Left, which goes from a conversation to its project or folds it. a
// fold goes through the project's own fold control, so while that is
// disabled, as the filter disables it, nothing folds.
export function onRowKey(event: KeyboardEvent<HTMLElement>) {
  if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) {
    return
  }
  const rows = rowsIn(event.currentTarget)
  // a press on a project's fold control leaves the focus there, beside its row.
  const at = rows.findIndex((row) => row.parentElement?.contains(event.target as Node))
  if (at < 0) {
    return
  }
  const project = rows[at].closest('.project-group > li')
  const fold = project?.querySelector<HTMLButtonElement>('.fold')
  const onProject = rows[at].classList.contains('project-item')
  let to: HTMLElement | undefined
  switch (event.key) {
    case 'ArrowUp':
      to = rows[at - 1]
      break
    case 'ArrowDown':
      to = rows[at + 1]
      break
    case 'Home':
      to = rows[0]
      break
    case 'End':
      to = rows[rows.length - 1]
      break
    case 'ArrowRight':
      if (onProject && fold?.getAttribute('aria-expanded') === 'false') {
        fold.click()
      } else if (onProject && project?.contains(rows[at + 1] ?? null)) {
        to = rows[at + 1]
      }
      break
    case 'ArrowLeft':
      if (onProject && fold?.getAttribute('aria-expanded') === 'true') {
        fold.click()
      } else if (!onProject) {
        to = rows.find((row) => project?.contains(row))
      }
      break
    default:
      return
  }
  event.preventDefault()
  // the row comes into view by as little as it needs, where focus alone
  // would bring it to the middle.
  to?.focus({ preventScroll: true })
  to?.scrollIntoView({ block: 'nearest' })
}
