import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost, validInput } from '../shared/host'
import { Link } from '../src/client'
import { Controls } from '../src/input'
import { events, type Run } from '../shared/race'
import type { Result } from '../shared/network'
import type { Car } from '../shared/physics'
import { models, stock } from '../shared/catalog'
import { baseGraphic, graphicLimit, graphicRecord, panelKeys } from '../shared/graphics'
import { raceGarage, validRaceBuild } from '../shared/buildCodec'
import { LobbyParts, lobbyPackets } from '../src/multiplayer/lobbyParts'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { debrisSeconds, maxStreetSlots, type Snapshot } from '../shared/network'
import type { Command, State } from '../shared/network'
import { RaceFurniture } from '../shared/raceFurniture'
import { offset } from '../shared/roads'
import { hullSize } from '../shared/vehicle/hull'
import { validFrame, validLobby } from '../src/multiplayer/validation'
import { RaceTimeline } from '../src/multiplayer/timeline'
import { mergeDirectSamples, packAxes } from '../shared/inputsWire'
import { idle } from '../shared/physics'
import { starterMetrics } from '../src/profiles/starterSpecs'

// The lobby compares every car with the full roster before showing a room code.
const modelIds = models.map((_, id) => id)
for (const id of modelIds) {
  const stats = starterMetrics(id, modelIds)
  assert.equal(stats.length, 4)
  assert(stats.every((m) => m.pct > 0 && m.pct <= 100), models[id].name)
}

const held = { ...idle, seq: 4, sent: 10, sampleTick: 1 }
const off = packAxes(idle), on = packAxes({ ...idle, gas: 1 })
const queue: number[] = []
mergeDirectSamples(queue, { ...held, sampleTick: 7, samples: [off, off, on, on, off, off] }, held)
assert.deepEqual(queue, [on, on, off])
mergeDirectSamples(queue, { ...held, sampleTick: 30, samples: [on, off, on, off, on, off] }, held)
assert.deepEqual(queue, [on, off, on, off])
mergeDirectSamples(queue, held)
assert.equal(queue.length, 0)
// The host uses the current analog value immediately for a continuous
// steering sweep. A turn that begins and ends between packets must survive.
const steer = (value: number) => packAxes({ ...idle, steer: value })
mergeDirectSamples(queue, {
  ...held, steer: 1, sampleTick: 5, samples: [0.25, 0.5, 0.75, 1].map(steer),
}, held)
assert.deepEqual(queue, [])
mergeDirectSamples(queue, {
  ...held, sampleTick: 5, samples: [0.25, 1, 0.75, 0].map(steer),
}, held)
assert.deepEqual(queue, [0.25, 1, 0.75, 0].map(steer))

// A WSS key event can arrive before the renderer catches up. Send it once,
// preserve the local fractional step, and never send older axes over it.
{
  let now = 100
  const packets: Command[] = []
  const link = new Link({ grid() {}, start() {}, finish() {}, disconnected() {} }, () => now)
  const run = { done: false, failed: false, drag: false }
  // Stop at the wire boundary. Without a snapshot predict() never steps Rapier.
  Object.assign(link, { s: { run }, connection: { drive: (d: Command) => packets.push(d), close() {} } })
  const controls = new Controls()
  controls.onDriveChange = input => link.driveEdge(input)
  controls.press('KeyD', false, now)
  controls.press('KeyD', false, now)
  assert.equal(packets.length, 1)
  assert(packets[0].steer > 0 && packets[0].sent === now)
  now = 130
  link.predict(idle, false, 95)
  const part = controls.steeringTick(controls.sample(), 95, 105)
  assert.equal(part.steer, packets[0].steer / 2)
  link.predict(part, true, 105)
  assert.equal(packets.length, 1, 'late frame overwrote newer steering')
  controls.release('KeyD', false, now)
  assert.equal(packets.at(-1)!.steer, 0)
  now += 85
  controls.press('gas', true, now)
  assert.equal(packets.at(-1)!.gas, 1)
  now += 2
  controls.release('gas', true, now)
  now += 25
  link.predict(idle, true, now)
  assert.equal(packets.at(-1)!.gas, 0, 'short tap left the throttle held')
  const busy = packets.length
  for (let i = 0; i < 1000; ++i) {
    now++
    const input = { ...idle, steer: i % 2 ? 1 : -1 }
    link.driveEdge(input)
    if (i % 10 === 0) link.predict(input, true, now)
  }
  assert(packets.length - busy < 80, 'leave room for reliable pulses')
  assert(packets.every((d, i) => validInput(d) && (!i || d.seq > packets[i-1].seq && d.sampleTick! > packets[i-1].sampleTick!)))
  link.neutral()
  const stopped = packets.length
  for (const state of ['done', 'failed', 'drag'] as const) {
    run[state] = true
    link.driveEdge({ ...idle, gas: 1 })
    run[state] = false
  }
  link.recovering()
  link.driveEdge(idle)
  assert.equal(packets.length, stopped)
  link.leave()
}

await R.init()
// Real fixed-tick authority plus a late client that missed the first finish.
// No rendering or special deadline packet is needed to reconstruct the clock.
for (const early of [false, true]) {
  let lastDrift: Snapshot | undefined, result: Result[] | undefined
  const authority = new RaceHost(events.findIndex(e => e.kind === 'drift'), notice => {
    if (notice.type === 'frame') lastDrift = notice.body
    if (notice.type === 'end') result = notice.body
  }, 17)
  const ids = ['first', 'second', 'dropout']
  for (const id of ids) assert(authority.join(id, 0))
  for (const id of ids) authority.toggle(id)
  for (const id of ids) authority.loaded(id)
  const race = authority.game!
  race.countdown = 0
  // Cross just before the absolute race cap: the full 20 s must still be available.
  const t = Math.floor(Math.max(210, race.event!.length / 7)) - 2
  race.time = t
  race.runs.forEach(r => r.time = t)
  authority.leave('dropout')
  assert.equal(race.driftDeadline, undefined, 'a disconnect is not a first finish')
  const cross = (r: Run) => {
    r.gate = r.gates.length - 1; r.last = r.gates[r.gate - 1] ?? 0; r.progress = r.event.length - 3
    const gate = r.checkpoint()
    for (const d of [-0.1, 0.25]) r.tick({ ...offset(gate, 0, d), speed: 35, lateral: 0, impact: 0 } as Car, .01)
    assert(r.done && !r.failed)
  }
  race.runs[0].score = 100
  race.runs[1].score = 250
  race.runs[2].score = 300  // Real dropout still ranks last, preserves score.
  cross(race.runs[0])
  race.time = race.runs[1].time = race.runs[0].time
  const deadline = race.runs[0].time + 20
  assert.equal(race.driftDeadline, deadline)
  for (let i = 0; i < 50; i++) authority.advance(.2, 5)
  assert(!authority.ended && lastDrift)
  const link = new Link({grid(){}, start(){}, finish(){}, disconnected(){}})
  try {
    link.receive('test', 'second', { type: 'start', body: authority.lobby })
    const packed = packFrame(lastDrift, ids)!
    const late = unpackFrame(packed, ids)!
    link.receive('test', 'second', { type: 'frame', body: late })
    assert(link.s && !link.s.run!.done)
    assert.equal(link.s.driftDeadline, deadline)
    assert(Math.abs(deadline - link.s.time - 10) < 1e-7)
    if (early) cross(race.runs[1])
    else {
      for (let i = 0; i < 49; i++) authority.advance(.2, 5)
      authority.advance(.19, 5)
      assert(!authority.ended && !race.runs[1].done, 'still driving one tick before deadline')
    }
    authority.advance(.07, 5)
    assert(authority.podiumOpen && result)
    assert.deepEqual(result.map(row => [row.id, row.score, row.failed]),
      [['second', 250, false], ['first', 100, false], ['dropout', 300, true]])
    if (early) assert(race.time < deadline && race.runs[1].gate === race.runs[1].gates.length)
    else {
      assert(Math.abs(race.time - deadline) < 1e-7 && Math.abs(result[0].time - deadline) < 1e-7)
      assert(race.runs[1].gate < race.runs[1].gates.length, 'no fabricated finish crossing')
      authority.advance(.2)
      assert.equal(race.runs[1].score, 250)
    }
  } finally { link.leave(); authority.dispose() }
}
console.log('Drift: 20 s on the fixed race clock, late snapshot, podium and early completion passed')

// Multi-byte artwork can force lobby fragmentation even when the number
// of active seats and every individual build are within their limits.
{
  const garage = models.map((_, id) => {
    const b = stock(id)
    b.vinyl = 0
    b.graphics = Array.from({ length: graphicLimit }, (_, i) =>
      graphicRecord({ ...baseGraphic(panelKeys[i % panelKeys.length], 'w0'), data: '№'.repeat(28) }))
    assert(validRaceBuild(b, id))
    return b
  })
  assert.equal(raceGarage(garage)?.size, models.length)
  assert(!validRaceBuild({ ...garage[0], graphics: [...garage[0].graphics!, ...garage[0].graphics!] }, 0))
  assert(!validRaceBuild({ ...garage[1], graphics: [graphicRecord(baseGraphic('backglass', 'img'))] }, 1))
  const room = new RaceHost(0, () => {}, 12)
  for (let i = 0; i < 6; i++) assert(room.join('player' + i, i, '', '', garage[i], garage))
  assert(validLobby(room.lobby, 'player0'))
  const notice = { type: 'grid' as const, body: room.lobby }
  const packets = lobbyPackets(notice)
  assert(packets && packets.length > 1)
  const parts = new LobbyParts(() => assert.fail('Timed out reassembling artwork'))
  const decoded = packets.map(packet => parts.consume(JSON.parse(JSON.stringify(packet))))
  assert(decoded.slice(0, -1).every(item => item === undefined))
  assert.deepEqual(decoded.at(-1), notice)
}
let last: Snapshot | undefined
const host = new RaceHost(0, notice => {if(notice.type==='frame')last=notice.body}, 12)
const tuned = (id: number) => {
  const b = stock(id)
  b.mods.engine = 2
  b.paint = '#2277ff'
  return b
}
assert(host.join('owner', 0, '', '', tuned(0)))
assert(host.join('guest', 1, '', '', tuned(1)))
assert(!host.setStockOnly('guest', true))
assert(!host.setStockOnly('owner', 1))
host.toggle('owner')
assert(host.setEditing('guest', true))
assert(host.setStockOnly('owner', true))
const grid = host.lobby
assert(!host.setEditing('guest', true))
assert(grid.racers.every((d) => !d.ready && !d.build && !d.editing))
assert(validLobby(grid, 'guest'))
const bad = structuredClone(grid)
bad.racers[0].build = tuned(0)
assert(!validLobby(bad, 'owner'))
assert(host.setCommonCar('owner', true))
assert(host.join('third', 2, '', '', tuned(2)))
assert(grid.racers.every((d) => d.model === 0 && !d.build))
assert(host.setCommonCar('owner', false))
assert.deepEqual(
  grid.racers.map((d) => d.model),
  [0, 1, 2],
)
assert(host.changeModel('guest', { model: 3, build: tuned(3) }))
assert(!grid.racers[1].build)
host.leave('owner')
assert(host.setStockOnly('guest', false))
assert.deepEqual(
  grid.racers.map((d) => d.build),
  [tuned(3), tuned(2)],
)
assert(host.setStockOnly('guest', true))
assert(host.setBots('guest', 4))
host.toggle('guest')
host.toggle('third')
assert(host.game)
assert(!host.setStockOnly('guest', false))
grid.racers.forEach((d, i) => assert.deepEqual(host.game!.cars[i].build, stock(d.model)))
host.loaded('guest')
host.loaded('third')
host.advance(.04)
assert.ok(last && !last.loading)
const roster = grid.racers.map((d) => d.id)
const slots = host.game.raceScenery!.objects
const fresh = packFrame(last, roster)!
assert.ok(fresh && slots.length > 12)
const debris = [0, 1, 3, 7, slots.length - 1].map((id, i) => ({
  id,
  broken: Math.fround(i * 0.25),
  vx: i + 1,
  vz: -i - 1,
}))
const shot = { ...last, clock: 1, debris }
const bytes = packFrame(shot, roster)!
assert.equal(bytes.byteLength - fresh.byteLength, debris.length * 14)
assert.deepEqual(unpackFrame(bytes, roster)?.debris, debris)
// A late arrival needs just the IDs for old impacts, and full state for
// moving debris. Truncating an active record must invalidate the frame.
const joined = packFrame({ ...shot, clock: debrisSeconds + 0.51 }, roster)!
assert.equal(joined.byteLength - fresh.byteLength, 3 * 2 + 2 * 14)
const mixed = unpackFrame(joined, roster)!.debris!
assert.deepEqual(
  mixed.map((d) => d.id),
  debris.map((d) => d.id),
)
assert.deepEqual(mixed.slice(3), debris.slice(3))
assert.equal(unpackFrame(joined.slice(0, -1), roster), undefined)
assert.equal(packFrame({ ...shot, debris: [{ ...debris[0], id: maxStreetSlots }] }, roster), undefined)
host.game.raceScenery!.sync(1, debris)
assert.ok(debris.every((d) => slots[d.id].broken === d.broken))
host.game.raceScenery!.sync(0.52, debris, true)
assert.ok(debris.every((d) => slots[d.id].broken === (d.broken <= 0.52 ? d.broken : -1)))
host.game.raceScenery!.reset(0)
assert.ok(slots.every((o) => o.broken === -1))
// Drive a real host through a sign. Check the snapshot emitted by the host,
// including ordering and the independent copy built for a remote player.
const game = host.game
const driver = game.cars[0]
const gates = game.runs[0].gates
const replica = RaceFurniture.for(game.event!, gates, game.routeClosures)!
const signIndex = slots.findIndex((o) => o.kind === 'sign' && !o.site?.overhead)
assert.ok(signIndex >= 0)
const post = slots[signIndex].point
driver.reset(offset(post, 0, -hullSize(driver.spec.shape).front - 0.12))
driver.body.setLinvel({ x: Math.sin(post.yaw) * 26, y: 0, z: Math.cos(post.yaw) * 26 }, true)
driver.speed = 26
game.countdown = 0
host.advance(0.04)
const frame = unpackFrame(packFrame(last, roster)!, roster)!
const valid = (f: Snapshot) =>
  validFrame(f, roster, gates.length, undefined, undefined, replica.objects.length)
assert.ok(valid(frame))
const impact = frame.debris?.find((d) => d.id === signIndex)
assert.ok(impact && Math.hypot(impact.vx, impact.vz) > 1)
assert.ok(!valid({ ...frame, debris: [impact, impact] }))
assert.ok(!valid({ ...frame, debris: [{ ...impact, id: replica.objects.length }] }))
assert.equal(replica.objects[signIndex].broken, -1)
replica.sync(frame.clock, frame.debris)
assert.deepEqual(replica.objects[signIndex], slots[signIndex])
replica.sync(0, frame.debris, true)
assert.equal(replica.objects[signIndex].broken, -1)
replica.sync(frame.clock, frame.debris, true)
assert.deepEqual(replica.objects[signIndex], slots[signIndex])
console.log(slots.length, 'network street slots. Impact, settled, late join, replica and rewind passed')
host.dispose()
// Colyseus can deliver pending onLeave notifications after disposal.
host.leave('guest')
host.leave('third')

// Four-car room on a slow renderer. A burst of three packets arrives
// before six catch-up ticks. Even though the newest snapshot is valid,
// the first five simulated samples must not aim at that future position.
{
  const timeline = new RaceTimeline()
  const seats = roster.slice(0, 4)
  const feed = (ms: number, now: number) => {
    const clock = ms / 1000
    const states = seats.map((id, i) => ({
      ...frame.states[i], id, x: clock * 35 + i * 8, vx: 35, time: clock, tow: 0,
    }))
    assert(timeline.push({ clock, countdown: 0, states }, now))
  }
  for (let ms = 0; ms <= 1000; ms += 20) feed(ms, ms)
  for (let ms = 1020; ms <= 1060; ms += 20) feed(ms, 1060)
  for (let ms = 1010; ms <= 1060; ms += 10) {
    const age = timeline.predictionAge(ms, (ms - 1060) / 1000)
    for (const [i, id] of seats.entries()) {
      const pose = timeline.sample(id, 0, 1.06 + age)
      assert(Math.abs(pose.x - (ms * 0.035 + i * 8)) < 0.001, 'Future pose during catch-up')
    }
  }
}

// Ordered delivery every 20 ms at the server. One delayed packet holds its
// successors for 110 ms. All four seats should keep their order and pace
// through the release, even if only one is inside the proximity zone.
{
  const timeline = new RaceTimeline()
  timeline.setOrderedDelivery(true)
  const gaps = [0, 8, 14, 28]
  let packet = 0, latest: State[] = []
  let last: number[] = []
  const errors: number[] = []
  for (let now = 0; now <= 7000; now += 10) {
    while (now >= packet * 20 + 68 + Math.max(0, 110 - packet % 21 * 20)) {
      const clock = packet++ / 50
      latest = gaps.map((gap, i) => ({
        ...frame.states[i], id: String(i), x: 35 * clock + gap, vx: 35, time: clock,
        hitSerial: 0, impact: 0, done: false, tow: 0,
      }))
      assert(timeline.push({ clock, countdown: 0, states: latest }, now))
    }
    if (!latest.length) continue
    timeline.advance(now)
    const xs = latest.map(d => timeline.sampleOrdered(d, 0.05).x)
    if (now > 1500) for (const [i, x] of xs.entries()) {
      errors.push(Math.abs(x - last[i] - 0.35))
      assert(Math.abs(x - xs[0] - gaps[i]) < 0.001)
    }
    last = xs
  }
  errors.sort((a,b) => a-b)
  assert(errors[Math.floor(errors.length * .95)] < .04 && errors.at(-1)! < .15)
  assert(timeline.delayMs <= 75)
  timeline.advance(7500)
  const frozen = timeline.sampleOrdered(latest[1], 0.05)
  timeline.advance(8500)
  assert.equal(timeline.sampleOrdered(latest[1], 0.05).x, frozen.x)
  const impact = { ...latest[1], x: frozen.x + 2, hitSerial: 1, vx: 0 }
  assert(timeline.push({ clock: latest[1].time + 0.02, countdown: 0, states: [impact] }, 8510))
  assert.equal(timeline.sampleOrdered(impact, 0.05).x, impact.x)
}

// Two cars in formation at 180 km/h. Vary packet arrival time across the
// 8–20 m blend region while the display advances at fixed 10 ms intervals.
const jitter = [0, 8, 3, 16, 0, 4, 9, 3]
for (const interval of [20, 40]) for (const gap of [3, 10, 14, 19, 30]) {
  const timeline = new RaceTimeline()
  let previous = 0,
    packet = 0,
    worst = 0
  let latest!: State
  for (let now = 0; now < 12000; now += 10) {
    while (now >= packet * interval + jitter[packet % jitter.length]) {
      const time = packet++ * interval / 1000
      latest = {
        id: 'r',
        time,
        tow: 0,
        x: 50 * time + gap,
        z: 0,
        yaw: Math.PI / 2,
        vx: 50,
        vz: 0,
        y: 0,
        pitch: 0,
        roll: 0,
        speed: 50,
        gear: 4,
        rpm: 5000,
        gate: 1,
        pos: 1,
        progress: 0,
        done: false,
        failed: false,
        brake: false,
        sent: 0,
        nitroCharge: 0,
        nitroLevel: 0,
        nitroDelay: 0,
      }
      timeline.push({ clock: time, countdown: 0, states: [latest] }, now)
    }
    timeline.advance(now)
    const proximity = timeline.proximity(latest, { x: now * 0.05, z: 0 })
    const x = timeline.sample('r', proximity).x
    if (now > 1500) worst = Math.max(worst, Math.abs(x - previous - 0.5))
    previous = x
  }
  assert(worst < 0.005, 'Formation travel error at ' + gap + 'm: ' + worst)
  assert(timeline.delayMs <= interval + 8)
  assert(!timeline.push({ clock: latest.time - .02, countdown: 0, states: [latest] }, 12000))
  timeline.advance(12200)
  timeline.advance(13000)
  const frozen = timeline.sample('r', 1).x
  assert(frozen <= latest.x + 0.065 * latest.vx + 1e-6)
  timeline.advance(14000)
  assert.equal(timeline.sample('r', 1).x, frozen)
  console.log(gap, 'm gap, peak error in mm', (worst * 1000).toFixed(2))
}
