import type { RouteClosure } from './routeClosures'
import R from '#rapier'
import { CivilianContacts } from './traffic/contact'
import { isLumenRoad } from './lumen'
import { Car, rotation } from './physics'
import { stock } from './catalog'
import { angle, cityLink, clamp, connections, distance, roadLayer, mod, random, roadRoles, roads, type Pose, type Road } from './roads'
import { followRoad } from './traffic/attitude'
import { upcoming, lanePose, signalized, stops } from './roadGraph'
import { laneCentre, options, stopLine, type Crossing, type Indication } from './traffic/paths'
import { aheadOf, laneAt, overlap, planDetour, stepLane, stopSpeed, type Detour } from './traffic/spacing'

export const green = (index: number, t: number, main: boolean) => {
  if (!signalized[index]) return true
  const phase = mod(t + index * 3, 18)
  return main ? phase < 9 : phase >= 10 && phase < 17
}

interface Driver {
  c: Car
  road: Road
  ri: number
  s: number
  dir: number
  turn: number
  preference: () => number
  cruise: number
  lane: number
  next?: Crossing
  crossing?: { path: Crossing; arc: number }
  pass?: Detour
  approach?: Crossing
  wait: number
  covered: number
  indicator: Indication
}

const trafficCell = (x: number) => Math.floor(x / 24)
const incidentRoads = connections.map(links => [...new Set(links.map(link => link.ri))])
const indicators = new WeakMap<Car, Driver>()
export function trafficIndicator(car: Car) {
  return indicators.get(car)?.indicator
}

function pickTurn(a: Driver, choices: Crossing[]) {
  const other = choices.filter((q) => q.output.ri !== a.ri)
  const straight = choices.find((q) => q.output.ri === a.ri)
  if (straight && a.preference() < 0.63) return straight
  return other[Math.floor(a.preference() * other.length)] ?? straight
}

function startAt(ri: number, dir: number, initial: number) {
  const road = roads[ri]
  for (const delta of [0, 12, -12, 24, -24, 36, -36]) {
    const s = road.loop ? mod(initial + delta, road.length) : initial + delta
    if (s < 0 || s > road.length) continue
    if (stops[ri].every((q) => Math.abs(aheadOf({ ri, s, dir }, q.s)) > stopLine + 1)) return s
  }
  throw new Error('No traffic spawn outside junction on street ' + ri)
}

// A denser municipal grid and a lighter outer circuit, with a similar total
// simulation population. Do not change light-mode pursuit's allocation.
function roamCount(ri: number) {
  const length = roads[ri].length,
    role = roadRoles[ri]
  if (isLumenRoad(ri)) return Math.max(1, Math.round(length / 300))
  if (cityLink(ri)) return Math.max(1, Math.round(length / 335))
  if (ri >= 14) return Math.max(1, Math.round(length / (role === 'avenue' ? 450 : 640)))
  return role === 'country' ? Math.max(1, Math.round(length / 285)) : Math.max(2, Math.round(length / 173))
}

export class Traffic {
  drivers: Driver[] = []
  private closed?: readonly RouteClosure[]
  setRouteClosures(plan: readonly RouteClosure[]) {
    this.closed = plan.length ? plan : undefined
    for (const a of this.drivers) {
      a.next = undefined
      a.approach = undefined
    }
  }
  private choices(a: Driver, node: number) {
    const paths = options(node, a.ri, a.dir)
    return this.closed
      ? paths.filter(
          (p) => !this.closed!.some((g) => g.node === node && g.ri === p.output.ri && g.dir === p.output.dir),
        )
      : paths
  }
  private parked = 0
  constructor(world: R.World, spawn?: Pose, light = false) {
    let i = 0
    for (let ri = 0; ri < roads.length; ri++) {
      const road = roads[ri]
      const count = light ? Math.max(1, Math.round(road.length / 980)) : roamCount(ri)
      for (let index = 0; index < count; index++, i++) {
        const dir = (index + ri) % 2 ? -1 : 1
        const s = startAt(ri, dir, (road.length * (index + 0.39)) / count)
        const lane = laneCentre(ri)
        const start = lanePose({ s, ri, dir }, lane)
        if (spawn && distance(start, spawn) < (light ? 65 : 21)) continue
        const b = stock([1, 3, 4, 7, 8, 9, 2, 3, 7, 3, 4, 0, 9, 1, 8, 3][i % 16])
        b.paint = ['#cfd7de', '#4c5e70', '#e2a844', '#256679', '#702d49', '#51535c', '#4040b4'][i % 7]
        b.wing = 0
        if (i % 8 === 1) {
          b.service = 'taxi'
          b.paint = '#ffb629'
        }
        if (i % 8 === 2) {
          b.service = 'maintenance'
          b.paint = '#e8ebf0'
          b.accent = '#ff670a'
          b.vinyl = 1
        }
        const c = new Car(world, b, start)
        c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
        c.speed = 6
        const d: Driver = {
          c,
          ri,
          road,
          s,
          dir,
          lane,
          turn: 0,
          preference: random(2190483 + 219439 * i),
          cruise: 0.68 + (i % 6) * 0.061,
          wait: 0,
          covered: 0,
          indicator: 0,
        }
        indicators.set(c, d)
        this.drivers.push(d)
      }
    }
  }

  // A patrolling cruiser follows the same signal, queue and turn logic as
  // normal traffic. The very same rigid body becomes dynamic on dispatch.
  patrol(c: Car, ri: number, s: number, dir: number, seed: number) {
    const driver: Driver = {
      c,
      ri,
      road: roads[ri],
      s,
      dir,
      lane: laneCentre(ri),
      turn: 0,
      preference: random(seed),
      cruise: 0.81,
      wait: 0,
      covered: 0,
      indicator: 0,
    }
    c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    c.speed = 6
    this.drivers.push(driver)
    indicators.set(c, driver)
  }
  dispatch(c: Car) {
    const d = indicators.get(c)
    if (!d) return
    this.drivers.splice(this.drivers.indexOf(d), 1)
    indicators.delete(c)
    if (this.contacts.forget(c)) return // Preserve the impact momentum at dispatch.
    c.body.setBodyType(R.RigidBodyType.Dynamic, true)
    c.body.setLinvel({ x: Math.sin(c.yaw) * c.speed, y: -c.pitch * c.speed, z: Math.cos(c.yaw) * c.speed }, true)
    c.body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  readonly obstacles: Car[] = []
  // Allow a spaced queue on one spline, plus opposing straight movements.
  // Keep conflicting turns exclusive and reserve room past the exit.
  private free(a: Driver, path: Crossing) {
    let aheadInBox = 0, exitRoom = Infinity
    const entry = aheadOf(a, path.input.s)
    // A crossing stays indexed on its incoming road until the exit is
    // committed. Both approach conflicts and exit queues are local to this node.
    for (const ri of incidentRoads[path.input.node]) for (const other of this.byRoad[ri]) {
      if (other === a) continue
      if (other.ri === a.ri && other.dir === a.dir && !other.crossing) {
        const head = aheadOf(a, other.s)
        if (head > 0 && head < entry) return false
      }
      const current = other.crossing?.path ?? other.approach
      if (other.crossing && current === path) {
        if (other.crossing.arc < 7.5 || other.c.speed < 1) return false
        aheadInBox++
        continue
      }
      if (current && current.input.node === path.input.node) {
        if (
          current.input.ri !== path.input.ri ||
          current.input.dir === path.input.dir ||
          current.output.ri !== current.input.ri ||
          path.output.ri !== path.input.ri
        )
          return false
      }
      if (other.ri !== path.output.ri || other.dir !== path.output.dir) continue
      const gap = aheadOf(path.output, other.s) - stopLine
      if (gap >= -0.01) exitRoom = Math.min(exitRoom, gap + Math.min(path.speed, Math.max(0, other.c.speed)) ** 2 / 8.1)
    }
    return exitRoom >= 7.5 + aheadInBox * 6.5 + (path.speed * path.speed) / 8.1
  }

  private choose(a: Driver, node: number, player: Car) {
    const path = a.next ?? pickTurn(a, this.choices(a, node))
    if (!path || this.parked < 0.65 || distance(a.c, player) > 50) return path
    // A vehicle at our rear bumper is not an obstacle to pulling away.
    const line = path.points[0],
      dx = player.x - line.x,
      dz = player.z - line.z
    if (dx * dx + dz * dz < 64 && dx * Math.sin(line.yaw) + dz * Math.cos(line.yaw) < -1) return path
    // When a parked player blocks the desired exit, take another legal arm.
    const clear = (q: Crossing) => !q.points.some((p) => overlap(p, player, 0.42))
    if (clear(path)) return path
    return this.choices(a, node).find((other) => clear(other) && this.free(a, other))
  }

  // A queue stops 6.4 m behind a wreck, so requiring 10 m of empty
  // pavement at the exact impact pose could make recovery impossible.
  // Search only out of view, on this lane and outside intersection boxes.
  private recovery(a: Driver) {
    const { road, dir, ri, c } = a
    for (const offset of [0, 12, 24, 36, 48, 60, -12, -24, -36, -48, -60]) {
      const raw = a.s + dir * offset
      const s = road.loop ? mod(raw, road.length) : raw
      if (s < 0 || s > road.length) continue
      const loc = { s, ri, dir }
      if (stops[ri].some(q => Math.abs(aheadOf(loc, q.s)) < stopLine + 1)) continue
      const p = lanePose(loc, laneCentre(ri))
      if (this.contacts.awayFromMovers(c, p) &&
          this.drivers.every(o => o === a || !o.c.body.isEnabled() || distance(p, o.c) > 10))
        return { p, s }
    }
  }

  // Rebuild once per tick so patrol changes, impacts and tows enter at
  // their current pose. Keep both indices live as drivers move in order.
  private byRoad = roads.map((): Driver[] => [])
  private byX = new Map<number, Driver[]>()
  private bucket(x: number) {
    const key = trafficCell(x)
    let group = this.byX.get(key)
    if (!group) this.byX.set(key, group = [])
    return group
  }
  private occupied(a: Driver, p: Pose) {
    // overlap() rejects everything beyond seven metres on either axis.
    for (let k = trafficCell(p.x - 7); k <= trafficCell(p.x + 7); k++) {
      const group = this.byX.get(k)
      if (group) for (const o of group) if (o !== a && overlap(p, o.c)) return true
    }
    return false
  }

  private laneTarget(a: Driver, target: number, player: Car, dt: number) {
    const { c, road, dir } = a
    for (const other of this.byRoad[a.ri]) {
      if (other === a || other.ri !== a.ri || other.dir !== a.dir || other.crossing) continue
      const ahead = aheadOf(a, other.s)
      if (ahead > 0 && ahead < 100) {
        const gap = ahead - 6.4 - other.c.speed * 0.43
        target = Math.min(target, stopSpeed(gap, other.c.speed))
      }
    }
    const dx = player.x - c.x,
      dz = player.z - c.z
    if (dx * dx + dz * dz < 95 * 95) {
      const pos = road.nearest(player)
      const ahead = aheadOf(a, pos.s)
      if (!a.pass && this.parked > 0.65 && ahead > 0 && pos.d <= road.halfWidth + 1) {
        a.pass = planDetour(a, player, pos)
      }
      if (!a.pass && ahead > 0 && pos.d < road.halfWidth + 1) {
        const yaw = road.heading(pos.s) - player.yaw
        const width = 1.28 + Math.abs(Math.cos(yaw)) * 1.07 + Math.abs(Math.sin(yaw)) * 2.49
        if (Math.abs(pos.lane * dir - a.lane) < width) {
          const lead = Math.max(0, dir * player.speed * Math.cos(yaw))
          target = Math.min(target, stopSpeed(ahead - (lead < 0.6 ? 11 : 6.5) - lead * 0.34, lead))
        }
      }
      if (a.pass) {
        const q = a.pass
        target = Math.min(target, Math.sqrt(6.2 ** 2 + 8.1 * Math.max(0, q.start - q.meters)))
        const out = q.meters < q.alongside - 4.6,
          back = q.meters > q.alongside + 1
        a.indicator = !out && !back ? 0 : q.offset > 0 === out ? 1 : -1
      }
    }
    for (const other of this.obstacles) {
      if (Math.abs(other.x - c.x) > 75 || Math.abs(other.z - c.z) > 75) continue
      const pos = road.nearest(other)
      const ahead = aheadOf(a, pos.s)
      if (ahead > 0 && ahead < 75 && pos.d < road.halfWidth + 2 && Math.abs(pos.lane * dir - a.lane) < 3.7)
        target = Math.min(target, stopSpeed(ahead - 8, 0))
    }
    const bend = angle(road.heading(a.s + dir * 25) - road.heading(a.s))
    if (Math.abs(bend) > 0.17) target = Math.min(target, Math.sqrt(110 / Math.abs(bend)))
    if (a.pass) target = Math.min(target, 6.8)
    if (target < 0.06) target = 0
    a.wait = target < 0.5 ? a.wait + dt : 0
    return target
  }

  readonly contacts = new CivilianContacts()
  after() {
    this.contacts.after()
  }
  tick(t: number, dt: number, player: Car, wet = 0, nearby: readonly Car[] = [player]) {
    this.contacts.prepare(nearby)
    for (const group of this.byRoad) group.length = 0
    for (const group of this.byX.values()) group.length = 0
    for (const d of this.drivers) {
      this.byRoad[d.ri].push(d)
      this.bucket(d.c.x).push(d)
    }
    this.parked = Math.abs(player.speed) < 0.45 && Math.abs(player.lateral) < 0.45 ? this.parked + dt : 0
    for (const a of this.drivers) {
      const { c, road } = a
      const initialX = c.x
      if (this.contacts.canResume(c)) {
        const parked = this.contacts.parked(c)
        const slot = parked ? this.recovery(a) : { s: a.s, p: lanePose(a, laneCentre(a.ri)) }
        if (slot && (parked || (distance(c, slot.p) < .08 && Math.abs(angle(c.yaw - slot.p.yaw)) < .05))) {
          this.contacts.resume(c)
          if (parked) {
            a.s = slot.s
            c.reset(slot.p)
          }
          a.lane = laneCentre(a.ri)
        }
      }
      if (this.contacts.drive(c, wet)) {
        a.indicator = 0
        if (!this.contacts.parked(c)) a.s = road.nearest(c).s
        a.next = a.approach = a.crossing = a.pass = undefined
        continue
      }
      let target = (road.speedLimit / 3.6) * a.cruise
      let entrance = Infinity,
        enter = false
      a.indicator = 0
      if (a.crossing) {
        target = Math.min(target, a.crossing.path.speed)
        const { path, arc } = a.crossing
        for (const leader of this.byRoad[a.ri]) {
          const next = leader.crossing
          if (next?.path === path && next.arc > arc)
            target = Math.min(target, stopSpeed(next.arc - arc - 6.4, leader.c.speed))
        }
        a.indicator = a.crossing.path.signal
        a.wait = 0
      } else {
        const next = upcoming(a)
        if (next && next.ahead < 140) {
          const gap = (entrance = Math.max(0, next.ahead - stopLine))
          a.next ??= pickTurn(a, this.choices(a, next.node))
          enter = !!a.next && green(next.node, t, next.primary)
          if (a.next && gap < 32 && !a.pass) {
            const path = this.choose(a, next.node, player)
            if (path) a.next = path
            else enter = false
            a.indicator = a.next.signal
          }
          const safe = a.next?.speed ?? 0
          if (enter && signalized[next.node]) {
            const left = (next.primary ? 9 : 17) - mod(t + 3 * next.node, 18)
            const eta = Math.max(
              (Math.sqrt(c.speed * c.speed + 5.6 * gap) - c.speed) / 2.8,
              (2 * gap) / (c.speed + safe),
            )
            if (eta + 0.06 > left) enter = false
          }
          target = Math.min(target, Math.sqrt(safe * safe + 8.1 * gap))
          // The crossing spline starts before the stop line. A panel on
          // this incoming arm can be closer to the node than that spline's
          // start; do not commit to a kinematic crossing through the panel.
          if (this.closed?.some((g) => g.node === next.node && g.ri === a.ri && g.dir === -a.dir))
            enter = false
          if (enter && a.next && gap < 32) enter = this.free(a, a.next)
          a.approach = enter && gap < 18 ? a.next : undefined
          if (!enter) target = Math.min(target, stopSpeed(gap))
        }
        // Kinematic civilians cannot be stopped by a Rapier wall. Those
        // approaching from outside queue with their bumper clear; racers
        // and dispatched dynamic units collide with the real wall normally.
        if (this.closed)
          for (const g of this.closed)
            if (g.ri === a.ri) {
              const gap = aheadOf(a, g.s)
              if (gap >= 0 && gap < 80) target = Math.min(target, stopSpeed(gap - 3.8))
            }
        target = this.laneTarget(a, target, player, dt)
      }

      // Look ahead for a player crossing the lane. Yield to moving vehicles
      // before the body guard, even when the player approaches on red.
      const dx = player.x - c.x,
        dz = player.z - c.z
      if (Math.abs(dx) < 38 && Math.abs(dz) < 38 && !a.pass) {
        const cos = Math.cos(c.yaw),
          sin = Math.sin(c.yaw)
        const ahead = dx * sin + dz * cos
        const side = dx * cos - dz * sin
        const diff = player.yaw - c.yaw
        const lead = Math.cos(diff) * player.speed - Math.sin(diff) * player.lateral
        const drift = Math.sin(diff) * player.speed + Math.cos(diff) * player.lateral
        if (ahead > 0 && Math.abs(drift) > 0.7 && side * drift <= 0) {
          const when = clamp(ahead / Math.max(0.1, c.speed - lead), 0, 1.46)
          if (Math.abs(side + when * drift) < 3.9)
            target = Math.min(target, stopSpeed(ahead - 6.2, Math.max(0, lead)))
        }
      }
      const oldSpeed = c.speed
      c.speed += clamp(target - c.speed, -6.5 * dt, 2.8 * dt)
      const delta = c.speed * dt
      let p: Pose = c,
        s = a.s,
        ds = 0,
        travel = a.crossing,
        finished = false
      if (delta > 0.000001) {
        if (travel) {
          const arc = Math.min(travel.path.length, travel.arc + delta)
          travel = { path: travel.path, arc }
          finished = arc >= travel.path.length
          p = travel.path.at(arc)
        } else {
          const proposal = stepLane(a, c, delta, a.pass)
          if (proposal.step >= entrance) {
            if (enter && a.next) {
              travel = { path: a.next, arc: Math.max(0, proposal.step - entrance) }
              p = travel.path.at(travel.arc)
            } else {
              c.speed = 0
            }
          } else {
            s = proposal.s
            p = proposal.pose
            ds = proposal.step
          }
        }
      }

      if (p !== c) {
        // Final geometric guard also covers a player appearing after a reset.
        const nearPlayer = overlap(p, player)
        const blocked =
          (nearPlayer && distance(p, player) < distance(c, player)) ||
          this.occupied(a, p)
        if (blocked) {
          c.speed = 0
          p = c
        } else {
          a.s = s
          if (travel) {
            a.approach = undefined
            if (!a.crossing) a.s = travel.path.input.s - a.dir * stopLine
            a.pass = undefined
            a.crossing = travel
            if (finished) {
              const out = travel.path.output
              if (a.ri !== out.ri) {
                const group = this.byRoad[a.ri]
                group.splice(group.indexOf(a), 1)
                this.byRoad[out.ri].push(a)
              }
              a.ri = out.ri
              a.road = roads[out.ri]
              a.dir = out.dir
              const next = out.s + out.dir * stopLine
              a.s = a.road.loop ? mod(next, a.road.length) : next
              a.next = a.crossing = undefined
              a.turn++
            }
          } else if (a.pass) {
            a.pass.meters += ds
            if (a.pass.meters >= a.pass.end) a.pass = undefined
          }
          a.lane = laneAt(a.ri, a.pass)
        }
      }
      const covered = p === c ? 0 : distance(p, c)
      a.covered += covered
      c.braking = c.speed < oldSpeed - 0.25 * dt || c.speed < 0.35
      const steer = covered > 0.0001 ? Math.atan((2.68 * angle(p.yaw - c.yaw)) / covered) : 0
      if (trafficCell(initialX) !== trafficCell(p.x)) {
        const group = this.bucket(initialX)
        group.splice(group.indexOf(a), 1)
        this.bucket(p.x).push(a)
      }
      c.yaw = p.yaw
      c.x = p.x
      c.z = p.z
      // Only intersections need a lookup of overlapping road layers.
      followRoad(c, a.crossing || entrance < 18 ? undefined : roadLayer(a.ri))
      c.freeRoll(covered, clamp(steer, -0.63, 0.63))
      c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      c.body.setNextKinematicRotation(rotation(c.yaw))
    }
  }
}
