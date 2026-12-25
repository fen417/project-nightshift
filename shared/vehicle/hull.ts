import R from '#rapier'
import profiles from '../bodyProfiles.json'
import { dimensions, type Model } from '../catalog'
import { ground, type Pose } from '../roads'

import { bumperRadius, hullSize } from './coachworkEnvelope'
export { hullSize } from './coachworkEnvelope'
export function coachwork(spec: Model) {
  const { width, front, rear } = hullSize(spec.shape)
  const points: number[] = []
  const bevel = profiles[spec.shape].roundness
  for (const y of [-0.47, 0.47])
    for (const side of [-1, 1]) {
      for (const end of [-1, 1]) {
        const z = end > 0 ? front : -rear
        points.push(
          side * width,
          y,
          z - end * bevel * 1.32,
          side * width * 0.9,
          y,
          z - end * bevel * 0.36,
          side * width * 0.65,
          y,
          z,
        )
      }
    }
  // The child can rotate without moving the mass centre or introducing
  // suspension torque. Preserve the original controller's yaw inertia.
  const [sx, sz] = dimensions[spec.shape],
    x = 0.94 * sx,
    z = (spec.shape === 'yarix' ? 1.97 : 2.13) * sz
  const unit = spec.kg / 3
  // A 40 mm bumper radius keeps a bevel from catching on a flat wall or mesh seam.
  return R.ColliderDesc.roundConvexHull(Float32Array.from(points), bumperRadius)!
    .setMassProperties(
      spec.kg,
      { x: 0, y: 0, z: spec.shape === 'yarix' ? 0.12 : 0 },
      { x: unit * (z * z + 0.51 ** 2), y: unit * (x * x + z * z), z: unit * (x * x + 0.51 ** 2) },
      { x: 0, y: 0, z: 0, w: 1 },
    )
    .setFriction(0.075)
    .setRestitution(0.04)
}

export class RoadHull {
  private right = NaN
  private forward = NaN
  align(
    collider: R.Collider,
    p: Pose,
    dx = ground(p.x + 0.5, p.z) - ground(p.x - 0.5, p.z),
    dz = ground(p.x, p.z + 0.5) - ground(p.x, p.z - 0.5),
  ) {
    const s = Math.sin(p.yaw),
      c = Math.cos(p.yaw)
    // Suppress centimetre-scale camber on near-flat roads. Tiny pitch
    // errors turn a centred bumper into a single-corner CCD contact.
    const a = Math.min(1, Math.max(0, (Math.hypot(dx, dz) - 0.035) / 0.032))
    const tilt = a * a * (3 - 2 * a)
    const right = (dx * c - dz * s) * tilt,
      forward = (dx * s + dz * c) * tilt
    if (Math.abs(this.right - right) + Math.abs(this.forward - forward) < 0.00035) return
    this.right = right
    this.forward = forward
    // Shortest rotation from local up to the surface normal (-dx,1,-dz).
    const w = 1 + Math.hypot(1, right, forward),
      inv = 1 / Math.hypot(right, forward, w)
    collider.setRotationWrtParent({ x: -forward * inv, y: 0, z: right * inv, w: w * inv })
  }
}
