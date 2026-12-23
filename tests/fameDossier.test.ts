import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import R from '#rapier'
import { Run, events } from '../shared/race'
import { stock } from '../shared/catalog'
import { ContactPressure } from '../shared/police/contactPressure'
import { HotRun } from '../shared/police/hotRun'
import { Session } from '../shared/session'
import { Pursuit } from '../shared/police/pursuit'
import { hideouts } from '../shared/curbs'
import { idle } from '../shared/physics'
import { offset, type Pose } from '../shared/roads'
import { claimed, dossierRank, fileChase, fileContract, fileRace, points } from '../src/fame'
import { fresh, decodeProfile, exportSave, parseSave } from '../src/profiles/codec'
import { fameDossier } from '../src/ui/fameDossier'

before(async () => {
  await R.init()
})
function won(i: number) {
  const r = new Run(events[i])
  Object.assign(r, { done: true, time: 52, position: 1, gate: r.gates.length, score: 5200 })
  return r
}
test('risk belongs to the car, single-payment dossier belongs to the pilot across car swaps and save round-trips', () => {
  const p = fresh()
  p.cars.push(stock(1))
  assert.equal(fileRace(p, 0, won(0)).gained, 26)
  assert.equal(fileRace(p, 0, won(0)).gained, 0)
  assert.equal(fileRace(p, 1, won(1)).credits, 0)
  assert.equal(claimed(p, 0), false, 'cannot combine evidence from different cars')
  let r = won(1)
  r.resets = 1
  assert.equal(fileRace(p, 0, r).gained, 0)
  r = won(1)
  r.gate--
  assert.equal(fileRace(p, 0, r).gained, 0)
  r = won(1)
  r.failed = true
  assert.equal(fileRace(p, 0, r).gained, 0)
  r = won(1)
  r.position = 2
  assert.equal(fileRace(p, 0, r).gained, 0)
  const grant = fileRace(p, 0, won(1))
  assert.equal(grant.credits, 950)
  assert.equal(grant.calls.length, 1)
  const restored = parseSave(exportSave(p))!
  assert.deepEqual(p, restored)
  assert.equal(fileRace(restored, 1, won(0)).credits, 0)
  assert.equal(fileRace(restored, 9, won(0)).gained, 0)
  assert.equal(restored.credits, 7450)
  assert.deepEqual(restored.records, {})
  assert.equal(restored.rep, 0)
  assert.deepEqual(restored.crowns, [])
  assert.equal(points(restored.fame![0]), 52)
  assert.equal(dossierRank(55), 5)
  assert.equal(dossierRank(56), 4)
  assert.match(fameDossier(restored, 1, 0), /Премия уже получена/)
})
test('old saves gain no invented car history; malformed and unowned evidence stay out', () => {
  const legacy = JSON.parse(
    readFileSync(new URL('./fixtures/career-0234-pilot.json', import.meta.url), 'utf8'),
  ).profile
  const p = decodeProfile(legacy)!
  assert.equal(p.fame, undefined)
  assert.equal(p.credits, legacy.credits)
  assert.deepEqual(p.wins, legacy.wins)
  assert.deepEqual(parseSave(exportSave(p)), p)
  assert.deepEqual(
    decodeProfile({ ...p, fame: { 0: ['win.0', 'win.0', 'garbage', 'win.99', {}], 9: ['hot.26'] } })!.fame,
    { 0: ['win.0'] },
  )
})
test('arena awards persist once: arrest, failed contracts and repeated escape/finish cannot advance the list', () => {
  const p = fresh()
  const result = { busted: true, level: 3, cleanPass: true, disabled: 0, seconds: 20, credits: 400 }
  assert.equal(fileChase(p, 0, result).gained, 0)
  assert.equal(fileChase(p, 0, { ...result, busted: false }).credits, 1650)
  assert.equal(fileChase(p, 0, { ...result, busted: false }).gained, 0)
  const h = HotRun.for(events[12])!
  h.finish = { time: 80, position: 2 }
  for (const phase of ['grid', 'escape', 'hide', 'busted'] as const) {
    h.phase = phase
    assert.equal(fileContract(p, 0, h).gained, 0)
  }
  h.phase = 'safe'
  assert.equal(fileContract(p, 0, h).gained, 55)
  assert.equal(fileContract(p, 0, h).gained, 0)
  const f = HotRun.for(events[26])!
  f.phase = 'safe'
  f.finish = { time: 120, position: 1 }
  assert.equal(fileContract(p, 0, f).credits, 2800)
  assert.equal(fileContract(parseSave(exportSave(p))!, 0, f).credits, 0)
  const drift = won(5),
    trap = won(2)
  trap.traps = [130]
  assert.equal(fileRace(p, 0, drift).credits, 0)
  const both = fileRace(p, 0, trap)
  assert.equal(both.credits, 950 + 2100)
  assert.equal(both.calls.length, 2)
})
test('three escalating dispatch beats only consume visible motion and never repeat inside one chase', () => {
  const air = new ContactPressure()
  assert.equal(air.step(80, false, 110), undefined)
  assert.equal(air.step(80, true, 15), undefined)
  assert.equal(air.contact, 0)
  assert.equal(air.step(12, true, 65), undefined)
  assert.equal(air.next?.left, 8)
  assert.equal(air.step(8, true, 65)?.heat, 14)
  assert.equal(air.step(26, true, 65)?.heat, 20)
  assert.equal(air.step(30, true, 65)?.heat, 26)
  assert.equal(air.step(90, true, 65), undefined)
  air.reset()
  air.fame = 800
  assert.equal(air.next?.left, 16)
  assert.equal(air.step(16, true, 50)?.heat, 14)
})
test('staged physical approach through actual barricade opening, then active search and yard evasion grant Jan once', () => {
  const s = new Session(stock(), 'Balanced', 0, undefined, true)
  const q = (s.pursuit = new Pursuit(s.player, s.traffic!, 220))
  s.cars.push(...q.cars)
  const p = fresh(),
    c = s.player
  const place = (pose: Pose, speed: number) => {
    c.reset(pose)
    c.speed = speed
    c.freeRoll(0)
    c.body.setLinvel({ x: Math.sin(c.yaw) * speed, y: 0, z: Math.cos(c.yaw) * speed }, true)
  }
  try {
    for (let i = 0; i < 800 && !q.block; i++) s.tick({ ...idle, gas: 1 })
    const b = q.block
    assert.ok(b?.spikes)
    place(offset(b.point, b.gap, -10), 16)
    for (let n = 0; n < 220 && !q.signals.includes('breach'); n++) s.tick({ ...idle, gas: 0.4 })
    assert.ok(q.signals.includes('breach'))
    assert.equal(c.flats, 0)
    assert.equal(p.fame, undefined, 'no mid-pursuit credit')
    const yard = hideouts.find((h) => Math.hypot(h.point.x - c.x, h.point.z - c.z) > 250)!
    place(yard.point, 0)
    for (let n = 0; n < 9000 && !q.outcome; n++) s.tick(idle)
    assert.equal(q.outcome?.cleanPass, true)
    assert.equal(q.outcome?.busted, false)
    assert.equal(fileChase(p, 0, q.outcome!).credits, 1650)
  } finally {
    s.dispose()
  }
})

test('both physical HotRun states on one car reach safe, carry across an exported profile and pay Vega once (staged gate/yard poses)', () => {
  let p = fresh()
  const id = p.car
  for (const event of [12, 26, 26]) {
    const s = new Session(stock(id), 'Balanced', 0, events[event], false, undefined, { hotRun: true })
    const hot = s.hotRun!
    const place = (pose: Pose, v = 0) => {
      s.player.reset(pose)
      s.player.speed = v
      s.player.freeRoll(0)
      s.player.body.setLinvel({ x: Math.sin(s.player.yaw) * v, y: 0, z: Math.cos(s.player.yaw) * v }, true)
    }
    try {
      while (s.countdown > 0) s.tick(idle)
      while (!s.run!.done) {
        const n = s.run!.gate,
          q = s.run!.checkpoint()
        place(offset(q, 0, -1.8), 12)
        s.tick(idle)
        place(offset(q, 0, 0.15), 12)
        s.tick(idle)
        assert.equal(s.run!.gate, n + 1)
      }
      assert.equal(hot.phase, 'escape')
      assert.equal(fileContract(p, id, hot).gained, 0)
      const previous = p.fame?.[id]?.includes('hot.26') === true
      place(hideouts.find((y) => Math.hypot(y.point.x - s.player.x, y.point.z - s.player.z) > 250)!.point)
      for (let n = 0; n < 9500 && !s.complete; n++) s.tick(idle)
      assert.equal(hot.phase, 'safe')
      const delta = fileContract(p, id, hot)
      assert.equal(delta.credits, event === 26 && !previous ? 2800 : 0)
      assert.equal(delta.gained, previous ? 0 : event === 26 ? 80 : 55)
      p = parseSave(exportSave(p))!
    } finally {
      s.dispose()
    }
  }
  assert.equal(p.credits, 9300)
  assert.equal(claimed(p, 3), true)
})
