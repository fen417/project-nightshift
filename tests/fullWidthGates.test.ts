import assert from 'node:assert/strict'
import test from 'node:test'
import { events, Run, type CourseGate, type Event } from '../shared/race'
import { crownEvents } from '../shared/streetKings'
import { venues } from '../shared/network'
import { offset, roads, type Pose } from '../shared/roads'
import type { Car } from '../shared/physics'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { gateRadius } from '../shared/race'
import { gateTransform } from '../src/rendering/raceStarts'

const driver = (p: Pose, speed = 48) => ({ ...p, speed, lateral: 0, impact: 0 }) as Car
function stage(r: Run, k: number, alt: boolean) {
  r.gate = k
  r.last = r.gates[k - 1] ?? 0
  r.progress = r.last
  r.alternate = alt
  r.limit = 1e7
  // The event's literal drag obstacles still apply. This suite isolates timing
  // from hitting a deliberate scripted obstacle, exhaustively across all lanes.
  if (r.drag) r.drag.recover(r.event.length + 100, 50)
}
function cross(
  e: Event,
  local: boolean,
  alt: boolean,
  k: number,
  g: CourseGate,
  side: number,
  reverse = false,
  dt = 0.025,
  span = 0.6,
) {
  const r = new Run(e, local)
  stage(r, k, alt)
  const from = offset(g, side, reverse ? span : -span),
    to = offset(g, side, reverse ? -span : span)
  if (reverse) {
    from.yaw += Math.PI
    to.yaw += Math.PI
  }
  r.tick(driver(from), dt)
  r.tick(driver(to), dt)
  return r.gate === k + 1
}
test('all authored local/network/duel/alternate timing and finish lines admit both edge lanes but neither verge nor reverse entry', (t) => {
  const rounds: { e: Event; local: boolean; alt: boolean }[] = []
  for (const e of [...events, ...crownEvents]) {
    rounds.push({ e, local: true, alt: false })
    if (e.fork) rounds.push({ e, local: true, alt: true })
  }
  for (const id of venues) rounds.push({ e: events[id], local: false, alt: false })
  let cases = 0,
    max = 0,
    min = Infinity,
    bays = 0
  for (const { e, local, alt } of rounds) {
    const r = new Run(e, local)
    r.alternate = alt
    for (const [k, at] of r.gates.entries()) {
      const g = r.checkpoint(at),
        hint = e.title + '/' + k + '/' + alt
      assert.ok(g.left < 0 && g.right > 0, hint)
      min = Math.min(min, g.right - g.left)
      max = Math.max(max, g.right - g.left)
      if (Math.abs(g.left + g.right) > 1) bays++
      const mat = gateTransform(g)
      for (const sign of [-1, 1]) {
        const edge = sign < 0 ? g.left : g.right
        const hand = offset(g, edge)
        const post = Vector3.TransformCoordinates(new Vector3(sign * gateRadius, 0, 0), mat)
        assert.ok(Math.hypot(post.x - hand.x, post.z - hand.z) < 0.001, hint)
        assert.ok(cross(e, local, alt, k, g, edge - sign * 0.1), hint + ' inside ' + sign)
        assert.ok(!cross(e, local, alt, k, g, edge + sign * 0.1), hint + ' outside ' + sign)
      }
      assert.ok(!cross(e, local, alt, k, g, 0, true), hint + ' reverse')
      cases++
    }
  }
  assert.ok(min > 13 && max > 30 && bays > 20)
  t.diagnostic(
    cases +
      ' gates counted across ' +
      rounds.length +
      ' course/mode combinations, ' +
      cases * 2 +
      ' valid lane-edge passes; ' +
      min.toFixed(1) +
      '–' +
      max.toFixed(1) +
      ' m',
  )
})
test('swept line accepts fast diagonal approaches, rejects fresh/recovery teleports and cross traffic', () => {
  const e = events[0],
    r = new Run(e),
    g = r.checkpoint(),
    lane = g.left + 2
  assert.ok(lane < -roads[g.ri].halfWidth)
  // 86 m/s through the wide service-bay side; end sample >6m beyond line.
  let a = offset(g, lane - 0.6, -7),
    b = offset(g, lane + 0.6, 8)
  r.tick(driver(a, 86), 0.175)
  r.tick(driver(b, 86), 0.175)
  assert.equal(r.gate, 1)
  for (const jump of [0, 0.15, 13]) {
    const q = new Run(e)
    q.tick(driver(offset(g, 0, jump)), 0.01)
    assert.equal(q.gate, 0)
    q.tick(driver(offset(g, 0, -45)), 0.01)
    q.tick(driver(offset(g, 0, 44)), 0.01)
    assert.equal(q.gate, 0)
    q.recover()
    q.tick(driver(offset(g, 0, 0.2)), 0.01)
    assert.equal(q.gate, 0)
  }
  const side = new Run(e)
  a = offset(g, -4, -0.05)
  b = offset(g, 4, 0.05)
  a.yaw += 1.55
  b.yaw += 1.55
  side.tick(driver(a), 0.12)
  side.tick(driver(b), 0.12)
  assert.equal(side.gate, 0)
})
