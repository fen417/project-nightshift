import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { Batch, type Point } from './geometry'
import { padded, surface, sweep, type Joint } from './trimGeometry'
import { wheelRadius } from './steering'

const palm = 0x252a33,
  knit = 0x3a414c,
  suede = 0x191e27,
  guard = 0x4c535b
const seam = 0x838d92,
  cuff = 0x11141b,
  tab = 0xec5925,
  ivory = 0xd5d7d3
const gripAngle = 0.233,
  cos = Math.cos(gripAngle),
  sin = Math.sin(gripAngle)
const tau = 2 * Math.PI

// Keep the visual rack linear around centre, then compress the last part of
// the throw. Both elbows can stay on their own side even in a parking turn.
export function handwheelAngle(steering: number) {
  const turn = Math.abs(steering) * 2.8
  return -Math.sign(steering) * (turn < 0.46 ? turn : 0.46 + 0.58 * Math.tanh((turn - 0.46) / 0.58))
}
// Local coordinates are radial offset, distance up the rim, depth toward the
// windshield. Mirror the entire hand, including the thumb, for the other side.
function grip(s: number, u: number, v: number, z: number): Point {
  const r = wheelRadius + u
  return [s * (r * cos - v * sin), r * sin + v * cos, z]
}
const wrist = (s: number) => grip(s, 0.022, -0.029, -0.093)

function glove(m: Batch, s: number) {
  const at = (u: number, v: number, z: number): Point => grip(s, u, v, z)
  const path = (joints: Joint[], color: number, kind = 30, sides = 10, sharp = 0.9) => {
    const points: Joint[] = joints.map(([x, y, z, r, b = r]) => [...at(x, y, z), r, b])
    sweep(m, points, color, kind, sides, [-s * sin, cos, 0], sharp)
  }
  // Heel of the palm toward the wrist, flexor pad against the leather grip.
  path(
    [
      [0.022, -0.029, -0.112, 0.029, 0.026],
      [0.022, -0.028, -0.093, 0.032, 0.029],
      [0.019, -0.018, -0.074, 0.036, 0.029],
      [0.013, -0.009, -0.055, 0.042, 0.029],
      [0.011, -0.002, -0.041, 0.042, 0.026],
      [0.009, 0.002, -0.028, 0.038, 0.019],
    ],
    palm,
    30,
    24,
    0.83,
  )
  // Four curled fingers. Each wraps over the outside, around the far face
  // and back under the rim. The little finger is both shorter and slimmer.
  for (let i = 0; i < 4; i++) {
    const v = [0.0345, 0.0115, -0.011, -0.0315][i]
    const r = [0.011, 0.0115, 0.0106, 0.00945][i]
    const arc = -(v * v) / (2 * wheelRadius)
    const a = arc + (i === 3 ? -0.002 : 0)
    path(
      [
        [0.012 + a, v - 0.004, -0.053, r * 0.93, r * 1.15],
        [0.021 + a, v, -0.036, r * 1.065, r * 1.26],
        [0.029 + a, v, -0.022, r * 1.01, r * 1.07],
        [0.032 + a, v, -0.008, r * 0.97, r * 0.91],
        [0.032 + a, v, 0.005, r * 0.964, r * 0.95],
        [0.028 + a, v, 0.017, r * 0.89, r],
        [0.02 + a, v, 0.026, r, r * 0.96],
        [0.008 + a, v, 0.03, r * 0.934, r * 0.915],
        [-0.005 + a, v, 0.031, r * 0.873, r * 0.91],
        [-0.016 + a, v, 0.026, r * 0.87, r * 0.86],
        [-0.022 + a, v, 0.019, r * 0.836, r * 0.77],
        [-0.024 + a, v, 0.014, r * 0.5, r * 0.525],
        [-0.024 + a, v, 0.012, 0.0007, 0.00065],
      ],
      i === 0 ? 0x303542 : palm,
      30,
      14,
    )
    path(
      [
        [0.016 + a, v, -0.049, r * 0.62, 0.002],
        [0.025 + a, v, -0.041, r * 0.83, 0.006],
        [0.034 + a, v, -0.03, r * 0.874, 0.006],
        [0.039 + a, v, -0.018, r * 0.84, 0.004],
        [0.041 + a, v, -0.011, r * 0.51, 0.003],
        [0.04 + a, v, -0.009, 0.002, 0.001],
      ],
      guard,
      30,
      10,
      0.76,
    )
    for (const z of [-0.006, 0.001]) {
      path(
        [
          [0.04 + a, v - r * 0.68, z, 0.0006],
          [0.043 + a, v, z + 0.0006, 0.0012],
          [0.04 + a, v + r * 0.68, z, 0.0006],
        ],
        cuff,
        30,
        6,
      )
    }
  }
  // Thumb web, thenar pad and the tapered cap around the inner rim.
  path(
    [
      [0.006, -0.016, -0.089, 0.021, 0.019],
      [-0.003, -0.006, -0.071, 0.025, 0.022],
      [-0.011, 0.003, -0.058, 0.025, 0.022],
      [-0.017, 0.012, -0.047, 0.023, 0.021],
      [-0.024, 0.023, -0.035, 0.019, 0.017],
      [-0.029, 0.031, -0.022, 0.0155, 0.015],
      [-0.0315, 0.036, -0.01, 0.0137, 0.013],
      [-0.032, 0.038, 0.002, 0.0131, 0.0129],
      [-0.03, 0.04, 0.01, 0.011, 0.0115],
      [-0.028, 0.041, 0.014, 0.008, 0.0085],
      [-0.027, 0.041, 0.016, 0.0045, 0.005],
      [-0.026, 0.041, 0.017, 0.0004, 0.0005],
    ],
    suede,
    30,
    18,
    0.89,
  )
  // The overlays stop short of the thumb crease and roll over its tip.
  path(
    [
      [-0.014, 0.019, -0.061, 0.006, 0.006],
      [-0.022, 0.027, -0.048, 0.012, 0.01],
      [-0.029, 0.034, -0.033, 0.011, 0.0085],
      [-0.033, 0.038, -0.025, 0.009, 0.006],
    ],
    knit,
    31,
    14,
  )
  path(
    [
      [-0.034, 0.039, -0.023, 0.007, 0.005],
      [-0.035, 0.043, -0.017, 0.01, 0.009],
      [-0.036, 0.046, -0.008, 0.009, 0.0085],
      [-0.035, 0.046, 0, 0.008, 0.0075],
      [-0.032, 0.045, 0.008, 0.006, 0.007],
      [-0.028, 0.043, 0.012, 0.002, 0.003],
    ],
    palm,
    30,
    14,
  )
  path(
    [
      [-0.024, 0.013, -0.068, 0.0006],
      [-0.031, 0.02, -0.054, 0.0011],
      [-0.037, 0.028, -0.042, 0.00115],
      [-0.039, 0.035, -0.03, 0.0011],
      [-0.039, 0.04, -0.024, 0.0008],
    ],
    seam,
    30,
    7,
  )
  // The visible gusset follows the top of the first metacarpal into the
  // index finger. Separate seams leave the thumb web flexible.
  path(
    [
      [0.017, -0.001, -0.092, 0.007, 0.01],
      [0.013, 0.011, -0.076, 0.01, 0.015],
      [0.009, 0.024, -0.059, 0.011, 0.016],
      [0.008, 0.032, -0.046, 0.011, 0.015],
      [0.009, 0.036, -0.034, 0.009, 0.013],
      [0.015, 0.035, -0.025, 0.006, 0.01],
    ],
    knit,
    31,
    14,
  )
  path(
    [
      [0.007, 0.003, -0.085, 0.001],
      [0.002, 0.012, -0.075, 0.0012],
      [-0.004, 0.023, -0.061, 0.0013],
      [-0.006, 0.034, -0.048, 0.0013],
      [-0.003, 0.04, -0.037, 0.001],
      [0.005, 0.041, -0.03, 0.0008],
    ],
    seam,
    30,
    7,
  )
  for (let i = 0; i < 3; i++) {
    const y = 0.015 + 0.0065 * i,
      z = -0.074 + 0.007 * i
    path(
      [
        [0.004, y, z, 0.001],
        [0.01, y + 0.004, z - 0.002, 0.00155],
        [0.021, y + 0.006, z - 0.001, 0.00155],
        [0.029, y + 0.003, z, 0.001],
      ],
      i === 2 ? tab : cuff,
      30,
      6,
    )
  }
  // The raised back panel tapers into the wrist. Lines follow the crown,
  // with a separate welt defining the split between mesh and suede.
  function back(u: number, t: number, offset = 0): Point {
    const x = 0.044 + 0.006 * Math.sin(t * 2.9) - 0.012 * u * u
    const z = -0.092 + 0.068 * t + 0.006 * u * u
    return at(x + offset, -0.028 + 0.028 * t + u * (0.027 + 0.014 * t), z)
  }
  surface(m, 12, 14, (u, v) => back(u * 2 - 1, v), knit, 31)
  for (const u of [-0.96, 0.96]) {
    sweep(
      m,
      Array.from({ length: 11 }, (_, i): Joint => [...back(u, i / 10, 0.0006), 0.0013]),
      seam,
      30,
      6,
    )
  }
  for (let j = 0; j < 3; j++) {
    const t = 0.23 + j * 0.092
    surface(
      m,
      8,
      1,
      (u, v) => back(-0.6 + 1.16 * u, t + 0.043 * v + 0.074 * u, 0.001),
      j < 2 ? ivory : tab,
      30,
    )
  }
  for (let j = 0; j < 4; j++) {
    const u = (j - 1.5) * 0.466
    sweep(
      m,
      Array.from({ length: 7 }, (_, i): Joint => {
        const t = i / 6
        return [...back(u, 0.589 + 0.278 * t, 0.001), 0.001 + 0.0041 * Math.sin(t * Math.PI)]
      }),
      suede,
      30,
      9,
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

let gloves: Batch | undefined, jacketMesh: Batch | undefined
export class Driver {
  readonly hands: Mesh
  readonly arms: Mesh[]
  private visible = false
  private pose = NaN
  constructor(shaft: TransformNode, wheel: TransformNode, mat: ShaderMaterial) {
    const scene = shaft.getScene()
    if (!gloves) {
      gloves = new Batch()
      for (const s of [-1, 1]) glove(gloves, s)
    }
    jacketMesh ??= jacket()
    this.hands = gloves.mesh('driving gloves', scene, mat)
    this.hands.parent = wheel
    this.hands.setEnabled(false)
    this.arms = [-1, 1].map((side) => {
      const m = jacketMesh!.mesh(side < 0 ? 'left sleeve' : 'right sleeve', scene, mat)
      m.parent = shaft
      m.setEnabled(false)
      return m
    })
  }
  update(enabled: boolean, angle: number) {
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
