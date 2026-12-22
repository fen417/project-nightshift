import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, restoreSettings } from '../src/settings'
import {
  namedGraphics,
  validRecipe,
  editGraphics,
  selectGraphics,
  effectiveGraphics,
} from '../src/graphicsProfile'
import { displayScale } from '../src/rendering/renderBudget'
test('preset recipes keep named Low and four original variants; custom is independent and retained', () => {
  const s = structuredClone(defaults)
  for (const n of [0, 1, 2, 3]) {
    selectGraphics(s, n)
    assert.deepEqual(effectiveGraphics(s), namedGraphics(n))
  }
  selectGraphics(s, 0)
  editGraphics(s, 'ssr', true)
  editGraphics(s, 'traffic', 3)
  editGraphics(s, 'shadow', 2)
  assert.equal(s.customActive, true)
  assert.equal(effectiveGraphics(s).asphalt, 0)
  selectGraphics(s, 3)
  assert.equal(effectiveGraphics(s).asphalt, 3)
  selectGraphics(s, 4)
  assert.equal(effectiveGraphics(s).asphalt, 0)
  assert.equal(effectiveGraphics(s).traffic, 3)
  assert.equal(effectiveGraphics(s).ssr, true)
  assert.deepEqual(restoreSettings(JSON.parse(JSON.stringify(s))), s)
})
test('legacy optical overrides survive migration; malformed recipe and resolution get safe defaults', () => {
  const old = { ...defaults, quality: 3, wetReflection: false, carShadows: false }
  const s = restoreSettings(old)
  assert.equal(s.customActive, true)
  assert.equal(effectiveGraphics(s).ssr, false)
  assert.equal(effectiveGraphics(s).ao, true)
  assert.equal(effectiveGraphics(s).shadow, 0)
  assert.deepEqual(
    validRecipe({ base: 1, particles: 5, ssr: 'no', traffic: -1, shadow: 3 }),
    namedGraphics(1),
  )
  const bad = restoreSettings({ ...defaults, resolution: 99, renderPercent: 5 })
  assert.equal(bad.resolution, 0)
  assert.equal(bad.renderPercent, 100)
})
test('fixed, native and percentage preserve aspect independent of CSS, DPR and grade; automatic keeps Low cap', () => {
  const dims = (mode: number, pct: number, grade: number, w: number, h: number, dpr: number, max = 16384) => {
    const scale = displayScale(mode, pct, grade, w, h, dpr, max)
    return [Math.round(w / scale), Math.round(h / scale)]
  }
  assert.deepEqual(dims(0, 100, 0, 1920, 1080, 2), [1280, 720])
  assert.deepEqual(dims(1, 100, 0, 960, 540, 2), [1920, 1080])
  assert.deepEqual(dims(8, 75, 3, 960, 540, 2), [1440, 810])
  assert.deepEqual(dims(3, 100, 3, 2560, 1080, 1), [1707, 720])
  assert.deepEqual(dims(5, 100, 0, 600, 1000, 1), [1080, 1800])
  assert.deepEqual(dims(7, 100, 0, 1920, 1080, 1), [3840, 2160])
  assert.ok(Math.max(...dims(7, 100, 3, 5120, 1440, 1, 2048)) <= 2048)
})
