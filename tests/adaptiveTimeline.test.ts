import test from 'node:test'
import assert from 'node:assert/strict'
import { RaceTimeline } from '../src/multiplayer/timeline'
import { clamp } from '../shared/roads'
import type { Snapshot, State } from '../shared/network'

const velocity = 12
function frame(time: number): Snapshot {
  const state: State = {
    id: 'b',
    x: velocity * time,
    z: 9 * Math.sin(1.2 * time),
    y: 0,
    yaw: 0,
    pitch: 0,
    roll: 0,
    vx: velocity,
    vz: 10.8 * Math.cos(1.2 * time),
    speed: velocity,
    nitroCharge: 1,
    nitroDelay: 0,
    nitroLevel: 0,
    gear: 2,
    rpm: 3000,
    pos: 1,
    progress: 0,
    time,
    sent: 0,
    gate: 0,
    done: false,
    failed: false,
    brake: false,
  }
  return { clock: time, countdown: 0, states: [state] }
}

test('constant propagation delay does not inflate the far buffer; real jitter increases it and then drains', () => {
  for (const base of [0, 20, 80, 155]) {
    const b = new RaceTimeline(),
      packets: { at: number; t: number }[] = []
    let last = -Infinity
    for (let k = 0; k < 380; k++) {
      const t = k * 40,
        jitter = t >= 4000 && t < 9200 && k % 12 < 3 ? 140 : 0
      last = Math.max(last, t + base + jitter)
      packets.push({ at: last, t })
    }
    let index = 0,
      previous = -Infinity
    for (let now = 0; now < 14500; now += 5) {
      while (packets[index]?.at <= now) {
        const p = packets[index++]
        assert.ok(b.push(frame(p.t / 1000), now))
      }
      if (!index) continue
      b.advance(now)
      const pose = b.sample('b'),
        at = pose.x / velocity
      assert.ok(at + 1e-8 >= previous, 'went backwards after packet coalescing')
      assert.ok(at <= packets[index - 1].t / 1000 + 0.0650001, 'drove through a stale link')
      previous = at
      if (now === 3500 || now === 14400) {
        assert.ok(Math.abs(b.delayMs - 45) < 1, 'steady links should pay approximately one frame')
        assert.ok(
          Math.abs(1000 * at - (now - base - 45)) < 2,
          'accepted host clock is offset by transport, not RTT',
        )
        assert.ok((b.jitterMs ?? 1) < 0.001)
      } else if (now === 8350) {
        assert.ok(b.delayMs >= 80 && b.delayMs <= 95.001, 'did not adapt to repeated holes')
        assert.ok(b.jitterMs! > 80, 'burst spread missing')
      }
    }
    b.clear()
    assert.equal(b.jitterMs, undefined)
  }
})

test('at contact distance, jitter/loss/reordering use the existing low-latency playhead exactly', () => {
  const b = new RaceTimeline(),
    q: { t: number; ms: number }[] = []
  for (let i = 0; i < 170; i++) {
    if (i % 13 === 5) continue
    q.push({ t: i * 0.04, ms: i * 40 + [0, 15, 110, 0, 35, 15, 0][i % 7] + 55 })
  }
  q.sort((a, b) => a.ms - b.ms)
  let i = 0,
    tail = -Infinity,
    tick = 0,
    received = 0,
    at = 0
  for (let now = 0; now < 6800; now += 5) {
    while (q[i]?.ms <= now) {
      const p = q[i++]
      if (tail === -Infinity) {
        at = p.t
        tick = now
      }
      const accepted = b.push(frame(p.t), now)
      if (p.t <= tail) {
        assert.equal(accepted, false)
        continue
      }
      assert.ok(accepted)
      tail = p.t
      received = now
    }
    if (tail === -Infinity) continue
    const dt = clamp((now - tick) / 1000, 0, 0.18)
    tick = now
    const goal = tail + clamp((now - received) / 1000, 0, 0.17) - 0.085
    at = Math.min(tail + 0.065, at + dt * clamp(1 + (goal - at - dt) * 5, 0.75, 1.25))
    b.advance(now)
    assert.ok(Math.abs(b.sample('b', 1).x / velocity - Math.min(tail + 0.065, at + 0.085)) < 1e-8)
  }
})

test('normal distant turns use host tangents, without overshooting a turn or smoothing a tow', () => {
  const b = new RaceTimeline()
  const errors: number[] = []
  const history: Snapshot[] = []
  for (let ms = 0; ms <= 8000; ms += 5) {
    if (ms % 40 === 0 && (ms / 40) % 5 !== 1) {
      const f = frame(ms / 1000)
      b.push(f, ms)
      history.push(f)
    }
    b.advance(ms)
    if (ms < 2000) continue
    const p = b.sample('b'),
      t = p.x / velocity
    const j = history.findIndex((f) => f.clock >= t)
    if (j <= 0) continue // no pair of confirmed host samples
    const a = history[j - 1].states[0].z,
      z = history[j].states[0].z
    assert.ok(p.z >= Math.min(a, z) - 1e-9 && p.z <= Math.max(a, z) + 1e-9, 'overshot host samples')
    errors.push(Math.abs(p.z - 9 * Math.sin(1.2 * t)))
  }
  assert.ok(errors.length > 900)
  const p95 = errors.sort((a, b) => a - b)[Math.floor(errors.length * 0.95)]
  assert.ok(p95 < 0.001, 'visible corner cut between valid snapshots: ' + p95)
  b.clear()
  const a = frame(0),
    cut = frame(0.04)
  a.states[0].tow = 1
  cut.states[0].tow = 2
  cut.states[0].x = 400
  cut.states[0].vx = 0
  b.push(a, 0)
  b.push(cut, 40)
  b.advance(15)
  assert.equal(b.sample('b').x, 0)
})
