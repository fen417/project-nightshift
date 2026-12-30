import assert from 'node:assert/strict'
import { events, firstNorthEvent, Run, type Event } from '../shared/race'
import { raceBearing } from '../src/ui/raceBearing'
import { ring, offset, angle } from '../shared/roads'
import { measureGate } from '../shared/raceGates'
import { onlineEvent } from '../shared/onlineCourses'
import { crownEvents } from '../shared/streetKings'
import { duelLeg } from '../shared/duel'
import type { Car } from '../shared/physics'

// Trace actual route geometry, including both physical roads sharing a fork's
// timing scale. This isolates timing from driving skill and the drag convoy.
let count = 0
function trace(e: Event, online: boolean, lane: number, bypass: boolean) {
  const r = new Run(e.kind === 'drag' ? { ...e, closures: [] } : e, !online, online)
  const road = bypass ? e.fork!.bypass : (e.route ?? ring)
  const tag = [e.title, online ? 'online' : 'local', lane, bypass ? 'fork' : 'main'].join(' ')
  const car = { speed: 65, lateral: 0, impact: 0 } as Car
  const increment = 1.19
  for (let s = 0; s < e.length + 5 && !r.done; s += increment) {
    Object.assign(car, road.at(e.start + s, lane))
    if (e.kind !== 'checkpoint') assert(!r.intermediate)
    r.tick(car, increment / car.speed)
    if (s - r.progress > 100)
      throw Error(tag + ' lost route at ' + s.toFixed(1) + ', progress ' + r.progress + ', next ' + r.next)
  }
  assert(r.done && r.gate === r.gates.length, tag + ' did not cross the finish, progress ' + r.progress)
  assert.equal(r.splits.length, r.gates.length, tag)
  assert.equal(r.alternate, bypass, tag)
  assert.equal(r.failed, e.kind === 'drift' && !online, tag) // Solo target only; online classifies all drift scores.
  if (e.kind === 'circuit' || e.kind === 'duel') assert.equal(r.laps.length, e.laps ?? 1, tag)
  if (e.kind === 'trap') assert.equal(r.traps.length, r.gates.length, tag)
  if (e.kind === 'checkpoint')
    assert.equal(r.limit, Math.round((e.target + (r.gates.length - 1) * 3.35) * 100) / 100, tag)
  count++
}

for (const lane of [0, -3, 3]) {
  for (const [i, e] of events.entries()) {
    trace(e, false, lane, false)
    if (e.fork) trace(e, false, lane, true)
    const online = onlineEvent(i)
    trace(e.kind === 'duel' ? duelLeg(online) : online, true, lane, false)
  }
  for (const event of crownEvents) trace(event, false, lane, false)
}
// Crossing probes just before the final line complement the full-route
// traces above. They approach the same plane that the visible gantry uses.
let sidewalks = 0
for (const [id, raw] of events.entries()) for (const online of [false, true]) {
  const net = onlineEvent(id)
  const e = online ? (net.kind === 'duel' ? duelLeg(net) : net) : raw
  const probe = new Run(e, !online, online)
  const g = probe.checkpoint(e.length), narrow = measureGate(probe.route, e.start, e.length)
  // Asking for the normal line AFTER the finish also exercises the cache key.
  for (const direction of [-1, 1]) {
    const outer = direction < 0 ? g.left : g.right, kerb = direction < 0 ? narrow.left : narrow.right
    if (direction * (outer - kerb) < 0.2) continue
    for (const pass of ['inside', 'outside', 'reverse']) {
      const side = pass === 'outside' ? outer + direction * 0.3 : outer - direction * 0.08
      const r = new Run(e.kind === 'drag' ? { ...e, closures: [] } : e, !online, online)
      r.gate = r.gates.length - 1
      r.last = r.gates[r.gate - 1] ?? 0
      r.progress = e.length - 4
      const path = [-1.2, -0.2, 0.8, 1.8]
      if (pass === 'reverse') path.reverse()
      for (const along of path) {
        const car = { ...offset(g, side, along), yaw: g.yaw + (pass === 'reverse' ? Math.PI : 0),
          speed: 35, lateral: 0, impact: 0 } as Car
        r.tick(car, 1/35)
      }
      assert.equal(r.gate === r.gates.length, pass === 'inside', [e.title, online, direction, side, pass].join(' '))
    }
    sidewalks++
  }
}
assert(sidewalks > 150, 'missing comparisons between asphalt and sidewalk edges')
console.log(sidewalks, 'road/sidewalk sides tested at local and online finishes')
const drive = (run: Run, at: number, side: number, reverse = false) => {
  const p = offset(run.route.at(run.event.start + at), side)
  const car = { ...p, yaw: angle(p.yaw + (reverse ? Math.PI : 0)), speed: 35, lateral: 0, impact: 0 } as Car
  run.tick(car, 0.03)
  return car
}
const forest = events.filter(e => e.north)
assert.equal(new Set(forest.map(e => e.kind)).size, 10)
assert.equal(events.indexOf(forest[0]), firstNorthEvent)
// A long excursion onto the driveable shoulder used to freeze progress at
// a hidden sector. Test a city boulevard, a mountain sprint and speed traps.
for (const [id, width] of [[0, 13], [firstNorthEvent, 8.65], [firstNorthEvent + 7, 7.86]]) {
  const run = new Run(events[id], true)
  for (let s = 0; s <= 400; s++) {
    const side = width * Math.max(0, Math.min(1, (s - 45) / 30, (265 - s) / 30))
    const car = drive(run, s, side)
    const nav = raceBearing(run, car)
    assert(nav && !nav.recover && Math.abs(nav.bearing) < 1.84, run.event.title + ' false U-turn at ' + s)
    assert(!run.intermediate && !run.alternate)
  }
  assert(run.progress >= 398 && run.recoveryStation >= 390, run.event.title + ' stalled on shoulder')
  const reset = run.recoveryStation
  run.recover()
  assert.equal(run.progress, reset)
  for (let s = reset; s <= run.event.length + 2 && !run.done; s++) drive(run, s, 0)
  assert(run.done && !run.failed, run.event.title + ' missed finish after recovery')
  assert.equal(run.splits.length, run.gates.length)
  if (run.event.kind === 'trap') assert.equal(run.traps.length, run.gates.length)
}
const garden = new Run(events[9], true)
for (let s = 0; s <= 1020; s++) {
  const lane = -16 * Math.max(0, Math.min(1, (s - 760) / 20, (845 - s) / 20))
  drive(garden, s, lane)
}
assert(garden.progress >= 1018, 'lost the route along the Garden parking bays')
const sprint = new Run(events[0], true)
drive(sprint, 0, 0)
drive(sprint, sprint.event.length - 1, 0)
drive(sprint, sprint.event.length + 1, 0)
assert(!sprint.done && !sprint.gate, 'jump straight to finish')
const checkpoint = new Run(events[3], true)
const first = checkpoint.next
for (let i = 0; i < first - 5; i++) drive(checkpoint, i, 0)
for (let i = -5; i <= 5; i++) drive(checkpoint, first + i, checkpoint.checkpoint().right + 5)
drive(checkpoint, first + 6, 0)
assert(!checkpoint.gate && checkpoint.intermediate, 'missed checkpoint accepted')
for (let i = 5; i >= -3; i--) drive(checkpoint, first + i, 0, true)
assert(!checkpoint.gate, 'reverse crossing accepted')
for (let i = -2; i <= 2; i++) drive(checkpoint, first + i, 0)
assert.equal(checkpoint.gate, 1)
console.log(
  count,
  'timing traces passed, including all detours, laps and radar samples. Invalid crossings rejected.',
)
