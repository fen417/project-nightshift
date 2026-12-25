import { clamp, random } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { terrainPoint } from '../streetscape'
import type { Landscape } from './kit'
import { terrainRidge } from './terrainFinish'

// The outer edge of the 10 north/south rows of 9 terrain tiles. No drivable surface or
// collision mesh is extended. The first row reuses every terrain seam vertex.
const left = -1536,
  south = -1920,
  high = 1920,
  edgeSteps = (side: number) => (high - (side < 2 ? left : south)) / 16
const rings = [0, 45, 110, 248, 462, 690, 920]
export function rimPoint(side: number, i: number, d: number): Point {
  const count = edgeSteps(side),
    low = side < 2 ? left : south
  const u = low - d + ((high - low + 2 * d) * i) / count
  const x = side < 2 ? u : side === 2 ? left - d : high + d
  const z = side >= 2 ? u : side === 0 ? south - d : high + d
  const bed = terrainPoint(x, z)
  if (!d) return [x, bed, z]
  const edge = clamp(d / 154)
  const belt =
    Math.sin(x * 0.009 - z * 0.005) * 0.42 +
    Math.sin(z * 0.013 + x * 0.006) * 0.35 +
    Math.sin(x * 0.028 + z * 0.036) * 0.23
  // Maintain a submerged seabed all the way to the western ridgeline.
  const bay = clamp((-x - 1500) / 45) * clamp(Math.min(z + 594, 794 - z) / 51)
  const ridge = z > 1220 ? 34 : x > 1570 ? 9 : 17
  const h = bed + edge * (ridge * (0.74 + belt * 0.71) + 6.7 * Math.sin(d * 0.017))
  return [x, h + (Math.min(h, -11) - h) * bay, z]
}

export function horizon(ctx: Pick<Landscape, 'far'>) {
  const randomize = random(118735)
  for (let side = 0; side < 4; side++) {
    const mesh = new Batch()
    for (let i = 0; i < edgeSteps(side); i++) {
      let a = rimPoint(side, i, 0),
        b = rimPoint(side, i + 1, 0)
      for (let j = 1; j < rings.length; j++) {
        const c = rimPoint(side, i + 1, rings[j]),
          d = rimPoint(side, i, rings[j])
        mesh.quad(a, b, c, d, [0x563e39, 0x263b38, 0x34324a, 0x303846][side], terrainRidge)
        a = d
        b = c
      }
      // South freight yards give way to process plant lights, long roofs
      // and occasional chimney pairs, east remains clear of the runway.
      if (side !== 0 || i % 3 !== 0) continue
      const [x, y, z] = rimPoint(0, i, 45)
      const pitch = randomize()
      const h = 5 + pitch * 14
      mesh.box([x, y + h * 0.5 - 5, z], 25 + randomize() * 21, h + 10, 24, 0x453e40, 12)
      mesh.box([x, y + h + 0.18, z], 23, 0.3, 18, 0x242e36)
      if (i % 9 === 0) {
        for (const side of [-1, 1]) {
          const height = h + 21 + randomize() * 27
          const u = x + side * 7
          mesh.box([u, y + height * 0.5, z], 3.3, height, 3.3, 0x44383a)
          mesh.box([u, y + height, z], 3.65, 1.2, 3.65, 0xae6654)
          mesh.box([u, y + height + 1, z], 0.87, 0.93, 0.87, 0xff452c, 18)
        }
      } else {
        for (let n = -3; n <= 3; n++)
          mesh.box(
            [x + n * 3, y + h - 1.66, z + 12.12],
            2.47,
            0.97,
            0.23,
            n % 3 === 1 ? 0xff7842 : 0xae7346,
            2,
          )
      }
    }
    ctx.far(mesh, 'Liora · outer hills ' + side, false, 1300)
  }
}
