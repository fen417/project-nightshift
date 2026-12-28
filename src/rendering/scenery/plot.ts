import { ground, offset, roads, type Pose } from '../../../shared/roads'
import { Front } from '../frontage'
import type { Batch } from '../geometry'
import type { GroundLight } from '../groundLight'
import { terrainBed } from './taigaTerrain'

export type Site = [
  road: number,
  station: number,
  side: 1 | -1,
  setback: number,
  width: number,
  depth: number,
]

export function facade(ri: number, s: number, side: number, setback: number) {
  const road = roads[ri]
  const p = road.at(s, side * (road.halfWidth + setback))
  p.yaw += (side * Math.PI) / 2
  return p
}

// The terrain triangles and the paved forecourts use different height functions.
// Place each plinth once, overlapping the lower of the two on every exposed edge.
export function plinth(b: Batch, light: GroundLight, p: Pose, w: number, d: number, lamp: number) {
  let low = Infinity,
    high = -Infinity
  const nx = Math.ceil(w / 9),
    nz = Math.ceil(d / 9)
  for (let i = 0; i <= nx; i++) {
    for (let j = 0; j <= nz; j++) {
      const { x, z } = offset(p, w * (i / nx - 0.5), (d * j) / nz)
      const bed = terrainBed(x, z)
      low = Math.min(low, bed)
      high = Math.max(high, bed, ground(x, z))
    }
  }
  const a = new Front(b, p, high + 0.11)
  const h = high - low + 0.53
  a.box(0, -h / 2, d / 2, w, h, d, 0x545962, 12)
  a.box(0, -0.068, d / 2, w + 0.09, 0.15, d + 0.09, 0x767478, 15)
  light.spot(offset(p, 0, d * 0.45), w * 0.69, d * 0.78, 0, 0, 0.51)
  light.spot(p, Math.min(w * 0.55, 17), 6.7, lamp, 0.46)
  return a
}
