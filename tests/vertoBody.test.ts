import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dimensions, stock } from '../shared/catalog'
import { trafficShell } from '../src/rendering/trafficShell'
import { decodeShell } from '../src/rendering/glb'

test('Verto: cut quarter-light and wraparound clear lamps are present in the packed stock shell', async () => {
  const bytes = await readFile(new URL('../assets/models/verto.glb', import.meta.url))
  const groups = await decodeShell(Uint8Array.from(bytes).buffer, 'verto')
  type XYZ = [number, number, number]
  const points = (key: string, select: (p: XYZ, n: XYZ) => boolean) => {
    const g = groups.find((part) => part.name === key)!
    const out: XYZ[] = []
    for (let i = 0; i < g.positions.length; i += 3) {
      const p: XYZ = [g.positions[i], g.positions[i + 1], g.positions[i + 2]]
      if (select(p, [g.normals[i], g.normals[i + 1], g.normals[i + 2]])) out.push(p)
    }
    assert.ok(out.length, 'missing glass / reflector: ' + key)
    return out
  }
  for (const side of [-1, 1]) {
    // Exclude the tailgate and windscreen glass by their surface normals.
    // Unlike an opaque decal, a real aperture also leaves no glass beneath the D-pillar.
    const quarter = points(
      'tint',
      ([x, , z], [nx, , nz]) => x * side > 0.72 && z < -0.7 && Math.abs(nx) > 0.89 && Math.abs(nz) < 0.22,
    )
    const aft = (y0: number, y1: number) =>
      Math.min(...quarter.filter(([, y]) => y > y0 && y < y1).map(([, , z]) => z))
    const belt = aft(1.04, 1.15),
      head = aft(1.44, 1.51)
    assert.ok(belt > -1.4 && belt < -1.25 && head > -1.55 && head < belt - 0.08, 'rear aperture rake')
    // Clear flutes must continue aft onto the front wing, not terminate on the bumper face.
    points('opal', ([x, y, z]) => x * side > 0.89 && y > 0.75 && z > 1.64 && z < 1.78)
    points('metal', ([x, y, z]) => x * side > 0.5 && x * side < 0.555 && y < 0.64 && z > 2.0)
    // High transverse clear cell and a separately switchable turn bulb; stock mirror stays unlit.
    points('opal', ([x, y, z]) => x * side > 0.89 && y > 0.94 && z < -1.72)
    points(side < 0 ? 'turnL' : 'turnR', ([x, y, z]) => x * side > 0.74 && y > 0.94 && z < -1.72)
  }
})

test('Verto fits the production MPV windscreen envelope, rather than painting out a full-height pane', async () => {
  // Corolla Verso 12/2005, page 26, front elevation and the 2750 mm side baseline.
  // Absolute metres, independent of the generator's profiles and aperture fractions.
  const bytes = await readFile(new URL('../assets/models/verto.glb', import.meta.url))
  const model = await decodeShell(Uint8Array.from(bytes).buffer, 'verto')
  const [sx, sz] = dimensions.verto
  function centre(a: ArrayLike<number>) {
    const rows: [number, number][] = []
    for (let i = 0; i < a.length; i += 3)
      if (Math.abs(a[i]) < 0.002 && a[i + 2] > 0.29) rows.push([a[i + 1], a[i + 2] * sz])
    return rows.sort((a, b) => a[0] - b[0])
  }
  const pane = model.find((g) => g.name === 'tint')!,
    rows = centre(pane.positions)
  const [low, bottomZ] = rows[0],
    [high, topZ] = rows.at(-1)!
  assert.ok(low > 1.13 && low < 1.18 && high > 1.48 && high < 1.54)
  assert.ok(high - low > 0.34 && high - low < 0.395)
  assert.ok(bottomZ - 1.375 > -0.2 && bottomZ - 1.375 < -0.07)
  assert.ok(topZ > 0.3 && topZ < 0.42 && Math.hypot(high - low, bottomZ - topZ) < 1.0)
  let half = 0
  for (let i = 0; i < pane.positions.length; i += 3)
    if (
      pane.positions[i + 2] > 0.29 &&
      Math.abs(pane.normals[i]) < 0.72 &&
      Math.abs(pane.normals[i + 2]) > 0.18
    )
      half = Math.max(half, Math.abs(pane.positions[i]) * sx)
  assert.ok(half * 2 > 1.34 && half * 2 < 1.46, 'width must not be sacrificed to shorten the pane')
  // The bonnet itself must move, not just the clear-material boundary.
  const hood = model.find((g) => g.name === 'hood')!.positions
  let rear = Infinity,
    rearY = 0
  for (let i = 0; i < hood.length; i += 3)
    if (Math.abs(hood[i]) < 0.002 && hood[i + 2] * sz < rear) {
      rear = hood[i + 2] * sz
      rearY = hood[i + 1]
    }
  assert.ok(rear > 1.29 && rear < 1.37 && rearY > 1.08 && rearY < 1.13, 'curved metal cowl cutout')
  const check = (a: ArrayLike<number>) => {
    const limits = centre(a),
      bottom = limits[0],
      top = limits.at(-1)!
    assert.ok(Math.abs(bottom[0] - low) < 0.001 && Math.abs(bottom[1] - bottomZ) < 0.001)
    assert.ok(Math.abs(top[0] - high) < 0.001 && Math.abs(top[1] - topZ) < 0.001)
  }
  check(trafficShell(stock(9)).glass.pos)
  const far = trafficShell(stock(9), true).body
  check(far.pos.filter((_, i) => far.col[Math.floor(i / 3) * 4 + 3] === 2))
})
