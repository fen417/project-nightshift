import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { idle } from '../shared/physics'
import { roads, ground, offset, surface } from '../shared/roads'
import { dimensions, wheelSites } from '../shared/catalog'
import { pavementLift } from '../shared/vehicle/roadSkin'
import type { Snapshot } from '../shared/network'
import { validFrame } from '../src/multiplayer/validation'
import { RaceTimeline } from '../src/multiplayer/timeline'
import { Link } from '../src/client'

await R.init()

test('actual host car on a Cape climb replicates chassis pitch, roll and wheel support through binary and JSON paths', () => {
  let ms = 1000,
    frame!: Snapshot
  const roster = ['local', 'climber']
  const queue: { due: number; frame: Snapshot }[][] = [[], []]
  const peers = queue.map(() => new Link({ grid() {}, start() {}, finish() {}, disconnected() {} }, () => ms))
  const h = new RaceHost(
    0,
    (n) => {
      if (n.type !== 'frame') {
        for (const p of peers) p.receive('slope', 'local', n)
        return
      }
      frame = n.body
      if (n.body.loading) return
      const wire = packFrame(n.body, roster)!
      const binary = unpackFrame(wire, roster)!
      assert.deepEqual(binary, n.body)
      queue[0].push({ due: ms + 75, frame: binary })
      queue[1].push({ due: ms + 75, frame: JSON.parse(JSON.stringify(n.body)) })
    },
    231,
  )
  try {
    h.join(roster[0], 0)
    h.join(roster[1], 1)
    for (const id of roster) h.toggle(id)
    for (const id of roster) h.loaded(id)
    const s = h.game!,
      uphill = roads[18],
      auth = s.cars[1]
    const a = uphill.at(600),
      b = uphill.at(620)
    assert.ok((ground(b.x, b.z) - ground(a.x, a.z)) / 20 > 0.26)
    s.countdown = 0
    auth.reset(uphill.at(590))
    let remotePeak = 0,
      ownerPeak = 0,
      error = 0,
      rolling = 0,
      received = 0
    for (let tick = 0; tick < 220; tick++, ms += 10) {
      if (tick % 3 === 0)
        h.drive(roster[1], {
          ...idle,
          gas: tick > 90 ? 0.64 : 0,
          steer: tick > 150 ? 0.12 : 0,
          seq: tick + 1,
          sent: ms - 75,
        })
      if (tick % 4 === 0) h.advance(0.04)
      ownerPeak = Math.max(ownerPeak, Math.abs(auth.pitch))
      for (const [i, p] of peers.entries()) {
        while (queue[i][0]?.due <= ms)
          p.receive('slope', 'local', { type: 'frame', body: queue[i].shift()!.frame })
        if (!p.latest) continue
        p.predict(idle)
        const c = p.s!.cars[1]
        remotePeak = Math.max(remotePeak, Math.abs(c.pitch))
        if (tick > 120) {
          error = Math.max(error, Math.abs(auth.pitch - c.pitch))
          rolling = Math.max(rolling, Math.abs(c.roll))
          received++
          const [sx, sz] = dimensions[c.spec.shape]
          for (const [j, [x, z]] of wheelSites.entries()) {
            const p = offset(c, x * sx, z * sz)
            const h = surface(p.x, p.z) + pavementLift(p.x, p.z)
            // The visible tyre does not penetrate the slope, even though its
            // collision body stays yaw-only. Allow the owner's bounded jounce.
            assert.ok(h - c.y - c.wheels[j] < 0.19)
          }
        }
      }
      if (peers.every((p) => !!p.latest)) {
        const [x, y] = peers.map((p) => p.s!.cars[1])
        assert.equal(x.pitch, y.pitch)
        assert.equal(x.roll, y.roll)
        assert.deepEqual(x.wheels, y.wheels)
      }
    }
    assert.ok(received > 100)
    assert.ok(ownerPeak > 0.13 && remotePeak > 0.13, 'real climb rendered level')
    assert.ok(error < 0.045, 'settled remote climb deviated from delayed authority ' + error)
    assert.ok(rolling > 0.001, 'roll was never represented')
    const invalid = structuredClone(frame)
    invalid.states[1].pitch = Infinity
    assert.equal(packFrame(invalid, roster), undefined)
    assert.equal(validFrame(invalid, roster, s.run!.gates.length), false)
    invalid.states[1].pitch = 0.5
    assert.equal(validFrame(invalid, roster, s.run!.gates.length), false)
    console.log('remote slope', { ownerPeak, remotePeak, error, rolling })
  } finally {
    for (const p of peers) {
      p.leave()
      p.s?.dispose()
    }
    h.dispose()
  }
})

test('playout interpolates only bracketed attitude, does not extrapolate tilt, and cuts on tow', () => {
  const state = (x: number, pitch: number, roll: number, tow = 1): Snapshot => ({
    clock: x / 10,
    countdown: 0,
    states: [
      {
        id: 'a',
        x,
        y: 0,
        z: 0,
        yaw: 0,
        pitch,
        roll,
        vx: 10,
        vz: 0,
        speed: 10,
        gear: 1,
        rpm: 2000,
        gate: 0,
        pos: 1,
        progress: x,
        done: false,
        failed: false,
        brake: false,
        time: x / 10,
        sent: 0,
        nitroCharge: 1,
        nitroDelay: 0,
        nitroLevel: 0,
        tow,
      },
    ],
  })
  const t = new RaceTimeline()
  t.push(state(0, -0.19, 0.08), 0)
  t.push(state(2, -0.07, -0.04), 40)
  t.advance(45)
  let p = t.sample('a')
  assert.ok(p.pitch > -0.19 && p.pitch < -0.07)
  assert.ok(p.roll > -0.04 && p.roll < 0.08)
  for (let ms = 55; ms < 500; ms += 10) t.advance(ms)
  p = t.sample('a')
  assert.equal(p.pitch, -0.07)
  assert.equal(p.roll, -0.04)
  t.clear()
  t.push(state(0, -0.19, 0.08), 0)
  t.push(state(2, 0, 0, 2), 40)
  t.advance(45)
  p = t.sample('a')
  assert.equal(p.pitch, -0.19)
  assert.equal(p.roll, 0.08)
  for (let ms = 55; ms < 500; ms += 10) t.advance(ms)
  p = t.sample('a')
  assert.equal(p.pitch, 0)
  assert.equal(p.roll, 0)
})
