// shape (2026-11-30): what a reply looks like, with none of its figures.
//
// the usage probes report what a harness sends about context and plan limits
// for an operator's own login, and its figures (utilization, token counts,
// cost, plan, account) must not reach a summary, a report or a committed
// file. shape keeps every key and replaces each value with its type. an array
// becomes one element: the union of its elements' shapes, with how many there
// were.
//
// a few values name a thing rather than measure it, such as which limit a
// window is or what kind a category is. they are kept when their key is in
// NAMED and the value is a short lowercase word, so an id, a uuid, a model
// name, a label or a time never passes.
export const NAMED = new Set(['type', 'subtype', 'method', 'rateLimitType', 'limitId', 'kind', 'id', 'group'])
const word = /^[a-z][a-z_\-\/]{0,39}$/

export function shape(v, key) {
  if (v === null) return 'null'
  if (Array.isArray(v)) {
    if (v.length === 0) return ['empty']
    return [merge(v.map((x) => shape(x))), `x${v.length}`]
  }
  if (typeof v === 'object') {
    const out = {}
    for (const [k, x] of Object.entries(v)) out[k] = shape(x, k)
    return out
  }
  if (typeof v === 'string' && NAMED.has(key) && word.test(v)) return `"${v}"`
  return typeof v
}

// merge is the union of several shapes: an object's keys from all of them,
// and a leaf's types joined with |.
function merge(shapes) {
  if (shapes.every((s) => s && typeof s === 'object' && !Array.isArray(s))) {
    const out = {}
    for (const s of shapes) for (const [k, x] of Object.entries(s)) out[k] = k in out ? merge([out[k], x]) : x
    return out
  }
  if (shapes.every((s) => Array.isArray(s))) return shapes[0]
  return [...new Set(shapes.map((s) => (typeof s === 'string' ? s : JSON.stringify(s))).flatMap((s) => s.split('|')))].sort().join('|')
}

// windows names the limits in a set of keys whose values are null or absent:
// which windows an answer has room for, and which it filled.
export function windows(obj) {
  if (!obj || typeof obj !== 'object') return null
  const out = {}
  for (const [k, x] of Object.entries(obj)) out[k] = x === null ? 'null' : Array.isArray(x) ? `array x${x.length}` : typeof x
  return out
}
