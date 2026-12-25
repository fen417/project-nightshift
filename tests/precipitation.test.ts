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

test('six wet sets of wheels: sparse writes reproduce the full CPU ring, including wrap and restart', () => {
  withScene(scene => {
    flat(scene)
    const e = scene.getEngine(), trails = new TyreTrails(scene)
    const cars = Array.from({length: 6}, (_, i) => driver((i - 2.5) * 3, 0))
    cars.forEach(c => {c.tires.forEach(w => {w.slip = .65}); trails.wheel(c, 0, 1, 2)})
    const refs = ['tread','tyre mist'].flatMap(name => {
      const mesh = scene.getMeshByName(name)!
      return (name === 'tread' ? ['position','color'] : ['position','color','normal']).map(kind => {
        const vb = mesh.getVertexBuffer(kind)!, cpu = vb.getData() as Float32Array
        return { buffer:vb.getBuffer(), cpu, gpu:cpu.slice(), writes:0 }
      })
    })
    let bytes = 0, legacyBytes = 0, offsets = 0
    const original = e.updateDynamicVertexBuffer
    e.updateDynamicVertexBuffer = function(buffer, data, offset=0) {
      const ref = refs.find(r => r.buffer === buffer)
      if (ref) {
        assert.ok(data instanceof Float32Array)
        ref.gpu.set(data, offset / 4)
        ref.writes++
        bytes += data.byteLength
        if(offset) offsets++
      }
    }
    try {
      for(let j=1;j<=180;j++){
        if(j===108) trails.reset()
        for (const car of cars) {
          car.z = Math.sin(j * .08) * 12
          trails.wheel(car,j*.04,1,2)
        }
        trails.draw(j*.04)
        for (const r of refs) {
          assert.deepEqual(r.gpu,r.cpu)
          if (r.writes) legacyBytes += r.cpu.byteLength
          r.writes=0
        }
      }
      assert.ok(offsets > 100, 'should write into a rotating vertex buffer')
      assert.ok(bytes > 0 && bytes < legacyBytes / 3, 'only the newly emitted span should transfer')
      console.log(JSON.stringify({fixture:'six wet cars, 180 deterministic effect frames, High',bytes,legacyBytes}))
    } finally { e.updateDynamicVertexBuffer=original }
  })
})

test('sparse weather selection uploads only the live index prefix, preserving CPU restore data', () => {
  withScene(scene => {
    const sampler = new Texture(null, scene) as RawTexture
    const weather = new LocalWeather(scene, sampler, sampler)
    const eye = weatherSites().find(s => s.kind===0)!
    const engine = scene.getEngine(), original = engine.updateDynamicIndexBuffer
    let upload: number[] = []
    engine.updateDynamicIndexBuffer = function(buffer, indices, offset) {
      upload = Array.from(indices)
      original.call(this,buffer,indices,offset)
    }
    try {
      weather.update(new Vector3(eye.x, eye.y + 1.5, eye.z),1,.52,.87,.14,3,true)
      const mesh=scene.getMeshByName('weather wisps')!
      const count=mesh.subMeshes[0].indexCount
      assert.equal(upload.length,count)
      assert.ok(count < mesh.getTotalIndices())
      assert.deepEqual(upload,Array.from(mesh.getIndices()!).slice(0,count))
      console.log(JSON.stringify({weather:'active-cell indices',active:count,total:mesh.getTotalIndices()}))
      weather.update(new Vector3(6200, 200, 6200),2,.52,.87,.14,3,true)
      assert.equal(mesh.isEnabled(),false)
      weather.update(new Vector3(eye.x, eye.y+1.5,eye.z),3,.52,.87,.14,3,true)
      assert.equal(mesh.subMeshes[0].indexCount,count)
      assert.deepEqual(upload,Array.from(mesh.getIndices()!).slice(0,count))
    } finally {engine.updateDynamicIndexBuffer=original}
  })
})
test('expired trail slots compact in physical transparency order without removing live fragments', () => {
  withScene(scene => {
    flat(scene)
    const trails = new TyreTrails(scene)
    const cars = Array.from({length:6},(_,i)=>driver((i-2.5)*3,0))
    cars.forEach(c=>{c.tires.forEach(w=>w.slip=.65);trails.wheel(c,0,.6,2)})
    for(let j=1;j<=160;j++){
      for(const c of cars){c.z=Math.sin(j*.08)*12;trails.wheel(c,j*.04,.6,2)}
      trails.draw(j*.04)
    }
    const cloud=scene.getMeshByName('tyre mist')!, colors=cloud.getVerticesData('color')!
    const original=Array.from(cloud.getIndices()!), span=tyreBudget[2].spray
    assert.equal(original.length,span*6)
    const initial=cloud.subMeshes[0].indexCount
    let observed=false
    for(const t of [6.65,6.85,7.05,7.2,7.4]){
      trails.draw(t)
      if(!cloud.isEnabled())continue
      const count=cloud.subMeshes[0].indexCount, indices=Array.from(cloud.getIndices()!).slice(0,count)
      const visible=new Set<number>()
      for(let i=0;i<indices.length;i+=6){
        const slot=indices[i]/4
        assert.ok(Number.isInteger(slot)&&slot>=0&&slot<span)
        if(i>0)assert.ok(indices[i]>indices[i-6], 'original physical ring order changed')
        assert.deepEqual(indices.slice(i,i+6),[slot*4,slot*4+1,slot*4+2,slot*4,slot*4+2,slot*4+3])
        visible.add(slot)
      }
      let expected=0
      for(let i=0;i<span;i++){
        const k=i*16,age=Math.fround(Math.fround(t)-colors[k])
        if(colors[k+1]>.001 && age>=0 && age<colors[k+2]){
          expected++
          assert.ok(visible.has(i),'compaction removed a potentially visible spark')
        }
      }
      if(count<initial*.75 && expected>0){
        observed=true
        console.log(JSON.stringify({trail:'six wet cars, expired partial ring',at:t,beforeIndices:initial,afterIndices:count,live:expected}))
      }
    }
    assert.ok(observed,'must show a non-empty, substantially shortened index ring')
    // A backwards seek and a reset must retain/reintroduce earlier slots exactly.
    trails.draw(6.4)
    assert.ok(cloud.isEnabled())
    trails.reset()
    cars.forEach(c=>{c.z=0;trails.wheel(c,0,.6,2)})
    cars.forEach(c=>{c.z=1;trails.wheel(c,.2,.6,2)})
    trails.draw(.2)
    const restarted=Array.from(cloud.getIndices()!).slice(0,cloud.subMeshes[0].indexCount)
    assert.ok(restarted.length>0)
    assert.deepEqual(restarted,original.slice(0,restarted.length),'restart did not restore original index order')
  })
})
