import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import type { Snapshot } from '../shared/network'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { Session } from '../shared/session'
import { distance, offset } from '../shared/roads'
import { validFrame } from '../src/multiplayer/validation'

await R.init()
const field = ['one', 'two', 'three']
for (const direct of [false, true]) {
  let frame: Snapshot | undefined
  const room = new RaceHost(
    4,
    (n) => {
      if (n.type === 'frame') frame = n.body
    },
    16,
    direct,
  )
  field.forEach((id, i) => assert(room.join(id, i)))
  assert(!room.setPolice(field[1], true))
  assert(room.setPolice(field[0], true))
  field.forEach((id) => room.toggle(id))
  field.forEach((id) => assert(room.loaded(id)))
  const s = room.game!,
    p = s.racePolice!,
    racers = s.cars.slice(0, 3)
  const observedTargets = [-1, -1]
  let smallest = Infinity
  for (const u of p.units) {
    const place = u.place.bind(u)
    u.place = (pose, v, t, duty) => {
      for (const c of racers) {
        const d = distance(c, pose)
        assert(d >= 110)
        const dx = pose.x - c.x,
          dz = pose.z - c.z,
          vel = c.body.linvel()
        const closing = ((vel.x - v * Math.sin(pose.yaw)) * dx + (vel.z - v * Math.cos(pose.yaw)) * dz) / d
        assert(d >= 18 + 2.25 * Math.max(0, closing))
        smallest = Math.min(d, smallest)
      }
      place(pose, v, t, duty)
    }
    if (u.id > 1) continue
    const steer = u.steer.bind(u)
    u.steer = (...args) => {
      observedTargets[u.id] = racers.findIndex((c) => c === args[1])
      return steer(...args)
    }
  }
  const stage = (progress: number[]) =>
    progress.forEach((d, i) => {
      const r = s.runs[i],
        c = racers[i]
      r.progress = d
      c.reset(r.route.at(r.event.start + d, i < 2 ? 2 : -2))
      c.speed = 34
      c.body.setLinvel({ x: 34 * Math.sin(c.yaw), y: 0, z: 34 * Math.cos(c.yaw) }, true)
    })
  // Fixed checkpoints make the scenario reproducible. Real spawn tests, AI,
  // Rapier collision envelopes, network host and snapshot codecs run unmodified.
  for (let i = 0; i < 16 && !p.block; i++) {
    stage([240 + i * 14, 211 + i * 14, 130 + i * 14])
    p.before(20 + i * 1.51, 0, s.runs, s.cars)
  }
  const b = p.block
  assert(b && !b.spikes && b.traps.length > 1, 'eligible urban circuit has a breakable, spike-free block')
  assert.deepEqual([...observedTargets].sort(), [0, 1])
  const station = s.runs[0].progress
  stage([station - 78, station + 2, station])
  p.before(p.now + 0.01, 0, s.runs, s.cars)
  assert.deepEqual([...observedTargets].sort(), [1, 2], 'P1 and P2 reassigned after a pass')
  // The open passage is actually traversable; hitting a panel from the same
  // direction breaks it through the same contact solver as a normal pursuit.
  const oldTime = p.now,
    c = racers[0]
  const aim = (point: typeof b.point) => {
    c.reset(offset(point, 0, -1.9))
    c.speed = 30
    c.body.setLinvel({ x: Math.sin(point.yaw) * 30, y: 0, z: Math.cos(point.yaw) * 30 }, true)
  }
  aim(offset(b.point, b.gap, -1))
  p.after(oldTime + 0.01, s.cars, s.runs.length)
  assert.equal(p.cordonFrame()!.broken, 0)
  aim(b.traps[0].point)
  p.after(oldTime + 0.02, s.cars, s.runs.length)
  assert(p.cordonFrame()!.broken & 1)
  assert(racers.every((c) => c.flats === 0))
  s.time = oldTime + 0.03
  room.advance(0.04)
  const snap = frame!
  assert(snap?.cordon && snap.police?.length === 4)
  const bytes = packFrame(snap, field)!
  const restored = unpackFrame(bytes, field)!
  assert.deepEqual(restored.cordon, snap.cordon)
  assert(validFrame(restored, field, s.runs[0].gates.length))
  assert.equal(packFrame({ ...snap, cordon: { ...snap.cordon!, broken: 65535 } }, field), undefined)
  assert(!validFrame({ ...restored, cordon: { ...restored.cordon!, ri: -1 } }, field, s.runs[0].gates.length))
  const replica = Session.grid(4, room.lobby.racers, false, true)
  const rp = replica.racePolice!
  restored.police!.forEach((v, i) => rp.cars[i].body.setEnabled(v.enabled))
  rp.sync(s.time, restored.cordon)
  assert.deepEqual(
    rp.block!.traps.map((o) => [o.point, o.broken >= 0]),
    b.traps.map((o) => [o.point, o.broken >= 0]),
  )
  rp.sync(s.time + 2, undefined)
  assert(!rp.block)
  console.log(direct ? 'Network host (shared WSS/WebRTC input path)' : 'Local host', {
    minSpawnMetres: smallest.toFixed(1),
    panels: b.traps.length,
    brokenMask: snap.cordon.broken,
  })
  replica.dispose()
  room.dispose()
}

const clean = new RaceHost(4, () => {}, 16)
field.forEach((id, i) => assert(clean.join(id, i)))
field.forEach((id) => clean.toggle(id))
assert.equal(clean.game?.racePolice, undefined, 'disabling race police allocates no active units or barriers')
clean.dispose()
