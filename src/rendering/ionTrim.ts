import type { Batch, Point } from './geometry'

// Silhouettes for traffic and the first frames while the real GT loads.
// Built into the existing body batch, including the paired light guides.
export function ionTrim(body: Batch, s: number, nose: number, rear: number, paint: number, far: boolean) {
  const dark = 0x090d14, silver = 0xb0bac3, white = 0xccedff
  const front = (x: number, y: number, d = 0.014): Point => [s * x, y, nose + d]
  const back = (x: number, y: number, d = 0.014): Point => [s * x, y, rear - d]
  body.quad(front(0.248, 0.456), front(0.707, 0.428), front(0.811, 0.612), front(0.47, 0.546), dark)
  body.quad(front(0.318, 0.46, 0.02), front(0.68, 0.47, 0.02), front(0.679, 0.49, 0.02),
    front(0.318, 0.47, 0.02), white, 3)
  body.quad(front(0.68, 0.47, 0.02), front(0.778, 0.592, 0.02), front(0.76, 0.587, 0.02),
    front(0.679, 0.49, 0.02), white, 3)
  body.quad(front(0, 0.15), front(0.558, 0.15), front(0.24, 0.421), front(0, 0.421), dark)
  body.quad(front(0.611, 0.166), front(0.769, 0.166), front(0.788, 0.396), front(0.34, 0.368), dark)
  body.quad(back(0, 0.61), back(0.815, 0.624), back(0.789, 0.837), back(0, 0.834), dark)
  for (let j = 0; j < 2; j++) {
    const y = 0.747 - 0.039 * j, x = 0.33 + 0.033 * j
    const a = back(0.686, y + 0.005, 0.024), b = back(0.685, y + 0.026, 0.024)
    body.quad(back(x, y - 0.009, 0.024), a, b, back(x, y + 0.005, 0.024), 0xff0c24, 4)
    body.quad(a, back(0.766, y + 0.057, 0.024), back(0.764, y + 0.075, 0.024), b, 0xff0c24, 4)
  }
  const side = (z: number, y: number): Point => [s * (0.942 + 0.041 * (-z - 0.39)), y, z]
  const cut = side(-0.761, 0.487)
  body.quad(side(-0.388, 0.585), side(-0.85, 0.669), cut, side(-0.599, 0.415), dark)
  body.quad(side(-0.599, 0.415), cut, side(-0.85, 0.262), side(-0.816, 0.273), dark)
  if (far) return
  body.beam(front(0.412, 0.34, 0.024), front(0.759, 0.249, 0.024), 0.011, silver, 8)
  body.quad(back(0, 0.175, 0.048), back(0.805, 0.175, 0.048), back(0.739, 0.529, 0.048),
    back(0, 0.38, 0.048), dark)
  for (const pt of [front(0, 0.515, 0.031), back(0, 0.73, 0.028)]) {
    const a: Point = [s * 0.04, pt[1], pt[2]]
    for (const dy of [-0.032, 0.032]) body.beam(a, [0, pt[1] + dy, pt[2]], 0.005, silver, 8)
  }
  for (const [x, y] of [[0.504, 0.511], [0.621, 0.543]]) body.box(front(x, y, 0.022), 0.044, 0.04, 0.009, white, 3)
  const indicator = s < 0 ? 6 : 7
  body.box(back(0.436, 0.667, 0.022), 0.096, 0.013, 0.007, white, 5)
  body.box(back(0.617, 0.675, 0.022), 0.178, 0.013, 0.007, 0xff8017, indicator)
  body.beam(front(0.712, 0.467, 0.026), front(0.765, 0.538, 0.026), 0.006, 0xff8017, indicator)
  body.beam([s * 0.817, 0.787, 0.733], [s * 1.014, 0.923, 0.709], 0.026, dark)
  body.box([s * 1.024, 0.925, 0.707], 0.22, 0.102, 0.116, paint, 1)
  body.box([s * 1.024, 0.925, 0.647], 0.201, 0.085, 0.008, silver, 8)
}
