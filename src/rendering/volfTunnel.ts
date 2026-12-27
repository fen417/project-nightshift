import type { Batch, Point } from './geometry'
import { printKey, TrimBatch } from './keycaps'
import { padded, sweep, surface, curve, type Joint } from './trimGeometry'
import { black, graphite, satin } from './dashControls'

const tau = Math.PI * 2,
  trim = 0x36393e

// The lever leans towards the driver. Set the collar, rolled chrome edge,
// engraved gate and legends in the same local frame as the cap.
function fiveSpeed(m: Batch, x: number, y: number, z: number) {
  const angle = 0.296
  const face = (u: number, v: number, h: number): Point => [
    x + u,
    y + v * Math.sin(angle) + h * Math.cos(angle),
    z + v * Math.cos(angle) - h * Math.sin(angle),
  ]
  const lathe = (stations: number[][], color: number, mat = 23) => {
    surface(
      m,
      32,
      stations.length - 1,
      (u, v) => {
        const [r, h] = stations[Math.round(v * (stations.length - 1))]
        return face(r * Math.cos(tau * u), r * Math.sin(tau * u), h)
      },
      color,
      mat,
      true,
    )
  }
  lathe(
    [
      [0.015, -0.05],
      [0.018, -0.033],
      [0.019, -0.025],
      [0.02, -0.024],
    ],
    satin,
    13,
  )
  lathe(
    [
      [0.02, -0.025],
      [0.028, -0.02],
      [0.034, -0.011],
      [0.036, 0.004],
      [0.035, 0.018],
      [0.032, 0.026],
      [0.03, 0.028],
    ],
    0x202126,
  )
  lathe(
    [
      [0.031, 0.027],
      [0.03, 0.029],
      [0.028, 0.03],
      [0.027, 0.029],
    ],
    0xcbd2d8,
    13,
  )
  lathe(
    [
      [0.027, 0.029],
      [0.026, 0.0293],
      [0.0003, 0.0293],
    ],
    black,
    0,
  )
  const gate = (a: number, b: number) => face(a, b, 0.0299)
  const ink = 0xe2e6e8
  m.beam(gate(-0.018, 0), gate(0.018, 0), 0.0011, ink, 13)
  for (const a of [-0.018, -0.006, 0.006, 0.018]) {
    m.beam(gate(a, Math.abs(a) > 0.01 ? 0 : -0.007), gate(a, 0.007), 0.001, ink, 13)
  }
  printKey(m, 'R 1 3 5', ...face(0, 0.013, 0.0301), 0.041, 0.0095, ink, black, Math.PI / 2 - angle)
  printKey(m, '2 4', ...face(0, -0.013, 0.0301), 0.018, 0.0095, ink, black, Math.PI / 2 - angle)
}

export function volfTunnel(m: Batch) {
  const x = 0.009,
    z = 0.073,
    full = !(m instanceof TrimBatch && m.roadLod)
  // A continuous rising centre tunnel from the armrest to the lower cubby.
  const profile = [
    [-0.488, 0.353, 0.101],
    [-0.415, 0.37, 0.11],
    [-0.203, 0.37, 0.114],
    [-0.095, 0.359, 0.113],
    [-0.023, 0.37, 0.123],
    [0.099, 0.393, 0.124],
    [0.167, 0.405, 0.124],
    [0.216, 0.418, 0.127],
    [0.345, 0.49, 0.137],
    [0.387, 0.514, 0.139],
    [0.426, 0.512, 0.14],
    [0.541, 0.422, 0.123],
  ]
  const arch = [
    [0, 0],
    [0.66, 0],
    [0.83, -0.002],
    [0.934, -0.009],
    [0.992, -0.028],
    [1, -0.061],
    [0.978, -0.183],
    [0.91, -0.328],
  ]
  for (const s of [-1, 1]) {
    surface(
      m,
      arch.length - 1,
      profile.length - 1,
      (u, v) => {
        const [w, h] = arch[Math.round(u * (arch.length - 1))],
          [d, b, a] = profile[Math.round(v * (profile.length - 1))]
        return [x + s * w * a, Math.max(0.205, b + h), d]
      },
      trim,
    )
    sweep(
      m,
      profile.slice(4, -1).map(([d, h, w]): Joint => [x + s * w * 0.819, h - 0.001, d, 0.0025]),
      black,
      23,
      6,
      [1, 0, 0],
    )
  }
  padded(m, [x, 0.377, -0.405], [0.11, 0.093, 0.12], graphite, 23, 0.45)
  padded(m, [x, 0.492, -0.348], [0.112, 0.052, 0.179], 0x4d5157, 28, 0.53)
  padded(m, [x, 0.442, -0.205], [0.057, 0.014, 0.027], black, 23, 0.36, undefined, 12)
  // Handbrake with a separate release button and a countersunk rear tray.
  padded(m, [x + 0.042, 0.369, -0.136], [0.054, 0.01, 0.105], black, 23, 0.41)
  padded(m, [x - 0.064, 0.36, -0.148], [0.036, 0.033, 0.098], 0x191b20, 23, 0.5)
  sweep(
    m,
    [
      [x - 0.066, 0.372, -0.231, 0.026],
      [x - 0.07, 0.409, -0.17, 0.022],
      [x - 0.07, 0.419, -0.146, 0.02],
      [x - 0.07, 0.447, -0.041, 0.019],
      [x - 0.07, 0.448, -0.033, 0.016],
      [x - 0.07, 0.449, -0.03, 0.007],
    ],
    0x191b20,
    23,
    16,
  )
  padded(m, [x - 0.07, 0.449, -0.025], [0.008, 0.008, 0.012], satin, 13, 0.68, undefined, 12)
  // Recess ahead of the switch strip. Its sides roll into the fascia.
  const pocket = [
    [0.202, 0.42],
    [0.214, 0.432],
    [0.219, 0.431],
    [0.228, 0.426],
    [0.245, 0.437],
    [0.325, 0.482],
    [0.332, 0.49],
    [0.355, 0.5],
    [0.37, 0.502],
  ]
  surface(
    m,
    8,
    pocket.length - 1,
    (u, v) => {
      const [d, y] = pocket[Math.round(v * (pocket.length - 1))]
      const a = 2 * u - 1
      return [x + 0.096 * a, y + 0.009 * a ** 8, d]
    },
    black,
    0,
  )
  padded(m, [x, 0.484, 0.317], [0.097, 0.024, 0.053], graphite, 23, 0.37, ([a, b, c], _, __, w) => [
    a,
    b + w * 0.025,
    c,
  ])
  m.box([x, 0.493, 0.292], 0.074, 0.006, 0.016, 0x54565c, 23)
  for (let i = -2; i <= 2; i++) {
    const a = x + i * 0.037
    padded(
      m,
      [a, 0.415, 0.185],
      [0.018, 0.006, 0.018],
      i ? graphite : 0x303237,
      23,
      0.3,
      ([a, b, c], _, __, w) => [a, b + w * 0.004, c],
      12,
    )
    if (i === -1 || i === 1)
      printKey(m, i < 0 ? 'ESP' : 'SET', a, 0.422, 0.185, 0.022, 0.01, 0xf18f70, graphite, Math.PI / 2 - 0.22)
  }
  const incline = ([a, b, c]: Point): Point => [a, b + (c - z) * 0.184, c]
  padded(m, [x, 0.39, z], [0.096, 0.012, 0.09], black, 23, 0.39, incline, 24)
  padded(m, [x, 0.398, z], [0.09, 0.008, 0.086], 0x53555b, 29, 0.43, incline, 24)
  padded(m, [x, 0.401, z], [0.085, 0.007, 0.081], black, 23, 0.45, incline, 24)
  const folds = [
    [0.081, 0.076, 0.407, 0],
    [0.072, 0.068, 0.415, 0.041],
    [0.057, 0.047, 0.434, 0.143],
    [0.049, 0.045, 0.444, 0.153],
    [0.047, 0.041, 0.451, 0.105],
    [0.033, 0.029, 0.468, 0.132],
    [0.025, 0.021, 0.478, 0.116],
    [0.021, 0.018, 0.493, 0.063],
    [0.018, 0.017, 0.506, 0.017],
  ]
  const boot = (u: number, i: number): Point => {
    const [w, d, h, f] = folds[i],
      a = u * tau
    const pleat = 1 + f * (Math.sin(5 * a + i * 0.34) + 0.274 * Math.cos(9 * a - 0.16 * i))
    const v = d * curve(Math.sin(a), 0.61) * pleat
    return [
      x + w * curve(Math.cos(a), 0.61) * pleat,
      h + 0.18 * v + f * 0.045 * Math.sin(3 * a + i),
      z + v - i * 0.0012,
    ]
  }
  surface(
    m,
    full ? 44 : 20,
    folds.length - 1,
    (u, v) => boot(u, Math.round(v * (folds.length - 1))),
    0x1c1d22,
    23,
    true,
  )
  if (full)
    for (const u of [0.125, 0.375, 0.625, 0.875])
      sweep(
        m,
        folds.map((_, i): Joint => [...boot(u, i), 0.0013]),
        0x55555a,
        28,
        5,
      )
  fiveSpeed(m, x, 0.544, z - 0.023)
}
