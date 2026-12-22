import test from 'node:test'
import assert from 'node:assert/strict'
import { stat } from 'node:fs/promises'
import { contactSound } from '../src/audio/brakes'
import { rainLevels } from '../src/audio/rain'
import { joinLoop, recordings } from '../src/audio/recordings'
import { tracks, trackLevel } from '../src/audio/playlist'
import { restoreSettings, defaults } from '../src/settings'

test('the disc, tyre and ABS layers stay quiet when stopped and respect the reverse gear', () => {
  const c = { speed: 0, lateral: 0, gear: 1, braking: true, abs: true, slip: 1 }
  const stopped = contactSound(c, 0, 1, false, 0)
  assert.equal(stopped.drag + stopped.scrub + stopped.squeal, 0)
  assert.equal(stopped.abs, false)
  Object.assign(c, { speed: 19, slip: 0.093 })
  const normal = contactSound(c, 0, 0.4, false, 0)
  assert.equal(normal.drag, 0.4)
  assert.equal(normal.squeal, 0)
  assert(normal.abs)
  Object.assign(c, { speed: -13, gear: -1, abs: false, slip: 0 })
  assert.equal(contactSound(c, 0, 1, false, 0).drag, 0)
  assert.equal(contactSound(c, 1, 0, false, 0).drag, 1)
  Object.assign(c, { speed: 18, gear: 1, slip: 0.86 })
  const locked = contactSound(c, 0, 0, true, 0)
  assert(locked.drag > 0 && locked.squeal > 0.75)
  assert(contactSound(c, 0, 0, true, 1).squeal < locked.squeal * 0.35)
})

test('wet pavement keeps spraying under cover and cabin changes the balance of falling rain and roof', () => {
  const under = rainLevels(0, 0.74, 21, 0, false)
  assert.equal(under.falling + under.tapping, 0)
  assert(under.spray > 0)
  assert(rainLevels(0, 0.74, -21, 0.5, false).spray > under.spray)
  const open = rainLevels(1, 1, 0, 0, false),
    roof = rainLevels(1, 1, 0, 0, true)
  assert.equal(open.spray + roof.spray, 0)
  assert(open.falling > roof.falling && roof.tapping > open.tapping)
  assert.equal(rainLevels(0, 0, 37, 0, false).spray, 0)
})

test('loop wrap follows the original adjacent sample and excludes padded ends', () => {
  const samples = Float32Array.from({ length: 512 }, (_, i) => Math.sin(i * 0.017))
  const before = samples.slice()
  const { start, end } = joinLoop(samples, 11, 94)
  assert.equal(samples[end - 94], before[end - 94])
  assert.equal(samples[end - 1], before[start - 1])
  assert.equal(samples[start], before[start])
  assert(samples.every(Number.isFinite))
  assert.throws(() => joinLoop(samples, 0, 256), RangeError)
})

test('music streams and roadside recordings exist, with matched integrated levels and no duplicate URLs', async () => {
  const files = [...Object.values(recordings), ...tracks.map((t) => t.url)]
  assert.equal(Object.keys(recordings).length, 6)
  assert.equal(tracks.length, 8)
  assert.equal(new Set(files).size, files.length)
  assert.equal(new Set(tracks.map((t) => t.title)).size, tracks.length)
  for (const url of files) assert((await stat(new URL(url))).size > 32000, url)
  for (const track of tracks)
    assert(Math.abs(track.lufs + 20 * Math.log10(trackLevel(track.lufs)) + 12.7) < 1e-6)
})

test('an old profile using N keeps its steering and saved music level', () => {
  const legacy = structuredClone(defaults)
  legacy.music = 0.21
  legacy.keys.right = 'KeyN'
  Reflect.deleteProperty(legacy.keys, 'track')
  const config = restoreSettings(legacy)
  assert.equal(config.music, 0.21)
  assert.equal(config.keys.right, 'KeyN')
  assert.notEqual(config.keys.track, 'KeyN')
  assert.equal(config.districtMusic, false)
})
