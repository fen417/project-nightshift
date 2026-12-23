import test from 'node:test'
import assert from 'node:assert/strict'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { stock, tune } from '../shared/catalog'
import type { Car } from '../shared/physics'
import { ground, roads } from '../shared/roads'
import { Batch, pt, roadLayer } from '../src/rendering/geometry'
import { WetContact } from '../src/rendering/weatherContact'
import { TyreTrails, tyreBudget } from '../src/rendering/tyreTrails'
import { LocalWeather, weatherSites } from '../src/rendering/weatherField'

function withScene(check: (scene: Scene) => void) {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  try {
    check(scene)
  } finally {
    scene.dispose()
    engine.dispose()
  }
}
function roadMesh(scene: Scene, b: Batch) {
  const mesh = new Mesh('tarmac', scene)
  mesh.setVerticesData('position', new Float32Array(b.pos))
  mesh.setIndices(b.idx)
  return mesh
}
function flat(scene: Scene, x = 0, z = 0) {
  const b = new Batch()
  for (const h of [0.0525, 0.02])
    b.quad([x - 21, h, z - 21], [x + 21, h, z - 21], [x + 21, h, z + 21], [x - 21, h, z + 21], 0)
  roadMesh(scene, b)
}
function driver(x = 0, z = 0) {
  const build = stock(0)
  return {
    x,
    z,
    yaw: 0,
    build,
    spec: tune(build),
    loads: [3400, 3400, 3400, 3400],
    speed: 45,
    groundSpeed: 45,
    lateral: 0,
    braking: false,
    tires: Array.from({ length: 4 }, () => ({ slip: 0.03 })),
    water: [0.82, 0.91, 0.85, 0.91],
  } as unknown as Car
}

test('tyre contact follows actual sloped tarmac triangles on 22 road types and the topmost crossing', () => {
  withScene((scene) => {
    const samples: number[][] = []
    for (const [ri, r] of roads.entries()) {
      const b = new Batch(),
        n = Math.ceil(r.length / 2),
        half = r.halfWidth
      for (let j = 0; j < 48; j++) {
        const p = r.at(r.length * ((j + 1) / (n + 1))),
          q = r.at(r.length * ((j + 2) / (n + 1)))
        for (let k = -3; k < 3; k++) {
          const v = (point: typeof p, i: number) => {
            const [x, , z] = pt(point, 0, (i * half) / 3)
            return [x, ground(x, z) + roadLayer(ri), z] as [number, number, number]
          }
          const a = v(p, k),
            d = v(q, k),
            c = v(q, k + 1),
            e = v(p, k + 1)
          b.quad(a, e, c, d, 0)
          for (const middle of [d, e]) samples.push(a.map((val, i) => (val + c[i] + middle[i]) / 3))
        }
      }
      roadMesh(scene, b)
    }
    flat(scene, -800, 400)
    const h = new WetContact(scene)
    for (const [x, y, z] of samples) assert.ok(h.height(x, z) >= y - 0.0001)
    assert.ok(Math.abs(h.height(-800, 400) - 0.0525) < 1e-6)
    assert.equal(h.height(6300, 6300), -Infinity)
  })
})
test('wet and dry trails reuse two render handles, respond to load, and free larger buffers when quality drops', () => {
  withScene((scene) => {
    flat(scene)
    const lamp = new Texture(null, scene) as RawTexture
    const trails = new TyreTrails(scene, lamp)
    const car = driver(),
      marks = scene.getMeshByName('tread')!,
      cloud = scene.getMeshByName('tyre mist')!
    for (const grade of [0, 3, 2, 1, 0]) {
      const budget = tyreBudget[grade]
      car.z = 0
      trails.wheel(car, 0, 1, grade)
      trails.draw(0)
      assert.equal(marks.getTotalVertices(), 4 * budget.marks)
      assert.equal(cloud.getTotalVertices(), 4 * budget.spray)
      assert.equal(scene.meshes.length, 3)
      assert.equal(scene.geometries.length, 3)
      car.z = 1
      trails.wheel(car, 0.18, 1, grade)
      trails.draw(0.18)
      assert.ok(cloud.isEnabled() && marks.isEnabled())
      const positions = marks.getVerticesData('position')!,
        motion = cloud.getVerticesData('normal')!
      for (let i = 1; i < (marks.subMeshes[0].indexCount / 6) * 12; i += 3)
        assert.ok(Math.abs(positions[i] - 0.0615) < 0.0001)
      let ballistic = 0
      for (let i = 1; i < (cloud.subMeshes[0].indexCount / 6) * 12; i += 3) if (motion[i] > 1.5) ballistic++
      assert.equal(ballistic > 0, grade >= 2)
      trails.draw(40)
      assert.ok(!marks.isEnabled() && !cloud.isEnabled())
    }
    trails.reset()
    car.loads.fill(0)
    trails.wheel(car, 0, 1, 3)
    car.loads.fill(3900)
    car.z = 2
    trails.wheel(car, 0.13, 1, 3)
    trails.draw(0.13)
    assert.ok(!marks.isEnabled() && !cloud.isEnabled())
    car.z = 3
    trails.wheel(car, 0.21, 0, 3)
    trails.draw(0.21)
    assert.ok(!marks.isEnabled() && !cloud.isEnabled())
    car.tires.forEach((w) => (w.slip = 0.5))
    car.z = 4
    trails.wheel(car, 0.29, 0, 3)
    trails.draw(0.29)
    assert.ok(marks.isEnabled() && cloud.isEnabled())
    trails.reset()
    trails.wheel(car, 0.3, 1, 3)
    car.z = 17
    trails.wheel(car, 0.36, 1, 3)
    trails.draw(0.36)
    assert.ok(!marks.isEnabled() && !cloud.isEnabled())
  })
})
test('local weather selects only nearby emitters, retaining seeded phase after leaving and re-entering', () => {
  withScene((scene) => {
    const sampler = new Texture(null, scene) as RawTexture
    const weather = new LocalWeather(scene, sampler, sampler)
    const sites = weatherSites(),
      p = sites.find((s) => s.kind === 0)!
    assert.deepEqual(new Set(sites.map((s) => s.debris).filter(Boolean)), new Set(['leaf', 'paper', 'silt']))
    const eye = new Vector3(p.x, p.y + 1.5, p.z)
    weather.update(eye, 1, 0.52, 0.87, 0.14, 3, true)
    const mesh = scene.getMeshByName('weather wisps')!
    assert.ok(mesh.isEnabled())
    const count = mesh.subMeshes[0].indexCount
    assert.ok(count > 0 && count < mesh.getTotalIndices())
    const first = Array.from(mesh.getIndices()!).slice(0, count)
    weather.update(new Vector3(6200, 200, 6200), 2, 0.52, 0.87, 0.14, 3, true)
    assert.equal(mesh.isEnabled(), false)
    weather.update(eye, 3, 0.52, 0.87, 0.14, 3, true)
    assert.equal(scene.getMeshByName('weather wisps'), mesh)
    assert.deepEqual(Array.from(mesh.getIndices()!).slice(0, count), first)
    weather.update(eye, 4, 0, 0, 0, 1, false)
    assert.equal(scene.getMeshByName('weather wisps'), null)
    weather.update(eye, 5, 0, 0, 0, 0, true)
    assert.equal(scene.getMeshByName('weather wisps'), null)
  })
})
