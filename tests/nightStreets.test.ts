import test from 'node:test'
import assert from 'node:assert/strict'
import { nearField, places, tunnelRoom } from '../src/audio/nightStreets'
import { wetContact, PuddleEdge } from '../src/audio/rain'
import { roads } from '../shared/roads'
import { tunnelDepth } from '../shared/shelter'

test('acoustic landmarks follow world coordinates and listener yaw and blend at crossings', () => {
  for (const sources of Object.values(places)) {
    assert(nearField({ ...sources[0], yaw: 0 }, sources, 160).energy > 0.99)
    assert.equal(nearField({ x: -10000, z: 0, yaw: 0 }, sources, 160).energy, 0)
  }
  const spots = [
      { x: 40, z: 0 },
      { x: -40, z: 0 },
    ],
    field = (x: number, yaw = 0) => nearField({ x, z: 0, yaw }, spots, 100)
  assert.equal(field(0).pan, 0)
  assert(Math.abs(field(0.1).pan - field(-0.1).pan) < 0.01)
  assert(field(20).pan > 0)
  assert(Math.abs(field(20).pan + field(20, Math.PI).pan) < 1e-8)
})

test('portal announces actual tunnel early and fades symmetrically; bridges do not ring', () => {
  const response = (s: number) => {
    const p = roads[0].at(s)
    return tunnelRoom(s, 0, tunnelDepth(p.x, p.z))
  }
  assert.equal(response(680), 0)
  assert.equal(response(1715), 0)
  assert(response(703) > 0 && response(703) < response(716))
  assert(response(765) > 0.95)
  assert(response(826) < response(816))
  assert.equal(response(848), 0)
  assert.equal(tunnelRoom(758, 24, 0), 0)
})

test('wet tread breath follows sliding, water side and speed, never dry or parked', () => {
  const c = wetContact(22, 0, 0.7, 0, 1, false),
    s = wetContact(-22, 0.8, 0.7, 1, 0, false)
  assert(s.air > c.air * 4 && s.cutoff > c.cutoff)
  assert.equal(s.pan, -c.pan)
  assert.equal(wetContact(22, 0.8, 0, 0, 0, false).air, 0)
  assert.equal(wetContact(0, 1, 1, 1, 1, false).air, 0)
  assert(wetContact(22, 0.8, 0.7, 1, 0, true).air < s.air)
  const e = new PuddleEdge()
  assert(!e.update(1, 0, 0))
  assert(!e.update(1, 0.6, 20))
  assert(!e.update(0.1, 0.7, 20))
  assert(e.update(0.8, 0.8, 20))
  assert(!e.update(0.9, 1.8, 20))
  e.update(0.08, 1.9, 20)
  assert(e.update(0.71, 2, 20))
  e.reset()
  assert(e.update(1, 0, -12))
})
