// No teleport, restart, shortcuts or reverse. Follow the in-game GPS path with the stock car.
import assert from 'node:assert/strict'
import R from '#rapier'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { idle } from '../shared/physics'
import { roads, angle, clamp } from '../shared/roads'
import { directions } from '../shared/roadGraph'
const a = { ri: 14, s: roads[14].knots[6] - 60 },
  b = { ri: 5, s: roads[5].knots[1] + 54 }
await R.init()
for (const [from, to] of [
  [a, b],
  [b, a],
]) {
  const guide = directions(from, to),
    path = guide.path
  const game = new Session(stock(0), 'Balanced', 0, undefined, false, path.at(0))
  let maxOffset = 0,
    maxCollision = 0,
    reached = false,
    elapsed = 0
  try {
    for (let i = 0; i < 20000; i++) {
      const car = game.player,
        loc = path.nearest(car),
        speed = Math.max(0, car.speed)
      const near = path.at(loc.s + Math.min(8, 3.4 + speed * 0.23))
      const steer = angle(Math.atan2(near.x - car.x, near.z - car.z) - car.yaw)
      const bend = Math.max(
        Math.abs(angle(path.at(loc.s + 17).yaw - path.at(loc.s + 2).yaw)),
        Math.abs(angle(path.at(loc.s + 10).yaw - path.at(loc.s).yaw)),
      )
      const target = Math.min(15, 5.8 / Math.sqrt(Math.max(0.01, bend)))
      game.tick({
        ...idle,
        gas: clamp((target - speed) * 0.5),
        brake: clamp((speed - target) * 0.5),
        steer: clamp(steer * 2.4, -1, 1),
      })
      maxOffset = Math.max(maxOffset, loc.d)
      maxCollision = Math.max(maxCollision, car.collision)
      if (path.length - loc.s < 3.8 && loc.d < 4) {
        reached = true
        elapsed = (i + 1) * 0.01
        break
      }
    }
    console.log(
      JSON.stringify({
        from: from.ri,
        to: to.ri,
        roads: guide.route.map((s) => s.ri),
        length: path.length,
        odometer: game.distance,
        elapsed,
        maxOffset,
        maxCollision,
      }),
    )
    assert.ok(reached && game.distance > path.length * 0.95 && maxOffset < 4 && maxCollision < 1.6)
  } finally {
    game.dispose()
  }
}
