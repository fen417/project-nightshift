import { gateInside } from '../../shared/raceGates'
import type { Run } from '../../shared/race'
import { angle, clamp, offset, type Pose, type Road } from '../../shared/roads'

type Point = Pick<Pose, 'x' | 'z'>

// Restrict projection to this gate interval and its shoulders. Global nearest
// can jump onto a different leg of a circuit at a crossing. Distances in a
// bypass are its canonical stationing (the same convention as Run.checkpoint).
function station(road: Road, car: Point, from: number, to: number, expected: number) {
  const path = road.samples,
    length = road.length
  const previous = road.at(expected)
  const continuity = 0.48 * clamp((28 - Math.hypot(car.x - previous.x, car.z - previous.z)) / 15)
  let best = Infinity,
    at = clamp(expected, from, to)
  const first = road.loop ? Math.floor(from / length) : 0
  const last = road.loop ? Math.floor(to / length) : 0
  for (let lap = first; lap <= last; lap++) {
    const base = lap * length,
      low = clamp(from - base, 0, length),
      high = clamp(to - base, 0, length)
    let l = 0,
      h = path.length - 1
    while (h > l + 1) {
      const m = (l + h) >> 1
      if (path[m].s <= low) l = m
      else h = m
    }
    for (let i = l; i < path.length - 1 && path[i].s <= high; i++) {
      const a = path[i],
        b = path[i + 1],
        dx = b.x - a.x,
        dz = b.z - a.z
      const ds = b.s - a.s,
        sq = dx * dx + dz * dz
      if (ds <= 0 || sq <= 0) continue
      const t = clamp(
        ((car.x - a.x) * dx + (car.z - a.z) * dz) / sq,
        Math.max(0, (low - a.s) / ds),
        Math.min(1, (high - a.s) / ds),
      )
      const s = base + a.s + ds * t
      // Two sides of a tight hairpin can both fit under the driver's lane.
      // Prefer the latest measured race station when distances are ambiguous.
      const dist =
        (car.x - a.x - dx * t) ** 2 + (car.z - a.z - dz * t) ** 2 + ((s - expected) * continuity) ** 2
      if (
        dist < best - 0.00001 ||
        (Math.abs(best - dist) < 0.00001 && Math.abs(s - expected) < Math.abs(at - expected))
      ) {
        best = dist
        at = s
      }
    }
  }
  return at
}

export function raceBearing(run: Run, car: Pose & { speed: number }, authority?: Point) {
  if (run.done || run.failed) return undefined
  const route = run.route,
    start = run.event.start,
    line = start + run.next
  const gate = run.checkpoint(),
    lead = clamp(13 + Math.abs(car.speed) * 0.3, 13, 28)
  let expected = start + run.progress
  if (authority) {
    // Centre the search on the *displayed* car, not the older packet: otherwise
    // an acknowledgement could jump between two nearby legs of a hairpin.
    const q = route.at(expected)
    expected += clamp(
      (car.x - authority.x) * Math.sin(q.yaw) + (car.z - authority.z) * Math.cos(q.yaw),
      -26,
      26,
    )
  }
  // At the timing plane the inside wheel path on a hairpin can barely move
  // while the road station advances several metres. Anchor both sides of an
  // acknowledgement to the same physical line, not different packet stations.
  // Ordinary split timestamps must never pull the arrow back towards an
  // invisible line. Only anchor to a real checkpoint or the previous lap.
  const last = start + (run.event.kind === 'checkpoint' ? run.last : run.next - run.event.length / (run.event.laps ?? 1)),
    near = Math.abs(expected - line) < Math.abs(expected - last) ? line : last
  if (Math.abs(expected - near) < 21) {
    const q = near === line ? gate : route.at(near)
    const x = car.x - q.x,
      z = car.z - q.z
    const w = clamp((17 - Math.hypot(x, z)) / 6) * clamp((21 - Math.abs(expected - near)) / 6)
    expected += (near + x * Math.sin(q.yaw) + z * Math.cos(q.yaw) - expected) * w
  }
  const s = station(route, car, Math.max(last - 26, expected - 55), Math.min(expected + 65, line + 34), expected)
  const tangent = route.at(s),
    lane = (car.x - tangent.x) * Math.cos(tangent.yaw) - (car.z - tangent.z) * Math.sin(tangent.yaw)
  const sin = Math.sin(gate.yaw),
    cos = Math.cos(gate.yaw)
  const along = (p: Point) => (p.x - gate.x) * sin + (p.z - gate.z) * cos
  const side = (p: Point) => (p.x - gate.x) * cos - (p.z - gate.z) * sin
  const beyond = along(car)
  // The client may already be through the opening while the last accepted
  // snapshot and gate count still describe the approach. Check its actual
  // swept crossing, not just proximity, so a missed line really sends us back.
  let pending = false
  if (authority && beyond > 0 && beyond <= 26 && s >= line - 4) {
    const was = along(authority)
    if (was <= 0 && was >= -32 && Math.cos(car.yaw - gate.yaw) > 0) {
      const cross = (side(authority) * beyond - side(car) * was) / (beyond - was)
      pending = gateInside(gate, cross)
    }
  }
  const recover = s >= line - 4 && beyond > 0.15 && !pending
  let target: Pose
  if (recover) {
    // Re-enter from the approach side. Driving back to the centre of the
    // gate on a reverse heading cannot satisfy Run's forward crossing test.
    target = route.at(line - 10)
  } else {
    // On a hairpin a long chord cuts across the opposing carriageway.
    // Shorten the sampled stretch as the *road* turns, independent of car yaw.
    let reach = lead
    for (const sample of [5, 10, 15, 20, 25]) {
      if (sample > lead) break
      const turn = Math.abs(angle(route.at(s + sample).yaw - tangent.yaw))
      if (turn > 0.01) reach = Math.min(reach, Math.max(4, (0.62 * sample) / turn))
    }
    const look = s + reach,
      aim = route.at(look)
    // at() clamps on an open road. At its last plane continue the final
    // tangent instead of taking atan2(0,0) or sighting a point behind us.
    target = !route.loop && look > route.length ? offset(aim, 0, look - route.length) : aim
    // Carry the current legal lateral offset with the heading chord, not
    // around the radius of a tight apex (inner lanes can intersect there).
    const keep = line - s > 32 ? lane : clamp(lane, gate.left + 0.45, gate.right - 0.45)
    target.x += keep * Math.cos(tangent.yaw)
    target.z -= keep * Math.sin(tangent.yaw)
  }
  const dx = target.x - car.x,
    dz = target.z - car.z
  const heading = dx * dx + dz * dz < 0.000001 ? target.yaw : Math.atan2(dx, dz)
  return {
    bearing: angle(heading - car.yaw),
    recover,
    metres: pending ? 0 : Math.round(recover ? Math.hypot(gate.x - car.x, gate.z - car.z) : Math.max(0, line - s)),
  }
}
