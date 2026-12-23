import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { districtFor } from '../../shared/territories'
import { lumenX, lumenZ } from '../../shared/lumen'
import { clamp } from '../../shared/roads'

// Light scattered above the roofs, and diffuse fill on unlit materials.
// West of the old market a lower, coral sky opens out over the water.
const sources = [
  [0.154, 0.074, 0.159, 0.72, 0.46, 0.643],
  [0.199, 0.126, 0.082, 0.82, 0.603, 0.42],
  [0.044, 0.133, 0.128, 0.43, 0.699, 0.57],
  [0.11, 0.133, 0.148, 0.56, 0.633, 0.61],
  [0.225, 0.091, 0.127, 0.833, 0.54, 0.459],
  [0.178, 0.089, 0.047, 0.76, 0.49, 0.32],
  [0.061, 0.117, 0.204, 0.42, 0.54, 0.75],
  [0.234, 0.078, 0.143, 0.91, 0.57, 0.66],
  [0.046, 0.128, 0.127, 0.43, 0.69, 0.62],
  [0.128, 0.106, 0.204, 0.64, 0.63, 0.79],
  [0.274, 0.088, 0.036, 0.88, 0.48, 0.31],
  [0.109, 0.126, 0.193, 0.61, 0.665, 0.805], // Lumen: cool glass above the warm practical shop lamps
]
const sample = (x: number, z: number) => {
  if (x >= lumenX[0] - 20 && x <= lumenX[4] + 20 && z >= lumenZ[0] - 20 && z <= lumenZ[3] + 20) return sources[11]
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
  }
}
