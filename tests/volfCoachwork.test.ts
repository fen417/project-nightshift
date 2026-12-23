import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { decodeShell } from '../src/rendering/glb'
import { dimensions, stock } from '../shared/catalog'
import { trafficShell } from '../src/rendering/trafficShell'
import pset from '../shared/bodyProfiles.json'

// VW self-study 338 p.6: approximate front silhouette, calibrated with the
// 1,759 mm body width / 1,580 mm height. These are image ranges, not OEM glass dimensions.
test('Volf: inboard indicators, separate tall hatch rings and the narrower Golf Plus daylight opening', async () => {
  const b = await readFile(new URL('../assets/models/volf.glb', import.meta.url))
  const glb = await decodeShell(Uint8Array.from(b).buffer, 'volf'),
    p = pset.volf
  const t = glb.find((g) => g.name === 'tint')!,
    mid = t.positions
  const centre: number[] = []
  for (let i = 0; i < mid.length; i += 3)
    if (Math.abs(mid[i]) < 0.002 && mid[i + 2] >= p.crown - 0.001) centre.push(mid[i + 1])
  const low = Math.min(...centre),
    high = Math.max(...centre)
  assert.ok(high - low > 0.374 && high - low < 0.419, 'daylight height: ' + (high - low))
  const widthAt = (h: number) => {
    const xx: number[] = []
    for (let i = 0; i < t.indices.length; i += 3) {
      const ids = [0, 1, 2].map((k) => t.indices[i + k] * 3)
      if (ids.some((n) => Math.abs(t.normals[n]) > 0.65 || mid[n + 2] < p.crown - 0.015)) continue
      for (let k = 0; k < 3; k++) {
        const a = ids[k],
          b = ids[(k + 1) % 3],
          ay = mid[a + 1],
          by = mid[b + 1]
        if (ay < h === by < h || Math.abs(by - ay) < 1e-7) continue
        xx.push(mid[a] + ((mid[b] - mid[a]) * (h - ay)) / (by - ay))
      }
    }
    assert.ok(xx.length > 15)
    return (Math.max(...xx) - Math.min(...xx)) * dimensions.volf[0]
  }
  const half = widthAt((high + low) / 2),
    top = widthAt(low + (high - low) * 0.87)
  assert.ok(half > 1.22 && half < 1.3, 'mid span: ' + half)
  assert.ok(top > 1.1 && top < half - 0.05, 'upper taper: ' + top)
  for (const [name, x, y, z] of [
    ['turnL', 0.553, 0.65, 1],
    ['turnR', 0.553, 0.65, 1],
    ['reverse', 0.524, 0.93, -1],
  ] as const) {
    const pos = glb.find((g) => g.name === name)!.positions
    const pts: number[][] = []
    for (let i = 0; i < pos.length; i += 3) if (pos[i + 2] * z > 1.7) pts.push([Math.abs(pos[i]), pos[i + 1]])
    assert.ok(pts.length > 10)
    assert.ok(
      pts.every(([xx, yy]) => Math.abs(xx - x) < 0.05 && Math.abs(yy - y) < 0.07),
      name + ' position',
    )
  }
  const fall = trafficShell(stock(8)).glass.pos,
    fy: number[] = []
  for (let i = 0; i < fall.length; i += 3)
    if (Math.abs(fall[i]) < 0.002 && fall[i + 2] >= p.crown - 0.001) fy.push(fall[i + 1])
  assert.ok(
    Math.abs(Math.min(...fy) - low) < 0.001 && Math.abs(Math.max(...fy) - high) < 0.001,
    'fallback edge',
  )
})
