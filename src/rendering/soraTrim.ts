import type { Batch, Point } from './geometry'

// Keep the Sora's light signatures and the air gap under the wing visible
// while the full GLB streams in, on parked cars, and at traffic distance.
export function soraTrim(body: Batch, s: number, nose: number, rear: number, wing: number, far: boolean) {
  const black = 0x080b13,
    tail = 0xff0c18,
    lamp = 0xc4eeff
  const strip = (z: number, x: number, end: number, y: number, h: number, c: number, k = 0) =>
    body.quad([s * x, y, z], [s * end, y, z], [s * end, y + h, z], [s * x, y + h, z], c, k)
  strip(rear - 0.009, 0, 0.844, 0.748, 0.096, black)
  strip(rear - 0.014, 0.435, 0.837, 0.732, 0.146, 0x380718)
  strip(rear - 0.026, 0, 0.526, 0.774, 0.017, tail, 4)
  strip(nose + 0.013, 0, 0.846, 0.6, 0.091, black)
  strip(nose + 0.025, 0.375, 0.789, 0.607, 0.016, lamp, 3)
  for (let i = 0; i < 3; i++) {
    const x = 0.456 + 0.121 * i,
      y = 0.751 + 0.004 * i,
      a = 0.488 + 0.095 * i
    const back = (u: number, v: number): Point => [s * (x + u), y + v, rear - 0.034]
    body.quad(back(0, 0), back(0.052, 0.012), back(0.17, 0.108), back(0.101, 0.108), tail, 4)
    const head = (u: number, v: number): Point => [s * (a + u), 0.616 + v, nose + 0.026]
    body.quad(head(0, 0), head(0.041, 0), head(0.096, 0.059), head(0.06, 0.059), lamp, 3)
  }
  if (!far) {
    const signal = s < 0 ? 6 : 7
    strip(rear - 0.036, 0.49, 0.576, 0.858, 0.009, 0xc6ddff, 5)
    strip(rear - 0.036, 0.65, 0.827, 0.864, 0.01, 0xff7906, signal)
    strip(nose + 0.027, 0.8, 0.849, 0.636, 0.024, 0xff7906, signal)
  }
  if (wing === 1 || wing === 2) {
    const x = s * (wing === 1 ? 0.926 : 0.838),
      y = wing === 1 ? 1.252 : 1.132,
      z = -2.089
    // Two shaped uprights, a blade with a folded rear edge and end fences.
    body.quad(
      [s * 0.447, 0.952, -1.975],
      [s * 0.477, 0.952, -1.975],
      [s * 0.477, y, z],
      [s * 0.447, y, z],
      black,
    )
    body.quad(
      [s * 0.462, 0.952, -2.06],
      [s * 0.462, 0.952, -1.912],
      [s * 0.462, y, z + 0.088],
      [s * 0.462, y, z - 0.09],
      black,
    )
    body.quad(
      [0, y + 0.02, z - 0.136],
      [x, y + 0.01, z - 0.138],
      [x, y - 0.016, z + 0.142],
      [0, y - 0.006, z + 0.142],
      black,
    )
    body.quad(
      [0, y + 0.02, z - 0.136],
      [x, y + 0.01, z - 0.138],
      [x, y - 0.026, z - 0.138],
      [0, y - 0.016, z - 0.136],
      black,
    )
    body.quad(
      [x, y - 0.074, z - 0.16],
      [x, y - 0.101, z + 0.161],
      [x, y + 0.034, z + 0.188],
      [x, y + 0.079, z - 0.17],
      black,
    )
  }
}
