// Independent fixed-step A/B. Source module URLs may point at any checkout with its own dependencies.
// NS_QA_ROOT=../candidate node --import tsx scripts/qa-0261-street.mjs /tmp/street.json
import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = resolve(process.env.NS_QA_ROOT || '.')
const mod = (s) => import(pathToFileURL(resolve(root, s + '.ts')).href)
const { Car, idle, step, worldForCity } = await mod('shared/physics'),
  { stock, models } = await mod('shared/catalog'),
  { roads, angle, clamp } = await mod('shared/roads'),
  { edge } = await mod('shared/curbs'),
  { Controls } = await mod('src/input'),
  { settings } = await mod('src/settings')
// Different worktrees can have different copies of the WASM module. Initialise the same
// ES-module instance that the *target* physics imports, not one from this runner's worktree.
const rapierPackage = resolve(root, 'node_modules/@dimforge/rapier3d-compat')
const rapierEntry = JSON.parse(readFileSync(resolve(rapierPackage, 'package.json'), 'utf8')).module
const R = (await import(pathToFileURL(resolve(rapierPackage, rapierEntry)).href)).default
await R.init()
const world = worldForCity(),
  round = (v) => Math.round(v * 1e3) / 1e3,
  deg = 180 / Math.PI
// Station values in metres from actual published roads. No constructed race tracks.
// "Pulse" is open-loop: every keyboard edge/analog sample/timestamp and gas value is identical.
const courses = [
  ['Gulf promenade', 10, 214, 215, 100, 'track'],
  ['Cargo arc', 12, 93, 196, 142, 'track'],
  ['Reverse Mirage', 14, 742, -206, 151, 'track'],
  ['Airfield sweeper', 16, 915, 224, 178, 'track'],
  ['Waterfront fast sweep', 10, 490, 164, 203, 'track'],
  ['Vector return, 210', 16, roads[16].knots[11] + 32, 218, 210, 'pulseBalanced'],
  ['Vector late correction, 210', 16, roads[16].knots[11] + 32, 218, 210, 'pulseLate'],
]
const cases = []
function measure(course, id, assist, wet, device) {
  const [name, ri, start, span, kmh, mode] = course,
    r = roads[ri],
    pulse = mode.startsWith('pulse'),
    dir = Math.sign(span),
    view = (s, l = 0) => {
      const p = r.at(start + dir * s, l * dir)
      if (dir < 0) p.yaw = angle(p.yaw + Math.PI)
      return p
    }
  const spawn = view(0),
    car = new Car(world, stock(id), spawn, assist),
    control = new Controls()
  const buttons = Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    axes = [0, 0, 0, 0]
  control.gamepad = () => (device === 'keyboard' ? undefined : { axes, buttons, connected: true })
  const body = car.body,
    coll = body.collider(0),
    half = coll.halfExtents()
  const events = new R.EventQueue(true),
    pairs = new Set()
  coll.setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
  const tick = (u) => {
    car.before(u, wet)
    world.step(events)
    events.drainCollisionEvents((a, b, begin) => {
      const o = a === coll.handle ? b : b === coll.handle ? a : null
      if (o !== null) {
        if (begin) pairs.add(o)
        else pairs.delete(o)
      }
    })
    car.after()
  }
  for (let n = 0; n < 70; n++) tick(idle)
  const v = kmh / 3.6
  body.setLinvel({ x: Math.sin(spawn.yaw) * v, y: 0, z: Math.cos(spawn.yaw) * v }, true)
  car.tires.forEach((t) => (t.speed = v))
  car.after()
  let cmd = 0,
    lastCmd = 0,
    edits = 0,
    n = 0,
    speed = 0,
    ssError = 0,
    ssHeading = 0,
    nEd = 0,
    off = 0,
    wall = 0,
    roadOut = 0,
    maxErr = 0,
    vMin = 999,
    maxYaw = 0,
    endYaw = 0,
    endLane = 0,
    yawAt20 = null,
    yawAt40 = null,
    yawAt75 = null,
    initialYaw = 0,
    done = false,
    progress = 0,
    maxSlip = 0
  const length = Math.abs(span)
  for (; n < (pulse ? 350 : (length / v + 3) / step); n++) {
    const closest = r.nearest(car),
      s = (closest.s - start) * dir
    if (n % 10 === 0) {
      let gas
      if (pulse) {
        // Hold, neutral, countersteer, let go; no map feedback and deliberately zero throttle.
        const f = n >= 80 && n < 100 ? 1 : n >= (mode === 'pulseBalanced' ? 130 : 140) && n < 150 ? -1 : 0
        cmd = device === 'keyboard' ? f : f * 0.65
        gas = 0
      } else {
        // 10Hz observer, player controls only, no brake/handbrake/assists from this runner.
        // Velocity+preview from the visible car and road. The same policy is frozen across revisions.
        const look = clamp(car.groundSpeed * 0.61 + 2.9, 15, 43)
        const target = view(s + look),
          delta = angle(Math.atan2(target.x - car.x, target.z - car.z) - car.yaw)
        const slip = Math.atan2(car.lateral, Math.max(4, car.speed))
        const stick = clamp(2.55 * delta - 0.55 * slip - 0.19 * body.angvel().y, -1, 1)
        cmd = device === 'keyboard' ? (Math.abs(stick) > 0.073 ? Math.sign(stick) : 0) : stick
        gas = car.groundSpeed < (kmh - 2) / 3.6 ? 1 : 0
      }
      if (Math.abs(lastCmd - cmd) > (device === 'keyboard' ? 0.5 : 0.1)) edits++
      lastCmd = cmd
      if (device === 'keyboard')
        for (const [k, a] of [
          ['left', cmd < 0],
          ['right', cmd > 0],
          ['gas', gas],
        ]) {
          if (a) control.press(settings.keys[k], false, n * 10)
          else control.release(settings.keys[k], false, n * 10)
        }
      else {
        axes[0] = cmd
        buttons[7].value = gas
      }
    }
    const u = control.steeringTick(control.sample(), n * 10, (n + 1) * 10)
    assert.ok(!u.brake && !u.hand && !u.nitro)
    tick(u)
    control.consumed()
    const next = r.nearest(car),
      pa = view((next.s - start) * dir),
      dr = angle(car.yaw - pa.yaw) * deg
    progress = (next.s - start) * dir
    ssError += next.d ** 2
    ssHeading += dr * dr
    nEd++
    maxErr = Math.max(maxErr, next.d)
    vMin = Math.min(vMin, car.groundSpeed * 3.6)
    maxSlip = Math.max(maxSlip, Math.abs(Math.atan2(car.lateral, Math.max(4, car.speed)) * deg))
    endYaw = body.angvel().y * deg
    maxYaw = Math.max(maxYaw, Math.abs(endYaw))
    endLane = next.lane
    speed += car.groundSpeed * 3.6
    if (n === 79) initialYaw = car.yaw
    if (n === 99) yawAt20 = angle(car.yaw - initialYaw) * deg
    if (n === 119) yawAt40 = angle(car.yaw - initialYaw) * deg
    if (n === 154) yawAt75 = angle(car.yaw - initialYaw) * deg
    let hit = pairs.size > 0 || car.collision > 0
    world.contactPairsWith(coll, (other) =>
      world.contactPair(coll, other, (m) => {
        if (m.numSolverContacts() > 0) hit = true
      }),
    )
    if (hit) wall += step
    const out = (p) => {
      const q = r.nearest(p)
      return q.d > Math.abs(edge(ri, q.s, Math.sign(q.lane) || 1)) + 0.05
    }
    if (n % 5 === 0) {
      const sn = Math.sin(car.yaw),
        co = Math.cos(car.yaw)
      if (out(car)) roadOut += 0.05
      if (
        [-1, 1].some((a) =>
          [-1, 1].some((b) =>
            out({
              x: car.x + a * half.x * co + b * half.z * sn,
              z: car.z - a * half.x * sn + b * half.z * co,
              yaw: car.yaw,
            }),
          ),
        )
      )
        off += 0.05
    }
    if (!pulse && progress >= length - 1) {
      done = true
      break
    }
  }
  if (pulse) done = n === 350
  const row = {
    name,
    ri,
    id,
    car: models[id].name,
    assist,
    wet,
    device,
    kmh,
    mode,
    done,
    meanKmh: round(speed / nEd),
    minKmh: round(vMin),
    progress: round(progress),
    time: round(nEd * step),
    wall: round(wall),
    hullOff: round(off),
    centerOff: round(roadOut),
    rms: round(Math.sqrt(ssError / nEd)),
    headingRms: round(Math.sqrt(ssHeading / nEd)),
    endHeading: round(angle(car.yaw - view(progress).yaw) * deg),
    maxErr: round(maxErr),
    peakYaw: round(maxYaw),
    endYaw: round(endYaw),
    endLane: round(endLane),
    maxSlip: round(maxSlip),
    commandChanges: edits,
    ...(pulse ? { yaw20: round(yawAt20), yaw40: round(yawAt40), yaw75: round(yawAt75) } : {}),
  }
  events.free()
  world.removeRigidBody(body)
  return row
}
for (const c of courses)
  for (const assist of ['Balanced', 'Arcade', 'Simulation'])
    for (const id of [7, 0, 4])
      for (const wet of [0, 0.85])
        for (const d of ['keyboard', 'analog']) cases.push(measure(c, id, assist, wet, d))
world.free()
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(cases))
else console.log(JSON.stringify(cases))
