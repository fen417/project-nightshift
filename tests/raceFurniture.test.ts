import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { events, Run } from '../shared/race'
import { RaceFurniture } from '../shared/raceFurniture'
import { RaceHost, type Notice } from '../shared/host'
import { packFrame, unpackFrame } from '../shared/raceWire'
import type { Snapshot } from '../shared/network'
import { Car, idle } from '../shared/physics'
import { offset, type Pose } from '../shared/roads'
import { Session } from '../shared/session'
import { Link } from '../src/client'
import { Tape } from '../src/replay/tape'

before(async () => {
  await R.init()
})

function hitApproach(c: Car, p: Pose) {
  c.reset(offset(p, 0, -2.45))
  c.speed = 38
  c.body.setLinvel({ x: Math.sin(c.yaw) * 38, y: 0, z: Math.cos(c.yaw) * 38 }, true)
  c.freeRoll(0)
}

test('ordinary furniture is optional, on broad shoulders outside timing and start/finish gates; authored disciplines stay clear', () => {
  let covered = 0
  for (const e of events) {
    const r = new Run(e),
      f = RaceFurniture.for(e, r.gates)
    if (!f) continue
    covered++
    assert.ok(
      !e.crown && !e.fork?.narrow && ['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(e.kind),
    )
    assert.ok(f.objects.length <= 2 && !f.objects.some((x) => x.kind === 'barrier'))
    for (const o of f.objects) {
      const n = r.route.nearest(o.point)
      const s = r.route.loop ? (n.s - e.start + r.route.length) % r.route.length : n.s - e.start
      assert.ok(n.d >= 6.8 && n.d <= 11 && s >= 180 && s <= Math.min(e.length, r.route.length) - 120)
      assert.ok(r.gates.every((g) => Math.abs(s - (r.route.loop ? g % r.route.length : g)) >= 18))
    }
  }
  assert.ok(covered >= 10)
})

test('two consecutive starts in the same room: actual host hit and immutable debris snapshots reach every JSON and binary seat, with or without cops', () => {
  for (const count of [2, 6]) {
    const cops = count === 6,
      ids = Array.from({ length: count }, (_, i) => 'driver' + i)
    let now = 0,
      previous: Snapshot | undefined
    const links = ids.map(
      () =>
        new Link(
          {
            grid() {},
            start() {},
            finish() {},
            disconnected() {
              assert.fail('disconnect')
            },
          },
          () => now,
        ),
    )
    const h = new RaceHost(
      0,
      (n: Notice) => {
        for (const [i, id] of ids.entries()) {
          const msg =
            i % 2 && n.type === 'frame' && !n.body.loading
              ? { type: 'frame' as const, body: unpackFrame(packFrame(n.body, ids)!, ids)! }
              : structuredClone(n)
          links[i].receive('same', id, msg)
        }
      },
      73,
    )
    try {
      ids.forEach((id, i) => assert.ok(h.join(id, i)))
      if (cops) assert.ok(h.setPolice(ids[0], true))
      for (let round = 1; round <= 2; round++) {
        ids.forEach((id) => h.toggle(id))
        const s = h.game!,
          f = s.raceScenery!
        assert.ok(f.objects.length > 0 && f.objects.every((o) => o.broken < 0))
        assert.equal(!!s.racePolice, cops)
        ids.forEach((id) => h.loaded(id, round))
        s.countdown = 0
        now += 40
        h.advance(0.04)
        if (previous) {
          for (const [i, l] of links.entries()) {
            l.receive('same', ids[i], { type: 'frame', body: previous })
            l.predict(idle)
            assert.ok(l.s!.raceScenery!.objects.every((o) => o.broken < 0))
          }
        }
        hitApproach(s.player, f.objects[0].point)
        now += 40
        h.advance(0.04)
        const confirm = f.debris()
        assert.ok(confirm && confirm.length === 1)
        for (const l of links) {
          assert.deepEqual(l.latest?.debris, confirm)
          l.predict(idle)
          assert.deepEqual(l.s!.raceScenery!.objects, f.objects)
        }
        previous = structuredClone(links[0].latest!)
        s.runs.forEach((r, i) => {
          r.done = true
          r.position = i + 1
          r.time = 3 + i
        })
        now += 20
        h.advance(0.02)
        assert.ok(h.nextRace(ids[0], round))
        assert.ok(links.every((l) => !l.s))
      }
    } finally {
      for (const l of links) {
        l.leave()
        l.s?.dispose()
      }
      h.dispose()
    }
  }
})

test('a recorded shoulder hit rewinds to an intact prop and replays the same timestamp and impulse without simulating it twice', () => {
  const s = new Session(stock(), 'Balanced', 0, events[0]),
    dest = new Session(stock(), 'Balanced', 0, events[0])
  try {
    const tape = new Tape(s),
      f = s.raceScenery!
    s.countdown = 0
    for (let i = 0; i < 12; i++) {
      if (i === 6) hitApproach(s.player, f.objects[0].point)
      s.tick(idle)
      tape.record(s, idle)
    }
    assert.ok(f.objects[0].broken > 0)
    const before = f.objects[0].broken - 0.02
    for (const t of [tape.end, before, tape.end]) {
      tape.read(t, dest)
      const q = dest.raceScenery!.objects[0]
      if (t === before) assert.equal(q.broken, -1)
      else assert.deepEqual(q, f.objects[0])
    }
  } finally {
    s.dispose()
    dest.dispose()
  }
})

test('cops-off race draws only the authored props; actual mesh follows the authoritative release and culls on distance', async () => {
  const [{ NullEngine }, { Scene }, { ShaderMaterial }, { RaceFurnitureView }] = await Promise.all([
    import('@babylonjs/core/Engines/nullEngine'),
    import('@babylonjs/core/scene'),
    import('@babylonjs/core/Materials/shaderMaterial'),
    import('../src/rendering/pursuitView'),
  ])
  const engine = new NullEngine(),
    scene = new Scene(engine),
    material = new ShaderMaterial('test', scene, {}, {})
  const race = events[0],
    f = RaceFurniture.for(race, new Run(race).gates)!
  const view = new RaceFurnitureView(scene, material, f),
    o = f.objects[0],
    mesh = scene.meshes[0]
  try {
    assert.equal(scene.meshes.length, f.objects.length)
    view.update(o.point)
    assert.ok(mesh.isEnabled())
    assert.ok(Math.abs(mesh.position.x - o.point.x) < 1e-4)
    f.sync(1.5, [{ id: 0, broken: 1, vx: 3, vz: -1 }])
    view.update(o.point)
    assert.ok(mesh.position.x > o.point.x && mesh.position.z < o.point.z)
    view.update(offset(o.point, 170, 0))
    assert.ok(!mesh.isEnabled())
  } finally {
    view.dispose()
    scene.dispose()
    engine.dispose()
  }
})
