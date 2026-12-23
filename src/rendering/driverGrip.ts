// Wheel-local articulated glove. u points away from the hub, v follows the rim,
// z points into the dashboard. Distances and all joint radii are in metres.
import { Batch, type Point } from './geometry'
import { sweep, type Joint } from './trimGeometry'
import { wheelRadius } from './steering'
export const gripAngle = 0.233
export function gripPoint(side: number, u: number, v: number, z: number): Point {
  // A real forearm approaches from below and outside. Keep the pads planted,
  // then open the heel away from the rim; the sleeve must not telescope over
  // the metacarpals when the driver turns.
  const heel = Math.min(1, Math.max(0, (-z - 0.028) / 0.092))
  u += 0.033 * heel
  v -= 0.021 * heel
  const a = gripAngle + v / wheelRadius
  return [side * (wheelRadius + u) * Math.cos(a), (wheelRadius + u) * Math.sin(a), z]
}
export const thumbBones: Joint[] = [
  [0.015, -0.013, -0.071, 0.0032, 0.003],
  [0.001, -0.004, -0.062, 0.016, 0.0135],
  [-0.006, 0.003, -0.057, 0.017, 0.014],
  [-0.013, 0.009, -0.051, 0.016, 0.0134],
  [-0.02, 0.016, -0.042, 0.0144, 0.012],
  [-0.025, 0.022, -0.033, 0.0127, 0.0112],
  [-0.029, 0.027, -0.024, 0.0115, 0.0102],
  [-0.03, 0.031, -0.017, 0.0106, 0.0095],
  // Flexion at the IP joint turns the pad toward the dashboard, rather
  // than projecting an extended thumb into the driver's view.
  [-0.029, 0.034, -0.01, 0.0102, 0.0087],
  [-0.027, 0.035, -0.003, 0.009, 0.0074],
  [-0.025, 0.0355, 0.002, 0.0073, 0.006],
  [-0.0235, 0.0357, 0.006, 0.0047, 0.0041],
  [-0.023, 0.0357, 0.0075, 0.0016, 0.0016],
]

export const digitNames = ['index', 'middle', 'ring', 'little'] as const
const sizes = [
  { v: 0.0335, r: 0.0093, root: -0.0445, end: 2.47 },
  { v: 0.0101, r: 0.01, root: -0.048, end: 2.76 },
  { v: -0.012, r: 0.0093, root: -0.0433, end: 2.55 },
  { v: -0.0314, r: 0.0079, root: -0.035, end: 2.11 },
] as const
// The MCPs originate in the palm; the ends of the phalanges converge toward
// the opposing thumb without merging. A depressed paddle relocates only the
// middle finger's far-side distal joints, never its base or the wrist.
export function fingerBones(i: number, press = 0): Joint[] {
  const { v, r, root, end } = sizes[i],
    tail = (i - 1.35) * 0.00095
  const joints: Joint[] = [
    [0.009, v * 0.82, root, r * 1.02, r * 1.18],
    [0.019, v * 0.93, root + 0.009, r * 1.06, r * 1.12],
  ]
  const angles = [-0.79, -0.35, 0.12, 0.55, 1.04, 1.44, 1.82, end - 0.18, end - 0.07, end]
  const width = [1.01, 1.015, 1, 0.93, 0.91, 0.91, 0.86, 0.785, 0.56, 0.13]
  const thick = [1.04, 1.02, 0.93, 0.9, 0.9, 0.88, 0.86, 0.79, 0.6, 0.18]
  for (let j = 0; j < angles.length; j++) {
    const f = j / (angles.length - 1),
      a = angles[j],
      radius = 0.0205 + r * (1 - 0.08 * f)
    const flex = i === 1 ? Math.max(0, (f - 0.28) / 0.72) ** 1.7 * press : 0
    joints.push([
      radius * Math.cos(a) - 0.011 * flex,
      v + tail * f - 0.0045 * flex,
      radius * Math.sin(a) + 0.02 * flex,
      r * width[j],
      r * thick[j],
    ])
  }
  return joints
}
export function fingerShell(i: number, press = 0) {
  const b = new Batch(),
    bones = fingerBones(i, press),
    across: Point = [-Math.sin(gripAngle), Math.cos(gripAngle), 0]
  const path = (points: Joint[], color: number, sides: number, sharp = 0.91) => {
    const start = b.pos.length / 3
    sweep(
      b,
      points.map(([u, v, z, r, h = r]): Joint => [...gripPoint(1, u, v, z), r, h]),
      color,
      30,
      sides,
      across,
      sharp,
    )
    // No open fingertip. Poles close just the tiny last ring, not a needle
    // stretching across the far face of the wheel.
    const edge = start + (points.length - 1) * sides
    for (let n = 1; n < sides - 1; n++) b.idx.push(edge, edge + n, edge + n + 1)
  }
  path(bones, i === 0 ? 0x3f4853 : 0x343c46, 14)
  // One integrated dorsal reinforcement over each proximal knuckle, not a
  // second finger-shaped column. Separate segments articulate at the crease.
  const [, , z, r] = bones[2]
  path(
    [
      [0.019, bones[1][1], z - 0.008, r * 0.47, 0.002],
      [0.028, bones[2][1], z + 0.001, r * 0.7, 0.0034],
      [0.034, bones[3][1], -0.01, r * 0.78, 0.0041],
      [0.0365, bones[3][1], -0.002, r * 0.47, 0.0019],
      [0.0355, bones[3][1], 0.002, r * 0.19, 0.0009],
    ],
    0x515c66,
    10,
  )
  return b
}
// Mirror a *finished* right-hand surface including its normals and the
// winding of every triangle. Mirroring the positions of individual patches
// previously lit one dorsal panel from inside the glove.
export function appendHand(target: Batch, source: Batch, side: number) {
  const offset = target.pos.length / 3
  for (let j = 0; j < source.pos.length; j += 3) {
    target.pos.push(side * source.pos[j], source.pos[j + 1], source.pos[j + 2])
    target.norm.push(side * source.norm[j], source.norm[j + 1], source.norm[j + 2])
  }
  for (let j = 0; j < source.idx.length; j += 3)
    target.idx.push(
      offset + source.idx[j],
      offset + source.idx[j + (side < 0 ? 2 : 1)],
      offset + source.idx[j + (side < 0 ? 1 : 2)],
    )
  for (const x of source.col) target.col.push(x)
  for (const x of source.uv) target.uv.push(x)
}
