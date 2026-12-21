import { Windscreen } from './windscreen'
import { trafficIndicator } from '../../shared/traffic'
import type { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { Vector4 } from '@babylonjs/core/Maths/math.vector'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { WheelSet } from './wheels'
import { cabin } from './interior'
import { Instruments } from './cluster'
import { Batch, RGB, type Point } from './geometry'
import type { Car } from '../../shared/physics'
import { wheelSites } from '../../shared/physics'
import { dimensions, models, highRoof, wheelRadius, type Build } from '../../shared/catalog'
import { clamp } from '../../shared/roads'
import { sign } from './cityAtlas'
import { loadAsset, buildExterior } from './modelLibrary'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
const black = 0x080c15,
  metal = 0x566173,
  red = 0xff0919,
  ice = 0xb4eaff
// Reserve the upper bits of the vehicle material code for screen-door fades.
function level(batch: Batch, lod: number) {
  for (let i = 3; i < batch.col.length; i += 4) batch.col[i] += lod * 32
}
function wheel(b: Build, side: number) {
  const m = new Batch(),
    rim = [0xb2b6c7, 0xffb465, 0x3b4053][b.rims]
  const v = (x: number, r: number, a: number): Point => [side * x, r * Math.sin(a), r * Math.cos(a)]
  const tire = 0.132 + b.mods.tires * 0.006
  const ring = (r: number, h: number, t: number, k: number, c: number, mode: number) => {
    for (let i = 0; i < 32; i++) {
      const a = (i * Math.PI) / 16,
        d = a + Math.PI / 16
      m.quad(v(h, r, a), v(h, r, d), v(k, t, d), v(k, t, a), c, mode)
    }
  }
  ring(0.34, -tire, 0.34, tire, 0x0c0f16, 0)
  ring(0.34, tire, 0.317, tire + 0.02, 0x171a23, 0)
  ring(0.317, tire + 0.02, 0.265, tire + 0.02, 0x10121b, 0)
  ring(0.265, tire + 0.02, 0.25, tire + 0.024, rim, 8)
  ring(0.25, tire + 0.024, 0.25, 0.078, black, 0)
  ring(0.25, 0.079, 0, 0.079, 0x2a3038, 0)
  ring(0.19, 0.09, 0, 0.09, 0x4d535a, 0)
  ring(0.067, 0.17, 0, 0.17, metal, 8)
  const count = [6, 9, 5][b.rims]
  for (let i = 0; i < count; i++)
    for (const s of [-1, 1]) {
      const a = (i * 2 * Math.PI) / count
      m.quad(
        v(0.156, 0.04, a),
        v(0.154, 0.04, a + s * 0.36),
        v(tire + 0.024, 0.25, a + s * 0.21),
        v(tire + 0.024, 0.25, a + s * 0.11),
        rim,
        b.rims === 0 ? 8 : 1,
      )
    }
  return m
}
function shell(b: Build) {
  const body = new Batch(),
    effects = new Batch(),
    glass = new Batch(),
    inside = new Batch(),
    labels = new Batch()
  const paint = RGB(b.paint),
    accent = RGB(b.accent)
  const shape = models[b.id].shape,
    hatch = highRoof(shape),
    muscle = shape === 'fastback',
    supercar = shape === 'sport',
    sedan = shape === 'sedan'
  const roof =
    shape === 'gt'
      ? 1.22
      : shape === 'suv'
        ? 1.68
        : supercar
          ? 1.19
          : hatch
            ? 1.53
            : sedan
              ? 1.46
              : muscle
                ? 1.32
                : 1.295
  const back = shape === 'gt' ? -1.11 : hatch ? -1.69 : sedan ? -1.21 : muscle ? -1.36 : -0.86
  const rear = hatch ? -2.02 : -2.265
  const rows = [
    rear,
    rear + 0.09,
    -1.95,
    -1.78,
    -1.64,
    -1.49,
    -1.34,
    -1.19,
    -1.04,
    -0.9,
    -0.72,
    -0.18,
    0.55,
    0.9,
    1.04,
    1.19,
    1.34,
    1.49,
    1.64,
    1.78,
    1.98,
    2.17,
    2.25,
  ].sort((a, b) => a - b)
  const rim = (z: number) => Math.abs(Math.abs(z) - 1.34)
  const section = (z: number, s: number): Point[] => {
    const d = rim(z),
      arch = d < 0.42 ? 0.33 + Math.sqrt(0.42 ** 2 - d * d) : 0.185
    const w = 0.945 + 0.056 * clamp(1 - d * 1.56) - clamp(Math.abs(z) - 1.97) * 0.38 + (b.body ? 0.035 : 0)
    const h =
      (shape === 'suv' ? 1.025 : muscle ? 0.946 : supercar ? 0.822 : 0.907) -
      clamp(z - 0.59) * 0.044 -
      clamp(z - 1.85) * 0.29 -
      clamp(-z - 2.12) * 0.17
    const sc = h - arch
    return [
      [s * (w - 0.035), arch, z],
      [s * w, arch + sc * 0.21, z],
      [s * (w - 0.015), arch + sc * 0.65, z],
      [s * (w - 0.038), h - 0.058, z],
      [s * (w - 0.125), h - 0.008, z],
      [s * (w - 0.24), h + 0.012, z],
      [0, h + 0.017, z],
    ]
  }
  for (const s of [-1, 1]) {
    for (let i = 1; i < rows.length; i++) {
      const a = section(rows[i - 1], s),
        c = section(rows[i], s)
      for (let j = 0; j < a.length - 1; j++)
        if (j < 4 || rows[i] <= -1.64 || rows[i] > 0.9)
          body.quad(a[j], c[j], c[j + 1], a[j + 1], j >= 4 && rows[i] > 0.87 && b.hood ? accent : paint, 1)
      if (rim(rows[i]) < 0.46 || rim(rows[i - 1]) < 0.46)
        body.beam(a[0], c[0], b.body ? 0.037 : 0.017, b.body ? accent : paint, 1)
    }
    body.box([s * 0.916, 0.191, 0], 0.116, b.body ? 0.15 : 0.067, 1.81, b.body ? accent : black)
    body.box([s * 0.948, 0.797, -0.6], 0.033, 0.036, 0.186, black)
    body.beam([s * 0.82, 0.926, 0.57], [s * 1.035, 0.978, 0.62], 0.036, black)
    body.box([s * 1.027, 0.988, 0.597], 0.18, 0.105, 0.163, accent, 1)
    body.box([s * 1.031, 0.99, 0.512], 0.15, 0.076, 0.011, metal, 8)
    const a: Point = [s * 0.849, 0.901, -1.68],
      c: Point = [s * 0.82, 0.874, 0.98],
      d: Point = [s * 0.654, roof - 0.043, 0.258],
      e: Point = [s * 0.675, roof - 0.035, back]
    const q: Point = [s * 0.816, 0.907, back - 0.14]
    glass.quad(hatch ? q : a, c, d, e, b.tint === 2 ? 0x02050c : b.tint ? 0x071223 : 0x234058, 2)
    body.beam(a, c, 0.022, black)
    body.beam(c, d, 0.04, paint, 1)
    body.beam(d, e, 0.046, paint, 1)
    body.beam(e, q, hatch ? 0.067 : 0.093, paint, 1)
    body.quad(a, q, e, [s * 0.54, 0.943, -1.74], paint, 1)
    if (hatch) body.quad(q, [s * 0.82, 0.91, -1.92], [s * 0.62, roof - 0.094, back - 0.13], e, paint, 1)
    // Door and sill seams, side ducts and slim running lights.
    const panel = (y: number, z: number): Point => [s * (0.948 + (b.body ? 0.035 : 0)), y, z]
    body.beam(panel(0.25, -0.77), panel(0.68, -0.75), 0.006, black)
    body.beam(panel(0.25, 0.76), panel(0.694, 0.72), 0.006, black)
    body.beam(panel(0.23, -0.77), panel(0.23, 0.76), 0.006, black)
    body.box([s * 0.84, 0.598, 2.219], 0.057, 0.038, 0.112, ice, 3)
    if (supercar || shape === 'gt')
      body.quad(panel(0.31, -0.77), panel(0.34, -0.47), panel(0.64, -0.31), panel(0.65, -0.78), black)
    if (muscle)
      for (let j = 0; j < 3; j++) body.box([s * 0.976, 0.592, 0.53 + j * 0.09], 0.027, 0.153, 0.044, black)
    if (hatch || sedan) {
      body.beam([s * 0.864, 0.88, -0.418], [s * 0.702, roof - 0.026, -0.412], 0.051, black)
      body.beam(panel(0.26, -0.28), panel(0.76, -0.28), 0.009, black)
      body.box([s * 0.957, 0.765, -0.72], 0.04, 0.036, 0.166, metal)
    }
    if (shape === 'suv') {
      body.box([s * 0.58, roof + 0.04, -0.717], 0.078, 0.085, 1.7, metal)
      body.box([s * 0.961, 0.214, 0], 0.18, 0.14, 1.81, black)
      body.box([s * 0.824, 0.596, 2.285], 0.097, 0.191, 0.023, ice, 3)
    }
    if (muscle) body.box([s * 0.27, 0.946, 1.377], 0.254, 0.11, 0.671, black)
    if (supercar)
      body.beam([s * 0.682, 0.952, -1.846], [s * 0.594, roof - 0.025, back + 0.025], 0.088, paint, 1)
    if (b.vinyl)
      for (let j = 0; j < 3; j++) {
        const z = -0.76 + j * 0.26,
          x = s * (b.body ? 0.987 : 0.955)
        body.quad(
          [x, 0.34, z],
          [x, 0.34, z + 0.17],
          [x, 0.77, z + 0.57],
          [x, 0.77, z + 0.4],
          accent,
          b.vinyl === 2 ? 3 : 1,
        )
      }
    body.quad(
      [s * 0.992, 0.28, -0.85],
      [s * 0.992, 0.28, 0.87],
      [s * 0.992, 0.82, 0.87],
      [s * 0.992, 0.82, -0.85],
      black,
      s < 0 ? 11 : 12,
    )
    body.box([s * 0.609, 0.584, 2.23], 0.53, 0.154, 0.06, black)
    body.box([s * 0.615, 0.608, 2.267], 0.48, 0.039, 0.03, ice, 3)
    body.box([s * 0.805, 0.555, 2.267], 0.058, 0.124, 0.034, 0xffffff, 3)
    body.box([s * 0.686, 0.335, 2.242], 0.285, 0.194, 0.054, black)
    body.box([s * 0.707, 0.444, rear - 0.02], 0.25, 0.04, 0.028, red, 4)
    body.box([s * 0.645, 0.453, rear - 0.024], 0.457, 0.048, 0.029, black)
    const flare = s * 0.639,
      lz = rear - 0.086
    effects.quad(
      [flare - 0.86, 0.089, lz],
      [flare + 0.86, 0.089, lz],
      [flare + 0.86, 1.351, lz],
      [flare - 0.86, 1.351, lz],
      0xff1209,
      5,
    )
    for (let i = 0; i < 3; i++) {
      const x = 0.854 * s,
        z = -2.41 - i * 0.63
      effects.quad(
        [x - 0.71, 0.012, z],
        [x + 0.71, 0.012, z],
        [x + 1.1, 1 + i * 0.14, z - 0.63],
        [x - 1.1, 1 + i * 0.14, z - 0.63],
        0x9ab9db,
        6,
      )
    }
    body.box([s * 0.46, 0.631, rear - 0.049], 0.095, 0.053, 0.012, 0xf3f7fe, 5)
    const signal = s === -1 ? 6 : 7
    body.box([s * 0.829, 0.672, rear - 0.049], 0.152, 0.069, 0.015, 0xff7711, signal)
    body.box([s * 0.705, 0.552, 2.289], 0.123, 0.045, 0.019, 0xff7711, signal)
    if (muscle || shape === 'gt') {
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 16; i++) {
          const f = (n: number, r: number): Point => [
            s * (0.548 + j * 0.189) + Math.sin((n * Math.PI) / 8) * r,
            0.695 + Math.cos((n * Math.PI) / 8) * r,
            rear - 0.063,
          ]
          body.quad(f(i, 0.083), f(i + 1, 0.083), f(i + 1, 0.053), f(i, 0.053), red, 4)
        }
    } else if (hatch) {
      body.box([s * 0.762, 0.711, rear - 0.044], 0.123, 0.316, 0.054, red, 4)
      body.box([s * 0.656, 0.817, rear - 0.047], 0.265, 0.058, 0.051, red, 4)
    } else if (supercar || sedan) {
      body.box([s * 0.599, 0.74, rear - 0.056], 0.528, 0.034, 0.027, red, 4)
      body.box([s * 0.678, 0.67, rear - 0.056], 0.374, 0.024, 0.027, red, 4)
    } else
      for (let i = 0; i < 3; i++) {
        const x = s * (0.47 + i * 0.105),
          z = rear - 0.056
        body.quad(
          [x, 0.66, z],
          [x + s * 0.066, 0.66, z],
          [x + s * 0.189, 0.786, z],
          [x + s * 0.105, 0.786, z],
          red,
          4,
        )
      }
    for (let i = 0; i < 16; i++) {
      const f = (j: number, r: number, z: number): Point => [
        s * 0.687 + Math.sin((j * Math.PI) / 8) * r,
        0.24 + Math.cos((j * Math.PI) / 8) * r,
        z,
      ]
      body.quad(
        f(i, 0.094, rear - 0.081),
        f(i + 1, 0.094, rear - 0.081),
        f(i + 1, 0.074, rear - 0.082),
        f(i, 0.074, rear - 0.082),
        0xafafb5,
        8,
      )
      body.quad(
        f(i, 0.074, rear - 0.078),
        f(i + 1, 0.074, rear - 0.078),
        f(i, 0, rear - 0.078),
        f(i, 0, rear - 0.078),
        black,
      )
    }
    if (b.wing && !hatch) {
      const y = b.wing === 1 ? 1.115 : 1.228
      body.beam([s * 0.52, 0.918, rear + 0.3], [s * 0.52, y, rear + 0.154], 0.048, black)
      body.box([s * 0.497, y, rear + 0.125], 1.012, 0.038, 0.24, b.wing === 1 ? black : accent, 1)
      body.box([s * 0.987, y, rear + 0.13], 0.031, 0.139, 0.325, accent, 1)
    }
    inside.box([s * 0.42, 0.766, -0.54], 0.55, 0.58, 0.181, 0x202535)
    inside.box([s * 0.42, Math.min(1.089, roof - 0.184), -0.54], 0.31, 0.268, 0.159, 0x161c27)
    inside.box([s * 0.753, 0.565, 0], 0.073, 0.49, 1.6, 0x111825)
    inside.box([s * 0.721, 0.751, 0.181], 0.03, 0.032, 0.85, accent, 1)
  }
  const arch = (
    z: number,
    y: number,
    r: number,
    t: number,
    w: number,
    u: number,
    m: Batch,
    k: number,
    col: number,
  ) => {
    m.quad([-w, y, z], [w, y, z], [u, t, r], [-u, t, r], col, k)
  }
  arch(0.26, roof - 0.02, back, roof - 0.013, 0.674, 0.686, body, 1, paint)
  arch(0.99, 0.877, 0.258, roof - 0.028, 0.824, 0.657, glass, 2, 0x081223)
  arch(
    hatch ? -1.94 : -1.71,
    0.914,
    back,
    roof - 0.019,
    0.793,
    0.693,
    glass,
    2,
    b.tint === 2 ? 0x02050c : 0x091526,
  )
  body.box([0, 0.55, rear + 0.037], 1.703, 0.598, 0.084, paint, 1)
  body.box([0, 0.689, rear - 0.017], 1.791, 0.207, 0.06, black)
  if (!hatch && !muscle && shape !== 'gt') body.box([0, 0.696, rear - 0.051], 1.572, 0.031, 0.01, red, 4)
  if (hatch && b.wing)
    body.box([0, roof + 0.023, back - 0.12], 1.558, 0.083, b.wing === 1 ? 0.264 : 0.45, accent, 1)
  if (b.service) {
    body.box([0, roof + 0.09, -0.36], b.service === 'taxi' ? 0.48 : 1.156, 0.154, 0.211, 0xff9725, 3)
    body.box([0, roof + 0.035, -0.36], 1.21, 0.056, 0.251, black)
  }
  body.box([0, 0.45, rear - 0.016], 0.691, 0.251, 0.063, black)
  body.box([0, 0.23, rear + 0.104], 1.79, 0.208, 0.317, black)
  body.box([0, 0.525, 2.166], 1.708, 0.508, 0.14, paint, 1)
  body.box([0, 0.395, 2.242], 0.917, 0.298, 0.042, black)
  body.box([0, 0.18, 2.162], 1.82, b.body ? 0.126 : 0.065, b.body ? 0.49 : 0.328, b.body ? accent : black)
  body.box([0, 0.156, rear + 0.12], 1.851, 0.066, 0.39, b.body ? accent : black)
  for (let i = -2; i <= 2; i++) body.box([i * 0.193, 0.187, rear + 0.013], 0.035, 0.18, 0.289, black)
  for (const z of [rear - 0.087, 2.29])
    body.quad([-0.86, 0.22, z], [0.86, 0.22, z], [0.86, 0.69, z], [-0.86, 0.69, z], black, z > 0 ? 9 : 10)
  sign(labels, { x: 0, z: rear - 0.057, yaw: 0 }, 0.453, 0.514, 0, 0.141)
  if (b.hood === 2)
    for (const s of [-1, 1])
      for (let i = 0; i < 4; i++)
        body.box([s * 0.421, 0.909 - i * 0.008, 1.19 + i * 0.115], 0.32, 0.03, 0.059, black)
  return { body, glass, inside, labels, effects }
}
export class CarView {
  instruments?: Instruments
  screen?: Windscreen
  root: TransformNode
  frame: TransformNode
  glass
  private exterior?: { body: Mesh; glass: Mesh }
  private detailRequest = 0
  private requested = false
  private fade = new Vector4()
  private body
  private plate
  inside
  steer
  wheels
  private rolling?: WheelSet
  mat
  detail
  low
  constructor(
    scene: Scene,
    b: Build,
    mat: ShaderMaterial,
    signs: ShaderMaterial,
    hero: boolean,
    public fx: ShaderMaterial,
    onDetail: ((body: Mesh, glass: Mesh) => void) | undefined,
    public pane?: ShaderMaterial,
    display?: ShaderMaterial,
  ) {
    this.root = new TransformNode('car', scene)
    this.frame = new TransformNode('sprung mass', scene)
    this.frame.parent = this.root
    this.detail = new TransformNode('details', scene)
    this.detail.parent = this.frame
    this.mat = mat
    const [w, l] = dimensions[models[b.id].shape]
    this.root.scaling.set(w, 1, l)
    const m = shell(b)
    const room = hero ? cabin(b) : undefined
    if (hero) this.screen = new Windscreen(scene, this.detail, models[b.id].shape)
    if (display)
      this.instruments = new Instruments(
        this.detail,
        display,
        room?.raised ?? 0,
        models[b.id].shape === 'yarix',
      )
    m.effects.mesh('plume', scene, fx).parent = this.detail
    m.body.smoothPanels()
    level(m.body, 2)
    level(m.glass, 2)
    const body = (this.body = m.body.mesh('panels', scene, mat))
    body.parent = this.detail
    this.glass = m.glass.mesh('windows', scene, mat)
    this.glass.parent = this.detail
    this.inside = (room?.inside ?? m.inside).mesh('dash', scene, mat)
    this.inside.parent = this.detail
    const plate = (this.plate = m.labels.mesh('plate', scene, signs))
    plate.parent = this.detail
    this.steer = room ? room.wheelIn.mesh('steering', scene, mat) : new TransformNode('steering', scene)
    this.steer.parent = this.detail
    this.steer.position.set(-0.405, 0.801 + (room?.raised ?? 0), 0.247)
    this.inside.setEnabled(hero || !!onDetail)
    this.steer.setEnabled(hero)
    if (hero) this.rolling = new WheelSet(scene, this.root, b, mat, l)
    this.wheels = hero
      ? []
      : wheelSites.map(([x, z]) => {
          const tire = wheel(b, Math.sign(x)).mesh('rim', scene, mat)
          tire.parent = this.root
          const radius = wheelRadius(models[b.id].shape)
          tire.position.set(x, radius, z)
          tire.scaling.set(1, radius / 0.34, radius / 0.34 / l)
          return tire
        })
    const proxy = new Batch()
    proxy.box([0, 0.57, 0], 1.89, 0.76, 4.32, RGB(b.paint), 1)
    proxy.box([0, 1, 0], 1.46, 0.56, 2.23, black, 2)
    for (const s of [-1, 1]) {
      proxy.box([s * 0.66, 0.66, -2.17], 0.51, 0.161, 0.059, red, 4)
      proxy.box([s * 0.66, 0.671, 2.17], 0.51, 0.138, 0.059, ice, 3)
    }
    level(proxy, 3)
    this.low = proxy.mesh('distant car', scene, mat)
    this.low.parent = this.frame
    if (onDetail) this.requestDetail(b, onDetail)
  }
  requestDetail(b: Build, onDetail: (body: Mesh, glass: Mesh) => void) {
    if (this.requested) return
    this.requested = true
    const ticket = ++this.detailRequest
    const style = structuredClone(b)
    loadAsset(b.id)
      .then((asset) => {
        if (this.root.isDisposed() || ticket !== this.detailRequest) return
        const high = (this.exterior = buildExterior(asset, style, this.root.getScene(), this.mat))
        high.body.parent = high.glass.parent = this.detail
        high.body.setEnabled(false)
        high.glass.setEnabled(false)
        if (this.pane) high.glass.material = this.pane
        onDetail(high.body, high.glass)
      })
      .catch((e) => console.warn('Using built-in vehicle LOD', e))
  }
  releaseDetail() {
    this.requested = false
    this.detailRequest++
    if (!this.exterior) return
    this.exterior.body.dispose()
    this.exterior.glass.dispose()
    this.exterior = undefined
  }
  update(c: Car, interior: boolean, t: number, d: number, wet: number, trails: boolean) {
    this.fx.setVector4(
      'spray',
      new Vector4(
        +c.braking,
        (trails ? 0.18 : 1) *
          clamp(Math.abs(c.speed) / 28) *
          (0.23 * wet + 0.32 * c.slip + 0.27 * Math.max(c.water[2], c.water[3])),
        0,
        0,
      ),
    )
    this.root.position.set(c.x, c.y, c.z)
    this.root.rotation.y = c.yaw
    this.frame.rotation.set(c.pitch, 0, c.roll)
    this.frame.position.y = -c.build.height * 0.027
    const detailed = d < 69
    this.detail.setEnabled(detailed)
    this.low.setEnabled(d > 57)
    const near = this.exterior ? clamp((35 - d) / 8) : 0
    this.fade.set(near, clamp((d - 57) / 12), 0, 0)
    this.mat.setVector4('detailBlend', this.fade)
    this.pane?.setVector4('detailBlend', this.fade)
    this.glass.setEnabled(near < 1 && !interior)
    this.body.setEnabled(near < 1)
    if (this.exterior) {
      this.exterior.body.setEnabled(near > 0)
      this.exterior.glass.setEnabled(near > 0 && !interior)
    }
    this.plate.setEnabled(near < 0.5 && d < 63)
    this.rolling?.update(c, detailed)
    this.wheels.forEach((w, i) => {
      w.setEnabled(detailed)
      w.position.y = wheelRadius(c.spec.shape) + c.wheels[i]
      w.rotation.set(c.tires[i].rotation, c.tires[i].steer, 0)
    })
    this.steer.rotation.z = -c.steering * 2.8
    const blink = Math.sin(t * 9) > 0
    const indication = trafficIndicator(c) ?? (Math.abs(c.steering) > 0.16 ? Math.sign(c.steering) : 0)
    this.mat.setVector4(
      'signals',
      new Vector4(+c.braking, +(c.gear < 0), +(blink && indication < 0), +(blink && indication > 0)),
    )
    this.mat.setVector4('damage', new Vector4(...c.build.wear))
  }
  windshield(dt: number, t: number, velocity: number, rain: number, inside: boolean, on: boolean) {
    return this.screen!.update(dt, t, velocity, rain, inside, on, this.exterior?.glass, this.pane!)
  }
  dispose() {
    this.root.dispose()
    this.screen?.dispose()
    this.instruments?.dispose()
    this.fx.dispose()
    this.mat.dispose()
    this.pane?.dispose()
  }
}
