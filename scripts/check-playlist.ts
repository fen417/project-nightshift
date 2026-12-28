import assert from 'node:assert/strict'
import { tracks } from '../src/audio/playlist'
import { trackOrder, type TrackCycle } from '../src/audio/trackOrder'
import { defaults, restoreSettings } from '../src/settings'

const count = tracks.length
assert.equal(new Set(tracks.map((t) => t.url)).size, count)
assert.equal(defaults.shuffleTracks, true)
assert.equal(restoreSettings({ ...defaults, shuffleTracks: false }).shuffleTracks, false)

// Also exercise both extreme draws, switching modes and restoring the
// persisted remainder in the middle and on the last song of a cycle.
let seed = 6471
const sample = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
for (const n of [1, 2, count]) {
  for (const random of [() => 0, () => 1 - Number.EPSILON, sample]) {
    let last = -1
    let draw = trackOrder(n, undefined, random)
    const starts = new Set<number>()
    for (let cycle = 0; cycle < 1000; cycle++) {
      const seen = new Set<number>()
      for (let i = 0; i < n; i++) {
        const state = draw(cycle % 3 !== 2 || i % 2 === 0)
        if (n > 1) assert.notEqual(state.last, last)
        last = state.last
        assert.ok(last >= 0 && last < n && !seen.has(last))
        seen.add(last)
        assert.equal(state.remaining.length, n - i - 1)
        if (!i) starts.add(last)
        if (cycle % 2 || i === n - 1) draw = trackOrder(n, structuredClone(state), random)
      }
      assert.equal(seen.size, n)
    }
    // With two tracks, avoiding adjacent repeats forces strict alternation.
    if (random === sample) assert.equal(starts.size, n === 2 ? 1 : n)
  }
}
const ordered = trackOrder(count)
for (let i = 0; i < 3 * count; i++) assert.equal(ordered(false).last, i % count)
for (const remaining of [[1, 1], [-1], [0], [count], [2, 1], 'invalid']) {
  const saved = { count, last: 0, remaining } as TrackCycle
  assert.equal(trackOrder(count, saved)(false).last, 0)
}
console.log('Playlist cycles, mode changes, reloads and boundaries passed for', count, 'tracks')
