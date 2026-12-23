// Diagnostic driver only. No controller from this script is included in the shipped game.
// Staged velocity before the run; once released, ordinary held keys/analog stick and pedals only.
import R from '#rapier'
import assert from 'node:assert/strict'
import { models, stock } from '../shared/catalog'
import { Car, idle, step, worldForCity, type Assist } from '../shared/physics'
import { events, Run } from '../shared/race'
import { angle, clamp } from '../shared/roads'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
await R.init()
const city = worldForCity(),
  wall = city.colliders.getAll()[0],
  rad = 180 / Math.PI,
  round = (n: number) => +n.toFixed(3)
const paths = [
  { tag: 'market', event: 2, from: 162, to: 249 },
  { tag: 'meridian', event: 1, from: 1134, to: 1230 },
  { tag: 'promenade-S', event: 28, from: 613, to: 736 },
  { tag: 'tunnel', event: 3, from: 482, to: 577 },
]
function drive(
  path: (typeof paths)[number],
  id: number,
  kph: number,
  wet: number,
  mode: Assist,
  pad: boolean,
) {
  const r = new Run(events[path.event]).route
  const c = new Car(city, stock(id), r.at(path.from), mode)
  const controls = new Controls(),
    stick = { axes: [0], buttons: [], connected: true } as unknown as Gamepad
  controls.gamepad = () => (pad ? stick : undefined)
  const key = (k: 'left' | 'right' | 'gas', v: boolean) =>
    v ? controls.press(settings.keys[k]) : controls.keys.delete(settings.keys[k])
  for (let i = 0; i < 120; i++) {
    c.before(idle, wet)
    city.step()
    c.after()
  }
  const v = kph / 3.6
  c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
  c.tires.forEach((t) => (t.speed = v))
  c.after()
  c.gear = c.spec.gears.findIndex((a) => 112 * a * v < 6600) + 1
  if (c.gear < 1) c.gear = c.spec.gears.length
  c.rpm = 112 * c.spec.gears[c.gear - 1] * v
  const col = c.body.collider(0)
  let count = 0,
    sum = 0,
    maxErr = 0,
    worstGap = 1000,
    touches = 0,
    onWall = false,
    contactTicks = 0,
    yawRate = 0,
    exit = 0,
    best = path.from,
    steerDose = 0,
    sampleN = 0
  try {
    for (let i = 0; i < Math.ceil((path.to - path.from) / v / step) * 3; i++) {
      const q = r.nearest(c)
      // Driver sees a point a fraction of a second ahead, updates its hands every 120ms.
      // Never consult grip, requested acceleration, upcoming curvature, collisions or racing AI.
      if (i % 12 === 0) {
        const p = r.at(q.s + 5 + Math.max(0, c.speed) * 0.55),
          a = angle(Math.atan2(p.x - c.x, p.z - c.z) - c.yaw)
        const steer = clamp(2.25 * a - 0.14 * c.body.angvel().y, -1, 1)
        if (pad) (stick.axes as number[])[0] = steer
        else {
          key('left', steer < -0.11)
          key('right', steer > 0.11)
        }
        // Coast through bends. At the same 120ms cadence, use throttle below the approach speed on straighter road.
        key('gas', Math.abs(a) < 0.22 && c.speed < v - 0.4)
      }
      const u = controls.sample()
      steerDose += Math.abs(u.steer)
      sampleN++
      c.before(u, wet)
      city.step()
      c.after()
      controls.consumed()
      const p = r.nearest(c)
      best = Math.max(best, p.s)
      const gap = col.contactCollider(wall, 20)?.distance ?? 20
      worstGap = Math.min(worstGap, gap)
      const touching = gap < 0.015
      if (touching) {
        contactTicks++
        if (!onWall) touches++
      }
      onWall = touching
      count++
      sum += p.d * p.d
      maxErr = Math.max(maxErr, p.d)
      yawRate = Math.max(yawRate, Math.abs(c.body.angvel().y) * rad)
      exit = c.groundSpeed * 3.6
      if (best >= path.to) break
    }
    return {
      route: path.tag,
      car: models[id].name,
      mode,
      input: pad ? 'stick' : 'keys',
      kph,
      wet,
      ok: best >= path.to,
      rmsM: round(Math.sqrt(sum / count)),
      maxErr: round(maxErr),
      gapM: round(worstGap),
      contacts: touches,
      wallS: round(contactTicks * step),
      turnDps: round(yawRate),
      exitKph: round(exit),
      steerDose: round(steerDose / sampleN),
    }
  } finally {
    city.removeRigidBody(c.body)
  }
}
try {
  const quick = process.argv.includes('--quick')
  for (const path of paths)
    for (const id of quick ? [0, 7] : [0, 7, 9, 4, 6])
      for (const kph of path.tag === 'market'
        ? [32, 50, 65]
        : path.tag === 'meridian'
          ? [45, 60, 75]
          : path.tag === 'tunnel'
            ? [45, 65, 85]
            : [65, 85, 110])
        for (const wet of quick ? [0] : [0, 1])
          for (const mode of quick
            ? (['Balanced'] as const)
            : (['Arcade', 'Balanced', 'Simulation'] as const))
            for (const pad of [false, true]) console.log(JSON.stringify(drive(path, id, kph, wet, mode, pad)))
} finally {
  city.free()
}
