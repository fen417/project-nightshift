import type { Car } from '../../shared/physics'
import { dimensions, wheelSites } from '../../shared/catalog'
import { clamp, surface } from '../../shared/roads'
import { chassis } from '../../shared/vehicle/chassis'
import { pavementLift } from '../../shared/vehicle/roadSkin'

// The authority owns the actual body attitude and heave. Wheel support is
// a visual-only reconstruction of LandingContacts' final wheel heights, not
// another physics/contact solve. The collision hull stays yaw-only exactly
// as it is on the host.
export function replicaAttitude(c: Car, pitch: number, roll: number) {
  c.pitch = pitch
  c.roll = roll
  const [sx, sz] = dimensions[c.spec.shape]
  const cfg = chassis[c.spec.shape]
  const sin = Math.sin(c.yaw),
    cos = Math.cos(c.yaw)
  for (const [i, [wx, wz]] of wheelSites.entries()) {
    const x = wx * sx,
      z = wz * sz
    const px = c.x + cos * x + sin * z,
      pz = c.z - sin * x + cos * z
    const h = surface(px, pz) + pavementLift(px, pz)
    const lean = roll * x - pitch * z
    const flat = ((c.flats >> i) & 1) * 0.073
    const droop = Math.min(
      0.155,
      (c.spec.kg * 9.81 * (i < 2 ? cfg.front : 1 - cfg.front) * 0.5) / (c.spec.spring * 1000) + 0.028,
    )
    c.wheels[i] = clamp(h - c.y - lean - flat, -droop, 0.145) + lean
  }
}
