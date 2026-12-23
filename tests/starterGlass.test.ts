import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import profiles from '../shared/bodyProfiles.json'
import fits from '../shared/starterGlazing.json'
import { dimensions, stock } from '../shared/catalog'
import { decodeShell } from '../src/rendering/glb'
import { trafficShell } from '../src/rendering/trafficShell'
const mix = (a: number, b: number, t: number) => a + (b - a) * t

test('starter windshields have finite cowl and header; GLB and fallback share their clear aperture and mirror foot', async () => {
  for (const [i, name] of (['yarix', 'volf', 'verto'] as const).entries()) {
    const b = await readFile(new URL('../assets/models/' + name + '.glb', import.meta.url))
    const glb = await decodeShell(Uint8Array.from(b).buffer, name),
      fit = fits[name],
      p = profiles[name]
    const center = (a: ArrayLike<number>) => {
      const pts: number[] = []
      for (let j = 0; j < a.length; j += 3)
        if (Math.abs(a[j]) < 0.002 && a[j + 2] > p.crown - 0.001) pts.push(a[j + 1])
      assert.ok(pts.length > 2)
      return [Math.min(...pts), Math.max(...pts)]
    }
    const high = center(glb.find((g) => g.name === 'tint')!.positions)
    const med = trafficShell(stock(i + 7))
    const lo = center(med.glass.pos)
    // The measured Volf opening has a shorter lower frame than the other two;
    // its absolute glass height and exterior taper are also checked in volfCoachwork.
    const minCowl = name === 'volf' ? 0.03 : 0.043
    assert.ok(
      high[0] - p.belt - 0.03 > minCowl && p.height + 0.009 - p.front_drop - high[1] > 0.024,
      name + ' full glass again',
    )
    high.forEach((v, i) => assert.ok(Math.abs(v - lo[i]) < 0.0004, name + ' LOD glass edge step'))
    // Flat optical centre of the exported right-side mirror, not the ornamental shell.
    const z: number[] = [],
      y: number[] = [],
      g = glb.find((g) => g.name === 'wingglass')!
    for (let j = 0; j < g.positions.length; j += 3)
      if (g.positions[j] > 1.025 && g.positions[j] < 1.031) {
        z.push(g.positions[j + 2])
        y.push(g.positions[j + 1])
      }
    assert.ok(z.length > 3)
    const station = mix(mix(p.back, p.screen, fit.mount), mix(p.sail, p.crown, fit.mount), fit.mountV)
    const lens = (Math.max(...z) + Math.min(...z)) / 2
    assert.ok(Math.abs(lens - (station - 0.055)) < 0.005, name + ' mirror is not at its door attachment')
    const q = 1 - fit.mount,
      footBelt = p.belt + p.kick * (0.48 * q + 0.52 * q * q * (3 - 2 * q))
    const top = p.height - 0.036 - p.front_drop * fit.mount ** ('roof_front_power' in p ? p.roof_front_power : 3) - p.rear_drop * q ** 3
    const cy = mix(footBelt, top, fit.mountV) + p.lift * Math.sin(Math.PI * fit.mountV) + fit.rise
    assert.ok(Math.abs((Math.min(...y) + Math.max(...y)) * 0.5 - cy) < 0.002, name + ' mirror height')
    // A duplicate or missing mirror repeater breaks the silhouette and signals.
    for (const key of ['turnL', 'turnR']) {
      const pos = glb.find((g) => g.name === key)!.positions
      let atMirror = false
      for (let j = 0; j < pos.length; j += 3)
        if (Math.abs(pos[j]) > 1.01 && Math.abs(pos[j + 2] - station) < 0.2) atMirror = true
      assert.equal(atMirror, name === 'volf', name + ' mirror repeater')
    }
    const far = trafficShell(stock(i + 7), true).body
    const farTint = far.pos.filter((_, i) => far.col[Math.floor(i / 3) * 4 + 3] === 2)
    center(farTint).forEach((v, j) =>
      assert.ok(Math.abs(v - high[j]) < 0.0004, name + ' distant LOD glass edge'),
    )
    // In the reference side views the mounting foot sits ~0.23/0.24/0.20 wheelbases behind the front axle.
    const observed = [0.23, 0.24, 0.2][i]
    assert.ok(Math.abs((1.34 - station) / 2.68 - observed) < [0.022, 0.055, 0.025][i], name + ' foot datum')
    const fallbackMirror: number[] = []
    for (let j = 0; j < med.body.pos.length; j += 3)
      if (med.body.pos[j] > 0.91 && med.body.pos[j + 1] > 1 && med.body.col[(4 * j) / 3 + 3] === 8)
        fallbackMirror.push(med.body.pos[j + 2])
    assert.ok(
      fallbackMirror.some((v) => Math.abs(v - lens) * dimensions[name][1] < 0.028),
      name + ' fallback mirror disappeared',
    )
  }
})
