import assert from 'node:assert/strict'
import R from '#rapier'
import { models, stock } from '../shared/catalog'
import { Car, idle, step, type Assist } from '../shared/physics'
import { Drift, events } from '../shared/race'
import { roads } from '../shared/roads'
import { Session, driftFinishSeconds } from '../shared/session'
import { driftHandling } from '../shared/vehicle/drift'
import type { Driver } from '../shared/network'

await R.init()
const world = new R.World({ x: 0, y: -9.81, z: 0 })
world.timestep = step
const start = roads[16].at(2110)
type Discipline = Car['discipline']

// Compare the very same input sequence in and out of a score event. No walls
// or invented position/velocity changes during the trial. The initial speed
// has already been reached and the treads are free rolling.
function slide(id: number, wet: number, speed: number, steering: number, hand: boolean, discipline: Discipline,
  assist: Assist = 'Balanced', upgraded = false) {
  const build = stock(id)
  if (upgraded) {
    for (const key of Object.keys(build.mods) as (keyof typeof build.mods)[]) build.mods[key] = 3
    build.compound = 2
    build.height = 2
  }
  const c = new Car(world, build, start, assist, discipline)
  c.speed = speed
  c.gear = speed > 20 ? 3 : 2
  c.freeRoll(0)
  for (const tire of c.tires) tire.speed = speed
  c.body.setLinvel({ x: speed * Math.sin(c.yaw), y: 0, z: speed * Math.cos(c.yaw) }, true)
  const direction = (id + wet) % 2 ? -1 : 1
  const drift = new Drift()
  let peak = 0, held = 0, score = 0, recovered = 0
  for (let i = 0; i < 315; i++) {
    const steer = i < 52 ? steering : i < 210 ? (steering === 1 ? 0 : -0.18) : i < 245 ? -1 : 0
    c.before({ ...idle, gas: i < 210 ? 1 : 0, steer: direction * steer, hand: hand && i < 25 }, wet)
    world.step()
    c.after()
    assert(Number.isFinite(c.x + c.z + c.yaw + c.lateral + c.speed))
    const deg = Math.abs(Math.atan2(c.lateral, Math.max(0.001, c.speed)) * 180 / Math.PI)
    if (i < 210) {
      peak = Math.max(peak, deg)
      held += deg >= 8 && deg <= 48 ? step : 0
      score += drift.tick(c, step, c.groundSpeed * step, c.groundSpeed * 0.95)
    }
    if (i === 284) recovered = deg
  }
  world.removeRigidBody(c.body)
  return { peak, held, score, recovered }
}
let checks = 0, regularScore = 0, driftScore = 0
for (const id of models.keys()) for (const rain of [0, 1]) for (const speed of [13, 20, 27]) {
  for (const steer of [0.8, 1]) {
    const normal = slide(id, rain, speed, steer, false, 'road')
    const tuned = slide(id, rain, speed, steer, false, 'drift')
    assert(tuned.held >= 1.25 && tuned.peak >= 13 && tuned.peak < 48 && tuned.recovered < 8,
      JSON.stringify({ id, rain, speed, steer, tuned }))
    regularScore += normal.score
    driftScore += tuned.score
    checks++
  }
  const tapped = slide(id, rain, speed, 0.85, true, 'drift')
  assert(tapped.peak >= 14 && tapped.peak < 48 && tapped.held >= 0.65 && tapped.recovered < 8)
  checks++
}
// Preserve each vehicle's choice of tyres, upgrades and assist mode, not a
// cloned one-car drift. In the most powerful tune, avoid snapping into a spin.
for (const id of [0, 3, 6, 7, 10]) for (const mode of ['Arcade', 'Simulation'] as const)
  for (const rain of [0, 1]) {
    const tuned = slide(id, rain, 27, 1, false, 'drift', mode, true)
    assert(tuned.held >= 1.25 && tuned.peak < 48 && tuned.recovered < 8)
    checks++
  }
assert(driftScore > 5 * Math.max(1, regularScore))
world.free()
// Parking, reversing and shallow motorway correction cannot initiate a drift;
// physically airborne cars only receive tyre/yaw assist in proportion to contact.
for (const speed of [-18, 0, 5, 50])
  assert.equal(driftHandling(speed, 0, { ...idle, gas: 1, steer: 1, hand: true }, 'RWD').active, 0)
assert.equal(driftHandling(25, 0, { ...idle, gas: 1, steer: 0.18 }, 'RWD').active, 0)
for (const drive of ['RWD', 'FWD', 'AWD'] as const) {
  const turn = driftHandling(20, -4, { ...idle, gas: 1, steer: -0.25 }, drive)
  const mirror = driftHandling(20, 4, { ...idle, gas: 1, steer: 0.25 }, drive)
  assert.equal(turn.wanted, -mirror.wanted)
  assert.equal(turn.active, mirror.active)
  assert.equal(Math.abs(driftHandling(20, -4, { ...idle, steer: -1 }, drive).wanted), 0)
}
console.log('Drift controls:', checks, 'entry/sustain/recovery trials, score', Math.round(regularScore), '→', Math.round(driftScore))

// Actual game entry paths: a new solo drift, free-roam afterwards, new
// ordinary race, and both authority + replica/reconnect for every drift route.
const driftIds = events.flatMap((e, i) => e.kind === 'drift' ? [i] : [])
const roadId = events.findIndex((e) => e.kind === 'sprint')
for (const event of [events[driftIds[0]], undefined, events[roadId]]) {
  const session = new Session(stock(0), 'Balanced', 0, event, !event, undefined, { solo: true })
  assert.equal(session.player.discipline, event?.kind === 'drift' ? 'drift' : 'road')
  assert(session.cars.slice(1).every((c) => c.discipline === 'road'))
  session.dispose()
}
const racers: Driver[] = [0, 7].map((model, i) => ({ id: String(i), model, ready: true }))
for (const id of [...driftIds, roadId]) {
  const a = Session.grid(id, racers, true)
  const b = Session.grid(id, racers, false)
  const expected = events[id].kind === 'drift' ? 'drift' : 'road'
  assert(a.cars.slice(0, a.runs.length).every((c) => c.discipline === expected))
  assert(b.cars.slice(0, b.runs.length).every((c) => c.discipline === expected))
  assert([...a.cars.slice(a.runs.length), ...b.cars.slice(b.runs.length)].every((c) => c.discipline === 'road'))
  a.dispose(); b.dispose()
}

// Two very different authored roads (urban and northern mountain) exercise
// the authoritative bot's *real* controls, Run.tick scoring and the finish
// window. Scores are accrued through legal forward road progress.
for (const id of [driftIds[0], driftIds.at(-1)!]) {
  const drivers = racers.map((d) => ({ ...d, bot: true }))
  const s = Session.grid(id, drivers, true)
  s.countdown = 0
  const inputs = drivers.map(() => idle)
  for (let k = 0; k < (Math.max(210, s.event!.length / 7) + driftFinishSeconds) / step; k++) {
    s.tick(idle, inputs)
    if (s.runs.every((r) => r.done)) break
  }
  assert(s.runs.every((r) => r.done && r.score > 100))
  assert(s.runs.some((r) => r.gate === r.gates.length))
  assert(s.driftDeadline !== undefined && s.time <= s.driftDeadline + 1e-7)
  console.log(s.event!.title, s.runs.map((r) => Math.round(r.score)), s.time.toFixed(2), 's')
  s.dispose()
}
