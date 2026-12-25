import test from 'node:test'
import assert from 'node:assert/strict'
import { defaults, restoreSettings } from '../src/settings'
import {
  namedGraphics,
  validRecipe,
  editGraphics,
  selectGraphics,
  effectiveGraphics,
  liteStreet,
  liteVehicle,
} from '../src/graphicsProfile'
import { displayScale, LowFrameClock, adaptScale, surfaceWarmupMs } from '../src/rendering/renderBudget'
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

test('Low shader specialization preserves every independently enabled custom feature', () => {
  const low = namedGraphics(0)
  assert.equal(liteStreet(low), true)
  assert.equal(liteVehicle(low), true)
  for (const n of [1, 2, 3]) {
    assert.equal(liteStreet(namedGraphics(n)), false)
    assert.equal(liteVehicle(namedGraphics(n)), false)
  }
  for (const k of ['asphalt', 'environment', 'particles', 'mirrors', 'shadow'] as const) {
    assert.equal(liteStreet({ ...low, [k]: 1 }), false, k)
    assert.equal(liteVehicle({ ...low, [k]: 1 }), false, k)
  }
  for (const k of ['ao', 'ssr', 'fixtureLight', 'surfacePbr', 'wetFinish', 'coatProbes', 'lightHaze', 'districtPracticals'] as const) {
    assert.equal(liteStreet({ ...low, [k]: true }), false, k)
    assert.equal(liteVehicle({ ...low, [k]: true }), false, k)
  }
  for (const enabled of [{ traffic: 1 }, { coachworkFilm: true }, { mechanicalFx: true }]) {
    assert.equal(liteStreet({ ...low, ...enabled }), true)
    assert.equal(liteVehicle({ ...low, ...enabled }), false)
  }
})

test('automatic Low adapts to actual slow desktop frames instead of the capped physics clock', () => {
  const clock = new LowFrameClock()
  assert.equal(clock.sample(0, .12, true), undefined)
  assert.equal(clock.sample(420, .12, true), undefined)
  assert.equal(clock.sample(840, .12, true), undefined)
  const mean = clock.sample(1260, .12, true)!
  assert.ok(mean > 170, String(mean))
  assert.equal(adaptScale(0, 1, 1, mean), 1.21)
  assert.equal(adaptScale(0, 1, 1.21, mean), 1.39)
  // Baseline used ~17 rendered physics frames for each 2 s check.
  assert.equal(clock.sample(2000, .12, false), undefined)
  assert.equal(clock.sample(11000, .12, true), undefined)
  assert.equal(clock.sample(11016, .016, true), undefined)
  assert.equal(clock.sample(25000, .016, true), undefined)
  assert.equal(clock.sample(25016, .016, true), undefined)
  clock.reset()
  assert.equal(clock.sample(50000, .12, true), undefined)
})

test('cold street shader warmup is bounded and grows only for advanced street optics', () => {
  const presets = [0, 1, 2, 3].map(namedGraphics)
  assert.deepEqual(presets.map(g => surfaceWarmupMs(g, false)), [4000, 4000, 24000, 24000])
  assert.deepEqual(presets.map(g => surfaceWarmupMs(g, true)), [4000, 4000, 4000, 4000])
  const low = presets[0]
  assert.equal(surfaceWarmupMs({...low}, false), 4000)
  for (const g of [{...low, asphalt: 2}, {...low, environment: 3}, {...low, lightHaze: true}])
    assert.equal(surfaceWarmupMs(g, false), 24000)
})

test('startup scale samples ignore warmup/countdown/first driving seconds, then adapt in a stable window', async () => {
  const { AdaptiveScaleClock } = await import('../src/rendering/renderBudget')
  for (const quality of [0, 1, 2, 3]) {
    const c = new AdaptiveScaleClock(), base = 1
    let scale = base, wall=0, clock=400 // previous garage or previous race must not leak
    const next = (stable:boolean, dt=.12, visible=true,enabled=true) => {
      clock+=dt;wall+=400
      scale=c.sample({quality,base,current:scale,clock,dt,wall,visible,enabled,stable})
      return scale
    }
    for(let i=0;i<40;i++)assert.equal(next(false),1,'countdown and first seconds')
    for(let i=0;i<20;i++)next(true)
    assert.ok(scale>1,'automatic scale becomes responsive once race is stable')
    const held=scale
    for(let i=0;i<8;i++)assert.equal(next(true,0,true,false),held,'fixed and warmup frames keep target')
    assert.equal(next(true,.016,false),held,'hidden/focus reset')
    assert.equal(next(true,.016,true),held,'first visible frame cannot resize')
  }
})

test('hardware anti-aliasing is independent of depth effects and bloom; old effective AA survives', () => {
  for (const base of [0, 1, 2, 3]) {
    assert.equal(namedGraphics(base).msaa, 0)
    const { msaa: _, ...legacy } = namedGraphics(base)
    assert.equal(validRecipe({ ...legacy, ao: false, ssr: false }).msaa, Math.max(0, base - 1))
    assert.equal(validRecipe({ ...legacy, ao: true, ssr: false }).msaa, 0)
    const s = structuredClone(defaults)
    selectGraphics(s, base)
    editGraphics(s, 'ao', false)
    editGraphics(s, 'ssr', false)
    editGraphics(s, 'bloom', false)
    assert.equal(effectiveGraphics(s).msaa, 0, 'effect toggles must not enable MSAA')
    for (const v of [1, 2]) {
      editGraphics(s, 'msaa', v)
      editGraphics(s, 'ao', true)
      editGraphics(s, 'ssr', true)
      editGraphics(s, 'bloom', true)
      assert.equal(effectiveGraphics(s).msaa, v, 'requested AA survives temporarily required depth')
      assert.equal(effectiveGraphics(restoreSettings(JSON.parse(JSON.stringify(s)))).msaa, v)
    }
    assert.equal(validRecipe({ ...legacy, msaa: -1 }).msaa, 0)
    assert.equal(validRecipe({ ...legacy, msaa: 3 }).msaa, 0)
  }
  assert.equal(restoreSettings({ ...defaults, quality: 2, contactShade: false, wetReflection: false }).customRecipe.msaa, 1)
  assert.equal(restoreSettings({ ...defaults, quality: 3, contactShade: false, wetReflection: false }).customRecipe.msaa, 2)
})

test('explicit geometry samples respect depth, photo, format support and memory budget', async () => {
  const { requestedSceneSamples } = await import('../src/rendering/lensBudget')
  const common = [4, 2, 1], hd = 1920 * 1080
  assert.equal(requestedSceneSamples(0, false, false, hd, common), 1)
  assert.equal(requestedSceneSamples(1, false, false, hd, common), 2)
  assert.equal(requestedSceneSamples(2, false, false, hd, common), 4)
  assert.equal(requestedSceneSamples(2, true, false, hd, common), 1)
  assert.equal(requestedSceneSamples(2, false, true, hd, common), 1)
  assert.equal(requestedSceneSamples(2, false, false, hd, [2]), 2)
  assert.equal(requestedSceneSamples(1, false, false, hd, [4]), 1)
  assert.equal(requestedSceneSamples(2, false, false, 3840*2160, common), 1)
  assert.equal(requestedSceneSamples(2, false, false, 2560*1440, common), 2)
})
