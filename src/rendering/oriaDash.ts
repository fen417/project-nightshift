import { clamp, mix } from '../../shared/roads'
import type { Batch, Point } from './geometry'
import { displays } from './cabinLayout'
import { black, button, hazard, ring } from './dashControls'
import { panel, padded, surface, sweep, type Joint } from './trimGeometry'
import { aluminium, espresso, ice, showroom, thread, walnut } from './oriaCabin'

const rubber = 0x191617,
  cover = 0x412f2a,
  steel = 0x847c75,
  tau = Math.PI * 2
const ease = (x: number) => clamp(x) ** 2 * (3 - 2 * clamp(x))

function dashPad(m: Batch) {
  const hood = (x: number) => ease((0.234 - Math.abs(x + 0.405)) / 0.062)
  const screen = (x: number) => ease((0.222 - Math.abs(x)) / 0.054)
  const top = (x: number) =>
    0.87 + (0.075 - 0.019 * ((x + 0.405) / 0.2) ** 2) * hood(x) + 0.085 * screen(x) - 0.015 * x * x
  const front = (x: number) => 0.431 + 0.084 * x * x - 0.073 * hood(x) - 0.064 * screen(x)
  const deck = (u: number, t: number, h = 0): Point => {
    const x = (2 * u - 1) * 0.784
    return [
      x,
      mix(top(x), 0.891 - 0.031 * x * x, ease(t)) + 0.011 * Math.sin(Math.PI * t) + h,
      mix(front(x), 1.074, t),
    ]
  }
  surface(m, 68, 10, deck, cover, 30)
  const lip = [
    [0, 0],
    [-0.014, -0.004],
    [-0.02, -0.013],
    [-0.014, -0.022],
    [0.068, -0.026],
  ]
  surface(
    m,
    68,
    lip.length - 1,
    (u, v) => {
      const [d, h] = lip[Math.round(v * (lip.length - 1))]
      const [x, y, z] = deck(u, 0, h)
      return [x, y, z + d]
    },
    cover,
  )
  const face = [
    [0.461, 0.829],
    [0.436, 0.809],
    [0.422, 0.741],
    [0.435, 0.697],
    [0.452, 0.56],
    [0.484, 0.498],
    [0.649, 0.462],
    [0.72, 0.269],
  ]
  surface(
    m,
    64,
    face.length - 1,
    (u, v) => {
      const x = (2 * u - 1) * 0.782,
        j = Math.round(v * (face.length - 1))
      const [z, y] = face[j]
      return [
        x,
        j === 0 ? top(x) - 0.026 : y,
        j === 0 ? front(x) + 0.068 : z + 0.067 * x * x + 0.063 * hood(x),
      ]
    },
    cover,
  )
  // One stitch contour over the passenger fascia and the crest of the binnacle.
  if (showroom(m)) {
    for (const row of [0.013, 0.021]) {
      const p = (i: number) => deck(0.021 + (i * 0.958) / 142, row, 0.0015)
      for (let i = 0; i < 142; i++) m.beam(p(i), p(i + 0.63), 0.00077, thread, 23)
    }
  }
  for (const s of [-1, 1]) {
    surface(
      m,
      22,
      2,
      (u, v) => deck(0.5 + s * (0.012 + 0.411 * u), 0.845 - 0.027 * u + 0.039 * v, 0.002),
      black,
      0,
    )
    const vent = (u: number, v: number) => deck(0.5 + s * (0.395 + 0.057 * u), 0.16 + 0.108 * v, 0.0025)
    surface(m, 7, 5, vent, black, 0)
    if (showroom(m))
      for (let i = 0; i < 6; i++) m.beam(vent((i + 0.5) / 6, 0), vent((i + 0.5) / 6, 1), 0.0033, rubber)
    padded(m, [s * 0.712, 0.762, 0.512], [0.067, 0.097, 0.084], cover, 23, 0.41)
    surface(
      m,
      8,
      7,
      (u, v) => [s * (0.654 + 0.103 * u), 0.495 + 0.33 * v, 0.468 + 0.203 * (1 - v) + 0.04 * u],
      espresso,
    )
  }
  surface(m, 21, 4, (u, v) => deck(0.381 + 0.238 * u, 0.532 + 0.164 * v, 0.002), 0x281f1c, 31)
}

function rail(m: Batch, start: number, end: number) {
  const edge = (u: number, v: number, h = 0): Point => {
    const x = mix(start, end, u)
    return [
      x,
      0.696 + 0.039 * Math.abs(x) + 0.008 * x * x + v * 0.081,
      0.381 + 0.098 * x * x + 0.032 * (v - 0.49) ** 2 - h,
    ]
  }
  surface(m, 24, 8, edge, walnut, 29.29)
  for (const [v, h, r, c, k] of [
    [0, 0, 0.004, aluminium, 29],
    [1, 0, 0.0034, aluminium, 29],
    [-0.076, 0.001, 0.0021, ice, 3],
  ]) {
    sweep(
      m,
      Array.from({ length: 23 }, (_, i): Joint => [...edge(i / 22, v, h), r]),
      c,
      k,
      6,
    )
  }
  for (const v of [0, 1]) surface(m, 24, 1, (u, t) => edge(u, v, -t * 0.069), espresso)
}

function outlet(m: Batch, x: number, y: number, z: number, w: number, h: number) {
  panel(m, [x, y, z], w + 0.013, h + 0.013, 0.066, 0.012, rubber)
  panel(m, [x, y, z - 0.002], w + 0.006, h + 0.006, 0.006, 0.008, aluminium, 29)
  panel(m, [x, y, z - 0.004], w, h, 0.006, 0.006, black)
  for (let j = -1; j <= 1; j++) {
    const a = y + j * h * 0.254
    m.box([x, a, z - 0.008], w - 0.002, 0.0044, 0.011, 0x373434)
    m.box([x, a + 0.0011, z - 0.014], w - 0.005, 0.0017, 0.0017, steel, 29)
  }
  padded(m, [x, y - 0.001, z - 0.014], [0.023, 0.005, 0.005], black, 23, 0.42, undefined, 12)
  m.box([x, y, z - 0.019], 0.039, 0.003, 0.002, aluminium, 29)
}

function airControl(m: Batch, x: number, y: number, z: number) {
  const r = 0.028
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [1.1, 0.031],
      [1.11, 0.004],
      [1.07, 0],
      [0.83, 0],
    ],
    rubber,
  )
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [0.987, 0.009],
      [0.971, -0.009],
      [0.91, -0.012],
      [0.817, -0.011],
    ],
    aluminium,
    29,
    36,
  )
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [0.827, -0.01],
      [0.77, -0.013],
      [0.001, -0.013],
    ],
    0x17191f,
  )
  if (!showroom(m)) return
  for (let j = 0; j < 36; j++) {
    const a = (j * tau) / 36
    const p = (k: number, d: number): Point => [x + r * k * Math.cos(a), y + r * k * Math.sin(a), z + d]
    m.beam(p(0.987, 0), p(0.987, -0.009), 0.0009, steel, 29)
    if (j % 3 === 0 && j !== 27)
      m.beam(p(0.56, -0.0134), p(0.69, -0.0134), 0.0011, j === 24 ? 0x49aeff : j === 30 ? 0xff462d : ice, 3)
  }
  m.box([x, y + 0.017, z - 0.0137], 0.002, 0.009, 0.001, ice, 3)
}

function stack(m: Batch) {
  const { x, y, z, w, h } = displays('sedan').radio
  const rows = [
    [0.183, 0.918, 0.381],
    [0.186, 0.898, 0.368],
    [0.183, 0.75, 0.362],
    [0.181, 0.678, 0.359],
    [0.172, 0.59, 0.349],
    [0.161, 0.557, 0.337],
    [0.145, 0.521, 0.328],
  ]
  const wall = (u: number, j: number): Point => {
    const [width, a, b] = rows[j],
      q = 2 * u - 1
    return [q * width, a, b + 0.059 * Math.abs(q) ** 15]
  }
  surface(m, 32, 6, (u, v) => wall(u, Math.round(v * 6)), walnut, 29.29)
  for (const s of [-1, 1])
    sweep(
      m,
      rows
        .slice(0, -1)
        .map(([a, b, c]): Joint => [
          s * (b < 0.56 ? a - 0.001 : a - 0.01),
          b,
          c + (b < 0.56 ? 0 : 0.013),
          0.004,
          0.012,
        ]),
      aluminium,
      29,
      7,
      [1, 0, 0],
    )
  for (const [dw, dh, d, r, c, k] of [
    [0.052, 0.039, 0.009, 0.023, cover, 23],
    [0.036, 0.024, 0.004, 0.014, steel, 29],
    [0.031, 0.019, 0.001, 0.011, black, 23],
  ])
    panel(m, [x, y, z + d], w + dw, h + dh, 0.078, r, c, k)
  panel(m, [0, 0.712, 0.349], 0.351, 0.067, 0.063, 0.012, rubber)
  for (const s of [-1, 1]) outlet(m, s * 0.094, 0.713, 0.347, 0.128, 0.044)
  panel(m, [0, 0.712, 0.338], 0.041, 0.049, 0.02, 0.006, 0x222227)
  hazard(m, 0, 0.714, 0.336, true)
  panel(m, [0, 0.64, 0.343], 0.318, 0.054, 0.031, 0.025, rubber)
  for (const s of [-1, 1]) airControl(m, s * 0.121, 0.64, 0.332)
  for (const [i, text] of ['A/C', 'AUTO', 'REAR'].entries())
    button(m, (i - 1) * 0.056, 0.639, 0.336, 0.054, 0.026, [text, ice], 0x1b1c20)
  panel(m, [0, 0.579, 0.329], 0.197, 0.041, 0.041, 0.02, black)
  for (const [i, text] of ['P )))', 'DRIVE', '△'].entries())
    button(m, (i - 1) * 0.064, 0.579, 0.324, i === 1 ? 0.073 : 0.049, 0.028, [text, ice], 0x242528)
}

export function oriaDash(m: Batch) {
  dashPad(m)
  rail(m, 0.158, 0.757)
  rail(m, -0.757, -0.593)
  const { x, y, z, w, h } = displays('sedan').cluster
  panel(m, [x, y, z + 0.007], w + 0.065, h + 0.044, 0.111, 0.048, espresso)
  panel(m, [x, y, z + 0.004], w + 0.037, h + 0.027, 0.086, 0.039, rubber)
  panel(m, [x, y, z + 0.001], w + 0.023, h + 0.013, 0.038, 0.022, black)
  // Physical satin rings overlap the live dials only beyond their printed scales.
  for (const s of [-1, 1]) {
    ring(
      m,
      x + s * w * 0.295,
      y,
      z,
      h * 0.469,
      [
        [1.055, 0.01],
        [1.026, -0.006],
        [1.007, -0.008],
        [0.978, -0.006],
        [0.967, 0.001],
      ],
      steel,
      29,
      48,
    )
    outlet(m, s * 0.665, 0.768, 0.399, 0.122, 0.062)
  }
  stack(m)
  // The clock face shares the 64px dial at the end of the keycap atlas.
  ring(
    m,
    0.44,
    0.755,
    0.393,
    0.031,
    [
      [1.11, 0.044],
      [1.11, 0],
      [1.01, -0.004],
      [0.91, 0],
      [0.01, 0.002],
    ],
    black,
    23,
    40,
  )
  ring(
    m,
    0.44,
    0.755,
    0.393,
    0.031,
    [
      [1.09, 0.002],
      [1.058, -0.005],
      [0.947, -0.005],
      [0.916, -0.001],
    ],
    aluminium,
    29,
    40,
  )
  padded(m, [-0.416, 0.584, 0.522], [0.239, 0.131, 0.089], cover, 23, 0.45)
  panel(m, [0.44, 0.605, 0.429], 0.506, 0.196, 0.106, 0.029, black)
  panel(m, [0.44, 0.605, 0.424], 0.495, 0.185, 0.079, 0.024, espresso)
  panel(m, [0.44, 0.649, 0.415], 0.11, 0.037, 0.019, 0.011, rubber)
  panel(m, [0.44, 0.655, 0.409], 0.104, 0.015, 0.011, 0.006, aluminium, 29)
}
