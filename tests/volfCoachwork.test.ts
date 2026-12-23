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

test('the complete Volf canopy tapers at the same physical heights in the GLB and the traffic meshes', async () => {
  const file = await readFile(new URL('../assets/models/volf.glb', import.meta.url))
  const asset = await decodeShell(Uint8Array.from(file).buffer, 'volf')
  const medium = trafficShell(stock(8))
  const far = trafficShell(stock(8), true)
  const high = asset.filter((g) => !g.name.includes('__')).map((g) => ({ pos: g.positions, idx: g.indices }))
  // Slice triangles, not the values of parameters or the bounds of a roof group.
  // These heights are above the mirrors. All visible stock panels are eligible.
  const width = (parts: { pos: ArrayLike<number>; idx: ArrayLike<number> }[], y: number) => {
    let half = 0
    for (const { pos: p, idx } of parts)
      for (let i = 0; i < idx.length; i += 3)
        for (let k = 0; k < 3; k++) {
          const a = idx[i + k] * 3, b = idx[i + ((k + 1) % 3)] * 3
          if ((p[a + 1] < y) === (p[b + 1] < y)) continue
          const t = (y - p[a + 1]) / (p[b + 1] - p[a + 1])
          half = Math.max(half, Math.abs(p[a] + t * (p[b] - p[a])))
        }
    return half * 2 * dimensions.volf[0]
  }
  // VW SSP 338, p.6: front drawing scaled uniformly to body width, with
  // the rear diagram as an independent check. Allow for the illustration's
  // line thickness; these are envelope bands, not production measurements.
  for (const [y, lo, hi] of [[1.30, 1.32, 1.41], [1.4, 1.22, 1.31], [1.5, 1.14, 1.21]]) {
    const actual = width(high, y)
    assert.ok(actual >= lo && actual <= hi, 'stock canopy at ' + y + 'm = ' + actual)
    assert.ok(Math.abs(width([medium.body, medium.glass], y) - actual) < 0.025, 'medium outline at ' + y)
    assert.ok(Math.abs(width([far.body], y) - actual) < 0.04, 'distant outline at ' + y)
  }
})
