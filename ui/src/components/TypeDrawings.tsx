import { useId } from 'react'

// the two glyphs that stand for a set of mega's own types (combinedGlyph in
// naming.ts), drawn here since Material has neither. each is laid out as
// Icon lays out a Material glyph, a span holding the svg, so it takes the
// same size and tone wherever a type's glyph does.

// the brain, for design with planning: two hemispheres of overlapping lobes on
// Material's 24 grid, the folds and the gap between the halves cut out by a
// mask, so it is one shape in one colour on any background. the mask's id is
// the instance's own, since a page shows many.
const hemisphere = (
  <>
    <circle cx="8.6" cy="5" r="2.6" />
    <circle cx="6.7" cy="9" r="4.5" />
    <circle cx="5.8" cy="13.2" r="4.5" />
    <circle cx="7.7" cy="17.4" r="3.5" />
    <rect x="6" y="5" width="5.4" height="12" />
  </>
)
const folds = (
  <>
    <rect x="3" y="8.2" width="4.7" height="2" rx="1" transform="rotate(-30 3 9)" />
    <rect x="7.3" y="11.8" width="6" height="2" rx="1" transform="rotate(26 7.3 12)" />
    <rect x="2.3" y="15.95" width="4" height="2" rx="1" transform="rotate(-25 2.3 16)" />
  </>
)
const mirror = 'translate(24 0) scale(-1 1)'

export function Brain() {
  const id = useId()
  return (
    <span className="icon" aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">
        <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="24" height="24">
          <rect width="24" height="24" fill="#fff" />
          <g fill="#000">
            {folds}
            <g transform={mirror}>{folds}</g>
            <rect x="11.2" y="0" width="1.6" height="24" />
          </g>
        </mask>
        <g mask={`url(#${id})`}>
          {hemisphere}
          <g transform={mirror}>{hemisphere}</g>
        </g>
      </svg>
    </span>
  )
}

// Godzilla, for all three: pixel art on a 14 grid, so at the glyphs' 14px each
// cell is a whole pixel and stays crisp. he faces right, with his eye, three
// plates down his back, an arm, and his tail on the ground behind him.
const monster = [
  '..............',
  '..........###.',
  '.........#.###',
  '......#.######',
  '.......####...',
  '.....#.#####.#',
  '......######..',
  '....#.#####...',
  '.....######...',
  '......######..',
  '.#...#######..',
  '..##########..',
  '....###..###..',
  '..............',
]
const cells = monster.flatMap((line, y) => Array.from(line.matchAll(/#+/g), (run) => ({ x: run.index, y, width: run[0].length })))

export function Godzilla() {
  return (
    <span className="icon" aria-hidden="true">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 14 14" shapeRendering="crispEdges">
        {cells.map(({ x, y, width }) => (
          <rect key={`${x}:${y}`} x={x} y={y} width={width} height="1" />
        ))}
      </svg>
    </span>
  )
}
