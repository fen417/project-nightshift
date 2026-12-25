import test from 'node:test'
import assert from 'node:assert/strict'
import { FrameTimes, SnapshotMeter } from '../src/multiplayer/diagnostics'
import { DriveStats, healthLines } from '../src/ui/driveStats'
import type { Link } from '../src/client'
import type { View } from '../src/rendering/view'

test('snapshot cadence uses actual accepted arrivals; unknown sequence cannot imply a lost packet', () => {
  const m = new SnapshotMeter()
  assert.deepEqual(m.read(99), {})
  m.accept(100, 1)
  assert.deepEqual(m.read(103), { ageMs: 3, intervalMs: undefined, skipped: undefined })
  m.accept(151, 2)
  m.accept(180, 4)
  m.accept(181, 5)
  assert.equal(m.read(200).skipped, 1)
  assert.equal(m.read(200).intervalMs, 27)
  m.accept(185)
  m.accept(225)
  assert.equal(m.read(225).skipped, undefined)
  m.accept(265, 108)
  assert.equal(m.read(265).skipped, undefined)
  m.accept(305, 109)
  assert.equal(m.read(305).skipped, 0)
  assert.equal(m.read(2600).intervalMs, undefined)
  m.reset()
  assert.deepEqual(m.read(2610), {})
})
test('a burst, stale/restarted sequence, or old render stall does not contaminate a new measurement window', () => {
  const m = new SnapshotMeter()
  for (let i = 0; i < 75; i++) m.accept(40 * i, i)
  assert.equal(m.read(2960).intervalMs, 40)
  m.accept(2990, 0)
  assert.equal(m.read(2990).skipped, undefined)
  m.accept(3020, 1)
  m.accept(3040, 4)
  assert.equal(m.read(3040).skipped, 2)
  m.accept(10000, 5)
  assert.equal(m.read(10001).intervalMs, undefined)
  m.accept(9990, 400)
  m.accept(10040, 6)
  assert.equal(m.read(10040).skipped, 2)
  const f = new FrameTimes()
  for (const at of [0, 16, 32, 48]) f.frame(at)
  assert.equal(f.p95(48), undefined)
  f.frame(150)
  assert.equal(f.p95(150), 102)
  for (let i = 0; i < 180; i++) f.frame(166 + 16 * i)
  assert.equal(f.p95(3040), 16)
})
test('health readout separates an application response, render cadence, host-local round trip and gaps', () => {
  const host = healthLines({
    role: 'host',
    lane: 'rtc-fresh',
    rttMs: 3,
    hostStepMs: 1.26,
    queueBytes: 3072,
    skipped: 0,
  })
  assert.match(host, /RTT локально/)
  assert.match(host, /Цикл хоста 1,3 мс/)
  assert.match(host, /3 КиБ/)
  assert.match(healthLines({ role: 'peer' }), /Пропуски № —/)
  const ws = healthLines({ role: 'server', rttMs: 1320, queueBytes: 22 })
  assert.match(ws, /1320 мс/)
  assert.match(ws, /22 Б/)
  assert.match(ws, /Цикл хоста —/)
  assert.doesNotMatch(ws, /потери/i)
})
test('detailed sampling is opt-in, sampled at HUD cadence, and reconnect clears stale figures', () => {
  let pulls = 0,
    scenePulls = 0,
    streamPulls = 0,
    on = false
  const line = { textContent: '' },
    panel = { hidden: true, textContent: '' }
  const hud = new DriveStats(line as HTMLElement, panel as HTMLElement)
  const link = {
    direct: true,
    localAuthority: false,
    rttMs: 87,
    reconnecting: false,
    measure: (v: boolean) => {
      on = v
    },
    diagnostics: () => {
      pulls++
      return { role: 'peer', lane: 'rtc-fresh', rttMs: 87, queueBytes: 32, skipped: 2 }
    },
  }
  const view = {
    engine: {
      getFps: () => 60,
      getRenderWidth: () => 1280,
      getRenderHeight: () => 720,
      _drawCalls: { current: 72 },
    },
    scene: { getActiveMeshCandidates: () => { scenePulls++; return { length: 129 } } },
    stream: { stats: () => { streamPulls++; return { resident: 42 } } },
  }
  const run = (t: number, show: boolean) =>
    hud.update(t, show, view as unknown as View, link as unknown as Link)
  for (let t = 0; t < 900; t += 16) run(t, false)
  assert.equal(on, false)
  assert.equal(pulls, 0)
  assert.equal(scenePulls, 0)
  assert.equal(streamPulls, 0)
  assert.equal(panel.hidden, true)
  assert.equal(line.textContent, 'RTT 87 мс')
  for (let t = 1000; t < 2000; t += 16) run(t, true)
  assert.ok(pulls >= 3 && pulls <= 4)
  assert.match(line.textContent, /Кадр P95 16 мс/)
  assert.match(line.textContent, /72 DC · Канд\. 129 · Дет\. 42/)
  assert.equal(scenePulls, pulls)
  assert.equal(streamPulls, pulls)
  assert.match(panel.textContent, /Пропуски № 2/)
  link.reconnecting = true
  run(2000, true)
  assert.equal(panel.hidden, true)
  assert.match(line.textContent, /НЕТ СВЯЗИ/)
  link.reconnecting = false
  run(2010, false)
  assert.equal(on, false)
  assert.equal(panel.hidden, true)
})
test('Link ignores parked heartbeats, reports real application RTT without changing the capped predictor, and resets on reconnect', async () => {
  const { default: R } = await import('#rapier')
  await R.init()
  const [{ Link }, { RaceHost }, { idle }] = await Promise.all([
    import('../src/client'),
    import('../shared/host'),
    import('../shared/physics'),
  ])
  let tick = 3000,
    send = true
  const client = new Link({ grid() {}, start() {}, finish() {}, disconnected() {} }, () => tick)
  const host = new RaceHost(0, (n) => {
    if (send) client.receive('room', 'first', n)
  })
  try {
    host.join('first', 0)
    host.setBots('first', 1)
    host.toggle('first')
    client.measure(true)
    for (let i = 0; i < 30; i++) {
      tick += 40
      host.advance(0.04)
    }
    assert.equal(client.diagnostics().skipped, undefined)
    assert.equal(client.diagnostics().intervalMs, undefined)
    host.loaded('first')
    for (let i = 0; i < 14; i++) {
      tick += 40
      send = i !== 4
      host.drive('first', { ...idle, seq: i + 1, sent: tick - 1325 })
      host.advance(0.04)
    }
    const d = client.diagnostics()
    assert.equal(d.skipped, 1)
    assert.equal(d.rttMs, 1325)
    assert.equal(client.ping, 1000)
    assert.equal(d.role, 'server')
    assert.ok(d.intervalMs !== undefined && d.intervalMs > 40 && d.intervalMs < 45)
    tick += 2100
    assert.equal(client.diagnostics().rttMs, undefined)
    client.recovering()
    assert.equal(client.diagnostics().skipped, undefined)
  } finally {
    client.leave()
    client.s?.dispose()
    host.dispose()
  }
})
