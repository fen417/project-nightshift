// Deterministic application-level wire budget, NOT an SCTP/WAN simulator.
// Exact previous 64 KiB ordered admission vs the production latest-only gate.
// All lanes share the SAME finite FIFO here: no free priority/bandwidth credit.
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host.ts'
import { idle } from '../shared/physics.ts'
import { LatestSend } from '../shared/freshWire.ts'
import { packFrame } from '../shared/raceWire.ts'
await R.init()
let f
const h = new RaceHost(
    0,
    (n) => {
      if (n.type === 'frame') f = n.body
    },
    231,
  ),
  ids = ['host', 'guest']
for (const id of ids) h.join(id, 0)
h.setBots('host', 4)
for (const id of ids) h.toggle(id)
for (const id of ids) h.loaded(id)
h.game.countdown = 0
const roster = h.lobby.racers.map((d) => d.id),
  frames = []
for (let i = 0; i < 250; i++) {
  for (const id of ids) h.drive(id, { ...idle, seq: i, sent: 10000 + i * 40, gas: 1 })
  h.advance(0.04)
  const bytes = packFrame(f, roster).byteLength
  const legacy = { ...f }
  delete legacy.seq
  frames.push({ json: Buffer.byteLength(JSON.stringify({ type: 'frame', body: legacy })), binary: bytes })
}
h.dispose()
function run(mode) {
  let now = 0,
    buffered = 0,
    peak = 0,
    endDelay = 0,
    bytes = 0,
    sent = 0
  const fifo = [],
    arrivals = []
  const admit = (n, sz) => {
    fifo.push({ n, left: sz, t: n === -1 ? frames.length * 40 : n * 40 })
    buffered += sz
    peak = Math.max(peak, buffered)
    bytes += sz
  }
  const latest = new LatestSend(
    () => buffered,
    (n) => admit(n, mode === 'fresh' ? frames[n].binary : frames[n].json),
    512,
    () => now,
    false,
  )
  for (now = 0; now < 20000; now++) {
    if (now % 40 === 0 && now / 40 < frames.length) {
      const n = now / 40
      if (mode === 'old') {
        if (buffered < 65536) admit(n, frames[n].json)
      } else latest.offer(n)
    }
    if (now === frames.length * 40) {
      latest.clear()
      admit(-1, 336)
    }
    if (mode !== 'old' && now % 20 === 0) latest.flush()
    // 32 KiB/s with deterministic radio stalls; receiver propagation jitter 8–32 ms.
    let budget = (now >= 2800 && now < 3200) || (now >= 6000 && now < 6200) ? 0 : 32.768
    while (fifo.length && budget > 1e-8) {
      const p = fifo[0],
        d = Math.min(budget, p.left)
      p.left -= d
      buffered -= d
      budget -= d
      if (p.left < 1e-8) {
        fifo.shift()
        const age = now - p.t + (p.n < 0 ? 8 : 8 + ((p.n * 17) % 25))
        if (p.n < 0) endDelay = age
        else {
          arrivals.push(age)
          sent++
        }
      }
    }
    if (endDelay) break
  }
  const q = (a, p) => a.slice().sort((a, b) => a - b)[Math.floor((a.length - 1) * p)]
  return {
    arrived: sent,
    total: frames.length,
    p50AgeMs: q(arrivals, 0.5),
    p95AgeMs: q(arrivals, 0.95),
    peakBytes: Math.ceil(peak),
    endDelayMs: endDelay,
    admittedBytes: bytes,
  }
}
const rows = Object.fromEntries(['old', 'fallback', 'fresh'].map((mode) => [mode, run(mode)]))
assert.ok(rows.old.p95AgeMs > 1000 && rows.fresh.p95AgeMs < 200 && rows.fallback.p95AgeMs < 300)
assert.ok(rows.fresh.peakBytes < 1800 && rows.fresh.endDelayMs < 100 && rows.fresh.arrived > 210)
assert.ok(rows.fallback.peakBytes < 5000 && rows.fallback.endDelayMs < 200)
console.log(
  'Six moving cars, 25 Hz, shared 32 KiB/s FIFO + pauses (400/200ms), modeled; not public RTC:',
  JSON.stringify(rows),
)
