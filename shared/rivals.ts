import { character } from './vehicle/character'
import type { Car, Input } from './physics'
import { angle, clamp, distance, mix, mod, roads, type Road } from './roads'
import { closest } from './roadGraph'
import { styles } from './challenges'
import type { Event, Run } from './race'
import { localWet } from './shelter'

// A published starting class, chosen before the lights. The three compacts
// have comparable stock power/weight. Tuning and actual driving still matter.
export function beginnerCompactSlot(car: Car, event: Event, level: number, index: number) {
  if (
    level !== 0 ||
    event.area !== 0 ||
    event.kind === 'drag' ||
    ![7, 8, 9].includes(car.build.id) ||
    car.spec.hp / car.spec.kg >= 0.12
  )
    return undefined
  // At the prologue split the least powerful entrant takes the short arc.
  // Don't make a first-time driver learn a shortcut just to beat a Koralla
  // with nearly twice the base power. No boost, ballast or in-race changes.
  return (event.fork?.driver === 2 ? [9, 8, 7] : [7, 8, 9])[index]
}

// Skill changes the safety margin, never engine torque or the player's results.
export const skills = [
  { straight: 0.73, corner: 0.72, braking: 0.74, space: 3.55, drag: 0.79 },
  { straight: 1, corner: 1, braking: 1, space: 3.15, drag: 0.975 },
  { straight: 1.23, corner: 1.22, braking: 1.23, space: 2.85, drag: 1 },
]
type Skill = (typeof skills)[number]
type Field = number | 'network'
// Published, race-long intent for stock multiplayer grids. These are safe
// target speeds/deceleration, not physical multipliers or position catch-up.
const onlineSkill: Skill = { straight: 1, corner: 1, braking: 1, space: 2.85, drag: 1 }
function onlinePace(slot: number, length: number, rain: number, power: number) {
  // Choose a fixed wet-endurance margin before the lights: higher-output
  // cars risk more at corner entry/exit over a long stint. Never read the
  // player's position, elapsed gap, or standings for this choice.
  const stint = rain * clamp((length - 6000) / 5000)
  const reserve = 1 + stint * (0.05 * clamp((0.25 - power) / 0.12) - 0.15 * clamp((power - 0.235) / 0.16))
  return [1, 0.98, 0.99][slot] * reserve
}
const spacing = 5
const tracks = new WeakMap<Road, ReturnType<typeof survey>>()
const cityTracks = new WeakMap<Road, ReturnType<typeof survey>>()
function survey(road: Road, urban = false) {
  const count = Math.ceil(road.length / spacing)
  const ds = road.length / count
  const points = Array.from({ length: count + 1 }, (_, i) => {
    const s = ds * i
    const p = road.at(s)
    const surface = roads[closest(p).ri]
    const turn = angle(road.at(s + 10).yaw - road.at(s - 10).yaw)
    const entry = angle(road.at(s + 41).yaw - road.at(s + 15).yaw)
    // Turn in from the outside, clip the inside near the apex. Keep a margin
    // for the whole chassis at tight junctions and on narrow connectors.
    // The grid has adjacent square junctions: look for a narrow apex inside
    // the normal 20 m sample and retain a little passing space along its curb.
    const shortTurn = urban ? angle(road.at(s + 5).yaw - road.at(s - 5).yaw) : 0
    const tight = urban ? clamp((Math.abs(shortTurn) - 0.24) / 0.70) : 0
    const line = clamp(4 * turn - 2.7 * entry, -1.8, 1.8) * (1 - 0.24 * tight)
    const half = Math.min(5.55, surface.halfWidth - 3.85) * (1 - 0.53 * clamp((Math.abs(turn) - 0.33) / 0.7))
    return { turn, line, half, p, tight }
  })
  return { count, ds, points }
}

// Sample one road once, then build a per-car envelope. The duplicate end
// sample and the second pass propagate braking and acceleration across lap zero.
export class RacingLine {
  private track
  private speed: Float32Array
  private dry: Float32Array
  readonly skill: Skill
  private style
  constructor(
    private car: Car,
    private run: Run,
    private index: number,
    private field: Field,
  ) {
    const road = run.route
    const cache = run.event.lumen ? cityTracks : tracks
    this.track = cache.get(road) ?? survey(road, !!run.event.lumen)
    cache.set(road, this.track)
    const skill = field === 'network' ? onlineSkill : (skills[field] ?? skills[1])
    // On a highway the timing rule also applies to the computer drivers.
    this.skill =
      run.event.kind === 'highway' && field === 0
        ? { ...skill, straight: 0.95, corner: 0.92, braking: 0.95 }
        : skill
    this.style = index === 0 ? styles[run.event.area] : undefined
    this.dry = this.profile(0)
    this.speed = this.profile(1)
  }
  private profile(rain: number) {
    const { ds, points, count } = this.track
    const { spec, mode, build } = this.car
    const { event } = this.run
    const technical = !!event.route || this.run.route !== roads[0]
    // On endurance grids the lighter and lower-powered challengers can
    // commit later to the brakes. This is set before the lights and is
    // independent of the player's position, speed, distance or upgrades.
    const endurance =
      this.skill.straight >= 1 && event.kind !== 'duel' ? clamp((event.length - 3200) / 6000) : 0
    const online = this.field === 'network'
    const ability = online
      ? onlinePace(this.index, event.length, rain, spec.hp / spec.kg)
      : (this.style?.pace ?? [1, 0.974, 0.956][this.index]) +
        endurance * ([0, 0.061, 0.14][this.index] + endurance ** 2 * [0, 0.045, 0.066][this.index])
    const duel = event.kind === 'duel'
    const speedLimit =
      (spec.max / 3.6) * Math.min(1, (online ? 0.965 : duel ? 0.475 : 0.617) * ability * this.skill.straight)
    const grip = spec.grip * (mode === 'Arcade' ? 1.04 : mode === 'Simulation' ? 0.92 : 1)
    const lateral =
      (online ? (technical ? 8.1 : 9.05) : duel ? 5.18 : technical ? 5.65 : 7.56) *
      grip *
      this.skill.corner *
      ability ** 2
    const brake =
      Math.min(13, spec.brake) *
      (online ? (technical ? 0.6 : 0.65) : technical ? 0.395 : 0.51) *
      this.skill.braking *
      (this.style?.brake ?? 1)
    // Plan with the stock car's true wet response and shift map. No extra tyre/engine force for bots.
    const setup = character[spec.shape]
    const sensitivity = [0.19, 0.245, 0.13][build.compound] * setup.tires.wetSensitivity
    const wet = points.map(({ p }) => 1 - localWet(p.x, p.z, rain) * sensitivity)
    const limits = Float32Array.from(points, ({ turn, tight }, i) => {
      const curve = Math.abs(turn) / 20
      const radius = Math.max(0, 1 / Math.max(curve, 0.0001) - Math.sign(turn) * points[i].line)
      // Keep a stopping sight-distance on a wet unlit straight. This is
      // a precomputed local surface limit for *all* stock classes, not a
      // speed bonus/penalty based on who is ahead in the race.
      const stopLimit = online ? 2 * brake * wet[i] * mix(425, 185, (1 - wet[i]) / sensitivity) : Infinity
      const corner = lateral * wet[i] * radius * (1 - 0.14 * tight)
      return Math.min(speedLimit ** 2, stopLimit, Math.max(6 ** 2, corner))
    })
    for (let lap = 0; lap < (this.run.route.loop ? 2 : 1); lap++) {
      if (lap) limits[count] = limits[0]
      for (let i = count - 1; i >= 0; i--)
        limits[i] = Math.min(limits[i], limits[i + 1] + 2 * brake * wet[i] * ds)
      if (lap) limits[0] = Math.min(limits[0], limits[count])
      for (let i = 1; i <= count; i++) {
        const v = Math.sqrt(limits[i - 1])
        const gear = spec.gears.find((ratio) => v * 112 * ratio < setup.motor.shiftRpm) ?? spec.gears.at(-1)!
        const shift = v * 112 * gear > setup.motor.shiftRpm - 300 ? 0.7 : 1
        const force = Math.min(spec.nm * gear * 10.2, (spec.hp * 700) / Math.max(v, 1))
        const pull = Math.min(8.8 * grip * wet[i], Math.max(0, (force - spec.drag * v * v) / spec.kg)) * shift
        limits[i] = Math.min(limits[i], limits[i - 1] + 2 * ds * pull)
      }
    }
    return limits.map(Math.sqrt)
  }
  sample(s: number, wet: number) {
    const { points, ds, count } = this.track
    const road = this.run.route
    const u = (road.loop ? mod(s, road.length) : clamp(s, 0, road.length)) / ds
    const i = Math.min(count - 1, Math.floor(u))
    const at = (j: number) => mix(this.dry[j], this.speed[j], wet)
    const apex = this.style?.apex ?? 0.3
    return {
      speed: mix(at(i), at(i + 1), u - i),
      lane: mix(points[i].line, points[i + 1].line, u - i) * (0.65 + apex),
      half: Math.min(points[i].half, points[i + 1].half),
    }
  }
}

type Neighbour = { gap: number; lane: number; lead: number; drift: number; clearance: number }
function neighbours(road: Road, car: Car, cars: Car[], s: number) {
  const nearby: Neighbour[] = []
  const horizon = clamp(32 + car.speed * 2.2, 48, 157)
  for (const other of cars) {
    if (car === other || !other.body.isEnabled() || distance(car, other) > horizon) continue
    const p = road.nearest(other)
    const gap = road.loop ? mod(p.s - s + road.length / 2, road.length) - road.length / 2 : p.s - s
    if (gap < -21 || gap > horizon || p.d > 11.8) continue
    const a = other.yaw - road.at(p.s).yaw
    const sin = Math.sin(a),
      cos = Math.cos(a)
    nearby.push({
      gap,
      lane: p.lane,
      lead: other.speed * cos - other.lateral * sin,
      drift: other.speed * sin + other.lateral * cos,
      clearance: 1.22 * Math.abs(sin),
    })
  }
  return nearby
}

export class Rival {
  readonly line: RacingLine
  state: 'free' | 'follow' | 'pass' | 'return' | 'recover' = 'free'
  private lane: number
  private readonly startLane: number
  private boostCorridor = false
  private nextPlan = 0
  private limit = Infinity
  private held = 0
  private stuck = 0
  private best = 0
  private reverseUntil = 0
  private recoveryDeadline = 0
  private recoveryDistance = 0
  constructor(
    private car: Car,
    private run: Run,
    private index: number,
    private field: Field,
  ) {
    this.line = new RacingLine(car, run, index, field)
    this.startLane = this.lane = run.route.nearest(car).lane
  }
  private choose(s: number, current: number, cars: Car[], preferred: number, half: number) {
    const { car, run, line } = this
    const speed = Math.max(0, car.speed)
    const others = neighbours(run.route, car, cars, s)
    // Do not spend the driver's own bottle to enter an occupied lane.
    // Project crossing traffic briefly as well as longitudinal headway.
    this.boostCorridor = !others.some((o) => {
      const closing = speed - o.lead
      return (
        o.gap > -5 &&
        o.gap < Math.max(31, 14 + Math.max(0, closing) * 2) &&
        Math.min(Math.abs(o.lane - current), Math.abs(o.lane + clamp(o.drift * 0.65, -1.8, 1.8) - current)) <
          4.1
      )
    })
    const room = line.skill.space
    const paths = [preferred, this.lane, current, -half, half, -half * 0.5, half * 0.5, 0]
    let best = Infinity,
      chosen = 0,
      limit = Infinity
    let attack = false
    for (const candidate of paths) {
      const lane = clamp(candidate, -half, half)
      const change = Math.abs(lane - current)
      let cost =
        Math.abs(lane - preferred) +
        0.28 * change +
        Math.abs(lane - this.lane) * (run.time < this.held ? 2.6 : 0.34)
      let safe = Infinity
      for (const other of others) {
        const { gap, lead, drift } = other
        const closing = speed - lead
        const eta = clamp((gap - 4.8) / Math.max(0.1, closing), 0, 3.2)
        const side = other.lane + clamp(drift * Math.min(0.58, eta), -1.6, 1.6)
        const clearance = room + other.clearance
        // Keep a clear swept path across adjacent lanes, including faster
        // cars coming up from behind. Do not squeeze through a closing gap.
        const crosses = (current - side) * (lane - side) <= 0
        const separation = Math.min(Math.abs(lane - side), Math.abs(lane - other.lane))
        if (gap < 6.6 && gap > -7 - Math.max(0, -closing) * 0.8) {
          if (crosses && change > 1) cost += 140
          cost += 32 * Math.max(0, clearance - separation)
        }
        if (gap < 0 || (gap > 12 + speed * 0.32 && eta >= 3.2)) continue
        if (Math.abs(current - side) < clearance || Math.abs(preferred - side) < clearance) attack = true
        if (separation < clearance || (crosses && eta < 1.05)) {
          const headway = 5.7 + Math.max(0, lead) * 0.32
          const follow = Math.sqrt(Math.max(0, lead) ** 2 + 10.5 * Math.max(0, gap - headway))
          if (gap < headway && lead > 0) safe = Math.min(safe, Math.max(0, lead + (gap - headway) * 0.8))
          else safe = Math.min(safe, follow)
          cost += 12 + 13 * Math.max(0, clearance - separation) + 24 / (0.6 + eta)
        }
      }
      if (cost < best) {
        best = cost
        limit = safe
        chosen = lane
      }
    }
    if (attack && Math.abs(this.lane - chosen) > 1.8) this.held = run.time + 1.2
    if (this.field === 'network') {
      // Choosing an empty adjacent lane does not mean the car already occupies
      // it. Keep bumper clearance while the physical chassis is still behind
      // the leader (especially the short, two-column grid at the lights).
      for (const o of others) {
        if (o.gap <= 0 || o.gap >= 24 + Math.max(0, speed - o.lead)) continue
        const side = Math.abs(current - o.lane)
        if (side < 2.25 + o.clearance) {
          const gap = o.gap - 5.35 - speed * 0.11
          limit = Math.min(limit, Math.max(0, o.lead + gap * 1.45))
        }
      }
    }
    this.lane = chosen
    this.limit = limit
    this.state = Number.isFinite(limit)
      ? 'follow'
      : attack
        ? 'pass'
        : Math.abs(chosen - preferred) > 0.6
          ? 'return'
          : 'free'
  }
  drive(cars: Car[], wet: number): Input {
    const { car, run, line } = this
    const online = this.field === 'network'
    const road = run.route
    const p = road.nearest(car)
    const v = Math.abs(car.speed)
    const corner = Math.abs(angle(road.at(p.s + 29).yaw - road.at(p.s - 7).yaw))
    const tight = clamp((corner - 0.45) / 0.62)
    const look = clamp(6 + v * 0.42, 7, 25) * (1 - 0.22 * tight)
    const ahead = line.sample(p.s + look, wet)
    if (run.time >= this.nextPlan) {
      this.nextPlan = run.time + 0.095
      const natural = [-3.95, 4.2, -1.4][this.index] * (1 - 0.78 * tight)
      // The fourth/fifth bot reuses a driving style, not its original
      // three-car starting column. Don't aim through its neighbour at green.
      const settle = clamp(run.time / 9),
        bias = ahead.lane + natural * (1 - settle * 0.42)
      const preferred = online && settle < 1 ? mix(this.startLane, bias, settle) : bias
      const room = run.event.fork?.narrow ? 4.1 : Infinity
      this.choose(p.s, p.lane, cars, preferred, Math.min(room, ahead.half, line.sample(p.s, wet).half))
    }
    // In a six-car pack a clear passing target may be two lanes away.
    // Steer toward it progressively rather than yanking diagonally across the bend.
    const sideStep = look * (0.21 - 0.07 * tight)
    const aim = road.at(
      p.s + look,
      online ? clamp(this.lane, p.lane - sideStep, p.lane + sideStep) : this.lane,
    )
    const error = angle(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw)
    const steer = clamp((error - (car.lateral / Math.max(10, v)) * 0.22) * (0.9 + 0.00165 * v * v), -1, 1)
    const water = Math.max(...car.water)
    let target = line.sample(p.s + 6 + v * 0.16, wet).speed * (1 - 0.08 * water)
    target *= car.flats ? 0.66 : 1
    if (Math.abs(this.lane - p.lane) > 2.8 && corner > 0.16) target *= 0.88
    if (car.impact > 0 || p.d > 6.8 || Math.abs(error) > 0.65) target *= 0.67
    if (online) {
      const heading = car.yaw - road.at(p.s).yaw
      const lateralRate = car.speed * Math.sin(heading) + car.lateral * Math.cos(heading)
      const verge = Math.abs(p.lane + lateralRate * 0.55) - ahead.half
      if (p.lane * lateralRate > 0.55) target *= 1 - 0.25 * clamp(verge / 2.2)
    }
    target = Math.min(target, this.limit)
    // Try steering out under reverse first. Only an extended failure to
    // advance may tow a car, and only to a free pose behind a validated gate.
    if (run.progress > this.best + 1.5) {
      this.best = run.progress
      this.stuck = run.time
    }
    const returning = run.time < this.recoveryDeadline && car.speed > 1 && p.d < this.recoveryDistance - 0.4
    if (run.time - this.stuck > 5.5 && !returning) {
      for (const lane of [0, -3.4, 3.4]) {
        const pose = road.at(run.event.start + Math.max(0, run.last - 3), lane)
        if (cars.some((c) => c !== car && c.body.isEnabled() && distance(c, pose) < 8)) continue
        car.reset(pose)
        run.recover()
        this.best = run.progress
        this.stuck = run.time
        this.nextPlan = 0
        this.lane = lane
        break
      }
    } else if (run.time - this.stuck > 1.45 && run.time - this.stuck < 1.6 && v < 2.1) {
      const behind = road.at(p.s - 5, p.lane)
      if (!cars.some((c) => c !== car && c.body.isEnabled() && distance(c, behind) < 5.5)) {
        // A car squeezed onto the verge may need to back a full chassis
        // length away from a wall/curb. Leave time to drive back into its
        // lane before demanding a new maximum of race progress.
        const offRoad = p.d > 5.8
        this.reverseUntil = run.time + (offRoad ? 2.4 : 1.05)
        if (offRoad) {
          this.recoveryDistance = p.d
          this.recoveryDeadline = this.reverseUntil + 3.4
        }
      }
    }
    if (run.time < this.reverseUntil) {
      this.state = 'recover'
      return { gas: 0, brake: 0.86, steer: -steer, hand: false }
    }
    // Same actuator, charge and traction limits as the player. A short
    // sightline, lane change, brake zone or loss of grip cancels the burst.
    let nitro = false
    if (
      line.skill.straight >= 1 &&
      this.boostCorridor &&
      (this.state === 'free' || (online && this.state === 'pass' && Math.abs(this.lane - p.lane) < 0.55)) &&
      !car.flats &&
      car.nitroCharge > (car.nitroActive ? 0.015 : 0.28) &&
      v > (online ? 10.5 : 13) &&
      car.gear > 0 &&
      !car.impact &&
      water < 0.72 &&
      Math.abs(car.lateral) < 1.05 &&
      Math.abs(error) < 0.1 &&
      Math.abs(this.lane - p.lane) < 1.05 &&
      Math.abs(steer) < 0.16 &&
      corner < 0.18 &&
      run.event.length - run.progress > 20
    ) {
      const future = clamp(24 + v * 1.35, 45, 105)
      const bend = Math.abs(angle(road.at(p.s + future).yaw - road.at(p.s + 5).yaw))
      const midway = Math.abs(angle(road.at(p.s + future * 0.52).yaw - road.at(p.s + 5).yaw))
      const later = Math.min(
        line.sample(p.s + future * 0.52, wet).speed,
        line.sample(p.s + future, wet).speed,
      )
      if (bend < 0.17 && midway < 0.12 && later > v + 0.8 && target > v + 1.4) nitro = true
    }
    const style = this.index === 0 ? styles[run.event.area] : undefined
    return {
      nitro,
      gas: car.gear < 0 ? 1 : clamp((target - v) * 0.52),
      brake: car.gear < 0 || v < 0.55 ? 0 : clamp((v - target) * 0.32),
      steer,
      hand:
        !!style?.hand &&
        v > 16 &&
        v < 21 &&
        p.d < 2.5 &&
        v > target &&
        corner > 0.42 &&
        Math.abs(steer) > 0.36 &&
        Math.abs(car.lateral) < 1.2 &&
        run.time % 2.4 < style.hand * 0.35,
    }
  }
}
