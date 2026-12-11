#!/usr/bin/env node
// writes a sketch page of the working mark's motion, the infinity as first
// built, in 6ad668c, beside ways of making it go on in one direction and
// rounder drawings of it, for an eye to judge in a browser. the mark as built
// since 2026-12-11 is ltr-eight-48.
//
//   node probes/working-mark/sketch.mjs OUT [--crossing] [--frames] [--gecko] [--search] [--paths]
//
// --crossing prints where each way's line crosses itself through one turn,
// which is the direction the motion goes, and how far each way reaches.
// --frames opens the page in Chromium, saves each way's row in both
// palettes, and prints where the line Chromium drew crosses itself.
// --gecko prints the same from a Firefox-family browser.
// --search prints how the rounder infinities' numbers were found.
// --paths prints the drawings the mark is built from.
//
// every way is the browser's own <animate> on one path's d, as the mark is
// built, so what the page shows is what the mark would do.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const out = resolve(process.argv[2] ?? '.')
const frames = process.argv.includes('--frames')
mkdirSync(out, { recursive: true })

// the mark's first two drawings, from 6ad668c, as their thirteen points: the start
// and four cubic curves of three points each. the circle starts at its top;
// the infinity at its crossing, and its first curve is the left lobe's upper
// arc.
const circle = [[8, 3], [5.79, 3], [4, 4.79], [4, 7], [4, 9.21], [5.79, 11], [8, 11], [10.21, 11], [12, 9.21], [12, 7], [12, 4.79], [10.21, 3], [8, 3]]
const infinity = [[8, 7], [5.6, 4.3], [1, 0.7], [1, 7], [1, 13.3], [5.6, 9.7], [8, 7], [10.4, 4.3], [15, 0.7], [15, 7], [15, 13.3], [10.4, 9.7], [8, 7]]

const n = (v) => String(Math.round(v * 100) / 100)
const d = (pts) => `M ${n(pts[0][0])} ${n(pts[0][1])} ` + Array.from({ length: (pts.length - 1) / 3 }, (_, i) => 'C ' + pts.slice(1 + i * 3, 4 + i * 3).map(([x, y]) => `${n(x)} ${n(y)}`).join(' ')).join(' ') + ' Z'
const mirror = (pts) => pts.map(([x, y]) => [x, 14 - y])
const flip = (pts) => pts.map(([x, y]) => [16 - x, y])

// rounder infinities, for the corners at the outer ends of the first lobes:
// its curve from the centre runs nearly straight, then turns at a radius of
// 1.37 at each outer shoulder, then runs nearly straight down the tip.
//
// four keeps one curve from the centre to each tip, leaving the centre at
// deg above level with a handle of a, and arriving at the tip upright with
// a handle of b. the first infinity is four(48.37, 3.613, 6.3). with one curve
// to a tip, the lobe only rounds as the crossing steepens: at 48 degrees the
// roundest has a tightest turn of 1.47, at 55 1.97, at 60 2.31, with its top
// kept at 3.5.
const four = (deg, a, b) => {
  const r = (deg * Math.PI) / 180
  const [hx, hy] = [a * Math.cos(r), a * Math.sin(r)]
  const left = [[8, 7], [8 - hx, 7 - hy], [1, 7 - b], [1, 7], [1, 7 + b], [8 - hx, 7 + hy], [8, 7]]
  return [...left, ...flip(left.slice(1))]
}
// eight takes two curves to each half lobe: from the centre to the lobe's
// top at xt, level there, with handles a and c, then a quarter ellipse to
// the tip. the circle it turns into is the same circle, each quarter cut in
// two. it keeps the first's crossing and is the roundest, with a tightest turn
// of 2.62 at 48 degrees.
const eight = (deg, xt, a, c) => {
  const r = (deg * Math.PI) / 180
  const [hx, hy] = [a * Math.cos(r), a * Math.sin(r)]
  const [dx, dy] = [0.5523 * (xt - 1), 0.5523 * 3.5]
  const left = [[8, 7], [8 - hx, 7 - hy], [xt + c, 3.5], [xt, 3.5], [xt - dx, 3.5], [1, 7 - dy], [1, 7], [1, 7 + dy], [xt - dx, 10.5], [xt, 10.5], [xt + c, 10.5], [8 - hx, 7 + hy], [8, 7]]
  return [...left, ...flip(left.slice(1))]
}
// halves cuts each curve in two at its middle, the same line in twice the
// curves.
const halves = (pts) => {
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
  const cut = [pts[0]]
  for (let i = 1; i < pts.length; i += 3) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]]
    const [a, b, c] = [mid(p0, p1), mid(p1, p2), mid(p2, p3)]
    const [e, f] = [mid(a, b), mid(b, c)]
    cut.push(a, e, mid(e, f), f, c, p3)
  }
  return cut
}
// sweep follows a line's curves and gives the smallest radius it turns at
// and the highest it reaches, the least y.
const sweep = (pts, steps = 400) => {
  let tightest = Infinity
  let top = Infinity
  for (let i = 1; i < pts.length; i += 3) {
    const [p0, p1, p2, p3] = [pts[i - 1], pts[i], pts[i + 1], pts[i + 2]]
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const m = 1 - t
      const v = [0, 1].map((j) => 3 * m * m * (p1[j] - p0[j]) + 6 * m * t * (p2[j] - p1[j]) + 3 * t * t * (p3[j] - p2[j]))
      const w = [0, 1].map((j) => 6 * m * (p2[j] - 2 * p1[j] + p0[j]) + 6 * t * (p3[j] - 2 * p2[j] + p1[j]))
      tightest = Math.min(tightest, Math.hypot(...v) ** 3 / Math.abs(v[0] * w[1] - v[1] * w[0]))
      top = Math.min(top, m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1])
    }
  }
  return { tightest, top }
}

// search finds, for each crossing angle, the roundest half lobe of each
// kind whose top stays at 3.5, so the infinity stays 7 tall: the largest
// tightest turn. it is how the numbers in four and eight were found.
const search = () => {
  console.log('the roundest half lobe at each crossing angle, its top at 3.5; tightest turn as a radius')
  for (const deg of [45, 48, 50, 55, 60]) {
    let best4
    for (let b = 1; b <= 6.5; b += 0.05) {
      let [lo, hi] = [0.1, 12]
      for (let k = 0; k < 40; k++) {
        const mid = (lo + hi) / 2
        if (sweep(four(deg, mid, b).slice(0, 4), 100).top > 3.5) lo = mid
        else hi = mid
      }
      const a = (lo + hi) / 2
      const { tightest: r, top } = sweep(four(deg, a, b).slice(0, 4), 100)
      if (Math.abs(top - 3.5) < 0.01 && (!best4 || r > best4.r)) best4 = { r, a, b }
    }
    let best8
    for (let xt = 3.5; xt <= 5.5; xt += 0.1) {
      for (let a = 0.5; a <= 4.5; a += 0.05) {
        for (let c = 0.3; c <= 3.5; c += 0.05) {
          const { tightest: r, top } = sweep(eight(deg, xt, a, c).slice(0, 7), 60)
          if (top >= 3.49 && (!best8 || r > best8.r)) best8 = { r, xt, a, c }
        }
      }
    }
    console.log(`${deg}°  four(${deg}, ${best4.a.toFixed(2)}, ${best4.b.toFixed(2)}) turns at ${best4.r.toFixed(2)}   eight(${deg}, ${best8.xt.toFixed(1)}, ${best8.a.toFixed(2)}, ${best8.c.toFixed(2)}) at ${best8.r.toFixed(2)}`)
  }
}

// tumble is the circle turned theta about the mark's horizontal axis, as if
// it were a saddle-shaped ring seen side on at 90 degrees: the circle's
// height goes with cos theta and the infinity's with sin theta, so 0 is the
// circle, 90 the infinity, 180 the circle drawn the other way round and 270
// the infinity drawn the other way round. the width widens from the
// circle's 8 to the infinity's 14 with sin squared, so it is the same at 90
// and 270. the four drawings in the mark as first built were 0, 90, 180 and 90
// again, which is why it goes back the way it came.
const tumble = (deg) => {
  // only for the first drawings.
  const t = (deg * Math.PI) / 180
  const c = Math.cos(t)
  const s = Math.sin(t)
  return circle.map(([cx, cy], i) => {
    const [ix, iy] = infinity[i]
    return [cx + (ix - cx) * s * s, 7 + (cy - 7) * c + (iy - 7) * s]
  })
}

// ease is the mark's cubic-bezier(0.42 0 0.58 1), for keyframes that ease
// in and out of each quarter while following the turn between them.
const ease = (x) => {
  const bx = (u) => 3 * (1 - u) * (1 - u) * u * 0.42 + 3 * (1 - u) * u * u * 0.58 + u * u * u
  let lo = 0
  let hi = 1
  for (let k = 0; k < 40; k++) {
    const mid = (lo + hi) / 2
    if (bx(mid) < x) lo = mid
    else hi = mid
  }
  const u = (lo + hi) / 2
  return 3 * u * u - 2 * u * u * u
}

const quarters = { keyTimes: '0;0.25;0.5;0.75;1', calcMode: 'spline', keySplines: Array(4).fill('0.42 0 0.58 1').join(';') }
const sampled = (count, at) => Array.from({ length: count + 1 }, (_, k) => at(k / count))

// rolling is the onward turn, left to right, for a pair of drawings.
const rolling = (ring, loop) => [ring, mirror(loop), mirror(ring), loop, ring].map(d)

const ways = [
  {
    group: 'direction',
    held: d(infinity),
    key: 'first',
    name: 'As first built',
    says: 'Circle, infinity, the circle drawn the other way round, the same infinity, circle: in turns of the ring, 0, 90, 180, 90 and 0 degrees. The crossing comes in at the right and goes out at the left, then comes back in at the left and goes out at the right. It rocks.',
    values: [circle, infinity, mirror(circle), infinity, circle].map(d),
    ...quarters,
  },
  {
    group: 'direction',
    held: d(infinity),
    key: 'onward',
    name: 'Onward, right to left',
    says: 'The fourth drawing becomes the infinity drawn the other way round, so the turns are 0, 90, 180, 270 and 360. The crossing always comes in at the right and goes out at the left. It rolls. Same shapes at the quarters, same easing: one drawing changes.',
    values: [circle, infinity, mirror(circle), mirror(infinity), circle].map(d),
    ...quarters,
  },
  {
    group: 'direction',
    held: d(infinity),
    key: 'onward-ltr',
    name: 'Onward, left to right',
    says: 'The same roll the other way: the infinity drawn the other way round comes first, so the crossing always comes in at the left and goes out at the right, the way a line is read.',
    values: [circle, mirror(infinity), mirror(circle), infinity, circle].map(d),
    ...quarters,
  },
  {
    group: 'direction',
    held: d(infinity),
    key: 'roll',
    name: 'Onward, steady',
    says: 'Left to right at an even speed, drawn from the turn itself every 7.5 degrees, so it never rests on a shape.',
    values: sampled(48, (f) => d(tumble(-360 * f))),
    calcMode: 'linear',
  },
  {
    group: 'direction',
    held: d(infinity),
    key: 'arc',
    name: 'Onward, eased on the turn',
    says: 'Left to right, eased into each quarter, but between the quarters it follows the turn rather than a straight blend of the two drawings, so the ring keeps its fullness as it goes over.',
    values: sampled(48, (f) => {
      const q = Math.min(3, Math.floor(f * 4))
      return d(tumble(-90 * (q + ease(f * 4 - q))))
    }),
    calcMode: 'linear',
  },
  {
    group: 'rounding',
    key: 'ltr-first',
    name: 'The first infinity',
    says: 'Left to right, with the first drawing, for comparison. Each lobe runs nearly straight from the centre, turns sharply at its outer shoulders, and has a flat end.',
    held: d(infinity),
    values: rolling(circle, infinity),
    ...quarters,
  },
  {
    group: 'rounding',
    key: 'ltr-four-55',
    name: 'Four curves, crossing at 55°',
    says: 'Still one curve from the centre to each tip, so only the infinity changes. The strands cross a little more steeply than the first\'s 48°.',
    held: d(four(55, 7.2, 3.25)),
    values: rolling(circle, four(55, 7.2, 3.25)),
    ...quarters,
  },
  {
    group: 'rounding',
    key: 'ltr-four-60',
    name: 'Four curves, crossing at 60°',
    says: 'The roundest that one curve to each tip allows with a crossing that still reads as an infinity, not two rings. Only the infinity changes.',
    held: d(four(60, 6.63, 3.45)),
    values: rolling(circle, four(60, 6.63, 3.45)),
    ...quarters,
  },
  {
    group: 'rounding',
    key: 'ltr-eight-48',
    name: 'Eight curves, crossing at 48°: built',
    says: 'The mark as built since 2026-12-11. The first\'s crossing angle with round lobes: two curves to each half lobe, a quarter ellipse at the outer end. The circle is the same circle, drawn as eight curves so the two can still turn into each other.',
    held: d(eight(48, 4.1, 1.5, 2.45)),
    values: rolling(halves(circle), eight(48, 4.1, 1.5, 2.45)),
    ...quarters,
  },
]

// where the path crosses itself at a moment of the turn, from 0 to 1, as the
// browser would draw it: the drawings either side blended by the eased or
// even fraction between them. each curve is cut into short chords, and a
// crossing is where two chords that do not touch meet. a circle has none;
// the infinity has one at its centre, 8.
const pad = Math.max(...ways.map((w) => w.key.length)) + 1
const numbers = (path) => path.match(/-?[0-9.]+/g).map(Number)
const points = (path) => numbers(path).flatMap((v, i, all) => (i % 2 ? [] : [[v, all[i + 1]]]))
const shapeAt = (way, f) => {
  const count = way.values.length - 1
  const at = Math.min(f * count, count - 1e-9)
  const k = Math.floor(at)
  const local = way.calcMode === 'spline' ? ease(at - k) : at - k
  const [a, b] = [numbers(way.values[k]), numbers(way.values[k + 1])]
  return a.map((v, i) => v + (b[i] - v) * local)
}
const polyline = (nums) => {
  const pts = []
  for (let i = 2; i + 5 < nums.length; i += 6) {
    const [x0, y0] = [nums[i - 2], nums[i - 1]]
    const [x1, y1, x2, y2, x3, y3] = nums.slice(i, i + 6)
    for (let k = pts.length ? 1 : 0; k <= 60; k++) {
      const u = k / 60
      const w = [(1 - u) ** 3, 3 * (1 - u) ** 2 * u, 3 * (1 - u) * u * u, u ** 3]
      pts.push([w[0] * x0 + w[1] * x1 + w[2] * x2 + w[3] * x3, w[0] * y0 + w[1] * y1 + w[2] * y2 + w[3] * y3])
    }
  }
  return pts
}
const crossings = (pts) => {
  const found = []
  const n = pts.length - 1
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue
      const [[ax, ay], [bx, by], [cx, cy], [dx, dy]] = [pts[i], pts[i + 1], pts[j], pts[j + 1]]
      const den = (bx - ax) * (dy - cy) - (by - ay) * (dx - cx)
      if (Math.abs(den) < 1e-12) continue
      const t = ((cx - ax) * (dy - cy) - (cy - ay) * (dx - cx)) / den
      const u = ((cx - ax) * (by - ay) - (cy - ay) * (bx - ax)) / den
      // a crossing on a sampled point, as at the infinity's centre, where
      // the path starts, can land a hair either side of a chord's end.
      if (t >= -0.01 && t <= 1.01 && u >= -0.01 && u <= 1.01) found.push(ax + t * (bx - ax))
    }
  }
  return found.filter((x, i) => found.findIndex((y) => Math.abs(x - y) < 0.05) === i)
}
const cell = (xs) => (xs.length ? xs.map((x) => x.toFixed(1)).join('/') : '-').padStart(4)
if (process.argv.includes('--search')) search()
// --paths prints the drawings the mark is built from, as AttentionMark.tsx
// has them: the circle and the round infinity of eight curves, Michael's
// pick of 2026-12-11, each with its flip top to bottom.
if (process.argv.includes('--paths')) {
  const [ring, loop] = [halves(circle), eight(48, 4.1, 1.5, 2.45)]
  console.log(`const circle = '${d(ring)}'`)
  console.log(`const reverseCircle = '${d(mirror(ring))}'`)
  console.log(`const infinity = '${d(loop)}'`)
  console.log(`const reverseInfinity = '${d(mirror(loop))}'`)
}
if (process.argv.includes('--crossing')) {
  const steps = 32
  console.log('where the path crosses itself, by x from 1 (left) to 15 (right), at each 32nd of the turn; - for none')
  for (const way of ways) {
    const row = Array.from({ length: steps }, (_, k) => cell(crossings(polyline(shapeAt(way, k / steps)))))
    console.log(`${way.key.padEnd(pad)} ${row.join(' ')}`)
  }
  // and how tightly each held infinity turns, and how far each way reaches through the turn: with a stroke of 2 in
  // the 16 by 14 box, the line has to keep within 1 to 15 across and 1 to
  // 13 down, as checks/rail.mjs holds the mark to.
  console.log('the tightest turn of each way\'s held infinity, as a radius in the mark\'s units')
  for (const way of ways) console.log(`${way.key.padEnd(pad)} ${sweep(points(way.held)).tightest.toFixed(2)}`)
  console.log('the reach of each way through the turn, at 256 moments')
  for (const way of ways) {
    const pts = Array.from({ length: 256 }, (_, k) => polyline(shapeAt(way, k / 256))).flat()
    const [xs, ys] = [pts.map(([x]) => x), pts.map(([, y]) => y)]
    console.log(`${way.key.padEnd(pad)} x ${Math.min(...xs).toFixed(2)} to ${Math.max(...xs).toFixed(2)}, y ${Math.min(...ys).toFixed(2)} to ${Math.max(...ys).toFixed(2)}`)
  }
}

const page = `<!doctype html>
<meta charset="utf-8">
<title>the working mark, onward</title>
<style>
:root { color-scheme: light dark; font-family: Georgia, serif; }
body { margin: 0; background: #888; }
.palette { padding: 16px 24px; }
.light { color-scheme: light; }
.dark { color-scheme: dark; }
.palette { --bg: light-dark(#faf9f7, #1b1c1e); --text: light-dark(#24231f, #e6e4de); --muted: light-dark(#615f58, #9b998f);
  --accent: light-dark(#1f5f8b, #7ab3d9); --error: light-dark(#a4372c, #e58a7f); --line: light-dark(#d1cec5, #38393d);
  background: var(--bg); color: var(--text); }
header { padding: 16px 24px; background: #faf9f7; color: #24231f; }
header p { max-width: 60em; }
.way { display: grid; grid-template-columns: 22em 120px 120px 1fr; gap: 20px; align-items: center; padding: 14px 0; border-top: 1px solid var(--line); }
.way h2 { font-size: 15px; margin: 0 0 4px; }
.way p { font-size: 13px; margin: 0; color: var(--muted); max-width: 22em; }
.big { width: 120px; height: 105px; color: var(--accent); }
.big figcaption { font-size: 10px; color: var(--muted); text-align: center; }
.palette h2.group { font-size: 17px; margin: 18px 0 6px; }
.rows { display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
.row { display: flex; align-items: center; gap: 6px; }
.mark { width: 11px; height: 11px; flex: none; display: inline-block; box-sizing: border-box; border-radius: 50%; }
.mark svg { display: block; width: 100%; height: 100%; color: var(--accent); }
.mark.bg svg { color: var(--muted); }
.unread { background: var(--accent); }
.error { border: 1.5px solid var(--error); }
.activity { font-family: ui-monospace, monospace; font-size: 12px; color: var(--muted); }
.activity .mark { width: 12px; height: 12px; }
.strip { display: flex; gap: 4px; margin-top: 8px; }
.strip figure { margin: 0; text-align: center; font-size: 10px; color: var(--muted); }
.strip svg { width: 40px; height: 35px; color: var(--accent); display: block; }
</style>
<header>
  <h1 style="font-size:20px">The working mark, onward</h1>
  <p>Each way is one path moved by the SVG's own &lt;animate&gt;, as the mark is built: large and moving, large and held as it is under reduced motion or on a stale page, then at the row's 11px beside an unread dot and an error ring, a background mark in grey, the activity line's 12px, and a filmstrip through one turn at each sixteenth. Every way has the same turn length.</p>
  <p>Direction: which way the crossing goes. Rounding: the infinity's own drawing, each turning left to right.</p>
  <label>Turn length <select id="dur">${[2.5, 3, 4, 5, 6, 8].map((s) => `<option${s === 5 ? ' selected' : ''}>${s}</option>`).join('')}</select> seconds</label>
</header>
<main id="main"></main>
<script>
const ways = ${JSON.stringify(ways)}
const dur = Number(new URLSearchParams(location.search).get('dur') || 5)
document.getElementById('dur').value = String(dur)
document.getElementById('dur').onchange = (e) => { location.search = '?dur=' + e.target.value }
const still = (way) => '<svg viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + way.held + '"/></svg>'
const groups = { direction: 'Direction', rounding: 'Rounding' }
const shape = (way, cls = '') => {
  const timing = way.calcMode === 'spline'
    ? 'calcMode="spline" keyTimes="' + way.keyTimes + '" keySplines="' + way.keySplines + '"'
    : 'calcMode="linear"'
  return '<svg class="' + cls + '" viewBox="0 0 16 14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="' + way.values[0] + '">'
    + '<animate attributeName="d" values="' + way.values.join(';') + '" dur="' + dur + 's" repeatCount="indefinite" ' + timing + '/>'
    + '</path></svg>'
}
const main = document.getElementById('main')
for (const scheme of ['light', 'dark']) {
  const section = document.createElement('section')
  section.className = 'palette ' + scheme
  for (const way of ways) {
    if (way === ways.find((w) => w.group === way.group)) {
      const heading = document.createElement('h2')
      heading.className = 'group'
      heading.textContent = groups[way.group]
      section.append(heading)
    }
    const div = document.createElement('div')
    div.className = 'way'
    div.dataset.way = way.key
    div.innerHTML = '<div><h2>' + way.name + '</h2><p>' + way.says + '</p></div>'
      + '<div class="big">' + shape(way) + '</div>'
      + '<figure class="big" style="margin:0">' + still(way) + '<figcaption>held</figcaption></figure>'
      + '<div><div class="rows">'
      + '<div class="row"><span class="mark">' + shape(way) + '</span> working conversation <span class="mark unread"></span> unread <span class="mark error"></span> error</div>'
      + '<div class="row"><span class="mark bg">' + shape(way) + '</span> background jobs only</div>'
      + '<div class="row activity"><span class="mark">' + shape(way) + '</span> Running Bash: make test</div>'
      + '</div><div class="strip">' + Array.from({ length: 16 }, (_, k) => '<figure data-at="' + (k / 16) + '">' + shape(way) + '<figcaption>' + (k / 16 * dur).toFixed(2) + '</figcaption></figure>').join('') + '</div></div>'
    section.append(div)
  }
  main.append(section)
}
for (const fig of document.querySelectorAll('.strip figure')) {
  const svg = fig.querySelector('svg')
  svg.pauseAnimations()
  svg.setCurrentTime(Number(fig.dataset.at) * dur)
}
// drawn reads each way's filmstrip back from the browser as points along
// the path it draws, for --frames and --gecko to find the crossing in.
window.drawn = () => [...document.querySelectorAll('.light .way')].map((way) => ({
  key: way.dataset.way,
  frames: [...way.querySelectorAll('.strip path')].map((path) => {
    const length = path.getTotalLength()
    return Array.from({ length: 401 }, (_, i) => {
      const p = path.getPointAtLength((length * i) / 400)
      return [p.x, p.y]
    })
  }),
}))
</script>
`
const sketch = join(out, 'sketch.html')
writeFileSync(sketch, page)
console.log(sketch)

// table prints where the line a browser drew crosses itself in each frame of
// each way's filmstrip.
const table = (browser, drawn) => {
  console.log(`${browser}: where the drawn path crosses itself at each 16th of the turn`)
  for (const { key, frames } of drawn) {
    console.log(`${key.padEnd(pad)} ${frames.map((pts) => cell(crossings(pts))).join(' ')}`)
  }
}

if (frames) {
  // the checks' pinned playwright (make checks-deps), or one installed
  // elsewhere and named by MEGA_SKETCH_PLAYWRIGHT.
  const from = process.env.MEGA_SKETCH_PLAYWRIGHT ? join(resolve(process.env.MEGA_SKETCH_PLAYWRIGHT), 'package.json') : new URL('../../checks/package.json', import.meta.url)
  const require = createRequire(from)
  const { chromium } = require('playwright')
  const browser = await chromium.launch()
  for (const scheme of ['light', 'dark']) {
    const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 900 } })
    await page.goto(`file://${sketch}`)
    await page.waitForTimeout(200)
    if (scheme === 'light') table('Chromium', await page.evaluate(() => window.drawn()))
    for (const way of ways) {
      const row = page.locator(`.${scheme} .way[data-way="${way.key}"]`)
      const file = join(out, `${way.key}-${scheme}.png`)
      await row.screenshot({ path: file })
      console.log(file)
    }
    await page.close()
  }
  await browser.close()
}

// --gecko reads the filmstrips back from a Firefox-family browser through
// geckodriver, as checks/lib/working-mark-gecko.mjs does: the driver named
// by MEGA_CHECK_GECKODRIVER (or geckodriver on the PATH) and the browser by
// MEGA_CHECK_GECKO_BINARY, headless, in a profile under OUT.
if (process.argv.includes('--gecko')) {
  const { spawn } = await import('node:child_process')
  const { once } = await import('node:events')
  const home = join(out, 'gecko')
  mkdirSync(home, { recursive: true })
  const driver = spawn(process.env.MEGA_CHECK_GECKODRIVER || 'geckodriver', ['--port', '0', '--profile-root', home], {
    env: { ...process.env, HOME: home, TMPDIR: home },
    stdio: ['ignore', 'pipe', 'ignore'],
  })
  const exited = once(driver, 'exit')
  const address = await new Promise((done, fail) => {
    const late = setTimeout(() => fail(new Error('geckodriver did not say where it listens in 20s; the snap wrapper does not, the binary inside the Firefox snap does')), 20000)
    driver.stdout.on('data', (chunk) => {
      const found = /Listening on (127\.0\.0\.1:\d+)/.exec(chunk.toString())?.[1]
      if (found) {
        clearTimeout(late)
        done(found)
      }
    })
  }).catch((err) => {
    driver.kill()
    throw err
  })
  const request = async (method, path, body) => {
    const response = await fetch(`http://${address}${path}`, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) })
    const { value } = await response.json()
    if (!response.ok) throw new Error(value.message)
    return value
  }
  const firefox = { args: ['-headless'] }
  if (process.env.MEGA_CHECK_GECKO_BINARY) firefox.binary = process.env.MEGA_CHECK_GECKO_BINARY
  let session
  try {
    const { sessionId, capabilities } = await request('POST', '/session', { capabilities: { alwaysMatch: { browserName: 'firefox', 'moz:firefoxOptions': firefox } } })
    session = `/session/${sessionId}`
    await request('POST', `${session}/url`, { url: `file://${sketch}` })
    table(`${capabilities.browserName} ${capabilities.browserVersion}`, await request('POST', `${session}/execute/sync`, { script: 'return window.drawn()', args: [] }))
  } finally {
    if (session) await request('DELETE', session).catch(() => {})
    driver.kill()
    await exited
  }
}
