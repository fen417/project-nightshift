import { Batch, type Point } from './geometry'
import { displays, type Shape } from './cabinLayout'
import { padded, panel, surface, sweep, type Joint } from './trimGeometry'
import {
  black,
  button,
  climate,
  graphite,
  hazard,
  ring,
  rotary,
  roundVent,
  satin,
  slotVent,
} from './dashControls'
import { printKey } from './keycaps'

const steel = 0x939ba2
const pewter = 0x505865
const ebony = 0x161b22

function display(m: Batch, shape: Shape, frame: number) {
  const { x, y, z, w, h, yaw = 0 } = displays(shape).radio
  const first = m.pos.length
  const radius = shape === 'hatch' ? 0.027 : shape === 'suv' ? 0.019 : 0.012
  panel(m, [x, y, z + 0.01], w + 0.052, h + 0.046, 0.115, radius, frame)
  panel(m, [x, y, z + 0.006], w + 0.029, h + 0.026, 0.013, 0.011, pewter, 29)
  panel(m, [x, y, z + 0.002], w + 0.021, h + 0.017, 0.009, 0.008, black)
  if (!yaw) return
  // Transform the complete bezel, including its lighting normals, about the
  // same hinge as the LCD. The three driver-facing consoles have their own yaw.
  for (const data of [m.pos, m.norm]) {
    const ox = data === m.pos ? x : 0,
      oz = data === m.pos ? z : 0
    for (let i = first; i < data.length; i += 3) {
      const a = data[i] - ox,
        b = data[i + 2] - oz
      data[i] = ox + a * Math.cos(yaw) + b * Math.sin(yaw)
      data[i + 2] = oz + b * Math.cos(yaw) - a * Math.sin(yaw)
    }
  }
}

function switchbank(m: Batch, x: number, y: number, z: number, span: number, trim: number, labels: string[]) {
  const gap = span / labels.length
  panel(m, [x, y, z + 0.005], span + 0.013, 0.036, 0.031, 0.009, black)
  for (const [j, k] of labels.entries()) {
    const a = x + gap * (j - (labels.length - 1) * 0.5)
    button(m, a, y, z, gap - 0.003, 0.026, [k, j === 1 ? trim : 0xbac2cc], 0x24292f)
    if (j === 1) m.box([a, y - 0.01, z - 0.001], gap * 0.35, 0.0018, 0.002, trim, 3)
  }
}

function roundOutlet(m: Batch, x: number, y: number, r: number, trim: number, fan = false) {
  const z = Math.abs(x) > 0.56 ? 0.413 : 0.391
  padded(m, [x, y, z + 0.062], [r * 1.37, r * 1.37, 0.049], graphite, 23, 0.791)
  roundVent(m, x, y, z, r, false, Math.sign(x) * 0.336)
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [1.16, 0.009],
      [1.135, 0.005],
      [1.087, 0.004],
    ],
    trim,
    29,
  )
  if (fan) {
    for (let j = 0; j < 9; j++) {
      const a = (j / 9) * 2 * Math.PI
      const blade = (t: number, o: number, d: number): Point => [
        x + Math.cos(a + o) * t * r,
        y + Math.sin(a + o) * t * r,
        z + d,
      ]
      m.quad(
        blade(0.2, 0, 0),
        blade(0.87, 0.245, 0.001),
        blade(0.9, 0.341, -0.001),
        blade(0.15, 0.27, -0.002),
        pewter,
        29,
      )
    }
    rotary(m, x, y, z + 0.008, 0.013, ebony, steel)
  }
}

function faceRail(
  m: Batch,
  from: number,
  to: number,
  y: number,
  h: number,
  z: number,
  color: number,
  trim: number,
  kind = 23,
) {
  // Curved fascia rolls into a metal reveal along the lower edge.
  const face = (u: number, t: number, offset = 0): Point => [
    from + (to - from) * u,
    y + h * t + 0.019 * u * u,
    z + 0.024 * u * u - 0.01 * Math.sin(t * Math.PI) - offset,
  ]
  surface(m, 30, 8, (u, v) => face(u, v), color, kind)
  for (const [v, r, material, ink] of [
    [0, 0.004, 13, steel],
    [0.118, 0.00195, 3, trim],
    [1, 0.002, 29, pewter],
  ]) {
    const line = Array.from({ length: 27 }, (_, i): Joint => [...face(i / 26, v, 0.0013), r])
    sweep(m, line, ink, material, 6)
  }
  for (const end of [0, 1]) {
    surface(
      m,
      8,
      1,
      (t, v) => {
        const [x, y, z] = face(end, t)
        return [x, y, z + 0.084 * v]
      },
      graphite,
    )
  }
}

function spine(m: Batch, x: number, y: number, half: number, skin: number, kind = 23) {
  const rows = [
    [Math.min(y - 0.053, 0.824), 0.478, half * 0.865],
    [y - 0.011, 0.433, half * 0.943],
    [y - 0.027, 0.393, half],
    [0.698, 0.378, half],
    [0.582, 0.374, half * 0.932],
    [0.53, 0.326, half * 0.894],
    [0.474, 0.222, 0.113],
    [0.43, 0.19, 0.107],
  ]
  const arc = [
    [-1, 0.052],
    [-1, 0.021],
    [-0.98, 0.01],
    [-0.94, 0.003],
    [-0.87, 0.001],
    [0, 0],
    [0.87, 0.001],
    [0.94, 0.003],
    [0.98, 0.01],
    [1, 0.021],
    [1, 0.052],
  ]
  surface(
    m,
    arc.length - 1,
    rows.length - 1,
    (u, v) => {
      const [y, z, hw] = rows[Math.round(v * (rows.length - 1))]
      const [w, d] = arc[Math.round(u * (arc.length - 1))]
      return [x + w * hw, y, z + d]
    },
    skin,
    kind,
  )
  for (const s of [-1, 1]) {
    const line = rows.map(([y, z, w]): Joint => [x + s * w * 0.952, y, z + 0.004, 0.0035])
    sweep(m, line, steel, 29, 9, [1, 0, 0])
  }
}

function touringLuxury(m: Batch, shape: Shape, trim: number, skin: number) {
  const { x } = displays(shape).radio
  const suv = shape === 'suv'
  const wood = suv ? 0x64442e : 0x744928
  spine(m, x, suv ? 0.878 : 0.854, suv ? 0.187 : 0.172, skin)
  faceRail(m, 0.219, 0.683, 0.712, suv ? 0.094 : 0.068, 0.408, wood, trim, 29.29)
  if (suv) {
    // Boxed vents with a grab rail and a separate low range switch bank.
    for (const s of [-1, 1]) {
      slotVent(m, s * 0.669, 0.769, 0.401, 0.081, 0.114, true, steel)
      slotVent(m, x + s * 0.176, 0.778, 0.378, 0.053, 0.142, true, pewter)
      m.box([x + s * 0.143, 0.76, 0.375], 0.004, 0.157, 0.006, 0xd2b087, 29)
      button(m, x + s * 0.176, 0.686, 0.372, 0.045, 0.014, 0x9a9287, ebony)
    }
    sweep(
      m,
      [
        [0.266, 0.739, 0.44, 0.017],
        [0.285, 0.744, 0.377, 0.018],
        [0.329, 0.747, 0.359, 0.02],
        [0.55, 0.752, 0.361, 0.02],
        [0.603, 0.758, 0.393, 0.017],
        [0.615, 0.766, 0.455, 0.014],
      ],
      skin,
      23,
      12,
    )
    for (const a of [0.29, 0.568])
      padded(m, [a, 0.749, 0.371], [0.013, 0.021, 0.025], 0xb69b7c, 29, 0.455, undefined, 12)
    switchbank(m, x, 0.654, 0.352, 0.293, trim, ['MODE', 'AUTO', '4WD', 'A/C', 'OFF'])
    for (let k = -1; k <= 1; k++) climate(m, x + k * 0.099, 0.594, 0.352, 0.03, trim, false, k === 1)
    hazard(m, x, 0.87, 0.368)
    for (const s of [-1, 1])
      button(m, x + s * 0.076, 0.871, 0.369, 0.086, 0.017, [s < 0 ? 'REAR' : 'LOCK', 0xcdbcae])
  } else {
    // Thin panoramic display standing above a continuous horizontal blade.
    panel(m, [x, 0.827, 0.418], 0.35, 0.182, 0.046, 0.024, ebony)
    for (const s of [-1, 1]) {
      slotVent(m, s * 0.66, 0.767, 0.404, 0.117, 0.067, false, skin)
      slotVent(m, x + s * 0.096, 0.716, 0.36, 0.126, 0.045, false, pewter)
      climate(m, x + s * 0.116, 0.643, 0.364, 0.028, trim)
      rotary(m, x + s * 0.062, 0.575, 0.359, 0.014, graphite, satin, trim)
    }
    hazard(m, x, 0.715, 0.357)
    switchbank(m, x, 0.643, 0.354, 0.153, trim, ['A/C', 'AUTO', 'REAR'])
    // Chromed instrument clock set into the wood inlay.
    ring(
      m,
      0.44,
      0.755,
      0.393,
      0.031,
      [
        [1.08, 0.048],
        [1.08, 0],
        [0.919, -0.003],
        [0.89, 0.001],
        [0.01, 0.002],
      ],
      ebony,
      23,
    )
    ring(
      m,
      0.44,
      0.755,
      0.393,
      0.031,
      [
        [1.06, -0.001],
        [1.042, -0.004],
        [0.936, -0.004],
        [0.918, -0.002],
      ],
      satin,
      13,
    )
    button(m, x, 0.574, 0.35, 0.072, 0.028, ['DRIVE', 0xc7cace])
  }
  display(m, shape, black)
}

function retro(m: Batch, shape: Shape, trim: number, skin: number) {
  const fast = shape === 'fastback'
  const { x } = displays(shape).radio
  if (fast) {
    // Squared-off twin brows, three deep vents and a bank of lift switches.
    faceRail(m, 0.176, 0.656, 0.704, 0.119, 0.419, 0x5f656a, trim, 29)
    padded(m, [0.415, 0.851, 0.532], [0.291, 0.038, 0.102], skin, 23, 0.49, ([x, y, z], u) => [
      x,
      y - 0.057 * u * u,
      z + 0.037 * u * u,
    ])
    for (const s of [-1, 1]) {
      roundOutlet(m, s * 0.662, 0.757, 0.048, steel)
      rotary(m, x + s * 0.146, 0.742, 0.362, 0.019, ebony, steel, trim)
    }
    spine(m, x, 0.864, 0.18, ebony)
    for (const n of [-1, 0, 1]) roundOutlet(m, x + n * 0.106, 0.875, 0.041, steel)
    for (let j = 0; j < 3; j++)
      m.beam(
        [0.435 + j * 0.026, 0.741, 0.407],
        [0.457 + j * 0.026, 0.786, 0.407],
        0.005,
        j === 2 ? trim : steel,
        j === 2 ? 3 : 29,
      )
    for (let j = -1; j <= 1; j++) climate(m, x + j * 0.104, 0.628, 0.352, 0.032, trim, j !== 0, j === 1)
    panel(m, [x, 0.564, 0.341], 0.266, 0.042, 0.039, 0.006, black)
    for (let k = -3; k < 4; k++) {
      if (!k) {
        hazard(m, x, 0.566, 0.336)
        continue
      }
      const a = x + k * 0.035
      padded(m, [a, 0.565, 0.341], [0.012, 0.019, 0.008], 0x41464a, 29, 0.49, undefined, 12)
      m.beam([a, 0.568, 0.336], [a, 0.558, 0.314], 0.004, 0xbfd2d8, 13)
      m.box([a, 0.58, 0.331], 0.01, 0.002, 0.004, trim, 3)
    }
  } else {
    // A little two-tone dashboard with capsule bezels and a storage shelf.
    const ivory = 0x717988
    padded(m, [0.41, 0.721, 0.479], [0.273, 0.112, 0.062], ivory, 23, 0.63)
    padded(m, [0.415, 0.745, 0.408], [0.181, 0.043, 0.014], ebony, 23, 0.46)
    padded(m, [0.415, 0.711, 0.396], [0.183, 0.013, 0.026], ivory, 23, 0.387)
    for (const s of [-1, 1]) {
      roundOutlet(m, s * 0.673, 0.771, 0.057, trim)
      roundOutlet(m, x + s * 0.168, 0.756, 0.043, trim)
    }
    spine(m, x, 0.848, 0.138, ivory)
    padded(m, [x, 0.641, 0.411], [0.168, 0.126, 0.056], ivory, 23, 0.62)
    switchbank(m, x, 0.702, 0.336, 0.202, trim, ['AM', 'FM', 'AUX', 'USB'])
    for (const s of [-1, 1]) climate(m, x + s * 0.082, 0.62, 0.34, 0.042, trim, true, s === 1)
    hazard(m, x, 0.637, 0.343)
    button(m, x, 0.599, 0.342, 0.052, 0.023, ['A/C', trim])
    panel(m, [x, 0.532, 0.344], 0.18, 0.036, 0.031, 0.017, ebony)
    panel(m, [x, 0.537, 0.342], 0.124, 0.012, 0.01, 0.005, black, 0)
  }
  display(m, shape, fast ? ebony : 0x1a2028)
}

function performance(m: Batch, shape: Shape, trim: number, skin: number) {
  const gt = shape === 'gt',
    ion = shape === 'sport'
  const { x } = displays(shape).radio
  const accent = gt ? 0xc4a289 : ion ? 0x8e9095 : 0x6c9696
  spine(m, x, 0.858, gt ? 0.183 : ion ? 0.155 : 0.165, gt ? 0x372831 : 0x41444c, gt ? 23 : 14)
  for (const s of [-1, 1]) roundOutlet(m, s * 0.661, 0.768, gt ? 0.052 : 0.056, accent, !gt)
  faceRail(
    m,
    gt ? 0.221 : 0.196,
    0.606,
    0.722,
    gt ? 0.096 : 0.082,
    0.414,
    gt ? 0x433236 : 0x464e58,
    trim,
    gt ? 23 : 14,
  )
  // Two intake pods above the Ion's inset display, a continuous sports
  // vent below the GT's wide screen, and a vertical pair on the Sora.
  if (ion) {
    for (const s of [-1, 1]) {
      slotVent(m, x + s * 0.088, 0.859, 0.368, 0.116, 0.046, false, ebony)
      sweep(
        m,
        [
          [x + s * 0.149, 0.508, 0.278, 0.012],
          [x + s * 0.166, 0.635, 0.342, 0.013],
          [x + s * 0.175, 0.828, 0.381, 0.014],
          [x + s * 0.139, 0.888, 0.413, 0.014],
          [x + s * 0.131, 0.881, 0.447, 0.012],
          [x + s * 0.111, 0.84, 0.495, 0.011],
        ],
        skin,
        23,
        10,
      )
    }
    hazard(m, x, 0.863, 0.355)
    switchbank(m, x, 0.618, 0.337, 0.254, trim, ['MAP', 'SPORT', 'A/C', 'OFF'])
    for (const s of [-1, 1]) rotary(m, x + s * 0.088, 0.558, 0.334, 0.022, ebony, satin, trim)
    button(m, x, 0.558, 0.332, 0.092, 0.031, ['START', 0xf2f4f8], 0xa52e27)
    // A sculpted passenger-side brace on the dash, clear of the glovebox.
    sweep(
      m,
      [
        [0.211, 0.652, 0.447, 0.015],
        [0.242, 0.693, 0.399, 0.016],
        [0.311, 0.751, 0.383, 0.018],
        [0.501, 0.788, 0.392, 0.018],
        [0.602, 0.793, 0.429, 0.014],
      ],
      skin,
      23,
      11,
    )
    for (let i = 0; i < 3; i++)
      m.beam([0.446 + i * 0.02, 0.77, 0.376], [0.446 + i * 0.02, 0.79, 0.376], 0.0035, trim, 3)
  } else if (gt) {
    for (const s of [-1, 1]) {
      slotVent(m, x + s * 0.096, 0.666, 0.352, 0.132, 0.047, false, accent)
      climate(m, x + s * 0.107, 0.596, 0.35, 0.029, trim)
    }
    hazard(m, x, 0.666, 0.346)
    switchbank(m, x, 0.604, 0.342, 0.112, trim, ['A/C', 'AUTO'])
    switchbank(m, x, 0.56, 0.337, 0.165, trim, ['ECO', 'GT', 'RACE'])
    panel(m, [0.42, 0.773, 0.398], 0.12, 0.035, 0.03, 0.012, graphite)
    printKey(m, 'VELIS   GT', 0.42, 0.773, 0.397, 0.099, 0.025, 0xdcb28e, graphite)
  } else {
    for (const s of [-1, 1]) {
      slotVent(m, x + s * 0.18, 0.748, 0.385, 0.041, 0.133, true, steel)
      button(m, x + s * 0.073, 0.88, 0.38, 0.081, 0.021, [s < 0 ? 'AUDIO' : 'NAV', trim])
    }
    hazard(m, x, 0.88, 0.375)
    switchbank(m, x, 0.643, 0.35, 0.246, trim, ['A/C', 'AUTO', 'OFF', 'REAR'])
    for (let k = -1; k <= 1; k++) climate(m, x + k * 0.092, 0.581, 0.345, 0.03, trim, false, k === 1)
    for (let i = 0; i < 3; i++)
      m.beam(
        [0.494 + i * 0.022, 0.762, 0.409],
        [0.512 + i * 0.022, 0.787, 0.409],
        0.005,
        i ? trim : accent,
        i ? 3 : 29,
      )
  }
  display(m, shape, gt ? skin : ebony)
}

export function touring(m: Batch, shape: Shape, trim: number, skin: number) {
  // Common knee pad, glovebox, latch and driver's lower switch panel.
  padded(m, [-0.407, 0.596, 0.516], [0.237, 0.126, 0.079], skin, 23, 0.52)
  panel(m, [0.433, 0.615, 0.434], 0.41, 0.173, 0.095, 0.024, 0x12151a)
  panel(m, [0.433, 0.615, 0.43], 0.402, 0.164, 0.046, 0.023, skin)
  panel(m, [0.433, 0.664, 0.425], 0.115, 0.032, 0.018, 0.011, black)
  button(m, 0.433, 0.657, 0.418, 0.097, 0.015, 0, satin)
  for (let j = 0; j < 3; j++) button(m, -0.655 + j * 0.037, 0.627, 0.426, 0.031, 0.026, trim)
  if (shape === 'sedan' || shape === 'suv') touringLuxury(m, shape, trim, skin)
  else if (shape === 'fastback' || shape === 'hatch') retro(m, shape, trim, skin)
  else performance(m, shape, trim, skin)
}
