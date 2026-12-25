// Progression tests provide an ideal lane trajectory rather than integrating
// a race. Drag still samples the actual production body at those poses so a
// route through a painted barrier cannot earn rewards in the fixture.
import R from '#rapier'
import { stock } from '../shared/catalog'
import { Car } from '../shared/physics'
import type { Run } from '../shared/race'
import type { Pose } from '../shared/roads'

export function driveTimingRun(r: Run, pace: number, speed: number, lateral: number) {
  const w = r.drag ? new R.World({ x: 0, y: -9.81, z: 0 }) : undefined
  try {
    const dragCar = w && new Car(w, stock(), r.route.at(r.event.start))
    for (let s = 0; s < r.event.length + 2 && !r.done; s++) {
      const p: Pose = r.route.at(r.event.start + s, r.drag ? (s < 390 ? -6 : s < 685 ? 2 : 6) : 0)
      if (dragCar) {
        dragCar.reset(p)
        dragCar.speed = speed
        dragCar.lateral = lateral
        const sin = Math.sin(p.yaw),
          cos = Math.cos(p.yaw)
        dragCar.body.setLinvel({ x: sin * speed + cos * lateral, y: 0, z: cos * speed - sin * lateral }, true)
        r.tick(dragCar, 1 / pace)
      } else {
        r.tick({ ...p, speed, lateral, impact: 0 } as Car, 1 / pace)
      }
    }
  } finally {
    w?.free()
  }
}
