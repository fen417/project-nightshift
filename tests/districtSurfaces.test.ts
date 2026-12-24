import assert from 'node:assert/strict'
import test from 'node:test'
import { FromHalfFloat } from '@babylonjs/core/Misc/halfFloat'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { CityMeshCandidates } from '../src/rendering/meshCandidates'
import { adaptScale, renderScale } from '../src/rendering/renderBudget'
import {
  aggregateMap,
  bakeSurface,
  directions,
  probeMap,
  probeLeft,
  probeSouth,
  probeSpan,
} from '../src/rendering/surfaceBake'
import { packedNormals, packedPalette } from '../src/rendering/geometry'
import { GroundLight, atlasSize } from '../src/rendering/groundLight'
import { rimPoint } from '../src/rendering/scenery/horizon'
import { gully } from '../src/rendering/scenery/windViaduct'
import { standSites } from '../src/rendering/scenery/treeLine'
import { terrainBed } from '../src/rendering/scenery/taigaTerrain'
import { clearance, terrainPoint } from '../src/rendering/streetscape'
import { roads } from '../shared/roads'

test('periodic aggregate has balanced slope, bounded roughness and no height discontinuity at the seam', () => {
  const n = 256
  const a = aggregateMap(n)
  assert.deepEqual(a, aggregateMap(n))
  assert.equal(a.length, n * n * 4)
  const bias = [0, 0],
    range = [255, 0]
  let internal = 0,
    seam = 0
  for (let j = 0; j < a.length; j += 4) {
    for (let k = 0; k < 2; k++) bias[k] += a[j + k] - 128
    range[0] = Math.min(range[0], a[j + 2])
    range[1] = Math.max(range[1], a[j + 2])
    if (j % (4 * n) === 0) seam += Math.abs(a[j + 3] - a[j + 4 * n - 1])
    else internal += Math.abs(a[j + 3] - a[j - 1])
  }
  assert.ok(bias.every((v) => Math.abs(v) / (n * n) < 0.1))
  assert.ok(range[0] < 99 && range[1] > 168)
  assert.ok(seam / n < (1.55 * internal) / (n * (n - 1)))
  assert.deepEqual(bakeSurface({ size: 0, cells: 0, lamps: new Float32Array() }), {
    aggregate: undefined,
    probes: undefined,
  })
})

test('probe pages preserve direction, hue and a common diffuse channel with no wrapping at map boundaries', () => {
  const n = 96,
    step = probeSpan / n,
    j = 47,
    page = n * n * 4
  const base = 4 * (j * n + j)
  const tex = probeMap(
    n,
    new Float32Array([probeLeft + (j + 1.5) * step, probeSouth + (j + 0.5) * step, 0xf73613, 8]),
  )
  assert.equal(tex.length, page * directions)
  assert.ok(tex[base] > tex[base + 1] && tex[base + 1] > tex[base + 2])
  assert.ok(tex[base] > tex[base + page] && tex[base + page * 4] === 0)
  assert.ok(tex[base + 3] > 0)
  for (let i = 0; i < directions; i++) {
    assert.equal(tex[base + i * page + 3], tex[base + 3])
    assert.equal(tex[i * page], 0)
  }
})
test('the smaller lighting atlas is rebuilt from exact placements, including ambient occlusion', () => {
  const light = new GroundLight(320)
  light.spot({ x: 17, z: 19, yaw: -0.74 }, 21, 28, 0xffca7b, 0.7, 0.63)
  const original = light.pixels.slice()
  light.resize(96)
  assert.equal(light.pixels.byteLength, 96 * 96 * 4)
  light.resize(320)
  assert.deepEqual(light.pixels, original)
  assert.equal(atlasSize(3, 2048), 2048)
  assert.ok(atlasSize(0, 4096) < atlasSize(2, 4096))
})
test('static colour packing round-trips every signal and material id without losing a byte', () => {
  const list = Array.from({ length: 256 }, (_, i) => [i / 255, (255 - i) / 255, 0, i]).flat()
  const gpu = packedPalette(list)
  for (let i = 0; i < 256; i++) {
    assert.equal(Math.round(FromHalfFloat(gpu[i * 4]) * 255), i)
    assert.equal(Math.round(FromHalfFloat(gpu[i * 4 + 1]) * 255), 255 - i)
    assert.equal(FromHalfFloat(gpu[i * 4 + 3]), i)
  }
  const ns = packedNormals([0, -1, 0, 0.707, 0.707, 0])
  assert.deepEqual([...ns], [0, -127, 0, 0, 90, 90, 0, 0])
})
test('dynamic scale can recover the target even on an oversize display without oscillation', () => {
  for (let g = 0; g <= 3; g++) {
    const base = renderScale(g, 3840, 2160, 8192)
    const slow = adaptScale(g, base, base, 41)
    assert.ok(slow > base)
    assert.equal(adaptScale(g, base, slow, g ? 18 : 27), slow)
    assert.equal(adaptScale(g, base, base, 10), base)
    let value = slow
    for (let i = 0; i < 8; i++) value = adaptScale(g, base, value, 10)
    assert.equal(value, base)
  }
})
test('the distant terrain closes every tile seam and corner and clears the cable span below the road', () => {
  for (const side of [0, 1, 2, 3])
    for (let i = 0; i <= (side < 2 ? 216 : 240); i++) {
      const [x, y, z] = rimPoint(side, i, 0)
      assert.equal(terrainPoint(x, z), y)
      // The terrain now has one additional southern tile row. Check the actual
      // boundary coordinates, not just height equality at an arbitrary point.
      if (side === 0) assert.equal(z, -1920)
      if (side === 1) assert.equal(z, 1920)
      if (side === 2) assert.equal(x, -1536)
      if (side === 3) assert.equal(x, 1920)
    }
  for (const width of [0, 45, 110, 248, 462, 690, 920]) {
    assert.deepEqual(rimPoint(0, 0, width), rimPoint(2, 0, width))
    assert.deepEqual(rimPoint(0, 216, width), rimPoint(3, 0, width))
    assert.deepEqual(rimPoint(1, 0, width), rimPoint(2, 240, width))
    assert.deepEqual(rimPoint(1, 216, width), rimPoint(3, 240, width))
  }
  for (const s of [206, 302]) {
    const { x, z } = roads[19].at(s)
    assert.ok(gully(x, z) > 22)
  }
  for (const [ri, r] of roads.entries())
    if (ri !== 19)
      for (let s = 0; s < r.length; s += 8) {
        const { x, z } = r.at(s)
        assert.equal(gully(x, z), 0)
      }
})
test('thin instance stands cross the actual rendered ground and exclude all vehicle corridors', () => {
  const tiles = standSites()
  assert.ok(tiles.size > 2)
  for (const data of tiles.values()) {
    for (let i = 0; i < data.length; i += 16) {
      const [x, y, z] = data.slice(i + 12, i + 15)
      assert.ok(clearance({ x, z, yaw: 0 }) > 100)
      assert.ok(Math.abs(y - terrainBed(x, z) + 0.36) < 1e-5)
      assert.ok(data[i + 5] >= 10 && data[i + 5] <= 21)
    }
  }
})
test('changing a parent propagates visibility to dynamic children and releases every disposed slot', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  try {
    const car = new TransformNode('parent', scene),
      wheel = new Mesh('child', scene),
      street = new Mesh('street', scene)
    wheel.parent = car
    const set = new CityMeshCandidates(scene)
    set.register(street)
    assert.equal(set.count, 1)
    car.setEnabled(false)
    assert.equal(set.count, 0)
    set.visible(street, true)
    car.setEnabled(true)
    assert.equal(set.count, 2)
    car.dispose()
    assert.equal(set.count, 1)
    street.dispose()
    assert.equal(set.count, 0)
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
