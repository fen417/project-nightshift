import test from 'node:test'
import assert from 'node:assert/strict'
import { readdir, readFile, open, stat } from 'node:fs/promises'

const music = new URL('../assets/music/', import.meta.url)
const names = [
  'after-dark',
  'break-the-law',
  'full-throttle',
  'redline-fever',
  'neon-rebellion',
  'outrun-the-night',
  'static-overdrive',
  'noise-complaint',
  'nocturnal-air',
  'tuner-culture',
  'heat-contact',
  'heat-chase',
  'heat-intercept',
  'heat-maximum',
  'heat-search',
  'heat-finish',
]
test('all sixteen runtime tracks use Ogg/Opus stereo; archival MP3s stay unreferenced', async () => {
  const dir = await readdir(music)
  assert.deepEqual(dir.filter((n) => n.endsWith('.ogg')).sort(), names.map((n) => n + '.ogg').sort())
  const source = await Promise.all(
    ['playlist', 'pursuitMusic', 'menuMusic'].map((k) =>
      readFile(new URL('../src/audio/' + k + '.ts', import.meta.url), 'utf8'),
    ),
  )
  const active = source.join('\n')
  assert.doesNotMatch(active, /assets\/music\/[^'"]*\.mp3/)
  const imports = Array.from(active.matchAll(/assets\/music\/([a-z-]+)\.ogg/g), (m) => m[1]).sort()
  assert.deepEqual(imports, names.slice().sort())
  let old = 0,
    next = 0
  for (const n of names) {
    const original = new URL(n + '.mp3', music),
      encoded = new URL(n + '.ogg', music)
    old += (await stat(original)).size
    next += (await stat(encoded)).size
    const f = await open(encoded, 'r')
    try {
      const h = Buffer.alloc(128)
      await f.read(h, 0, h.length, 0)
      assert.equal(h.toString('ascii', 0, 4), 'OggS', n)
      const o = h.indexOf('OpusHead')
      assert.ok(o >= 0, n)
      assert.equal(h[o + 8], 1, n + ' Opus version')
      assert.equal(h[o + 9], 2, n + ' stereo channel count')
    } finally {
      await f.close()
    }
  }
  assert.ok(next < old, names.length + ' tracks must reduce total media bytes')
})
