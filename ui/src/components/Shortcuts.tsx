import { replyShortcut } from './InputPanel'
import { PopOut } from './PopOut'
import { searchShortcut } from './Search'
import { panelShortcut } from './SidePanel'
import { filterShortcut } from '../filter'
import { switcherShortcut } from '../workspaces'

// the keys mega handles, as the shortcut reference lists them, grouped by
// where they work. each entry says what its handler does and when it does
// nothing: App.tsx (Ctrl+/ and Ctrl+Shift+Space), SidePanel.tsx (Ctrl+', Ctrl+` and Ctrl+|), rows.ts
// (the side panel's rows), InputPanel.tsx (Ctrl+Space, the reply box's
// Ctrl+Enter and Escape, and the allow keys), LaunchDialog.tsx (the opening prompt's Ctrl+Enter). the ordinary keys of a
// single field or menu stay with it and are not listed. the list is made as
// the reference renders, not as the module loads: SidePanel imports the
// panel that imports this module, so its key is not defined yet at load.
const groups = (): { where: string; note?: string; keys: { keys: string; does: string }[] }[] => [
  {
    where: 'Anywhere',
    keys: [
      { keys: 'Ctrl+/', does: 'Open the next conversation the needs-you list shows, except in a dialog' },
      { keys: searchShortcut, does: 'Open Search, which finds suspended projects too, or put the cursor back in its field, except in a dialog' },
      { keys: panelShortcut, does: 'Show or hide the side panel' },
      { keys: filterShortcut, does: 'Put the cursor in the side panel’s filter, opening the panel first, except in a dialog; Escape there clears the filter' },
      { keys: switcherShortcut, does: 'Open or close the workspace switcher, on the panel or beside the rail, except in a dialog' },
      { keys: replyShortcut, does: 'Put the cursor in the open conversation’s reply box, except in a dialog' },
    ],
  },
  {
    where: 'In the side panel',
    note: 'With the focus on a row of the projects or the needs-you list, which Tab reaches. Moving opens nothing.',
    keys: [
      { keys: 'Up / Down', does: 'Move to the row above or below' },
      { keys: 'Home / End', does: 'Move to the first row or the last' },
      { keys: 'Right', does: 'Unfold a project, or move to its first conversation' },
      { keys: 'Left', does: 'Move from a conversation to its project, or fold a project' },
      { keys: 'Enter / Space', does: 'Open the row' },
    ],
  },
  {
    where: 'While writing',
    keys: [
      { keys: 'Ctrl+Enter', does: 'Send the draft in the reply box, or start a new conversation from its opening prompt' },
      { keys: 'Escape', does: 'Leave the reply box for the history, so the arrow and page keys scroll it; with the @ list open, close the list first' },
    ],
  },
  {
    where: 'Approvals',
    note: 'With the reply box empty, from the box or the history, and no dialog open.',
    keys: [
      { keys: 'Ctrl+Enter', does: 'Allow the oldest docked approval' },
      { keys: 'Ctrl+Shift+Enter', does: 'Allow its tool for the session, where offered' },
    ],
  },
]

// KeyboardShortcuts is the side panel's reference to the keys mega already
// handles, in a pop-out beside the plan limits. it is a reference, and
// changes nothing about them.
export function KeyboardShortcuts({ side }: { side: 'up' | 'right' }) {
  return (
    <PopOut icon="keyboard" label="Keyboard shortcuts" title="Keyboard shortcuts" side={side} className="shortcuts">
      {groups().map((group) => (
        <section key={group.where} className="shortcuts-group" aria-label={group.where}>
          <h3>{group.where}</h3>
          {group.note && <p className="muted shortcuts-note">{group.note}</p>}
          <dl>
            {group.keys.map((entry) => (
              <div key={entry.keys} className="shortcut-entry">
                <dt>
                  <kbd>{entry.keys}</kbd>
                </dt>
                <dd>{entry.does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </PopOut>
  )
}
