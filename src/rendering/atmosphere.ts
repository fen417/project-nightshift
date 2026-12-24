import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { districtFor } from '../../shared/territories'
import { inLumen } from '../../shared/lumen'
import { clamp } from '../../shared/roads'

// Light scattered above the roofs, and diffuse fill on unlit materials.
// West of the old market a lower, coral sky opens out over the water.
const sources = [
  [0.116, 0.103, 0.142, 0.70, 0.61, 0.73],
  [0.142, 0.123, 0.103, 0.80, 0.69, 0.54],
  [0.064, 0.122, 0.133, 0.49, 0.70, 0.67],
  [0.103, 0.125, 0.153, 0.60, 0.68, 0.76],
  [0.156, 0.107, 0.107, 0.83, 0.62, 0.55],
  [0.148, 0.102, 0.067, 0.79, 0.61, 0.43],
  [0.061, 0.117, 0.204, 0.42, 0.54, 0.75], // existing inspection bay
  [0.151, 0.117, 0.096, 0.83, 0.68, 0.51], // Mirage: harbour sodium/halogen
  [0.061, 0.116, 0.129, 0.49, 0.69, 0.66],
  [0.109, 0.120, 0.175, 0.62, 0.68, 0.79],
  [0.167, 0.108, 0.067, 0.85, 0.61, 0.44], // Foundry: industrial warmth
  [0.075, 0.110, 0.162, 0.57, 0.68, 0.82], // Lumen: cool glass and white LEDs
]
const sample = (x: number, z: number) => {
  if (inLumen(x,z,20)) return sources[11]
  if (z < -685 && x < 1050) return sources[10]
  if (x > 946) return sources[9]
  if (z > 750) return sources[8]
  if (x < -735) return sources[7]
  const id = districtFor({ x, z })
  return sources[id === 0 && x < -245 ? 4 : id === 3 && x < 85 ? 5 : id]
}
// Cache a small separable convolution at the corners of a 42 m cell.
// No discontinuities when changing districts or cutting between cameras.
const cache = new Map<number, number[]>()
function cell(a: number, b: number) {
  const key = a * 1024 + b
  const old = cache.get(key)
  if (old) return old
  const c = [0, 0, 0, 0, 0, 0]
  for (let i = -2; i <= 2; i++)
    for (let j = -2; j <= 2; j++) {
      const w = ((3 - Math.abs(i)) * (3 - Math.abs(j))) / 81
      const v = sample(a * 42 + i * 26, b * 42 + j * 26)
      for (let k = 0; k < 6; k++) c[k] += w * v[k]
    }
  cache.set(key, c)
  return c
}

export class Atmosphere {
  haze = new Vector3()
  fill = new Vector3()
  warmth = 0
  update(x: number, z: number, garage: boolean) {
    const a = Math.floor(x / 42),
      b = Math.floor(z / 42)
    const weight = (n: number) => {
      const f = clamp(n)
      return f * f * (3 - 2 * f)
    }
    const dx = weight(x / 42 - a),
      dz = weight(z / 42 - b)
    const A = cell(a, b),
      B = cell(a + 1, b),
      C = cell(a, b + 1),
      D = cell(a + 1, b + 1)
    const channel = (i: number) =>
      garage ? sources[6][i] : (A[i] + (B[i] - A[i]) * dx) * (1 - dz) + (C[i] + (D[i] - C[i]) * dx) * dz
    this.haze.set(channel(0), channel(1), channel(2))
    this.fill.set(channel(3), channel(4), channel(5))
    this.warmth = garage ? 0 : clamp((this.fill.x - this.fill.z) * 2.6, -1, 1)
  }
}
