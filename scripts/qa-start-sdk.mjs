// Real localhost Colyseus SDK/Link clients. No browser or renderer. The
// optional impairment is seeded application-level downlink snapshot delay and
// drops plus uplink axis delay, not IP packet loss or a public internet test.
import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

import { moduleFromCheckout, players, bots, event, lab, stats, until, output } from './start-lab.mjs'
const [{ Link }, { autopilot }] = await Promise.all([
  moduleFromCheckout('src/client.ts'),
  moduleFromCheckout('shared/race.ts'),
])
const lag = Number(process.env.NS_RTT || 0),
  jitter = Number(process.env.NS_JITTER || 0),
  loss = Number(process.env.NS_DROP || 0)
assert.ok(
  [lag, jitter, loss].every(Number.isFinite) &&
    lag >= 0 &&
    lag <= 500 &&
    jitter >= 0 &&
    jitter <= 200 &&
    loss >= 0 &&
    loss <= 0.1,
)
const srv = await lab(),
  seats = [],
  errors = [],
  tasks = new Set(),
  samples = new Map()
let closed = false
const check = (f) =>
  until(() => {
    assert.deepEqual(errors, [])
    return f()
  }, 120000)
function make(i) {
  let seed = 847 + i
  const rnd = () => (seed = (1664525 * seed + 1013904223) >>> 0) / 2 ** 32
  const later = (fn) => {
    const t = setTimeout(
      () => {
        tasks.delete(t)
        if (!closed) fn()
      },
      Math.max(0, lag / 2 + (rnd() - 0.5) * 2 * jitter),
    )
    tasks.add(t)
  }
  const s = { i, starts: 0, log: [], motion: [], drops: 0, link: null, received: 0, lastTime: null }
  s.link = new Link({
    grid: (code, g) => Object.assign(s, { code, g }),
    start: () => s.starts++,
    finish: (rows) => {
      s.rows = rows
    },
    disconnected: (why) => {
      if (!closed) errors.push(why || 'disconnected')
    },
  })
  s.link.measure(true)
  const correct = s.link.correct.bind(s.link)
  s.link.correct = (state, age) => {
    const player = s.link.s.player,
      x = player.x,
      z = player.z
    correct(state, age)
    if (s.link.latest.clock <= 15)
      s.motion.push([s.link.latest.clock, Math.hypot(player.x - x, player.z - z)])
  }
  const deliver = s.link.receive.bind(s.link)
  s.link.receive = (room, self, n) => {
    if (n.type !== 'frame' || n.body.loading) return deliver(room, self, n)
    const f = n.body
    if (loss && f.clock > 0 && rnd() < loss) {
      s.drops++
      return
    }
    const run = () => {
      const p = s.link.s?.player,
        before = p && [p.x, p.z]
      deliver(room, self, n)
      if (s.link.latest !== f || f.clock > 15) return
      const now = performance.now(),
        gap = s.lastTime === null ? null : now - s.lastTime
      s.lastTime = now
      s.received++
      if (f.seq % 25 === 0) {
        if (!samples.has(f.seq)) samples.set(f.seq, { f, seats: new Set() })
        const entry = samples.get(f.seq)
        assert.deepEqual(f, entry.f, 'same seq must decode identically across seats')
        entry.seats.add(i)
      }
      const d = s.link.diagnostics(),
        mine = f.states.find((x) => x.id === self)
      s.log.push({
        t: f.clock,
        speed: mine.speed,
        gap,
        rtt: d.rttMs,
        jitter: d.jitterMs,
        queue: d.queueBytes,
        skip: d.skipped,
        authoritativePoseDistance: p ? Math.hypot(p.x - mine.x, p.z - mine.z) : null,
        receiptSnap: p && before ? Math.hypot(p.x - before[0], p.z - before[1]) : null,
        impact: mine.impact,
      })
    }
    if (lag || jitter) later(run)
    else run()
  }
  return { s, later }
}
try {
  for (let i = 0; i < players; i++) {
    const { s, later } = make(i)
    seats.push(s)
    await s.link.connect({ server: srv.url, code: i ? seats[0].code : '', model: i, event })
    await check(() => s.g)
    if (lag || jitter) {
      const c = s.link.connection,
        drive = c.drive.bind(c)
      c.drive = (d) => later(() => drive(d))
    }
  }
  const a = seats[0]
  a.link.setBots(bots)
  await check(() =>
    seats.every(
      (s) => s.g.racers.length === players + bots && s.g.racers.filter((x) => x.bot).length === bots,
    ),
  )
  for (const s of seats) s.link.ready()
  await check(() => seats.every((s) => s.starts === 1))
  for (const s of seats.slice(0, -1)) s.link.loaded()
  await check(() =>
    seats.every((s) => s.link.latest?.required === players && s.link.latest.loaded === players - 1),
  )
  await sleep(200)
  assert.ok(seats.every((s) => s.link.loading && s.link.latest.clock === 0 && s.link.latest.countdown === 4))
  seats.at(-1).link.loaded()
  await check(() => seats.every((s) => !s.link.loading))
  for (const s of seats) {
    let last = performance.now(),
      acc = 0
    s.timer = setInterval(() => {
      if (s.rows) return
      const now = performance.now()
      acc += Math.min(0.12, (now - last) / 1000)
      last = now
      while (acc >= 0.01) {
        const session = s.link.s
        s.link.predict(autopilot(session.player, session.run, s.i, 1))
        acc -= 0.01
      }
    }, 10)
  }
  await check(() => seats.every((s) => s.link.latest?.clock >= 15))
  assert.ok(seats.every((s) => s.received > 50 && s.log.some((f) => f.speed > 1)))
  if (process.argv.includes('--finish')) {
    await check(() => seats.every((s) => s.rows))
    for (const s of seats) {
      assert.deepEqual(s.rows, seats[0].rows)
      assert.equal(s.rows.length, players + bots)
    }
  }
  await output(
    {
      mode: 'sdk/localhost, shared Node event loop, no render',
      players,
      bots,
      event,
      requestedExtraRtt: lag,
      jitter,
      loss,
      host: srv.report(),
      clients: seats.map((s) => ({
        seat: s.i,
        snapshots: s.received,
        simDrops: s.drops,
        gap: stats(s.log.map((x) => x.gap)),
        appRtt: stats(s.log.map((x) => x.rtt)),
        jitter: stats(s.log.map((x) => x.jitter)),
        queueBytes: stats(s.log.map((x) => x.queue)),
        skipped: s.log.at(-1)?.skip,
        receiptSnapM: stats(s.log.map((x) => x.receiptSnap)),
        poseDistanceM: stats(s.log.map((x) => x.authoritativePoseDistance)),
        continuousCorrectionM: stats(s.motion.map((x) => x[1])),
        maxImpact: Math.max(...s.log.map((x) => x.impact || 0)),
      })),
      equalPayloadsAcrossEverySeat: [...samples.values()].filter((v) => v.seats.size === players).length,
      podiumVerified: !!a.rows,
    },
    { host: srv.trace, clients: seats.map((s) => ({ snapshots: s.log, corrections: s.motion })) },
  )
} finally {
  closed = true
  for (const t of tasks) clearTimeout(t)
  for (const s of seats) {
    clearInterval(s.timer)
    s.link.leave()
    s.link.s?.dispose()
  }
  await srv.close()
}
