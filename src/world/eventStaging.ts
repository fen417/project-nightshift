// The staging layer only reads the live course. It never places bodies, changes
// a run clock, advances a gate, or creates a second street/online authority.
import { closest } from '../../shared/roadGraph'
import { edge, facilityAt, yardAt } from '../../shared/curbs'
import { angle, areaOf, clamp, ground, mod, offset, roads, type Pose } from '../../shared/roads'
import { tunnelStart, tunnelEnd } from '../../shared/shelter'
import type { Event } from '../../shared/race'

export type MeetMood = 'talk' | 'film' | 'launch' | 'finish' | 'win' | 'watch' | 'scatter'
export const crewSize = (grade: number) => (grade >= 3 ? 6 : grade >= 2 ? 4 : 0)
export type MeetSite = { p: Pose; side: number; ri: number; area: number; id: number }
export function gridFilm(countdown: number, repeated: boolean, skip: boolean) {
  if (skip || countdown <= 0 || countdown > 3) return undefined
  const elapsed = 3 - countdown
  const end = repeated ? 0.82 : 2.1
  if (elapsed >= end) return undefined // the last 0.9 s always belongs to the driver's chosen camera
  const second = !repeated && elapsed >= 1.07
  return { second, blend: clamp(second ? (elapsed - 1.07) / 1.03 : elapsed / (repeated ? end : 1.07)) }
}
export const seeFinish = (won: boolean, failed: boolean): MeetMood =>
  failed ? 'watch' : won ? 'win' : 'finish'
export function curbRoom(p: Pose) {
  let d = Infinity
  for (let i = 0; i < roads.length; i++) {
    const near = roads[i].nearest(p)
    d = Math.min(d, near.d - Math.abs(edge(i, near.s, near.lane < 0 ? -1 : 1)))
  }
  return d
}
export function meetSite(at: Pose, e: Pick<Event, 'area'>, id: number): MeetSite | undefined {
  const near = closest(at),
    r = roads[near.ri]
  // Tangent to the actual street (the course can cut a corner or run in reverse).
  // Don't place people in lay-bys, another road, garage entrances or the enclosed tunnel.
  const steps = [0, 8, -8, 16, -16, 25, -25, 37, -37, 49, -49, 62, -62, 75, -75]
  for (const delta of steps) {
    const raw = near.s + delta
    const s = r.loop ? mod(raw, r.length) : raw
    if (!r.loop && (s < 8 || s > r.length - 8)) continue
    if (near.ri === 0 && ((s > 1626 && s < 1808) || (s > tunnelStart - 8 && s < tunnelEnd + 8))) continue
    for (const side of [id % 2 ? 1 : -1, id % 2 ? -1 : 1]) {
      if (facilityAt(near.ri, s, side, 29) || yardAt(near.ri, s, side, 33)) continue
      // Sidewalk kiosks, benches and bus shelters use alternate 16 m bays
      // (pavement.dressing); reserve their whole footprint including bench ends.
      const station = Math.round(s / 16) * 16
      if (
        near.ri < 14 &&
        near.ri !== 2 &&
        near.ri !== 6 &&
        areaOf(near.ri, station) < 2 &&
        (near.ri !== 0 || station <= 675) &&
        (station / 16 + near.ri * 5 + (side === 1 ? 3 : 0)) % 2 === 0 &&
        Math.abs(station - s) < 9.7
      )
        continue
      const p = r.at(s, side * (r.halfWidth + (near.ri >= 15 ? 3.14 : 2.8)))
      const safe = [-1.4, 1.4].every((x) => [-6.75, 0, 6.75].every((z) => curbRoom(offset(p, x, z)) > 0.58))
      if (safe) return { p, side, area: e.area, id, ri: near.ri }
    }
  }
}
export interface StageActor extends Pose {
  y: number
}
export function gridPose(
  cars: readonly StageActor[],
  e: Pick<Event, 'kind' | 'area'>,
  shot: NonNullable<ReturnType<typeof gridFilm>>,
  aspect: number,
) {
  // Duel opener features the physical rival, not a duplicate model. Timed,
  // checkpoint, radar and drift solos frame the player's car instead.
  const rival = !shot.second && cars.length > 1
  const actor = cars[rival ? 1 : 0],
    u = shot.blend
  const height = shot.second ? 1.32 + 0.45 * u : e.kind === 'drag' ? 0.5 + 0.17 * u : 0.66 + 0.29 * u
  const longitudinal = shot.second ? 5.05 - u * 0.9 : -2.35 + u * 4.64
  const lateral = shot.second ? 3.2 + 0.36 * u : 2.74 + 0.28 * u
  const preferred = e.area % 2 ? -1 : 1
  // Select a side for the entire dolly, not anew as it passes the neighbouring cars.
  // Compare the swept path and its sightline to every other body on the starting grid.
  let side = preferred,
    best = -Infinity
  for (const sign of [preferred, -preferred]) {
    let clearance = 9
    for (const z of shot.second ? [4.1, 5.2] : [-2.6, 0, 2.6]) {
      const eye = offset(actor, sign * (shot.second ? 3.41 : 2.91), z)
      for (const car of cars)
        if (car !== actor) {
          const dx = eye.x - car.x,
            dz = eye.z - car.z
          const x = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw))
          const f = Math.abs(dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw))
          clearance = Math.min(clearance, Math.max(x - 1.28, f - 2.72))
        }
    }
    if (clearance > best) {
      best = clearance
      side = sign
    }
  }
  const eye = offset(actor, lateral * side, longitudinal)
  const aim = offset(actor, 0, shot.second ? -0.32 : longitudinal * 0.32)
  return {
    eye: [eye.x, Math.max(actor.y + height + (best < 0.12 ? 2.55 : 0), ground(eye.x, eye.z) + height), eye.z],
    aim: [aim.x, actor.y + 0.75, aim.z],
    fov: clamp(0.84 + 0.27 * Math.max(0, 1.45 - aspect), 0.84, 1.4),
  }
}
export function armDirection(mood: MeetMood, t: number, index: number) {
  const tick = t * (2.7 + (index % 3) * 0.36) + index * 2.18
  const wiggle = (rate: number) => Math.sin(tick * rate)
  switch (mood) {
    case 'talk':
      return -0.42 + 0.23 * wiggle(0.65)
    case 'film':
      return -1.36 + 0.09 * wiggle(0.7)
    case 'launch':
      return -2.32 + 0.24 * wiggle(1.5)
    case 'win':
      return -2.68 + 0.32 * wiggle(2.1)
    case 'finish':
      return -1.68 + 0.27 * wiggle(1.3)
    case 'watch':
      return -0.61 + 0.05 * wiggle(0.4)
    case 'scatter':
      return -0.27 + 0.49 * wiggle(1.8)
  }
}
export function readableFacing(p: Pose, eye: Pose) {
  return p.yaw + clamp(angle(Math.atan2(eye.x - p.x, eye.z - p.z) - p.yaw), -0.82, 0.82)
}
