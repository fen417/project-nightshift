import assert from 'node:assert/strict'
import test from 'node:test'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { packFrame, unpackFrame } from '../shared/raceWire'
import { LatestSend, FramePriority } from '../shared/freshWire'
import { IntentClock } from '../shared/inputsWire'
import { idle } from '../shared/physics'
import { networkVersion, courseVersion, type Snapshot } from '../shared/network'
import { validFrame } from '../src/multiplayer/validation'
import { RacePipe } from '../src/multiplayer/racePipe'
import type { DataConnection } from 'peerjs'
await R.init()
function session(n = 2) {
  let frame!: Snapshot
  const h = new RaceHost(
    0,
    (m) => {
      if (m.type === 'frame') frame = m.body
    },
    231,
  )
  h.join('self', 7)
  h.join('remote', 8)
  h.setBots('self', n - 2)
  h.toggle('self')
  h.toggle('remote')
  h.loaded('self')
  h.loaded('remote')
  h.game!.countdown = 0
  return { h, frame: () => frame, ids: h.lobby.racers.map((d) => d.id) }
}
test('full precision independent snapshot codec: six moving seats, loss/reorder, bounded length, no clipping', () => {
  const { h, frame, ids } = session(6)
  try {
    for (let i = 0; i < 60; i++) {
      h.drive('self', { ...idle, gas: 1, steer: 0.45678, seq: i, sent: 12345678.912345 + i })
      h.advance(0.04)
    }
    const f = frame(),
      wire = packFrame(f, ids)!
    assert.equal(wire.byteLength, 1000 + 58*(f.traffic?.length ?? 0))
    assert.ok(wire.byteLength < JSON.stringify({ type: 'frame', body: f }).length * 0.5)
    assert.deepEqual(unpackFrame(wire, ids), f)
    assert.ok(validFrame(unpackFrame(wire, ids)!, ids, 20))
    assert.equal(unpackFrame(wire.slice(0, -1), ids), undefined)
    assert.equal(unpackFrame(wire, [...ids, 'bad']), undefined)
    assert.equal(packFrame(f, ids.slice().reverse()), undefined)
    const changed = structuredClone(f)
    changed.states[0].tow = 2 ** 32
    assert.equal(packFrame(changed, ids), undefined)
    const bad = wire.slice(0)
    new DataView(bad).setFloat64(28, NaN, true)
    assert.equal(validFrame(unpackFrame(bad, ids)!, ids, 20), false)
    assert.equal(networkVersion, 19)
    assert.equal(courseVersion, 2)
    console.log(
      'full six-seat measured wire bytes: JSON / F64',
      JSON.stringify({ type: 'frame', body: f }).length,
      wire.byteLength,
    )
  } finally {
    h.dispose()
  }
})
test('bounded backlog keeps one latest sample, ages it out, prioritizes first release/changed load/heartbeat', () => {
  let now = 0,
    bytes = 999
  const sent: number[] = []
  const q = new LatestSend<number>(
    () => bytes,
    (x) => sent.push(x),
    512,
    () => now,
    false,
  )
  for (let i = 0; i <= 500; i++) {
    q.offer(i)
    now += 10
  }
  bytes = 0
  q.flush()
  assert.deepEqual(sent, [500])
  bytes = 999
  q.offer(501)
  now += 161
  bytes = 0
  q.flush()
  assert.deepEqual(sent, [500])
  bytes = 999
  q.offer(502)
  q.clear()
  bytes = 0
  q.flush()
  assert.deepEqual(sent, [500])
  const p = new FramePriority()
  assert.deepEqual(
    [
      p.classify({ loading: true, loaded: 0, required: 2 }, 0),
      p.classify({ loading: true, loaded: 0, required: 2 }, 40),
      p.classify({ loading: true, loaded: 1, required: 2 }, 80),
      p.classify({ loading: true, loaded: 1, required: 2 }, 1080),
      p.classify({}, 1120),
      p.classify({}, 1160),
    ],
    ['control', 'skip', 'control', 'control', 'control', 'fresh'],
  )
  assert.equal(p.classify({states:[{done:true},{done:false}]},1200),'fresh')
  assert.equal(p.classify({states:[{done:true},{done:true}]},1240),'control')
})
test('missing turn release cannot accumulate a hold; reliable reset/shift survive newer input without replay or seat spoof', () => {
  const { h } = session(),
    intent = new IntentClock()
  const car = h.game!.cars[1],
    sent = (seq: number) => h.drive('remote', { ...idle, seq, sent: seq, steer: 1, turnEpoch: intent.epoch })
  try {
    intent.observe({ ...idle, steer: 1 })
    for (let i = 1; i <= 29; i++) {
      sent(i)
      h.advance(0.04)
    }
    assert.equal(car.turnSignal!.lit, 0)
    // Neutral packet was lost, and the local side returned before next send.
    intent.observe(idle)
    intent.observe({ ...idle, steer: 1 })
    sent(31)
    assert.equal(sent(30), false)
    h.advance(0.04)
    assert.equal(car.turnSignal!.lit, 0)
    for (let i = 32; i <= 60; i++) {
      sent(i)
      h.advance(0.04)
    }
    assert.equal(car.turnSignal!.lit, 1)
    const before = car.resetSerial
    assert.ok(h.pulse('remote', { seq: 40, sent: 40, reset: true, shift: 1 }))
    assert.equal(car.resetSerial, before + 1)
    assert.equal(h.pulse('remote', { seq: 40, sent: 40, reset: true }), false)
    assert.equal(h.pulse('ai-seat-1', { seq: 70, sent: 70, reset: true }), false)
    assert.equal(h.pulse('unknown', { seq: 70, sent: 70, reset: true }), false)
    assert.equal(h.pulse('remote', { seq: 70, sent: 70, shift: 2 }), false)
    assert.equal(sent(59), false) // old analog never adopted with a late pulse.
    const seen: number[] = [],
      s = h.game!,
      tick = s.tick.bind(s)
    s.tick = (d, inputs) => {
      seen.push(inputs?.[1].shift ?? 0)
      tick(d, inputs)
    }
    h.advance(0.04)
    assert.deepEqual(seen, [1, 0, 0, 0])
    assert.equal(intent.observe({ ...idle, shift: 1 }), 1)
    assert.equal(intent.observe({ ...idle, shift: 1 }), 0)
    intent.observe(idle)
    assert.equal(intent.observe({ ...idle, shift: 1 }), 1)
    h.coast('remote')
    assert.equal(h.pulse('remote', { seq: 55, sent: 55, reset: true }), false)
  } finally {
    h.dispose()
  }
})
test('negotiated stream waits for both, rejects control injection and falls back on unsupported/closed/failed channels', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { h, ids, frame } = session()
  try {
    h.advance(0.04)
    const f = frame()
    const ctrl: unknown[] = [],
      raw: (ArrayBuffer | string)[] = [],
      received: unknown[] = []
    class Lane {
      label = ''
      id = 10
      negotiated = true
      ordered = false
      maxRetransmits = 0
      readyState = 'connecting'
      bufferedAmount = 0
      binaryType = ''
      onopen?: () => void
      onmessage?: (e: { data: unknown }) => void
      onerror?: () => void
      onclose?: () => void
      close() {
        this.readyState = 'closed'
      }
      send(m: string | ArrayBuffer) {
        raw.push(m)
      }
    }
    let c!: Lane
    const fake = (settings = 'good') =>
      ({
        open: true,
        dataChannel: { id: 1, bufferedAmount: 0 },
        send: (v: unknown) => ctrl.push(v),
        peerConnection: {
          createDataChannel(label: string, opts: RTCDataChannelInit) {
            assert.equal(label, 'nightshift.fresh.v6')
            assert.deepEqual(opts, { id: 10, negotiated: true, ordered: false, maxRetransmits: 0 })
            if (settings === 'throw') throw Error('unsupported')
            c = new Lane()
            if (settings === 'wrong') c.maxRetransmits = 99
            return c
          },
        },
      }) as unknown as DataConnection
    const pipe = new RacePipe(fake(), true, (x) => received.push(x))
    pipe.start(ids)
    pipe.offer()
    assert.deepEqual(ctrl.pop(), { type: 'fresh-offer', body: 10 })
    pipe.send({ type: 'frame', body: f })
    pipe.send({ type: 'frame', body: f })
    assert.equal(ctrl.length, 2)
    ctrl.length = 0
    pipe.handshake({ type: 'fresh-ready' })
    assert.equal(pipe.fast, false)
    c.readyState = 'open'
    c.onopen!()
    assert.equal(pipe.fast, false)
    assert.equal(raw.pop(), '?')
    c.onmessage!({ data: '!' })
    assert.equal(pipe.fast, true)
    assert.deepEqual(ctrl.pop(), { type: 'fresh-go' })
    pipe.send({ type: 'frame', body: f })
    assert.deepEqual(unpackFrame(raw.pop(), ids), f)
    c.onmessage!({ data: JSON.stringify({ seq: 90, reset: true, gas: 1 }) })
    assert.deepEqual(received, [])
    c.onmessage!({ data: JSON.stringify({ ...idle, seq: 94, sent: 5 }) })
    assert.equal(received.length, 1)
    pipe.send({ type: 'end', body: [] })
    assert.deepEqual(ctrl.pop(), { type: 'end', body: [] })
    c.onclose!()
    assert.equal(pipe.fast, false)
    assert.deepEqual(ctrl.pop(), { type: 'fresh-off' })
    pipe.send({ type: 'frame', body: f })
    assert.deepEqual(ctrl.pop(), { type: 'frame', body: f })
    pipe.close()
    const silent = new RacePipe(fake(), true, () => {})
    silent.offer()
    silent.handshake({ type: 'fresh-ready' })
    c.readyState = 'open'
    c.onopen!()
    for (let i = 0; i < 4; i++) t.mock.timers.tick(500)
    assert.equal(silent.fast, false)
    assert.deepEqual(ctrl.pop(), { type: 'fresh-off' })
    assert.equal(c.readyState, 'closed')
    silent.close()
    raw.length = 0
    ctrl.length = 0
    for (const mode of ['wrong', 'throw']) {
      const p = new RacePipe(fake(mode), true, () => {})
      p.offer()
      assert.equal(p.fast, false)
      assert.deepEqual(ctrl.pop(), { type: 'fresh-off' })
      p.close()
    }
    const g = new RacePipe(fake(), false, () => {})
    g.handshake({ type: 'fresh-offer', body: 1 }) // cannot hijack the reliable control stream ID.
    assert.equal(g.fast, false)
    assert.deepEqual(ctrl.pop(), { type: 'fresh-off' })
    g.close()
    const guest = new RacePipe(fake(), false, () => {})
    guest.handshake({ type: 'fresh-offer', body: 10 })
    c.readyState = 'open'
    c.onopen!()
    assert.equal(guest.fast, false)
    assert.deepEqual(ctrl.pop(), { type: 'fresh-ready' })
    guest.handshake({ type: 'fresh-go' })
    const d = { ...idle, seq: 8, sent: 5, gas: 1, reset: true, shift: 1 as const }
    guest.drive(d)
    assert.deepEqual(ctrl.pop(), { type: 'pulse', body: { seq: 8, sent: 5, reset: true, shift: 1 } })
    const { shift, reset, ...axes } = d
    void shift
    void reset
    assert.deepEqual(JSON.parse(raw.pop() as string), axes)
    guest.drive({ ...idle, seq: 9, sent: 6 })
    assert.deepEqual(ctrl.pop(), { type: 'drive', body: { ...idle, seq: 9, sent: 6 } })
    guest.close()
  } finally {
    h.dispose()
  }
})
