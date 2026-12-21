import R from '#rapier'
import { Car, rotation } from './physics'
import { stock } from './catalog'
import { angle, clamp, distance, ground, mod, ring, roads, junctions, type Road, type Pose } from './roads'

const entries = [1, 4, 10, 15].map((i) => ring.knots[i])
const cross = roads.slice(1).map((r) => r.nearest(junctions[4]).s)
export const green = (index: number, t: number, main: boolean) => mod(t + index * 3, 14) < 8 === main
interface Driver {
  c: Car
  road: Road
  s: number
  dir: number
  turn: number
  cruise: number
}
export class Traffic {
  drivers: Driver[] = []
  constructor(world: R.World) {
    for (let i = 0; i < 19; i++) {
      const road = i < 13 ? ring : roads[(i % 2) + 1],
        s = i < 13 ? 58 + (ring.length * i) / 13 : road.length * ((i - 13 + 0.5) / 6)
      const dir = i % 2 ? -1 : 1
      const b = stock([1, 3, 4, 0][i % 4])
      b.paint = ['#cfd7de', '#4c5e70', '#e2a844', '#256679', '#702d49'][i % 5]
      b.wing = 0
      if (i % 4 === 1) {
        b.service = 'taxi'
        b.paint = '#ffb629'
      }
      if (i % 4 === 2) {
        b.service = 'maintenance'
        b.paint = '#e8ebf0'
        b.accent = '#ff670a'
        b.vinyl = 1
      }
      const c = new Car(world, b, road.at(s, dir * 3.23))
      c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      c.speed = 8
      this.drivers.push({ c, road, s, dir, turn: i % 3, cruise: 10 + (i % 5) * 1.51 })
    }
  }
  tick(t: number, dt: number, player: Car) {
    for (const a of this.drivers) {
      const { c, road, dir } = a,
        main = road === ring,
        ri = roads.indexOf(road)
      let target = main ? a.cruise : a.cruise * 0.82
      const check = (other: Pose) => {
        if (other === c || distance(c, other) > 24) return
        const dx = other.x - c.x,
          dz = other.z - c.z
        const along = dx * Math.sin(c.yaw) + dz * Math.cos(c.yaw)
        if (along > 0 && Math.abs(dx * Math.cos(c.yaw) - dz * Math.sin(c.yaw)) < 2.33)
          target = Math.min(target, Math.max(0, along - 5.8))
      }
      check(player)
      this.drivers.forEach((o) => check(o.c))
      const to = (s: number) => (main ? mod(dir * (s - a.s), ring.length) : dir * (s - a.s))
      const goals = main ? entries : [0, cross[ri - 1], road.length]
      goals.forEach((s, j) => {
        const gap = to(s),
          id = main ? j : j === 1 ? 4 : ri - 1 + j
        if (gap > 11 && gap < 37 && !green(id, t, main || (id === 4 && ri === 1)))
          target = Math.min(target, Math.max(0, gap - 14))
        if (gap > 0 && gap < 19) target = Math.min(target, 8)
      })
      c.braking = c.speed > target + 0.2
      c.speed += clamp(target - c.speed, -6 * dt, 2.6 * dt)
      const delta = c.speed * dt
      let hit = false
      if (main) {
        const j = entries.findIndex((s) => to(s) < delta)
        if (j >= 0 && a.turn++ % 3 === 0) {
          a.road = roads[(j % 2) + 1]
          a.dir = j < 2 ? 1 : -1
          a.s = a.dir > 0 ? 0 : a.road.length
          hit = true
        }
      } else if (a.s + delta * dir < 0 || a.s + delta * dir > road.length) {
        a.s = entries[ri - 1 + (dir > 0 ? 2 : 0)]
        a.road = ring
        a.dir = a.turn++ % 2 ? 1 : -1
        hit = true
      }
      if (!hit) a.s = mod(a.s + dir * delta, road.length)
      const p = a.road.at(a.s, a.dir * 3.23)
      const yaw = p.yaw + (a.dir < 0 ? Math.PI : 0)
      // Smooth lane changes through intersections without jumping the collider.
      c.yaw += angle(yaw - c.yaw) * dt * 5
      const rate = clamp(dt * (4 + c.speed * 0.42))
      c.x += (p.x - c.x) * rate
      c.z += (p.z - c.z) * rate
      c.y = ground(c.x, c.z)
      c.freeRoll(delta, clamp((angle(yaw - c.yaw) * 10) / Math.max(3, c.speed), -0.56, 0.56))
      c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      c.body.setNextKinematicRotation(rotation(c.yaw))
    }
  }
}
