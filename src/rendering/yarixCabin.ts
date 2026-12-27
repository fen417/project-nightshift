import type { Batch, Point } from './geometry'
import { displays } from './cabinLayout'
import { black, button, climate, graphite, hazard, rotary } from './dashControls'
import { padded, panel, surface, sweep, curve, type Joint } from './trimGeometry'
import { TrimBatch } from './keycaps'

const blue = 0x596f80,
  pearl = 0x899298,
  edge = 0x313b46,
  shadow = 0x121923
const tau = Math.PI * 2
const road = (m: Batch) => m instanceof TrimBatch && m.roadLod
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const between = (a: Point, b: Point, t: number): Point => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
]
const points = (n: number, at: (t: number) => Joint) => Array.from({ length: n + 1 }, (_, i) => at(i / n))

// One moulded horseshoe running around the digital instrument cavity, through
// the rolled top of the fascia and down into both lateral vents. The rear plane
// is the same rotated plane as the live instrument texture in cluster.ts.
function scuttle(m: Batch) {
  const dial = displays('yarix').cluster
  const sin = Math.sin(dial.yaw!),
    cos = Math.cos(dial.yaw!)
  const ring = (t: number, w: number, h: number, depth: number, angle: number): Point => {
    const x = w * curve(Math.cos(t * tau), 0.87),
      v = curve(Math.sin(t * tau), 0.9)
    const z = depth + angle * v
    return [dial.x + cos * x + sin * z, dial.y + h * v, dial.z + cos * z - sin * x]
  }
  const layer = (rows: number[][], color: number, kind = 23) =>
    surface(
      m,
      64,
      rows.length - 1,
      (u, v) => {
        const [w, h, z, k] = rows[Math.round(v * (rows.length - 1))]
        return ring(u, w, h, z, k)
      },
      color,
      kind,
      true,
    )
  layer(
    [
      [0.001, 0.001, 0.006, 0],
      [0.19, 0.078, 0.006, 0],
      [0.196, 0.079, -0.023, 0.012],
      [0.205, 0.083, -0.071, 0.031],
      [0.207, 0.082, -0.09, 0.038],
    ],
    0x070c12,
    0,
  )
  layer(
    [
      [0.207, 0.082, -0.09, 0.038],
      [0.21, 0.084, -0.096, 0.04],
      [0.217, 0.089, -0.102, 0.044],
      [0.225, 0.092, -0.101, 0.046],
      [0.235, 0.093, -0.096, 0.051],
      [0.246, 0.096, -0.082, 0.063],
    ],
    blue,
  )
  const lip = (u: number) => ring(u, 0.246, 0.096, -0.082, 0.063)
  // Match a rectangular patch on the dashboard to the oval throat. The
  // regular angular sampling also aligns the corners with the side wings.
  const deck = (x: number, t: number): Point => {
    const a = x / 0.772
    return [
      x,
      0.825 - 0.031 * a * a + 0.035 * Math.sin(Math.PI * t) + 0.016 * t,
      lerp(0.411 + 0.066 * a * a, 1.077, t),
    ]
  }
  const outer = (u: number) => {
    const a = u * tau,
      c = Math.cos(a),
      s = Math.sin(a),
      q = Math.max(Math.abs(c), Math.abs(s))
    return deck((0.329 * c) / q, 0.296 * (1 + s / q))
  }
  surface(
    m,
    64,
    14,
    (u, v) => {
      const a = lip(u),
        b = outer(u),
        t = v * v * (3 - 2 * v)
      const out = between(a, b, v)
      out[1] = lerp(a[1], b[1], t) + 0.009 * Math.sin(v * Math.PI)
      return out
    },
    blue,
    23,
    true,
  )
  const across = (i: number) => Math.tan(((i - 0.5) * Math.PI) / 2)
  surface(m, 16, 10, (u, v) => deck(0.329 * across(u), lerp(0.592, 1, v)), blue)
  for (const s of [-1, 1]) {
    surface(
      m,
      22,
      24,
      (u, v) =>
        deck(
          s * lerp(0.329, 0.772, u),
          v <= 2 / 3 ? 0.296 * (1 + across(v * 1.5)) : lerp(0.592, 1, 3 * v - 2),
        ),
      blue,
    )
    const scoop = (u: number, v: number): Point => {
      const a = deck(s * lerp(0.079, 0.635, u), 0.796 + v * 0.065)
      return [a[0], a[1] + 0.002, a[2]]
    }
    surface(m, 28, 3, scoop, shadow, 0)
    for (let i = 0; i < 23; i++) m.beam(scoop(i / 23, 0), scoop(i / 23, 1), 0.0015, edge, 23)
    const a = deck(0.676 * s, 0.474)
    padded(m, a, [0.051, 0.005, 0.034], edge, 23, 0.57)
    for (let j = -2; j <= 2; j++) m.box([a[0], a[1] + 0.004, a[2] + j * 0.009], 0.071, 0.002, 0.004, shadow)
  }
  sweep(
    m,
    points(56, (t) => {
      const x = 0.478 + 0.12 * curve(Math.cos(t * tau), 0.48),
        v = 0.329 + 0.251 * curve(Math.sin(t * tau), 0.52)
      const [a, b, c] = deck(x, v)
      return [a, b + 0.0008, c, 0.0016]
    }),
    edge,
    23,
    5,
  )
  // Roll into a shallow wave over the glovebox and knee bolster. At the
  // center the fascia is deeper, following the LCD and heater controls.
  const rows = [
    [0, 0.0],
    [0.014, 0.013],
    [0.026, 0.032],
    [0.033, 0.061],
    [0.035, 0.089],
    [0.026, 0.118],
    [0.005, 0.145],
    [-0.046, 0.171],
    [-0.158, 0.221],
    [-0.245, 0.416],
    [-0.32, 0.61],
  ]
  const roll = (x: number, t: number): Point => {
    const v = t * (rows.length - 1),
      i = Math.min(rows.length - 2, Math.floor(v))
    const dz = lerp(rows[i][0], rows[i + 1][0], v - i),
      h = lerp(rows[i][1], rows[i + 1][1], v - i)
    const p = deck(x, 0)
    const crown = Math.exp(-(((Math.abs(x) - 0.438) / 0.186) ** 2))
    return [
      x,
      p[1] - h + 0.058 * crown * Math.sin(Math.PI * t),
      p[2] - dz + 0.033 * crown * Math.sin(Math.PI * t),
    ]
  }
  surface(m, 72, rows.length - 1, (u, t) => roll(0.772 * (u * 2 - 1), t), blue)
  // Above the column there is a second covered storage bin, following
  // the rounded dash rather than the instrument opening of other cars.
  const lid = (u: number, t: number): Joint => {
    const [x, y, z] = roll(-0.428 + u * 0.173, t)
    return [x, y + 0.0009, z - 0.0014, 0.0014]
  }
  sweep(
    m,
    points(38, (t) => lid(2 * t - 1, 0.111 + 0.086 * (2 * t - 1) ** 4)),
    edge,
    23,
    6,
  )
  for (const side of [-1, 1])
    sweep(
      m,
      points(13, (t) => lid(side * (1 - 0.034 * t * t), 0.197 + 0.298 * t)),
      edge,
      23,
      6,
    )
  const [x0, y0, z0] = roll(-0.428, 0.224)
  padded(m, [x0, y0, z0 - 0.004], [0.038, 0.009, 0.008], edge, 23, 0.57, undefined, 12)
  padded(m, [x0, y0 + 0.003, z0 - 0.011], [0.032, 0.005, 0.004], 0x697b84, 23, 0.54, undefined, 12)
  surface(
    m,
    32,
    2,
    (u, t) => {
      const a = deck(0.772 * (u * 2 - 1), 1)
      return [a[0], a[1] + t * 0.009, a[2] + 0.009 * t]
    },
    black,
    0,
  )
  // Black glass-foot trim closes the cowl right up to the wipe area.
  surface(
    m,
    34,
    4,
    (u, v) => {
      const x = (2 * u - 1) * 0.815
      return [x, 0.837 + 0.032 * v - 0.026 * (x / 0.815) ** 2, 1.036 + 0.045 * v]
    },
    edge,
    23,
  )
  // Twin trip-reset buttons at the sill of the pod.
  for (const a of [0.715, 0.763]) {
    const c = ring(a, 0.226, 0.095, -0.106, 0.049)
    padded(m, c, [0.01, 0.005, 0.007], edge, 23, 0.61, undefined, 12)
  }
}

function vent(m: Batch, x: number, y: number, z: number, spin: number) {
  const segments = road(m) ? 20 : 40
  const profile = [
    [0.061, 0.049],
    [0.056, 0.021],
    [0.052, 0.009],
    [0.048, 0.003],
    [0.045, 0.003],
    [0.042, 0.005],
    [0.041, 0.011],
  ]
  const at = (u: number, r: number, d: number): Point => [
    x + (r * Math.cos(u)) / 0.86,
    y + r * Math.sin(u),
    z + d,
  ]
  surface(
    m,
    segments,
    profile.length - 1,
    (u, v) => {
      const [r, d] = profile[Math.round(v * (profile.length - 1))]
      return at(tau * u, r, d)
    },
    blue,
    23,
    true,
  )
  surface(
    m,
    segments,
    road(m) ? 3 : 6,
    (u, v) => at(tau * u, 0.041 * (1 - 0.999 * v), 0.01 + 0.023 * v),
    black,
    0,
    true,
  )
  sweep(
    m,
    points(segments, (u) => [...at(tau * u, 0.0432, 0.006), 0.0017]),
    0x8999a0,
    29,
    5,
  )
  for (let j = 0; j < 3; j++) {
    const a = spin + ((j + 0.5) * tau) / 3
    surface(
      m,
      9,
      3,
      (u, v) => at(a + 0.39 * (1 - u) + 0.08 * v, 0.006 + u * 0.035, 0.012 + v * 0.012),
      0x46505a,
    )
  }
  padded(m, [x, y, z + 0.012], [0.011, 0.01, 0.009], shadow, 23, 0.73)
  sweep(
    m,
    points(10, (u) => [...at(spin, (2 * u - 1) * 0.04, 0.007 + 0.007 * (2 * u - 1) ** 2), 0.0045, 0.0034]),
    0x58616a,
    23,
    8,
    [0, 1, 0],
    0.5,
  )
  for (let i = -3; i <= 3; i++) {
    const a = at(spin, 0.0029 * i, 0.003)
    m.box(a, 0.001, 0.005, 0.002, 0x969fa1, 23)
  }
}

function dashFace(m: Batch) {
  const rows = [
    [0.817, 0.231, 0.439],
    [0.816, 0.234, 0.399],
    [0.799, 0.234, 0.378],
    [0.774, 0.218, 0.365],
    [0.75, 0.206, 0.362],
    [0.719, 0.18, 0.36],
    [0.686, 0.166, 0.359],
    [0.637, 0.154, 0.357],
    [0.6, 0.139, 0.355],
    [0.548, 0.126, 0.359],
    [0.487, 0.116, 0.365],
    [0.451, 0.103, 0.383],
    [0.421, 0.085, 0.419],
    [0.405, 0.052, 0.476],
  ]
  surface(
    m,
    36,
    rows.length - 1,
    (u, v) => {
      const [y, r, z] = rows[Math.round(v * (rows.length - 1))]
      const a = u * 2 - 1
      return [r * a, y + 0.003 * a * a, z + 0.006 * a * a + 0.093 * a ** 12]
    },
    blue,
  )
  for (const s of [-1, 1]) {
    const rim = (v: number) => {
      const [y, r, z] = rows[Math.round(v * (rows.length - 1))]
      return [r, z, y]
    }
    // Shadowed storage shelves alongside the neck of the stack.
    surface(
      m,
      12,
      rows.length - 6,
      (u, v) => {
        const [r, z, y] = rim((4 + v * (rows.length - 6)) / (rows.length - 1))
        const w = 0.236 + 0.022 * Math.sin(v * Math.PI) - 0.122 * v ** 5
        return [s * lerp(r * 0.9, w, u), y, z + 0.055 + 0.072 * Math.sin(Math.PI * u)]
      },
      shadow,
      0,
    )
    sweep(
      m,
      points(26, (t) => [
        s * (0.234 + 0.023 * Math.sin(t * Math.PI) - 0.108 * t ** 5),
        0.752 - 0.309 * t - 0.025 * t ** 6,
        0.431 + 0.048 * t ** 3,
        0.019,
        0.026,
      ]),
      pearl,
      23,
      12,
      [0, 0, 1],
    )
    vent(m, s * 0.171, 0.781, 0.344, s * 0.087)
    vent(m, s * 0.65, 0.753, 0.395, -s * 0.141)
  }
  const ink = 0xcad2c9
  panel(m, [0, 0.78, 0.349], 0.204, 0.073, 0.039, 0.014, edge)
  panel(m, [0, 0.78, 0.347], 0.198, 0.066, 0.013, 0.013, 0x505963)
  panel(m, [0.013, 0.78, 0.344], 0.103, 0.049, 0.011, 0.008, 0x1d272c)
  rotary(m, -0.062, 0.786, 0.347, 0.018, 0x343e45, 0x78828c, ink)
  for (let i = 0; i < 3; i++)
    button(m, 0.082, 0.763 + i * 0.017, 0.34, 0.022, 0.013, [['AM', 'FM', 'CD'][i], ink], graphite)
  for (let i = 0; i < 2; i++)
    button(m, -0.076 + 0.032 * i, 0.759, 0.34, 0.029, 0.011, [['H', 'M'][i], ink], graphite)
  panel(m, [0, 0.712, 0.349], 0.244, 0.031, 0.023, 0.014, 0x293440)
  hazard(m, -0.098, 0.712, 0.341)
  for (let i = 0; i < 2; i++)
    button(m, -0.06 + i * 0.039, 0.712, 0.342, 0.036, 0.023, [i ? 'REAR' : 'A/C', ink], 0x3c454c)
  panel(m, [0.062, 0.712, 0.343], 0.093, 0.017, 0.012, 0.007, black)
  button(m, 0.051, 0.712, 0.337, 0.021, 0.016, 0, pearl)
  for (let i = -1; i <= 1; i++) climate(m, 0.086 * i, 0.644, 0.346, 0.031, ink, true, i === -1)
  button(m, 0, 0.592, 0.348, 0.069, 0.011, ['SECURITY', ink])
  panel(m, [0, 0.549, 0.343], 0.223, 0.064, 0.031, 0.009, 0x343e48)
  panel(m, [0, 0.56, 0.339], 0.135, 0.008, 0.01, 0.003, black, 0)
  for (const s of [-1, 1]) rotary(m, s * 0.091, 0.557, 0.343, 0.011)
  for (let i = 0; i < 6; i++)
    button(m, -0.086 + 0.0344 * i, 0.532, 0.337, 0.031, 0.018, [String(i + 1), ink], 0x475463)
  panel(m, [0, 0.483, 0.359], 0.208, 0.057, 0.03, 0.009, graphite)
  panel(m, [0, 0.484, 0.355], 0.195, 0.049, 0.013, 0.006, black, 0)
  panel(m, [0, 0.464, 0.352], 0.188, 0.008, 0.016, 0.003, 0x555e67)
  padded(m, [0, 0.437, 0.413], [0.139, 0.046, 0.034], blue, 23, 0.57)
  panel(m, [-0.025, 0.435, 0.375], 0.122, 0.026, 0.019, 0.009, 0x495863)
  rotary(m, 0.069, 0.439, 0.374, 0.015, 0x202328, 0x777d83)
}

function kneePanels(m: Batch) {
  // The lower moulding curls up at both outer vents. Keep the side opening
  // continuous right down to the floor; there is no high centre tunnel.
  for (const s of [-1, 1]) {
    const face = (u: number, t: number, depth = 0): Point => {
      const a = 2 * u - 1
      return [
        s * (0.474 + 0.24 * a + 0.009 * a * t),
        0.386 + 0.368 * t + 0.029 * (1 - t) * a * a - 0.048 * t * a * a,
        0.395 + 0.103 * (1 - t) ** 3 + 0.044 * a * a + 0.029 * t * t + depth,
      ]
    }
    surface(m, road(m) ? 16 : 30, road(m) ? 10 : 21, face, pearl)
    for (const k of [0, 1]) {
      surface(m, 24, 3, (u, v) => face(k, u, 0.116 * v), pearl)
      surface(m, 24, 3, (u, v) => face(u, k, 0.13 * v), k === 1 ? blue : edge)
    }
    if (s < 0) {
      panel(m, [-0.603, 0.679, 0.401], 0.089, 0.051, 0.041, 0.01, 0x616a70)
      for (const x of [-0.622, -0.583])
        button(m, x, 0.679, 0.397, 0.032, 0.032, [x < -0.6 ? 'L' : 'R', 0xc0c4c6], edge)
      panel(m, [-0.478, 0.534, 0.395], 0.278, 0.048, 0.048, 0.019, edge)
      panel(m, [-0.478, 0.534, 0.392], 0.262, 0.036, 0.011, 0.015, black, 0)
    } else {
      const line = (u: number, v: number): Joint => [...face(u, v, -0.001), 0.0019]
      for (const u of [0.043, 0.958]) {
        sweep(
          m,
          points(24, (t) => line(u, 0.073 + 0.894 * t)),
          edge,
          23,
          5,
        )
      }
      for (const t of [0.073, 0.636, 0.967]) {
        sweep(
          m,
          points(36, (u) => line(0.043 + 0.915 * u, t)),
          edge,
          23,
          6,
        )
      }
      padded(m, [0.477, 0.624, 0.405], [0.071, 0.045, 0.012], edge, 23, 0.71)
      padded(m, [0.477, 0.607, 0.396], [0.065, 0.029, 0.012], pearl, 23, 0.75)
      panel(m, [0.477, 0.625, 0.379], 0.12, 0.015, 0.023, 0.006, shadow, 0)
      padded(m, [0.477, 0.646, 0.39], [0.064, 0.018, 0.016], 0x858d95, 23, 0.64)
      for (let j = -4; j <= 4; j++)
        m.box([0.477 + j * 0.011, 0.645, 0.374], 0.003, 0.006, 0.003, 0x69757d, 23)
    }
  }
}

export function yarixDash(m: Batch) {
  scuttle(m)
  kneePanels(m)
  dashFace(m)
}

// Inner door stampings follow the short front door, swept belt and rear
// wheel tub. The panel edge curves inboard before it reaches either liner.
export function yarixDoor(m: Batch, s: number, floor: number) {
  const simple = road(m)
  const at = (z: number, y: number, h = 0): Point => {
    const along = Math.min(1, Math.max(0, (Math.abs(z) - 0.729) / 0.211))
    const below = Math.min(1, Math.max(0, (0.758 - y) / 0.147))
    const taper = Math.min(1, Math.max(0, (-z - 1.27) / 0.3))
    return [s * (0.777 + h - 0.297 * along * below - 0.052 * taper * taper), y, z]
  }
  const top = (z: number) => 0.929 - 0.057 * z
  const shell = (u: number, v: number) => {
    const z = lerp(-1.565, 1.067, u)
    const profile = [
      [floor - 0.032, -0.047],
      [floor + 0.059, -0.025],
      [0.509, -0.021],
      [0.618, -0.031],
      [top(z) - 0.071, -0.039],
      [top(z) - 0.016, -0.024],
      [top(z), 0.003],
      [top(z) + 0.005, 0.036],
      [top(z) - 0.013, 0.053],
    ]
    const [y, d] = profile[Math.round(v * 8)]
    return at(z, y, d)
  }
  surface(m, simple ? 28 : 42, 8, shell, pearl)
  sweep(
    m,
    points(36, (u) => {
      const z = lerp(-1.56, 1.06, u)
      return [...at(z, top(z) + 0.009, 0.031), 0.009]
    }),
    shadow,
    23,
    7,
  )
  for (const front of [true, false]) {
    const back = front ? -0.218 : -1.09,
      end = front ? 0.5 : -0.261
    const card = (u: number, v: number, d = 0): Point => {
      const a = curve(Math.cos(tau * u), 0.63) * v,
        b = curve(Math.sin(tau * u), 0.66) * v
      const z = lerp(back, end, 0.5 + 0.468 * a)
      return at(
        z,
        top(z) - 0.167 + 0.127 * b + 0.015 * a * b - 0.032 * (1 - b) * a,
        -0.053 - 0.022 * (1 - v * v) + d,
      )
    }
    surface(m, simple ? 24 : 48, simple ? 4 : 8, (u, v) => card(u, 1 - v * 0.998), 0x758b97, 27.68, true)
    sweep(
      m,
      points(simple ? 24 : 48, (t) => [...card(t, 1, -0.008), 0.006]),
      edge,
      23,
      6,
    )
    const z = front ? -0.011 : -0.685
    const pull = (t: number): Joint => {
      const w = 0.023 + 0.018 * Math.sin(Math.PI * t)
      return [
        s * (0.698 - 0.046 * Math.sin(Math.PI * t)),
        0.573 + 0.026 * t + 0.121 * t ** 3 + (front ? 0 : 0.057),
        z - 0.204 + 0.371 * t,
        w,
        0.041,
      ]
    }
    sweep(m, points(simple ? 10 : 20, pull), 0x7e8b96, 23, simple ? 8 : 12, [0, 1, 0], 0.53)
    const handleZ = front ? 0.271 : -0.428,
      handleY = top(handleZ) - 0.127
    const recess = (u: number, v: number, d = 0): Point => {
      const a = curve(Math.cos(tau * u), 0.76) * v,
        b = curve(Math.sin(tau * u), 0.76) * v
      return [
        s * (0.693 - 0.011 * v * v + d),
        handleY + 0.041 * b - 0.015 * a,
        handleZ + 0.078 * a * (1 + 0.28 * b),
      ]
    }
    surface(m, simple ? 16 : 32, simple ? 4 : 7, (u, v) => recess(u, 1 - v * 0.998), shadow, 0, true)
    sweep(
      m,
      points(simple ? 16 : 32, (t) => [...recess(t, 1), 0.011]),
      0x626e78,
      23,
      8,
    )
    sweep(
      m,
      [
        [s * 0.663, handleY + 0.013, handleZ + 0.052, 0.013],
        [s * 0.65, handleY + 0.021, handleZ + 0.039, 0.011],
        [s * 0.656, handleY + 0.028, handleZ - 0.057, 0.007],
      ],
      0x939ca4,
      23,
      10,
    )
    m.box([s * 0.661, handleY + 0.017, handleZ + 0.047], 0.011, 0.008, 0.009, 0xa63024)
    const pocket = front ? 0.201 : -0.57
    padded(
      m,
      [s * 0.701, 0.445, pocket],
      [0.059, 0.079, front ? 0.304 : 0.216],
      0x90989e,
      23,
      0.44,
      ([x, y, z], _, v, w) => [x + s * 0.023 * w * w, y + 0.041 * w - 0.012 * w * w * v, z],
    )
    padded(
      m,
      [s * 0.702, 0.516, pocket],
      [0.043, 0.01, front ? 0.273 : 0.186],
      edge,
      0,
      0.48,
      ([x, y, z], _, __, w) => [x, y + 0.041 * w, z],
    )
  }
  // Slanted switch panel and the large round front speaker.
  const switchPod: Point = [s * 0.668, 0.664, 0.201]
  padded(m, switchPod, [0.057, 0.024, 0.106], edge, 23, 0.51, ([x, y, z], _, __, w) => [x, y + 0.039 * w, z])
  for (const j of s < 0 ? [-1, 1] : [0])
    for (const i of [-1, 1]) {
      const z = 0.201 + j * 0.033,
        x = s * 0.668 + i * 0.019,
        y = 0.69 + j * 0.012
      padded(
        m,
        [x, y, z],
        [0.014, 0.009, 0.023],
        0x313941,
        23,
        0.46,
        ([x, y, z], _, __, w) => [x, y + 0.009 * w, z],
        12,
      )
      m.box([x, y + 0.01, z + 0.007], 0.012, 0.001, 0.002, 0xabb0b6, 23)
    }
  const speaker = (u: number, r: number, h: number): Point => [
    s * (0.716 + h),
    0.461 + r * Math.sin(tau * u),
    0.645 + (r * Math.cos(tau * u)) / 0.9,
  ]
  const rim = [
    [0.119, 0.033],
    [0.115, 0.001],
    [0.109, -0.004],
    [0.104, -0.006],
    [0.1, 0],
  ]
  surface(
    m,
    simple ? 20 : 40,
    4,
    (u, v) => speaker(u, ...(rim[Math.round(4 * v)] as [number, number])),
    pearl,
    23,
    true,
  )
  surface(m, simple ? 20 : 36, 4, (u, v) => speaker(u, 0.101 * (1 - 0.998 * v), -0.003 * v), edge, 15, true)
  if (!simple)
    for (let i = -8; i <= 8; i++) {
      const z = 0.645 + i * 0.011
      const h = Math.sqrt(0.087 ** 2 - (i * 0.01) ** 2)
      m.beam([s * 0.711, 0.461 - h, z], [s * 0.711, 0.461 + h, z], 0.0017, 0x566570, 23)
    }
  padded(m, [s * 0.384, floor + 0.01, 0.194], [0.246, 0.02, 0.338], 0x202730, 28, 0.34)
}

export function yarixSeats(m: Batch) {
  const trim = 0x566977,
    insert = 0x778e9c,
    welt = 0x465361,
    rail = 0x20262c
  const lite = road(m),
    sections = lite ? 12 : 24
  for (const side of [-1, 1]) {
    const x = side * 0.401
    // Continuous outer contour and scalloped textile insert, including
    // the rounded solid-colour shoulder above the patterned fabric.
    const pos = (u: number, v: number, h = 0): Point => {
      const a = 2 * u - 1,
        b = Math.abs(a),
        width = 0.245 + 0.013 * Math.sin(Math.PI * v) - 0.066 * v ** 4
      const z = -0.341 - 0.141 * v + 0.054 * v ** 4 + 0.054 * b ** 3 * (1 - v ** 2)
      return [x + width * a, 0.467 + 0.616 * v - 0.031 * b ** 4 - 0.051 * b * b * v ** 5, z + h]
    }
    surface(m, sections, sections, pos, trim, 28)
    surface(
      m,
      sections,
      lite ? 9 : 15,
      (u, v) => {
        const a = Math.cos(Math.PI * u)
        return pos((a + 1) * 0.5, v, -0.141 * Math.sin(Math.PI * u) ** 0.61)
      },
      trim,
      28,
    )
    for (const end of [0, 1])
      surface(
        m,
        sections,
        lite ? 3 : 5,
        (u, v) => {
          const a = Math.cos(Math.PI * u)
          return pos((a + 1) * 0.5, end, -0.141 * Math.sin(Math.PI * u) ** 0.61 * v)
        },
        trim,
        28,
      )
    const center = (u: number, v: number, h = 0) => {
      const a = u * 2 - 1,
        w = 0.291 + 0.017 * Math.sin(Math.PI * v)
      return pos(
        0.5 + w * a,
        0.078 + v * (0.64 + 0.126 * a * a),
        0.003 + h + 0.012 * (1 - a * a) * Math.sin(Math.PI * v),
      )
    }
    surface(m, lite ? 12 : 20, lite ? 9 : 15, center, insert, 27.68)
    sweep(
      m,
      points(sections, (t) => [...center(t, 1), 0.0026]),
      welt,
      28,
      6,
    )
    for (const end of [0, 1]) {
      sweep(
        m,
        points(lite ? 12 : 20, (t) => [...center(end, t), 0.0022]),
        welt,
        28,
        6,
      )
      sweep(
        m,
        points(sections, (t) => [...pos(end, t), 0.0022]),
        welt,
        28,
        6,
      )
      const xp = x + (end - 0.5) * 0.168
      m.beam([xp, 1.035, -0.483], [xp, 1.182, -0.483], 0.008, 0x9ca3a7, 13)
      padded(m, [xp, 1.081, -0.483], [0.021, 0.008, 0.021], rail, 23, 0.72, undefined, 12)
      m.box([x + (end - 0.5) * 0.324, 0.317, -0.172], 0.038, 0.039, 0.48, rail, 23)
    }
    padded(
      m,
      [x, 1.202, -0.48],
      [0.148, 0.096, 0.073],
      trim,
      28,
      0.73,
      ([x, y, z], u, v) => [x, y - 0.009 * u * u, z - 0.023 * v],
      28,
    )
    sweep(
      m,
      points(lite ? 20 : 36, (t) => [
        x + 0.147 * curve(Math.cos(t * tau), 0.72),
        1.202 + 0.094 * curve(Math.sin(t * tau), 0.73),
        -0.48 - 0.022 * Math.sin(t * tau),
        0.002,
      ]),
      welt,
      28,
      5,
    )
    padded(m, [x, 0.403, -0.142], [0.251, 0.099, 0.273], trim, 28, 0.49, ([x, y, z], u, _, w) => [
      x,
      y + 0.028 * w + 0.029 * u * u,
      z,
    ])
    padded(m, [x, 0.485, -0.122], [0.169, 0.029, 0.221], insert, 27.68, 0.47, ([x, y, z], u, _, w) => [
      x,
      y + 0.028 * w + 0.023 * u * u,
      z,
    ])
    if (!lite) {
      const handle = x + 0.243 * side
      padded(m, [handle, 0.453, -0.312], [0.024, 0.049, 0.069], edge, 23, 0.52)
      padded(m, [handle, 0.458, -0.218], [0.021, 0.019, 0.091], rail, 23, 0.51)
      padded(m, [x, 0.36, -0.446], [0.201, 0.072, 0.033], rail, 23, 0.53)
      padded(m, [x, 0.747, -0.547], [0.164, 0.113, 0.016], trim, 28, 0.51, ([x, y, z], _, v) => [
        x,
        y,
        z - 0.022 * v,
      ])
    }
    const latch = x - side * 0.252
    m.beam([latch, 0.349, -0.295], [latch, 0.571, -0.275], 0.016, rail)
    padded(m, [latch, 0.556, -0.274], [0.023, 0.031, 0.034], shadow, 23, 0.49)
    padded(m, [latch, 0.582, -0.274], [0.018, 0.01, 0.026], 0xb83d34, 23, 0.41)
  }
  // Split folding bench with two adjustable rear head restraints.
  padded(m, [0, 0.388, -0.942], [0.531, 0.126, 0.221], trim, 28, 0.46)
  padded(m, [0, 0.522, -0.94], [0.532, 0.048, 0.212], trim, 28, 0.43)
  for (const s of [-1, 1]) {
    const x = s * 0.263
    padded(m, [x, 0.773, -1.236], [0.263, 0.279, 0.082], trim, 28, 0.47, ([x, y, z], u, v) => [
      x + s * 0.077 * Math.max(0, s * u) * Math.max(0, v),
      y - 0.021 * u * u,
      z - 0.052 * v,
    ])
    padded(m, [x, 0.738, -1.15], [0.205, 0.193, 0.018], insert, 27.68, 0.5, ([x, y, z], _, v) => [
      x,
      y,
      z - 0.039 * v,
    ])
    padded(m, [x, 0.553, -0.924], [0.207, 0.031, 0.188], insert, 27.68, 0.46)
    for (const t of [-1, 1])
      m.beam([x + t * 0.068, 1.008, -1.27], [x + t * 0.068, 1.145, -1.27], 0.007, 0x828e96, 13)
    padded(m, [x, 1.141, -1.27], [0.137, 0.07, 0.062], trim, 28, 0.72)
  }
}
