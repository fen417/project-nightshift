// Run with node --import tsx scripts/contactEnvironment.ts on either checkout.
// Identical rigs use the real World, Car, Traffic and Pursuit at 100 Hz.
import R from '#rapier'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { stock, dimensions, wheelSites } from '../shared/catalog'
import { Traffic } from '../shared/traffic'
import { laneCentre } from '../shared/traffic/paths'
import { lanePose } from '../shared/roadGraph'
import { ground, offset, roads, type Pose } from '../shared/roads'
import { hits, puncture, type Rubble } from '../shared/police/sites'
import { Pursuit } from '../shared/police/pursuit'
import { fileURLToPath } from 'node:url'

function launch(c: Car, p: Pose, speed: number, elevation = 0) {
  c.reset(p)
  c.build.wear.fill(0)
  c.speed = speed
  c.freeRoll(0)
  const t = c.body.translation()
  c.body.setTranslation({ ...t, y: t.y + elevation }, true)
  c.y += elevation
  c.body.setLinvel({ x: Math.sin(p.yaw) * speed, y: 0, z: Math.cos(p.yaw) * speed }, true)
}

export function trafficRig(
  world: R.World,
  angle: number,
  kph: number,
  id: number,
  ri = 16,
  s = 2400,
  dir = 1,
) {
  const t = new Traffic(world, undefined, true)
  const lane = laneCentre(ri)
  const pose = lanePose({ ri, s, dir }, lane)
  const driver = t.drivers.find((d) => d.c.build.id === id)!
  for (const d of t.drivers) if (d !== driver) world.removeRigidBody(d.c.body)
  t.drivers.splice(0, t.drivers.length, driver)
  Object.assign(driver, { ri, road: roads[ri], s, dir, lane, cruise: 0.6 })
  const npc = driver.c,
    target = kph === 40 && angle === 0 ? 20 / 3.6 : 40 / 3.6
  launch(npc, pose, target)
  const speed = kph / 3.6
  const theta = pose.yaw + (angle * Math.PI) / 180
  const p = offset({ ...offset(pose, 0, angle === 90 ? (target * 3.5) / speed : 0), yaw: theta }, 0, -6.6)
  const c = new Car(world, stock(6), p)
  launch(c, p, speed)
  const grade =
    ground(p.x + Math.sin(theta) * 0.5, p.z + Math.cos(theta) * 0.5) -
    ground(p.x - Math.sin(theta) * 0.5, p.z - Math.cos(theta) * 0.5)
  c.body.setLinvel({ ...c.body.linvel(), y: grade * speed }, true)
  let playerDV = 0,
    npcDV = 0,
    lift = 0,
    dynamic = false,
    passed = false,
    forward = 0,
    other = 0,
    wear = 0
  let first = Infinity
  for (let i = 0; i < 100; i++) {
    const v = npc.body.linvel(),
      vp = c.body.linvel()
    t.tick(step * i, step, c)
    c.before(idle, 0)
    world.step()
    ;(t as Traffic & { after?: () => void }).after?.()
    c.after()
    const vn = npc.body.linvel(),
      vc = c.body.linvel()
    const dv = Math.hypot(vc.x - vp.x, vc.z - vp.z)
    // The side-impact run can end at a perimeter wall, well after the
    // car-car impulse. Do not attribute that second collision to the NPC.
    if (dv > 1.65 && first === Infinity) first = i
    if (dv > playerDV && i <= first + 2) {
      playerDV = dv
      npcDV = Math.hypot(vn.x - v.x, vn.z - v.z)
      forward = 3.6 * (vc.x * Math.sin(theta) + vc.z * Math.cos(theta))
      other = 3.6 * (vn.x * Math.sin(pose.yaw) + vn.z * Math.cos(pose.yaw))
      wear = Math.max(...c.build.wear)
    }
    dynamic ||= npc.body.isDynamic()
    if (angle === 180) passed ||= (c.x - npc.x) * Math.sin(theta) + (c.z - npc.z) * Math.cos(theta) > 0
    lift = Math.max(lift, c.y - ground(c.x, c.z))
  }
  world.removeRigidBody(npc.body)
  world.removeRigidBody(c.body)
  return { angle, kph, id, ri, dir, dynamic, playerDV, npcDV, forward, other, lift, passed, wear }
}

export function propsRig() {
  const world = worldForCity(),
    p = { x: 1700, yaw: 0, z: 2000 }
  const c = new Car(world, stock(0), p)
  const t = new Traffic(world, p, true)
  const sim = new Pursuit(c, t, 0, [])
  sim.objects.splice(0)
  const rows = []
  for (const kind of ['drums', 'crate', 'barrier'] as Rubble[])
    for (const angle of [0, 90])
      for (const kph of [2, 5, 30, 100, 200, 300]) {
        const obj = { kind, point: { ...p }, broken: -1, dir: 1 }
        sim.objects.splice(0, 1, obj)
        const reach =
          kind === 'barrier'
            ? angle === 90
              ? 1.06
              : 0.106
            : kind === 'crate'
              ? angle === 90
                ? 0.57
                : 0.61
              : 0.405
        const pose = offset({ ...p, yaw: (angle * Math.PI) / 180 }, 0, -(2.31 + reach))
        launch(c, pose, kph / 3.6)
        let hits = 0,
          dv = 0
        for (let i = 0; i < 300; i++) {
          c.before(idle, 0)
          world.step()
          c.after()
          const v = c.body.linvel()
          sim.after(i * step)
          const next = c.body.linvel()
          dv = Math.max(dv, Math.hypot(next.x - v.x, next.z - v.z))
          if (c.collision > 0) hits++
          if (obj.broken >= 0 && i * step > obj.broken + 0.08) break
        }
        rows.push({
          kind,
          angle,
          kph,
          dv,
          hits,
          broken: obj.broken >= 0,
          wear: Math.max(...c.build.wear),
          travel: Math.hypot(obj.point.x - p.x, obj.point.z - p.z),
        })
      }
  const air = []
  for (const height of [0, 1, 4, 5]) {
    launch(c, offset(p, 0, -1.34), 10, height)
    c.flats = 0
    const obj = { point: p, kind: 'barrier' as const, broken: -1, dir: 1 }
    sim.objects.splice(0, 1, obj)
    sim.after(4)
    air.push({ height, puncture: puncture(c, { point: p, width: 5 }), broken: obj.broken >= 0 })
  }
  launch(c, p, 0)
  const sat = hits(c, { x: p.x + 1.75, z: p.z + 2.975, yaw: 0.76 }, 1.02, 0.24)
  let missed = 0
  const z = dimensions[c.spec.shape][1] * wheelSites[0][1]
  for (const kph of [20, 100, 200, 300, 330])
    for (let i = 0; i < 20; i++) {
      launch(c, offset(p, 0, -z + ((kph / 3.6) * step * i) / 20), kph / 3.6)
      c.flats = 0
      if (!puncture(c, { point: p, width: 5 }) || c.flats !== 3) missed++
    }
  world.free()
  return { rows, air, sat, missed }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await R.init()
  const traffic = [],
    slopes = []
  for (const kph of [40, 100, 200])
    for (const angle of [0, 90, 180])
      for (const id of [0, 1, 3, 4, 7]) {
        const world = worldForCity()
        traffic.push(trafficRig(world, angle, kph, id))
        world.free()
      }
  for (const [ri, s] of [
    [18, 610],
    [16, 43],
    [52, 1033],
    [17, 552],
  ])
    for (const kph of [100, 200, 300])
      for (const dir of [-1, 1]) {
        const world = worldForCity()
        slopes.push(trafficRig(world, 180, kph, 4, ri, s, dir))
        world.free()
      }
  console.log(
    JSON.stringify(
      { traffic, slopes, ...propsRig() },
      (_, v) => (typeof v === 'number' ? +v.toFixed(4) : v),
      2,
    ),
  )
}
