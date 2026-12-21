import { openRanger } from '../selection'
import type { Project } from '../types'
import { IconButton } from './Icon'

// RangerGlyph opens a project's Ranger in the main pane, where this tab left
// it (openRanger), beside the project's name in the tree and in a ring's
// pop-out. it is offered only where the project's machine runs Ranger, and
// current while the pane shows this project's. onOpen is what else a press
// does first, such as closing the pop-out it is in.
export function RangerGlyph({ project, current, onOpen }: { project: Project; current: boolean; onOpen?: () => void }) {
  return (
    <IconButton
      className="ranger-glyph"
      icon="binoculars"
      label="Ranger"
      data-ranger={project.id}
      aria-current={current ? 'true' : undefined}
      onClick={() => {
        onOpen?.()
        openRanger(project.id)
      }}
    />
  )
}
