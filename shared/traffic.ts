import R from '#rapier'
import { Car, rotation } from './physics'
import { stock } from './catalog'
import { angle, clamp, distance, ground, mod, roads, type Pose, type Road } from './roads'
import { exits, upcoming, lanePose, type Lane } from './roadGraph'

export const green = (index: number, t: number, main: boolean) => {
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
  cruise: number
  lane: number
  next?: Lane
  wait: number
  covered: number
}
const rightLane = (ri: number) => roads[ri].halfWidth * 0.323
const branches = roads.map((_, ri) => ri)
const opts = new Map<number, Lane[]>()
function pickTurn(a: Driver, node: number) {
  let choices = opts.get(node)
  if (!choices) {
    choices = exits(node)
    opts.set(node, choices)
  }
  const other = choices.filter((q) => q.ri !== a.ri)
  const straight = choices.find((q) => q.ri === a.ri && q.dir === a.dir)
  if (straight && a.turn % 3 !== 0) return straight
  return other[(Math.trunc(a.turn / 2) + node) % other.length] ?? straight!
}
const center = (a: Driver) => lanePose(a, a.lane)
function advance(a: Driver, step: number) {
  const road = a.road
  const pos = a.s + step * a.dir
  a.s = road.loop ? mod(pos, road.length) : clamp(pos, 0, road.length)
}
function follow(a: Driver) {
  const p = center(a)
  const next = upcoming(a)
  if (!next || next.ahead > 14) return p
  const dest = a.next ?? pickTurn(a, next.node)
  if (dest.ri === a.ri) return p
  const q = lanePose(dest, rightLane(dest.ri))
  const alpha = (1 - next.ahead / 14) ** 2
  p.x += (q.x - p.x) * alpha * 0.58
  p.z += (q.z - p.z) * alpha * 0.58
  p.yaw += angle(q.yaw - p.yaw) * alpha * 0.62
  return p
}
export class Traffic {
  drivers: Driver[] = []
  private permits = new Map<number, { driver: Driver; clearAt: number }>()
  constructor(world: R.World, spawn?: Pose) {
    let i = 0
    for (const ri of branches) {
      const road = roads[ri]
      const count = Math.max(2, Math.round(road.length / 173))
      for (let index = 0; index < count; index++, i++) {
        const dir = (index + ri) % 2 ? -1 : 1
        const s = (road.length * (index + 0.39)) / count
        const lane = rightLane(ri)
        const start = lanePose({ s, ri, dir }, lane)
        if (spawn && distance(start, spawn) < 21) continue
        const b = stock([1, 3, 4, 0, 3, 1, 2, 3][i % 8])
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
        this.drivers.push({
          c,
          ri,
          road,
          s,
          dir,
          lane,
          turn: i % 5,
          cruise: 0.68 + (i % 6) * 0.061,
          wait: 0,
          covered: 0,
        })
      }
    }
  }
  tick(t: number, dt: number, player: Car) {
    for (const [id, p] of this.permits) if (p.driver.covered >= p.clearAt) this.permits.delete(id)
    for (const a of this.drivers) {
      const { c, road, dir } = a
      let target = (road.speedLimit / 3.6) * a.cruise
      const cos = Math.cos(c.yaw),
        sin = Math.sin(c.yaw)
      const check = (other: Car) => {
        if (c === other) return
        const dx = other.x - c.x,
          dz = other.z - c.z
        if (Math.abs(dx) > 47 || Math.abs(dz) > 47) return
        const along = dx * sin + dz * cos,
          side = dx * cos - dz * sin
        if (along <= 0.05 || Math.abs(side) > 2.17) return
        const lead = Math.max(0, other.speed * Math.cos(other.yaw - c.yaw))
        const gap = Math.max(0, along - 5.8)
        target = Math.min(target, gap * 0.93 + lead * 0.93, Math.sqrt(lead ** 2 + 8.4 * gap))
      }
      check(player)
      for (const o of this.drivers) check(o.c)
      const next = upcoming(a)
      if (next && next.ahead < 76) {
        a.next ??= pickTurn(a, next.node)
        const owner = this.permits.get(next.node)?.driver
        const allowed = green(next.node, t, next.primary)
        // Reserve the conflict zone until the tail clears the junction. A car
        // that committed on green keeps moving even after the signal changes.
        if (
          !owner &&
          ((allowed && next.ahead < 22) || next.ahead < 13) &&
          !this.drivers.some(
            (o) =>
              o !== a &&
              o.road === road &&
              o.dir === dir &&
              (o.s - a.s) * dir > 0 &&
              (o.s - a.s) * dir < next.ahead,
          )
        )
          this.permits.set(next.node, { driver: a, clearAt: a.covered + next.ahead + 12 })
        if (owner !== a && ((!allowed && next.ahead >= 13) || owner)) {
          const gap = Math.max(0, next.ahead - 16)
          target = Math.min(target, gap, Math.sqrt(8 * gap))
        }
        const safe = a.next.ri === a.ri ? 11 : 6.2
        target = Math.min(target, Math.sqrt(safe ** 2 + 8 * Math.max(0, next.ahead - 14)))
      }
      const bend = angle(road.at(a.s + dir * 25).yaw - road.at(a.s).yaw)
      if (Math.abs(bend) > 0.17) target = Math.min(target, Math.sqrt(110 / Math.abs(bend)))
      a.wait = target < 0.5 ? a.wait + dt : 0
      c.braking = c.speed > target + 0.2 || target < 0.4
      c.speed += clamp(target - c.speed, -6.5 * dt, 2.8 * dt)
      const delta = c.speed * dt
      a.covered += delta
      if (next && next.ahead <= delta) {
        const out = a.next ?? pickTurn(a, next.node)
        a.ri = out.ri
        a.road = roads[out.ri]
        a.dir = out.dir
        a.lane = rightLane(out.ri)
        a.s = out.s
        a.turn++
        a.next = undefined
        advance(a, Math.max(delta - next.ahead, 0.001))
      } else advance(a, delta)
      const p = follow(a)
      const deltaYaw = angle(p.yaw - c.yaw)
      c.yaw += deltaYaw * dt * 5
      const rate = clamp(dt * (4 + c.speed * 0.42))
      c.x += (p.x - c.x) * rate
      c.z += (p.z - c.z) * rate
      c.y = ground(c.x, c.z)
      c.freeRoll(delta, clamp((deltaYaw * 10) / Math.max(3, c.speed), -0.56, 0.56))
      c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      c.body.setNextKinematicRotation(rotation(c.yaw))
    }
  }
}
