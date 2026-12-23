import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { events } from '../shared/race'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { Tape } from '../src/replay/tape'

const replay = (id = 0) => new Session(stock(), 'Balanced', 3, events[id])
test('a replay stores the last partial interval and samples the same finish without touching the live session', async () => {
  await R.init()
  const s = replay(),
    copy = replay()
  try {
    const tape = new Tape(s)
    assert.ok(tape.bytes < 8000000)
    for (let i = 0; i < 300; i++) {
      s.tick(idle)
      tape.record(s, idle)
    }
    assert.equal(tape.size, 1)
    const input = { ...idle, gas: 1 }
    for (let i = 0; i < 247; i++) {
      s.tick(input)
      if (i === 246) {
        s.run!.done = true
        s.player.braking = true
        s.player.tires[1].abs = true
        s.player.tires[3].abs = true
      }
      tape.record(s, input)
    }
    assert.equal(tape.size, 63)
    assert.equal(tape.end, s.time)
    const before = JSON.stringify(s.player.build)
    const speeds = tape.graph(20)
    assert.ok(speeds.at(-1)! > speeds[0] + 4)
    tape.read(1e5, copy)
    assert.equal(copy.time, s.time)
    assert.equal(copy.player.braking, true)
    assert.deepEqual(
      copy.player.tires.map((t) => t.abs),
      [false, true, false, true],
    )
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(copy.cars[i].z - s.cars[i].z) < 0.001)
      assert.equal(copy.cars[i].gear, s.cars[i].gear)
      assert.ok(Math.abs(copy.cars[i].rpm - s.cars[i].rpm) < 0.01)
    }
    const end = s.player.z
    tape.read(-2, copy)
    assert.equal(copy.time, 0)
    assert.equal(copy.player.abs, false)
    assert.ok(copy.player.z < end - 4)
    assert.equal(s.player.z, end)
    assert.equal(JSON.stringify(s.player.build), before)
  } finally {
    s.dispose()
    copy.dispose()
  }
})
test('sparse recording wraps inside the cap, cuts across resets and takes the short arc across ±π', async () => {
  await R.init()
  const s = replay(),
    dest = replay()
  try {
    s.countdown = 0
    const tape = new Tape(s, 5)
    for (let i = 1; i <= 32; i++) {
      s.time = i / 100
      s.player.x = i < 24 ? i : 100
      s.run!.progress = s.player.x
      s.player.yaw = i <= 16 ? Math.PI - 0.1 : -Math.PI + 0.1
      s.player.build.wear[0] = i / 100
      if (i === 24) {
        s.run!.resets++
        s.cars[1].body.setEnabled(false)
      }
      tape.record(s, idle)
    }
    assert.equal(tape.size, 5)
    assert.equal(tape.first, 0.16)
    assert.equal(tape.end, 0.32)
    tape.read(0.18, dest)
    assert.ok(Math.abs(Math.abs(dest.player.yaw) - Math.PI) < 0.0001)
    assert.equal(dest.player.x, 18)
    assert.ok(Math.abs(dest.player.build.wear[0] - 0.18) < 1e-6)
    tape.read(0.239, dest)
    assert.equal(dest.player.x, 20)
    assert.equal(dest.run?.progress, 20)
    assert.equal(dest.run?.resets, 0)
    tape.read(0.24, dest)
    assert.equal(dest.player.x, 100)
    assert.equal(dest.run?.progress, 100)
    assert.equal(dest.run?.resets, 1)
    assert.ok(!dest.cars[1].body.isEnabled())
    tape.read(0, dest)
    assert.equal(dest.time, 0.16)
    assert.ok(dest.cars[1].body.isEnabled())
  } finally {
    s.dispose()
    dest.dispose()
  }
})
test('slow motion preserves forward and reverse wheel travel even above one turn per sample', async () => {
  await R.init()
  const s = replay(),
    dest = replay()
  try {
    s.countdown = 0
    const tape = new Tape(s)
    for (let i = 1; i <= 8; i++) {
      s.time = i / 100
      s.player.tires[0].roll(i <= 4 ? 0.73 : -0.73)
      tape.record(s, idle)
    }
    for (const t of [0.02, 0.06]) {
      tape.read(t, dest)
      assert.ok(Math.abs(dest.player.tires[0].rotation - 1.46 / 0.34) < 1e-6)
    }
  } finally {
    s.dispose()
    dest.dispose()
  }
})

test('recording includes the street traffic and restores a branch choice only after it happened', async () => {
  await R.init()
  const street = replay(6),
    streetCopy = replay(6),
    fork = replay(9),
    forkCopy = replay(9)
  try {
    assert.ok(street.cars.length > street.runs.length)
    const tape = new Tape(street, 8)
    street.countdown = 0
    const traffic = street.cars.at(-1)!
    for (let i = 1; i <= 8; i++) {
      street.time = i / 100
      traffic.x = 100 + i
      tape.record(street, idle)
    }
    tape.read(0.06, streetCopy)
    assert.equal(streetCopy.cars.at(-1)!.x, 106)

    const branch = new Tape(fork, 8)
    fork.countdown = 0
    assert.ok(fork.run!.fork)
    for (let i = 1; i <= 8; i++) {
      fork.time = i / 100
      if (i === 8) fork.run!.alternate = true
      branch.record(fork, idle)
    }
    branch.read(0.08, forkCopy)
    assert.equal(forkCopy.run!.alternate, true)
    branch.read(0.06, forkCopy)
    assert.equal(forkCopy.run!.alternate, false)
    assert.notEqual(forkCopy.run!.route, forkCopy.run!.fork!.bypass)
  } finally {
    street.dispose()
    streetCopy.dispose()
    fork.dispose()
    forkCopy.dispose()
  }
})
