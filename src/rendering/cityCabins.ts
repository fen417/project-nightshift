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
  panel(m, [x, 0.783, 0.39], 0.438, 0.205, 0.092, 0.071, 0x171a1f)
  panel(m, [x, 0.783, 0.384], 0.428, 0.196, 0.087, 0.069, edge)
  for (const s of [-1, 1]) {
    const a = x + s * 0.16
    panel(m, [a, 0.781, 0.374], 0.09, 0.177, 0.062, 0.044, 0x34363a)
    panel(m, [s * 0.673, 0.769, 0.436], 0.104, 0.188, 0.077, 0.051, edge)
    panel(m, [s * 0.679, 0.769, 0.431], 0.09, 0.178, 0.055, 0.044, 0x2c3035)
    for (const k of [-1, 1]) {
      roundVent(m, a, 0.781 + k * 0.042, 0.36, 0.0323, false, s * 0.344)
      roundVent(m, s * 0.678, 0.769 + k * 0.043, 0.416, 0.033, false, -s * 1.195)
    }
    for (const v of [a + s * 0.043, s * 0.633]) {
      const z = Math.abs(v) > 0.43 ? 0.424 : 0.369
      panel(m, [v, 0.783, z], 0.012, 0.047, 0.033, 0.004, black, 0)
      for (let i = 0; i < 5; i++)
        m.box([v, 0.77 + i * 0.006, z - 0.002], 0.008, 0.002, 0.005, i === 2 ? 0xbcc1c8 : 0x40444b, 13)
    }
  }
  panel(m, [x, 0.776, 0.377], 0.223, 0.135, 0.039, 0.011, 0x101216)
  panel(m, [x, 0.776, 0.374], 0.216, 0.13, 0.012, 0.009, 0x232529)
  panel(m, [x, 0.788, 0.371], 0.194, 0.048, 0.01, 0.004, black, 0)
  coinSlot(m, x, 0.825, 0.372, 0.184)
  hazard(m, x, 0.862, 0.382, true)
  for (const s of [-1, 1]) {
    button(m, x + s * 0.064, 0.862, 0.379, 0.081, 0.023, 0, edge)
    if (s < 0) coinSlot(m, x + s * 0.064, 0.861, 0.375, 0.065)
    else m.box([x + 0.064, 0.862, 0.378], 0.018, 0.0017, 0.001, 0xbec1c6, 23)
    rotary(m, x + s * 0.089, 0.728, 0.375, 0.011, graphite, 0xb4b3ac, red)
  }
  for (let i = 0; i < 6; i++) button(m, x - 0.08 + 0.032 * i, 0.757, 0.366, 0.03, 0.011, [String(i + 1), red])
  for (let i = 0; i < 4; i++)
    button(m, x - 0.048 + 0.032 * i, 0.737, 0.366, 0.03, 0.014, [['FM', 'AM', 'CD', 'AUX'][i], red])
  for (const s of [-1, 1])
    button(m, x + s * 0.047, 0.719, 0.367, 0.047, 0.009, [s < 0 ? 'SCAN' : 'SOUND', red])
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
  panel(m, [x, 0.654, 0.393], 0.185, 0.035, 0.021, 0.009, black)
  for (let i = -1; i <= 1; i++) {
    climate(m, x + i * 0.074, 0.605, 0.381, 0.025, red)
    if (i) button(m, x + 0.09 * i, 0.653, 0.389, 0.016, 0.018, red)
  }
  padded(m, [x, 0.637, 0.465], [0.135, 0.115, 0.052], 0x282b30, 23, 0.38)
  panel(m, [x, 0.539, 0.386], 0.19, 0.049, 0.021, 0.009, black, 0)
  panel(m, [x, 0.516, 0.38], 0.186, 0.008, 0.018, 0.003, edge)
  panel(m, [0.443, 0.627, 0.443], 0.369, 0.146, 0.045, 0.024, 0x272a30)
  panel(m, [0.342, 0.664, 0.435], 0.105, 0.042, 0.021, 0.015, 0x12151a)
  button(m, 0.326, 0.663, 0.43, 0.048, 0.028, 0, 0x333639)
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
