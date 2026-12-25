import { course, courseSegments, events, type Event, type Segment } from './race'
import { angle, crossing, ring, roads } from './roads'
import { onlineExtensions } from './onlineRoutePlan'

// Career event objects and saved record IDs remain untouched. All transport
// peers derive the exact same versioned route from authored city roads.
export const maxCircuitLaps = 8
export const longRingId = 31
export function defaultCircuitLaps(id: number) {
  const e = events[id]
  if (e?.kind !== 'circuit') return undefined
  return (e.laps ?? 1) * (id === longRingId ? 1 : 2)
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
  else if (raw.kind === 'drag') {
    // Lumen's original 896m avenue physically ends at a right-angle junction.
    // A longer drag cannot continue through that turn safely. Its network
    // edition uses the distinct 1.22km western runway approach, not a fake
    // length or repeated obstacle. The career's original avenue is unchanged.
    if (id === 38) {
      route = roads[16]
      start = 30
    }
    if (id === 16) start = 510 // Same coastal avenue, extend back onto its straight approach.
    if (id === 25) start = 870 // Preserve the authored furnace stretch, avoid the sharpest far bend.
    length = Math.round(raw.length * (id === 25 ? 1.82 : 1.9))
    if (start + length + 24 > route.length) throw Error('Invalid extended drag ' + id)
    // Existing barriers retain their physical places on the two moved starts.
    // The relocated city drag keeps the original relative timings.
    const delta = id === 16 || id === 25 ? raw.start - start : 0
    const slots = (raw.closures ?? []).map((q) => ({ ...q, at: q.at + delta, lanes: [...q.lanes] }))
    const last = slots.at(-1)?.at ?? 0
    if (delta > 0)
      for (const at of [275, 340, 410]) {
        const station = start + at
        if (
          slots[0].at - at < 220 ||
          crossing(route.at(station), 18) ||
          Math.abs(angle(route.at(station + 16).yaw - route.at(station - 16).yaw)) > 0.22
        )
          continue
        slots.unshift({ at, lanes: [1] })
        break
      }
    for (let at = Math.max(last + 235, Math.round(length * 0.7)); at < length - 150; at += 260) {
      let found = false
      for (const shift of [0, 18, -18, 36, -36, 54, -54]) {
        const pos = at + shift
        if (pos > length - 95 || pos < (slots.at(-1)?.at ?? 0) + 145) continue
        const s = start + pos,
          p = route.at(s)
        if (crossing(p, 18) || Math.abs(angle(route.at(s + 16).yaw - route.at(s - 16).yaw)) > 0.25) continue
        slots.push({ at: pos, lanes: [slots.length % 4] })
        found = true
        break
      }
      if (!found) continue
    }
    closures = slots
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
  if (rounds === undefined && (ratio < 1.8 || ratio > 2.3))
    throw Error('Online route outside approved length ' + id)
  cached.set(key, next)
  return next
}
