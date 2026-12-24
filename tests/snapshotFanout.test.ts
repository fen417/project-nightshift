import test from 'node:test'
import assert from 'node:assert/strict'
import { shareSnapshotEncoding } from '../shared/snapshotEncoder'
test('per-room fan-out preserves every frame; a lagging lane can write an older snapshot', () => {
  let calls = 0
  const encode = shareSnapshotEncoding((s: { seq: number }) => {
    calls++
    return new Uint8Array([s.seq])
  })
  const a = { seq: 27 },
    b = { seq: 28 },
    duplicateSequence = { seq: 27 }
  const aa = encode(a)
  assert.equal(encode(a), aa)
  assert.deepEqual(encode(b), new Uint8Array([28]))
  assert.equal(encode(a), aa)
  assert.notEqual(encode(duplicateSequence), aa)
  assert.equal(calls, 3)
})
