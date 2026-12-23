import { sideBow, starterGlass, glassRing } from '../src/rendering/starterGlazing'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dimensions, highRoof, models, stock } from '../shared/catalog'
import { TrimBatch } from '../src/rendering/keycaps'
import { Batch, type Point } from '../src/rendering/geometry'
import { decodeShell, type VehicleAsset } from '../src/rendering/glb'
import { cabin } from '../src/rendering/interior'
import { enclosure, cabinMirror } from '../src/rendering/cabinShell'
import { seats } from '../src/rendering/seats'
import { dashboard } from '../src/rendering/dashboard'
import {
  steeringPose,
  displays,
  cameraHeights,
  inspectionEye,
  baseHeight,
} from '../src/rendering/cabinLayout'
import { armPose, handwheelAngle } from '../src/rendering/driver'
import profiles from '../shared/bodyProfiles.json'
import bow from '../shared/glazing.json'

// Measure the actual packed GLB, including the rear taper applied in
// Blender. A grid avoids comparing every cabin vertex to every triangle.
function canopy(mesh: VehicleAsset, axis: 'up' | 'back' = 'up', frontFrame?: keyof typeof profiles) {
  type Face = {
    x: number
    y: number
    z: number
    ux: number
    uy: number
    uz: number
    vx: number
    vy: number
    vz: number
    det: number
  }
  const bins = new Map<number, Face[]>()
  const bin = (x: number) => Math.floor(x * 10)
  for (const { positions, indices, name } of mesh) {
    // At the front jamb the dashboard is covered by solid metal/frit, not tint.
    const frame =
      frontFrame && starterGlass(frontFrame) && ['paint', 'black', 'rubber'].includes(name)
        ? profiles[frontFrame]
        : undefined
    if (name !== 'tint' && name !== 'roof' && !frame) continue
    const p = axis === 'up' ? positions : positions.slice()
    if (axis === 'back') {
      for (let i = 0; i < p.length; i += 3) {
        p[i + 1] = -positions[i + 2]
        p[i + 2] = positions[i + 1]
      }
    }
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i] * 3,
        b = indices[i + 1] * 3,
        c = indices[i + 2] * 3
      if (
        frame &&
        [a, b, c].some(
          (i) =>
            p[i + 1] < frame.belt - 0.005 ||
            p[i + 2] < frame.crown - 0.005 ||
            p[i + 2] >
              frame.screen +
                (frontFrame === 'verto' ? bow.vertoCowl * Math.max(0, 1 - (p[i] / 0.84) ** 2) : 0) +
                0.005 ||
            Math.abs(p[i]) > 0.87,
        )
      )
        continue
      const x = p[a],
        y = p[a + 1],
        z = p[a + 2],
        ux = p[b] - x,
        uy = p[b + 1] - y,
        uz = p[b + 2] - z,
        vx = p[c] - x,
        vy = p[c + 1] - y,
        vz = p[c + 2] - z
      const det = ux * vz - uz * vx
      if (Math.abs(det) < 1e-10) continue
      const face = { x, y, z, ux, uy, uz, vx, vy, vz, det }
      for (let k = bin(Math.min(x, p[b], p[c])); k <= bin(Math.max(x, p[b], p[c])); k++)
        for (let j = bin(Math.min(z, p[b + 2], p[c + 2])); j <= bin(Math.max(z, p[b + 2], p[c + 2])); j++) {
          const id = k * 100 + j
          if (!bins.has(id)) bins.set(id, [])
          bins.get(id)!.push(face)
        }
    }
  }
  return (x: number, z: number) => {
    let y = -Infinity
    for (const t of bins.get(bin(x) * 100 + bin(z)) ?? []) {
      const a = x - t.x,
        b = z - t.z
      const u = (a * t.vz - b * t.vx) / t.det,
        v = (b * t.ux - a * t.uz) / t.det
      if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) y = Math.max(y, t.y + t.uy * u + t.vy * v)
    }
    return y
  }
}

function minimum(pos: number[], ceiling: ReturnType<typeof canopy>) {
  let gap = Infinity,
    vertex = 0
  for (let i = 0; i < pos.length; i += 3) {
    const room = ceiling(pos[i], pos[i + 2]) - pos[i + 1]
    if (room < gap) {
      gap = room
      vertex = i
    }
  }
  return {
    gap,
    at: pos
      .slice(vertex, vertex + 3)
      .map((x) => x.toFixed(3))
      .join(','),
  }
}

function checkGeometry(part: Batch, name: string) {
  const count = part.pos.length / 3
  assert.ok(count > 0 && count < 65536, name + ' fits in a 16-bit mesh')
  assert.equal(part.col.length, count * 4)
  assert.equal(part.uv.length, count * 2)
  assert.equal(part.norm.length, count * 3)
  assert.ok(
    [part.pos, part.norm, part.col, part.uv].every((values) => values.every(Number.isFinite)),
    name + ' finite values',
  )
  assert.ok(
    part.idx.every((i) => Number.isInteger(i) && i >= 0 && i < count),
    name + ' indices',
  )
  assert.equal(part.idx.length % 3, 0)
  for (let i = 0; i < part.norm.length; i += 3) {
    const length = Math.hypot(part.norm[i], part.norm[i + 1], part.norm[i + 2])
    if (Math.abs(length - 1) > 1e-5) assert.fail(name + ' invalid normal at vertex ' + i / 3)
  }
  for (let i = 0; i < part.idx.length; i += 3) {
    const a = part.idx[i] * 3,
      b = part.idx[i + 1] * 3,
      c = part.idx[i + 2] * 3,
      p = part.pos
    const ux = p[b] - p[a],
      uy = p[b + 1] - p[a + 1],
      uz = p[b + 2] - p[a + 2],
      vx = p[c] - p[a],
      vy = p[c + 1] - p[a + 1],
      vz = p[c + 2] - p[a + 2]
    const area = Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    if (area < 1e-15) assert.fail(name + ' degenerate triangle at ' + i / 3)
  }
}
test('cabin mesh attributes, switch labels and upholstery are valid on all ten chassis', () => {
  for (const [id, { shape }] of models.entries()) {
    const { inside, wheelIn } = cabin(stock(id))
    checkGeometry(inside, shape + ' interior')
    checkGeometry(wheelIn, shape + ' steering')
    for (let k = 0; k < wheelIn.pos.length; k += 3) {
      const radius = Math.hypot(wheelIn.pos[k], wheelIn.pos[k + 1])
      if (radius > 0.198) assert.fail(shape + ' steering protrusion ' + radius)
    }
    assert.ok(inside.legends.length <= (shape === 'sedan' ? 15 : 32), shape + ' key legends exceed atlas')
    for (const gear of 'PRND')
      assert.ok(
        inside.legends.some((k) => k.text === gear),
        shape + ' selector ' + gear,
      )
    for (const key of inside.legends) assert.ok(key.text.length && key.corners.flat().every(Number.isFinite))
  }
})

test('interior trim stays under the glazing and forward of the tailgate', async () => {
  for (const [id, { shape }] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + shape + '.glb', import.meta.url))
    const mesh = await decodeShell(Uint8Array.from(bytes).buffer, shape)
    const mirror = cabinMirror(shape)
    checkGeometry(mirror, shape + ' mirror')
    const roof = canopy(mesh),
      back = canopy(mesh, 'back')
    const trim = new Batch(),
      p = profiles[shape]
    enclosure(trim, shape, cabin(stock(id)).raised, 0)
    trim.pos.push(...mirror.pos)
    // Where a pillar sticks out far enough, a vertical ray can miss the
    // glass completely. Cast a second ray along the car above the belt line.
    let above = 0,
      behind = 0
    for (let k = 0; k < trim.pos.length; k += 3) {
      const x = trim.pos[k],
        y = trim.pos[k + 1],
        z = trim.pos[k + 2]
      if (y < p.belt - 0.05) continue
      const top = roof(x, z)
      if (Number.isFinite(top)) {
        above++
        if (top - y < 0.002) assert.fail(shape + ' trim through glass at ' + [x, y, z])
      }
      if (z > -0.55 || y < p.belt + p.kick + 0.002) continue
      const rear = back(x, y)
      if (rear < 0.1) continue
      behind++
      if (rear + z < 0.008) assert.fail(shape + ' trim through rear glass at ' + [x, y, z])
    }
    assert.ok(above > 500 && behind > 100, shape + ' missing glazing')
  }
})

test('seat rows, steering wheel and dashboard stay inside the packed GLB', async () => {
  for (const [id, { shape }] of models.entries()) {
    const bytes = await readFile(new URL('../assets/models/' + shape + '.glb', import.meta.url))
    const mesh = await decodeShell(Uint8Array.from(bytes).buffer, shape)
    const glassSurface = canopy(mesh)
    const ceiling = canopy(mesh, 'up', shape)
    const { raised, wheelIn } = cabin(stock(id))
    const fits = (pos: number[], tolerance: number, part: string) => {
      const { gap, at } = minimum(pos, ceiling)
      assert.ok(Number.isFinite(gap) && gap > tolerance, shape + ' ' + part + ' gap ' + gap + ' at ' + at)
    }
    const upholstery = new Batch()
    seats(upholstery, shape, raised)
    fits(upholstery.pos, 0.06, 'seats')
    const dash = new Batch(),
      p = profiles[shape]
    dashboard(dash, shape, 0)
    // Exclude the lower bulkhead where it passes under the bonnet.
    const pad: number[] = []
    for (let i = 0; i < dash.pos.length; i += 3) {
      const x = dash.pos[i],
        y = dash.pos[i + 1] + raised,
        z = dash.pos[i + 2]
      const scuttle = p.screen + (shape === 'verto' ? bow.vertoCowl * Math.max(0, 1 - (x / 0.84) ** 2) : 0)
      if (y > p.belt - 0.2 && z < scuttle) pad.push(x, y, z)
    }
    fits(pad, 0.003, 'dashboard')
    const rack = steeringPose(shape),
      [w, l] = dimensions[shape],
      a = rack.angle
    for (const lock of [-0.65, 0, 0.65]) {
      const angle = handwheelAngle(lock),
        wheel: number[] = []
      for (let i = 0; i < wheelIn.pos.length; i += 3) {
        const x = wheelIn.pos[i],
          y = wheelIn.pos[i + 1],
          z = wheelIn.pos[i + 2]
        const u = x * Math.cos(angle) - y * Math.sin(angle),
          v = x * Math.sin(angle) + y * Math.cos(angle)
        wheel.push(
          rack.x + u / w,
          rack.y + v * Math.cos(a) - z * Math.sin(a),
          rack.z + (z * Math.cos(a) + v * Math.sin(a)) / l,
        )
      }
      fits(wheel, 0.08, 'wheel')
    }
    // The wiper shader samples this same curved glass section. Avoid the
    // unquantised lower boundary, which may fall just outside the first bin.
    for (let j = 1; j <= 16; j++) {
      for (const across of [-0.8, -0.4, 0, 0.4, 0.8]) {
        const fit = starterGlass(shape)
        // Sample the whole CLEAR aperture, not the painted header or wiper well.
        // Keep a small inward tolerance at the export quantization boundary.
        const [u, v] = fit ? glassRing(fit, across, (j - 0.25) / 16) : [across, j / 16]
        const axis = p.screen + (p.crown - p.screen) * v
        const base = (highRoof(shape) ? 0.834 : 0.81) + 0.016 * Math.exp(-((axis + 0.55) ** 2))
        const width = base * (1 - v) + p.roof_width * v + sideBow(shape) * Math.sin(Math.PI * v)
        const f = 1 - u * u
        const z =
          axis +
          f * (bow.front * Math.sin(Math.PI * v) + (shape === 'verto' ? bow.vertoCowl * (1 - v) ** 2 : 0))
        const y =
          p.belt * (1 - v) +
          (p.height - 0.036 - p.front_drop) * v +
          p.lift * Math.sin(Math.PI * v) +
          f * (0.03 + 0.015 * v)
        const sampled = glassSurface(width * u, z)
        assert.ok(
          Math.abs(sampled - y) < 0.001,
          shape + ' wiper contact ' + u + ' ' + j + ' ' + sampled + ' ' + y,
        )
      }
    }
  }
})

test('both wrists stay attached and on their own side throughout the visual steering range', () => {
  const neutral = armPose(1, 0)
  let last = -Infinity
  for (let i = -70; i <= 70; i++) {
    const turn = handwheelAngle(-i / 100)
    assert.ok(turn > last && Math.abs(turn) < 1.05)
    last = turn
    for (const side of [-1, 1]) {
      const pose = armPose(side, turn)
      assert.ok(pose.wx * side > 0.06 && pose.length > 0.36 && pose.length < 0.56)
      assert.ok(Math.abs(Math.hypot(pose.wx, pose.wy) - Math.hypot(neutral.wx, neutral.wy)) < 1e-8)
      assert.equal(pose.wz, neutral.wz)
      assert.ok(Object.values(pose).every(Number.isFinite))
      const opposite = armPose(-side, -turn)
      assert.ok(Math.abs(pose.wx + opposite.wx) + Math.abs(pose.wy - opposite.wy) < 1e-8)
    }
  }
})

// Test an unobstructed line from each display to the driver. Intersect the
// static dashboard in its own frame so a bezel growing over a display is caught
// even when the screen is only partly hidden.
function blocked(m: Batch, eye: Point, p: Point) {
  const [x, y, z] = eye,
    dx = p[0] - x,
    dy = p[1] - y,
    dz = p[2] - z
  const idx = m.idx,
    v = m.pos
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3,
      b = idx[i + 1] * 3,
      c = idx[i + 2] * 3
    if (v[a + 2] > p[2] && v[b + 2] > p[2] && v[c + 2] > p[2]) continue
    const ux = v[b] - v[a],
      uy = v[b + 1] - v[a + 1],
      uz = v[b + 2] - v[a + 2],
      vx = v[c] - v[a],
      vy = v[c + 1] - v[a + 1],
      vz = v[c + 2] - v[a + 2]
    const nx = dy * vz - dz * vy,
      ny = dz * vx - dx * vz,
      nz = dx * vy - dy * vx
    const det = ux * nx + uy * ny + uz * nz
    if (Math.abs(det) < 1e-12) continue
    const qx = x - v[a],
      qy = y - v[a + 1],
      qz = z - v[a + 2]
    const u = (qx * nx + qy * ny + qz * nz) / det
    if (u < 0 || u > 1) continue
    const rx = qy * uz - qz * uy,
      ry = qz * ux - qx * uz,
      rz = qx * uy - qy * ux
    const w = (rx * dx + ry * dy + rz * dz) / det
    if (w < 0 || u + w > 1) continue
    const t = (rx * vx + ry * vy + rz * vz) / det
    if (t > 0 && t < 0.99999) return [v[a], v[a + 1], v[a + 2]].map((c) => c.toFixed(3)).join(',')
  }
}
test('console mouldings leave the dashboard and active radio faces visible', () => {
  for (const { shape } of models) {
    const dash = new TrimBatch()
    dashboard(dash, shape, 0)
    const problem = []
    const all = displays(shape)
    const [eye, seat] = cameraHeights[shape]
    const position: Point = [-0.405, eye - baseHeight[shape], seat]
    for (const [key, f] of Object.entries(all)) {
      const yaw = f.yaw ?? 0
      const edges = key === 'cluster' ? 0.77 : 0.94
      for (const i of [-1, -0.5, 0, 0.5, 1]) {
        for (const j of [-1, 0, 1]) {
          const u = f.w * edges * i * 0.5,
            v = f.h * edges * j * 0.5
          const p: Point = [f.x + u * Math.cos(yaw), f.y + v, f.z - u * Math.sin(yaw)]
          const hit = blocked(dash, position, p)
          if (hit) problem.push(key + ' (' + i + ',' + j + ') ' + hit)
        }
      }
    }
    for (const {
      text,
      corners: [a, , c],
    } of dash.legends) {
      const center: Point = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2]
      const hit = blocked(dash, [inspectionEye.x, inspectionEye.y, inspectionEye.z], center)
      if (hit) problem.push('button ' + text + ' ' + hit)
    }
    assert.deepEqual(problem, [], shape + ' ' + problem.join(' | '))
  }
})
