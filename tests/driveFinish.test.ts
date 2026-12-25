import test from 'node:test'
import assert from 'node:assert/strict'
import { DriveFinish } from '../src/rendering/driveFinish'
import { Atmosphere } from '../src/rendering/atmosphere'
import { namedGraphics, validRecipe } from '../src/graphicsProfile'
import { models, stock } from '../shared/catalog'
import { trafficShell } from '../src/rendering/trafficShell'
import { previewWheelMesh } from '../src/rendering/wheels'

test('pedal at rest stays cold, moving brake force warms a real axle only, cooling is progressive', () => {
  const h = new DriveFinish()
  for (let i = 0; i < 240; i++) h.step(1 / 60, 1, 0, 900, true, -8400, -2600, 1450, 0, 0, 0, 0, true)
  assert.equal(h.front + h.rear, 0)
  for (let i = 0; i < 240; i++) h.step(1 / 60, 1, 48, 4600, true, -8400, -2600, 1450, 0, 0, 0, 0, true)
  assert.ok(h.front > 0.46 && h.front > h.rear)
  const hot = h.front
  for (let i = 0; i < 240; i++) h.step(1 / 60, 1, 0, 900, false, 0, 0, 1450, 0, 0, 0, 0, true)
  assert.ok(h.front < hot && h.front > hot * 0.9)
  h.step(0, 2, 0, 0, false, 0, 0, 1450, 0, 0, 0, 0, true)
  assert.equal(h.front + h.rear, 0)
})
test('road residue is local, persists under roofs, dries/washes over time, same results at 30/120Hz', () => {
  const run = (hz: number) => {
    const h = new DriveFinish()
    const drive = (sec: number, s: number, wet: number, rain: number) => {
      for (let i = 0; i < hz * sec; i++)
        h.step(1 / hz, 1, s, 2600, false, 0, 0, 1420, 0.02, wet, rain, wet * 0.5, true)
    }
    drive(80, 24, 0.8, 0)
    assert.ok(h.soil > 0.46 && h.water > 0.35)
    const soil = h.soil,
      water = h.water
    drive(1, 0, 0, 0)
    assert.ok(h.water < water && h.water > water * 0.93 && h.soil === soil)
    drive(50, 0, 1, 1)
    assert.ok(h.soil < soil * 0.13 && h.water > 0.85)
    drive(60, 16, 0, 0)
    assert.ok(h.water < 0.24)
    return [h.water, h.soil, h.front, h.rear, h.exhaust]
  }
  const a = run(30),
    b = run(120)
  a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 1e-8))
})
test('district colours are spatial, garage stays separate and all three features are independently switchable', () => {
  const a = new Atmosphere(),
    tints = [
      [-852, 340],
      [20, -1180],
      [980, 260],
      [160, 987],
    ].map(([x, z]) => {
      a.update(x, z, false)
      return a.haze
        .asArray()
        .map((x) => x.toFixed(2))
        .join('/')
    })
  assert.equal(new Set(tints).size, 4)
  for (const grade of [0, 1, 2, 3])
    for (const k of ['coachworkFilm', 'districtPracticals', 'mechanicalFx'] as const) {
      assert.equal(namedGraphics(grade)[k], grade >= 2)
      assert.equal(validRecipe({ ...namedGraphics(grade), [k]: false })[k], false)
    }
})
test('all ten cars have crossed exhaust ribbons and exposed rotor material only behind open rims', () => {
  for (const [id, m] of models.entries()) {
    const b = stock(id),
      exhaust = trafficShell(b).effects,
      [wheel] = previewWheelMesh(b)
    const verts = exhaust.col.filter((_, i) => i % 4 === 3 && exhaust.col[i] === 6.25).length
    assert.ok(verts === 8 || verts === 16, m.shape)
    const exposed=(w:typeof wheel)=>w.col.some((v,i)=>i%4===3 && v===18)
    if(m.shape==='yarix' && b.rims===0){
      // Stock opaque hubcaps intentionally hide the glowing disc.
      assert.equal(exposed(wheel),false)
      assert.ok(exposed(previewWheelMesh({...b,rims:1})[0]))
    }else assert.ok(exposed(wheel),m.shape)
  }
})

test('kinematic traffic uses measured speed loss with actual stop lamp, not phantom braking', () => {
  const h = new DriveFinish()
  for (let i = 0; i < 150; i++) h.step(0.02, 1, 42, 4800, true, 0, 0, 1350, 0, 0, 0, 0, true, true)
  assert.equal(h.front, 0)
  for (let i = 0; i < 150; i++) h.step(0.02, 1, 42 - i * 0.2, 4300, true, 0, 0, 1350, 0, 0, 0, 0, true, true)
  assert.ok(h.front > 0.32 && h.rear > 0.32)
})

test('all ten production powertrains: acceleration leaves rotors cold; real hard braking dissipates tyre work', async () => {
  const { default: R } = await import('@dimforge/rapier3d-compat')
  const { Car, worldForCity, idle, step } = await import('../shared/physics')
  const { ring } = await import('../shared/roads')
  await R.init()
  for (const [id, model] of models.entries()) {
    const world = worldForCity()
    try {
      const c = new Car(world, stock(id), ring.at(0))
      const h = new DriveFinish()
      const wet = id % 2
      const tick = (braking: boolean) => {
        c.before({ ...idle, gas: +!braking, brake: +braking }, wet)
        world.step()
        c.after()
        h.step(
          step,
          c.resetSerial,
          c.speed,
          c.rpm,
          c.braking,
          c.tires[0].fx + c.tires[1].fx,
          c.tires[2].fx + c.tires[3].fx,
          c.spec.kg,
          c.slip,
          wet,
          wet,
          Math.max(...c.water),
          c.loads.some((x) => x > 1),
        )
      }
      for (let i = 0; i < 1700 && c.speed < 24; i++) tick(false)
      assert.ok(c.speed > 16, model.shape)
      assert.equal(h.front + h.rear, 0)
      for (let i = 0; i < 500 && c.speed > 0.5; i++) tick(true)
      assert.ok(h.front > 0.05 && h.rear > 0.02, model.shape + ' unexpectedly cold ' + [h.front, h.rear])
      if (wet) assert.ok(h.water > 0.6)
      else assert.equal(h.water, 0)
    } finally {
      world.free()
    }
  }
})
