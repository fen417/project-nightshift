import { clamp, distance, mod, roads, type Pose } from '../roads'
import { lanePose, upcoming } from '../roadGraph'
import { laneCentre, stopLine } from './paths'

export interface Location {
  ri: number
  dir: number
  s: number
}
export function aheadOf(a: Location, s: number) {
  const road = roads[a.ri]
  const ds = (s - a.s) * a.dir
  return road.loop ? mod(ds + road.length / 2, road.length) - road.length / 2 : ds
}

// Conservative oriented rectangles around every traffic model, including
// bumper overhang. Use both pairs of axes even on oblique approaches.
export function overlap(a: Pose, b: Pose, margin = 0.12) {
  const x = b.x - a.x,
    z = b.z - a.z
  if (Math.abs(x) > 7 || Math.abs(z) > 7 || x * x + z * z > 49) return false
  const cos = Math.abs(Math.cos(b.yaw - a.yaw)),
    sin = Math.abs(Math.sin(b.yaw - a.yaw))
  const w = 1.08,
    l = 2.52,
    side = w * (1 + cos) + l * sin + margin,
    along = l * (1 + cos) + w * sin + margin
  const sa = Math.sin(a.yaw),
    ca = Math.cos(a.yaw),
    sb = Math.sin(b.yaw),
    cb = Math.cos(b.yaw)
  return (
    Math.abs(x * ca - z * sa) < side &&
    Math.abs(x * sa + z * ca) < along &&
    Math.abs(x * cb - z * sb) < side &&
    Math.abs(x * sb + z * cb) < along
  )
}

export interface Detour {
  // Longitudinal coordinates in the direction of travel. Do not retarget
  // a committed path if the player starts moving again.
  meters: number
  start: number
  alongside: number
  end: number
  offset: number
}
export function planDetour(
  a: Location,
  player: Pose,
  position: { s: number; lane: number },
): Detour | undefined {
  const road = roads[a.ri]
  const ds = aheadOf(a, position.s)
  if (ds < 10 || ds > 33) return
  const side = position.lane * a.dir
  const centre = laneCentre(a.ri)
  const theta = road.at(position.s).yaw - player.yaw
  const width = 1.08 * Math.abs(Math.cos(theta)) + 2.52 * Math.abs(Math.sin(theta))
  if (Math.abs(side - centre) > width + 1.26) return
  const gap = width + 1.59
  // A detour rotates the hull toward the verge. Leave extra shoulder for
  // the bumper's sweep on a narrow curved street, not just the static half-width.
  const edge = road.halfWidth - (road.halfWidth < 8 ? 1.92 : 1.58)
  // Passing via the opposing lane is never allowed. If neither corridor
  // fits, wait for the obstruction to move.
  const want = side + gap <= edge ? Math.min(edge, Math.max(side + gap, centre + 3.38)) : side - gap
  if (want < 1.91 || want > edge || Math.abs(want - centre) > 4.35) return
  const next = upcoming(a)
  const available = (next?.ahead ?? Infinity) - stopLine - ds
  if (available < 13) return
  const end = ds + Math.min(19.5, available - 0.25)
  return { meters: 0, start: Math.max(0, ds - 18), alongside: ds, end, offset: want - centre }
}

export function laneAt(ri: number, pass?: Detour) {
  const center = laneCentre(ri)
  if (!pass) return center
  const { meters, start, alongside, end } = pass
  const k = clamp(
    Math.min((meters - start) / (alongside - 4.6 - start), (end - meters) / (end - alongside - 4.6)),
  )
  return center + pass.offset * k * k * (3 - 2 * k)
}
export function poseAt(a: Location, pass?: Detour) {
  const p = lanePose(a, laneAt(a.ri, pass))
  if (pass) {
    const d = 0.07
    const back = laneAt(a.ri, { ...pass, meters: pass.meters - d })
    const front = laneAt(a.ri, { ...pass, meters: pass.meters + d })
    p.yaw += Math.atan((front - back) / (d * 2))
  }
  return p
}

export function stopSpeed(gap: number, lead = 0) {
  return Math.max(0, Math.min(gap * 1.32 + lead, Math.sqrt(lead * lead + 8.1 * Math.max(0, gap))))
}

// A small arc-length correction keeps speed stable on the inside and
// outside of bends as well as when moving across to the next lane.
export function stepLane(a: Location, p: Pose, ds: number, pass?: Detour) {
  const road = roads[a.ri]
  const projected = (step: number) => {
    const s = a.s + step * a.dir
    const loc = { ri: a.ri, s: road.loop ? mod(s, road.length) : clamp(s, 0, road.length), dir: a.dir }
    const pose = poseAt(loc, pass ? { ...pass, meters: pass.meters + step } : undefined)
    return { pose, s: loc.s, step }
  }
  const trial = projected(ds)
  const d = distance(trial.pose, p)
  return d > 0.0005 && Math.abs(d - ds) > 0.001 ? projected(ds * clamp(ds / d, 0.5, 2)) : trial
}
