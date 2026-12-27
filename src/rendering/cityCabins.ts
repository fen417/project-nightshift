import { printKey } from './keycaps'
import { Batch, type Point } from './geometry'
import { padded, panel, surface, sweep } from './trimGeometry'
import { black, button, climate, graphite, hazard, rotary, roundVent, satin, slotVent } from './dashControls'
import type { Shape } from './cabinLayout'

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
  const x = 0.018,
    silver = 0xadb2b3,
    edge = 0x626d78,
    white = 0xcbdacb
  stack(
    m,
    x,
    [
      [0.835, 0.15, 0.498],
      [0.859, 0.15, 0.477],
      [0.861, 0.15, 0.449],
      [0.854, 0.151, 0.414],
      [0.829, 0.151, 0.38],
      [0.78, 0.148, 0.37],
      [0.681, 0.138, 0.351],
      [0.604, 0.13, 0.343],
      [0.538, 0.122, 0.35],
      [0.512, 0.12, 0.352],
      [0.495, 0.119, 0.337],
      [0.463, 0.113, 0.16],
      [0.447, 0.111, 0.111],
      [0.412, 0.108, 0.101],
      [0.371, 0.095, 0.146],
    ],
    silver,
    29,
  )
  for (const s of [-1, 1]) {
    padded(m, [s * 0.67, 0.749, 0.478], [0.063, 0.087, 0.053], 0x373941, 23, 0.39)
    padded(m, [x + s * 0.172, 0.76, 0.466], [0.043, 0.095, 0.065], 0x24272c, 23, 0.436)
    slotVent(m, x + s * 0.176, 0.768, 0.386, 0.048, 0.136, true)
    slotVent(m, s * 0.675, 0.755, 0.409, 0.068, 0.124, true)
    button(m, x + s * 0.176, 0.685, 0.38, 0.042, 0.013, white)
    for (let j = 0; j < 3; j++)
      button(
        m,
        x + s * 0.099,
        0.589 + j * 0.023,
        0.339,
        0.038,
        0.017,
        [(s === 1 ? ['A/C', 'AUTO', 'OFF'] : ['MODE', 'FRONT', 'REAR'])[j], white],
        0x46494e,
      )
    rotary(m, x + s * 0.108, 0.785, 0.362, 0.019, 0x838b8e, 0xc8cbca)
    for (let j = 0; j < 2; j++)
      button(
        m,
        x + s * 0.107,
        0.734 + j * 0.019,
        0.35,
        0.036,
        0.012,
        [(s < 0 ? ['AM', 'FM'] : ['CD', 'AUX'])[j], 0x202329],
        edge,
      )
  }
  for (const s of [-1, 1]) {
    const u = x + s * 0.14
    sweep(
      m,
      [
        [u, 0.851, 0.414, 0.0026],
        [u, 0.803, 0.378, 0.0026],
        [x + s * 0.133, 0.686, 0.353, 0.0026],
        [x + s * 0.124, 0.609, 0.345, 0.0026],
        [x + s * 0.114, 0.514, 0.354, 0.0026],
      ],
      0x8a9095,
      29,
      8,
    )
  }
  panel(m, [x, 0.84, 0.375], 0.198, 0.028, 0.031, 0.005, graphite)
  hazard(m, x, 0.84, 0.371)
  for (const s of [-1, 1]) button(m, x + s * 0.06, 0.84, 0.372, 0.07, 0.023, 0, 0x474c53)
  panel(m, [x, 0.755, 0.352], 0.162, 0.108, 0.028, 0.011, edge, 29)
  panel(m, [x, 0.776, 0.349], 0.125, 0.048, 0.009, 0.004, 0x304247)
  coinSlot(m, x, 0.738, 0.346, 0.146)
  for (let i = 0; i < 6; i++)
    button(m, x - 0.062 + i * 0.025, 0.715, 0.345, 0.022, 0.014, [String(i + 1), white])
  panel(m, [x, 0.612, 0.338], 0.15, 0.094, 0.024, 0.008, edge, 29)
  panel(m, [x, 0.633, 0.336], 0.138, 0.038, 0.014, 0.004, 0x25373c)
  rotary(m, x, 0.588, 0.331, 0.02, silver, 0xc4ccca)
  for (const s of [-1, 1])
    button(m, x + s * 0.047, 0.587, 0.332, 0.045, 0.018, [s > 0 ? 'TEMP +' : 'TEMP −', white])
  // Raised gear gate with the guide positions inset in the silver surround.
  padded(m, [x, 0.479, 0.232], [0.087, 0.009, 0.093], black, 23, 0.364, ([a, b, c], _, __, w) => [
    a,
    b + 0.017 * w,
    c,
  ])
  for (let j = -1; j <= 1; j++) {
    const offset = j * 0.016
    m.box([x + 0.012 + offset, 0.489 + 0.003 * j, 0.214 + 0.023 * j], 0.025, 0.006, 0.03, 0x333a41, 23)
  }
  for (let i = 0; i < 4; i++) {
    const gz = 0.178 + i * 0.032,
      gy = 0.491 + 0.183 * (gz - 0.232)
    printKey(m, 'DNRP'[i], x - 0.06, gy, gz, 0.022, 0.02, 0xe1ecf5, 0x121619, 1.39)
  }
  sweep(
    m,
    [
      [x + 0.017, 0.469, 0.229, 0.014],
      [x + 0.017, 0.523, 0.216, 0.014],
      [x + 0.017, 0.562, 0.182, 0.013],
    ],
    satin,
    13,
    14,
    [1, 0, 0],
  )
  padded(m, [x + 0.017, 0.58, 0.173], [0.035, 0.049, 0.046], 0x26292e, 23, 0.752)
  padded(m, [x + 0.017, 0.593, 0.163], [0.031, 0.033, 0.04], 0x35393f, 23, 0.65)
  padded(m, [x + 0.017, 0.615, 0.167], [0.023, 0.011, 0.031], 0x8d949c, 29, 0.693, undefined, 12)
  // A shallow third compartment above the audio panel, with a pull on
  // the leading edge of its lid.
  padded(m, [x, 0.86, 0.53], [0.144, 0.012, 0.093], 0x20242a, 23, 0.31)
  padded(m, [x, 0.866, 0.529], [0.14, 0.009, 0.092], 0x51555b, 23, 0.31)
  padded(m, [x, 0.873, 0.474], [0.024, 0.004, 0.008], 0x30343a, 23, 0.46, undefined, 12)
  // Both glove compartments sweep across to the passenger vent. The
  // deep shadow under the upper one runs into the middle controls.
  const glove = (u: number, t: number): Point => [
    0.222 + 0.413 * u,
    0.701 + 0.148 * t + 0.007 * u,
    0.43 + 0.029 * u * u + 0.016 * t * t,
  ]
  surface(m, 24, 10, glove, 0x42464c)
  for (const end of [0, 1])
    sweep(
      m,
      Array.from({ length: 21 }, (_, i) => [...glove(i / 20, end), end ? 0.0013 : 0.0034]),
      0x202329,
      23,
      6,
    )
  padded(m, [0.431, 0.696, 0.484], [0.217, 0.02, 0.054], 0x171b20, 23, 0.38)
  padded(m, [0.293, 0.694, 0.429], [0.039, 0.008, 0.008], 0x36393d, 23, 0.36)
  padded(m, [0.442, 0.602, 0.505], [0.236, 0.073, 0.087], 0x42464b, 23, 0.43, ([x, y, z], u, v) => [
    x,
    y,
    z + 0.019 * u + 0.015 * v * v,
  ])
  panel(m, [0.439, 0.541, 0.435], 0.349, 0.087, 0.067, 0.031, 0x303236)
  panel(m, [0.44, 0.558, 0.432], 0.109, 0.021, 0.014, 0.008, 0x141619)
  button(m, 0.44, 0.552, 0.425, 0.092, 0.013, 0, edge)
  for (const s of [-1, 1]) {
    const k = x + s * 0.178
    padded(m, [k, 0.641, 0.44], [0.057, 0.086, 0.048], 0x2c3037, 23, 0.5)
    rotary(m, k, 0.626, 0.391, 0.024, 0x202328, satin)
    if (s < 0) printKey(m, 'START', k, 0.626, 0.369, 0.033, 0.012, white, 0x191d23)
    else m.box([k, 0.626, 0.369], 0.011, 0.003, 0.002, 0x7c858e, 23)
  }
  button(m, x, 0.423, 0.093, 0.042, 0.024, ['Es', white])
}

export function cityCabin(m: Batch, shape: Shape) {
  if (shape === 'volf') plus(m)
  else van(m)
}
