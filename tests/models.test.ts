import { starterGlass } from '../src/rendering/starterGlazing'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dimensions, models, stock, wheelRadius, type Model } from '../shared/catalog'
import { variants } from '../shared/customization'
import { Tire } from '../shared/vehicle/tire'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'
import profiles from '../shared/bodyProfiles.json'
import { trafficShell } from '../src/rendering/trafficShell'

test('all car GLBs decompress into bounded geometry with independent optional parts', async () => {
  let totalBytes=0
  for (const m of models) {
    const file = await readFile(new URL('../assets/models/' + m.shape + '.glb', import.meta.url))
    const bytes = Uint8Array.from(file).buffer
    totalBytes+=bytes.byteLength
    assert.ok(bytes.byteLength < 500_000, m.name + ' packed GLB budget')
    const groups = await decodeShell(bytes, m.shape)
    for (const k of [
      'paint',
      'roof',
      'hood',
      'tint',
      'lamp',
      'frontplate',
      'wingglass',
      'mirror',
      'opal',
      'ruby',
      'tail',
      'wing1__carbon',
      'body1__paint',
      'skirts1__accent',
      'front1__accent',
      'rear1__accent',
    ]) {
      assert.ok(
        groups.some((g) => g.name === k),
        m.name + ' needs ' + k,
      )
    }
    const count = groups.reduce((n, p) => n + p.positions.length / 3, 0)
    const faces = groups.reduce((n, p) => n + p.indices.length / 3, 0)
    assert.ok(faces > 75000 && faces < 100_000, m.name + ' high-detail export triangle budget')
    assert.ok(count > 11000 && count < 65535)
    for (const p of groups) {
      checkTriangles(p, m.shape + ' ' + p.name)
      assert.equal(p.positions.length, p.normals.length)
      assert.ok(p.indices.length >= 3 && p.indices.length % 3 === 0)
      assert.ok(p.positions.every((v) => Number.isFinite(v) && Math.abs(v) < 2.7))
      for (let i = 0; i < p.positions.length; i += 3)
        assert.ok(Math.abs(p.positions[i]) < 1.22 && p.positions[i + 1] >= -0.001 && p.positions[i + 1] < 2)
    }
  }
  assert.ok(totalBytes<4_760_000, 'ten original GLBs keep the full fleet within 4.76 MB')
})

test('each short wheelbase uses the corresponding rolling circumference', () => {
  for (const [i, base] of [2.37, 2.578, 2.75].entries()) {
    const shape = models[i + 7].shape,
      t = new Tire()
    assert.ok(Math.abs(dimensions[shape][1] * 2.68 - base) < 1e-5)
    t.radius = wheelRadius(shape)
    t.roll(2 * Math.PI * t.radius)
    assert.ok(Math.abs(t.rotation - 2 * Math.PI) < 1e-6)
  }
})

function checkTriangles(g: VehicleAsset[number], label: string) {
  // Reconstruct the integer grid of the packed GLB. A valid Blender
  // triangle can collapse when two vertices quantize to the same point.
  const a = g.positions.map((v) => Math.round((v * 32767) / 3))
  const ids = g.indices
  for (let i = 0; i < ids.length; i += 3) {
    const start = ids[i] * 3,
      b = ids[i + 1] * 3,
      c = ids[i + 2] * 3
    const x = a[b] - a[start],
      y = a[b + 1] - a[start + 1],
      z = a[b + 2] - a[start + 2]
    const u = a[c] - a[start],
      v = a[c + 1] - a[start + 1],
      w = a[c + 2] - a[start + 2]
    if (x * v === y * u && x * w === z * u && y * w === z * v) assert.fail(label + ' collapsed face ' + i / 3)
  }
}

test('body dimensions, screen and wheel openings agree with the shared profiles after export', async () => {
  for (const [id, { shape }] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + shape + '.glb', import.meta.url))
    const glb = await decodeShell(Uint8Array.from(bytes).buffer, shape)
    const [sx, sz] = dimensions[shape],
      p = profiles[shape],
      r = wheelRadius(shape)
    let min = Infinity,
      max = -Infinity,
      width = 0,
      roof = 0,
      plate = 0,
      belt = Infinity,
      crown = -Infinity
    const lowering = 0.027 * (variants(id, 'height') - 1)
    const arches = new Map<number, number>()
    for (const { name, positions } of glb) {
      if (name.includes('__')) {
        let lowest = Infinity
        for (let i = 1; i < positions.length; i += 3) lowest = Math.min(lowest, positions[i] - lowering)
        assert.ok(lowest >= 0.03, shape + ' ' + name + ' ground clearance ' + lowest)
        continue
      }
      for (let i = 0; i < positions.length; i += 3) {
        const x = positions[i],
          y = positions[i + 1],
          z = positions[i + 2]
        min = Math.min(min, z)
        max = Math.max(max, z)
        if (name === 'roof') roof = Math.max(roof, y)
        if (name === 'plate') plate = Math.max(plate, y)
        if (name === 'tint' && Math.abs(x) < 0.02 && z > p.crown - 0.001) {
          belt = Math.min(belt, y)
          crown = Math.max(crown, y)
        }
        if (name !== 'paint') continue
        if (y < 0.86) width = Math.max(width, Math.abs(x) * 2 * sx)
        const dz = (Math.abs(z) - 1.34) * sz
        if (Math.abs(x) > 0.87 && Math.abs(dz) < 0.5) {
          // Maximum static lowering is 2 x 27 mm. Protect the vertical
          // side of the opening as well as its round upper half.
          const d = Math.hypot(Math.max(0, y - r - 0.054), dz)
          const key = Math.sign(x) * 2 + Math.sign(z)
          arches.set(key, Math.min(arches.get(key) ?? Infinity, d - r))
        }
      }
    }
    assert.equal(arches.size, 4, shape)
    for (const gap of arches.values()) assert.ok(gap >= -0.001 && gap < 0.11, shape + ' clearance ' + gap)
    assert.ok(Math.abs(plate - 0.073 - p.plate) < 0.001, shape + ' plate')
    const fit = starterGlass(shape)
    const screenY = (v: number) =>
      p.belt * (1 - v) +
      (p.height - 0.036 - p.front_drop) * v +
      p.lift * Math.sin(Math.PI * v) +
      0.03 +
      0.015 * v
    assert.ok(Math.abs(belt - screenY(fit?.sill ?? 0)) < 0.001, shape + ' windshield sill')
    assert.ok(Math.abs(crown - screenY(1 - (fit?.header ?? 0))) < 0.001, shape + ' upper windshield')
    const sizes: Partial<Record<Model['shape'], number[]>> = {
      yarix: [3.62, 1.66, 1.5],
      volf: [4.206, 1.759, 1.58],
      verto: [4.36, 1.77, 1.62],
    }
    const target = sizes[shape]
    if (target) {
      const body = [(max - min) * sz, width, roof]
      body.forEach((value, i) => assert.ok(Math.abs(value - target[i]) < 0.035, shape + ' proportion ' + i))
    }
    for (const far of [false, true]) {
      const m = trafficShell(stock(id), far)
      const pos = m.body.pos
      let front = -Infinity,
        rear = Infinity,
        h = 0
      for (let i = 0; i < pos.length; i += 3) {
        front = Math.max(front, pos[i + 2])
        rear = Math.min(rear, pos[i + 2])
        h = Math.max(h, pos[i + 1])
      }
      assert.ok(Math.abs(roof - h) < 0.098, shape + ' LOD roof')
      assert.ok(
        Math.abs(max - front) * sz < 0.16 && Math.abs(min - rear) * sz < 0.16,
        shape + ' LOD overhangs',
      )
      if (!far) {
        assert.ok(m.glass.pos.length > 0 && m.labels.pos.length > 0)
        assert.ok(Math.abs((m.labels.pos[1] + m.labels.pos[7]) / 2 - p.plate) < 0.001, shape + ' LOD plate')
      }
    }
  }
})
