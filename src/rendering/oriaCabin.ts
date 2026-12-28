import type { Batch, Point } from './geometry'
import { TrimBatch, printKey } from './keycaps'
import { black } from './dashControls'
import { curve, outline, padded, surface, sweep, type Joint } from './trimGeometry'
import { clamp, mix } from '../../shared/roads'

export const espresso = 0x442f28,
  walnut = 0x60341f,
  thread = 0xdbb08a,
  aluminium = 0xdad3c8,
  ice = 0xbbdfff
const cognac = 0xa16846,
  piping = 0x875537,
  shade = 0x2d1f1c,
  tau = 2 * Math.PI
export const showroom = (m: Batch) => !(m instanceof TrimBatch && m.roadLod)

function stitch(m: Batch, point: (t: number) => Point, count: number, radius = 0.0008) {
  if (!showroom(m)) return
  for (let j = 0; j < count; j++) m.beam(point(j / count), point((j + 0.64) / count), radius, thread, 23)
}

// The raised hide and the two diagonal seams follow the same coordinates
// as the diamond insert in the trim shader. Keep a soft roll at the edges.
function quilt(m: Batch, at: (u: number, v: number, h: number) => Point, front: boolean) {
  const full = showroom(m)
  const relief = (u: number, v: number) => {
    const a = 13 * 0.326 * u,
      b = 18 * 0.326 * v
    const dome = Math.cos(Math.PI * (a + b)) * Math.cos(Math.PI * (a - b))
    return (
      0.007 * dome * dome * Math.min(1, 13 * Math.abs(Math.sin(3 * Math.PI * v))) -
      0.018 * (Math.abs(u * 2 - 1) ** 8 + Math.abs(v * 2 - 1) ** 10)
    )
  }
  surface(
    m,
    full ? (front ? 36 : 26) : 12,
    full ? (front ? 48 : 32) : 15,
    (u, v) => at(u, v, relief(u, v)),
    cognac,
    28.41,
  )
  if (!full) return
  for (const t of [1 / 3, 2 / 3]) {
    const p = (u: number) => at(u, t, relief(u, t) + 0.0013)
    sweep(
      m,
      Array.from({ length: 37 }, (_, i): Joint => [...p(i / 36), 0.00115]),
      0x67391f,
      23,
      5,
    )
  }
}

function headrest(m: Batch, x: number, y: number, z: number, w: number, h: number, gap: number) {
  const full = showroom(m)
  for (const s of [-1, 1]) {
    const a = x + s * w * 0.472
    sweep(
      m,
      [
        [a, y - h - gap - 0.021, z, 0.007],
        [a, y - h + 0.033, z, 0.007],
      ],
      aluminium,
      29,
      full ? 10 : 6,
      [1, 0, 0],
    )
    padded(m, [a, y - h - gap, z], [0.021, 0.008, 0.018], shade, 23, 0.48, undefined, 12)
  }
  const depth = 0.071
  padded(
    m,
    [x, y, z],
    [w, h, depth],
    espresso,
    23,
    0.621,
    ([a, b, c], u, v) => [a + (x - a) * 0.062 * v, b, c + 0.006 * u * u + 0.006 * v],
    24,
  )
  if (!full) return
  // Match the superellipsoid on the front surface instead of drawing the
  // perimeter onto a flat cap. Both seams roll around the lower corners.
  const line = (t: number, d: number): Point => {
    const u = curve(Math.cos(t * tau), 0.621) * d
    const v = curve(Math.sin(t * tau), 0.621) * d
    const face = (1 - d ** (2 / 0.621)) ** (0.621 / 2)
    return [x + u * w * (1 - 0.062 * v), y + v * h, z + depth * face + 0.006 * u * u + 0.006 * v + 0.0011]
  }
  sweep(
    m,
    Array.from({ length: 49 }, (_, i): Joint => [...line(i / 48, 0.934), 0.00145]),
    piping,
    23,
    6,
  )
  stitch(m, (t) => line(t, 0.877), 68)
}

function frontSeat(m: Batch, s: number) {
  const x = s * 0.405,
    full = showroom(m)
  const spine = (v: number) => -0.382 - 0.165 * v + 0.023 * v ** 5
  const reach = (v: number) => 0.169 - 0.016 * v - 0.025 * (v * 2 - 1) ** 4
  const wave = (v: number) => 0.016 * Math.exp(-(((v - 0.276) / 0.173) ** 2))
  padded(
    m,
    [x, 0.747, -0.453],
    [0.244, 0.316, 0.079],
    espresso,
    23,
    0.448,
    ([a, b, c], u, v) => [
      x + (a - x) * (1 - v * 0.055 - 0.104 * v ** 6),
      b,
      c + 0.453 + spine(0.5 + v * 0.5) + 0.011 * u * u,
    ],
    24,
  )
  for (const side of [-1, 1]) {
    // Wrap the wings across the narrow waist and into the shoulder saddle.
    const bolster = (v: number, t: number, offset = 0): Point => {
      const p = v * 2 - 1,
        k = (1 - (0.9999 * p) ** 6) ** 0.44
      const z = spine(v) + 0.062 + 0.021 * (1 - v) - 0.037 * p ** 4
      return [
        x + side * (reach(v) + 0.03 + (0.054 * k + offset) * curve(Math.cos(t), 0.707)),
        0.445 + 0.61 * v,
        z + (0.076 * k + offset) * curve(Math.sin(t), 0.707),
      ]
    }
    surface(m, full ? 22 : 12, full ? 24 : 14, (u, v) => bolster(v, tau * u), espresso, 23, true)
    if (full) {
      const edge = (t: number) => 0.067 + 0.906 * t
      sweep(
        m,
        Array.from({ length: 26 }, (_, i): Joint => [...bolster(edge(i / 25), 2.27, 0.001), 0.0014]),
        piping,
        23,
        6,
      )
      for (const a of [2.158, 2.057]) stitch(m, (t) => bolster(edge(t), a, 0.0014), 57)
    }
  }
  quilt(
    m,
    (u, v, h) => {
      const t = 0.04 + v * 0.892,
        a = u * 2 - 1
      return [x + a * (reach(t) + 0.012), 0.444 + 0.6 * t, spine(t) + 0.092 + wave(t) + 0.018 * a * a + h]
    },
    true,
  )
  if (full) {
    const seam = (t: number): Point => {
      const a = t * 2 - 1
      return [x + 0.156 * a, 1.01 - 0.016 * a * a, spine(0.939) + 0.084 + 0.019 * a * a]
    }
    sweep(
      m,
      Array.from({ length: 23 }, (_, i): Joint => [...seam(i / 22), 0.0018]),
      piping,
      23,
      5,
    )
    stitch(
      m,
      (t) => {
        const [a, b, c] = seam(t)
        return [a, b + 0.006, c - 0.002]
      },
      34,
    )
  }
  headrest(m, x, 1.178, -0.513, 0.139, 0.088, 0.031)
  padded(m, [x, 0.389, -0.13], [0.252, 0.077, 0.258], espresso, 23, 0.416, undefined, 24)
  quilt(
    m,
    (u, v, h) => [
      x + (2 * u - 1) * 0.174,
      0.472 + 0.025 * v + h + 0.015 * (2 * u - 1) ** 2,
      -0.354 + 0.466 * v,
    ],
    true,
  )
  for (const side of [-1, 1]) {
    padded(
      m,
      [x + side * 0.196, 0.447, -0.122],
      [0.057, 0.079, 0.231],
      espresso,
      23,
      0.52,
      ([a, b, c], _u, _v, w) => [a, b + 0.013 * w, c],
      20,
    )
    if (full) {
      for (const a of [0.48, 0.584]) {
        stitch(
          m,
          (t) => {
            const w = 1.754 * t - 0.877
            const v = (1 - a ** (2 / 0.52) - Math.abs(w) ** (2 / 0.52)) ** (0.52 / 2)
            return [x + side * (0.196 - 0.057 * a), 0.448 + 0.079 * v + 0.013 * w, -0.122 + 0.231 * w]
          },
          47,
        )
      }
      m.box([x + side * 0.151, 0.327, -0.164], 0.051, 0.066, 0.466, black)
    }
  }
  buckle(m, s * 0.146, 0.511, -0.304)
}

function buckle(m: Batch, x: number, y: number, z: number) {
  padded(m, [x, y - 0.031, z], [0.019, 0.053, 0.024], black, 23, 0.39, undefined, 12)
  padded(m, [x, y + 0.018, z + 0.009], [0.014, 0.009, 0.014], 0xe33728, 23, 0.42, undefined, 12)
}

export function oriaSeats(m: Batch) {
  for (const s of [-1, 1]) frontSeat(m, s)
  // One rear bench. Taper the base around the inner wheel housings, while
  // keeping the shoulders wide under the two fixed quarter lights.
  const begin = m.pos.length
  padded(m, [0, 0.388, -0.851], [0.672, 0.086, 0.213], espresso, 23, 0.407, undefined, 28)
  padded(
    m,
    [0, 0.702, -1.087],
    [0.686, 0.271, 0.075],
    espresso,
    23,
    0.441,
    ([a, b, c], _u, v) => [a, b, c - 0.084 * v],
    28,
  )
  for (const s of [-1, 0, 1]) {
    const x = s * 0.415,
      width = s ? 0.172 : 0.119
    quilt(
      m,
      (u, v, h) => [
        x + (u * 2 - 1) * width,
        0.467 + 0.486 * v,
        -0.898 - 0.169 * v + 0.012 * (u * 2 - 1) ** 2 + h,
      ],
      false,
    )
    quilt(m, (u, v, h) => [x + (u * 2 - 1) * width, 0.481 + 0.009 * v + h, -0.948 + 0.294 * v], false)
    headrest(m, x, s ? 1.057 : 1.034, -1.127, s ? 0.113 : 0.09, s ? 0.074 : 0.061, 0.016)
    if (s) {
      for (const offset of [0.185, 0.617])
        padded(
          m,
          [s * offset, 0.708, -1.026],
          [0.069, 0.258, 0.072],
          espresso,
          23,
          0.531,
          ([a, b, c], _u, v) => [a, b, c - 0.082 * v],
          16,
        )
      buckle(m, s * 0.175, 0.485, -0.889)
    }
  }
  for (let i = begin; i < m.pos.length; i += 3) {
    const x = m.pos[i],
      y = m.pos[i + 1],
      z = m.pos[i + 2]
    const depth = clamp((-z - 0.89) / 0.127) * clamp((0.789 - y) / 0.131)
    m.pos[i] -= Math.sign(x) * Math.max(0, Math.abs(x) - 0.359) * 0.493 * depth
  }
}

function speaker(m: Batch, s: number, y: number, z: number, size: number) {
  const full = showroom(m)
  const dish = (radius: number, depth: number, t: number): Point => [
    s * (0.721 - depth),
    y + Math.sin(t * tau) * radius * size,
    z + Math.cos(t * tau) * radius * size,
  ]
  const profile = [
    [1.09, -0.026],
    [1.032, 0.002],
    [0.979, 0.005],
    [0.946, 0],
  ]
  surface(
    m,
    full ? 40 : 20,
    3,
    (u, v) => {
      const [r, d] = profile[Math.round(3 * v)]
      return dish(r, d, u)
    },
    aluminium,
    29,
    true,
  )
  surface(
    m,
    full ? 40 : 20,
    7,
    (u, v) => dish(0.957 - 0.955 * v, 0.001 + 0.006 * (2 - v) * v, u),
    0x282324,
    31,
    true,
  )
  if (!full) return
  for (const radius of [0.17, 0.25, 0.81])
    sweep(
      m,
      Array.from({ length: 29 }, (_, i): Joint => [
        ...dish(radius, 0.0086 - 0.006 * radius ** 2, i / 28),
        0.0011,
      ]),
      0x665e59,
      29,
      5,
      [1, 0, 0],
    )
  for (let i = 0; i < 42; i++) {
    const a = i / 42
    m.beam(dish(0.33, 0.007, a), dish(0.762, 0.0039, a + 0.026), 0.00066, 0x5c534d, 29)
  }
}

function doorCard(m: Batch, s: number, floor: number, rear: boolean) {
  const full = showroom(m)
  const start = rear ? -1.295 : -0.118,
    end = rear ? -0.154 : 0.862
  const top = (z: number) => 0.908 - 0.011 * z
  const point = (z: number, y: number, x: number): Point => [s * x, y, z]
  // Below the waist the rear door closes forward of the tyre. The inner
  // return has to follow the same opening as the visible outer panel.
  const tail = (y: number) => (rear ? mix(-0.907, start, clamp((y - 0.52) / 0.32) ** 2) : start)
  const rows = [
    [0.815, 0],
    [0.775, 0.003],
    [0.751, 0.013],
    [0.741, 0.034],
    [0.742, 0.075],
    [0.753, 0.092],
    [0.756, 0.159],
    [0.742, 0.183],
    [0.731, 0.31],
    [0.735, 0.374],
    [0.749, 0.429],
    [0.752, 0.517],
    [0.724, 0.563],
    [0.721, 0.652],
  ]
  surface(
    m,
    20,
    rows.length - 1,
    (u, v) => {
      const [x, drop] = rows[Math.round(v * (rows.length - 1))]
      const z = mix(tail(0.912 - drop), end, u)
      return point(z, Math.max(floor - 0.012, top(z) - drop), x)
    },
    espresso,
  )
  const rail = (u: number, drop: number, x: number) => {
    const z = mix(tail(0.912 - drop), end, u)
    return point(z, top(z) - drop, x - 0.005 * Math.sin(Math.PI * u))
  }
  surface(m, 22, 5, (u, v) => rail(u, 0.091 + v * 0.067, 0.75 - 0.004 * Math.sin(Math.PI * v)), walnut, 29.42)
  surface(m, 22, 8, (u, v) => rail(u, 0.166 + v * 0.21, 0.741 - 0.018 * Math.sin(Math.PI * v)), cognac)
  for (const [drop, x, r, colour, kind] of [
    [0, 0.794, 0.008, black, 23],
    [0.087, 0.745, 0.0032, aluminium, 29],
    [0.156, 0.74, 0.0045, aluminium, 29],
    [0.166, 0.737, 0.0021, ice, 3],
  ])
    sweep(
      m,
      Array.from({ length: 24 }, (_, i): Joint => [...rail(i / 23, drop, x), r]),
      colour,
      kind,
      6,
    )
  stitch(m, (u) => rail(u, 0.049, 0.736), 86)
  const handleZ = rear ? -0.337 : 0.224
  padded(m, point(handleZ, 0.683, 0.721), [0.023, 0.048, 0.119], shade, 23, 0.43, undefined, 20)
  padded(m, point(handleZ, 0.683, 0.702), [0.011, 0.039, 0.108], black, 23, 0.43)
  sweep(
    m,
    [
      [...point(handleZ + 0.09, 0.691, 0.713), 0.016, 0.012],
      [...point(handleZ + 0.065, 0.686, 0.681), 0.015, 0.009],
      [...point(handleZ + 0.038, 0.675, 0.678), 0.012, 0.009],
      [...point(handleZ - 0.048, 0.675, 0.676), 0.011, 0.007],
      [...point(handleZ - 0.082, 0.684, 0.675), 0.008, 0.005],
      [...point(handleZ - 0.087, 0.686, 0.676), 0.0002, 0.0002],
    ],
    aluminium,
    29,
    10,
    [0, 1, 0],
    0.57,
  )
  const arm = (t: number, inset = 0, lift = 0): Point =>
    point(rear ? mix(-0.835, -0.21, t) : mix(-0.109, 0.366, t), 0.513 + 0.049 * t + lift, 0.701 - inset)
  sweep(
    m,
    Array.from({ length: 15 }, (_, i): Joint => [...arm(i / 14), 0.057, 0.044]),
    espresso,
    23,
    12,
    [1, 0, 0],
    0.514,
  )
  for (const t of [0, 1]) padded(m, arm(t), [0.057, 0.043, 0.044], espresso, 23, 0.52, undefined, 12)
  stitch(m, (t) => arm(t, 0.056, 0.019), 50)
  const driver = !rear && s < 0
  const [x, y, z] = arm(rear ? 0.706 : 0.616, 0.007, 0.045)
  padded(m, [x, y, z], [0.039, 0.011, driver ? 0.1 : 0.062], shade, 23, 0.373, ([a, b, c]) => [
    a,
    b + 0.084 * (c - z),
    c,
  ])
  for (const j of driver ? [-1, 1] : [0])
    for (const k of driver ? [-1, 1] : [0]) {
      const u = x + s * j * 0.015,
        w = z + 0.029 * k,
        h = y + 0.012 + 0.002 * k
      padded(m, [u, h, w], [0.013, 0.007, 0.025], 0x1a1a20, 23, 0.32, undefined, 12)
      if (full) {
        m.box([u, h + 0.005, w + 0.018], 0.026, 0.005, 0.006, aluminium, 29)
        m.box([u, h + 0.007, w - 0.005], 0.011, 0.0014, 0.003, ice, 3)
      }
    }
  if (driver) {
    padded(m, [x, y + 0.02, z + 0.076], [0.017, 0.009, 0.017], aluminium, 29, 0.91, undefined, 12)
    padded(m, [x, y + 0.024, z + 0.076], [0.014, 0.009, 0.014], black, 23, 0.84, undefined, 12)
  }
  // Deep lower door bin and perforated circular woofer.
  const binZ = rear ? -0.64 : 0.037
  padded(m, point(binZ, 0.368, 0.722), [0.019, 0.064, 0.166], shade, 23, 0.34)
  padded(m, point(binZ, 0.333, 0.687), [0.023, 0.037, 0.17], espresso, 23, 0.45)
  speaker(m, s, 0.403, rear ? -0.343 : 0.339, rear ? 0.082 : 0.093)
}

export function oriaDoor(m: Batch, s: number, floor: number) {
  doorCard(m, s, floor, true)
  doorCard(m, s, floor, false)
  padded(m, [s * 0.766, 0.584, -0.136], [0.04, 0.324, 0.032], shade, 23, 0.47)
  padded(m, [s * 0.726, 0.895, 0.553], [0.048, 0.06, 0.061], shade, 23, 0.51)
  padded(m, [s * 0.685, 0.902, 0.534], [0.012, 0.029, 0.029], aluminium, 29, 0.9)
  padded(m, [s * 0.68, 0.902, 0.534], [0.013, 0.025, 0.025], black, 31, 0.9)
}

function selector(m: Batch, full: boolean) {
  // Rolled bright bezel encloses a bellows, with the lit gate on the right.
  const z = 0.127
  padded(m, [0, 0.472, z], [0.096, 0.011, 0.113], aluminium, 29, 0.32, undefined, 24)
  padded(m, [0, 0.478, z], [0.09, 0.008, 0.108], black, 23, 0.33, undefined, 24)
  const knuckle = (u: number, v: number, lift = 0): Point => {
    const [dx, dz] = outline(u, 0.131, 0.191, 0.024)
    const shape = 1 - 0.718 * (1 - (1 - v) ** 2.01)
    const draw = 0.008 * Math.sin(18.85 * v + 0.86 * Math.cos(2 * tau * u)) * Math.sin(Math.PI * v)
    return [-0.018 + dx * shape, 0.486 + v * 0.079 + draw + lift, z + dz * shape - 0.007 * v]
  }
  surface(m, 20, full ? 22 : 7, knuckle, shade, 23, true)
  if (full)
    for (const u of [0.27, 0.484, 0.764, 0.968])
      sweep(
        m,
        Array.from({ length: 19 }, (_, i): Joint => [...knuckle(u, i / 18, 0.001), 0.0012]),
        piping,
        23,
        5,
      )
  const x = -0.018
  padded(m, [x, 0.575, z - 0.008], [0.022, 0.032, 0.026], aluminium, 29, 0.59)
  padded(
    m,
    [x, 0.619, z - 0.009],
    [0.034, 0.049, 0.042],
    aluminium,
    29,
    0.6,
    ([a, b, c], _u, v) => [x + (a - x) * (1 + 0.19 * v), b, c - 0.015 * v],
    24,
  )
  padded(
    m,
    [x, 0.627, z - 0.012],
    [0.029, 0.046, 0.045],
    walnut,
    29.42,
    0.592,
    ([a, b, c], _u, v) => [x + (a - x) * (1 + 0.239 * v), b, c - 0.015 * v],
    24,
  )
  padded(m, [x, 0.619, z + 0.034], [0.023, 0.017, 0.011], shade, 23, 0.487)
  if (full) {
    for (const [i, text] of ['P', 'R', 'N', 'D'].entries())
      printKey(m, text, 0.066, 0.487, z + 0.063 - i * 0.042, 0.024, 0.023, 0xe9f5ff, black, Math.PI / 2)
    sweep(
      m,
      [
        [0.044, 0.486, z - 0.076, 0.001],
        [0.044, 0.486, z + 0.076, 0.001],
      ],
      aluminium,
      29,
      6,
    )
  }
}

function controller(m: Batch, full: boolean) {
  const z = -0.062
  padded(m, [0, 0.469, z], [0.102, 0.009, 0.059], aluminium, 29, 0.322, undefined, 24)
  padded(m, [0, 0.472, z], [0.099, 0.008, 0.056], black, 23, 0.33, undefined, 24)
  const profile = [
    [0.043, 0.476],
    [0.043, 0.48],
    [0.035, 0.483],
    [0.032, 0.487],
    [0.036, 0.49],
    [0.036, 0.509],
    [0.033, 0.512],
    [0.027, 0.513],
  ]
  surface(
    m,
    full ? 40 : 16,
    profile.length - 1,
    (u, v) => {
      const [r, y] = profile[Math.round(v * (profile.length - 1))]
      return [r * Math.cos(u * tau), y, z + r * Math.sin(u * tau)]
    },
    aluminium,
    29,
    true,
  )
  padded(m, [0, 0.511, z], [0.03, 0.003, 0.03], espresso, 23, 0.95, undefined, 24)
  if (!full) return
  for (let j = 0; j < 36; j++) {
    const a = (tau * j) / 36
    const edge = (t: number, y: number): Point => [0.036 * Math.cos(t), y, z + 0.036 * Math.sin(t)]
    m.beam(edge(a - 0.042, 0.491), edge(a + 0.042, 0.507), 0.0011, 0x685a4f, 29)
    m.beam(edge(a + 0.042, 0.491), edge(a - 0.042, 0.507), 0.0007, 0x685a4f, 29)
  }
  for (const [j, text] of ['NAV', '↩', '♫', '★'].entries()) {
    const x = j < 2 ? -0.067 : 0.067,
      a = z + (j % 2 ? -0.024 : 0.024)
    padded(m, [x, 0.479, a], [0.022, 0.005, 0.02], 0x222227, 23, 0.31, undefined, 12)
    printKey(m, text, x, 0.4844, a, 0.037, 0.019, ice, 0x222227, Math.PI / 2)
  }
}

export function oriaTunnel(m: Batch) {
  const full = showroom(m)
  padded(m, [0, 0.348, 0.006], [0.149, 0.115, 0.484], espresso, 23, 0.36)
  const deck = (u: number, v: number): Point => {
    const a = u * 2 - 1,
      rise = clamp((v - 0.826) / 0.174)
    return [
      a * (0.12 + 0.025 * v * v + 0.016 * rise),
      0.471 + 0.086 * rise ** 2 - 0.004 * a * a,
      -0.169 + 0.537 * v - 0.031 * rise ** 2,
    ]
  }
  surface(m, 12, 28, deck, walnut, 29.42)
  for (const side of [0, 1]) {
    surface(
      m,
      3,
      28,
      (u, v) => {
        const [x, y, z] = deck(side, v)
        return [x * (1 + 0.128 * u), y - u * 0.165, z]
      },
      espresso,
    )
    sweep(
      m,
      Array.from({ length: 29 }, (_, i): Joint => [...deck(side, i / 28), 0.0038]),
      aluminium,
      29,
      7,
    )
  }
  selector(m, full)
  controller(m, full)
  const armrest = (u: number, w: number, h: number): Point => [
    u * 0.134,
    0.498 + h * 0.073 - 0.005 * w,
    -0.328 + w * 0.197,
  ]
  padded(
    m,
    [0, 0.498, -0.328],
    [0.134, 0.073, 0.197],
    espresso,
    23,
    0.465,
    (_p, u, v, w) => armrest(u, w, v),
    24,
  )
  for (const s of [-1, 1])
    for (const x of [0.761, 0.821])
      stitch(
        m,
        (t) => {
          const w = t * 1.634 - 0.817
          return armrest(s * x, w, (1 - x ** (2 / 0.465) - Math.abs(w) ** (2 / 0.465)) ** (0.465 / 2) + 0.015)
        },
        34,
      )
}
