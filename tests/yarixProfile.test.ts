import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dimensions, stock } from '../shared/catalog'
import { decodeShell } from '../src/rendering/glb'
import { trafficShell } from '../src/rendering/trafficShell'

test('Yarix has tall separate front lamp assemblies rather than flat bumper strips', async () => {
  const bytes = await readFile(new URL('../assets/models/yarix.glb', import.meta.url))
  const model = await decodeShell(Uint8Array.from(bytes).buffer, 'yarix')
  const [sx] = dimensions.yarix
  const optics = new Set(['metal', 'opal', 'mirror', 'amber', 'lamp', 'turnL', 'turnR'])
  for (const side of [-1, 1]) {
    const xs: number[] = [],
      ys: number[] = []
    for (const g of model) {
      if (!optics.has(g.name)) continue
      for (let i = 0; i < g.positions.length; i += 3) {
        const x = side * g.positions[i],
          y = g.positions[i + 1],
          z = g.positions[i + 2]
        // Isolate the assembly from the similarly finished grille and door mirrors.
        if (x > 0.403 && x < 0.92 && y > 0.515 && y < 0.9 && z > 1.51) {
          xs.push(x * sx)
          ys.push(y)
        }
      }
    }
    const width = Math.max(...xs) - Math.min(...xs),
      height = Math.max(...ys) - Math.min(...ys)
    assert.ok(width > 0.29 && width < 0.35, 'front lamp width ' + width)
    assert.ok(height > 0.22 && height < 0.28, 'front lamp height ' + height)
    assert.ok(Math.max(...ys) > 0.79, 'top of lamp should rise onto the bonnet shoulder')
  }
})

test('Yarix retains two raised headlamps and separate turn-signal faces at both traffic LODs', () => {
  for (const far of [false, true]) {
    const { body } = trafficShell(stock(7), far)
    for (const side of [-1, 1]) {
      const tags = new Set<number>(),
        lensHeights: number[] = []
      for (let i = 0; i < body.pos.length / 3; ++i) {
        const x = body.pos[i * 3] * side,
          y = body.pos[i * 3 + 1],
          z = body.pos[i * 3 + 2]
        if (x < 0.45 || x > 0.9 || z < 1.52 || y < 0.5) continue
        const tag = body.col[i * 4 + 3]
        tags.add(tag)
        if (tag === 8) lensHeights.push(y)
      }
      assert.ok(tags.has(3) && tags.has(side < 0 ? 6 : 7), 'independent emitter and signal')
      assert.ok(Math.max(...lensHeights) - Math.min(...lensHeights) > 0.18, 'rounded lens spans height')
    }
  }
})

// The factory front elevation places the bottom of the *clear* pane at
// roughly 0.68–0.70 of body height. Inspect the exported pane, not its black
// ceramic frame or the apparent highlight on the in-game glass material.
test('Yarix clear pane sits above the cowl and follows the swept A-pillar in the shipped mesh', async () => {
  const bytes = await readFile(new URL('../assets/models/yarix.glb', import.meta.url))
  const mesh = await decodeShell(Uint8Array.from(bytes).buffer, 'yarix')
  const pane = mesh.find((g) => g.name === 'tint')!
  const roof = mesh.find((g) => g.name === 'roof')!
  let bodyHeight = 0
  for (let i = 1; i < roof.positions.length; i += 3) bodyHeight = Math.max(bodyHeight, roof.positions[i])
  const centre: { y: number; z: number }[] = []
  for (let i = 0; i < pane.positions.length; i += 3) {
    const [x, y, z] = pane.positions.subarray(i, i + 3)
    if (Math.abs(x) < 0.012 && z > 0.1) centre.push({ y, z })
  }
  centre.sort((a, b) => a.y - b.y)
  assert.ok(centre.length > 8)
  const sill = centre[0], header = centre.at(-1)!
  assert.ok(sill.y / bodyHeight > 0.676 && sill.y / bodyHeight < 0.707, 'clear sill / roof height')
  assert.ok(header.y - sill.y > 0.33 && header.y - sill.y < 0.38, 'frontal clear height')
  // Normalized perspective-free fore/aft stations, measured back from the front axle.
  const station = (z: number) => (1.34 - z) / 2.68
  assert.ok(station(sill.z) > 0.118 && station(sill.z) < 0.157, 'clear A-pillar foot')
  assert.ok(station(header.z) > 0.35 && station(header.z) < 0.4, 'clear A-pillar top')
})
