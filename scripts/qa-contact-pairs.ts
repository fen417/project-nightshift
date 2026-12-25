// Deterministic Rapier resimulation. --sweep: 160 phased H/T/rear/kinematic hits.
// Default: 41 light/heavy, glance, near-miss, pile-up and airborne cases.
// --out=<path>: save per-tick telemetry; otherwise only print summaries.
import R from '#rapier'
import { Car, idle, step, worldForCity } from '../shared/physics'
import { CityContactWorld } from '../shared/vehicle/contactWorld'
import { stock, models } from '../shared/catalog'
import { ground, angle } from '../shared/roads'
import { writeFile } from 'node:fs/promises'
type Seed = { id: number; x: number; z: number; yaw: number; kmh: number; kin?: boolean; dy?: number }
type Scenario = {
  name: string
  seeds: Seed[]
  base?: { x: number; z: number }
  wet?: number
  duration?: number
  expected: boolean
  city?: boolean
  gradeVelocity?: boolean
}
const seeds = (name: string, a: Seed, b: Seed, extra?: Partial<Scenario>): Scenario => ({
  name,
  seeds: [a, b],
  expected: true,
  ...extra,
})
const head = (kmh: number, idA = 0, idB = 0, kin = false): Scenario =>
  seeds(
    'head ' + kmh + ' ' + models[idA].shape + ' vs ' + models[idB].shape + (kin ? ' civilian' : ''),
    { id: idA, x: 0, z: -7, yaw: 0, kmh },
    { id: idB, x: 0, z: 7, yaw: Math.PI, kmh: kin ? 40 : kmh, kin },
  )
const rear = (a: number, b: number, idA = 0, idB = 0, kin = false): Scenario =>
  seeds(
    'rear ' + a + '/' + b + ' ' + models[idA].shape + ' vs ' + models[idB].shape + (kin ? ' civilian' : ''),
    { id: idA, x: 0, z: -6.1, yaw: 0, kmh: a },
    { id: idB, x: 0, z: 0, yaw: 0, kmh: b, kin },
  )
const cross = (a: number, b: number, kin = false, idA = 0, idB = 0): Scenario =>
  seeds(
    'T ' + a + '/' + b + ' ' + models[idA].shape + ' vs ' + models[idB].shape + (kin ? ' civilian' : ''),
    { id: idA, x: -7, z: 0, yaw: Math.PI / 2, kmh: a },
    { id: idB, x: 0, z: b === 0 ? 0 : (-7 * b) / a, yaw: 0, kmh: b, kin },
  )
const glancing = (kmh: number, gap: number, kin = false): Scenario =>
  seeds(
    'glancing pass ' + kmh + ' offset ' + gap + (kin ? ' civilian' : ''),
    { id: 6, x: 0, z: -6.8, yaw: 0, kmh },
    { id: 3, x: gap, z: 0, yaw: 0, kmh: 50, kin },
    { expected: gap < 1.9 },
  )
const sideswipe = (kmh: number, kin = false): Scenario =>
  seeds(
    'sideswipe ' + kmh + (kin ? ' civilian' : ''),
    { id: 0, x: 0, z: 0, yaw: 0.12, kmh },
    { id: 0, x: 2.1, z: 0, yaw: 0, kmh: kin ? kmh : kmh * 0.95, kin },
  )
let cases: Scenario[] = [
  ...[100, 200, 300].map((k) => head(k)),
  head(200, 7, 4),
  head(200, 4, 7),
  ...[100, 200, 300].map((k) => head(k, 6, 4, true)),
  ...[100, 200, 300].map((k) => rear(k, 40, 6, 3)),
  ...[100, 200, 300].map((k) => rear(k, 40, 6, 3, true)),
  rear(10, 0),
  rear(5, 0),
  rear(3, 0),
  rear(1, 0),
  rear(120, 118),
  ...[100, 200, 300].map((k) => cross(k, 40)),
  ...[100, 200, 300].map((k) => cross(k, 40, true)),
  cross(200, 0, false, 4, 7),
  cross(200, 0, false, 7, 4),
  ...[100, 200, 300].map((k) => glancing(k, 1.65)),
  glancing(200, 1.65, true),
  glancing(300, 2.2),
  glancing(300, 2.2, true),
  sideswipe(100),
  sideswipe(200),
  sideswipe(300),
  {
    name: 'pile-up 3 (200/90/0)',
    seeds: [
      { id: 6, x: 0, z: -14, yaw: 0, kmh: 200 },
      { id: 3, x: 0, z: -7, yaw: 0, kmh: 90 },
      { id: 7, x: 0, z: 0, yaw: 0, kmh: 0 },
    ],
    expected: true,
    duration: 100,
  },
  { ...head(200), name: 'head 200/200 wet', wet: 1 },
  ...[0.25, 0.5, 0.8, 1.05].map((dy) => ({
    ...head(200),
    name: 'head 200/200 airborne dy=' + dy,
    seeds: [head(200).seeds[0], { ...head(200).seeds[1], dy }],
  })),
]
if (process.argv.includes('--sweep')) {
  cases = []
  for (const speed of [100, 150, 200, 250, 300])
    for (const phase of [0, 0.12, 0.24, 0.36, 0.48, 0.6, 0.72, 0.84]) {
      for (const [kind, s] of [
        ['H', head(speed)],
        ['T', cross(speed, 40)],
        ['R', rear(speed, 40, 6, 3)],
        ['C', rear(speed, 40, 6, 3, true)],
      ] as const) {
        const a = s.seeds[0],
          q = { ...a, x: a.x - Math.sin(a.yaw) * phase, z: a.z - Math.cos(a.yaw) * phase }
        cases.push({ ...s, name: kind + ' ' + speed + ' phase ' + phase, seeds: [q, s.seeds[1]] })
      }
    }
}
// Actual convex surface penetration at end of 100-Hz ticks (not a render AABB).
function depth(a: Car, b: Car) {
  const c = a.body.collider(0).contactCollider(b.body.collider(0), 0)
  return Math.max(0, -(c?.distance ?? 0))
}
const round = (x: number) => Math.round(x * 1000) / 1000
const vec = (v: { x: number; y: number; z: number }) => [round(v.x), round(v.y), round(v.z)]
function run(s: Scenario) {
  const world = s.city ? worldForCity() : new CityContactWorld({ x: 0, y: -9.81, z: 0 })
  world.timestep = step
  const start = s.base ?? { x: 1500, z: 0 }
  const cars = s.seeds.map((q) => {
    const car = new Car(world, stock(q.id), { x: q.x + start.x, z: q.z + start.z, yaw: q.yaw })
    if (q.dy) {
      const p = car.body.translation()
      car.body.setTranslation({ x: p.x, y: p.y + q.dy, z: p.z }, true)
      car.y += q.dy
    }
    if (q.kin) car.body.setBodyType(R.RigidBodyType.KinematicPositionBased, true)
    car.speed = q.kmh / 3.6
    const vx = Math.sin(q.yaw) * car.speed,
      vz = Math.cos(q.yaw) * car.speed
    const gy = ground(car.x + 0.5, car.z) - ground(car.x - 0.5, car.z),
      gz = ground(car.x, car.z + 0.5) - ground(car.x, car.z - 0.5)
    car.body.setLinvel({ x: vx, y: s.gradeVelocity ? vx * gy + vz * gz : 0, z: vz }, true)
    if (s.gradeVelocity)
      car.pitch = Math.max(-0.21, Math.min(0.21, -Math.atan(gy * Math.sin(q.yaw) + gz * Math.cos(q.yaw))))
    for (const t of car.tires) t.speed = car.speed
    return car
  })
  const velocities = () => cars.map((c) => vec(c.body.linvel()))
  let first: any,
    peakPen = 0,
    peakAir = cars.map(() => 0),
    peakVy = cars.map(() => 0),
    peakYaw = cars.map(() => 0),
    peakAng = cars.map(() => 0),
    peakDv = cars.map(() => 0),
    hits = cars.map(() => 0),
    peakEnergy = 0,
    maxRawAir = cars.map(() => 0)
  let contactCount = 0,
    contactPair = 0,
    stepCount = 0,
    firstCross = -1
  const records = []
  const energy = () =>
    cars.reduce(
      (sum, c, i) =>
        sum + (s.seeds[i].kin ? 0 : (c.spec.kg * (c.body.linvel().x ** 2 + c.body.linvel().z ** 2)) / 2),
      0,
    )
  const initialE = energy()
  const simulationTicks =
    s.duration ??
    (s.name.startsWith('rear 1/')
      ? 1200
      : s.name.startsWith('rear 3/8')
        ? 500
        : Math.max(150, Math.ceil(4.4 / Math.max(0.15, (s.seeds[0].kmh - s.seeds[1].kmh) / 3.6) / step)))
  // End on first meaningful contact + 0.7s; low delta cases need a longer approach.
  for (let k = 0; k < Math.min(simulationTicks, 1300); k++) {
    let prev = velocities(),
      beforeE = energy()
    let preP = cars.map((c) => c.body.translation())
    cars.forEach((c, i) => {
      const q = s.seeds[i]
      if (q.kin) {
        const p = c.body.translation(),
          sx = (Math.sin(q.yaw) * q.kmh) / 3.6,
          sz = (Math.cos(q.yaw) * q.kmh) / 3.6
        c.x = p.x + sx * step
        c.z = p.z + sz * step
        c.y = ground(c.x, c.z) + (q.dy ?? 0)
        c.body.setNextKinematicTranslation({ x: c.x, y: c.y + 0.59, z: c.z })
      } else c.before(idle, s.wet ?? 0)
    })
    world.step()
    stepCount++
    const afterRapier = velocities()
    cars.forEach((c, i) => {
      if (!s.seeds[i].kin) c.after()
    })
    let pDepth = 0,
      manifold = 0
    for (let i = 0; i < cars.length; i++)
      for (let j = 0; j < i; j++) {
        pDepth = Math.max(pDepth, depth(cars[i], cars[j]))
        world.contactPair(cars[i].body.collider(0), cars[j].body.collider(0), (m: any) => {
          if (m.numSolverContacts() > 0) {
            manifold++
            contactPair++
          }
        })
      }
    if (manifold || pDepth > 0.0001) contactCount++
    peakPen = Math.max(peakPen, pDepth)
    let maxDv = 0
    cars.forEach((c, i) => {
      const y = c.body.translation().y - 0.59 - ground(c.x, c.z)
      const vy = c.body.linvel().y
      maxRawAir[i] = Math.max(maxRawAir[i], y)
      peakAir[i] = Math.max(peakAir[i], y - (s.seeds[i].dy ?? 0))
      peakVy[i] = Math.max(peakVy[i], Math.abs(vy))
      peakYaw[i] = Math.max(peakYaw[i], Math.abs(angle(c.yaw - s.seeds[i].yaw)))
      peakAng[i] = Math.max(peakAng[i], Math.abs(c.body.angvel().y))
      peakDv[i] = Math.max(peakDv[i], c.collision)
      if (c.collision) hits[i]++
      maxDv = Math.max(maxDv, c.collision)
    })
    peakEnergy = Math.max(peakEnergy, energy() / initialE)
    // Record first contact even if damage is below 1.65 m/s.
    if (!first && (manifold || pDepth > 0.001 || maxDv)) {
      first = {
        tick: k + 1,
        time: (k + 1) * step,
        prev,
        afterRapier,
        pos: cars.map((c) => vec(c.body.translation())),
        dV: cars.map((c) => round(c.collision)),
        penetration: round(pDepth),
        manifold,
        energyRatio: round(energy() / beforeE),
        yaw: cars.map((c) => round(c.yaw)),
        wear: cars.map((c) => c.build.wear.map(round)),
      }
    }
    const postP = cars.map((c) => c.body.translation())
    if (cars.length > 1 && firstCross < 0) {
      const rel0 = { x: preP[1].x - preP[0].x, z: preP[1].z - preP[0].z },
        rel1 = { x: postP[1].x - postP[0].x, z: postP[1].z - postP[0].z }
      if (rel0.x * rel1.x + rel0.z * rel1.z < 0) firstCross = k + 1
    }
    if (k < 10 || (first && k <= first.tick + 12))
      records.push({
        k: k + 1,
        p: cars.map((c) => vec(c.body.translation())),
        v: velocities(),
        dV: cars.map((c) => c.collision),
        depth: round(pDepth),
        manifold,
      })
    if (first && k > first.tick + 75) break
  }
  const out = {
    name: s.name,
    expected: s.expected,
    ids: s.seeds.map((q) => models[q.id].shape),
    mass: cars.map((c) => c.spec.kg),
    first: first ?? null,
    contactTicks: contactCount,
    contactPair,
    peakPen: round(peakPen),
    peakAir: peakAir.map(round),
    peakAirAbsolute: maxRawAir.map(round),
    peakVy: peakVy.map(round),
    peakYawDeg: peakYaw.map((x) => round((x * 180) / Math.PI)),
    peakAng: peakAng.map(round),
    peakDv: peakDv.map(round),
    hitTicks: hits,
    peakEnergyRatio: round(peakEnergy),
    firstCross,
    wear: cars.map((c) => c.build.wear.map(round)),
    final: velocities(),
    seconds: stepCount * step,
    records,
  }
  world.free()
  return out
}
async function main() {
  await R.init()
  const results = cases.map(run)
  const out = process.argv.find((v) => v.startsWith('--out='))?.slice(6)
  if (out) await writeFile(out, JSON.stringify({ dt: step, results }, null, 2))
  results.forEach((r) => {
    const f = r.first
    console.log(
      r.name,
      'hit',
      f?.tick ?? 'none',
      'dv',
      r.peakDv,
      'pen',
      r.peakPen,
      'energy',
      f?.energyRatio,
      'air',
      r.peakAirAbsolute,
      'yaw',
      r.peakYawDeg,
      'wear',
      r.wear,
      'cross',
      r.firstCross,
      'contact',
      r.contactTicks,
    )
  })
}
main().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
