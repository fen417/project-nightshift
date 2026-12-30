import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { distance, offset, roads } from '../shared/roads'
import { events } from '../shared/race'
import { Traffic } from '../shared/traffic'
import { followRoad } from '../shared/traffic/attitude'
import { stepSlipstream } from '../shared/vehicle/slipstream'
import { hullSize } from '../shared/vehicle/coachworkEnvelope'
import { Pursuit } from '../shared/police/pursuit'
import { blockInterval, danger, withSpikes } from '../shared/police/heat'
import { coolPoliceBook, policeRecord, recordPursuit, type PolicePilot } from '../src/policeCareer'

await R.init()
const world = worldForCity()
const runway = roads[16],
  start = runway.at(2110)
const car = new Car(world, stock(0), start)
const traffic = new Traffic(world, car)
const leader = traffic.drivers[0].c
for (const a of traffic.drivers) a.c.body.setEnabled(false)
leader.body.setEnabled(true)
const slope = roads[18].at(610)
for (const dir of [1, -1]) {
  leader.reset({ ...slope, yaw: slope.yaw + (dir < 0 ? Math.PI : 0) })
  followRoad(leader)
  const [fl, fr, rl, rr] = leader.wheels
  assert(leader.pitch * dir < -0.25 && (fl + fr - rl - rr) * dir > 1.2)
  const before = leader.pitch
  traffic.contacts.activate(leader)
  traffic.contacts.resume(leader)
  assert.equal(leader.pitch, before)
  const y = leader.y
  leader.y += 0.12
  followRoad(leader, undefined, true)
  assert.equal(leader.y, y + 0.12)
}
const gas = { ...idle, gas: 1 }
function launch(c: Car, s: number) {
  c.reset(runway.at(s))
  c.speed = 35
  c.gear = 3
  c.freeRoll(0)
  c.body.setLinvel({ x: 35 * Math.sin(c.yaw), y: 0, z: 35 * Math.cos(c.yaw) }, true)
}
function acceleration(wake: boolean) {
  launch(car, 2110)
  leader.body.setEnabled(wake)
  for (let i = 0; i < 320; i++) {
    // Same clear straight and throttle, one paced leader at a constant gap.
    const point = offset(car, 0, 10)
    Object.assign(leader, point, { speed: car.speed, y: car.y })
    leader.body.setTranslation({ ...point, y: car.y + 0.59 }, true)
    leader.body.setNextKinematicTranslation(leader.body.translation())
    car.before(gas, 0, false, [car, leader])
    world.step()
    car.after()
    assert.equal(car.collision, 0)
  }
  return car.speed * 3.6
}
const clear = acceleration(false)
const drafting = acceleration(true)
assert(drafting > clear + 0.5 && drafting < clear + 5)
assert.equal(car.nitroLevel, 0)
assert.equal(car.slipstream, 1)
console.log('Full throttle over 3.2 s, km/h', { clear, drafting })
const bumperOffset = hullSize(car.spec.shape).front + hullSize(leader.spec.shape).rear
function wakeAt(gap: number) {
  Object.assign(leader, offset(car, 0, gap + bumperOffset), { speed: car.speed, yaw: car.yaw, y: car.y })
  stepSlipstream(car, [leader], gas, 1)
  return car.slipstream
}
assert.equal(wakeAt(8), 1)
const middle = wakeAt(26), edge = wakeAt(40)
assert(middle > edge && edge > 0)
assert.equal(wakeAt(42.1), 0)
for (const [x, z, yaw, dy] of [
  [3, 10, 0, 0],
  [0, -9, 0, 0],
  [0, 10, Math.PI, 0],
  [3, 36, 0, 0],
  [0, 10, 0, 3],
]) {
  Object.assign(leader, offset(car, x, z), { yaw: car.yaw + yaw, y: car.y + dy })
  stepSlipstream(car, [leader], gas, step)
  assert.equal(car.slipstream, 0)
}
Object.assign(leader, offset(car, 0.4, 10), { y: car.y, yaw: car.yaw + 0.05 })
const trim = stepSlipstream(car, [leader], gas, 1)
assert(trim > 0 && trim <= 0.022)
assert.equal(stepSlipstream(car, [leader], { ...gas, steer: -0.1 }, step), 0)
stepSlipstream(car, [leader], { ...gas, brake: 0.5 }, step)
assert.equal(car.slipstream, 0)
car.reset(start)
assert.equal(car.slipstream, 0)

// Run real street contacts with no patrols or civilian traffic nearby.
leader.body.setEnabled(false)
traffic.drivers.length = 0
const police = new Pursuit(car, traffic, 0, [])
police.heat = 325
police.objects.length = 0
for (let i = 0; i < 8; i++) {
  launch(car, 2110 + 15 * i)
  police.objects.push({ point: offset(car, 0, 1.95), kind: 'sign', dir: 1, broken: -1 })
  police.after(1 + 3 * i)
  assert(police.objects[i].broken >= 0)
  assert(!police.active && police.heat === 325 && !police.unitCount)
}
police.gateReport(25, 325, 'Radar')
const first = police.units.find((u) => u.siren)
assert(first && distance(first.car, car) >= 153)
assert.equal(danger(police.heat), 4)
for (const level of [2, 3, 4, 5]) {
  let normal = 0,
    spikes = 0
  for (let i = 0; i < 12; i++) {
    if (withSpikes(level, normal)) {
      spikes++
      normal = 0
    } else normal++
  }
  assert.equal(spikes, [0, 0, 0, 3, 3, 4][level])
  assert(blockInterval(level) >= 34)
}
// Hold a visible, paced patrol on the straight. Use actual prop contacts,
// dispatch and block placement. The driver and the patrol stay at constant
// separation so the test does not depend on a particular AI passing line.
function witnessTrial(base: number, interval: number, firstSpikes: number) {
  launch(car, 2200)
  car.speed = 19
  const p = new Pursuit(car, traffic, 0, [])
  p.objects.length = 0
  p.heat = base
  const patrol = p.units.find((u) => u.tier === p.level - 1)!
  patrol.place(runway.at(2178), 19, 0, 'patrol')
  const strike = (kind: 'cone' | 'sign', now: number) => {
    const obj = { point: offset(car, 0, 1.95), kind, dir: 1 as const, broken: -1 }
    p.objects.push(obj)
    p.after(now)
    assert(obj.broken >= 0)
  }
  for (let i = 0; i < 5; i++) strike('cone', i * 0.2)
  assert(p.observed && !p.active && p.heat === base)
  strike('sign', 1)
  assert(p.active && p.unitCount === 1 && patrol.siren)
  const onReport = p.heat
  strike('sign', 1.25)
  assert(p.heat < onReport + 1)
  p.after(19.95)
  assert.equal(Boolean(p.block), false)
  const placed: number[] = []
  const spikes: number[] = []
  let prior
  for (let now = 20; now < 20 + interval * 7; now += 0.5) {
    // No integration here: release departing cars instead of parking them across the same span.
    for (const u of p.units) if (u.duty === 'return') u.set('reserve', now)
    p.after(now)
    const block = p.block
    if (!block || prior === block) continue
    prior = block
    placed.push(block.at)
    if (block.spikes) spikes.push(placed.length)
  }
  assert(placed.length >= 6, 'not enough actual deployments for level ' + p.level)
  assert(placed.every((at, i) => !i || at - placed[i - 1] >= interval))
  assert.equal(spikes[0] ?? 0, firstSpikes)
  console.log('Level', p.level, 'deployed at', placed.join(', '), 'spikes on', spikes.join(', ') || 'none')
  // Breaking sight freezes the rating. Reaching safety retains it.
  for (const u of p.units) u.set('reserve', 500)
  const heat = p.heat
  for (let i = 0; i < 95 / step && p.active; i++) p.after(500 + i * step)
  assert(p.outcome && !p.outcome.busted && p.heat === heat && !p.active)
}
witnessTrial(110, 55, 0)
witnessTrial(210, 48, 4)
witnessTrial(320, 41, 4)
witnessTrial(410, 34, 3)

// Both hot-run finishes are near a dead end. A connecting road must
// supply the first interceptor outside the visible range of the car.
for (const id of [12, 26]) {
  const e = events[id]
  car.reset(e.route!.at(e.start + e.length))
  car.speed = 26
  const p = new Pursuit(car, traffic, 0, [])
  p.gateReport(91, 105, 'Finish')
  const responders = p.units.filter((u) => u.siren)
  assert(responders.length && responders.every((u) => distance(car, u.car) >= 153))
}

const pilot: PolicePilot = { cars: [car.build] }
const outcome = { heat: 312, level: 4, credits: 700, disabled: 0, seconds: 70, busted: false }
assert.equal(recordPursuit(pilot, 0, outcome)?.heat, 312)
coolPoliceBook(pilot, 0, 1000)
assert.equal(policeRecord(pilot, 0).heat, 300)
assert.equal(recordPursuit(pilot, 0, { ...outcome, busted: true, credits: -320 })?.heat, 0)
console.log(
  'Uphill/downhill support, wake exclusions, unwitnessed damage, roadblocks and garage rating passed',
)
world.free()
