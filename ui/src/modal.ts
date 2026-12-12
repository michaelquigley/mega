import { useSyncExternalStore } from 'react'

// dialogOpen is whether a modal dialog is open anywhere on the page, covering
// what is behind it. it is the page's one test for that, read from the page
// itself, so a dialog added later counts without being named: the keys that
// wait on dialogs, the focus that never lands behind one, and the read that
// is held while one is open (App).
export const dialogOpen = () => document.querySelector('dialog[open]') !== null

// watch calls changed whenever a dialog may have opened or closed: shown,
// closed, or removed from the page while open.
function watch(changed: () => void): () => void {
  const observer = new MutationObserver(changed)
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] })
  return () => observer.disconnect()
}

// useDialogOpen is dialogOpen followed as the page changes.
export const useDialogOpen = (): boolean => useSyncExternalStore(watch, dialogOpen)

// popOutOpen is whether a pop-out is open anywhere on the page. a pop-out is
// no dialog, and nothing that waits on a dialog waits on it, but it sits over
// the page, so the open conversation's read is held while one is open (App).
export const popOutOpen = () => document.querySelector('.pop-out-panel') !== null

// usePopOutOpen is popOutOpen followed as the page changes: a pop-out's panel
// comes and goes from the page, which watch sees.
export const usePopOutOpen = (): boolean => useSyncExternalStore(watch, popOutOpen)
