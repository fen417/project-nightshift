import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, type Point } from './geometry'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { settings } from '../settings'
import { vehicleGrade } from '../graphicsProfile'
import { heroWheelFace, fixedHeroBrake } from './wheelHero'
import { models, wheelRadius, type Build } from '../../shared/catalog'
import { wheelSites } from '../../shared/physics'
import type { VehiclePose } from './vehiclePose'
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
// A domed wheel centre pierced by tapered windows. Edge returns and the
// undercut follow the outer lip so the vents remain open at every rim size.
function wheelCover(m: Batch, count: number, lip: number, edge: number, paint: number) {
  const shoulder = edge - 0.04
  profile(
    m,
    [
      [lip + 0.003, edge - 0.008],
      [lip + 0.009, edge - 0.023],
      [lip + 0.009, shoulder],
    ],
    paint,
    16,
  )
  profile(
    m,
    [
      [lip + 0.013, 0.059],
      [lip + 0.019, 0.081],
      [lip + 0.02, 0.105],
    ],
    paint,
    16,
  )
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count
    const side = (t: number, sign: number, depth: number): Point => {
      const radius = 0.105 + (shoulder - 0.105) * t
      const cut = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))
      const angle = a + sign * (Math.PI / count - 0.103 * cut)
      return v(lip + 0.02 - 0.011 * t * t - depth, radius, angle)
    }
    for (let j = 0; j < 9; j++) {
      const t = 0.5 - 0.5 * Math.cos((j * Math.PI) / 9),
        u = 0.5 - 0.5 * Math.cos(((j + 1) * Math.PI) / 9)
      m.quad(side(t, 1, 0), side(t, -1, 0), side(u, -1, 0), side(u, 1, 0), paint, 16)
      for (const sign of [-1, 1])
        m.quad(side(t, sign, 0), side(u, sign, 0), side(u, sign, 0.013), side(t, sign, 0.013), gunmetal, 13)
    }
  }
}
export function tireWidth(b: Build) {
  const shape = models[b.id].shape
  const stockWidth = {
    yarix: 0.093,
    volf: 0.104,
    verto: 0.107,
    hatch: 0.111,
    sedan: 0.119,
    fastback: 0.129,
    coupe: 0.122,
    suv: 0.128,
    gt: 0.128,
    sport: 0.135,
  }[shape]
  return stockWidth + b.mods.tires * 0.003 + (b.body ? 0.011 : 0)
}
function rolling(b: Build, close = false) {
  const shape = models[b.id].shape
  const city = wheelRadius(shape) < 0.34
  const m = new Batch(),
    paint = [city ? 0xb1b9c4 : shape === 'sedan' ? 0x677283 : 0x4a5463, 0xe29d39, 0x252a33][b.rims]
  const t = tireWidth(b)
  const lip = t + 0.021
  const edge =
    b.compound === 1
      ? 0.266
      : b.compound === 2
        ? 0.218
        : shape === 'yarix'
          ? 0.211
          : city
            ? 0.222
            : shape === 'suv'
              ? 0.232
              : 0.253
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
    close ? 72 : 56,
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
  const stockSpokes = {
    yarix: 10,
    volf: 5,
    verto: 5,
    coupe: 6,
    sedan: 8,
    hatch: 5,
    fastback: 5,
    gt: 10,
    sport: 5,
    suv: 6,
  }[shape]
  const count = b.rims === 0 ? stockSpokes : b.rims === 1 ? 10 : shape === 'suv' ? 6 : 5
  const cover = b.rims === 0 && shape === 'yarix'
  const hub = cover ? lip + 0.008 : city ? 0.107 : 0.097
  profile(
    m,
    [
      [lip + 0.001, edge + 0.007],
      [lip + 0.006, edge + 0.003],
      [lip + 0.008, edge],
    ],
    b.rims === 1 ? 0xffc472 : 0xb9c4d2,
    16,
    64,
  )
  profile(
    m,
    [
      [0.072, 0.094],
      [0.078, 0.091],
      [0.079, 0.074],
      [hub, 0.059],
    ],
    gunmetal,
    13,
    40,
  )
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24
    m.beam(v(0.08, 0.078, a), v(0.08, 0.084, a), 0.0028, 0xa8adb8, 16)
  }
  if (close) heroWheelFace(m, b, lip, edge, hub, paint)
  else if (cover) wheelCover(m, count, lip, edge, paint)
  for (let j = 0; !close && !cover && j < count; j++) {
    const a = (tau * j) / count
    if (b.rims === 0 && shape === 'volf') {
      spoke(m, a, a, 0.044, edge - 0.006, hub, lip - 0.003, 0.019, 0.033, paint)
      for (const s of [-1, 1])
        spoke(
          m,
          a + s * 0.121,
          a + s * 0.109,
          0.077,
          edge - 0.014,
          hub + 0.006,
          lip + 0.001,
          0.005,
          0.008,
          0xd2d9e1,
        )
    } else if (b.rims === 0 && shape === 'verto') {
      spoke(m, a, a + 0.063, 0.048, 0.139, hub - 0.005, lip - 0.015, 0.022, 0.031, 0x8191a5)
      for (const s of [-1, 1]) {
        spoke(
          m,
          a + s * 0.156,
          a + 0.157 + s * 0.189,
          0.065,
          edge - 0.008,
          hub + 0.004,
          lip - 0.002,
          0.009,
          0.021,
          paint,
        )
      }
    } else if (b.rims === 0) {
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
    } else if (shape === 'fastback' || shape === 'suv') {
      const block = shape === 'suv'
      spoke(m, a, a, 0.049, edge - 0.009, hub, lip - 0.004, 0.018, block ? 0.044 : 0.035, paint)
      for (const s of [-1, 1]) {
        spoke(
          m,
          a + s * 0.139,
          a + s * 0.144,
          0.082,
          edge - 0.01,
          hub + 0.004,
          lip + 0.002,
          0.008,
          block ? 0.012 : 0.007,
          block ? 0x88949f : 0xc9cdd3,
        )
      }
    } else {
      const rake = shape === 'sport' ? 0.218 : 0.057
      const split = shape === 'hatch' ? 0.129 : 0.176
      const end = 0.014
      spoke(m, a, a + rake * 0.54, 0.044, 0.127, hub, lip - 0.021, 0.023, 0.031, paint)
      for (const s of [-1, 1]) {
        const a0 = a + rake * 0.45 + s * 0.129,
          a1 = a + rake + s * split
        spoke(m, a0, a1, 0.102, edge - 0.005, lip - 0.026, lip - 0.003, 0.016, end, paint)
        spoke(
          m,
          a0 + s * 0.067,
          a1 + s * 0.035,
          0.109,
          edge - 0.009,
          lip - 0.023,
          lip + 0.001,
          0.0045,
          0.005,
          0x97a4b6,
        )
      }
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
  const studs = shape === 'yarix' || shape === 'hatch' ? 4 : 5
  for (let i = 0; i < studs; i++) bolt(m, hub + 0.012, 0.045, (i * tau) / studs)
  // Tyre valve sits behind the lip, between the first two spokes.
  const valve = Math.PI / count
  m.beam(v(lip - 0.025, edge - 0.005, valve), v(lip + 0.002, edge - 0.019, valve), 0.005, bore)
  m.beam(v(lip, edge - 0.018, valve), v(lip + 0.006, edge - 0.021, valve), 0.005, 0xafbac8, 16)
  for (let s = -1; s <= 1; s++)
    m.beam([hub + 0.017, -0.009, 0.008 * s], [hub + 0.017, 0.009, 0.008 * s + 0.005], 0.0027, 0xdbe2ec, 16)
  return m
}
function caliper(b: Build) {
  const m = new Batch(),
    r = 0.178 + 0.006 * b.mods.brakes
  const color =
    b.mods.brakes === 3
      ? 0xff9b17
      : b.mods.brakes
        ? 0xff2518
        : wheelRadius(models[b.id].shape) < 0.34
          ? 0x59636d
          : 0xdf2819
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
  for (let i = 0; i < 4; i++) m.box([0.098, 0.018 - 0.011 * i, -r + 0.016], 0.006, 0.006, 0.018, 0xdecaba)
  return m
}
// Offline catalog previews reuse the exact high-detail garage geometry.
export function previewWheelMesh(build: Build) {
  return [rolling(build, true), fixedHeroBrake(build)]
}
export class WheelSet {
  private hubs: TransformNode[] = []
  private wheels: Mesh[] = []
  private caliper!: Mesh
  private low?: [VertexData, VertexData]
  private close = false
  private readonly configuration: Build
  private readonly wheelScene: Scene
  constructor(scene: Scene, root: TransformNode, b: Build, mat: Material, width: number, length: number) {
    this.configuration = structuredClone(b)
    this.wheelScene = scene
    for (const [x, z] of wheelSites) {
      const hub = new TransformNode('wheel carrier', scene)
      hub.parent = root
      const r = wheelRadius(models[b.id].shape)
      hub.position.set(x * width, r, z * length)
      hub.scaling.set(Math.sign(x) * width, r / 0.34, r / 0.34)
      const wheel = this.wheels[0]?.clone('rim', hub, true) ?? rolling(b).mesh('rim', scene, mat)
      wheel.parent = hub
      const brake = this.hubs.length
        ? this.hubs[0]
            .getChildMeshes()
            .find((m) => m.name === 'brake')!
            .clone('brake', hub, true)!
        : caliper(b).mesh('brake', scene, mat)
      if (!this.hubs.length) this.caliper = brake as Mesh
      brake.parent = hub
      this.hubs.push(hub)
      this.wheels.push(wheel)
    }
  }
  private geometry(near: boolean) {
    if (near === this.close) return
    const rim = this.wheels[0]
    if (near) {
      this.low = [
        VertexData.ExtractFromMesh(rim, true, true),
        VertexData.ExtractFromMesh(this.caliper, true, true),
      ]
      const replace = (m: Mesh, b: Batch) => {
        const d = new VertexData()
        d.positions = new Float32Array(b.pos)
        d.normals = new Float32Array(b.norm)
        d.uvs = new Float32Array(b.uv)
        d.colors = new Float32Array(b.col)
        d.indices = new Uint16Array(b.idx)
        d.applyToMesh(m)
      }
      replace(rim, rolling(this.configuration, true))
      replace(this.caliper, fixedHeroBrake(this.configuration))
    } else {
      this.low![0].applyToMesh(rim)
      this.low![1].applyToMesh(this.caliper)
      this.low = undefined
    }
    this.close = near
  }
  update(c: Car, visible: boolean, quality = vehicleGrade(settings), pose: VehiclePose = c) {
    // Race distance is always zero for the hero; use the *rendering camera*,
    // so a free photo camera far away does not render close wheel tessellation.
    const eye = this.wheelScene.activeCamera?.globalPosition
    const d2 = eye ? (eye.x - c.x) ** 2 + (eye.y - c.y) ** 2 + (eye.z - c.z) ** 2 : Infinity
    this.geometry(visible && quality >= 2 && d2 < (this.close ? 19 : 14) ** 2)
    for (let i = 0; i < 4; i++) {
      const hub = this.hubs[i]
      hub.setEnabled(visible)
      if (!visible) continue
      const radius = wheelRadius(c.spec.shape)
      hub.position.y = radius + pose.wheels[i]
      hub.scaling.y = (radius - (c.flats & (1 << i) ? 0.073 : 0)) / 0.34
      hub.rotation.y = pose.tires[i].steer
      this.wheels[i].rotation.x = pose.tires[i].rotation
    }
  }
}
