import test from 'node:test'
import assert from 'node:assert/strict'
import { events, Run, gateRadius } from '../shared/race'
import { angle, offset, type Pose } from '../shared/roads'
import { raceBearing } from '../src/ui/raceBearing'
import type { Car } from '../shared/physics'

const deg = (a: number) => (Math.abs(angle(a)) * 180) / Math.PI
const drive = (p: Pose, speed = 28) => ({ ...p, speed, lateral: 0, impact: 0 }) as Car
const markerAngle = (r: Run, c: Pose) => {
  const p = r.checkpoint()
  return angle(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw)
}
const setGate = (r: Run, i: number) => {
  r.gate = i
  r.last = r.gates[i - 1] ?? 0
  r.progress = r.last
  r.done = r.failed = false
}

test('all race timing planes, both fork routes, both laps: only a required missed line can point back', () => {
  let count = 0,
    oldBackward = 0,
    newBackward = 0,
    maxNew = 0,
    maxStep = 0,
    maxPhase = 0
  for (const e of events) {
    if (e.kind === 'drag') continue // drag has its separate gear HUD
    for (const alt of e.fork ? [false, true] : [false]) {
      const r = new Run(e, true)
      r.alternate = alt
      for (let i = 0; i < r.gates.length; i++) {
        setGate(r, i)
        const at = e.start + r.next,
          gate = r.checkpoint()
        // Keep the original, feasible wheel curves here. Offsetting a tight
        // hairpin by more than its inner radius reverses a synthetic trace.
        // Edge-to-edge physical lines are exercised separately with true sweeps.
        for (const lane of [
          0,
          -Math.min(-gate.left, gateRadius) * 0.72,
          Math.min(gate.right, gateRadius) * 0.72,
        ]) {
          setGate(r, i)
          r.progress = r.next - 3
          const auth = r.route.at(at - 3, lane)
          let previous: number | undefined
          for (const d of [-4, -2, -0.1, 0, 0.1, 1, 3]) {
            const c = drive(r.route.at(at + d, lane))
            // On an open finisher route extrapolate the physical vehicle pose
            // beyond the endpoint; Road.at intentionally clamps its station.
            if (!r.route.loop && at + d > r.route.length)
              Object.assign(c, offset(c, 0, at + d - r.route.length))
            const a = raceBearing(r, c, auth)!
            assert.ok(!a.recover, e.title + ' ' + i + '/' + d + ' unexpectedly recovering')
            if (deg(markerAngle(r, c)) > 105) oldBackward++
            if (deg(a.bearing) > 105) newBackward++
            maxNew = Math.max(maxNew, deg(a.bearing))
            if (previous !== undefined) maxStep = Math.max(maxStep, deg(a.bearing - previous))
            previous = a.bearing
            count++
          }
          if (i + 1 < r.gates.length) {
            const c = drive(r.route.at(at + 3, lane))
            const oldNav = raceBearing(r, c, auth)!,
              old = oldNav.bearing
            setGate(r, i + 1)
            r.progress = r.last + 3
            const confirmed = raceBearing(r, c)!.bearing
            maxPhase = Math.max(maxPhase, deg(confirmed - old))
          }
        }
      }
    }
  }
  console.log(JSON.stringify({ count, oldBackward, newBackward, maxNew, maxStep, maxPhase }))
  assert.ok(count > 10000)
  assert.ok(oldBackward > 1000)
  assert.equal(newBackward, 0)
  assert.ok(maxNew < 60, 'no false reverse')
  assert.ok(maxStep < 36, 'no nearby flip')
  assert.ok(maxPhase < 12, 'authoritative gate increment should not change course guidance')
})
test('actual Run.tick timing, offset lane at the plane, reverse heading, and reset', () => {
  const r = new Run(events[0], true),
    at = r.event.start + r.next
  const near = drive(r.route.at(at - 0.16, 3.5)),
    past = drive(r.route.at(at + 0.17, 3.5))
  r.tick(near, 0.01)
  const before = raceBearing(r, near)!
  r.tick(past, 0.01)
  assert.equal(r.gate, 1)
  const after = raceBearing(r, past)!
  assert.ok(deg(before.bearing - after.bearing) < 12)
  assert.ok(deg(after.bearing) < 45)
  assert.ok(deg(raceBearing(r, { ...past, yaw: past.yaw + Math.PI })!.bearing) > 135)
  r.recover()
  assert.ok(deg(raceBearing(r, drive(r.respawn))!.bearing) < 45)
})
test('miss outside the actual clear width, stale gate acknowledgement, then accepted finish', () => {
  const r = new Run(events[0], true),
    at = r.event.start + r.next,
    gate = r.checkpoint()
  for (const side of [-1, 1]) {
    const lane = side < 0 ? gate.left - 2 : gate.right + 2
    const a = drive(r.route.at(at - 1, lane)),
      b = drive(r.route.at(at + 2, lane))
    r.tick(a, 0.01)
    r.tick(b, 0.01)
    assert.equal(r.gate, 0)
    assert.ok(raceBearing(r, b)!.recover)
    assert.ok(raceBearing(r, b, a)!.recover, 'stale snapshot outside the opening must not invent a pass')
    assert.ok(deg(raceBearing(r, b, a)!.bearing) > 110)
  }
  const good = r.route.at(at - 2, 2),
    past = drive(r.route.at(at + 2, 2))
  assert.ok(!raceBearing(r, past, good)!.recover)
  assert.ok(deg(raceBearing(r, past, good)!.bearing) < 30)
  assert.ok(raceBearing(r, past, { ...past })!.recover, 'authority already past gate without accepting')
  r.done = true
  assert.equal(raceBearing(r, past), undefined)
})
test('forward motion through every actual centre plane advances Run.tick, including both lap seams and the finish', () => {
  let crossings = 0,
    finishes = 0
  for (const e of events) {
    if (e.kind === 'drag') continue
    for (const alt of e.fork ? [false, true] : [false]) {
      const r = new Run(e, true)
      r.alternate = alt
      for (let i = 0; i < r.gates.length; i++) {
        setGate(r, i)
        const line = r.checkpoint(),
          from = drive(offset(line, 0, -0.21)),
          to = drive(offset(line, 0, 0.21))
        r.tick(from, 0.01)
        const nav = raceBearing(r, from)!
        r.tick(to, 0.01)
        assert.equal(r.gate, i + 1, e.title + ' ' + i)
        const after = raceBearing(r, to)
        if (i === r.gates.length - 1) {
          assert.equal(after, undefined)
          finishes++
        } else {
          assert.ok(after && !after.recover)
          assert.ok(deg(after.bearing - nav.bearing) < 35, e.title + ' ' + i)
        }
        crossings++
      }
    }
  }
  console.log('Physical timing planes sampled:', crossings, 'route finishes:', finishes)
})
