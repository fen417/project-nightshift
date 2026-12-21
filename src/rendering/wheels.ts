import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, type Point } from './geometry'
import type { Build } from '../../shared/catalog'
import { wheelSites } from '../../shared/physics'
import type { Car } from '../../shared/physics'

const tau = Math.PI * 2
const rubber = 0x111520,
  bore = 0x090c12,
  gunmetal = 0x48515f
const v = (x: number, r: number, a: number): Point => [x, Math.sin(a) * r, Math.cos(a) * r]
type Section = [number, number]
function profile(m: Batch, path: Section[], color: number, mode: number, n = 56, smooth = true) {
  const normal = (j: number, angle: number) => {
    const [x, r] = path[Math.min(path.length - 1, j + 1)],
      [x0, r0] = path[Math.max(0, j - 1)]
    const length = Math.hypot(x - x0, r - r0) || 1
    return v((r - r0) / length, (x0 - x) / length, angle)
  }
  for (let j = 0; j < path.length - 1; j++) {
    const [x, r] = path[j],
      [u, h] = path[j + 1]
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n
      m.quad(v(x, r, a), v(u, h, a), v(u, h, b), v(x, r, b), color, mode)
      if (smooth)
        m.norm.splice(
          m.norm.length - 12,
          12,
          ...normal(j, a),
          ...normal(j + 1, a),
          ...normal(j + 1, b),
          ...normal(j, b),
        )
    }
  }
}
function spoke(
  m: Batch,
  at: number,
  to: number,
  r: number,
  h: number,
  x0: number,
  x1: number,
  w0: number,
  w1: number,
  color: number,
) {
  const points = (d: number, inset: number) =>
    [
      v(x0 + d, r, at - (w0 - inset) / r),
      v(x0 + d, r, at + (w0 - inset) / r),
      v(x1 + d, h, to + (w1 - inset) / h),
      v(x1 + d, h, to - (w1 - inset) / h),
    ] as [Point, Point, Point, Point]
  const face = points(0.004, 0.0035),
    edge = points(0, 0),
    rear = points(-0.025, 0)
  m.quad(...face, color, 16)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.quad(face[i], edge[i], edge[j], face[j], color, 16)
    m.quad(edge[i], rear[i], rear[j], edge[j], gunmetal, 13)
  }
}
function bolt(m: Batch, x: number, r: number, angle: number) {
  const point = (i: number, d: number, rad: number): Point => [
    x + d,
    r * Math.sin(angle) + rad * Math.sin((tau * i) / 6),
    r * Math.cos(angle) + rad * Math.cos((tau * i) / 6),
  ]
  for (let i = 0; i < 6; i++) {
    m.quad(
      point(i, -0.011, 0.012),
      point(i + 1, -0.011, 0.012),
      point(i + 1, 0.003, 0.008),
      point(i, 0.003, 0.008),
      bore,
    )
    m.quad(
      point(i, 0.003, 0.008),
      point(i + 1, 0.003, 0.008),
      point(i + 1, 0.004, 0.005),
      point(i, 0.004, 0.005),
      0xadb6c3,
      16,
    )
    m.quad(
      point(i, 0.004, 0.005),
      point(i + 1, 0.004, 0.005),
      point(i + 1, 0.004, 0.0003),
      point(i, 0.004, 0.0003),
      gunmetal,
    )
  }
}
function rolling(b: Build) {
  const m = new Batch(),
    paint = [0xabb3be, 0xd79948, 0x383d49][b.rims]
  const t = 0.125 + b.mods.tires * 0.004 + (b.body ? 0.015 : 0)
  const lip = t + 0.021
  const edge = b.compound === 1 ? 0.249 : b.compound === 2 ? 0.218 : 0.237
  // A single revolved casing, including its shoulder, bead seat, lip and inner barrel.
  profile(
    m,
    [
      [-t, 0.215],
      [-t - 0.01, 0.29],
      [-t - 0.002, 0.318],
      [-t + 0.012, 0.335],
      [-t + 0.04, 0.34],
      [t - 0.04, 0.34],
      [t - 0.012, 0.335],
      [t + 0.002, 0.318],
      [t + 0.014, 0.298],
      [t + 0.018, 0.263],
      [t + 0.018, edge - 0.006],
    ],
    rubber,
    19,
  )
  profile(
    m,
    [
      [t + 0.014, 0.305],
      [t + 0.016, 0.299],
      [t + 0.018, 0.295],
    ],
    0x252a31,
    0,
  )
  profile(
    m,
    [
      [lip - 0.006, edge + 0.009],
      [lip, edge + 0.008],
      [lip + 0.007, edge],
      [lip + 0.003, edge - 0.007],
      [lip - 0.012, edge - 0.009],
    ],
    paint,
    16,
  )
  profile(
    m,
    [
      [lip - 0.012, edge - 0.009],
      [-0.105, edge - 0.009],
      [-0.105, 0.012],
    ],
    bore,
    0,
    44,
    false,
  )
  // Rotor turns with the axle. Calliper stays on the steering knuckle.
  const disc = 0.177 + 0.006 * b.mods.brakes
  profile(
    m,
    [
      [0.056, disc - 0.003],
      [0.065, disc],
      [0.074, disc - 0.004],
      [0.074, 0.079],
    ],
    0x757c84,
    18,
    52,
    false,
  )
  profile(
    m,
    [
      [0.075, 0.086],
      [0.086, 0.077],
      [0.087, 0],
    ],
    gunmetal,
    13,
    30,
  )
  const count = [6, 10, 5][b.rims]
  const hub = 0.112
  for (let j = 0; j < count; j++) {
    const a = (tau * j) / count
    if (b.rims === 0) {
      spoke(m, a, a + 0.039, 0.036, 0.123, hub, lip - 0.014, 0.018, 0.022, paint)
      for (const side of [-1, 1])
        spoke(
          m,
          a + side * 0.065,
          a + side * 0.236,
          0.113,
          edge - 0.006,
          lip - 0.014,
          lip - 0.004,
          0.013,
          0.01,
          paint,
        )
    } else if (b.rims === 1) {
      for (const side of [-1, 1])
        spoke(m, a, a + side * 0.224, 0.045, edge - 0.009, hub, lip - 0.014, 0.009, 0.01, paint)
    } else {
      spoke(m, a, a + 0.21, 0.045, edge - 0.009, hub, lip - 0.009, 0.028, 0.04, paint)
      spoke(m, a - 0.115, a + 0.102, 0.097, edge - 0.013, hub + 0.019, lip - 0.001, 0.008, 0.009, 0xb7bfc9)
    }
  }
  profile(
    m,
    [
      [0.087, 0.066],
      [hub + 0.005, 0.063],
      [hub + 0.009, 0.057],
      [hub + 0.009, 0.029],
    ],
    paint,
    16,
    32,
    false,
  )
  profile(
    m,
    [
      [hub + 0.01, 0.03],
      [hub + 0.014, 0.027],
      [hub + 0.015, 0],
    ],
    bore,
    13,
    26,
  )
  for (let i = 0; i < 5; i++) bolt(m, hub + 0.012, 0.045, (i * tau) / 5)
  for (let s = -1; s <= 1; s++)
    m.beam([hub + 0.017, -0.009, 0.008 * s], [hub + 0.017, 0.009, 0.008 * s + 0.005], 0.0027, 0xdbe2ec, 16)
  return m
}
function caliper(b: Build) {
  const m = new Batch(),
    r = 0.178 + 0.006 * b.mods.brakes
  const color = b.mods.brakes === 3 ? 0xff9b17 : b.mods.brakes ? 0xff2518 : 0xc22e21
  for (let i = -5; i < 5; i++) {
    const a = Math.PI + i * 0.074,
      t = a + 0.074
    const ring = (h: number, x: number) => [v(x, h, a), v(x, h, t)]
    const [p, q] = ring(r + 0.011, 0.097),
      [u, w] = ring(r - 0.042, 0.097),
      [e, f] = ring(r + 0.015, 0.062)
    m.quad(p, q, w, u, color, 17)
    m.quad(p, e, f, q, color, 17)
  }
  m.box([0.098, 0, -r + 0.016], 0.007, 0.058, 0.012, 0xdecaba)
  return m
}
export class WheelSet {
  private hubs: TransformNode[] = []
  private wheels: Mesh[] = []
  constructor(scene: Scene, root: TransformNode, b: Build, mat: Material, length: number) {
    for (const [x, z] of wheelSites) {
      const hub = new TransformNode('wheel carrier', scene)
      hub.parent = root
      hub.position.set(x, 0.34, z)
      hub.scaling.set(Math.sign(x), 1, 1 / length)
      const wheel = this.wheels[0]?.clone('rim', hub, true) ?? rolling(b).mesh('rim', scene, mat)
      wheel.parent = hub
      const brake = this.hubs.length
        ? this.hubs[0]
            .getChildMeshes()
            .find((m) => m.name === 'brake')!
            .clone('brake', hub, true)!
        : caliper(b).mesh('brake', scene, mat)
      brake.parent = hub
      this.hubs.push(hub)
      this.wheels.push(wheel)
    }
  }
  update(c: Car, visible: boolean) {
    for (let i = 0; i < 4; i++) {
      const hub = this.hubs[i]
      hub.setEnabled(visible)
      if (!visible) continue
      hub.position.y = 0.34 + c.wheels[i]
      hub.rotation.y = c.tires[i].steer
      this.wheels[i].rotation.x = c.tires[i].rotation
    }
  }
}
