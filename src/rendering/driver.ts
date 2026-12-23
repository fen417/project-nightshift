import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch, type Point } from './geometry'
import { padded, surface, sweep, type Joint } from './trimGeometry'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import { appendHand, fingerShell, thumbBones, gripAngle, gripPoint as grip } from './driverGrip'

const palm = 0x252a33,
  knit = 0x3a414c,
  suede = 0x191e27
const seam = 0x838d92,
  cuff = 0x11141b,
  tab = 0xec5925,
  ivory = 0xd5d7d3
const cos = Math.cos(gripAngle),
  sin = Math.sin(gripAngle)
const tau = 2 * Math.PI

// Keep the visual rack linear around centre, then compress the last part of
// the throw. Both elbows can stay on their own side even in a parking turn.
export function handwheelAngle(steering: number) {
  const turn = Math.abs(steering) * 2.8
  return -Math.sign(steering) * (turn < 0.46 ? turn : 0.46 + 0.58 * Math.tanh((turn - 0.46) / 0.58))
}
const wrist = (s: number) => grip(s, 0.022, -0.029, -0.093)

function glove(m: Batch, s: number) {
  const at = (u: number, v: number, z: number): Point => grip(s, u, v, z)
  const path = (joints: Joint[], color: number, kind = 30, sides = 10, sharp = 0.9) => {
    const points: Joint[] = joints.map(([x, y, z, r, b = r]) => [...at(x, y, z), r, b])
    sweep(m, points, color, kind, sides, [-s * sin, cos, 0], sharp)
  }
  // One closed cross section from the heel to the finger roots. The dorsal
  // panel and its seams use THIS surface, not an unrelated floating sheet.
  const sections = [
    [-0.114, 0.021, -0.029, 0.028, 0.024],
    [-0.095, 0.02, -0.025, 0.031, 0.026],
    [-0.076, 0.017, -0.017, 0.035, 0.025],
    [-0.059, 0.013, -0.01, 0.04, 0.024],
    [-0.044, 0.012, -0.003, 0.041, 0.02],
    [-0.031, 0.012, 0.001, 0.037, 0.013],
  ]
  const skin = (t: number, angle: number, lift = 0): Point => {
    const x = Math.min(sections.length - 1, Math.max(0, t) * (sections.length - 1)),
      i = Math.min(sections.length - 2, Math.floor(x)),
      f = x - i
    const a = sections[i],
      b = sections[i + 1],
      k = (j: number) => a[j] + (b[j] - a[j]) * f
    return at(k(1) + (k(4) + lift) * Math.cos(angle), k(2) + (k(3) + lift) * Math.sin(angle), k(0))
  }
  surface(m, 28, 15, (a, t) => skin(t, tau * a), palm, 30, true)
  surface(m, 12, 12, (a, t) => skin(0.12 + t * 0.69, (a - 0.5) * 2.58, 0.00075), knit, 31)
  for (const sign of [-1, 1]) {
    sweep(
      m,
      Array.from({ length: 10 }, (_, j): Joint => [...skin(0.15 + j * 0.071, sign * 1.21, 0.0008), 0.00078]),
      seam,
      30,
      7,
    )
  }
  for (let j = 0; j < 3; j++) {
    surface(
      m,
      8,
      2,
      (a, t) => skin(0.26 + j * 0.075 + t * 0.028 + (a - 0.5) * 0.06, (a - 0.5) * 1.68, 0.0012),
      j === 2 ? tab : ivory,
      30,
    )
  }
  // The thumb opposes the four curled fingers. Start inside the thenar pad,
  // hook over the inner shoulder of the rim, and stop before the index tip.
  // One continuous shell replaces an old stack of cylinders over the tip.
  const thumb = thumbBones
  const thumbStart = m.pos.length / 3
  path(thumb, palm, 30, 18)
  const tipRing = thumbStart + (thumb.length - 1) * 18
  for (let j = 1; j < 17; j++) m.idx.push(tipRing, tipRing + j, tipRing + j + 1)
  for (let ring = 0; ring < thumb.length; ring++)
    for (let k = 0; k < 18; k++) {
      const ix = (thumbStart + ring * 18 + k) * 4
      // Thenar web shares the colour of the heel. A narrow, shallow flexion
      // crease separates the proximal phalanx from the shorter contact pad.
      const blend = Math.min(1, Math.max(0, (ring - 3) / 5)),
        crease = ring === 7 ? 0.79 : ring === 8 ? 0.94 : 1
      const pad = [0.185, 0.212, 0.246]
      for (let rgb = 0; rgb < 3; rgb++)
        m.col[ix + rgb] = (m.col[ix + rgb] * (1 - blend) + pad[rgb] * blend) * crease
    }
  // Subtle segmented knuckle pads follow the same material as the glove;
  // keep the actual four fingers as the only structures crossing the rim.
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.46
    sweep(
      m,
      Array.from({ length: 5 }, (_, j): Joint => {
        const t = j / 4
        return [...skin(0.72 + 0.2 * t, a, 0.0005), 0.0008 + 0.0028 * Math.sin(Math.PI * t)]
      }),
      suede,
      30,
      7,
    )
  }
  // A shaped cuff overlaps the first sleeve ring at every steering angle.
  path(
    [
      [0.022, -0.029, -0.126, 0.034, 0.03],
      [0.022, -0.029, -0.115, 0.037, 0.034],
      [0.022, -0.028, -0.098, 0.038, 0.035],
      [0.021, -0.024, -0.088, 0.034, 0.031],
      [0.021, -0.023, -0.084, 0.031, 0.029],
    ],
    cuff,
    31,
    22,
  )
  path(
    [
      [0.022, -0.028, -0.114, 0.0375, 0.0341],
      [0.022, -0.028, -0.112, 0.038, 0.0348],
      [0.022, -0.028, -0.101, 0.039, 0.0356],
      [0.022, -0.028, -0.099, 0.0385, 0.035],
    ],
    0x353943,
    30,
    20,
  )
  padded(m, at(0.048, -0.009, -0.106), [0.008, 0.013, 0.009], suede, 30, 0.417, undefined, 12)
}

// The jacket runs down local -Z. Compressed folds around the cuff broaden at
// the elbow. Use a separate mesh so the elbows do not orbit with the wheel.
function jacket() {
  const m = new Batch()
  const section = [
    [0.026, 0.024],
    [0.009, 0.032],
    [0, 0.035],
    [-0.019, 0.037],
    [-0.03, 0.037],
    [-0.033, 0.04],
    [-0.044, 0.041],
    [-0.048, 0.039],
    [-0.052, 0.043],
    [-0.057, 0.046],
    [-0.067, 0.048],
    [-0.075, 0.043],
    [-0.086, 0.048],
    [-0.099, 0.05],
    [-0.12, 0.048],
    [-0.156, 0.055],
    [-0.196, 0.059],
    [-0.252, 0.065],
    [-0.307, 0.07],
    [-0.371, 0.071],
    [-0.411, 0.064],
  ]
  const at = (u: number, i: number, add = 0): Point => {
    const [z, r] = section[i],
      a = tau * u,
      rumple = Math.min(1, Math.max(0, (i - 6) * 0.24))
    const radius =
      r * (0.97 - 0.095 * rumple) +
      add +
      rumple * (0.003 * Math.sin(4 * a + z * 27) + 0.0019 * Math.sin(7 * a + z * 37))
    return [radius * Math.cos(a), radius * 0.932 * Math.sin(a), z + rumple * 0.007 * Math.cos(a * 2 + z * 62)]
  }
  surface(
    m,
    24,
    section.length - 1,
    (u, v) => at(u, Math.round(v * (section.length - 1))),
    0x222835,
    31,
    true,
  )
  for (const u of [0.134, 0.367]) {
    sweep(
      m,
      section.slice(9).map((_, i): Joint => [...at(u, i + 9, 0.0006), 0.0013]),
      0x555d65,
      30,
      6,
    )
  }
  surface(m, 24, 1, (u, t) => at(u, 5 + t, 0.0006), 0x3b404c, 31, true)
  // Tailored tab, aligned with the cuff and visible from the driver's eye.
  surface(m, 12, 3, (u, t) => at(0.127 + 0.246 * u, 4 + Math.round(t * 3), 0.0011), cuff, 30)
  for (let j = 0; j < 3; j++) {
    const a = 0.196 + 0.041 * j
    surface(
      m,
      3,
      2,
      (u, v) => at(a + 0.023 * u - 0.022 * v, 4 + Math.round(v * 2), 0.0022),
      j === 2 ? tab : ivory,
      30,
    )
  }
  for (const v of [9, 11])
    surface(m, 24, 1, (u, t) => at(u, v + t, 0.0004), v === 9 ? 0x323b46 : 0x1d2229, 31, true)
  return m
}

export function armPose(side: number, angle: number) {
  const [x, y, z] = wrist(side)
  const wx = x * Math.cos(angle) - y * Math.sin(angle),
    wy = x * Math.sin(angle) + y * Math.cos(angle)
  const dx = wx - (side * 0.216 + wx * 0.125),
    dy = wy - (-0.193 + wy * 0.17),
    dz = z + 0.47
  return {
    wx,
    wy,
    wz: z,
    pitch: -Math.atan2(dy, Math.hypot(dx, dz)),
    yaw: Math.atan2(dx, dz),
    twist: angle * 0.58,
    length: Math.hypot(dx, dy, dz),
  }
}

let gloves: Batch | undefined, fixedGloves: Batch | undefined, jacketMesh: Batch | undefined
const middleRest = fingerShell(1),
  middlePress = fingerShell(1, 1)
export const gripHasPaddles = (shape: string) => ['coupe', 'sport', 'gt'].includes(shape)
export class Driver {
  readonly hands: Mesh
  readonly arms: Mesh[]
  private readonly flex: {
    mesh: Mesh
    rest: Batch
    press: Batch
    pos: Float32Array
    normal: Float32Array
    last: number
  }[] = []
  private visible = false
  private pose = NaN
  private lastGear?: number
  private shiftAt = -Infinity
  private shiftSide = 1
  constructor(
    shaft: TransformNode,
    wheel: TransformNode,
    mat: ShaderMaterial,
    readonly paddles = false,
  ) {
    const scene = shaft.getScene()
    if (!gloves) {
      const right = new Batch()
      glove(right, 1)
      for (const i of [0, 2, 3]) appendHand(right, fingerShell(i), 1)
      gloves = new Batch()
      for (const side of [-1, 1]) appendHand(gloves, right, side)
    }
    jacketMesh ??= jacket()
    if (!paddles && !fixedGloves) {
      fixedGloves = new Batch()
      appendHand(fixedGloves, gloves, 1)
      for (const side of [-1, 1]) appendHand(fixedGloves, middleRest, side)
    }
    this.hands = (paddles ? gloves : fixedGloves!).mesh('driving gloves', scene, mat)
    this.hands.parent = wheel
    this.hands.setEnabled(false)
    for (const side of paddles ? [-1, 1] : []) {
      const rest = new Batch(),
        press = new Batch()
      appendHand(rest, middleRest, side)
      appendHand(press, middlePress, side)
      const mesh = rest.mesh(side < 0 ? 'left middle finger' : 'right middle finger', scene, mat)
      mesh.parent = this.hands
      const pos = new Float32Array(rest.pos),
        normal = new Float32Array(rest.norm)
      if (paddles) {
        mesh.setVerticesData(VertexBuffer.PositionKind, pos, true)
        mesh.setVerticesData(VertexBuffer.NormalKind, normal, true)
      }
      this.flex.push({ mesh, rest, press, pos, normal, last: 0 })
    }
    this.arms = [-1, 1].map((side) => {
      const m = jacketMesh!.mesh(side < 0 ? 'left sleeve' : 'right sleeve', scene, mat)
      m.parent = shaft
      m.setEnabled(false)
      return m
    })
  }
  private paddlePose(enabled: boolean, gear: number, t: number) {
    if (
      this.lastGear !== undefined &&
      enabled &&
      this.visible &&
      gear > 0 &&
      this.lastGear > 0 &&
      gear !== this.lastGear
    ) {
      this.shiftSide = gear > this.lastGear ? 1 : -1
      this.shiftAt = t
    }
    if (!enabled || t < this.shiftAt) this.shiftAt = -Infinity
    this.lastGear = gear
    const progress = (t - this.shiftAt) / 0.24
    for (const [j, d] of this.flex.entries()) {
      const f =
        enabled && progress >= 0 && progress <= 1 && this.shiftSide === (j ? 1 : -1)
          ? Math.sin(Math.PI * progress) ** 0.86
          : 0
      if (Math.abs(f - d.last) < 0.002 && (f !== 0 || d.last === 0)) continue
      d.last = f
      for (let k = 0; k < d.pos.length; k += 3) {
        let length = 0
        for (let axis = k; axis < k + 3; axis++) {
          d.pos[axis] = d.rest.pos[axis] + (d.press.pos[axis] - d.rest.pos[axis]) * f
          d.normal[axis] = d.rest.norm[axis] + (d.press.norm[axis] - d.rest.norm[axis]) * f
          length += d.normal[axis] ** 2
        }
        length = Math.sqrt(length) || 1
        for (let axis = k; axis < k + 3; axis++) d.normal[axis] /= length
      }
      d.mesh.updateVerticesData(VertexBuffer.PositionKind, d.pos, false)
      d.mesh.updateVerticesData(VertexBuffer.NormalKind, d.normal, false)
    }
  }
  update(enabled: boolean, angle: number, gear = 1, time = 0) {
    if (this.paddles) this.paddlePose(enabled, gear, time)
    if (this.visible !== enabled) {
      this.visible = enabled
      this.hands.setEnabled(enabled)
      for (const arm of this.arms) arm.setEnabled(enabled)
    }
    if (!enabled || this.pose === angle) return
    this.pose = angle
    for (let i = 0; i < 2; i++) {
      const a = armPose(i ? 1 : -1, angle),
        arm = this.arms[i]
      arm.position.set(a.wx, a.wy, a.wz)
      arm.rotation.set(a.pitch, a.yaw, a.twist)
      arm.scaling.z = a.length / 0.41
    }
  }
}
