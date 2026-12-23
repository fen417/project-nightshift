// Independent horizontal cut: intersect dense (0.25m) samples of each actual curb/road end against
// the visible timing plane, not against the authored gate width. This also tests apron asymmetry.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = resolve(process.env.NS_QA_ROOT || '.'),
  mod = (n) => import(pathToFileURL(resolve(root, n + '.ts')).href)
const { Run, events, gateRadius } = await mod('shared/race'),
  { roads, offset, angle } = await mod('shared/roads'),
  { edge } = await mod('shared/curbs'),
  { roadCouldBeCloser } = await mod('shared/roadBounds'),
  { gateTransform } = await mod('src/rendering/raceStarts')
const stats = {},
  bad = [],
  unexpected = [],
  kindCounts = {},
  counts = {},
  max = (k, v) => (stats[k] = Math.max(stats[k] || 0, v))
function point(q, p) {
  return {
    s: (q.x - p.x) * Math.sin(p.yaw) + (q.z - p.z) * Math.cos(p.yaw),
    t: (q.x - p.x) * Math.cos(p.yaw) - (q.z - p.z) * Math.sin(p.yaw),
  }
}
function crossing(a, b) {
  if (a.s < 0 === b.s < 0 || a.s === b.s) return
  return a.t + (-a.s / (b.s - a.s)) * (b.t - a.t)
}
function margins(p) {
  const r = roads[p.ri],
    a = r.nearest(p).s,
    lo = r.loop ? a - 64 : Math.max(0, a - 64),
    hi = r.loop ? a + 64 : Math.min(r.length, a + 64),
    res = []
  const strip = (q) =>
    [-1, 1].map((side) =>
      point(r.at(q, edge(p.ri, r.loop ? ((q % r.length) + r.length) % r.length : q, side)), p),
    )
  let q = lo,
    pair = strip(q)
  while (q < hi - 1e-7) {
    const nextQ = Math.min(q + 0.25, hi),
      next = strip(nextQ)
    for (let j = 0; j < 2; j++) {
      const t = crossing(pair[j], next[j])
      if (t !== undefined) res.push(t)
    }
    pair = next
    q = nextQ
  }
  if (!r.loop)
    for (const end of [0, r.length])
      if (Math.abs(end - a) < 63.999) {
        const [x, y] = strip(end),
          t = crossing(x, y)
        if (t !== undefined) res.push(t)
      }
  res.sort((a, b) => a - b)
  const left = res.filter((x) => x <= 0).at(-1),
    right = res.find((x) => x >= 0)
  return left !== undefined && right !== undefined ? { left, right } : null
}
function create(e, idx, alt = false) {
  const u = new Run(e, alt)
  u.alternate = alt
  u.gate = idx
  u.last = idx ? u.gates[idx - 1] : 0
  u.progress = u.last
  return u
}
function passed(e, i, alt, p, t, which = 'right') {
  const run = create(e, i, alt),
    positive = !['wrong', 'offBack'].includes(which)
  const speed = 48,
    mock = (ahead, side, dir) => ({
      ...offset(p, side, ahead),
      yaw: p.yaw + (dir || 0),
      speed,
      lateral: 0,
      impact: 0,
    })
  const pair =
    which === 'nomotion'
      ? [mock(1, t), mock(1, t)]
      : which === 'side'
        ? [mock(-0.055, t - 0.6, 1.48), mock(0.055, t + 0.6, 1.48)]
        : positive
          ? [mock(-0.6, t), mock(0.6, t)]
          : [mock(0.6, t, Math.PI), mock(-0.6, t, Math.PI)]
  for (const c of pair) run.tick(c, 0.025)
  return { pass: run.gate > i, closure: !!run.drag?.failure }
}
for (let ei = 0; ei < events.length; ei++) {
  const e = events[ei],
    alts = e.fork ? [false, true] : [false]
  kindCounts[e.kind] ??= { valid: 0, accepted: 0, marks: 0 }
  for (const alt of alts) {
    const base = new Run(e, alt)
    base.alternate = alt
    for (let i = 0; i < base.gates.length; i++) {
      const at = base.gates[i]
      if (alt) {
        // Count alternate-only portions rather than duplicate the unmodified main route.
        const normal = new Run(e),
          n = normal.checkpoint(at),
          a = base.checkpoint(at)
        if (Math.hypot(n.x - a.x, n.z - a.z) < 0.15) continue
      }
      const p = base.checkpoint(at),
        m = gateTransform(p).m,
        left = point({ x: m[12] - m[0] * gateRadius, z: m[14] - m[2] * gateRadius }, p).t,
        right = point({ x: m[12] + m[0] * gateRadius, z: m[14] + m[2] * gateRadius }, p).t,
        actual = margins(p)
      const key = [ei, i, alt ? 'alternate' : 'main', e.kind]
      kindCounts[e.kind].marks++
      stats.planes = (stats.planes || 0) + 1
      if (!actual) {
        bad.push([...key, 'no contiguous independent road cut'])
        continue
      }
      max('meshVsRoad', Math.max(Math.abs(actual.left - left), Math.abs(actual.right - right)))
      if (Math.max(Math.abs(actual.left - left), Math.abs(actual.right - right)) > 0.23)
        bad.push([...key, 'meshVsRoad', left, right, actual.left, actual.right])
      const check = (label, t, yes, rule = 'right') => {
        const z = passed(e, i, alt, p, t, rule)
        if (z.closure) {
          stats.closure = (stats.closure || 0) + 1
          return
        }
        counts[label] ??= { tested: 0, yes: 0, failed: 0 }
        counts[label].tested++
        counts[label].yes += Number(z.pass)
        if (label === 'actual') {
          kindCounts[e.kind].valid++
          kindCounts[e.kind].accepted += Number(z.pass)
        }
        if (z.pass !== yes) {
          counts[label].failed++
          if (unexpected.length < 4500) unexpected.push([...key, label, +t.toFixed(2), z.pass, p.ri])
        }
      }
      for (const sign of [-1, 1]) {
        const b = sign < 0 ? actual.left : actual.right,
          m = sign < 0 ? left : right
        check('actual', b - sign * 0.18, true)
        check('drawnInside', m - sign * 0.12, true)
        check('offroad', b + sign * 0.5, false)
        check('drawnOutside', m + sign * 0.13, false)
      }
      check('wrong', 0, false, 'wrong')
      check('nowhere', 0, false, 'nomotion')
      check('transverse', 0, false, 'side')
      if (!alt) {
        // Nearby parallel road negative controls: actually walk the different road across this timing plane.
        // A screening station is required on each side of the plane, separate from the gate's own ribbon.
        for (let ri = 0; ri < roads.length; ri++) {
          if (ri === p.ri || !roadCouldBeCloser(ri, p, 90)) continue
          const road = roads[ri],
            near = road.nearest(p),
            center = road.at(near.s)
          if (
            near.d > 90 ||
            near.d < roads[ri].halfWidth + roads[p.ri].halfWidth ||
            Math.abs(Math.cos(center.yaw - p.yaw)) < 0.76
          )
            continue
          const v = point(center, p),
            delta = angle(center.yaw - p.yaw),
            t = v.t - v.s * Math.tan(delta)
          const pointOnPlane = offset(p, t)
          if (road.nearest(pointOnPlane).d > road.halfWidth * 0.6) continue
          if (t < actual.left - 2 || t > actual.right + 2) check('parallel', t, false)
        }
      }
    }
  }
}
const result = {
  stats,
  kindCounts,
  counts,
  mismatchedPhysicalCuts: bad.length,
  firstCuts: bad.slice(0, 14),
  firstUnexpected: unexpected.slice(0, 35),
  unexpected,
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(result))
console.log(
  JSON.stringify({
    ...result,
    unexpected: undefined,
    firstCuts: bad.slice(0, 4),
    firstUnexpected: unexpected.slice(0, 7),
  }),
)
if (process.argv.includes('--verify')) {
  assert.ok(Object.keys(kindCounts).length === 10 && stats.planes > 1000)
  assert.ok(bad.length === 0, JSON.stringify(bad.slice(0, 4)))
  for (const [k, v] of Object.entries(counts)) assert.equal(v.failed, 0, k + ': ' + v.failed)
}
