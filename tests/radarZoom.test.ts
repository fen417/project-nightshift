import { test } from 'node:test'
import assert from 'node:assert/strict'
import { RadarZoom, dashRadarRange, hudRadarRange, radarRange } from '../src/ui/radarZoom'

test('radar preserves walking detail and previews at least eight seconds ahead at 200 km/h', () => {
  const forward = [0, 60, 120, 200, 300].map((kmh) => radarRange(kmh / 3.6) * 0.65)
  assert.equal(forward[0], hudRadarRange * 0.65)
  assert.ok(forward.every((n, i) => i === 0 || n > forward[i - 1]))
  assert.ok(forward[3] / (200 / 3.6) >= 8)
  assert.ok(forward[4] / (300 / 3.6) >= 8)
  assert.equal(radarRange(3), hudRadarRange)
  assert.equal(radarRange(-10), hudRadarRange)
  assert.equal(radarRange(Infinity), hudRadarRange)
  assert.equal(radarRange(1000), hudRadarRange + 850)
  assert.equal(radarRange(0, dashRadarRange), dashRadarRange)
})

test('radar smoothly opens to high-speed view and remains wide while braking', () => {
  const z = new RadarZoom()
  assert.equal(z.update(0, 0), hudRadarRange)
  const target = radarRange(200 / 3.6)
  let last = hudRadarRange
  for (let i = 1; i <= 20; i++) {
    const n = z.update(200 / 3.6, i / 20)
    assert.ok(n >= last && n <= target)
    if (i === 1) assert.ok(n < target)
    last = n
  }
  assert.ok(last > target * 0.94)
  const wide = last
  for (let i = 21; i <= 40; i++) {
    const n = z.update(0, i / 20)
    assert.ok(n <= last && n > hudRadarRange)
    last = n
  }
  assert.ok(last - hudRadarRange > (wide - hudRadarRange) * 0.4)
  for (let i = 41; i <= 200; i++) last = z.update(0, i / 20)
  assert.equal(last, hudRadarRange)
  assert.equal(z.update(300 / 3.6, 0.1), radarRange(300 / 3.6))
})

test('alternating speed jitter cannot make the radar visibly snap in or out', () => {
  const z = new RadarZoom()
  const speed = 200 / 3.6
  let prev = z.update(speed, 0)
  let max = 0,
    min = Infinity
  for (let i = 1; i <= 200; i++) {
    const n = z.update(speed + (i % 2 ? 1.5 : -1.5), i / 40)
    assert.ok(Math.abs(n - prev) < 2)
    prev = n
    if (i > 80) {
      max = Math.max(max, n)
      min = Math.min(min, n)
    }
  }
  assert.ok(max - min < 2)
})
