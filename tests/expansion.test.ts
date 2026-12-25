import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { stock } from '../shared/catalog'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { gateTransform } from '../src/rendering/raceStarts'
import { roadLayer } from '../src/rendering/geometry'
import { events, Run, autopilot, gateRadius } from '../shared/race'
import { gridLane, strip, obstruction, convoy } from '../shared/drag'
import { Session } from '../shared/session'
import { idle } from '../shared/physics'
import { angle, ground, roads, ring, distance, offset } from '../shared/roads'
import { closest } from '../shared/roadGraph'
import { courseVersion, venues, raceCapacity } from '../shared/network'
import { challenges } from '../shared/challenges'
import { decodeProfile, fresh, exportSave, parseSave } from '../src/profiles/codec'

before(async () => {
  await R.init()
})

test('all legacy starts gain distance and the outer loop stays on connected streets', () => {
  const old = [770, 893, 664, 1029, 2154, 679, 1340, 2154, 1026, 1240, 1000, 4309, 1040, 658, 740, 587]
  assert.ok(old.every((m, i) => events[i].length > m * 1.16))
  assert.equal(challenges.length, events.length)
  for (let area = 0; area < 4; area++) assert.equal(events.filter((e) => !e.lumen && e.area === area).length, 8)
  const outer = events[31],
    used = new Set<number>()
  assert.ok(outer.length > 11500)
  for (const e of events) {
    const r = e.route ?? ring
    if (e.kind === 'circuit' || e.kind === 'duel') {
      assert.ok(r.loop, e.title)
      assert.ok(distance(r.at(e.start), r.at(e.start + e.length)) < 0.02)
      assert.equal(e.length, (e.laps ?? 1) * r.length)
    }
    for (let i = 0; i <= e.length; i += 7) {
      const p = r.at(e.start + i)
      const near = closest(p)
      const q = roads[near.ri]
      assert.ok(q.nearest(p).d < q.halfWidth - 1.3, e.title + ' at ' + i)
      assert.ok(Number.isFinite(ground(p.x, p.z)))
      if (e === outer) used.add(near.ri)
    }
  }
  assert.deepEqual(
    [...used].sort((a, b) => a - b),
    [14, 15, 16, 17, 18, 19, 20, 21],
  )
})
test('each timing line matches its posts across narrow or banked streets', () => {
  let narrow = 0
  for (const event of events) {
    const r = new Run(event)
    for (const distance of r.gates) {
      const p = r.checkpoint(distance)
      const transform = gateTransform(p)
      if (p.halfWidth < gateRadius) narrow++
      assert.ok(p.left < 0 && p.right > 0 && p.halfWidth === (p.right - p.left) * 0.5)
      for (const side of [-1, 1]) {
        const q = offset(p, side < 0 ? p.left : p.right)
        const base = Vector3.TransformCoordinates(new Vector3(side * gateRadius, 0, 0), transform)
        const top = Vector3.TransformCoordinates(new Vector3(side * gateRadius, 6, 0), transform)
        assert.ok(Math.hypot(q.x - base.x, q.z - base.z) < 0.001, event.title)
        assert.ok(Math.abs(ground(q.x, q.z) + roadLayer(p.ri) - base.y) < 0.001, event.title)
        assert.ok(Math.hypot(top.x - base.x, top.z - base.z) < 0.001)
      }
    }
  }
  assert.ok(narrow > 100)
})
test('old short-course times survive import as history while ownership, unlocks and bonuses stay intact', () => {
  const data = {
    ...fresh(),
    wins: [0, 1, 2],
    bonuses: [1],
    courseVersion: undefined,
    records: { 0: 34, 1: 49, 2: 42 },
    scores: { 2: 93 },
    sections: { 0: [34] },
    credits: 29233,
  }
  const p = decodeProfile(data)!
  assert.equal(p.courseVersion, courseVersion)
  assert.deepEqual(p.wins, data.wins)
  assert.deepEqual(p.bonuses, data.bonuses)
  assert.equal(p.credits, 29233)
  assert.deepEqual(p.previousRecords, data.records)
  assert.deepEqual(p.previousScores, data.scores)
  assert.deepEqual([p.sections, p.records, p.scores], [{}, {}, {}])
  p.records[2] = 61
  p.scores[2] = 128
  const roundtrip = parseSave(exportSave(p))!
  assert.deepEqual(roundtrip.previousRecords, data.records)
  assert.deepEqual(roundtrip.previousScores, data.scores)
  assert.equal(roundtrip.records[2], 61)
  assert.equal(roundtrip.scores[2], 128)
})
test('four-player spawns never stack on open sprint routes', () => {
  for (const id of venues) {
    const s = Session.grid(
      id,
      Array.from({ length: Math.min(4,raceCapacity(id)) }, (_, i) => ({ id: 'p' + i, ready: true, model: i })),
    )
    try {
      for (const [i, car] of s.cars.entries())
        for (const other of s.cars.slice(i + 1)) assert.ok(distance(car, other) > (events[id].kind==='drag'?3.8:5), events[id].title)
    } finally {
      s.dispose()
    }
  }
})
test('drag lights, standing starts, manual changes and lateral taps work on every strip', () => {
  const drags = events.filter((e) => e.kind === 'drag')
  assert.equal(drags.filter(e => !e.lumen).length, 3)
  assert.equal(drags.filter(e => e.lumen).length, 1)
  for (const e of drags) {
    const s = new Session(stock(e.area * 2), 'Balanced', 5, e)
    try {
      const r = s.run!,
        d = r.drag!,
        c = s.player
      assert.ok(d && s.cars.length === 4)
      for (const [index, other] of s.cars.entries()) {
        const p = r.route.nearest(other)
        assert.ok(Math.abs(p.lane - strip[gridLane[index]]) < 0.04 && Math.abs(p.s - e.start) < 0.1)
      }
      for (let k = 0; k < e.length; k += 20) {
        const p = r.route.at(e.start + k)
        assert.ok(Math.abs(angle(p.yaw - r.route.at(e.start).yaw)) < 0.03)
      }
      const start = { ...c }
      for (let i = 0; i < 300; i++) s.tick({ ...idle, gas: Number(i >= 226) })
      assert.equal(s.countdown, 0)
      assert.equal(s.time, 0)
      assert.ok(distance(c, start) < 0.01 && c.rpm > 3900 && c.gear === 1)
      for (let i = 0; i < 6000 && !r.done; i++) s.tick(autopilot(c, r, 3, 1))
      assert.ok(r.done && !r.failed && d.launch, e.title)
      assert.ok(r.position >= 1 && r.position <= s.runs.length)
      assert.ok(s.runs[1].drag!.launch && s.runs[1].drag!.perfect >= 3)
      assert.ok(r.finishSpeed > 165 && d.perfect >= 3 && d.shifts >= d.perfect)
      assert.equal(d.closure, undefined)
      assert.equal(r.resets, 0)
    } finally {
      s.dispose()
    }
  }
})
test('holding a lane or shift key fires once, and safe downshifts engage', () => {
  const s = new Session(stock(), 'Balanced', 0, events[16])
  try {
    s.countdown = 0
    for (let i = 0; i < 52; i++) s.tick({ ...idle, steer: -1, shift: 1 })
    assert.equal(s.run!.drag!.lane, 1)
    assert.equal(s.player.gear, 2)
    s.tick(idle)
    s.tick({ ...idle, steer: -1, shift: -1 })
    assert.equal(s.run!.drag!.lane, 0)
    assert.equal(s.player.gear, 1)
    for (let i = 0; i < 65; i++) s.tick({ ...idle, brake: 1 })
    assert.equal(s.player.gear, 1)
  } finally {
    s.dispose()
  }
})
test('staying on the limiter and hitting a closed lane cause distinct failures', () => {
  for (const failure of ['engine', 'barrier']) {
    const s = new Session(stock(), 'Balanced', 0, events[16])
    try {
      const r = s.run!
      for (let i = 0; i < 3000 && !r.done; i++) {
        const input = autopilot(s.player, r, 3, 1)
        if (failure === 'engine') input.shift = 0
        else input.steer = 0
        s.tick(input)
      }
      assert.ok(r.done && r.failed)
      assert.equal(r.drag?.failure, failure)
      assert.ok(r.progress < r.event.length)
    } finally {
      s.dispose()
    }
  }
})
test('oncoming traffic occupies the same stretch for every driver and never reaches the next barrier', () => {
  for (const id of [22, 25]) {
    const e = events[id],
      q = e.closures!.find((row) => row.vehicle)!
    const spec = convoy[q.vehicle!]
    const time = 11,
      position = obstruction(q, time)
    assert.equal(obstruction(q, 0), q.at)
    assert.equal(obstruction(q, 60), q.at - spec.travel)
    assert.ok(position < q.at && position > q.at - spec.travel)
    const safe = new Run(e).drag!,
      hit = new Run(e).drag!
    for (const d of [safe, hit]) {
      d.recover(position - 12, time)
      assert.equal(d.closure, q)
      d.check(position - 11, strip[q.lanes[0]], time)
      assert.equal(d.failure, undefined)
    }
    const free = strip.findIndex((_, lane) => !q.lanes.includes(lane))
    safe.check(position, strip[free], time)
    assert.equal(safe.failure, undefined)
    hit.check(position, strip[q.lanes[0]], time)
    assert.equal(hit.failure, 'traffic')
    safe.check(position + 9, strip[free], time)
    assert.notEqual(safe.closure, q)
  }
})
test('a recovery before an already cleared barrier rearms it', () => {
  const r = new Run(events[16]),
    d = r.drag!
  d.check(294, 6)
  assert.equal(d.closure?.at, 521)
  r.last = 225
  r.recover()
  assert.equal(d.closure?.at, 289)
  d.check(289, 2)
  assert.equal(d.failure, 'barrier')
})
