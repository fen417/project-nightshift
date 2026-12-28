import type { Batch, Point } from './geometry'

// Keep the two grille openings, upward return on the light signature and
// separate lamp clusters legible even in the one-batch distant silhouette.
export function oriaTrim(body: Batch, s: number, nose: number, rear: number, paint: number, far: boolean) {
  const dark = 0x0b0e16,
    silver = 0xb9c1cf,
    white = 0xbce5ff,
    red = 0xff1324
  const front = (x: number, y: number, d = 0.014): Point => [s * x, y, nose + d]
  const back = (x: number, y: number, d = 0.014): Point => [s * x, y, rear - d]
  body.quad(front(0.351, 0.583), front(0.758, 0.536), front(0.872, 0.726), front(0.478, 0.686), dark)
  body.quad(
    front(0.38, 0.573, 0.023),
    front(0.76, 0.554, 0.023),
    front(0.76, 0.573, 0.023),
    front(0.38, 0.591, 0.023),
    white,
    3,
  )
  body.quad(
    front(0.76, 0.554, 0.023),
    front(0.84, 0.668, 0.023),
    front(0.818, 0.662, 0.023),
    front(0.755, 0.573, 0.023),
    white,
    3,
  )
  body.quad(front(0, 0.571), front(0.211, 0.588), front(0.32, 0.711), front(0, 0.711), dark)
  body.quad(front(0, 0.2), front(0.51, 0.2), front(0.424, 0.502), front(0, 0.502), dark)
  body.quad(front(0.573, 0.201), front(0.865, 0.201), front(0.825, 0.443), front(0.691, 0.412), dark)
  body.quad(back(0.311, 0.79), back(0.388, 0.704), back(0.828, 0.701), back(0.885, 0.872), 0x68061b)
  body.quad(
    back(0.334, 0.783, 0.024),
    back(0.859, 0.858, 0.024),
    back(0.853, 0.842, 0.024),
    back(0.342, 0.769, 0.024),
    red,
    4,
  )
  body.quad(
    back(0.393, 0.709, 0.024),
    back(0.808, 0.712, 0.024),
    back(0.819, 0.733, 0.024),
    back(0.379, 0.728, 0.024),
    red,
    4,
  )
  body.quad(
    back(0.807, 0.713, 0.024),
    back(0.853, 0.84, 0.024),
    back(0.834, 0.839, 0.024),
    back(0.793, 0.729, 0.024),
    red,
    4,
  )
  if (far) return
  for (let j = 0; j < 3; j++) {
    const x = 0.503 + 0.107 * j,
      y = 0.629 + 0.011 * j
    body.box(front(x, y, 0.024), 0.074, 0.075, 0.011, silver, 8)
    body.box(front(x, y, 0.033), 0.048, 0.048, 0.008, white, 3)
    body.beam(back(x, 0.742, 0.026), back(x + 0.057, 0.787 + 0.012 * j, 0.026), 0.009, red, 4)
    body.beam(
      front(0.62 + 0.035 * j, 0.246 + 0.057 * j, 0.026),
      front(0.833, 0.25 + 0.057 * j, 0.026),
      0.006,
      silver,
      8,
    )
  }
  body.beam(front(0, 0.65, 0.025), front(0.264, 0.651, 0.025), 0.009, silver, 8)
  body.beam(back(0, 0.78, 0.023), back(0.334, 0.784, 0.023), 0.009, silver, 8)
  const indicator = s < 0 ? 6 : 7
  body.box(back(0.391, 0.751, 0.025), 0.077, 0.018, 0.009, white, 5)
  body.box(back(0.82, 0.756, 0.026), 0.045, 0.029, 0.009, 0xff8017, indicator)
  body.box(front(0.808, 0.695, 0.03), 0.048, 0.019, 0.009, 0xff8017, indicator)
  body.beam([s * 0.85, 0.882, 0.66], [s * 1.018, 0.995, 0.59], 0.03, dark)
  body.box([s * 1.022, 1.006, 0.586], 0.221, 0.117, 0.118, paint, 1)
  body.box([s * 1.022, 1.006, 0.524], 0.196, 0.092, 0.008, silver, 8)
  body.box(back(0.644, 0.224, 0.055), 0.221, 0.095, 0.015, silver, 8)
  body.box(back(0.644, 0.224, 0.066), 0.195, 0.072, 0.008, dark)
}
