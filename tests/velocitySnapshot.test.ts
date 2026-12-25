import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { Link } from '../src/client'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import type { State } from '../shared/network'

test('network snaps and remote cars retain lateral velocity during a drift, including at finish', async () => {
  await R.init()
  const order = ['self', 'rival']
  const s = Session.grid(
    0,
    order.map((id) => ({ id, model: 0, ready: true })),
  )
  const link = new Link({ start() {}, grid() {}, finish() {}, disconnected() {} })
  link.s = s
  link.order = order
  Object.assign(link,{trafficModels:s.street?.cars.map(c=>c.build.id)??[]})
  try {
    const states: State[] = s.cars.slice(0,s.runs.length).map((c, i) => ({
      id: order[i],
      x: c.x,
      y: c.y,
      z: c.z,
      yaw: Math.PI / 3,
      pitch: 0,
      roll: 0,
      nitroCharge: 0.43,
      nitroLevel: 0.7,
      nitroDelay: 3,
      speed: 10,
      vx: 0,
      vz: 20,
      brake: false,
      gear: 2,
      rpm: 3500,
      gate: 0,
      pos: i + 1,
      progress: 0,
      done: true,
      failed: false,
      time: 10,
      sent: 0,
    }))
    const receive = (clock: number) =>
      link.receive('room', 'self', { type: 'frame', body: { clock, countdown: 0, states: [...states], traffic:s.street?.snapshot() } })
    receive(10)
    assert.equal(s.player.nitroCharge, 0.43)
    assert.equal(s.player.nitroLevel, 0.7)
    assert.ok(Math.abs(s.player.groundSpeed - 20) < 1e-5)
    // Change the angle before interpolation catches up. Both velocity
    // components must still describe one snapshot, not two poses.
    states[1] = { ...states[1], yaw: -Math.PI / 3, turnLamp: -1 }
    receive(10.04)
    link.predict(idle)
    assert.equal(s.cars[1].turnSignal?.lit, -1)
    assert.equal(s.cars[1].nitroLevel, 0.7)
    assert.equal(s.cars[1].nitroDelay, 3)
    assert.ok(Math.abs(s.cars[1].lateral - Math.sqrt(300)) < 1e-5)
    assert.ok(Math.abs(s.cars[1].groundSpeed - 20) < 1e-5)
    delete states[1].turnLamp
    receive(10.08)
    link.predict(idle)
    assert.equal(s.cars[1].turnSignal?.lit, 0)
  } finally {
    link.leave()
    s.dispose()
  }
})
