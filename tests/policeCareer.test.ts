import assert from 'node:assert/strict'
import { before, test } from 'node:test'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { hideouts } from '../shared/curbs'
import { idle, type Car } from '../shared/physics'
import { offset, ring, type Pose } from '../shared/roads'
import { Pursuit } from '../shared/police/pursuit'
import { Session } from '../shared/session'
import { Career } from '../src/career'
import { policeRecord, recordPursuit, coolPoliceBook } from '../src/policeCareer'
import { decodeProfile, fresh, exportSave, parseSave } from '../src/profiles/codec'
import { startChoices, registerDriver } from '../src/profiles/start'
import { Roam } from '../src/world/roam'

before(async () => {
  await R.init()
})
const escape = { busted: false, level: 3, disabled: 1, seconds: 50, credits: 430 }
function garage() {
  const p = fresh()
  p.cars.push(stock(1))
  return p
}
function drive(c: Car, pose: Pose, speed: number) {
  c.reset(pose)
  c.body.setLinvel({ x: Math.sin(c.yaw) * speed, y: 0, z: Math.cos(c.yaw) * speed }, true)
  c.speed = speed
  c.freeRoll(0)
}
function city(career: Career) {
  const s = new Session(career.build, 'Balanced', 0, undefined, true)
  const sim = (s.pursuit = new Pursuit(s.player, s.traffic!, career.p.wanted))
  s.cars.push(...sim.cars)
  const roam = new Roam(
    career,
    () => {},
    () => {},
  )
  roam.pursuit = sim
  roam.update(s.player, 0, false, 0)
  const tick = (n: number, input = idle) => {
    for (let i = 0; i < n; i++) {
      s.tick(input)
      roam.update(s.player, s.time, false, s.distance)
    }
  }
  return { s, c: s.player, sim, roam, tick }
}

test('legacy saves remain optional; decode clamps to owned, validated records and global stamp union', () => {
  const p = garage()
  assert.ok(!('police' in p) && !('policeMilestones' in p))
  assert.ok(Object.isFrozen(policeRecord(p, 0)) && Object.isFrozen(policeRecord(p, 0).milestones))
  const old = parseSave(exportSave(p))!
  assert.ok(!('police' in old) && !('policeMilestones' in old))
  const r = decodeProfile({
    ...p,
    wanted: 207,
    police: {
      0: {
        heat: 123.375,
        bounty: 1200,
        escapes: 3,
        arrests: 1,
        highest: 3,
        streak: 9,
        milestones: ['heat2', 'heat2', '<svg>'],
      },
      1: {
        heat: 9999,
        bounty: -100,
        highest: 6,
        escapes: 1.3,
        arrests: Infinity,
        streak: 2,
        milestones: ['heat2', 'heat4'],
      },
      999: { heat: 498, arrests: 4, milestones: ['bounty5000'] },
    },
    policeMilestones: ['streak3', 'foo'],
  })!
  assert.equal(r.wanted, 207)
  assert.deepEqual(policeRecord(r, 0), {
    heat: 123.375,
    bounty: 1200,
    escapes: 3,
    arrests: 1,
    highest: 3,
    streak: 3,
    milestones: ['heat2'],
  })
  assert.deepEqual(policeRecord(r, 1), {
    heat: 0,
    bounty: 0,
    escapes: 0,
    arrests: 0,
    highest: 0,
    streak: 0,
    milestones: ['heat4'],
  })
  assert.deepEqual(r.policeMilestones, ['streak3', 'heat2', 'heat4'])
  assert.ok(!r.police![999])
  assert.deepEqual(parseSave(exportSave(r)), r)
})

test('persistent records exclude unowned cars, increase only on completed escape and survive paint/selection', () => {
  const p = garage(),
    c = new Career(p)
  p.rep = 100000
  assert.equal(recordPursuit(p, 999, escape), undefined)
  const a = recordPursuit(p, 0, escape)!
  assert.ok(a.heat > 0 && a.bounty > 0)
  assert.equal(a.escapes, 1)
  assert.equal(a.streak, 1)
  assert.equal(a.highest, 3)
  assert.ok(c.select(1))
  assert.equal(policeRecord(p, 1).heat, 0)
  assert.ok(c.select(0))
  c.build.paint = '#101010'
  c.build.plate = 'NIGHT'
  assert.deepEqual(policeRecord(p, 0), a)
  assert.equal(p.wanted, 0)
  const r = recordPursuit(p, 0, { ...escape, busted: true, level: 4, credits: -760 })!
  assert.ok(r.heat < a.heat && r.bounty === a.bounty)
  assert.equal(r.escapes, 1)
  assert.equal(r.arrests, 1)
  assert.equal(r.streak, 0)
  assert.equal(r.highest, 4)
  assert.equal(p.credits, 6500) // This transition is not a wallet payout.
})

test('known car stays quiet without evidence; a verified speed offence raises initial intensity', () => {
  const p = garage()
  for (let i = 0; i < 8; i++) recordPursuit(p, 0, escape)
  const { s, sim, c, tick } = city(new Career(p))
  try {
    assert.equal(sim.personalHeat, 499)
    assert.equal(sim.level, 0)
    assert.equal(p.wanted, 0)
    drive(c, ring.at(1), 24)
    tick(51)
    assert.ok(!sim.active, 'dormant notoriety must not create an offence outside sensor range')
    const first = sim.units[0]
    const pose = offset(first.car, 1.84, 36)
    pose.yaw += Math.PI
    drive(c, pose, 24)
    tick(47)
    assert.equal(first.duty, 'chase')
    assert.equal(sim.level, 3, 'maximum initial escalation from persistent heat is tier 3')
    assert.ok(sim.observed)
    assert.ok(sim.arrest < 1)
    assert.equal(policeRecord(p, 0).escapes, 8, 'starting a pursuit is not an escape or milestone')
    assert.ok(!p.policeMilestones)
  } finally {
    s.dispose()
  }
})

test('actual quiet distance cools parked car faster, idle time/moving reset/reload are not cooling evidence', () => {
  const p = garage()
  for (const id of [0, 1]) for (let i = 0; i < 3; i++) recordPursuit(p, id, escape)
  const base = policeRecord(p, 0).heat
  const { s, c, sim, roam, tick } = city(new Career(p))
  try {
    // No pursuit, no path tracking/teleport distance. An idle step or direct
    // reset of pose does not integrate the kilometers between endpoints.
    const pos = ring.at(ring.length / 2)
    c.reset(pos)
    roam.update(c, s.time, true, s.distance)
    roam.update(c, s.time + 120000, false, s.distance)
    assert.equal(policeRecord(p, 0).heat, base)
    assert.equal(policeRecord(p, 1).heat, base)
    // Quiet fixed-step driving meters, validated by Session, not wall-clock.
    drive(c, pos, 8)
    tick(100, { ...idle, gas: 0.12 })
    assert.ok(s.distance > 0)
    assert.ok(!sim.active)
    const loss0 = base - policeRecord(p, 0).heat,
      loss1 = base - policeRecord(p, 1).heat
    assert.ok(Math.abs(loss0 - s.distance * 0.012) < 1e-8)
    assert.ok(Math.abs(loss1 - s.distance * 0.05) < 1e-8)
    const reload = parseSave(exportSave(p))!
    assert.equal(policeRecord(reload, 0).heat, policeRecord(p, 0).heat)
    assert.equal(policeRecord(reload, 1).heat, policeRecord(p, 1).heat)
  } finally {
    s.dispose()
  }
})

test('mid-pursuit reload preserves active wanted level and no duplicate outcome or dormant reward; true escape in hideout', () => {
  const p = garage()
  recordPursuit(p, 1, escape)
  p.wanted = 102
  const a = city(new Career(p))
  try {
    assert.equal(a.sim.level, 2)
    assert.equal(policeRecord(p, 0).heat, 0)
    assert.equal(p.wanted, 102)
    assert.equal(p.wantedCar, 0)
    p.rep = 100_000
    assert.equal(new Career(p).select(1), false)
    assert.equal(p.car, 0)
    const swapped = decodeProfile({ ...p, car: 1 })!
    assert.equal(swapped.car, 0, 'tampered selection cannot transfer a saved pursuit')
    assert.equal(swapped.wantedCar, 0)
    const saved = parseSave(exportSave(p))!
    const r = city(new Career(saved))
    try {
      assert.equal(r.sim.level, 2)
      assert.equal(r.sim.personalHeat, 0)
      const parked = policeRecord(saved, 1).heat
      const startCredits = saved.credits
      // Physically simulate the search clocks in an existing hideout.
      r.c.reset(hideouts[1].point)
      for (let i = 0; i < 4400 && r.sim.active; i++) r.s.tick(idle)
      const o = r.sim.outcome!
      assert.ok(o && !o.busted)
      assert.equal(saved.escapes, 0)
      r.roam.update(r.c, r.s.time, false, r.s.distance)
      assert.equal(saved.escapes, 1)
      assert.equal(saved.wanted, 0)
      assert.ok(policeRecord(saved, 0).heat > 0)
      assert.equal(policeRecord(saved, 1).heat, parked)
      assert.ok(saved.credits > startCredits)
      assert.ok(saved.policeMilestones?.includes('heat2'))
      const done = exportSave(saved)
      r.roam.update(r.c, r.s.time, false, r.s.distance)
      r.sim.outcome = o // even a repeated callback with the same outcome is ignored
      r.roam.update(r.c, r.s.time, false, r.s.distance)
      assert.equal(exportSave(saved), done)
      assert.deepEqual(parseSave(done), saved)
      assert.ok(!('wantedCar' in saved))
      assert.ok(new Career(saved).select(1))
      assert.equal(saved.car, 1)
      assert.equal(policeRecord(saved, 1).heat, parked)
    } finally {
      r.s.dispose()
    }
  } finally {
    a.s.dispose()
  }
})
test('actual arrest reduces persistent heat, clears streak and cannot grant new bounty or milestones', () => {
  const p = garage()
  recordPursuit(p, 0, escape)
  p.wanted = 401
  p.credits = 5
  const old = policeRecord(p, 0)
  const { s, c, sim, roam } = city(new Career(p))
  try {
    for (let i = 0; i < 1200 && !sim.outcome; i++) s.tick(idle)
    assert.ok(sim.outcome?.busted)
    roam.update(c, s.time)
    assert.equal(p.credits, 0)
    assert.equal(p.arrests, 1)
    assert.equal(p.escapes, 0)
    const r = policeRecord(p, 0)
    assert.equal(r.heat, Math.floor(old.heat * 0.4))
    assert.equal(r.bounty, old.bounty)
    assert.equal(r.streak, 0)
    assert.equal(r.highest, 5)
    assert.equal(p.wanted, 0)
    assert.ok(!p.policeMilestones)
    assert.deepEqual(
      p.cars.map((c) => c.id),
      [0, 1],
    )
  } finally {
    s.dispose()
  }
})
test('invalid or no activity gives no progress; quiet cooling is finite and cannot create records', () => {
  const p = garage()
  assert.equal(recordPursuit(p, 0, { ...escape, level: NaN }), undefined)
  assert.equal(recordPursuit(p, 0, { ...escape, seconds: 0 }), undefined)
  assert.equal(recordPursuit(p, 0, { ...escape, credits: Infinity }), undefined)
  coolPoliceBook(p, 0, 10000)
  assert.equal(p.police, undefined)
  const r = recordPursuit(p, 1, escape)!
  coolPoliceBook(p, 0, Infinity)
  coolPoliceBook(p, 0, -200)
  assert.equal(policeRecord(p, 1).heat, r.heat)
  coolPoliceBook(p, 0, 100000)
  assert.equal(policeRecord(p, 1).heat, 0)
  assert.ok(policeRecord(p, 1).bounty > 0 && !p.police?.[0])
})

test('onboarding cannot use a fresh starter choice to move an active wanted-only legacy save', () => {
  const p = garage()
  p.careerPending = true
  p.wanted = 123
  assert.deepEqual(startChoices(p), [0])
  assert.equal(registerDriver('Тест', 1, 1, p), null)
  assert.equal(registerDriver('Тест', 1, 0, p)?.wanted, 123)
})
