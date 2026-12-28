import { dimensions, wheelSites } from '../catalog'
import type { Car } from '../physics'
import { ground, type Pose } from '../roads'
import { pavementLift } from '../vehicle/roadSkin'

// Fit the tangent plane through both axles, in the vehicle's own frame.
// The four hubs live under the yaw node, independently of the sprung body.
// Use the smooth road ribbon for lane followers, not individual paint bumps.
export function roadAttitude(
  pose: Pose,
  halfTrack: number,
  halfBase: number,
  wheels: number[],
  body: { pitch: number; roll: number },
) {
  const sin = Math.sin(pose.yaw),
    cos = Math.cos(pose.yaw)
  const fx = sin * halfBase,
    fz = cos * halfBase,
    rx = cos * halfTrack,
    rz = -sin * halfTrack
  const fl = ground(pose.x + fx - rx, pose.z + fz - rz)
  const fr = ground(pose.x + fx + rx, pose.z + fz + rz)
  const rl = ground(pose.x - fx - rx, pose.z - fz - rz)
  const rr = ground(pose.x - fx + rx, pose.z - fz + rz)
  const center = (fl + fr + rl + rr) * 0.25
  body.pitch = (rl + rr - fl - fr) / (4 * halfBase)
  body.roll = (fr + rr - fl - rl) / (4 * halfTrack)
  wheels[0] = fl - center
  wheels[1] = fr - center
  wheels[2] = rl - center
  wheels[3] = rr - center
  return center
}

export function followRoad(c: Car, lift?: number, replica = false) {
  const [sx, sz] = dimensions[c.spec.shape]
  const y = roadAttitude(c, wheelSites[1][0] * sx, wheelSites[0][1] * sz, c.wheels, c)
  // Network civilians and cruisers already carry authoritative height.
  if (!replica) c.y = y + (lift ?? pavementLift(c.x, c.z))
}
