import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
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
