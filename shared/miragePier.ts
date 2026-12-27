import { ground, mix } from './roads'

// The deck, ramp, western rail and arch are all in world metres.
// The ramp overlaps the promenade, so clipping never leaves a transverse seam.
export const pier = {
  x: -1210,
  z: 137,
  deckY: 2.135,
  lipY: 1.77,
  west: -1282.8,
  east: -1147,
  lip: -1139,
  width: 29,
  ramp: 8.5,
  first: 856,
  last: 1812,
  opening: 1340,
  resume: 1376,
}
export const promenade = (ri: number, s: number, side: number) =>
  ri === 14 && side < 0 && s >= pier.first && s <= pier.last
const corner = (x: number, dz: number) => ({ x, z: pier.z + dz })
export const pierContour = [
  corner(pier.west, -pier.width),
  corner(pier.west, pier.width),
  corner(pier.east, pier.width),
  corner(pier.east, pier.ramp),
  corner(pier.lip, pier.ramp),
  corner(pier.lip, -pier.ramp),
  corner(pier.east, -pier.ramp),
  corner(pier.east, -pier.width),
]
export function pierLift(x: number, z: number) {
  if (x > pier.lip || x < pier.west || Math.abs(z - pier.z) > pier.width) return
  if (x <= pier.east) return pier.deckY - ground(x, z)
  if (Math.abs(z - pier.z) <= pier.ramp)
    return mix(pier.deckY, pier.lipY, (x - pier.east) / (pier.lip - pier.east)) - ground(x, z)
}
