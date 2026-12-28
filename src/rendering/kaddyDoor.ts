import profiles from '../../shared/bodyProfiles.json'
import glass from '../../shared/glazing.json'
import { mix } from '../../shared/roads'
import type { Batch, Point } from './geometry'
import { TrimBatch } from './keycaps'
import { padded, surface, sweep, type Joint } from './trimGeometry'

// Cover the inner face of the two pressed window surrounds. The aperture
// follows the gasket in kaddy.py so changing body paint leaves the trim intact.
function windowReveals(m: Batch) {
  const p = profiles.kaddy
  for (const front of [true, false]) {
    const at = (u: number, v: number): Point => {
      const h = 1 - u * u
      const bow = Math.sin(Math.PI * v)
      if (front) {
        const z = mix(p.screen, p.crown, v)
        const w = mix(0.834 + 0.016 * Math.exp(-((z + 0.55) ** 2)), p.roof_width, v) + 0.014 * bow
        const y = mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * bow
        return [u * (w - 0.017), y + h * mix(0.03, 0.045, v) - 0.024, z + glass.front * h * bow - 0.019]
      }
      const w = mix(0.896, p.roof_width, v) + 0.012 * bow
      const corner = 0.07 * u * u + 0.2 * u ** 8 + 0.73 * u ** 18
      const y = mix(p.boot, p.height - 0.036 - p.rear_drop, v)
      const z = mix(mix(p.back, -2.003, corner), p.sail, v) - 0.068 * h * bow
      return [u * (w - 0.04), y + 0.045 * h * v - 0.019, z + 0.038]
    }
    for (const s of [-1, 1])
      for (const across of [true, false]) {
        surface(
          m,
          across ? 24 : 16,
          2,
          (u, t) => {
            const x = across ? 2 * u - 1 : s
            const y = across ? s : 2 * u - 1
            const r = (x ** 8 + y ** 8) ** (-1 / 8)
            const q = mix(x * r * (front ? 0.944 : 0.891), x, t)
            const v = mix((front ? 0.467 : 0.496) + y * r * (front ? 0.425 : 0.46), (y + 1) / 2, t)
            return at(q, v)
          },
          0x27282a,
          23,
        )
      }
  }
}

const base = 0x343537,
  recess = 0x101115,
  cap = 0x292a2d,
  chrome = 0xcbced2,
  white = 0xe6dad2
const tau = Math.PI * 2
type Plane = (u: number, v: number, depth: number) => Point
type Section = [width: number, length: number, radius: number, depth: number]

// The armrest and the lock surround use the same rolled rectangular profiles,
// mounted horizontally in the first case and vertically in the second.
function profile(m: Batch, p: Plane, sections: Section[], colour: number, finish = 23, closed = true) {
  const n = 12,
    last = sections.length - 1
  const first = surface(
    m,
    n,
    last,
    (t, k) => {
      const [w, l, r, d] = sections[Math.round(k * last)]
      const i = Math.round(t * n),
        q = Math.floor(i / 3)
      const a = ((q + (i % 3) * 0.5) * tau) / 4
      return p(
        (q === 1 || q === 2 ? -1 : 1) * (w * 0.5 - r) + r * Math.cos(a),
        (q < 2 ? 1 : -1) * (l * 0.5 - r) + r * Math.sin(a),
        d,
      )
    },
    colour,
    finish,
    true,
  )
  if (closed) {
    const top = first + n * last
    for (let j = 1; j < n - 1; j++) m.idx.push(top, top + j, top + j + 1)
  }
}

function stroke(m: Batch, plane: Plane, path: number[][], thickness: number, colour = white, kind = 3) {
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [a, b] = path[i]
    const scale = (thickness * 0.5) / Math.hypot(b - y, a - x)
    const u = (b - y) * scale,
      v = (x - a) * scale
    m.quad(
      plane(x - u, y - v, 0),
      plane(a - u, b - v, 0),
      plane(a + u, b + v, 0),
      plane(x + u, y + v, 0),
      colour,
      kind,
    )
  }
}

function windowMark(m: Batch, p: Plane) {
  stroke(
    m,
    p,
    [
      [-0.005, -0.0035],
      [0.005, -0.0035],
      [0.005, 0.0035],
      [-0.001, 0.0035],
      [-0.005, 0.001],
      [-0.005, -0.0035],
    ],
    0.0011,
  )
  stroke(
    m,
    p,
    [
      [-0.005, -0.0017],
      [0.005, -0.0017],
    ],
    0.00065,
  )
}

function switches(m: Batch, p: Plane, driver: boolean, full: boolean) {
  // Two front windows, each with an individual recessed rocker.
  const pair = (z: number) => {
    const span = driver ? 0.064 : 0.034
    const local: Plane = (x, v, d) => p(x, z + v, d)
    profile(
      m,
      local,
      [
        [0.124, 0.074, 0.0002, 0],
        [span + 0.01, 0.069, 0.006, 0],
        [span + 0.002, 0.061, 0.005, -0.001],
        [span, 0.059, 0.004, -0.004],
        [span - 0.004, 0.054, 0.003, -0.021],
        [span - 0.008, 0.049, 0.003, -0.023],
      ],
      base,
      23,
      false,
    )
    profile(
      m,
      local,
      [
        [span - 0.002, 0.052, 0.003, -0.022],
        [span - 0.005, 0.051, 0.002, -0.021],
      ],
      recess,
    )
    if (driver)
      profile(
        m,
        local,
        [
          [0.0025, 0.056, 0.001, -0.021],
          [0.002, 0.053, 0.0008, -0.002],
        ],
        cap,
      )
    for (const side of driver ? [-1, 1] : [0]) {
      const key: Plane = (x, v, d) => local(x + side * 0.0151, v - 0.0132, d + v * 0.137)
      profile(
        m,
        key,
        [
          [0.028, 0.028, 0.0024, -0.018],
          [0.028, 0.028, 0.0024, 0.0002],
          [0.026, 0.026, 0.0016, 0.0011],
        ],
        cap,
      )
      if (full) {
        profile(
          m,
          (x, v, d) => key(x, v + 0.012, d),
          [
            [0.0277, 0.0027, 0.001, -0.002],
            [0.0279, 0.0023, 0.0008, 0.0015],
            [0.026, 0.0016, 0.0006, 0.002],
          ],
          chrome,
          13,
        )
        windowMark(m, (x, v, d) => key(x, v - 0.001, 0.0016 + d))
        // A small upturned rib follows the bottom of the well.
        m.quad(
          key(-0.012, 0.035, -0.023),
          key(0.012, 0.035, -0.023),
          key(0.012, 0.04, -0.009),
          key(-0.012, 0.04, -0.009),
          0x24252a,
          23,
        )
      }
    }
  }
  const flat = (a: number, b: number) =>
    m.quad(p(-0.062, a, 0), p(0.062, a, 0), p(0.062, b, 0), p(-0.062, b, 0), base, 23)
  flat(-0.086, -0.001)
  pair(0.036)
  flat(0.073, 0.086)
  // Soft nose continuing into the front of the card.
  const end = [
    [0.086, 0.062, 0],
    [0.11, 0.061, -0.002],
    [0.129, 0.052, -0.008],
    [0.142, 0.035, -0.02],
    [0.15, 0.008, -0.041],
  ]
  surface(
    m,
    6,
    end.length - 1,
    (u, v) => {
      const [z, w, d] = end[Math.round(v * (end.length - 1))]
      return p((2 * u - 1) * w, z, d - 0.061 * (2 * u - 1) ** 8)
    },
    base,
  )
}

function armrest(m: Batch, side: number, z: number, h: number, driver: boolean, full: boolean) {
  const at: Plane = (x, v, d) => [
    side * (0.665 + x + 0.018 * ((v + 0.15) / 0.3) ** 3),
    h + 0.019 * v + 0.063 * x + d,
    z + v,
  ]
  const well: Plane = (x, v, d) => at(x, v - 0.15, d)
  profile(
    m,
    well,
    [
      [0.124, 0.128, 0.0002, 0],
      [0.085, 0.122, 0.013, 0],
      [0.077, 0.116, 0.014, -0.002],
      [0.072, 0.111, 0.013, -0.007],
      [0.068, 0.105, 0.012, -0.044],
      [0.055, 0.099, 0.012, -0.052],
    ],
    base,
    23,
    false,
  )
  profile(
    m,
    well,
    [
      [0.058, 0.1, 0.01, -0.052],
      [0.054, 0.099, 0.009, -0.05],
    ],
    recess,
  )
  // Wrap the outer rim down to the underside without closing the two wells.
  const rim = [
    [-0.062, 0],
    [-0.068, -0.002],
    [-0.071, -0.009],
    [-0.07, -0.042],
    [-0.064, -0.049],
    [-0.048, -0.056],
    [0.063, -0.056],
    [0.068, -0.049],
    [0.068, -0.004],
    [0.062, 0],
  ]
  surface(
    m,
    9,
    rim.length - 1,
    (u, v) => {
      const [x, d] = rim[Math.round(v * (rim.length - 1))]
      return at(x, 0.3 * u - 0.214, d)
    },
    base,
  )
  switches(m, at, driver, full)
}

function mirrorDial(m: Batch, p: Plane, full: boolean) {
  const dial = [
    [0.023, 0],
    [0.0225, 0.002],
    [0.017, 0.003],
    [0.014, 0.009],
    [0.016, 0.011],
    [0.016, 0.019],
    [0.014, 0.022],
    [0.0001, 0.022],
  ]
  surface(
    m,
    full ? 48 : 16,
    dial.length - 1,
    (u, v) => {
      const i = Math.round(v * (dial.length - 1)),
        [r, d] = dial[i]
      const a = u * tau
      const k = full && (i === 4 || i === 5) ? r + 0.00085 * Math.cos(24 * a) : r
      return p(k * Math.cos(a), k * Math.sin(a), d)
    },
    cap,
    23,
    true,
  )
  if (!full) return
  surface(
    m,
    24,
    1,
    (u, v) =>
      p(
        (0.013 + v * 0.0022) * Math.cos(u * tau),
        (0.013 + v * 0.0022) * Math.sin(u * tau),
        0.0223 - v * 0.0006,
      ),
    chrome,
    13,
    true,
  )
  stroke(
    m,
    (x, y, d) => p(x, y, 0.0227 + d),
    [
      [-0.003, 0],
      [-0.011, 0],
    ],
    0.0019,
  )
  // L, neutral, R, heated glass and folding mirror marks.
  stroke(
    m,
    p,
    [
      [-0.024, 0.018],
      [-0.024, 0.024],
      [-0.02, 0.024],
    ],
    0.0012,
  )
  stroke(
    m,
    p,
    [
      [-0.026, -0.002],
      [-0.031, -0.002],
      [-0.031, 0.002],
      [-0.026, 0.002],
      [-0.026, -0.002],
    ],
    0.0011,
  )
  stroke(
    m,
    p,
    [
      [-0.025, -0.023],
      [-0.025, -0.017],
      [-0.021, -0.017],
      [-0.021, -0.02],
      [-0.025, -0.02],
      [-0.02, -0.023],
    ],
    0.0011,
  )
  for (const s of [-1, 1]) {
    const glass: Plane = (x, y, d) => p(0.02 + x, s * 0.021 + y, d)
    stroke(
      m,
      glass,
      [
        [-0.004, -0.003],
        [0.004, -0.003],
        [0.004, 0.003],
        [-0.004, 0.003],
        [-0.004, -0.003],
      ],
      0.001,
    )
    if (s > 0)
      for (const x of [-0.002, 0, 0.002])
        stroke(
          m,
          glass,
          [
            [x, -0.0015],
            [x, 0.0046],
          ],
          0.0007,
        )
    else
      stroke(
        m,
        glass,
        [
          [-0.003, -0.006],
          [0.003, -0.006],
          [0.001, -0.0045],
        ],
        0.001,
      )
  }
}

function lockSet(m: Batch, p: Plane, full: boolean) {
  for (const s of [-1, 1]) {
    const key: Plane = (u, v, d) => p(u, v + s * 0.013, d)
    profile(
      m,
      key,
      [
        [0.022, 0.026, 0.002, 0],
        [0.021, 0.025, 0.002, 0.002],
        [0.019, 0.023, 0.002, 0.0027],
      ],
      cap,
    )
    if (full) {
      const icon: Plane = (x, y, d) => key(x, y, 0.0031 + d)
      stroke(
        m,
        icon,
        [
          [-0.0036, 0.0004],
          [-0.0036, -0.005],
          [0.0036, -0.005],
          [0.0036, 0.0004],
          [-0.0036, 0.0004],
        ],
        0.0012,
      )
      stroke(
        m,
        icon,
        [
          [-0.0024, 0],
          [-0.0024, 0.0035],
          [-0.001, 0.005],
          [0.001, 0.005],
          [0.0024, 0.0035],
          [0.0024, s > 0 ? 0.002 : 0],
        ],
        0.00115,
      )
      stroke(
        m,
        icon,
        [
          [0, -0.001],
          [0, -0.0032],
        ],
        0.001,
      )
    }
  }
}

function handle(m: Batch, side: number, z: number, y: number, driver: boolean, full: boolean) {
  // The trapezoidal surround sits just below the satin strip. Its outer
  // corners lean forward, like the adjacent door-lock rocker.
  const p: Plane = (u, v, d) => [side * (0.711 - d), y + v, z + u + 0.31 * v]
  const bezel: Plane = (u, v, d) => p(u + (driver ? 0.046 : 0), v, d)
  const w = driver ? 0.277 : 0.18
  profile(
    m,
    bezel,
    [
      [w + 0.015, 0.09, 0.018, -0.034],
      [w + 0.006, 0.083, 0.015, -0.003],
      [w, 0.078, 0.012, 0.001],
    ],
    recess,
  )
  profile(
    m,
    bezel,
    [
      [w - 0.004, 0.074, 0.012, 0.0015],
      [w - 0.009, 0.069, 0.011, 0.0025],
    ],
    cap,
  )
  profile(
    m,
    p,
    [
      [0.173, 0.069, 0.01, 0.003],
      [0.166, 0.063, 0.008, 0.0045],
    ],
    recess,
  )
  // Solid satin lever with a swept broad pivot and a rolled underside.
  const lever = [
    [-0.081, 0.026, -0.028, 0.008],
    [-0.077, 0.031, -0.031, 0.014],
    [-0.057, 0.031, -0.031, 0.017],
    [-0.045, 0.022, -0.03, 0.018],
    [-0.034, -0.004, -0.03, 0.02],
    [-0.02, -0.011, -0.03, 0.022],
    [0.056, -0.012, -0.027, 0.023],
    [0.071, -0.013, -0.026, 0.019],
    [0.074, -0.015, -0.024, 0.013],
  ]
  surface(
    m,
    lever.length - 1,
    8,
    (u, v) => {
      const [x, a, b, r] = lever[Math.round(u * (lever.length - 1))]
      const t = v * tau
      return p(x, (a + b) * 0.5 + (a - b) * 0.5 * Math.sin(t), 0.008 + (r - 0.004) * Math.cos(t))
    },
    chrome,
    13,
    false,
    true,
  )
  if (driver) {
    lockSet(m, (u, v, d) => p(0.098 + u, v, 0.0031 + d), full)
    mirrorDial(m, (u, v, d) => p(0.141 + u, v, 0.0031 + d), full)
  }
}

export function kaddySide(m: Batch, side: number, floor: number, ranges?: number[]) {
  const full = !(m instanceof TrimBatch && m.roadLod)
  const driver = side < 0
  const z = 0.248
  const belt = (v: number) => 1.081 - 0.025 * v
  const h = belt(z) - 0.288
  const start = -0.007,
    end = 0.798
  const at = (x: number, y: number, v: number): Point => [x * side, y, v]
  const section = [
    [0.868, 0.006],
    [0.785, 0.017],
    [0.742, 0.028],
    [0.732, 0.041],
    [0.731, 0.105],
    [0.75, 0.133],
    [0.754, 0.147],
    [0.748, 0.224],
    [0.724, 0.297],
    [0.718, 0.412],
    [0.746, 0.532],
    [0.763, 0.663],
    [0.796, 0.691],
    [0.861, 0.696],
  ]
  const station = (u: number, i: number): Point => {
    const [x, drop] = section[i]
    const v = -0.016 + 0.891 * u
    return at(x, belt(v) - drop, v)
  }
  surface(m, 18, section.length - 1, (u, v) => station(u, Math.round(v * (section.length - 1))), base)
  for (const i of [0, 5])
    sweep(
      m,
      Array.from({ length: 17 }, (_, j): Joint => [...station(j / 16, i), i === 0 ? 0.007 : 0.0028]),
      recess,
      23,
      6,
    )
  padded(m, at(0.395, floor + 0.016, 0.173), [0.254, 0.015, 0.358], 0x27292f, 28, 0.34)
  // A brushed strip follows the bottom edge of the window sill.
  surface(
    m,
    14,
    4,
    (u, v) => {
      const t = start + (end - start) * u
      return at(0.731 - 0.003 * Math.sin(v * Math.PI), belt(t) - 0.077 - 0.032 * v, t)
    },
    0xb6b6b3,
    13,
  )
  // Woven panel and padded elbow rest. The front face is intentionally
  // clean above the switches, with the loudspeaker low in the footwell.
  padded(
    m,
    at(0.738, h + 0.007, z - 0.047),
    [0.033, 0.139, 0.245],
    0x46464a,
    28,
    0.44,
    ([x, y, v], _u, t) => [x, y, v - 0.044 * t ** 4],
    20,
  )
  padded(m, at(0.685, h - 0.041, z - 0.254), [0.079, 0.038, 0.066], 0x494a4c, 28, 0.37, undefined, 16)
  padded(m, at(0.702, h - 0.063, z - 0.004), [0.056, 0.024, 0.169], base, 23, 0.43, undefined, 12)
  armrest(m, side, z, h, driver, full)
  handle(m, side, z - 0.034, belt(z - 0.034) - 0.119, driver, full)
  const pocket = 0.184
  padded(m, at(0.695, h - 0.204, pocket), [0.052, 0.079, 0.191], cap, 23, 0.34, undefined, 16)
  padded(m, at(0.704, h - 0.127, pocket), [0.044, 0.01, 0.175], recess, 23, 0.41, undefined, 12)
  {
    const face: Plane = (u, v, d) =>
      at(0.711 - d, h - 0.208 + v, z + 0.218 + u + 0.031 * (1 - (v / 0.11) ** 2))
    profile(
      m,
      face,
      [
        [0.275, 0.205, 0.048, -0.05],
        [0.27, 0.202, 0.046, 0.001],
        [0.264, 0.197, 0.046, 0.003],
      ],
      0x3c4044,
    )
    profile(
      m,
      face,
      [
        [0.261, 0.194, 0.044, 0.0035],
        [0.253, 0.188, 0.042, 0.005],
      ],
      0x222326,
      31,
    )
    padded(m, at(0.716, h - 0.292, 0.042), [0.011, 0.014, 0.036], 0x77151a, 23, 0.6, undefined, 12)
  }

  // Fixed footwell, wheel housing and parcel trim behind the sliding opening.
  if (side === 1) {
    windowReveals(m)
    m.box([0, floor - 0.014, -0.042], 1.526, 0.054, 1.84, 0x1b1d22, 28)
    m.box([0, 0.746, -1.998], 1.588, 0.659, 0.061, cap, 23)
    padded(m, [0, 1.066, -2.005], [0.781, 0.024, 0.036], base, 23, 0.37)
    padded(m, [0, 0.956, -1.951], [0.191, 0.037, 0.021], recess, 23, 0.35)
    m.box([0, 0.951, -1.927], 0.271, 0.024, 0.017, base, 23)
  }
  padded(m, at(0.634, 0.777, -1.348), [0.126, 0.073, 0.413], cap, 23, 0.45)
  padded(m, at(0.78, 0.905, -1.425), [0.045, 0.181, 0.505], base, 23, 0.39)
  padded(m, at(0.72, 0.926, -1.44), [0.034, 0.049, 0.206], cap, 23, 0.36, undefined, 14)
  padded(m, at(0.762, 0.719, -1.876), [0.064, 0.345, 0.118], base, 23, 0.4, undefined, 14)
  padded(m, at(0.782, 0.712, -0.031), [0.055, 0.37, 0.038], cap, 23, 0.39)
  padded(m, at(0.805, 0.712, -0.927), [0.045, 0.361, 0.046], base, 23, 0.47)
  // A narrow upright fixed to the rear jamb takes the middle row belt.
  padded(m, at(0.759, 1.33, -0.939), [0.039, 0.373, 0.03], 0x303339, 23, 0.42, undefined, 14)

  const first = m.pos.length
  // The shallow rear panel clears the wheel arch as the door runs back.
  // Its pull is vertical. There is no window rocker on the fixed glass.
  padded(m, at(0.861, 0.701, -0.461), [0.052, 0.385, 0.419], base, 23, 0.28, undefined, 18)
  padded(m, at(0.82, 0.803, -0.52), [0.024, 0.18, 0.314], 0x454548, 28, 0.33, undefined, 16)
  padded(m, at(0.849, 1.074, -0.462), [0.046, 0.031, 0.413], cap, 23, 0.38, undefined, 14)
  padded(m, at(0.804, 0.864, -0.157), [0.029, 0.132, 0.062], recess, 23, 0.42, undefined, 14)
  padded(m, at(0.781, 0.864, -0.154), [0.009, 0.112, 0.041], 0x1b1d21, 23, 0.4, undefined, 12)
  sweep(
    m,
    [
      [...at(0.79, 0.774, -0.148), 0.016],
      [...at(0.758, 0.795, -0.138), 0.014],
      [...at(0.757, 0.924, -0.138), 0.014],
      [...at(0.786, 0.946, -0.149), 0.016],
    ],
    base,
    23,
    10,
    [0, 0, 1],
  )
  padded(m, at(0.764, 0.941, -0.14), [0.013, 0.013, 0.016], 0xa0a1a1, 13, 0.4, undefined, 12)
  padded(m, at(0.787, 0.634, -0.512), [0.038, 0.045, 0.263], cap, 23, 0.44, undefined, 16)
  padded(m, at(0.789, 0.675, -0.513), [0.026, 0.007, 0.232], recess, 23, 0.52, undefined, 12)
  // Inner frame and dark reveals are rigidly attached to the glass.
  for (const [v, w] of [
    [-0.846, 0.021],
    [-0.102, 0.038],
  ]) {
    surface(
      m,
      4,
      12,
      (u, t) => at(0.846 - 0.089 * t - 0.012 * Math.sin(Math.PI * u), 1.08 + 0.6 * t, v + w * (2 * u - 1)),
      cap,
    )
  }
  padded(m, at(0.754, 1.676, -0.476), [0.026, 0.018, 0.363], cap, 23, 0.48, undefined, 12)
  ranges?.push(first, m.pos.length)
}
