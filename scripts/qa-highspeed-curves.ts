// Stock vehicles, fixed 100 Hz shared runtime, no rubberband, scripted controls only in this diagnostic.
import R from '#rapier'
import { Car, idle, worldForCity, step, type Assist } from '../shared/physics'
import { roads, roadNames, angle, clamp } from '../shared/roads'
import { edge } from '../shared/curbs'
import { models, stock } from '../shared/catalog'
import { Controls } from '../src/input'
import { settings } from '../src/settings'
await R.init()
const world = worldForCity(),
  r = (n: number) => +n.toFixed(3),
  quick = process.argv.includes('--quick')
const ways = [
  // Real pavement; the higher-speed rows are sweepers, not right-angle junctions.
  [19, 431, 85, 95],
  [0, 251, 130, 125],
  [5, 119, 145, 140],
  [15, 2819, 160, 155],
  [10, 275, 160, 165],
  [16, 1211, 205, 180],
  [14, 563, 200, 190],
  [16, 923, 205, 205],
  // Exceed the typical speed for this bend; not intended to become always achievable.
  [5, 119, 145, 210],
]
function run(way: number[], id: number, mode: Assist, wet: number, pad: boolean) {
  const [ri, start, len, kph] = way,
    road = roads[ri],
    v = kph / 3.6,
    c = new Car(world, stock(id), road.at(start), mode),
    h = c.body.collider(0)
  const half = h.halfExtents(),
    queue = new R.EventQueue(true),
    active = new Set<number>()
  h.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
  const advance = () => {
    world.step(queue)
    queue.drainCollisionEvents((a, b, start) => {
      const other = a === h.handle ? b : b === h.handle ? a : null
      if (other === null) return
      if (start) active.add(other)
      else active.delete(other)
    })
  }
  const b = new Controls(),
    stick = { axes: [0], buttons: [], connected: true } as unknown as Gamepad
  b.gamepad = () => (pad ? stick : undefined)
  const key = (k: 'right' | 'left' | 'gas', set: boolean) =>
    set ? b.press(settings.keys[k]) : b.keys.delete(settings.keys[k])
  for (let i = 0; i < 110; i++) {
    c.before(idle, wet)
    advance()
    c.after()
  }
  c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
  c.tires.forEach((t) => (t.speed = v))
  c.after()
  c.gear = c.spec.gears.findIndex((a) => 112 * a * v < 6400) + 1
  if (!c.gear) c.gear = c.spec.gears.length
  c.rpm = c.spec.gears[c.gear - 1] * v * 112
  let cc = 0,
    offN = 0,
    near = 999,
    sum = 0,
    peakErr = 0,
    hullOffN = 0,
    hitN = 0,
    yawT = 0,
    lastYaw = c.yaw,
    apex = 0,
    peakSlip = 0,
    sumSlip = 0,
    ok = false,
    n = 0,
    hold = 0
  try {
    for (let i = 0; i < (len / v + 5.5) / step; i++) {
      const q = road.nearest(c)
      if (i % 12 === 0) {
        const target = road.at(q.s + 5 + c.groundSpeed * 0.57),
          aim = angle(Math.atan2(target.x - c.x, target.z - c.z) - c.yaw),
          side = Math.atan2(c.lateral, Math.max(2, c.speed)),
          u = clamp(3.3 * aim - 0.46 * side - 0.16 * c.body.angvel().y, -1, 1)
        if (pad) (stick.axes as number[])[0] = u
        else {
          key('left', u < -0.105)
          key('right', u > 0.105)
        }
        key('gas', c.groundSpeed < v - 0.3 && Math.abs(aim) < 0.32)
      }
      const input = b.sample()
      hold += Math.abs(input.steer)
      c.before(input, wet)
      advance()
      c.after()
      b.consumed()
      const p = road.nearest(c),
        gap = Math.abs(edge(ri, p.s, Math.sign(p.lane) || 1)) - p.d
      const delta = angle(c.yaw - road.at(p.s).yaw),
        clearance = gap - Math.abs(Math.cos(delta)) * half.x - Math.abs(Math.sin(delta)) * half.z
      near = Math.min(near, clearance)
      hullOffN += +(clearance < 0)
      peakErr = Math.max(peakErr, p.d)
      sum += p.d * p.d
      const slip = (Math.abs(Math.atan2(c.lateral, Math.max(1, c.speed))) * 180) / Math.PI
      peakSlip = Math.max(peakSlip, slip)
      sumSlip += slip
      let touch = active.size > 0
      hitN += +(c.collision > 0)
      world.contactPairsWith(h, (other) =>
        world.contactPair(h, other, (m) => {
          if (m.numSolverContacts() > 0) touch = true
        }),
      )
      cc += +touch
      offN += +(gap < 0)
      n++
      yawT += angle(c.yaw - lastYaw)
      lastYaw = c.yaw
      if (!apex && p.s >= start + 0.5 * len) apex = c.groundSpeed * 3.6
      if (p.s >= start + len) {
        ok = true
        break
      }
    }
    return {
      ri,
      name: roadNames[ri],
      kph,
      car: models[id].name,
      mode,
      pad,
      wet,
      ok,
      contact: r(cc * step),
      hitN,
      off: r(offN * step),
      hullOff: r(hullOffN * step),
      rms: r(Math.sqrt(sum / n)),
      peakErr: r(peakErr),
      minHullClear: r(near),
      apex: r(apex),
      exit: r(c.groundSpeed * 3.6),
      travelYaw: r((yawT * 180) / Math.PI),
      peakSlip: r(peakSlip),
      meanSlip: r(sumSlip / n),
      meanDemand: r(hold / n),
    }
  } finally {
    world.removeRigidBody(c.body)
    queue.free()
  }
}
try {
  for (const w of ways)
    for (const id of quick ? [7, 4] : [7, 9, 4, 0, 6])
      for (const mode of quick ? (['Balanced'] as const) : (['Arcade', 'Balanced', 'Simulation'] as const))
        for (const wet of quick ? [0] : [0, 1])
          for (const p of [false, true]) console.log(JSON.stringify(run(w, id, mode, wet, p)))
} finally {
  world.free()
}
