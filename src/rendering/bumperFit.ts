import { dimensions, type Model } from '../../shared/catalog'
import { bumperRadius, hullSize } from '../../shared/vehicle/coachworkEnvelope'

// Flexible splitter lips may sit outside the hard bumper, but never by
// a visible quarter metre. Ease only the tips; leave mounts, recesses and
// all stock surfaces untouched. Fit once when building the mesh, not per frame.
export function fitBumperTips(
  shape: Model['shape'],
  xyz: Float32Array,
  normal: Float32Array,
  at = 0,
  end = xyz.length,
) {
  const { front, rear } = hullSize(shape),
    sz = dimensions[shape][1]
  const onset = bumperRadius + 0.025,
    length = 0.055
  for (let i = at; i < end; i += 3) {
    const z = xyz[i + 2] * sz,
      sign = z < 0 ? -1 : 1,
      edge = sign > 0 ? front : rear
    const excess = Math.abs(z) - edge - onset
    if (excess <= 0) continue
    const t = Math.tanh(excess / length)
    xyz[i + 2] = (sign * (edge + onset + length * t)) / sz
    // Inverse transpose for this longitudinal-only, C1-compressed layer.
    const n = normal[i + 2] / Math.max(0.01, 1 - t * t),
      inv = 1 / Math.hypot(normal[i], normal[i + 1], n)
    normal[i] *= inv
    normal[i + 1] *= inv
    normal[i + 2] = n * inv
  }
}
