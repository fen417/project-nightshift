import { printKey } from './keycaps'
import { Batch, type Point } from './geometry'
import { padded, panel, surface, sweep } from './trimGeometry'
import { black, button, climate, graphite, hazard, rotary, roundVent, satin, slotVent } from './dashControls'
import { displays, type Shape } from './cabinLayout'

type Station = [number, number, number] // height, half width, depth
// A continuous fascia with radiused returns. Stations include the flare into
// the pad at the top and, on the seven-seater, the projecting gear console.
function stack(m: Batch, x: number, stations: Station[], color: number, material = 23) {
  const cross = [
    [-1, 0.101],
    [-1, 0.021],
    [-0.988, 0.013],
    [-0.956, 0.007],
    [-0.9, 0.004],
    [-0.68, 0.002],
    [0, 0],
    [0.68, 0.002],
    [0.9, 0.004],
    [0.956, 0.007],
    [0.988, 0.013],
    [1, 0.021],
    [1, 0.101],
  ]
  surface(
    m,
    cross.length - 1,
    stations.length - 1,
    (u, v) => {
      const [h, w, z] = stations[Math.round(v * (stations.length - 1))]
      const [a, d] = cross[Math.round(u * (cross.length - 1))]
      return [x + w * a, h, z + d]
    },
    color,
    material,
  )
}

function coinSlot(m: Batch, x: number, y: number, z: number, w: number) {
  panel(m, [x, y, z], w, 0.009, 0.01, 0.004, black, 0)
  m.box([x, y - 0.004, z - 0.0003], w * 0.97, 0.0013, 0.001, 0x75787f, 13)
}

function plus(m: Batch) {
  // Four central vents in one continuous capsule, plus two at each end.
  const x = 0.015,
    edge = 0x404248,
    red = 0xcd4338
  // Roll the soft-touch dashboard over the projection of the nav unit.
  padded(
    m,
    [x, 0.793, 0.503],
    [0.238, 0.114, 0.128],
    0x37393e,
    23,
    0.47,
    ([a, b, c], u, _, w) => [a, b - 0.018 * u ** 4 - 0.022 * Math.max(0, w), c + 0.034 * u ** 4],
    32,
  )
  panel(m, [x, 0.783, 0.39], 0.45, 0.215, 0.11, 0.074, 0x171a1f)
  panel(m, [x, 0.783, 0.384], 0.442, 0.207, 0.087, 0.07, edge)
  for (const s of [-1, 1]) {
    const a = x + s * 0.16
    panel(m, [a, 0.781, 0.374], 0.09, 0.177, 0.062, 0.044, 0x34363a)
    panel(m, [s * 0.673, 0.769, 0.436], 0.104, 0.188, 0.077, 0.051, edge)
    panel(m, [s * 0.679, 0.769, 0.431], 0.09, 0.178, 0.055, 0.044, 0x2c3035)
    for (const k of [-1, 1]) {
      roundVent(m, a, 0.781 + k * 0.042, 0.36, 0.034, false, -s * 0.065)
      roundVent(m, s * 0.678, 0.769 + k * 0.043, 0.416, 0.034, false, s * 0.08)
    }
    for (const v of [a + s * 0.043, s * 0.633]) {
      const z = Math.abs(v) > 0.43 ? 0.424 : 0.369
      panel(m, [v, 0.783, z], 0.012, 0.047, 0.033, 0.004, black, 0)
      for (let i = 0; i < 5; i++)
        m.box([v, 0.77 + i * 0.006, z - 0.002], 0.008, 0.002, 0.005, i === 2 ? 0xbcc1c8 : 0x40444b, 13)
    }
  }
  // Double-DIN head unit. The buttons and the active glass are on distinct
  // levels, so the instrument texture stays clear of the surrounding bezel.
  panel(m, [x, 0.776, 0.377], 0.224, 0.142, 0.039, 0.011, black)
  panel(m, [x, 0.776, 0.373], 0.218, 0.136, 0.018, 0.01, 0x2d2e33)
  panel(m, [x, 0.78, 0.368], 0.157, 0.096, 0.018, 0.005, black)
  panel(m, [x, 0.78, 0.366], 0.15, 0.09, 0.008, 0.004, 0x47494b)
  coinSlot(m, x, 0.835, 0.371, 0.147)
  hazard(m, x, 0.865, 0.372, true)
  for (const s of [-1, 1]) {
    button(m, x + s * 0.063, 0.864, 0.375, 0.082, 0.027, 0, 0x292a30)
    if (s < 0) {
      for (const h of [0.859, 0.87]) coinSlot(m, x + s * 0.063, h, 0.373, 0.068)
    } else printKey(m, 'AIRBAG', x + 0.063, 0.864, 0.374, 0.048, 0.011, 0xadadae, 0x292a30)
    const a = x + s * 0.093
    rotary(m, a, 0.728, 0.371, 0.012, graphite, 0x9b9ca0, red)
    for (let i = 0; i < 5; i++)
      button(m, a, 0.752 + i * 0.018, 0.367, 0.024, 0.016, i === 4 ? [s < 0 ? 'FM' : 'CD', red] : red)
  }
  for (const [i, name] of ['NAV', 'MAP', 'TRAFFIC', 'SET'].entries())
    button(m, x + (i - 1.5) * 0.037, 0.721, 0.368, 0.034, 0.015, [name, 0xf99783])
  stack(
    m,
    x,
    [
      [0.698, 0.154, 0.447],
      [0.665, 0.132, 0.4],
      [0.582, 0.115, 0.385],
      [0.497, 0.103, 0.393],
      [0.433, 0.096, 0.407],
    ],
    0x282a2d,
  )
  padded(m, [x, 0.594, 0.469], [0.139, 0.118, 0.069], 0x2b2e32, 23, 0.45)
  panel(m, [x, 0.613, 0.386], 0.235, 0.128, 0.051, 0.018, 0x36373d)
  panel(m, [x, 0.654, 0.383], 0.211, 0.03, 0.021, 0.007, black)
  for (let i = -1; i <= 1; i++) {
    climate(m, x + i * 0.076, 0.593, 0.379, 0.024, red)
    for (const j of [-1, 1]) button(m, x + i * 0.063 + j * 0.015, 0.631, 0.38, 0.028, 0.012, red)
  }
  panel(m, [x, 0.527, 0.382], 0.201, 0.043, 0.038, 0.008, black, 0)
  panel(m, [x, 0.51, 0.375], 0.203, 0.009, 0.03, 0.004, edge)
  panel(m, [0.438, 0.592, 0.449], 0.475, 0.224, 0.12, 0.019, 0x191b20)
  panel(m, [0.438, 0.592, 0.444], 0.467, 0.218, 0.101, 0.019, 0x34373c)
  panel(m, [0.338, 0.647, 0.436], 0.141, 0.053, 0.024, 0.017, black)
  button(m, 0.313, 0.647, 0.43, 0.079, 0.041, 0, 0x404348)
  padded(m, [0.303, 0.647, 0.429], [0.012, 0.012, 0.003], 0x96999d, 13, 0.91, undefined, 12)
  m.box([0.303, 0.647, 0.425], 0.011, 0.002, 0.002, black)
  printKey(m, 'AIRBAG', 0.418, 0.741, 0.446, 0.047, 0.009, 0x77797a, 0x393b40)
  panel(m, [-0.652, 0.617, 0.445], 0.105, 0.089, 0.101, 0.026, graphite)
  rotary(m, -0.652, 0.617, 0.441, 0.031, black, graphite, red)
  for (let i = -2; i <= 2; i++) {
    m.box(
      [-0.652 + 0.04 * Math.sin(i * 0.65), 0.617 + 0.04 * Math.cos(i * 0.65), 0.443],
      0.005,
      0.004,
      0.002,
      0xcb7160,
      3,
    )
  }
}

function van(m: Batch) {
  const x = 0.013,
    silver = 0xacafb1,
    machined = 0xc1c4c7,
    dark = 0x242930,
    ink = 0xdfeae7
  const face = displays('verto')
  // The radio, climate module and gear surround share one silver pressing.
  // Return the lower wings all the way underneath the cantilevered shifter.
  stack(
    m,
    x,
    [
      [0.84, 0.148, 0.585],
      [0.879, 0.15, 0.532],
      [0.881, 0.15, 0.469],
      [0.868, 0.152, 0.405],
      [0.847, 0.153, 0.381],
      [0.824, 0.15, 0.371],
      [0.778, 0.148, 0.364],
      [0.692, 0.143, 0.351],
      [0.659, 0.14, 0.346],
      [0.565, 0.132, 0.33],
      [0.543, 0.128, 0.312],
      [0.531, 0.126, 0.281],
      [0.506, 0.125, 0.172],
      [0.477, 0.12, 0.097],
      [0.456, 0.115, 0.076],
      [0.43, 0.111, 0.076],
      [0.402, 0.103, 0.113],
      [0.389, 0.102, 0.151],
      [0.38, 0.105, 0.266],
      [0.323, 0.118, 0.417],
    ],
    silver,
    29,
  )
  // Instrument-panel tray with its own lid, hinge line and thumb release.
  padded(m, [x, 0.866, 0.542], [0.153, 0.021, 0.136], 0x20242a, 23, 0.356)
  padded(m, [x, 0.88, 0.539], [0.148, 0.016, 0.131], 0x383d43, 23, 0.355)
  padded(m, [x, 0.89, 0.451], [0.034, 0.008, 0.017], dark, 23, 0.52, undefined, 12)
  m.box([x, 0.896, 0.451], 0.039, 0.002, 0.004, 0x81878d, 13)
  panel(m, [x, 0.841, 0.369], 0.226, 0.036, 0.026, 0.007, black)
  hazard(m, x, 0.84, 0.363)
  for (const s of [-1, 1]) {
    button(m, x + s * 0.062, 0.841, 0.366, 0.079, 0.029, 0, 0x363c41)
    if (s > 0) printKey(m, 'AIRBAG', x + 0.062, 0.841, 0.365, 0.052, 0.0095, 0xadadab, 0x363c41)
    const u = x + s * 0.177
    padded(m, [u, 0.744, 0.453], [0.046, 0.11, 0.064], dark, 23, 0.38)
    slotVent(m, u, 0.773, 0.381, 0.048, 0.132, true, 0x22262c)
    button(m, u, 0.678, 0.38, 0.041, 0.012, 0x7f8589)
    for (let j = -4; j <= 4; j++) m.box([u + j * 0.003, 0.679, 0.378], 0.001, 0.008, 0.003, 0x909398, 23)
    // The outer vents have a silver lip, recessed vanes and a roller.
    padded(m, [s * 0.674, 0.759, 0.48], [0.071, 0.096, 0.063], 0x3e4449, 23, 0.42)
    slotVent(m, s * 0.674, 0.771, 0.408, 0.078, 0.118, false, 0x71797e)
    button(m, s * 0.674, 0.69, 0.41, 0.058, 0.014, 0x9c9c98)
    padded(m, [u, 0.623, 0.44], [0.051, 0.081, 0.054], 0x343940, 23, 0.49)
    rotary(m, u, 0.617, 0.38, 0.024, 0x1a1e24, satin)
    if (s < 0) printKey(m, 'START', u, 0.618, 0.359, 0.033, 0.012, ink, 0x1a1e24)
    else m.box([u, 0.617, 0.359], 0.018, 0.003, 0.002, 0x90969c, 23)
    sweep(
      m,
      [
        [x + s * 0.149, 0.852, 0.388, 0.002],
        [x + s * 0.144, 0.802, 0.37, 0.002],
        [x + s * 0.14, 0.702, 0.354, 0.002],
        [x + s * 0.131, 0.571, 0.336, 0.002],
        [x + s * 0.119, 0.524, 0.28, 0.002],
        [x + s * 0.111, 0.498, 0.167, 0.002],
        [x + s * 0.103, 0.463, 0.088, 0.002],
      ],
      0x81888d,
      29,
      7,
    )
  }
  // Factory CD deck. The upper and lower screens use separate windows of
  // the existing instrument atlas, even when the radio changes track.
  panel(m, [x, 0.754, 0.344], 0.266, 0.123, 0.039, 0.013, 0x737a7e, 29)
  panel(m, [x, 0.754, 0.342], 0.261, 0.119, 0.024, 0.011, silver, 29)
  const lcd = face.radio
  panel(m, [lcd.x, lcd.y, lcd.z + 0.003], lcd.w + 0.012, lcd.h + 0.01, 0.014, 0.005, graphite)
  coinSlot(m, x, 0.738, 0.34, 0.168)
  for (let i = 0; i < 6; i++)
    button(m, x - 0.074 + i * 0.0296, 0.716, 0.338, 0.027, 0.016, [String(i + 1), ink], dark)
  for (const s of [-1, 1]) {
    const u = x + s * 0.105
    rotary(m, u, 0.784, 0.34, 0.0185, 0x787e83, machined)
    for (const j of [-1, 0, 1]) {
      const label = s < 0 ? ['AM', 'FM', 'DISC'][j + 1] : ['TA', 'PTY', 'AUX'][j + 1]
      button(m, u, 0.735 + j * 0.019, 0.338, 0.033, 0.016, [label, 0x272a30], 0x9ea4aa)
    }
    button(m, x + s * 0.042, 0.802, 0.338, 0.078, 0.011, 0, 0x7c8388)
    m.box([x + s * 0.026, 0.802, 0.337], 0.012, 0.002, 0.002, 0x1f2327, 0)
  }
  panel(m, [x, 0.681, 0.341], 0.217, 0.005, 0.012, 0.002, 0x53595d)
  // Dual-zone climate controls, two rotary bezels and the central fan dial.
  panel(m, [x, 0.617, 0.322], 0.24, 0.099, 0.035, 0.017, 0x252a31)
  const climate = face.climate!
  panel(
    m,
    [climate.x, climate.y, climate.z + 0.002],
    climate.w + 0.01,
    climate.h + 0.01,
    0.012,
    0.005,
    0x435059,
  )
  for (const s of [-1, 1]) {
    const q = x + s * 0.092
    rotary(m, q, 0.627, 0.32, 0.022, 0x44494c, silver)
    for (let j = 0; j < 9; j++) {
      const a = Math.PI * (0.125 + j * 0.094)
      m.box(
        [q + 0.025 * Math.cos(a), 0.627 + 0.025 * Math.sin(a), 0.32],
        0.0026,
        0.004,
        0.003,
        j > 4 ? 0x7694b5 : 0xd5796c,
        3,
      )
    }
    printKey(m, 'TEMP', q, 0.628, 0.299, 0.028, 0.011, ink, 0x44494c)
    for (const j of [0, 1]) {
      const label = (s < 0 ? ['AUTO', 'OFF'] : ['A/C', 'MODE'])[j]
      button(m, x + s * (0.038 + 0.046 * j), 0.586, 0.318, 0.042, 0.018, [label, ink], 0x3d4146)
    }
    button(m, x + s * 0.063, 0.552, 0.317, 0.079, 0.019, [s < 0 ? 'FRONT' : 'REAR', 0x242829], 0x858e93)
  }
  rotary(m, x, 0.587, 0.316, 0.015, 0x3c4248, satin, ink)
  // Two hinged storage bins. The leading edge is swept towards the door.
  const glove = (u: number, t: number): Point => [
    0.222 + 0.407 * u,
    0.693 + 0.143 * t + 0.006 * u,
    0.424 + 0.025 * u * u + 0.015 * t * t,
  ]
  surface(m, 24, 12, glove, 0x43474c)
  for (const end of [0, 1]) {
    sweep(
      m,
      Array.from({ length: 25 }, (_, i) => [...glove(i / 24, end), end ? 0.0018 : 0.0038]),
      black,
      23,
      6,
    )
    const p = glove(end, 0)
    m.beam(p, glove(end, 1), 0.0023, dark, 23)
  }
  printKey(m, 'SRS AIRBAG', 0.491, 0.792, 0.437, 0.068, 0.009, 0x787e81, 0x41464b)
  padded(m, [0.423, 0.684, 0.467], [0.214, 0.022, 0.051], 0x11171c, 23, 0.396, ([x, y, z], u) => [
    x,
    y,
    z + 0.022 * u,
  ])
  padded(m, [0.29, 0.688, 0.402], [0.045, 0.009, 0.008], 0x6f767b, 29, 0.414, undefined, 12)
  padded(m, [0.44, 0.59, 0.523], [0.231, 0.088, 0.099], 0x737474, 23, 0.469, ([x, y, z], u, v) => [
    x,
    y,
    z + 0.023 * u + 0.013 * v * v,
  ])
  panel(m, [0.437, 0.562, 0.402], 0.336, 0.103, 0.076, 0.032, 0x65686b)
  panel(m, [0.437, 0.579, 0.399], 0.113, 0.023, 0.014, 0.008, 0x141619)
  button(m, 0.437, 0.573, 0.392, 0.097, 0.014, 0, 0x888d91)
  panel(m, [-0.635, 0.605, 0.442], 0.157, 0.095, 0.104, 0.022, 0x616569)
  for (let i = -1; i <= 1; i++) button(m, -0.638 + 0.042 * i, 0.616, 0.434, 0.036, 0.029, 0x959da2)
  // Carpeted toe boards cover the gap to the wheel liners and centre box.
  for (const s of [-1, 1])
    surface(
      m,
      12,
      5,
      (u, v) => [s * (0.09 + 0.633 * u), 0.205 + 0.371 * v, 0.846 - 0.239 * v + 0.018 * u],
      0x2a2c2f,
      28,
    )
}

export function cityCabin(m: Batch, shape: Shape) {
  if (shape === 'volf') plus(m)
  else van(m)
}
