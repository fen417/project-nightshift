// Low-poly counterpart to the Yarix stamped lamp. The upper half travels
// back along the bonnet instead of drawing a white square above its edge.
import type { Batch, Point } from './geometry'

export function yarixLamp(body: Batch, side: number, nose: number, noseHeight: number, signalTag: number) {
  const mountingHeight = noseHeight + 0.016 // raised bonnet shoulder, as on the HD shell
  const rows = [
    [0.5, 0.788, -0.143, 0.017],
    [0.481, 0.834, -0.116, 0.017],
    [0.515, 0.855, -0.04, 0.018],
    [0.568, 0.855, 0.019, -0.005],
    [0.628, 0.846, 0.048, -0.14],
    [0.702, 0.816, 0.078, -0.32],
    [0.747, 0.787, 0.079, -0.331],
  ]
  const at = (row: number[], u: number, scale: number, relief: number): Point => [
    side * (0.7 + (row[0] + (row[1] - row[0]) * u - 0.7) * scale),
    mountingHeight - 0.026 + (row[2] + 0.026) * scale + relief,
    nose + row[3] + relief,
  ]
  for (let i = 1; i < rows.length; ++i) {
    const a = rows[i - 1],
      b = rows[i]
    for (const [k, relief, color, tag] of [
      [1, 0, 0x13212a, 0],
      [0.94, 0.006, 0xaabdc2, 8],
    ])
      body.quad(
        at(a, 0, k, relief),
        at(a, 1, k, relief),
        at(b, 1, k, relief),
        at(b, 0, k, relief),
        color,
        tag,
      )
  }
  const core = (x: number, y: number): Point => [side * x, mountingHeight + y, nose + 0.037]
  body.quad(core(0.577, -0.093), core(0.745, -0.093), core(0.749, -0.033), core(0.594, -0.032), 0xcce5e5, 3)
  body.quad(
    core(0.779, -0.113),
    core(0.808, -0.111),
    core(0.813, -0.075),
    core(0.782, -0.073),
    0xecad66,
    signalTag,
  )
}
