import { networkVersion } from '../shared/network'
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Link } from '../src/client'
import { RaceHost } from '../shared/host'
import { ring } from '../shared/roads'
import { idle } from '../shared/physics'
import type { Snapshot, State } from '../shared/network'
import { RaceTimeline, inwardGuard } from '../src/multiplayer/timeline'

function blank(t: number): State {
  return {
    id: 'b',
    x: t * 10,
    y: 2 + t,
    z: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    vx: 10,
    vy: 1,
    vz: 0,
    speed: 10,
    nitroCharge: 1,
    nitroDelay: 0,
    nitroLevel: 0,
    gear: 2,
    rpm: 3200,
    pos: 1,
    progress: t,
    time: t,
    sent: 0,
    gate: 0,
    done: false,
    failed: false,
    brake: false,
  }
}
test('playout follows host timestamps monotonically across bursts, loss, duplicate/reordered frames and airtime', () => {
  const b = new RaceTimeline()
  let last = -Infinity,
    moving = 0
  const frame = (n: number): Snapshot => ({ clock: n / 1000, countdown: 0, states: [blank(n / 1000)] })
  for (let n = 0; n < 900; n += 5) {
    // Deliberately skip two packets, deliver some in consecutive render frames.
    const recv = new Map([
      [0, 0],
      [65, 40],
      [70, 80],
      [135, 120],
      [160, 160],
      [245, 200],
      [250, 240],
      [390, 360],
      [435, 400],
      [455, 440],
      [490, 480],
      [530, 520],
      [565, 560],
    ])
    if (recv.has(n)) {
      assert.ok(b.push(frame(recv.get(n)!), n))
      assert.ok(!b.push(frame(recv.get(n)!), n))
      if (n > 100) assert.ok(!b.push(frame(0), n))
    }
    b.advance(n)
    const p = b.sample('b')
    assert.ok(p.x + 1e-6 >= last, 'rewound an advancing remote driver')
    if (n > 100 && n < 560 && p.x > last) moving++
    assert.ok(Math.abs(p.y - (2 + p.x * 0.1)) < 1e-5, 'discarded authoritative air height')
    last = p.x
  }
  assert.ok(moving > 78)
  assert.ok(last <= 6.250001, 'continued driving through a stale connection')
  b.clear()
  b.push(frame(0), 0)
  const f = frame(80)
  f.states[0] = { ...f.states[0], x: 100, tow: 2 }
  b.push(f, 80)
  b.advance(60)
  assert.equal(b.sample('b').x, 0, 'blended a tow through the street')
})
test('pre-contact guard removes only current inward movement; separation never bounces or imparts yaw', () => {
  const a = { x: 0, z: 0, yaw: 0, hx: 1, hz: 2 },
    b = { ...a, z: 3.94 }
  assert.ok((inwardGuard(a, b, 0, 0.12)?.z ?? 0) < -0.05)
  assert.equal(inwardGuard(a, b, 0, -0.12), undefined)
  assert.equal(inwardGuard(a, { ...b, z: 4.1 }, 0, 0.2), undefined)
})
test('two predicted seats reproduce a single authoritative offset rear-end under different delays and converge', async () => {
  await R.init()
  let ms = 1000
  const ids = ['a', 'b'],
    delayed: { due: number; i: number; frame: Snapshot }[] = []
  const clients = ids.map(() => new Link({ start() {}, grid() {}, finish() {}, disconnected() {} }, () => ms))
  let frame = 0
  const h = new RaceHost(0, (n) => {
    if (n.type !== 'frame') {
      clients.forEach((c, i) => c.receive('r', ids[i], n))
      return
    }
    frame++
    for (let i = 0; i < 2; i++) {
      if ((frame + i * 4) % 17 === 0) continue
      const jitter = [0, 10, -10, 25, -15, 0, 10, 0][(frame + i) % 8]
      delayed.push({
        due: ms + Math.max(0, (i ? 65 : 15) + jitter) + (frame % 13 === 0 ? 100 : 0),
        i,
        frame: n.body,
      })
    }
  })
  try {
    ids.forEach((id) => h.join(id, 0))
    ids.forEach((id) => h.toggle(id))
    ids.forEach((id) => h.loaded(id))
    const auth = h.game!
    auth.countdown = 0
    auth.cars.slice(0,auth.runs.length).forEach((c, i) => {
      c.reset(ring.at(i ? 34 : 19, i ? 0.48 : 0))
      const v = i ? 1 : 20
      c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
      c.speed = v
      for (const tire of c.tires) tire.speed = v
    })
    let impacts = [0, 0],
      local = [0, 0],
      maxStep = [0, 0],
      visual = [0, 0],
      earlyOverlap = 0
    const errs: number[][] = [[], []],
      late = [0, 0],
      hist = clients.map(() => ({ x: 0, z: 0 }))
    for (let tick = 0; tick < 480; tick++, ms += 10) {
      const inputs = auth.cars.slice(0,auth.runs.length).map((v) => ({
        ...idle,
        brake: tick > 170 && v.speed > 0.45 ? 1 : 0,
        hand: tick > 170,
      }))
      if (tick % 3 === 0)
        ids.forEach((id, i) => h.drive(id, { ...inputs[i], seq: tick, sent: ms - (i ? 55 : 10) }))
      if (tick % 4 === 0) h.advance(0.04)
      const ready = delayed.filter((n) => n.due <= ms).sort((a, b) => a.due - b.due)
      for (const n of ready) {
        clients[n.i].receive('r', ids[n.i], { type: 'frame', body: n.frame })
        delayed.splice(delayed.indexOf(n), 1)
      }
      for (let i = 0; i < 2; i++) {
        const l = clients[i],
          ref = auth.cars[i],
          c = l.s!.player
        if (ref.impact > 0.2) impacts[i]++
        if (!l.latest) continue
        l.predict(inputs[i])
        if (c.collision > 1.65) local[i]++
        if (c.impact > 0.2) visual[i]++
        const e = Math.hypot(c.x - ref.x, c.z - ref.z)
        if (tick > 18) {
          errs[i].push(e)
          maxStep[i] = Math.max(maxStep[i], Math.hypot(c.x - hist[i].x, c.z - hist[i].z))
        }
        if (tick > 430) late[i] = Math.max(late[i], e)
        hist[i] = { x: c.x, z: c.z }
        if (i === 0 && tick > 19 && tick < 150) {
          const other = l.s!.cars[1],
            ds = Math.cos(c.yaw) * (other.z - c.z) + Math.sin(c.yaw) * (other.x - c.x)
          const lateral = Math.abs(Math.cos(c.yaw) * (other.x - c.x) - Math.sin(c.yaw) * (other.z - c.z))
          if (ds >= 0 && lateral < 1.4) earlyOverlap = Math.max(earlyOverlap, Math.max(0, 4.26 - ds))
        }
      }
    }
    const p95 = errs.map((es) => es.sort((a, b) => a - b)[Math.floor(0.95 * es.length)])
    const m = {
      authorityImpactSamples: impacts,
      replicaSolverHits: local,
      visibleImpactSamples: visual,
      p95PositionError: p95,
      maxDisplacement10ms: maxStep,
      maxOverlapAlongAxis: earlyOverlap,
      settledError: late,
    }
    console.log('network-contact', JSON.stringify(m))
    assert.ok(
      impacts.every((x) => x > 0),
      'fixture missed the car-to-car collision',
    )
    assert.deepEqual(local, [0, 0], 'a client re-solved the host vehicle collision')
    assert.ok(
      visual.every((x) => x > 0),
      'authoritative contact was invisible',
    )
    assert.ok(p95.every((x) => x < 1.7))
    assert.ok(
      maxStep.every((x) => x < 0.52),
      'visible impact teleport',
    )
    assert.ok(earlyOverlap < 0.85, 'predicted driver passed deeply through the target')
    assert.ok(
      auth.cars.slice(0,auth.runs.length).every((v) => v.groundSpeed < 0.5),
      'test must actually stop, not engage reverse',
    )
    assert.ok(
      late.every((x) => x < 0.18),
      'did not converge after braking',
    )
  } finally {
    for (const c of clients) {
      c.leave()
      c.s?.dispose()
    }
    h.dispose()
  }
})

test('replica snap retains vertical and yaw velocity; host-confirmed tow cuts even at a short distance', async () => {
  await R.init()
  const l = new Link({ start() {}, grid() {}, finish() {}, disconnected() {} }, () => 510)
  const h = new RaceHost(0, (n) => l.receive('room', 'a', n))
  try {
    for (const id of ['a', 'b']) h.join(id, 0)
    for (const id of ['a', 'b']) h.toggle(id)
    for (const id of ['a', 'b']) h.loaded(id)
    const s = l.s!,
      c = s.player
    const states = s.cars.slice(0,s.runs.length).map((v, i) => ({
      ...blank(0),
      id: i ? 'b' : 'a',
      x: v.x,
      z: v.z,
      y: v.y + 1.5,
      tow: 12,
      yawRate: 0.8,
      vy: -3.5,
    }))
    l.receive('r', 'a', { type: 'frame', body: { race:h.race, clock: 1, countdown: 0, states, traffic:s.street?.snapshot(), police:s.racePolice?.snapshot() } })
    assert.ok(Math.abs(c.body.linvel().y + 3.5) < 1e-5)
    assert.ok(Math.abs(c.body.angvel().y - 0.8) < 1e-5)
    const serial = c.resetSerial
    const moved = states.map((v) => ({ ...v, x: v.x + 0.75, tow: 13 }))
    l.receive('r', 'a', { type: 'frame', body: { race:h.race, clock: 1.04, countdown: 0, states: moved, traffic:s.street?.snapshot(), police:s.racePolice?.snapshot() } })
    assert.equal(c.resetSerial, serial + 1)
    assert.ok(Math.abs(c.x - moved[0].x) < 1e-5)
    l.receive('r', 'a', { type: 'frame', body: { race:h.race, clock: 1, countdown: 0, states, traffic:s.street?.snapshot(), police:s.racePolice?.snapshot() } })
    assert.equal(c.resetSerial, serial + 1)
    assert.ok(Math.abs(c.x - moved[0].x) < 1e-5)
  } finally {
    l.leave()
    l.s?.dispose()
    h.dispose()
  }
})
for (const version of [4, 5, 6, 7, 8, 12])
  test('does not start a mixed older simulation, network version ' + version, () => {
    let joined = false,
      reason = ''
    const l = new Link({
      start() {
        joined = true
      },
      grid() {},
      finish() {},
      disconnected(r) {
        reason = r ?? ''
      },
    })
    l.receive('r', 'a', {
      type: 'start',
      body: {
        owner: 'a',
        courseVersion: version,
        event: 0,
        racers: [
          { id: 'a', model: 0, ready: true },
          { id: 'b', model: 0, ready: true },
        ],
      },
    })
    assert.ok(!joined && l.closed && reason)
    assert.equal(l.s, undefined)
  })

test('loading heartbeats, full frozen countdown and reconnect never strand playout at an evicted grid pose', async () => {
  await R.init()
  for (const predictDuringCountdown of [true, false]) {
    let ms = 1
    const l = new Link({ grid() {}, start() {}, finish() {}, disconnected() {} }, () => ms)
    const ids = ['a', 'b']
    l.receive('r', 'a', {
      type: 'start',
      body: {
        owner: 'a',
        courseVersion: networkVersion,
        event: 0,
        racers: ids.map((id) => ({ id, model: 0, ready: true })),
      },
    })
    const state = (t: number, countdown: number, loading = false) =>
      l.receive('r', 'a', {
        type: 'frame',
        body: {
          clock: t,
          traffic: l.s!.street?.snapshot(),
          countdown,
          loading,
          ...(loading ? { loaded: 1, required: 2 } : {}),
          states: [
            { ...blank(t), id: 'a', x: 0, z: 0, vx: 0, vy: 0, vz: 0, speed: 0, done: true },
            { ...blank(t), id: 'b', x: 0, z: 80 + 14 * t, vx: 0, vy: 0, vz: 14, speed: 14 },
          ],
        },
      })
    try {
      for (let n = 0; n < 15; n++) {
        ms += 100
        state(0, 4, true)
        l.predict(idle)
      }
      assert.ok(l.loading)
      l.loaded()
      const gridPose = l.s!.cars[1].z
      for (let n = 0; n < 400; n++) {
        ms += 10
        if (n % 4 === 0) state(0, (400 - n) / 100)
        if (predictDuringCountdown) l.predict(idle)
      }
      assert.equal(l.s!.cars[1].z, gridPose, 'countdown must not advance the remote car')
      const measure = (base: number) => {
        const ratios: number[] = []
        let previous = 0
        for (let i = 0; i < 125; i++) {
          ms += 10
          if (i % 4 === 0) state(base + i / 100, 0)
          l.predict(idle)
          const z = l.s!.cars[1].z
          if (i > 18) ratios.push((z - previous) / 0.14)
          previous = z
        }
        const stopped = ratios.filter((v) => v < 0.15).length,
          bursts = ratios.filter((v) => v > 1.8).length
        const ordered = [...ratios].sort((a, b) => a - b),
          median = ordered[Math.floor(ordered.length / 2)]
        return { stopped, bursts, median }
      }
      const green = measure(0)
      l.recovering()
      ms += 1600
      const resume = measure(8)
      console.log(
        'green and resumed replica clock:',
        JSON.stringify({ predictDuringCountdown, green, resume }),
      )
      for (const { stopped, bursts, median } of [green, resume]) {
        assert.equal(stopped, 0, 'visible pose held at discarded oldest frame after starting')
        assert.equal(bursts, 0, 'repeated packet-sized jumps at normal 25 Hz snapshot cadence')
        assert.ok(median > 0.85 && median < 1.15)
      }
    } finally {
      l.leave()
      l.s?.dispose()
    }
  }
})

test('suspension re-buffers only when the playout bracket has actually expired', () => {
  const t = new RaceTimeline()
  const push = (n: number, at: number) =>
    t.push({ clock: n * 0.04, countdown: 0, states: [blank(n * 0.04)] }, at)
  push(0, 0)
  for (let i = 1; i <= 28; i++) push(i, 2)
  assert.ok(t.sample('b').x < 0.02, 'valid bracket must not be skipped just because newer packets arrived')
  for (let i = 29; i <= 44; i++) push(i, 2)
  t.advance(12)
  assert.ok(t.sample('b').x > 11.5, 'cursor still pinned to the oldest arrival after its bracket was evicted')
})
