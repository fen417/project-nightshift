import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { stock } from '../shared/catalog'
import { distance, offset, Road } from '../shared/roads'
import { CivilianContacts } from '../shared/traffic/contact'
import { RaceTraffic } from '../shared/raceTraffic'
import { Pursuit } from '../shared/police/pursuit'
import { Traffic } from '../shared/traffic'

before(async () => {
  await R.init()
})

test('a car jumping above a lane does not wake the civilian below', () => {
  const w = worldForCity()
  try {
    const p = { x: 1800, z: 2100, yaw: 0 }
    const npc = new Car(w, stock(1), p),
      player = new Car(w, stock(0), p)
    npc.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    const ht = player.body.translation()
    player.body.setTranslation({ ...ht, y: ht.y + 4 }, true)
    player.y += 4
    const contacts = new CivilianContacts()
    contacts.prepare([player])
    assert.equal(contacts.drive(npc, 0), false)
    assert.equal(npc.body.isDynamic(), false)
    player.reset(p)
    contacts.prepare([player])
    assert.equal(contacts.drive(npc, 0), true)
    assert.equal(npc.body.isDynamic(), true)
  } finally {
    w.free()
  }
})

test('after a genuine impact, the same race civilian parks in view and resumes only when the lane is clear and distant', () => {
  const w = worldForCity()
  try {
    const road = new Road(
      [
        [1800, 2000],
        [1800, 2400],
        [1800, 3000],
        [1800, 3800],
      ],
      false,
    )
    const t = new RaceTraffic(w, road, 0, 1500, 77)
    const npc = t.cars[0],
      c = new Car(w, stock(4), offset(npc, 0, -5.7))
    const tick = () => {
      t.tick([c], 0)
      c.before(idle, 0)
      w.step()
      t.after()
      c.after()
    }
    c.speed = 28
    c.body.setLinvel({ x: 0, y: 0, z: 28 }, true)
    c.freeRoll(0)
    for (let i = 0; i < 40; i++) tick()
    assert.ok(npc.body.isDynamic() && npc.hitSerial > 0)
    c.reset(offset(npc, 30, 0))
    for (let i = 0; i < 1600 && npc.body.isDynamic(); i++) tick()
    assert.equal(npc.body.isDynamic(), false, 'wreck should settle into a parked, cheap lane body')
    const stop = { x: npc.x, z: npc.z, yaw: npc.yaw }
    for (let i = 0; i < 50; i++) tick()
    assert.ok(distance(stop, npc) < 0.05)
    c.reset(offset(npc, 0, -230))
    for (let i = 0; i < 300; i++) tick()
    assert.ok(
      npc.body.isKinematic() && npc.speed > 3 && distance(stop, npc) > 5,
      'offscreen civilian never rejoined its route',
    )
  } finally {
    w.free()
  }
})

test('an AI rival breaks a roadside crate without charging its offence to the player', () => {
  const w = worldForCity()
  try {
    const p = { x: 1800, z: 2200, yaw: 0 }
    const player = new Car(w, stock(), offset(p, 25, 15)),
      rival = new Car(w, stock(1), offset(p, 0, -2.4))
    const t = new Traffic(w, player, true),
      police = new Pursuit(player, t, 0, [rival])
    police.objects.splice(0, police.objects.length, { point: p, kind: 'crate', broken: -1, dir: 1 })
    rival.body.setLinvel({ x: 0, y: 0, z: 38 }, true)
    rival.speed = 38
    rival.freeRoll(0)
    const heat = police.heat
    for (let i = 0; i < 20 && police.objects[0].broken < 0; i++) {
      player.before(idle, 0)
      rival.before(idle, 0)
      w.step()
      player.after()
      rival.after()
      police.after((i + 1) * step)
    }
    assert.ok(police.objects[0].broken >= 0 && (police.objects[0].vz ?? 0) > 0)
    assert.equal(police.heat, heat)
    assert.equal(player.hitSerial, 0)
    assert.ok(rival.hitSerial > 0)
  } finally {
    w.free()
  }
})

test('an AI gantry hit collapses the same visible beam, without hijacking the player camera or dispatch', async () => {
  const { structures } = await import('../shared/police/sites')
  const w = worldForCity()
  try {
    const q = structures[0]
    const player = new Car(w, stock(), offset(q.point, 0, 40)),
      rival = new Car(w, stock(1), offset(q.feet[1], 0, -2.5))
    const police = new Pursuit(player, new Traffic(w, player, true), 0, [rival])
    rival.speed = 17
    rival.body.setLinvel({ x: Math.sin(rival.yaw) * 17, y: 0, z: Math.cos(rival.yaw) * 17 }, true)
    rival.freeRoll(0)
    for (let i = 0; i < 12 && !police.fallen.has(q.id); i++) {
      player.before(idle, 0)
      rival.before(idle, 0)
      w.step()
      player.after()
      rival.after()
      police.after((i + 1) * step)
    }
    assert.ok(police.fallen.has(q.id))
    assert.ok(rival.hitSerial > 0)
    assert.equal(police.cut, undefined)
    assert.equal(police.heat, 0)
    assert.equal(player.hitSerial, 0)
  } finally {
    w.free()
  }
})
