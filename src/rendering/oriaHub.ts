import type { Batch, Point } from './geometry'
import { black } from './dashControls'
import { aluminium, espresso, ice, thread } from './oriaCabin'
import { padded, panel, surface, sweep, type Joint } from './trimGeometry'

const tau = 2 * Math.PI

function controls(m: Batch, s: number) {
  const x = 0.115 * s
  padded(m, [x, 0.002, 0.003], [0.067, 0.034, 0.027], espresso, 23, 0.481, ([a, b, c], u) => [
    a,
    b - 0.004 * u * s,
    c + 0.009 * u * s,
  ])
  panel(m, [x, 0.003, -0.027], 0.085, 0.061, 0.019, 0.013, aluminium, 29)
  panel(m, [x, 0.003, -0.028], 0.078, 0.055, 0.012, 0.011, black)
  for (const j of [-1, 0, 1]) {
    const y = 0.003 + j * 0.016
    panel(m, [x, y, -0.03], 0.066, 0.014, 0.005, 0.004, 0x222124)
    m.box([x + s * 0.018, y, -0.031], 0.007, 0.0015, 0.001, ice, 3)
    if (j === 1) m.box([x + s * 0.018, y, -0.031], 0.0015, 0.007, 0.001, ice, 3)
    if (j !== 0)
      for (const t of [-1, 1])
        m.beam(
          [x - s * 0.015, y + 0.002 * j, -0.031],
          [x - s * 0.015 + t * 0.004, y - 0.002 * j, -0.031],
          0.0008,
          ice,
          3,
        )
  }
  padded(m, [x - s * 0.011, 0.003, -0.031], [0.011, 0.004, 0.003], aluminium, 29, 0.39, undefined, 12)
  for (let j = -3; j <= 3; j++)
    m.box([x - s * 0.011 + j * 0.0026, 0.003, -0.034], 0.001, 0.006, 0.001, 0x514e4a)
}

// Entire bridge and switch packs rotate with the rim and the driver's grip.
export function oriaHub(m: Batch) {
  for (const s of [-1, 1]) {
    controls(m, s)
    const leg: Joint[] = [
      [s * 0.063, -0.043, -0.01, 0.019, 0.014],
      [s * 0.052, -0.091, -0.006, 0.014, 0.012],
      [s * 0.037, -0.149, -0.003, 0.013, 0.01],
      [s * 0.022, -0.162, -0.002, 0.012, 0.011],
      [0, -0.164, -0.002, 0.012, 0.011],
    ]
    sweep(m, leg, espresso, 23, 10, [1, 0, 0], 0.48)
    sweep(
      m,
      leg.map(([x, y, z], i): Joint => [x, y + 0.002, z - 0.011, i === 0 ? 0.012 : 0.007, 0.006]),
      aluminium,
      29,
      9,
      [1, 0, 0],
      0.52,
    )
  }
  // Trapezoidal airbag pad, with the seams following the rolled perimeter.
  const pad = (a: number, v: number, z: number): Point => {
    const x = Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.66 * v
    const y = Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.66 * v
    return [x * (0.077 + 0.015 * y), y * 0.073 - 0.006, z + 0.003 * y]
  }
  const profile = [
    [0.89, 0.023],
    [1.022, -0.002],
    [1.025, -0.026],
    [0.98, -0.044],
    [0.914, -0.05],
    [0.791, -0.052],
    [0.46, -0.054],
    [0.001, -0.055],
  ]
  surface(
    m,
    56,
    profile.length - 1,
    (u, t) => {
      const [r, z] = profile[Math.round(t * (profile.length - 1))]
      return pad(tau * u, r, z)
    },
    espresso,
    23,
    true,
  )
  for (let i = 0; i < 68; i++)
    m.beam(
      pad((tau * i) / 68, 0.876, -0.0515),
      pad((tau * (i + 0.61)) / 68, 0.876, -0.0515),
      0.00071,
      thread,
      23,
    )
  const oval = (u: number, t: number, d: number, skew = 0): Point => {
    const h = Math.sin(u * tau) * 0.0178 * t
    return [0.031 * Math.cos(u * tau) * t + h * skew, 0.013 + h, d]
  }
  surface(m, 40, 4, (u, v) => oval(u, 1.04 - v * 1.039, -0.055 - v * 0.002), black, 23, true)
  for (const r of [1, 0.484])
    surface(
      m,
      40,
      6,
      (u, v) => {
        const h = v * tau
        const [x, y, z] = oval(u, r + 0.087 * Math.cos(h), -0.057 + 0.002 * Math.sin(h), r === 1 ? 0 : 0.23)
        return [x, 0.013 + (y - 0.013) * (r === 1 ? 1 : 1.39), z]
      },
      aluminium,
      29,
      true,
      true,
    )
}
