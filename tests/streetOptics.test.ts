import test from 'node:test'
import assert from 'node:assert/strict'
import { velocityAperture, velocityShutter, roadVibration } from '../src/rendering/streetOptics'
import { wallSegments, skylineMap } from '../src/rendering/skylineBake'
import { directions, probeLeft, probeSouth, probeSpan, bakeSurface } from '../src/rendering/surfaceBake'
import {
  namedGraphics,
  validRecipe,
  effectiveGraphics,
  selectGraphics,
  editGraphics,
} from '../src/graphicsProfile'

test('one nearby baked wall affects only the correct azimuth and elevation, not its opposite', () => {
  const n = 96,
    k = 42,
    step = probeSpan / n,
    x = probeLeft + (k + 0.5) * step,
    z = probeSouth + (k + 0.5) * step
  const pos = [x + 10, 0, z - 7, x + 10, 0, z + 7, x + 10, 12, z + 7, x + 10, 12, z - 7]
  const col = Array.from({ length: 4 }, () => [0.4, 0.32, 0.18, 96]).flat()
  const out: number[] = []
  wallSegments(pos, col, out)
  assert.equal(out.length, 6)
  const map = skylineMap(n, new Float32Array(out)),
    i = (k * n + k) * 4
  assert.deepEqual(Array.from(map.slice(i, i + 3)), [102, 82, 46])
  assert.ok(map[i + 3] > 110)
  assert.equal(map[i + (directions / 2) * n * n * 4 + 3], 0)
  assert.equal(bakeSurface({ size: 0, cells: 0, lamps: new Float32Array() }).skyline, undefined)
})

test('speed effects protect centre and idle; narrower cockpit field motion and bounded shake', () => {
  assert.equal(velocityShutter(0, 0), 0)
  assert.equal(velocityShutter(160, 1), 1)
  assert.ok(velocityAperture(85, 1, 5, true) < velocityAperture(85, 1, 5, false))
  assert.ok(velocityAperture(95, 1, 6, false) < 0.182)
  assert.equal(Math.abs(roadVibration(11, 21, 2, 0, true)), 0)
  for (let i = 0; i < 1000; i++) assert.ok(Math.abs(roadVibration(i, i * 0.6, 75, 1, true)) <= 0.003)
})
test('old saved recipes inherit named grade; heavy effects are independently bypassable', () => {
  const keys = [
    'fixtureLight',
    'coatProbes',
    'wetFinish',
    'surfacePbr',
    'lightHaze',
    'nightGrade',
    'speedFov',
    'speedBlur',
    'roadShake',
    'tyreSpray',
  ] as const
  for (const key of keys) {
    const base = namedGraphics(3)
    assert.equal(base[key], true)
    const changed = validRecipe({ ...base, [key]: false })
    for (const peer of keys) assert.equal(changed[peer], peer !== key)
  }
  assert.deepEqual(validRecipe({ base: 2, ao: false }), { ...namedGraphics(2), ao: false })
  for (const key of ['coatProbes', 'fixtureLight', 'wetFinish', 'lightHaze', 'speedBlur'] as const)
    assert.equal(namedGraphics(0)[key], false)
})

test('peripheral blur: Medium default, inexpensive colour-only path, explicit saved controls independent of camera and quality', () => {
  const q = [0, 1, 2, 3].map(namedGraphics)
  assert.deepEqual(
    q.map((g) => g.speedBlur),
    [false, true, true, true],
  )
  assert.deepEqual(
    q.map((g) => g.speedFov),
    [true, true, true, true],
  )
  assert.equal(q[1].ao || q[1].ssr, false)
  assert.equal(validRecipe({ base: 1 }).speedBlur, true)
  for (const flag of [false, true]) {
    const state = {
      quality: 1,
      customActive: true,
      customSaved: true,
      carShadows: true,
      contactShade: true,
      wetReflection: true,
      customRecipe: validRecipe({ base: 1, speedBlur: flag }),
    }
    assert.equal(effectiveGraphics(state).speedBlur, flag)
    selectGraphics(state, 1)
    assert.equal(effectiveGraphics(state).speedBlur, true)
    selectGraphics(state, 4)
    assert.equal(effectiveGraphics(state).speedBlur, flag)
    editGraphics(state, 'speedFov', false)
    assert.equal(effectiveGraphics(state).speedBlur, flag)
    assert.equal(validRecipe(JSON.parse(JSON.stringify(state.customRecipe))).speedBlur, flag)
  }
})
