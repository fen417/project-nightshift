import { course, courseSegments, events, type Event, type Segment } from './race'
import { connections, ring, roads } from './roads'
import { streetSegments } from './streetCourses'
import { dragTraffic } from './dragTraffic'
import { onlineExtensions } from './onlineRoutePlan'

// All peers derive the exact same route from the versioned road plan.
export const maxCircuitLaps = 8
export const longRingId = 31
export function defaultCircuitLaps(id: number) {
  const e = events[id]
  if (e?.kind !== 'circuit') return undefined
  return (e.laps ?? 1) * (id === longRingId || e.marathon ? 1 : 2)
}
export function validCircuitLaps(id: number, laps: unknown) {
  return (
    laps === undefined ||
    (events[id]?.kind === 'circuit' &&
      typeof laps === 'number' &&
      Number.isInteger(laps) &&
      laps >= 1 &&
      laps <= maxCircuitLaps)
  )
}
const cached = new Map<string, Event>()
export function onlineEvent(id: number, laps?: number): Event {
  const raw = events[id]
  if (!raw || !validCircuitLaps(id, laps)) throw Error('Invalid online course')
  const rounds = raw.kind === 'circuit' ? (laps ?? defaultCircuitLaps(id)!) : undefined
  const key = id + ':' + (rounds ?? 0)
  const old = cached.get(key)
  if (old) return old
  let route = raw.route ?? ring,
    start = raw.start,
    length = raw.length * 2
  let closures = raw.closures
  if (rounds !== undefined) length = route.length * rounds
  else if (id === 0) {
    // Leave the ring once, then follow the post office and clockmakers'
    // streets. No second pass over the start as in the old online sprint.
    route = course(false, [0, 0, connections[109].find(q => q.ri === 0)!.s],
      ...streetSegments(109, [51, 105], [50, 106], [9, 12], [6, 11], [10, 96], [47, 99], [10, 22]))
    length = route.length - 62
  } else if (raw.kind === 'duel' && raw.marathon) {
    // The new long duels span a full physical lap per leg.
    length = raw.length
  } else if (raw.kind === 'drag') {
    // Lumen's original 896m avenue physically ends at a right-angle junction.
    // A longer drag cannot continue through that turn safely. Its network
    // edition uses the distinct 1.22km western runway approach, not a fake
    // length or repeated obstacle. The career's original avenue is unchanged.
    if (id === 38) {
      route = roads[16]
      start = 30
    }
    if (id === 16) start = 510 // Same coastal avenue, extend back onto its straight approach.
    if (id === 22) start = 910 // Finish on the runway, before its tight taxiway exit.
    if (id === 25) start = 520 // Leave the foundry bends behind before reaching top speed.
    length = raw.dragCourse === 'embankment' ? 1700 : Math.round(raw.length * (id === 25 ? 1.82 : 1.9))
    if (start + length + 24 > route.length) throw Error('Invalid extended drag ' + id)
    if (!raw.dragCourse) throw Error('Missing drag traffic ' + id)
    closures = dragTraffic(raw.dragCourse, true)
  } else if (!route.loop) {
    const extra = onlineExtensions[id]
    if (extra) {
      const source = courseSegments(route) ?? [[roads.indexOf(route), 0, route.length] as Segment]
      route = course(false, ...source, ...extra)
      length = route.length - start - 22
    } else if (start + length + 22 > route.length) throw Error('Missing physical route extension ' + id)
  }
  const ratio = length / raw.length
  const target = raw.kind === 'time' || raw.kind === 'drift' ? Math.round(raw.target * ratio) : raw.target
  const next: Event = {
    ...raw,
    networkEdition: true,
    ...(raw.route || route !== ring ? { route } : {}),
    start,
    length,
    target,
    ...(rounds !== undefined ? { laps: rounds } : {}),
    ...(closures ? { closures } : {}),
  }
  if (rounds === undefined && (ratio < 1 || ratio > 2.3 ||
      (ratio < 1.8 && raw.dragCourse !== 'embankment' && !raw.marathon)))
    throw Error('Online route outside approved length ' + id)
  cached.set(key, next)
  return next
}
