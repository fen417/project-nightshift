import R from '#rapier'
import { stock } from './catalog'
import { Car, rotation, step } from './physics'
import { angle, clamp, ground, random, type Road } from './roads'

// A small, reproducible street field on selected single-player highways.
// Drivers stay on their side of the centre line. No spawn/recycle in view.
export class RaceTraffic {
  private vehicles
  constructor(
    world: R.World,
    private route: Road,
    start: number,
    length: number,
    seed: number,
  ) {
    const rand = random(seed + 6443)
    this.vehicles = [1, -1].map((dir, i) => {
      const lane = dir * 5.25
      const s = start + length * (i ? 0.81 : 0.18) + 30 * rand()
      const pose = route.at(s, lane)
      if (dir < 0) pose.yaw = angle(pose.yaw + Math.PI)
      const c = new Car(world, stock(i ? 8 : 3), pose)
      c.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
      c.speed = 10 + 2 * rand()
      return { c, dir, s, lane }
    })
  }
  get cars() {
    return this.vehicles.map(({ c }) => c)
  }
  tick() {
    for (const a of this.vehicles) {
      const { c, dir, lane } = a
      if (!c.body.isEnabled()) continue
      const delta = c.speed * step
      a.s += delta * dir
      if (!this.route.loop && (a.s <= 0 || a.s >= this.route.length)) {
        c.body.setEnabled(false)
        continue
      }
      const p = this.route.at(a.s, lane)
      if (dir < 0) p.yaw = angle(p.yaw + Math.PI)
      c.freeRoll(delta, clamp(Math.atan((2.68 * angle(p.yaw - c.yaw)) / delta), -0.63, 0.63))
      c.x = p.x
      c.z = p.z
      c.yaw = p.yaw
      c.y = ground(p.x, p.z)
      c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      c.body.setNextKinematicRotation(rotation(c.yaw))
    }
  }
}
