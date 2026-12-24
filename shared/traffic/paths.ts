import { cityLinkStart } from '../cityLinks'
import { isLumenRoad } from '../lumen'
import { angle, clamp, connections, distance, mix, roads, type Pose } from '../roads'
import { exits, lanePose, type Lane } from '../roadGraph'

// The front of a waiting vehicle stays behind the signals (14.6 m from centre).
export const stopLine = 19.25
export const laneCentre = (ri: number) => roads[ri].halfWidth * 0.323
export type Indication = -1 | 0 | 1

export function onLane(leg: Lane, ds: number, side = laneCentre(leg.ri)) {
  return lanePose({ ...leg, s: leg.s + leg.dir * ds }, side)
}

interface Sample extends Pose {
  arc: number
}

// Choose the handles from the intersection of the two lane tangents. Using
// the node centre for both handles pulls a turning car across the stop line
// of the opposite lane at the sharper T-junctions.
function curve(input: Lane, output: Lane) {
  if (input.ri === output.ri) return (v: number) => onLane(input, (2 * v - 1) * stopLine)
  const a = onLane(input, -stopLine),
    b = onLane(output, stopLine)
  const ax = Math.sin(a.yaw),
    az = Math.cos(a.yaw),
    bx = Math.sin(b.yaw),
    bz = Math.cos(b.yaw)
  const change = angle(b.yaw - a.yaw)
  const sin = ax * bz - az * bx
  const x = b.x - a.x,
    z = b.z - a.z
  const urban =
    isLumenRoad(input.ri) || isLumenRoad(output.ri) || input.ri >= cityLinkStart || output.ri >= cityLinkStart
  // Square urban curb returns need a later right-hand turn than the wide flared approaches.
  const tight = change > 0 && roads[input.ri].halfWidth + roads[output.ri].halfWidth < (urban ? 21.5 : 16)
  const k = ((4 / 3) * Math.tan(Math.abs(change) / 4)) / Math.tan(Math.abs(change) / 2) + (tight ? 0.19 : 0)
  const l = Math.abs(sin) > 0.38 ? clamp(((x * bz - z * bx) / sin) * k, 4, 18) : distance(a, b) / 3
  const r = Math.abs(sin) > 0.38 ? clamp(((ax * z - az * x) / sin) * k, 4, 18) : distance(a, b) / 3
  return (v: number) => {
    const u = 1 - v,
      blend = v * v * (3 - 2 * v),
      f = 3 * u * u * v * l,
      g = -3 * u * v * v * r
    const df = u * (1 - 3 * v) * l,
      dg = v * (3 * v - 2) * r
    const dx = 2 * u * v * x + df * ax + dg * bx,
      dz = 2 * u * v * z + df * az + dg * bz
    return {
      x: a.x + x * blend + f * ax + g * bx,
      z: a.z + z * blend + f * az + g * bz,
      yaw: Math.atan2(dx, dz),
    }
  }
}

export class Crossing {
  readonly points: Sample[] = []
  readonly length: number
  readonly speed: number
  readonly signal: Indication
  constructor(
    readonly input: Lane,
    readonly output: Lane,
  ) {
    const at = curve(input, output)
    let length = 0,
      maxCurvature = 0
    for (let i = 0; i <= 64; i++) {
      const p = at(i / 64)
      if (i) {
        const prev = this.points[i - 1],
          ds = distance(p, prev)
        length += ds
        maxCurvature = Math.max(maxCurvature, Math.abs(angle(p.yaw - prev.yaw)) / ds)
      }
      this.points.push({ ...p, arc: length })
    }
    this.length = length
    this.speed = clamp(Math.sqrt(3.1 / Math.max(0.001, maxCurvature)), 3.5, 11)
    const delta = angle(lanePose(output).yaw - lanePose(input).yaw)
    this.signal = Math.abs(delta) < 0.43 ? 0 : delta > 0 ? 1 : -1
  }
  at(arc: number) {
    let i = 0,
      j = this.points.length - 1
    while (j > i + 1) {
      const m = (i + j) >> 1
      if (arc < this.points[m].arc) j = m
      else i = m
    }
    const a = this.points[i],
      b = this.points[j]
    const v = clamp((arc - a.arc) / (b.arc - a.arc))
    return { x: mix(a.x, b.x, v), z: mix(a.z, b.z, v), yaw: a.yaw + angle(b.yaw - a.yaw) * v }
  }
}

const paths = connections.map((_, node) => {
  const legs = exits(node)
  return legs.flatMap((a) => {
    const input = { ...a, dir: -a.dir }
    return legs.filter((b) => b !== a).map((b) => new Crossing(input, b))
  })
})

export function options(node: number, ri: number, dir: number) {
  return paths[node].filter((p) => p.input.ri === ri && p.input.dir === dir)
}
