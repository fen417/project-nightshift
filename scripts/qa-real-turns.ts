// Independent on-map acceptance, no runtime imports from raceDriver/rivals and no game writes.
// node --import tsx scripts/qa-real-turns.ts [--out=/tmp/results.json] [--tapes=/tmp/controls.json | --replay=/tmp/controls.json]
import fs from 'node:fs'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Car, idle, step, worldForCity, type Assist, type Input } from '../shared/physics'
import { models, stock } from '../shared/catalog'
import { roads, clamp, angle, type Pose } from '../shared/roads'
import { curbs, edge } from '../shared/curbs'
import { Controls } from '../src/input'
import { settings } from '../src/settings'

await R.init()
const arg = (k: string) =>
  process.argv
    .find((a) => a.startsWith('--' + k + '='))
    ?.split('=')
    .slice(1)
    .join('=')
const r = (x: number) => Math.round(x * 100) / 100
const deg = 180 / Math.PI
type XY = { x: number; z: number }
type Course = {
  name: string
  limit: number
  wait: number
  points: XY[]
  ris: number[]
  apex: number
  mode?: 'straight'
}
const measure = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.z - b.z)
function junction(
  name: string,
  a: number,
  ai: number,
  dir: number,
  b: number,
  bi: number,
  db: number,
  radius: number,
  speed: number,
): Course {
  const A = roads[a],
    B = roads[b],
    at = A.knots[ai],
    bt = B.knots[bi],
    p: XY[] = [],
    lead = 45,
    exit = 65
  const from = A.at(at - dir * radius),
    to = B.at(bt + db * radius),
    cross = A.at(at)
  if (measure(cross, B.at(bt)) > 0.2) throw Error('not an actual road crossing ' + name)
  for (let s = lead; s > radius; s--) p.push(A.at(at - dir * s))
  for (let i = 0; i <= 40; i++) {
    const t = i / 40,
      u = 1 - t
    p.push({
      x: u * u * from.x + 2 * u * t * cross.x + t * t * to.x,
      z: u * u * from.z + 2 * u * t * cross.z + t * t * to.z,
    })
  }
  for (let s = radius + 1; s <= exit; s++) p.push(B.at(bt + db * s))
  return { name, limit: speed, wait: 19, points: p, ris: [a, b], apex: lead }
}
const street = (
  name: string,
  ri: number,
  start: number,
  len: number,
  speed: number,
  mode?: 'straight',
): Course => ({
  name,
  limit: speed,
  wait: (len * 3.6) / speed + 8,
  points: Array.from({ length: len + 1 }, (_, i) => roads[ri].at(start + i)),
  ris: [ri],
  apex: len / 2,
  mode,
})
const courses: Course[] = [
  junction('North Ave 90', 0, 1, 1, 1, 0, 1, 16, 44),
  junction('North Ave urban', 0, 1, 1, 1, 0, 1, 16, 59),
  junction('North Ave left', 1, 0, -1, 0, 1, -1, 16, 59),
  junction('Market tight', 5, 2, 1, 6, 0, 1, 10, 31),
  street('Market S', 6, 6, 152, 78),
  street('Vector straight', 16, roads[16].knots[11] + 25, 200, 110, 'straight'),
  junction('North Ave overdrive', 0, 1, 1, 1, 0, 1, 16, 88),
]
const cc = curbs.flat()
type Line = { a: XY; b: XY }
const obbContains = (p: XY, w: number, l: number) => Math.abs(p.x) <= w && Math.abs(p.z) <= l
function ptSeg(px: number, pz: number, ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax,
    dz = bz - az,
    t = clamp(((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))
  return Math.hypot(px - ax - t * dx, pz - az - t * dz)
}
// Exact planar separation of the real collider rectangle and nearby finite curb sections (incl. inside).
function clearance(x: number, z: number, yaw: number, w: number, l: number, segs: Line[]) {
  let min = Infinity
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  for (const { a, b } of segs) {
    if (Math.abs((a.x + b.x) / 2 - x) > 24 || Math.abs((a.z + b.z) / 2 - z) > 24) continue
    const ax = (a.x - x) * c - (a.z - z) * s,
      az = (a.x - x) * s + (a.z - z) * c,
      bx = (b.x - x) * c - (b.z - z) * s,
      bz = (b.x - x) * s + (b.z - z) * c
    let lo = 0,
      hi = 1
    for (const [a0, d, h] of [
      [ax, bx - ax, w],
      [az, bz - az, l],
    ]) {
      if (Math.abs(d) < 1e-10) {
        if (Math.abs(a0) > h) {
          hi = -1
          break
        }
      } else {
        const t1 = (-h - a0) / d,
          t2 = (h - a0) / d
        lo = Math.max(lo, Math.min(t1, t2))
        hi = Math.min(hi, Math.max(t1, t2))
      }
    }
    if (lo <= hi || obbContains({ x: ax, z: az }, w, l) || obbContains({ x: bx, z: bz }, w, l)) return 0
    min = Math.min(
      min,
      Math.hypot(Math.max(0, Math.abs(ax) - w), Math.max(0, Math.abs(az) - l)),
      Math.hypot(Math.max(0, Math.abs(bx) - w), Math.max(0, Math.abs(bz) - l)),
    )
    for (const cx of [-w, w]) for (const cz of [-l, l]) min = Math.min(min, ptSeg(cx, cz, ax, az, bx, bz))
  }
  return min
}
function path(c: Course) {
  const p = c.points,
    d = [0]
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + measure(p[i], p[i - 1]))
  const sample = (s: number) => {
    // A driver looks through the exit instead of steering towards a dot at the timing gate.
    // Extend only the preview (never the timing gate, collision facets, or measured pavement).
    if (s > d.at(-1)!) {
      const b = p.at(-1)!,
        a = p.at(-2)!,
        yaw = Math.atan2(b.x - a.x, b.z - a.z),
        extra = s - d.at(-1)!
      return { x: b.x + Math.sin(yaw) * extra, z: b.z + Math.cos(yaw) * extra, yaw }
    }
    let lo = 0,
      hi = d.length - 1
    while (hi > lo + 1) {
      const m = (lo + hi) >> 1
      if (d[m] > s) hi = m
      else lo = m
    }
    const a = p[lo],
      b = p[hi],
      f = clamp((s - d[lo]) / (d[hi] - d[lo] || 1))
    return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, yaw: Math.atan2(b.x - a.x, b.z - a.z) }
  }
  const projection = (pos: Pose) => {
    let ds = Infinity,
      s = 0
    for (let i = 1; i < p.length; i++) {
      const a = p[i - 1],
        b = p[i],
        dx = b.x - a.x,
        dz = b.z - a.z,
        t = clamp(((pos.x - a.x) * dx + (pos.z - a.z) * dz) / (dx * dx + dz * dz || 1))
      const dd = (pos.x - a.x - dx * t) ** 2 + (pos.z - a.z - dz * t) ** 2
      if (dd < ds) {
        ds = dd
        s = d[i - 1] + t * (d[i] - d[i - 1])
      }
    }
    return { s, d: Math.sqrt(ds) }
  }
  return { sample, projection, length: d.at(-1)! }
}
type Command = [number, number, number]
const tape: Record<string, Command[]> = {}
const file = arg('replay'),
  recorded: Record<string, Command[]> = file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {}
const cadence = Number(arg('cadence') || 10)
assert.ok([10, 20].includes(cadence), 'use 10 or 20 physics frames (100/200ms)')
const pulse = process.argv.includes('--pulse')
const assist = (arg('mode') || 'Balanced') as Assist
assert.ok(['Balanced', 'Arcade', 'Simulation'].includes(assist))
const world = worldForCity()
function run(cs: Course, id: number, wet: number, key: boolean) {
  const line = path(cs),
    p0 = line.sample(0),
    car = new Car(world, stock(id), p0, assist),
    controls = new Controls(),
    buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    axes = [0, 0, 0, 0]
  // The same file can be copied to 0.24.0. Timed key edges exist only on newer candidates.
  // At 100Hz and aligned key edges the old single-step and new timestamped path should agree.
  const inputPath = controls as unknown as {
    press(code: string, touch: boolean, at: number): void
    release?(code: string, touch: boolean, at: number): void
    steeringTick?(u: Input, from: number, to: number): Input
  }
  controls.gamepad = () => (key ? undefined : ({ buttons, axes, connected: true } as unknown as Gamepad))
  const queue = new R.EventQueue(true),
    activePairs = new Set<number>()
  const h = car.body.collider(0)
  h.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
  const tick = (input: typeof idle) => {
    car.before(input, wet)
    world.step(queue)
    queue.drainCollisionEvents((a, b, start) => {
      const other = a === h.handle ? b : b === h.handle ? a : null
      if (other === null) return
      if (start) activePairs.add(other)
      else activePairs.delete(other)
    })
    car.after()
  }
  for (let i = 0; i < 70; i++) tick(idle)
  const v = cs.limit / 3.6
  car.body.setLinvel({ x: Math.sin(p0.yaw) * v, y: 0, z: Math.cos(p0.yaw) * v }, true)
  car.tires.forEach((t) => (t.speed = v))
  car.after()
  const bounds = {
    xmin: Math.min(...cs.points.map((p) => p.x)) - 35,
    xmax: Math.max(...cs.points.map((p) => p.x)) + 35,
    zmin: Math.min(...cs.points.map((p) => p.z)) - 35,
    zmax: Math.max(...cs.points.map((p) => p.z)) + 35,
  }
  const segs = cc.filter(
    (q) => q.a.x >= bounds.xmin && q.a.x <= bounds.xmax && q.a.z >= bounds.zmin && q.a.z <= bounds.zmax,
  )
  const hull = car.body.collider(0),
    half = hull.halfExtents(),
    tag = [cs.name, id, wet, key ? 'keys' : 'pad'].join(':')
  let command: Command = [0, 0, 0],
    contacts = 0,
    touchTicks = 0,
    last = false,
    maxErr = 0,
    near = Infinity,
    off = 0,
    centerOff = 0,
    nearHeading = 0,
    turnSpeed = 0,
    contactDelta = 0,
    geoTouch = 0,
    geoEps = 0,
    goalHit = false,
    nSteerSwitch = 0,
    firstTurnHeading = 0,
    held75Heading = 0,
    held120Heading = 0,
    releasedHeading = 0,
    held120Speed = 0,
    peakSlipDeg = 0,
    limitYaw = Math.abs(angle(line.sample(0).yaw - line.sample(line.length).yaw)),
    atTurn = null as number | null,
    atExit = null as number | null,
    slip = 0,
    peakYaw = 0,
    lastStation = 0,
    endSteer = 0,
    maxBrake = 0
  const acts: Command[] = [],
    ys: number[] = [],
    speeds: number[] = []
  for (let i = 0; i < (pulse ? 3.6 : cs.wait) / step; i++) {
    const proj = line.projection(car)
    if (!(i % (pulse || cs.mode === 'straight' ? 10 : cadence))) {
      // player-like observation every 100ms; held A/D or a physically sampled analog stick between observations.
      const lead = clamp(0.53 * car.groundSpeed + 2.7, 5.3, 21),
        aim = line.sample(proj.s + lead)
      const error = angle(Math.atan2(aim.x - car.x, aim.z - car.z) - car.yaw)
      const side = angle(Math.atan2(car.lateral, Math.max(0.5, car.speed)))
      let stick = clamp(2.5 * error - 0.6 * side - 0.2 * car.body.angvel().y, -1, 1)
      if (cs.mode === 'straight') stick = i >= 90 && i < 110 ? 0.23 : i >= 130 && i < 150 ? -0.23 : 0
      if (key) {
        if (cs.mode === 'straight') stick = i >= 90 && i < 100 ? 1 : i >= 130 && i < 140 ? -1 : 0
        else stick = Math.abs(stick) > 0.085 ? Math.sign(stick) : 0
      }
      let gas = car.groundSpeed < (cs.limit - 1) / 3.6 ? 1 : 0 // lift-and-coast; test never asks for brake/countersteer via vehicle, handbrake or nitro.
      // Identical open-loop cue in *every* revision: 0.5s W, lift, deliberate 1.2s right
      // from 1.50s, then hands off for 0.9s. No route, speed, or vehicle state drives the tape.
      if (pulse) {
        stick = i >= 150 && i < 270 ? (key ? 1 : 0.75) : 0
        gas = i < 50 ? 1 : 0
      }
      const order = acts.length
      command = recorded[tag]?.[order] || [stick, gas, 0]
      if (file && !recorded[tag]) throw Error('missing controls ' + tag)
      if (file && !recorded[tag][order]) command = [0, 0, 0]
      if (acts.length && Math.abs(acts.at(-1)![0] - command[0]) > (key ? 0.5 : 0.1)) nSteerSwitch++
      acts.push(command)
      if (key) {
        for (const [control, active] of [
          ['left', command[0] < 0],
          ['right', command[0] > 0],
          ['gas', !!command[1]],
        ] as const) {
          const code = settings.keys[control]
          if (active) inputPath.press(code, false, i * 10)
          else if (inputPath.release) inputPath.release(code, false, i * 10)
          else controls.keys.delete(code)
        }
      } else {
        axes[0] = command[0]
        buttons[7].value = command[1]
        buttons[6].value = command[2]
      }
    }
    const raw = controls.sample(),
      u = inputPath.steeringTick?.(raw, i * 10, (i + 1) * 10) ?? raw
    maxBrake = Math.max(maxBrake, u.brake)
    tick(u)
    controls.consumed()
    let touching = activePairs.size > 0
    world.contactPairsWith(hull, (other) =>
      world.contactPair(hull, other, (m) => {
        if (m.numSolverContacts() > 0) touching = true
      }),
    )
    if (car.collision > 0) contactDelta++
    if (touching) touchTicks++
    if (touching && !last) contacts++
    last = touching
    if (i === 149) firstTurnHeading = car.yaw
    if (i === 224) held75Heading = angle(car.yaw - firstTurnHeading) * deg
    if (i === 269) {
      held120Heading = angle(car.yaw - firstTurnHeading) * deg
      held120Speed = car.groundSpeed * 3.6
    }
    if (i === 359) releasedHeading = angle(car.yaw - firstTurnHeading) * deg
    peakSlipDeg = Math.max(peakSlipDeg, Math.abs(Math.atan2(car.lateral, Math.max(1, car.speed)) * deg))
    const post = line.projection(car)
    lastStation = post.s
    maxErr = Math.max(maxErr, post.d)
    slip = Math.max(slip, Math.abs(car.lateral))
    peakYaw = Math.max(peakYaw, Math.abs(car.body.angvel().y))
    if (post.s >= cs.apex && atTurn === null) {
      atTurn = i * step
      turnSpeed = car.groundSpeed * 3.6
    }
    const yaw1 = Math.sign(angle(line.sample(line.length).yaw - p0.yaw)) * angle(car.yaw - p0.yaw)
    if (limitYaw > 0.8 && yaw1 >= limitYaw * 0.8 && atExit === null) atExit = i * step
    if (post.s < cs.apex + 5) nearHeading = Math.max(nearHeading, yaw1)
    if (i % 5 === 0) {
      const pos = hull.translation(),
        yaw = car.yaw,
        sn = Math.sin(yaw),
        co = Math.cos(yaw)
      const gap = clearance(pos.x, pos.z, yaw, half.x, half.z, segs)
      near = Math.min(near, gap)
      if (gap <= 0.02) geoTouch += 0.05
      if (gap <= 0.05) geoEps += 0.05
      const outside = (x: number, z: number) =>
        cs.ris.every((ri) => {
          const f = roads[ri].nearest({ x, z, yaw })
          return f.d > Math.abs(edge(ri, f.s, Math.sign(f.lane) || 1)) + 0.05
        })
      if (outside(pos.x, pos.z)) centerOff += 0.05
      if (
        [-1, 1].some((a) =>
          [-1, 1].some((b) =>
            outside(pos.x + a * half.x * co + b * half.z * sn, pos.z - a * half.x * sn + b * half.z * co),
          ),
        )
      )
        off += 0.05
    }
    ys.push(car.body.angvel().y * deg)
    speeds.push(car.groundSpeed * 3.6)
    endSteer = u.steer
    if (
      post.s >= line.length - 2 &&
      post.d < roads[cs.ris.at(-1)!].halfWidth - half.x &&
      Math.abs(angle(car.yaw - line.sample(line.length).yaw)) < 35 / deg
    ) {
      goalHit = true
      break
    }
  }
  tape[tag] = acts
  const value = {
    course: cs.name,
    id,
    model: models[id].name,
    wet,
    input: key ? 'keys' : 'pad',
    speed: cs.limit,
    assist,
    finish: goalHit,
    t: r(ys.length * step),
    progress: r(lastStation / line.length),
    apexT: atTurn === null ? null : r(atTurn),
    yaw80T: atExit === null ? null : r(atExit),
    apexSpeed: r(turnSpeed),
    endSpeed: r(speeds.at(-1)!),
    minSpeed: r(Math.min(...speeds)),
    maxCrossTrack: r(maxErr),
    minGap: r(near),
    contacts,
    scrapeS: r(touchTicks * step),
    close2cmS: r(geoTouch),
    close5cmS: r(geoEps),
    impactTicks: contactDelta,
    outsideHullS: r(off),
    outsideCenterS: r(centerOff),
    peakLateral: r(slip),
    peakYaw: r(peakYaw * deg),
    endYaw: r(ys.at(-1)!),
    endHeading: r(angle(car.yaw - line.sample(line.length).yaw) * deg),
    degAtApex: r(nearHeading * deg),
    maxBrake,
    steerActions: nSteerSwitch,
    peakSlipDeg: r(peakSlipDeg),
    ...(pulse
      ? {
          yaw75: r(held75Heading),
          yaw120: r(held120Heading),
          yawAfter: r(releasedHeading),
          v120: r(held120Speed),
        }
      : {}),
    endSteer,
  }
  queue.free()
  world.removeRigidBody(car.body)
  return value
}
const rows = []
const ids = (arg('ids') || '7,0,4,6').split(',').map(Number)
const sweep = process.argv.includes('--sweep')
const selected = sweep
  ? [44, 49, 54, 59, 64, 69, 74, 79, 84, 88].map((v) => junction('North ' + v, 0, 1, 1, 1, 0, 1, 16, v))
  : pulse
    ? courses.filter((c) => c.name === 'North Ave urban')
    : courses
for (const cs of selected)
  for (const id of ids)
    for (const wet of [0, 0.85]) for (const key of [true, false]) rows.push(run(cs, id, wet, key))
world.free()
const out = arg('out')
if (out) fs.writeFileSync(out, JSON.stringify(rows, null, 2))
else console.log(JSON.stringify(rows))
if (arg('tapes')) fs.writeFileSync(arg('tapes')!, JSON.stringify(tape))

if (process.argv.includes('--verify')) {
  assert.ok(
    !file && !pulse && !sweep && cadence === 10 && assist === 'Balanced',
    'acceptance thresholds apply to driver feedback matrix',
  )
  for (const row of rows.filter((x) => x.course !== 'North Ave overdrive')) {
    assert.ok(
      row.finish && row.contacts === 0 && row.scrapeS === 0 && row.outsideHullS === 0,
      JSON.stringify(row),
    )
    assert.ok(row.minGap > 0.15 && row.maxBrake === 0, JSON.stringify(row))
    if (row.course === 'Vector straight')
      assert.ok(Math.abs(row.endYaw) < 0.35 && Math.abs(row.endHeading) < 1.5, JSON.stringify(row))
  }
}
