import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { stock } from '../shared/catalog'
import { Session } from '../shared/session'
import { hitProps } from '../shared/police/contact'
import { beamContact, beamPose, structures, type Breakable } from '../shared/police/sites'
import { offset } from '../shared/roads'
import { Drag, strip } from '../shared/drag'
import { events } from '../shared/race'
import { propsRig, trafficRig } from '../scripts/contactEnvironment'

before(async () => {
  await R.init()
})

test('civilian contact wakes only the threatened body and transfers momentum in both directions', () => {
  for (const [id, angle] of [
    [1, 0],
    [0, 90],
    [3, 180],
    [4, 0],
    [7, 180],
  ]) {
    const world = worldForCity()
    try {
      const r = trafficRig(world, angle, 200, id)
      assert.ok(r.dynamic && !r.passed && r.npcDV > 5 && r.playerDV > 5 && r.wear > 0, JSON.stringify(r))
      if (!angle) {
        assert.ok(r.forward > 75 && r.other > 80, JSON.stringify(r))
      }
    } finally {
      world.free()
    }
  }
  const s = new Session(stock(), 'Balanced', 0, undefined, true)
  try {
    const all = s.traffic!.drivers
    const target = all[0].c
    s.player.reset(offset(target, 0, -5.1))
    const v = 26
    s.player.body.setLinvel({ x: Math.sin(target.yaw) * v, y: 0, z: Math.cos(target.yaw) * v }, true)
    s.player.speed = v
    s.player.freeRoll(0)
    for (let i = 0; i < 15; i++) s.tick(idle)
    assert.ok(target.body.isDynamic())
    assert.ok(all.filter((d) => d.c.body.isDynamic()).length < 4)
  } finally {
    s.dispose()
  }
})

test('steep oncoming SUV stays supported with no inversion of centres', () => {
  for (const dir of [-1, 1]) {
    const world = worldForCity()
    try {
      const r = trafficRig(world, 180, 100, 4, 18, 610, dir)
      assert.ok(r.dynamic && !r.passed && r.lift < 0.26 && r.playerDV > 5 && r.npcDV > 5, JSON.stringify(r))
    } finally {
      world.free()
    }
  }
})

test('roadside impacts use both SAT frames, elevation, mass and swept individual wheel sites', () => {
  const t = propsRig()
  assert.equal(t.sat, false)
  assert.equal(t.missed, 0)
  for (const r of t.air) {
    assert.equal(r.broken, !r.height, JSON.stringify(r))
    assert.equal(r.puncture, !r.height, JSON.stringify(r))
  }
  for (const r of t.rows) {
    assert.equal(r.broken, r.kph >= 30, JSON.stringify(r))
    if (!r.broken) assert.ok(r.travel > 0, JSON.stringify(r))
    if (r.kph >= 200) assert.ok(r.hits === 1 && r.wear > 0, JSON.stringify(r))
  }
  const dv = t.rows.filter((r) => !r.angle && r.kph === 200).map((r) => r.dv)
  assert.ok(dv[0] < dv[2] && dv[2] < dv[1])
})

test('two adjacent shields share the checkpoint impulse and low-energy contact cannot drive through it', () => {
  const world = worldForCity(),
    p = { x: 1700, z: 2300, yaw: 0 }
  const c = new Car(world, stock(), offset(p, 0, -2.2))
  const items: Breakable[] = [-1.05, 1.05].map((x) => ({
    point: offset(p, x),
    kind: 'barrier',
    broken: -1,
    dir: 1,
  }))
  try {
    c.body.setLinvel({ x: 0, y: 0, z: 1 }, true)
    assert.equal(hitProps(c, items, 1, true), 0)
    assert.ok(c.z < p.z - 2.25 && c.body.linvel().z < 0.1)
    c.reset(offset(p, 0, -2.1))
    c.body.setLinvel({ x: 0, y: 0, z: 55 }, true)
    assert.equal(hitProps(c, items, 2, true), 2)
    assert.ok(c.body.linvel().z > 43 && c.body.linvel().z < 54)
    assert.equal(c.hitSerial, 1)
    assert.equal(hitProps(c, items, 2 + step, true), 0)
    assert.equal(c.hitSerial, 1)
  } finally {
    world.free()
  }
})

test('the gantry leaves overhead clearance before landing and follows the rendered setback', () => {
  const world = worldForCity()
  try {
    const site = structures[0],
      fall = { site, at: 0, side: 1, dir: 1 }
    const beam = beamPose(site, 0.79, 1, 1)
    const c = new Car(world, stock(), offset(site.point, beam.x, beam.z))
    assert.equal(beamContact(c, fall, 0.5), undefined)
    assert.ok(beamContact(c, fall, 0.79))
    c.reset(offset(site.point, 0, 2))
    assert.equal(beamContact(c, fall, 0.79), undefined)
  } finally {
    world.free()
  }
})

test('drag uses real body at the painted barricade and leaves adjacent lanes clear', () => {
  const world = worldForCity()
  try {
    const event = events[16],
      d = new Drag(event),
      row = d.closure!
    const lane = strip[row.lanes[0]],
      point = event.route!.at(event.start + row.at, lane)
    const c = new Car(world, stock(), offset(point, 0, -2.59))
    d.check(row.at - 2.59, lane, 0, c)
    assert.equal(d.failure, undefined)
    c.reset(offset(point, 0, -2.1))
    c.body.setLinvel({ x: Math.sin(c.yaw) * 25, y: 0, z: Math.cos(c.yaw) * 25 }, true)
    d.check(row.at - 2.1, lane, 0, c)
    assert.equal(d.failure, 'barrier')
    assert.ok(c.impact > 0)
  } finally {
    world.free()
  }
})

test('ordinary race debris slots are deterministic and repeated confirmation is idempotent, with police on or off', () => {
  for (const count of [2, 6]) for (const cops of [false,true]) {
    const drivers = Array.from({ length: count }, (_, i) => ({ id: 'p' + i, model: i, ready: true }))
    const h = Session.grid(0, drivers, true, cops?33:undefined, cops)
    const replica = Session.grid(0, drivers, false, cops?true:undefined, cops)
    try {
      const a = h.raceScenery!, b = replica.raceScenery!
      assert.equal(!!h.racePolice, cops)
      assert.ok(a.objects.length > 0 && a.objects.length <= 2)
      assert.deepEqual(a.objects, b.objects)
      const p = a.objects[0].point, c = h.player
      c.reset(offset(p, 0, -2.28))
      c.body.setLinvel({ x: Math.sin(c.yaw) * 38, y: 0, z: Math.cos(c.yaw) * 38 }, true)
      a.after(2.37, h.cars)
      const confirmed = a.debris()
      assert.equal(confirmed?.length, 1)
      b.sync(2.6, confirmed)
      b.sync(2.8, confirmed)
      assert.deepEqual(b.objects, a.objects)
      assert.equal(replica.player.hitSerial, 0)
    } finally { h.dispose(); replica.dispose() }
  }
})
