import { type Batch, type Point } from './geometry'
import { printKey, TrimBatch } from './keycaps'
import { padded, sweep, surface, curve, type Joint } from './trimGeometry'
import { black, graphite, satin } from './dashControls'

const tau = 2 * Math.PI
const coal = 0x22262b,
  grey = 0x43474a

// Shifter is mounted on the centre stack, well above the handbrake.
// The sections start in the sloping surround and gather below the ferrule.
function gearLever(m: Batch) {
  const full = !(m instanceof TrimBatch && m.roadLod)
  const boot = (u: number, row: number, offset = 0): Point => {
    const [w, d, y, z, tilt, pinch] = folds[row]
    const angle = u * tau,
      c = curve(Math.cos(angle), 0.64),
      s = curve(Math.sin(angle), 0.64)
    const k = 1 + pinch * Math.sin(5 * angle + 0.74 * row) + offset
    return [
      0.013 - (0.012 * Math.max(0, row - 4)) / (folds.length - 5) + w * c * k,
      y + s * tilt,
      z + d * s * k,
    ]
  }
  const folds = [
    [0.094, 0.098, 0.482, 0.199, 0.039, 0],
    [0.094, 0.1, 0.517, 0.199, 0.031, 0],
    [0.092, 0.098, 0.521, 0.199, 0.031, 0],
    [0.089, 0.095, 0.522, 0.199, 0.031, 0],
    [0.082, 0.088, 0.518, 0.199, 0.03, 0],
    [0.076, 0.083, 0.519, 0.198, 0.029, 0.021],
    [0.071, 0.072, 0.525, 0.194, 0.029, 0.083],
    [0.066, 0.063, 0.532, 0.189, 0.026, 0.077],
    [0.057, 0.052, 0.542, 0.182, 0.019, 0.122],
    [0.051, 0.047, 0.549, 0.174, 0.017, 0.069],
    [0.048, 0.044, 0.558, 0.168, 0.013, 0.092],
    [0.037, 0.036, 0.562, 0.161, 0.01, 0.131],
    [0.032, 0.031, 0.575, 0.154, 0.008, 0.066],
    [0.023, 0.022, 0.592, 0.15, 0.006, 0.022],
    [0.016, 0.016, 0.593, 0.15, 0.004, 0],
  ]
  for (const [start, end, color, mat] of [
    [0, 1, black, 23],
    [1, 3, 0xbac2ca, 13],
    [3, 5, black, 23],
    [5, 14, coal, 23],
  ]) {
    surface(
      m,
      full ? 40 : 22,
      end - start,
      (u, v) => boot(u, start + Math.round(v * (end - start))),
      color,
      mat,
      true,
    )
  }
  if (full)
    for (const seam of [0.125, 0.375, 0.625, 0.875]) {
      sweep(
        m,
        Array.from({ length: 9 }, (_, i): Joint => [...boot(seam, 5 + i, 0.004), 0.0011]),
        0x626365,
        23,
        5,
      )
    }
  const tilt = 0.49,
    c = Math.cos(tilt),
    s = Math.sin(tilt)
  const point = (x: number, d: number, h: number): Point => [
    0.001 + x,
    0.626 + d * s + h * c,
    0.132 + d * c - h * s,
  ]
  const lathe = (rows: number[][], col: number, kind: number) => {
    surface(
      m,
      full ? 36 : 20,
      rows.length - 1,
      (u, v) => {
        const [r, h] = rows[Math.round(v * (rows.length - 1))]
        return point(r * Math.cos(tau * u), r * 0.963 * Math.sin(tau * u), h)
      },
      col,
      kind,
      true,
    )
  }
  lathe(
    [
      [0.016, -0.05],
      [0.018, -0.047],
      [0.018, -0.032],
      [0.02, -0.029],
      [0.02, -0.026],
    ],
    satin,
    13,
  )
  lathe(
    [
      [0.02, -0.027],
      [0.023, -0.022],
      [0.034, -0.012],
      [0.037, 0.005],
      [0.036, 0.015],
      [0.032, 0.022],
      [0.028, 0.026],
    ],
    coal,
    23,
  )
  lathe(
    [
      [0.033, 0.021],
      [0.03, 0.026],
      [0.028, 0.028],
      [0.026, 0.029],
      [0.001, 0.029],
    ],
    0xc4c7ca,
    29,
  )
  lathe(
    [
      [0.0275, 0.0284],
      [0.026, 0.0294],
      [0.025, 0.0296],
      [0.001, 0.0296],
    ],
    0x22252b,
    23,
  )
  const letter = 0xe0e4e0
  // Reverse is to the right of fourth in this five-speed.
  for (const a of [-0.014, 0, 0.014]) m.beam(point(a, -0.006, 0.03), point(a, 0.006, 0.03), 0.001, letter, 13)
  m.beam(point(-0.014, 0, 0.03), point(0.014, 0, 0.03), 0.001, letter, 13)
  printKey(m, '1 3 5', ...point(0, 0.0129, 0.0301), 0.036, 0.01, letter, coal, Math.PI / 2 - tilt)
  printKey(m, '2 4 R', ...point(0, -0.0129, 0.0301), 0.036, 0.01, letter, coal, Math.PI / 2 - tilt)
}

export function vertoTunnel(m: Batch) {
  gearLever(m)
  // Floor tray and handbrake are clear of the two armrests on the front seats.
  padded(m, [0, 0.261, -0.112], [0.128, 0.067, 0.394], graphite, 23, 0.34)
  padded(m, [0, 0.326, -0.113], [0.114, 0.008, 0.361], black, 23, 0.34)
  padded(m, [0, 0.321, -0.362], [0.119, 0.054, 0.123], grey, 23, 0.398)
  padded(m, [0, 0.37, -0.362], [0.102, 0.006, 0.101], black, 23, 0.423)
  for (let j = -4; j <= 4; j++) m.box([0.019 * j, 0.377, -0.362], 0.003, 0.0024, 0.134, grey, 23)
  for (const z of [-0.076, 0.06]) {
    const profile = [
      [0.057, -0.012],
      [0.055, 0.018],
      [0.051, 0.024],
      [0.046, 0.025],
      [0.043, 0.021],
      [0.042, 0.004],
      [0.009, 0.004],
      [0.001, 0.004],
    ]
    surface(
      m,
      26,
      profile.length - 1,
      (u, v) => {
        const [w, h] = profile[Math.round(v * (profile.length - 1))]
        return [0.043 + w * Math.cos(u * tau), 0.332 + h, z + w * Math.sin(u * tau)]
      },
      0x35383d,
      23,
      true,
    )
    padded(m, [0.043, 0.337, z], [0.041, 0.004, 0.041], black, 23, 0.96, undefined, 12)
  }
  padded(m, [-0.069, 0.346, -0.186], [0.047, 0.036, 0.093], grey, 23, 0.525)
  sweep(
    m,
    [
      [-0.069, 0.345, -0.21, 0.028],
      [-0.069, 0.369, -0.153, 0.026],
      [-0.07, 0.395, -0.077, 0.019],
      [-0.07, 0.431, 0.044, 0.017],
      [-0.07, 0.432, 0.056, 0.014],
      [-0.07, 0.434, 0.059, 0.006],
    ],
    black,
    23,
    14,
    [1, 0, 0],
    0.717,
  )
  padded(m, [-0.07, 0.435, 0.06], [0.008, 0.008, 0.014], satin, 13, 0.62, undefined, 12)
}
