import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { events } from '../shared/race'
import { idle } from '../shared/physics'
import { Session } from '../shared/session'
import { offset, roads, type Pose } from '../shared/roads'
import { hideouts } from '../shared/curbs'
import { hotStamp } from '../shared/police/hotRun'
import { Career } from '../src/career'
import { decodeProfile } from '../src/profiles/codec'

before(async () => {
  await R.init()
})
function start(id = 12, selected = true) {
  const s = new Session(stock(), 'Balanced', 0, events[id], false, undefined, { hotRun: selected })
  while (s.countdown > 0) s.tick(idle)
  return s
}
// Only initial conditions are staged. Timing, line validation, live actors,
// pursuit sensors/hearing, arrest, cooldown and payouts use production code.
function place(s: Session, point: Pose, speed = 0) {
  const c = s.player
  c.reset(point)
  c.speed = speed
  c.freeRoll(0)
  c.body.setLinvel({ x: Math.sin(c.yaw) * speed, y: 0, z: Math.cos(c.yaw) * speed }, true)
}
function gate(s: Session) {
  const run = s.run!,
    n = run.gate,
    p = run.checkpoint()
  place(s, offset(p, 0, -1.8), 12)
  s.tick(idle)
  place(s, offset(p, 0, 0.15), 12)
  s.tick(idle)
  assert.equal(run.gate, n + 1, 'actual timing gate ' + n)
}
function toFinish(s: Session) {
  for (let guard = 0; !s.run!.done && guard < 80; guard++) gate(s)
  assert.ok(s.run!.done)
}
test('optional race dispatches dynamic police, locks line time, then requires evasion and a physical hideout', () => {
  const s = start(),
    career = new Career()
  try {
    const hot = s.hotRun!,
      police = s.pursuit!,
      p = career.p,
      initial = p.credits
    assert.equal(hot.phase, 'grid')
    assert.equal(s.rivals.length, 3)
    assert.ok(s.traffic!.drivers.length > 0)
    assert.equal(police.unitCount, 0)
    for (let i = 0; i < 420; i++) s.tick(idle)
    assert.ok(police.units.every((u) => u.duty === 'reserve' && !u.car.body.isEnabled()))
    assert.equal(police.active, false)
    assert.equal(hot.phase, 'grid')
    while (s.run!.gate < hot.contract.gate) gate(s)
    assert.equal(hot.phase, 'race')
    assert.equal(police.level, 1, 'introductory racing field gets a single patrol')
    assert.ok(police.active && police.units.some((u) => u.siren && u.car.body.isDynamic()))
    const pos = { x: s.player.x, z: s.player.z }
    s.reset()
    assert.deepEqual({ x: s.player.x, z: s.player.z }, pos)
    assert.equal(hot.settle(p), 0, 'no payment at dispatch/abandon')
    toFinish(s)
    const snap = { ...hot.finish! }
    assert.equal(hot.phase, 'escape')
    assert.ok(police.level >= 2, 'finish camera releases the full pursuit')
    assert.equal(s.complete, false)
    assert.equal(hot.settle(p), 0, 'crossing the line is not a payout')
    // Hide the player far from the report on an ordinary road, not in a yard.
    place(s, roads[16].at(3030))
    for (let i = 0; i < 9000 && police.active; i++) s.tick(idle)
    assert.equal(hot.phase, 'hide')
    assert.equal(s.complete, false)
    assert.equal(hot.settle(p), 0)
    assert.deepEqual(hot.finish, snap)
    assert.equal(s.run!.time, snap.time)
    assert.equal(s.run!.position, snap.position)
    assert.ok(s.time > snap.time + 15)
    place(s, hideouts[2].point)
    s.tick(idle)
    assert.equal(hot.phase, 'safe')
    assert.ok(s.complete)
    assert.equal(hot.settle(p), hot.contract.credits)
    assert.equal(hot.settle(p), 0)
    assert.equal(p.credits, initial + hot.contract.credits)
    assert.equal(p.escapes, 1)
    assert.deepEqual(p.wins, [])
    assert.deepEqual(p.records, {})
    assert.ok(decodeProfile(p)!.badges.includes(hotStamp(12)))
    const resumed = decodeProfile(p)!
    const alreadyClaimed = { ...resumed, credits: initial }
    // A distinct completed attempt still cannot mint the one-time credit again.
    const other = start()
    try {
      const again = other.hotRun!
      toFinish(other)
      place(other, hideouts[2].point)
      for (let i = 0; i < 6000 && !other.complete; i++) other.tick(idle)
      assert.equal(again.phase, 'safe')
      assert.equal(again.settle(alreadyClaimed), 0)
      assert.equal(alreadyClaimed.credits, initial)
    } finally {
      other.dispose()
    }
  } finally {
    s.dispose()
  }
})
test('arrest before and after the timing line ends contract without career victory or bonus', () => {
  for (const reached of [false, true]) {
    const s = start(26),
      p = new Career().p
    try {
      const hot = s.hotRun!,
        q = s.pursuit!,
        initial = p.credits
      if (reached) toFinish(s)
      else while (s.run!.gate < hot.contract.gate) gate(s)
      const point = roads[0].at(45, 2)
      place(s, point)
      const cop = q.units.find((u) => u.siren)!
      cop.place(offset(point, 0, -5.9), 0, s.time, 'chase')
      for (let i = 0; i < 850 && !s.complete; i++) s.tick(idle)
      assert.equal(hot.phase, 'busted')
      assert.equal(!!hot.finish, reached)
      assert.equal(hot.settle(p), 0)
      assert.equal(hot.settle(p), 0)
      assert.equal(p.credits, initial)
      assert.equal(p.arrests, 1)
      assert.deepEqual(p.wins, [])
    } finally {
      s.dispose()
    }
  }
})
test('earlier undetected escape is not an automatic win: the finish camera reports a new real location', () => {
  const s = start(),
    p = new Career().p
  try {
    const hot = s.hotRun!,
      police = s.pursuit!
    while (s.run!.gate < hot.contract.gate) gate(s)
    place(s, hideouts[6].point)
    for (let i = 0; i < 6500 && police.active; i++) s.tick(idle)
    assert.equal(police.active, false)
    assert.equal(hot.phase, 'race')
    assert.equal(hot.settle(p), 0)
    toFinish(s)
    assert.equal(hot.phase, 'escape')
    assert.equal(police.active, true)
    assert.equal(s.complete, false)
    assert.ok(Math.hypot(police.lastSeen.x - s.player.x, police.lastSeen.z - s.player.z) < 1)
    assert.equal(hot.settle(p), 0)
  } finally {
    s.dispose()
  }
})

test('ordinary races retain line-finish semantics; unsupported and network starts never receive the mission', () => {
  const regular = start(12, false),
    other = start(0),
    network = Session.grid(12, [{ model: 0, plate: 'PLAYER' }] as Parameters<typeof Session.grid>[1])
  try {
    assert.equal(other.hotRun, undefined)
    assert.equal(network.pursuit, undefined)
    assert.equal(regular.hotRun, undefined)
    assert.equal(regular.pursuit, undefined)
    toFinish(regular)
    const t = regular.time
    assert.equal(regular.complete, true)
    regular.tick(idle)
    assert.equal(regular.time, t)
  } finally {
    regular.dispose()
    other.dispose()
    network.dispose()
  }
})
