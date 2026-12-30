// One stationary layout on all peers. Live cruiser poses are not stable anchors:
// a collision can knock a block unit sideways while the barriers stay put.
import { lanePose } from '../roadGraph'
import { clamp, offset, roads } from '../roads'
import type { Block } from './sites'

export interface CordonState {
  ri: number
  s: number
  dir: number
  side: number // Side of the clear marked lane, relative to race travel.
  broken: number // One bit per breakaway panel; a late join needs no previous frame.
}
const laneWidth = 5.8
const panelCount = (width: number) => clamp(Math.round((2 * width - laneWidth) / 2.13), 1, 16)
export const validCordon = (b: CordonState) =>
  !!b &&
  Number.isInteger(b.ri) &&
  !!roads[b.ri] &&
  Number.isFinite(b.s) &&
  b.s >= 0 &&
  b.s <= roads[b.ri].length &&
  (b.dir === -1 || b.dir === 1) &&
  (b.side === -1 || b.side === 1) &&
  Number.isInteger(b.broken) &&
  b.broken >= 0 &&
  b.broken < 2 ** panelCount(roads[b.ri].halfWidth)

export function raceCordon(state: CordonState, now: number): Block {
  const { ri, s, dir, side } = state,
    width = roads[ri].halfWidth
  const point = lanePose({ ri, s, dir }),
    blocked = 2 * width - laneWidth
  const count = panelCount(width)
  return {
    ri,
    s,
    dir,
    point,
    width,
    at: now,
    gap: side * (width - laneWidth / 2),
    traps: Array.from({ length: count }, (_, i) => ({
      point: offset(point, side * (-width + ((i + 0.5) * blocked) / count), -1),
      kind: 'barrier',
      dir: 1,
      broken: -1,
    })),
  }
}
