import assert from 'node:assert/strict'
import test from 'node:test'
import { Scene } from '@babylonjs/core/scene'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { gridFilm, gridPose, crewSize, meetSite, curbRoom, armDirection } from '../src/world/eventStaging'
import { CityStage } from '../src/rendering/cityStage'
import { offset, ring } from '../shared/roads'
import { events } from '../shared/race'
import type { Session } from '../shared/session'
import type { Roam } from '../src/world/roam'

test('one staging footprint outside every local driving boundary for start and finish of each shipped event', () => {
  for (const [i, e] of events.entries())
    for (const finish of [0, 1]) {
      const q = (e.route ?? ring).at(e.start + finish * e.length)
      const site = meetSite(q, e, i * 2 + finish)
      assert.ok(site, e.title + ' ' + finish)
      assert.ok(Math.hypot(q.x - site.p.x, q.z - site.p.z) < 91)
      for (const x of [-1.4, 0, 1.4])
        for (const z of [-6.75, -4, -2, 0, 2, 4, 6.75])
          assert.ok(curbRoom(offset(site.p, x, z)) > 0.43, e.title)
    }
})

test('grid travel reads real entrants, returns before green and has no online ticking contract', () => {
  const e = events.find((x) => x.kind === 'duel')!,
    c = [
      { x: 0, z: 0, y: 0, yaw: 0 },
      { x: -4.8, z: 0, y: 0, yaw: 0 },
    ]
  const shot = (count: number) => gridPose(c, e, gridFilm(count, false, false)!, 16 / 9)
  const a = shot(3),
    b = shot(2.1),
    hero = shot(1.8)
  assert.ok(Math.abs(a.aim[0] - c[1].x) < 0.5)
  assert.ok(Math.abs(hero.aim[0] - c[0].x) < 0.5)
  assert.ok(Math.abs(a.eye[2] - b.eye[2]) > 3)
  assert.ok(!gridFilm(0.89, false, false) && !gridFilm(3, false, true) && !gridFilm(2.1, true, false))
  assert.ok(!gridFilm(4, false, false) && !gridFilm(0, false, false))
  assert.deepEqual(c, [
    { x: 0, z: 0, y: 0, yaw: 0 },
    { x: -4.8, z: 0, y: 0, yaw: 0 },
  ])
})

test('one real streamed mesh group, reactive gesture and patrol, Low deallocation, finish-to-city continuity', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine),
    mat = new ShaderMaterial('scene', scene, {}, {}),
    d = new CityStage()
  try {
    const e = events[0],
      start = (e.route ?? ring).at(e.start),
      end = (e.route ?? ring).at(e.start + e.length)
    const player = { ...start, speed: 0 },
      r = { done: false, progress: 0, position: 1, failed: false },
      units: { car: typeof player; duty: string; siren: boolean }[] = []
    const s = {
      event: e,
      player,
      run: r,
      runs: [r],
      countdown: 3,
      time: 0,
      pursuit: { units },
    } as unknown as Session
    const update = (grade: number, time: number, roam?: Roam, hidden = false) =>
      d.update(scene, mat, grade, time, 0.1, roam, hidden)
    const crew = () => scene.meshes.filter((m) => m.name.startsWith('meet ·'))
    d.bind(s)
    assert.ok(d.gridShot)
    update(0, 0)
    assert.equal(crew().length, 0)
    update(3, 0)
    assert.equal(crew().length, 1 + 2 * crewSize(3))
    assert.equal(d.mood, 'film')
    const actor = scene.getMeshByName('meet · gesture 0')!
    const angle = actor.rotation.x
    s.countdown = 0
    d.sampleClock()
    update(3, 3.01)
    assert.equal(d.mood, 'launch')
    assert.notEqual(actor.rotation.x, angle)
    assert.ok(!d.gridShot)
    units.push({ car: { ...start, speed: 0 }, duty: 'patrol', siren: false })
    update(3, 6)
    assert.equal(d.mood, 'watch')
    units[0].duty = 'chase'
    units[0].siren = true
    update(3, 8.8)
    assert.equal(d.mood, 'scatter')
    units.length = 0
    Object.assign(player, end)
    r.done = true
    r.progress = e.length
    update(3, 90)
    assert.equal(d.mood, 'win')
    assert.equal(crew().length, 13)
    r.position = 2
    update(3, 91)
    assert.equal(d.mood, 'finish')
    const ws = crew()
      .find((m) => m.name.includes('spectator'))!
      .position.clone()
    const roam = { career: { open: () => true } } as unknown as Roam
    d.reset()
    d.bind({ player, time: 1 } as unknown as Session, e)
    update(3, 92, roam)
    assert.ok(ws.equalsWithEpsilon(crew().find((m) => m.name.includes('spectator'))!.position, 1e-4))
    assert.equal(d.mood, 'finish')
    update(2, 100, roam)
    assert.equal(crew().length, 9)
    update(0, 101, roam)
    assert.equal(crew().length, 0)
    d.reset()
    update(3, 103)
    assert.equal(crew().length, 0)
    assert.ok(!d.gridShot)
    assert.notEqual(armDirection('win', 1, 0), armDirection('finish', 1, 0))
  } finally {
    d.reset()
    scene.dispose()
    engine.dispose()
  }
})
