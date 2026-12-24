import test from 'node:test'
import assert from 'node:assert/strict'
import { headlightSegment, headlightHaze } from '../src/rendering/headlightHaze'
import { asphalt, city } from '../src/rendering/shaders'
import { namedGraphics, liteStreet } from '../src/graphicsProfile'

test('lamp volume is longitudinally limited and clipped to visible opaque receivers', () => {
  const span = headlightSegment([0, -.15, -4], [0, 0, 1], 45, .69, 0)!
  assert.ok(span[0] > 4 && span[0] < 5)
  assert.equal(span[1], 36)
  assert.equal(headlightSegment([0, -.15, -4], [0, 0, 1], 4, .69, 0), null)
  const obstructed = headlightSegment([0, -.15, -4], [0, 0, 1], 12, .69, 0)!
  assert.equal(obstructed[1], 12)
  assert.equal(headlightSegment([0, -.15, -4], [0, 0, -1], 45, .69, 0), null)
  assert.equal(headlightSegment([18, -.15, -4], [0, 0, 1], 45, .69, 0), null)
  assert.equal(headlightSegment([0, 5, -4], [0, 0, 1], 45, .69, 0), null)
})
test('passing peer light has a short stable crossing interval, absent source contributes nothing', () => {
  const span = headlightSegment([-9, -.1, 9], [1, 0, 0], 20, .69, 0)!
  assert.ok(span[0] > 5 && span[1] < 13)
  assert.equal(headlightSegment([-9, -.1, 9], [1, 0, 0], 4, .69, 0), null)
  assert.equal(headlightSegment([-9, -.1, 9], [1, 0, 0], 20, 0, 0), null)
  for (const dz of [-.000001, 0, .000001]) {
    const hit = headlightSegment([-9, -.1, 9], [1, 0, dz], 20, .69, 0)!
    assert.ok(hit.every(Number.isFinite))
  }
})
test('only the enabled existing advanced optics paths use additional scattering', () => {
  assert.equal(namedGraphics(0).lightHaze, false)
  assert.equal(namedGraphics(1).lightHaze, false)
  assert.equal(liteStreet(namedGraphics(0)), true)
  assert.ok(headlightHaze.includes('#ifdef LITE_STREET\n  return vec3(0.);'))
  assert.ok(headlightHaze.includes('if(airTier>2.5)scattered+=beamScatter(beamPeerB'))
  assert.ok(asphalt.includes('airBeams(-toward,d)'))
  assert.ok(city.includes('airBeams(viewRay,d)'))
})
