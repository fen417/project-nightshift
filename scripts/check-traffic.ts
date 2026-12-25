import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { Car, worldForCity } from '../shared/physics'
import { roads } from '../shared/roads'
import { Traffic, green } from '../shared/traffic'
import { lanePose } from '../shared/roadGraph'
import { laneCentre, options, stopLine } from '../shared/traffic/paths'
import { overlap } from '../shared/traffic/spacing'

await R.init()
const world = worldForCity()
const player = new Car(world, stock(0), roads[0].at(0))
const traffic = new Traffic(world, player)
const queue = traffic.drivers.splice(0, 8)
traffic.drivers.length = 0
// Two opposing queues on the ring at the Fifth Tunnel.
for (const [i, a] of queue.entries()) {
  const dir = i % 2 ? -1 : 1
  const path = options(5, 0, dir).find((p) => p.output.ri === 0)!
  const s = path.input.s - dir * (stopLine + 0.03 + Math.floor(i / 2) * 6.6)
  Object.assign(a, { ri: 0, road: roads[0], s, dir, next: path, lane: laneCentre(0) })
  a.c.reset(lanePose(a, a.lane))
  a.c.speed = 0
  traffic.drivers.push(a)
}
const entries: number[] = []
for (let tick = 0; tick < 1800; tick++) {
  const t = tick * 0.01
  const entering = queue.map((a) => !a.crossing && !a.turn)
  traffic.tick(t, 0.01, player)
  queue.forEach((a, i) => {
    if (entering[i] && a.crossing) {
      assert(green(5, t, true))
      entries.push(t)
    }
    for (let j = 0; j < i; j++) assert(!overlap(a.c, queue[j].c, 0))
  })
}
console.log('Green phase entries', entries)
assert.equal(entries.length, queue.length)
// A displaced car with another stopped 6.5 m behind cannot use its
// original slot. It should clear the queue only after the player leaves.
traffic.drivers.length = 2
const [wreck, tail] = traffic.drivers
for (const a of [wreck, tail]) {
  const s = a === wreck ? 535 : 528.5
  Object.assign(a, {
    ri: 0,
    road: roads[0],
    dir: 1,
    s,
    next: undefined,
    crossing: undefined,
    approach: undefined,
  })
  a.c.reset(lanePose(a, a.lane + (a === wreck ? 0.5 : 0)))
}
const serial = wreck.c.resetSerial
player.reset(roads[0].at(505, 9))
traffic.contacts.activate(wreck.c)
for (let i = 0; i < 150; i++) traffic.tick(i * 0.01, 0.01, player)
assert(traffic.contacts.parked(wreck.c))
assert.equal(wreck.c.resetSerial, serial)
player.reset(roads[0].at(0))
traffic.tick(1.51, 0.01, player)
assert(!traffic.contacts.parked(wreck.c))
assert(wreck.c.resetSerial > serial)
assert(!overlap(wreck.c, tail.c))
console.log('Offscreen recovery with a waiting queue passed')
world.free()
