import assert from 'node:assert/strict'
import { events, Run, type Event } from '../shared/race'
import { ring, offset, angle } from '../shared/roads'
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
  assert.equal(r.failed, e.kind === 'drift', tag) // Straight wheels earn no drift score.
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
const drive = (run: Run, at: number, side: number, reverse = false) => {
  const p = offset(run.route.at(run.event.start + at), side)
  run.tick(
    { ...p, yaw: angle(p.yaw + (reverse ? Math.PI : 0)), speed: 35, lateral: 0, impact: 0 } as Car,
    0.03,
  )
}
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
