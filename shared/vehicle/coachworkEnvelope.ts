import profiles from '../bodyProfiles.json'
import { dimensions, type Model } from '../catalog'

// Both the collision hull and the rendered bumper fit use the same stock
// profile. A body kit must never confer extra ramming reach online.
export const bumperRadius = 0.04
export function hullSize(shape: Model['shape']) {
  const [sx, sz] = dimensions[shape],
    p = profiles[shape]
  return { width: (0.925 + p.haunch * 0.55) * sx, front: p.front_end * sz, rear: p.rear_end * sz }
}
