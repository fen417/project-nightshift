// A/B on exactly the same snapshots and payloads (does not measure FPS or network latency).
import assert from 'node:assert/strict'
import { getMessageBytes, Protocol } from '@colyseus/core'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { packFrame } from '../shared/raceWire'
import { shareSnapshotEncoding } from '../shared/snapshotEncoder'
import type { Snapshot } from '../shared/network'
import { idle } from '../shared/physics'
await R.init()
const frames: Snapshot[] = []
const host = new RaceHost(
  0,
  (n) => {
    if (n.type === 'frame' && !n.body.loading) frames.push(n.body)
  },
  147,
)
try {
  for (let i = 0; i < 4; i++) assert.ok(host.join('human-' + i, i))
  assert.ok(host.setBots('human-0', 2))
  const ids = host.lobby.racers.map((d) => d.id)
  for (const id of ids.slice(0, 4)) host.toggle(id)
  for (const id of ids.slice(0, 4)) host.loaded(id)
  for (let i = 0; i < 475; i++) {
    for (const id of ids.slice(0, 4)) host.drive(id, { ...idle, gas: 1, seq: i, sent: 40 * i })
    host.advance(0.04)
  }
  for (const [lane, count, encode] of [
    ['Colyseus', 4, (f: Snapshot) => getMessageBytes.raw(Protocol.ROOM_DATA, 'frame', f)],
    ['WebRTC fresh', 3, (f: Snapshot) => packFrame(f, ids)!],
  ] as const) {
    let calls = 0,
      sum = 0
    const run = (share: boolean) => {
      const enc = (f: Snapshot) => {
        calls++
        return encode(f)
      }
      const save = share ? shareSnapshotEncoding(enc) : enc
      // New map for every pass, so bytes from the previous pass cannot be reused.
      const t = performance.now()
      for (const frame of frames) for (let j = 0; j < count; j++) sum += save(frame).byteLength
      return performance.now() - t
    }
    for (const frame of frames) {
      const enc = shareSnapshotEncoding(encode)
      const first = enc(frame)
      for (let i = 0; i < count; i++) assert.deepEqual(enc(frame), encode(frame))
      assert.equal(enc(frame), first)
    }
    run(false)
    run(true)
    const before: number[] = [],
      after: number[] = []
    for (const candidate of [false, true, true, false, true, false, false, true, false, true, true, false]) {
      calls = 0
      sum = 0
      ;(candidate ? after : before).push(run(candidate))
      assert.equal(calls, frames.length * (candidate ? 1 : count))
      if (!sum) throw Error('No payloads')
    }
    const mid = (xs: number[]) => {
      const a = [...xs].sort((x, y) => x - y)
      return (a[2] + a[3]) / 2
    }
    console.log(
      JSON.stringify({
        lane,
        frames: frames.length,
        recipients: count,
        beforeEncodes: count * frames.length,
        afterEncodes: frames.length,
        beforeMedianMs: mid(before),
        afterMedianMs: mid(after),
        before,
        after,
        equalPayloads: true,
      }),
    )
  }
} finally {
  host.dispose()
}
