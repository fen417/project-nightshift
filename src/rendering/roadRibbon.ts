// Two neighbouring cross-sections are sufficient for all six banked lanes.
// Batch.quad copies its arguments: no retained references to these scratch rows.
import { roadLayer, roads, ground } from '../../shared/roads'
import { edge } from '../../shared/curbs'
import type { Point } from './geometry'

export function walkRoadRibbon(
  ri: number,
  segments: number,
  span: (i: number, a: number, b: number, start: readonly Point[], end: readonly Point[]) => void,
) {
  const road = roads[ri],
    width = road.halfWidth,
    lift = roadLayer(ri)
  const row = () => Array.from({ length: 7 }, (): Point => [0, 0, 0])
  let left = row(),
    right = row(),
    a = 0
  const sample = (s: number, points: Point[]) => {
    const p = road.at(s),
      c = Math.cos(p.yaw),
      f = Math.sin(p.yaw)
    for (let k = -3; k <= 3; k++) {
      const lane = k === -3 || k === 3 ? edge(ri, s, Math.sign(k)) : (width * k) / 3
      const v = points[k + 3]
      v[0] = p.x + lane * c
      v[2] = p.z - lane * f
      v[1] = ground(v[0], v[2]) + lift
    }
  }
  sample(0, left)
  for (let i = 0; i < segments; i++) {
    const b = (road.length * (i + 1)) / segments
    sample(b, right)
    span(i, a, b, left, right)
    const swap = left
    left = right
    right = swap
    a = b
  }
}
