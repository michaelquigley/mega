# The working mark, onward

Whether the working mark, the morphing infinity in `ui/src/components/AttentionMark.tsx`, can keep going one way instead of going back the way it came. It can, by changing one of its four drawings. On 2026-12-11 it was built that way, left to right, with a rounder infinity of eight curves, `ltr-eight-48` below. `--paths` prints its drawings. The mark as first built, in `6ad668c`, is `first`; `ltr-first` is its drawing turning left to right, for comparison.

`sketch.mjs OUT` writes `OUT/sketch.html`, a page Michael can open in his own browser. It shows the mark as first built beside four ways of making it go on in one direction, and the first infinity beside three rounder drawings of it, each turning left to right, in both palettes. Each way appears large, moving and held still as it is under reduced motion, at the row's 11px beside an unread dot and an error ring, muted for background work, at the activity line's 12px, and in a filmstrip through one turn. The page has a control for the turn's length. Every way is one path moved by the SVG's own `<animate>`, as the mark is built, so the page shows what the mark would do. Nothing is installed in the checkout, and nothing touches a service.

- `--crossing` prints where each way's line crosses itself through one turn, worked out from the drawings and the easing, and how far each way reaches in the mark's box.
- `--frames` opens the page in Chromium through the checks' Playwright (`make checks-deps`), or a copy named by `MEGA_SKETCH_PLAYWRIGHT`. It saves each way's row in both palettes and prints where the line Chromium drew crosses itself.
- `--search` prints how the rounder infinities' numbers were found: for each crossing angle, the roundest lobe of each kind that keeps the infinity 7 tall. It takes about 20 seconds.
- `--gecko` prints the same from a Firefox-family browser through geckodriver, as `checks/lib/working-mark-gecko.mjs` does, with `MEGA_CHECK_GECKODRIVER` and `MEGA_CHECK_GECKO_BINARY`. On `fortyfive` the driver is the binary inside the Firefox snap, `/snap/firefox/current/usr/lib/firefox/geckodriver`. The `/snap/bin` wrapper never says where it listens.

## Why it goes back and forth

The circle and the infinity are one ring seen at two angles. The ring is saddle-shaped, like the edge of a crisp, and turns about the mark's horizontal axis. At 0 degrees it is the circle, at 90 the infinity, at 180 the circle drawn the other way round, and at 270 the infinity drawn the other way round. That last shape is the infinity flipped top to bottom: the same shape, with its lobes' upper and lower arcs swapped in the path. Between quarters, the side whose arcs are passing through each other makes a small knot. That knot is where the line crosses itself. It comes in at one side, becomes the infinity's crossing at the centre and goes out at the other side.

The mark as first built used the infinity twice: circle, infinity, circle drawn the other way round, the same infinity, circle. In turns that is 0, 90, 180, 90, 0, so the second half replayed the first backwards. The crossing came in at the right and went out at the left, then came in at the left and went out at the right. That was the back and forth.

Making the fourth drawing the infinity drawn the other way round gives turns of 0, 90, 180, 270, 360. The crossing then goes the same way on every half turn. The quarters show the same shapes, with the same easing and five seconds, and the path still fits the box. Ordering the two infinities the other way round reverses its direction.

## 2026-12-11

Chromium from Playwright 1.65.0, and LibreWolf 162.0 headless, which reports itself to geckodriver as `firefox 162.0`. The ways are as the sketch names them:

- `first`, as first built.
- `onward`, right to left: the fourth drawing becomes the infinity drawn the other way round.
- `onward-ltr`, left to right: the two infinities in the other order.
- `roll`: left to right at an even speed, drawn from the turn every 7.5 degrees.
- `arc`: left to right and eased into each quarter. Between quarters it follows the turn rather than a straight blend of the two drawings.

Where the line crosses itself, by x from 1 at the left to 15 at the right, at each sixteenth of the turn, and `-` where it does not. Chromium's drawn paths and LibreWolf's are identical, and agree with the drawings:

```
first           -    - 11.1  8.5  8.0  7.5  4.9    -    -    -  4.9  7.5  8.0  8.5 11.1    -
onward          -    - 11.1  8.5  8.0  7.5  4.9    -    -    - 11.1  8.5  8.0  7.5  4.9    -
onward-ltr      -    -  4.9  7.5  8.0  8.5 11.1    -    -    -  4.9  7.5  8.0  8.5 11.1    -
roll            -  3.6  4.9  6.5  8.0  9.5 11.1 12.4    -  3.6  4.9  6.5  8.0  9.5 11.1 12.4
arc             -    -  4.9  7.2  8.0  8.8 11.1    -    -    -  4.9  7.2  8.0  8.8 11.1    -
```

How far each way reaches. With a stroke of 2 in the 16 by 14 box, the line has to stay within 1 to 15 across and 1 to 13 down, as `checks/rail.mjs` requires:

| Way | Across | Down |
| --- | --- | --- |
| `first`, `onward`, `onward-ltr` | 1 to 15 | 3 to 11 |
| `roll`, `arc` | 1 to 15 | 2.58 to 11.42 |

**What the eye says, at 11px and in the filmstrips.**

- `onward` and `onward-ltr` read as a ring rolling over. The knot always enters on one side and leaves on the other. Neither direction adds anything to the mark, so the choice is a matter of taste. Left to right matches the reading direction and a progress bar.
- `arc` keeps the ring fuller halfway through each quarter, a teardrop rather than a squashed oval. At 11px that is hard to see. It would turn the mark's four drawings into 48 computed ones.
- `roll` never rests. It loses the circle and the infinity as poses, which the card's "easing in and out of each shape" chose.

**Tried and left out of the sketch.**

- A gap running along the line, to show the direction at a glance, made the infinity unreadable at 11px.
- A different ring was tried: a saddle seen from the side and turning about its upright axis. It goes infinity, arch, infinity, cup, and is never a circle. At 11px the arch reads as a caret. Seen from a little above, so that it opens out, its crossing rocks back and forth as well.

## Rounding, 2026-12-11

Michael chose left to right and passed over the version that follows the turn. He then saw that the infinity "has what looks like a slightly sharper pair of corners, rather than being round". The corners were real. In the first infinity, each lobe's curve ran nearly straight from the centre, at a radius near 19. It turned hard at the outer shoulder, at a radius of 1.35 units, under a pixel at 11px and narrower than the stroke. It then ran nearly straight down to the tip. So each lobe ended square, with a corner above and below. He picked `ltr-eight-48`, and it is built.

A rounder infinity has to keep a 14 by 7 box and a crossing at the centre. It also needs the same number of curves as the circle, so the two can still turn into each other. There are two ways to do it:

- **Four curves,** one from the centre to each tip, as at first. Only the infinity's numbers change. With one curve to a tip, the lobe rounds only as the crossing steepens. At the first's 48°, the roundest has a tightest turn of only 1.47.
- **Eight curves,** two to each half lobe, from the centre to the lobe's top and then a quarter ellipse to the tip. This keeps the first's crossing angle and is the roundest. The circle stays the same circle, with each quarter cut in two.

`--search`, the roundest half lobe at each crossing angle, its tightest turn as a radius:

```
45°  four(45, 10.39, 1.00) turns at 1.27   eight(45, 4.0, 1.50, 2.30) at 2.60
48°  four(48, 8.19, 3.00) turns at 1.47   eight(48, 4.1, 1.50, 2.45) at 2.62
50°  four(50, 7.90, 3.05) turns at 1.62   eight(50, 4.1, 1.45, 2.45) at 2.69
55°  four(55, 7.20, 3.25) turns at 1.97   eight(55, 4.1, 1.15, 2.30) at 2.77
60°  four(60, 6.59, 3.50) turns at 2.31   eight(60, 4.2, 1.15, 2.55) at 2.90
```

The sketch's rounding section turns each drawing left to right:

| Way | Drawing | Tightest turn | Crossing through the turn |
| --- | --- | --- | --- |
| `ltr-first` | the first, `four(48.37, 3.613, 6.3)` | 1.35 | 4.9 → 11.1 |
| `ltr-four-55` | `four(55, 7.2, 3.25)` | 1.97 | 5.0 → 11.0 |
| `ltr-four-60` | `four(60, 6.63, 3.45)` | 2.31 | 5.2 → 10.8 |
| `ltr-eight-48` | `eight(48, 4.1, 1.5, 2.45)` | 2.63 | 5.5 → 10.5 |

Chromium and LibreWolf 162 draw the same crossings for all four. Each goes left to right on both half turns. All four stay within 1 to 15 across and 3 to 11 down.

**What the eye says.** All three rounder drawings lose the corners, and at 11px each reads as round. `four-60` is a classic infinity with teardrop holes. `eight-48` is the roundest, like a typeset ∞, two rings crossed. `four-55` sits between the first and `four-60`. The rounder lobes make the knot short-lived, so it enters a little later and leaves a little sooner.
