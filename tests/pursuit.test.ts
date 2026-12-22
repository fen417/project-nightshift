import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { ring, offset, distance, roads, type Pose } from '../shared/roads'
import { stock, models, dimensions } from '../shared/catalog'
import { idle, step, type Car } from '../shared/physics'
import { hideouts, edge } from '../shared/curbs'
import { Pursuit } from '../shared/police/pursuit'
import { structures, puncture, inYard } from '../shared/police/sites'
import { Session } from '../shared/session'
import { paintIndex, Dispatcher, radioClip } from '../src/audio/dispatch'
import { Career } from '../src/career'
import { Phone, messages } from '../src/world/sms'
import { decodeProfile } from '../src/profiles/codec'
import { Roam } from '../src/world/roam'
import { starts } from '../src/world/venues'

before(async () => {
  await R.init()
})
function city(wanted = 0) {
  const session = new Session(stock(), 'Balanced', 0, undefined, true)
  const sim = (session.pursuit = new Pursuit(session.player, session.traffic!, wanted))
  session.cars.push(...sim.cars)
  return { session, sim, c: session.player }
}
function drive(c: Car, p: Pose, speed: number) {
  c.reset(p)
  c.body.setLinvel({ x: Math.sin(c.yaw) * speed, y: 0, z: Math.cos(c.yaw) * speed }, true)
  c.speed = speed
  c.freeRoll(0)
}

test('a speeding ticket needs sustained visual contact, the patrol leaves the traffic queue in place', () => {
  const { session, sim, c } = city()
  try {
    const first = sim.units[0]
    assert.equal(sim.units.filter((u) => u.duty === 'patrol').length, 8)
    drive(c, ring.at(1), 24)
    for (let i = 0; i < 51; i++) session.tick(idle)
    assert.ok(!sim.active)
    const pose = offset(first.car, 1.84, 36)
    pose.yaw += Math.PI
    drive(c, pose, 24)
    for (let i = 0; i < 47; i++) session.tick(idle)
    assert.equal(first.duty, 'chase')
    assert.equal(sim.level, 1)
    assert.ok(first.car.body.isDynamic())
    assert.ok(!session.traffic!.drivers.some((a) => a.c === first.car))
    assert.ok(sim.signals.includes('speed'))
    const radio = new Dispatcher()
    radio.update(sim)
    const call = radio.next()!
    assert.match(call.text, /Sora R.+Цвет белый/)
    assert.equal(call.ids.length, 3)
    assert.equal(new Set(call.ids.map((id) => id.split('.')[0])).size, 1)
  } finally {
    session.dispose()
  }
})

test('a collapsed gantry disables pursuit cars, then a hidden car loses the search and is paid once', () => {
  const { session, sim, c } = city(32)
  const career = new Career()
  const roam = new Roam(
    career,
    () => {},
    () => {},
  )
  roam.pursuit = sim
  try {
    const q = structures[0]
    sim.units.find((u) => u.siren)!.place(q.point, 0, 0, 'chase')
    drive(c, offset(q.feet[1], 0, -2.48), 14)
    session.tick(idle)
    assert.equal(sim.cut?.site.id, q.id)
    assert.ok(sim.active)
    for (let i = 0; i < 50; i++) session.tick(idle)
    const wrecked = sim.units.filter((u) => u.duty === 'wreck')
    assert.ok(wrecked.length > 0)
    assert.equal(sim.disabled, wrecked.length)
    assert.ok(sim.progress > 0)
    for (const h of hideouts) {
      assert.ok(Math.abs(edge(h.ri, h.s, h.side)) > roads[h.ri].halfWidth + 8)
      c.reset(h.point)
      assert.equal(inYard(c), h)
    }
    const lostAt = session.time
    const until = session.time + 36
    while (sim.active && session.time < until) {
      session.tick(idle)
      roam.update(c, session.time)
    }
    assert.ok(session.time - lostAt >= 14, 'even a yard requires breaking contact, then losing the search')
    assert.equal(sim.phase, 'quiet')
    assert.equal(sim.cut, undefined)
    assert.equal(career.p.escapes, 1)
    assert.equal(career.p.takedowns, wrecked.length)
    const paid = career.p.credits
    assert.ok(paid > 6500)
    roam.update(c, session.time)
    assert.equal(career.p.credits, paid)
    assert.equal(career.p.wanted, 0)
  } finally {
    session.dispose()
  }
})

test('all five levels require three times the former escape interval and a sighting resets both clocks', () => {
  const { session, sim, c } = city(1)
  try {
    const witness = sim.units.find((u) => u.siren)!
    witness.place(offset(c, 0, -12), 0, 0, 'chase')
    session.tick(idle)
    assert.ok(sim.observed)
    for (let n = 1; n <= 5; n++) {
      sim.heat = (n - 1) * 100 + 1
      assert.ok(Math.abs(sim.loseTime - 3 * (2.6 + n * 0.46)) < 0.001)
      assert.equal(sim.searchTime, 3 * (9 + 2 * n))
    }
    sim.heat = 1
    for (const unit of sim.units) if (unit.siren) unit.set('reserve', 0)
    for (let i = 0; i < Math.ceil(11 / step); i++) session.tick(idle)
    assert.equal(sim.phase, 'search')
    assert.ok(sim.remaining >= 31 && sim.remaining <= 32)
    witness.place(offset(c, 0, -10), 0, session.time, 'chase')
    for (let i = 0; i < Math.ceil(0.2 / step); i++) session.tick(idle)
    assert.equal(sim.phase, 'pursuit')
    assert.equal(sim.unseen, 0)
    assert.equal(sim.searching, 0)
    assert.equal(sim.remaining, 10)
  } finally {
    session.dispose()
  }
})

test('each dispatch tier brings its own car, stopped driver can be detained without being shoved along the road', () => {
  for (let i = 0; i < 5; i++) {
    const { session, sim, c } = city(100 * i + 1)
    try {
      assert.equal(sim.level, i + 1)
      assert.ok(sim.units.some((u) => u.tier === i && u.duty === 'chase'))
      if (i === 0 || i === 4) {
        for (let j = 0; j < 1200 && !sim.outcome; j++) session.tick(idle)
        assert.ok(sim.outcome?.busted)
        assert.ok(distance(c, ring.at(0)) < 5)
        const career = new Career()
        career.p.credits = 5
        const roam = new Roam(
          career,
          () => {},
          () => {},
        )
        roam.pursuit = sim
        roam.update(c, session.time)
        assert.equal(career.p.credits, 0)
        assert.equal(career.p.arrests, 1)
      }
    } finally {
      session.dispose()
    }
  }
})

test('a spike strip hits only tyres over its band and the unblocked side is passable', () => {
  const { session, sim, c } = city(220)
  try {
    for (let i = 0; i < 800 && !sim.block; i++) session.tick({ ...idle, gas: 1 })
    const b = sim.block
    assert.ok(b?.spikes)
    const strip = b.spikes
    drive(c, offset(b.point, b.gap, -5.25 - 1.34), 9)
    assert.ok(!puncture(c, strip))
    const end = (strip.width / 2) * Math.sign(b.gap)
    drive(c, offset(strip.point, end, -1.34), 9)
    assert.ok(puncture(c, strip))
    const first = c.flats
    assert.ok(first === 1 || first === 2)
    drive(c, offset(strip.point, end, 1.34), 9)
    assert.ok(puncture(c, strip))
    assert.equal(c.flats, first * 5)
    assert.ok(!puncture(c, strip))
    assert.ok(dimensions[c.spec.shape][0] < 2.68)
  } finally {
    session.dispose()
  }
})

test('a muted driver still receives timed model and paint captions without starting audio', () => {
  const { session, sim } = city()
  try {
    const radio = new Dispatcher()
    sim.phase = 'pursuit'
    sim.signals.push('speed')
    radio.captions(sim)
    assert.match(sim.transmission, /Sora R.+Цвет белый/)
    const first = sim.transmission
    sim.now += 0.1
    radio.captions(sim)
    assert.equal(sim.transmission, first)
    sim.now += 15
    radio.captions(sim)
    assert.equal(sim.transmission, '')
  } finally {
    session.dispose()
  }
})

test('all models and colour families have both patrol readings, old profiles receive the right next SMS', () => {
  for (const crew of ['north', 'vector']) {
    for (let n = 0; n < models.length; n++) assert.ok(radioClip(crew + '.model.' + n)[1] > 0.32)
    for (let n = 0; n < 18; n++) assert.ok(radioClip(crew + '.color.' + n)[2].startsWith('Цвет '))
  }
  assert.deepEqual(
    ['#151515', '#ffffff', '#ee1011', '#151aea', '#13ab62', '#daa531', '#c3cade'].map(paintIndex),
    [3, 0, 4, 13, 9, 7, 12],
  )
  const c = new Career()
  const phone = new Phone(c, () => {})
  assert.ok(!phone.tick(2, false))
  assert.ok(phone.tick(4, true))
  phone.respond()
  assert.ok(!phone.unread)
  assert.equal(phone.target, starts[0])
  c.p.wins.push(12, 0)
  const saved = decodeProfile(c.p)!
  const old = new Career(saved)
  const list = messages(old)
  assert.equal(list.length, 3)
  assert.equal(list.at(-1)!.target, starts[3])
  assert.match(list[0].reply!, /Первая смена/)
  assert.match(list.at(-1)!.text, /Сити твой/)
  assert.equal(new Phone(old, () => {}).unread, true)
})
