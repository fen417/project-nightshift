import { lanePose } from '../shared/roadGraph'
import { laneCentre } from '../shared/traffic/paths'
import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { events, Run } from '../shared/race'
import { ground, offset } from '../shared/roads'
import { facilityAt, yardAt } from '../shared/curbs'
import {
  closureDepth,
  closureHeight,
  closureVertex,
  raceClosures,
  type RouteClosure,
} from '../shared/routeClosures'
import { Session } from '../shared/session'
import { stock } from '../shared/catalog'
import { Car, idle } from '../shared/physics'

before(async () => {
  await R.init()
})
function distance(p: { x: number; z: number }, g: RouteClosure) {
  const dx = p.x - g.x,
    dz = p.z - g.z,
    x = dx * Math.cos(g.yaw) - dz * Math.sin(g.yaw),
    z = dx * Math.sin(g.yaw) + dz * Math.cos(g.yaw)
  return Math.hypot(Math.max(0, g.left - x, x - g.right), Math.max(0, Math.abs(z) - closureDepth / 2))
}
test('every authored primary and legal fork keeps its lanes, full timing gates, and service entrances open', () => {
  for (const e of events) {
    const plan = raceClosures(e)
    assert.equal(plan, raceClosures(e)) // restart does not replicate/index geometry again
    assert.equal(new Set(plan.map((g) => [g.node, g.ri, g.dir].join(','))).size, plan.length)
    if (e.kind !== 'drag') assert.ok(plan.length, e.title)
    for (const g of plan)
      for (const side of [-1, 1]) {
        assert.equal(facilityAt(g.ri, g.s, side, 26), undefined, e.title)
        assert.equal(yardAt(g.ri, g.s, side, 30), undefined, e.title)
      }
    const run = new Run(e, true)
    for (const alt of e.fork ? [false, true] : [false]) {
      run.alternate = alt
      for (let s = 0; s <= Math.min(e.length, run.route.length); s += 5) {
        const p = run.route.at(e.start + s)
        for (const g of plan) assert.ok(distance(p, g) > 15, e.title + ': blocked legal course')
      }
      for (const s of run.gates) {
        const p = run.checkpoint(s)
        for (let x = -p.halfWidth; x <= p.halfWidth + 0.5; x += 0.5)
          for (const g of plan)
            assert.ok(distance(offset(p, Math.min(x, p.halfWidth)), g) > 3.5, e.title + ': obstructed gate')
      }
    }
  }
})
const grid = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: 'seat-' + i, model: i, ready: true, bot: i >= 2 }))
test('2- and 6-car authoritative grids and replicas close the same wrong streets, not the local shortcut', () => {
  for (const n of [2, 6]) {
    const h = Session.grid(0, grid(n), true),
      r = Session.grid(0, grid(n)),
      s = new Session(stock(0), 'Balanced', 0, events[0])
    try {
      assert.equal(h.countdown, 4)
      assert.equal(h.routeClosuresActive, true)
      assert.deepEqual(h.routeClosures, r.routeClosures)
      assert.equal(h.runs[0].fork, undefined)
      for (const node of [0, 2]) {
        assert.ok(h.routeClosures.some((g) => g.ri === 1 && g.node === node))
        assert.ok(
          !s.routeClosures.some((g) => g.ri === 1 && g.node === node),
          'local alternate must stay open',
        )
      }
      h.countdown = 0
      h.runs[0].done = true
      h.tick(
        idle,
        grid(n).map(() => idle),
      )
      assert.equal(h.routeClosuresActive, true, 'spectators must not open roads for the field')
    } finally {
      h.dispose()
      r.dispose()
      s.dispose()
    }
  }
})
// A grounded vehicle approaches along the actual road grade. The collider is
// intentionally only as tall as the object, not a ceiling over airborne racers.
function driveAt(s: Session, g: RouteClosure, v: number, fraction = 0) {
  const c = s.player,
    x = (fraction * (g.right - g.left)) / 2,
    origin = offset(g, x, -13),
    near = offset(origin, 0, 0.5)
  c.reset(origin)
  c.after()
  const grade = (ground(near.x, near.z) - ground(origin.x, origin.z)) * 2
  c.speed = v
  c.body.setLinvel({ x: v * Math.sin(g.yaw), y: v * grade, z: v * Math.cos(g.yaw) }, true)
  c.tires.forEach((t) => (t.speed = v))
  let max = -100,
    impact = 0,
    air = 0
  for (let i = 0; i < Math.ceil((24 / v + 0.1) * 100); i++) {
    c.before(idle, 0)
    s.world.step()
    c.after()
    max = Math.max(max, (c.x - g.x) * Math.sin(g.yaw) + (c.z - g.z) * Math.cos(g.yaw))
    impact = Math.max(impact, c.impact)
    air = Math.max(air, c.y - ground(c.x, c.z))
  }
  return { max, impact, air }
}
test('visible wall stops wrong turns across its width up to 330 km/h; free streets and air above remain open', () => {
  const s = new Session(stock(5), 'Balanced', 0, events[0], false, undefined, { solo: true }),
    free = new Session(stock(5), 'Balanced', 0)
  try {
    const g = s.routeClosures.find((g) => g.node === 5)!
    const [x, y, z] = closureVertex(g, 0, 0, -closureDepth / 2),
      dir = { x: Math.sin(g.yaw), y: 0, z: Math.cos(g.yaw) }
    const hit = (h: number) =>
      s.world.castRay(
        new R.Ray({ x: x - 2 * dir.x, y: y + h, z: z - 2 * dir.z }, dir),
        4,
        true,
        R.QueryFilterFlags.ONLY_FIXED,
      )
    // Rapier updates its broad phase on the next step.
    s.world.step()
    assert.ok(hit(0.7))
    assert.equal(hit(closureHeight + 0.07), null)
    for (const v of [12, 32, 92])
      for (const f of [-0.67, 0, 0.67]) {
        const r = driveAt(s, g, v, f)
        assert.ok(r.max < -0.8 && r.impact > 0.15, JSON.stringify({ v, f, r }))
        assert.ok(r.air < 0.65, JSON.stringify(r))
      }
    assert.equal(free.routeClosuresActive, false)
    assert.ok(driveAt(free, g, 32).max > 6)
  } finally {
    s.dispose()
    free.dispose()
  }
})
test('hot contract opens physical barriers at finish without a respawn or world swap', () => {
  const s = new Session(stock(1), 'Balanced', 0, events[12], false, undefined, { hotRun: true })
  try {
    const w = s.world,
      c = s.player,
      g = s.routeClosures[0]
    assert.ok(s.routeClosuresActive && s.hotRun)
    s.hotRun.phase = 'race'
    s.run!.done = true
    s.countdown = 0
    s.tick(idle)
    assert.ok(s.hotRun.postFinish)
    assert.equal(s.routeClosuresActive, false)
    assert.equal(w, s.world)
    assert.equal(c, s.player)
    assert.ok(driveAt(s, g, 32).max > 5)
  } finally {
    s.dispose()
  }
})

test('hot-run kinematic traffic queues outside a closed mouth and drives through it after reopening', () => {
  const s = new Session(stock(0), 'Balanced', 0, events[12], false, undefined, { hotRun: true })
  try {
    const g = s.routeClosures[0],
      t = s.traffic!,
      dir = -g.dir
    const start = { ri: g.ri, s: g.s + g.dir * 40, dir },
      pos = lanePose(start, laneCentre(g.ri))
    // Isolate one real kinematic driver from other traffic queues and police.
    t.drivers.splice(0)
    const car = new Car(s.world, stock(3), pos)
    t.patrol(car, g.ri, start.s, dir, 123)
    const side = () => (car.x - g.x) * Math.sin(g.yaw) + (car.z - g.z) * Math.cos(g.yaw)
    let min = Infinity
    for (let i = 0; i < 1150; i++) {
      t.tick(i * 0.01, 0.01, s.player)
      min = Math.min(min, side())
    }
    assert.ok(
      min > 2.5 && min < 10 && car.speed < 0.1,
      'stops short of concrete: ' + min + 'm / ' + car.speed,
    )
    t.setRouteClosures([])
    for (let i = 0; i < 3000 && side() > -4; i++) t.tick(11.5 + i * 0.01, 0.01, s.player)
    assert.ok(side() < -2, 'driver resumes when the full city reopens')
  } finally {
    s.dispose()
  }
})
