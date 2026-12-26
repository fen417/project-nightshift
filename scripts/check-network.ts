import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { stock } from '../shared/catalog'
import type { State } from '../shared/network'
import { validLobby } from '../src/multiplayer/validation'
import { RaceTimeline } from '../src/multiplayer/timeline'
import { mergeDirectSamples, packAxes } from '../shared/inputsWire'
import { idle } from '../shared/physics'

const held = { ...idle, seq: 4, sent: 10, sampleTick: 1 }
const off = packAxes(idle), on = packAxes({ ...idle, gas: 1 })
const queue: number[] = []
mergeDirectSamples(queue, { ...held, sampleTick: 7, samples: [off, off, on, on, off, off] }, held)
assert.deepEqual(queue, [on, on, off])
mergeDirectSamples(queue, { ...held, sampleTick: 30, samples: [on, off, on, off, on, off] }, held)
assert.deepEqual(queue, [on, off, on, off])
mergeDirectSamples(queue, held)
assert.equal(queue.length, 0)

await R.init()
const host = new RaceHost(0, () => {}, 12)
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
host.dispose()
// Colyseus can deliver pending onLeave notifications after disposal.
host.leave('guest')
host.leave('third')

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
