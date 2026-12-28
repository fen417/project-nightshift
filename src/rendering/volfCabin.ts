import { mix } from '../../shared/roads'
import type { Batch, Point } from './geometry'
import { TrimBatch } from './keycaps'
import { padded, surface, sweep, curve, type Joint } from './trimGeometry'

const graphite = 0x282c32,
  rubber = 0x101319,
  cloth = 0x4b4e53,
  insert = 0x5c6166,
  bright = 0xaeb1b5,
  twill = 27.68

// Coordinates in the cabin frame. The fixed row is narrower below the
// hip line to make room for the high wheel tubs either side of the boot.
export function volfSeats(m: Batch, kaddy = false) {
  const full = !(m instanceof TrimBatch && m.roadLod)
  // One continuous woven insert per face. A shallow draw-down at each
  // transverse stitch keeps the sections joined even at grazing angles.
  function cover(at: (u: number, v: number, loft: number) => Point) {
    const rows = full ? 30 : 12
    const pt = (u: number, v: number): Point => {
      const seam = Math.exp(-((Math.sin(Math.PI * 3 * v) * 4.8) ** 2))
      const a = 2 * u - 1,
        b = 2 * v - 1
      const loft = 0.009 * (1 - seam) - 0.031 * (a ** 12 + b ** 14)
      return at(a, b, loft)
    }
    surface(m, full ? 18 : 10, rows, pt, kaddy ? 0x515356 : insert, kaddy ? 27.56 : twill)
    if (full)
      for (const t of [1 / 3, 2 / 3]) {
        sweep(
          m,
          Array.from({ length: 17 }, (_, j): Joint => [...pt(0.05 + (0.9 * j) / 16, t), 0.0011]),
          0x383b40,
          28,
          5,
        )
      }
  }
  const buckle = (x: number, y: number, z: number) => {
    padded(m, [x, y, z], [0.019, 0.04, 0.026], rubber, 23, 0.41, undefined, 12)
    m.box([x, y + 0.039, z + 0.006], 0.028, 0.009, 0.025, 0xbc2922, 23)
    m.box([x, y + 0.04, z - 0.012], 0.023, 0.002, 0.004, 0x040405)
  }
  function head(x: number, y: number, z: number, front: boolean) {
    const w = front ? 0.12 : 0.113,
      h = front ? 0.099 : 0.072
    for (const d of [-0.067, 0.067]) {
      m.box([x + d, y - h, z - 0.001], 0.012, 0.135, 0.012, bright, 13)
      padded(
        m,
        [x + d, y - h - (front ? 0.036 : 0.018), z],
        [0.02, 0.008, 0.017],
        graphite,
        23,
        0.6,
        undefined,
        12,
      )
    }
    padded(
      m,
      [x, y, z],
      [w, h, front ? 0.08 : 0.058],
      cloth,
      28,
      0.57,
      ([a, b, c], u, v) => [a - u * 0.014 * v, b, c + 0.018 * v - 0.012 * u * u],
      20,
    )
    if (full)
      for (const side of [-1, 1])
        sweep(
          m,
          Array.from({ length: 9 }, (_, j): Joint => {
            const a = (j - 4) * Math.PI * 0.0999,
              t = curve(Math.sin(a), 0.57)
            const r = curve(Math.cos(a), 0.57)
            const u = side * r * curve(Math.cos(0.3 * Math.PI), 0.57)
            const d = r * curve(Math.sin(0.3 * Math.PI), 0.57)
            return [
              x + u * (w - 0.014 * t),
              y + h * t,
              z + d * (front ? 0.08 : 0.058) + 0.018 * t - 0.012 * u * u,
              0.00135,
            ]
          }),
          graphite,
          28,
          5,
          [1, 0, 0],
        )
  }
  for (const side of [-1, 1]) {
    const x = 0.405 * side
    for (const j of [-1, 1]) {
      m.box([x + j * 0.183, 0.355, -0.183], 0.039, 0.052, 0.565, rubber, 23)
      m.box([x + j * 0.183, 0.403, -0.171], 0.027, 0.056, 0.363, graphite, 23)
    }
    padded(m, [x, 0.451, -0.159], [0.245, 0.061, 0.24], graphite, 23, 0.42)
    padded(m, [x, 0.515, -0.16], [0.23, 0.058, 0.247], cloth, 28, 0.39)
    cover((u, v, l) => [
      x + u * (0.171 - 0.011 * v ** 6),
      0.593 + v * 0.015 + 0.019 * u * u + l - (kaddy ? 0.036 * v ** 12 + 0.031 * u ** 12 : 0),
      -0.147 + v * (kaddy ? 0.222 : 0.237) - 0.009 * u * u,
    ])
    const rest = ([a, b, c]: Point, u: number, v: number): Point => [
      a - 0.021 * u * v,
      b,
      c - 0.083 * v + 0.022 * u * u + 0.016 * v * v,
    ]
    padded(m, [x, 0.82, -0.417], [0.24, 0.312, 0.074], cloth, 28, 0.39, rest, 24)
    cover((u, v, l) =>
      rest([x + (0.176 - 0.019 * v ** 6) * u, 0.83 + 0.271 * v, -0.335 + l], u, (0.01 + 0.271 * v) / 0.312),
    )
    for (const j of [-1, 1]) {
      padded(
        m,
        [x + j * 0.202, 0.552, -0.163],
        [0.056, 0.092, 0.244],
        cloth,
        28,
        0.68,
        ([a, b, c], _, v, w) => [a + j * (0.013 * w - 0.008 * v), b - 0.042 * w ** 4, c],
      )
      padded(
        m,
        [x + j * 0.196, 0.822, -0.333],
        [0.062, 0.286, 0.073],
        cloth,
        28,
        0.61,
        ([a, b, c], u, v, w) => [
          a - j * (0.021 * v + 0.026 * v ** 4) - 0.012 * u * v,
          b,
          c - 0.085 * v - 0.045 * v ** 4 + 0.01 * w,
        ],
      )
      if (full) {
        sweep(
          m,
          Array.from({ length: 13 }, (_, i): Joint => {
            const t = i / 6 - 1
            return [
              x + j * (0.162 - 0.02 * t - 0.019 * t ** 4),
              0.824 + 0.244 * t,
              -0.26 - 0.072 * t - 0.039 * t ** 4,
              0.00145,
            ]
          }),
          0x393b3f,
          28,
          5,
          [1, 0, 0],
        )
        padded(m, [x + j * 0.235, 0.529, -0.339], [0.027, 0.082, 0.062], graphite, 23, 0.47, undefined, 12)
      }
    }
    padded(m, [x + side * 0.255, 0.458, -0.153], [0.017, 0.018, 0.097], rubber, 23, 0.36, undefined, 12)
    head(x, 1.266, -0.489, true)
    buckle(side * 0.133, 0.592, -0.274)

    if (kaddy) continue
    const seatX = side * 0.424
    const hip = ([a, b, c]: Point): Point => [
      a,
      b + Math.max(0, Math.min(1, (Math.abs(a) - 0.458) / 0.08)) * (0.14 - 0.72 * (b - 0.59)),
      c,
    ]
    padded(m, [seatX, 0.606, -1.029], [0.236, 0.075, 0.25], cloth, 28, 0.46, hip, 20)
    padded(m, [seatX, 0.645, -1.019], [0.159, 0.05, 0.238], insert, twill, 0.43, hip)
    const back = ([a, b, c]: Point): Point => [
      a,
      b + 0.087 * Math.max(0, (0.85 - b) / 0.208),
      c - 0.27 * (b - 0.91),
    ]
    padded(m, [seatX, 0.918, -1.335], [0.238, 0.276, 0.063], cloth, 28, 0.4, back, 20)
    cover((u, v, l) => back([seatX + u * 0.16, 0.918 + v * 0.25, -1.263 + l]))
    head(seatX, 1.277, -1.385, false)
    buckle(side * 0.182, 0.716, -1.184)
    const pt = (a: number, t: number): Point => [
      side * (0.645 - 0.008 * t) + a,
      0.73 + 0.48 * t,
      -1.209 - 0.121 * t,
    ]
    surface(m, 1, 5, (u, v) => pt((u - 0.5) * 0.043, v), rubber, 28)
    m.beam(pt(-0.026, 0.33), pt(0.026, 0.33), 0.006, bright, 13)
  }
  if (kaddy) {
    // A three-place split bench in front of the wheel tubs. The shorter
    // two-place rear bench sits between them, with room for a footwell.
    for (const last of [false, true]) {
      const z = last ? -1.479 : -0.812
      const pad = last ? 0.67 : 0.643
      const depth = last ? 0.187 : 0.205
      const back = z - depth - 0.065
      const halfSpan = last ? 0.487 : 0.651
      for (const s of [-1, 1]) {
        const x = (halfSpan - 0.103) * s
        m.box([x, 0.446, z], 0.063, 0.19, depth * 1.33, rubber, 23)
        m.box([x, 0.366, z], 0.089, 0.032, depth * 1.96, graphite, 23)
      }
      padded(m, [0, pad - 0.122, z], [halfSpan - 0.01, 0.055, depth], graphite, 23, 0.35)
      for (const side of last ? [-1, 1] : [-1, 0, 1]) {
        const x = side * (last ? 0.244 : 0.426)
        const w = last ? 0.239 : side ? 0.224 : 0.197
        const fabric = side ? cloth : 0x44454b
        padded(m, [x, pad - 0.065, z], [w, 0.077, depth], fabric, 28, 0.45, undefined, 16)
        const lean = ([a, b, c]: Point): Point => [a, b, c - 0.22 * (b - pad - 0.238)]
        padded(m, [x, pad + 0.236, back], [w - 0.003, 0.286, 0.07], fabric, 28, 0.41, lean, 16)
        if (full) {
          cover((u, v, h) => [x + u * (w - 0.048), pad + 0.016 + h + 0.011 * u * u, z + v * (depth - 0.017)])
          cover((u, v, h) => lean([x + u * (w - 0.052), pad + 0.238 + 0.251 * v, back + 0.072 + h]))
          // Release catch, reclining hinge, and a stitched frame on the rear face.
          padded(
            m,
            [x + side * w * 0.74, pad + 0.516, back - 0.049],
            [0.023, 0.009, 0.031],
            graphite,
            23,
            0.43,
            undefined,
            10,
          )
          padded(m, [x, pad + 0.23, back - 0.061], [w - 0.023, 0.251, 0.016], 0x333638, 28, 0.38, lean, 12)
          m.box([x + side * w * 0.78, pad - 0.067, back + 0.012], 0.061, 0.062, 0.095, rubber, 23)
        }
        head(x, pad + (side ? 0.619 : 0.573), back - 0.071, false)
        buckle(side ? x - side * (w - 0.033) : -0.151, pad + 0.027, back + 0.142)
        if (side) {
          const dx = side * (halfSpan + 0.017)
          const strap = (u: number, t: number): Point => [
            dx + (u - 0.5) * 0.043 + side * t * (last ? 0.236 : 0.078),
            pad + 0.019 + 0.701 * t,
            mix(back + 0.115, last ? -1.884 : -0.95, t),
          ]
          surface(m, 1, 3, strap, rubber, 28)
          padded(m, strap(0.5, 1), [0.027, 0.039, 0.021], graphite, 23, 0.45, undefined, 12)
          m.beam(strap(-0.08, 0.413), strap(1.08, 0.413), 0.005, bright, 13)
        }
      }
    }
    return
  }
  padded(m, [0, 0.458, -1.042], [0.522, 0.147, 0.227], graphite, 23, 0.37)
  padded(m, [0, 0.592, -1.026], [0.188, 0.083, 0.249], cloth, 28, 0.36)
  padded(m, [0, 0.912, -1.332], [0.187, 0.277, 0.074], graphite, 28, 0.35, ([a, b, c]) => [
    a,
    b,
    c - 0.27 * (b - 0.91),
  ])
  padded(m, [0, 0.945, -1.285], [0.174, 0.23, 0.049], cloth, 28, 0.36, ([a, b, c]) => [
    a,
    b,
    c - 0.27 * (b - 0.91),
  ])
  m.box([0, 1.129, -1.287], 0.073, 0.016, 0.018, rubber, 23)
  head(0, 1.263, -1.384, false)
}

// Each rear card steps forward as it descends around the wheel opening.
// The armrests, locks and window rockers sit on the inside of this skin.
export function volfDoor(m: Batch, s: number, floor: number, belt: (z: number) => number) {
  const full = !(m instanceof TrimBatch && m.roadLod)
  const at = (x: number, y: number, z: number): Point => [x * s, y, z]
  if (s === 1) {
    padded(
      m,
      [0, 0.943, -1.591],
      [0.722, 0.028, 0.302],
      0x303339,
      28,
      0.36,
      ([x, y, z], u, _, w) => [x, y, z + 0.179 * u ** 4 * Math.max(0, -w)],
      28,
    )
    surface(
      m,
      24,
      5,
      (u, v) => {
        const q = 2 * u - 1
        return [q * 0.728, 0.787 + 0.267 * v, -1.915 + 0.174 * q ** 4 + 0.026 * v]
      },
      graphite,
    )
    m.box([0, floor, -0.018], 1.428, 0.026, 1.77, 0x1b1d22, 28)
  }
  padded(m, at(0.63, 0.82, -1.312), [0.125, 0.117, 0.414], graphite, 23, 0.45)
  padded(m, at(0.395, floor + 0.016, 0.173), [0.254, 0.015, 0.358], 0x27292f, 28, 0.34)
  for (const front of [true, false]) {
    const start = front ? -0.188 : -1.432,
      end = front ? 0.869 : -0.265
    const section = [
      [0.819, 0.019],
      [0.785, 0.02],
      [0.742, 0.028],
      [0.732, 0.041],
      [0.731, 0.105],
      [0.75, 0.133],
      [0.754, 0.147],
      [0.748, 0.224],
      [0.724, 0.297],
      [0.718, 0.412],
      [0.746, 0.532],
      [0.763, 0.625],
      [0.796, 0.639],
    ]
    const station = (u: number, i: number): Point => {
      const [x, drop] = section[i]
      const z = mix(front ? start : start + 0.548 * Math.min(1, Math.max(0, (drop - 0.294) / 0.098)), end, u)
      return at(x, belt(z) - drop, z)
    }
    surface(m, 18, section.length - 1, (u, v) => station(u, Math.round(v * (section.length - 1))), graphite)
    for (const i of [0, 5]) {
      sweep(
        m,
        Array.from({ length: 17 }, (_, j): Joint => [...station(j / 16, i), i === 0 ? 0.007 : 0.0028]),
        rubber,
        23,
        6,
      )
    }
    const z = front ? 0.058 : -0.579,
      h = belt(z) - 0.329
    const l = front ? 0.232 : 0.277
    padded(m, at(0.732, h + 0.072, z), [0.017, 0.097, l + 0.013], cloth, twill, 0.51)
    padded(m, at(0.702, h, z), [0.067, 0.037, l], 0x3d4044, 23, 0.46)
    const well = z - 0.031
    padded(m, at(0.676, h + 0.034, well), [0.027, 0.008, 0.083], rubber, 23, 0.49, undefined, 12)
    sweep(
      m,
      [
        [s * 0.704, h - 0.026, well - 0.135, 0.02, 0.021],
        [s * 0.659, h - 0.023, well - 0.105, 0.017, 0.016],
        [s * 0.646, h - 0.008, well - 0.077, 0.016, 0.013],
        [s * 0.646, h + 0.002, well + 0.061, 0.018, 0.014],
        [s * 0.655, h + 0.011, well + 0.091, 0.018, 0.017],
        [s * 0.7, h + 0.014, well + 0.11, 0.022, 0.022],
      ],
      graphite,
      23,
      10,
      [0, 1, 0],
      0.68,
    )
    const lock = z + (front ? 0.165 : 0.177),
      y = belt(lock) - 0.079
    padded(m, at(0.731, y, lock), [0.011, 0.042, 0.096], 0x454749, 23, 0.42, undefined, 12)
    padded(m, at(0.722, y, lock), [0.009, 0.035, 0.086], rubber, 23, 0.54, undefined, 12)
    sweep(
      m,
      [
        [s * 0.713, y + 0.003, lock + 0.045, 0.012],
        [s * 0.7, y - 0.005, lock + 0.029, 0.01],
        [s * 0.702, y - 0.009, lock + 0.005, 0.008],
        [s * 0.709, y - 0.009, lock - 0.058, 0.007],
        [s * 0.713, y - 0.008, lock - 0.065, 0.006],
      ],
      bright,
      13,
      8,
      [0, 1, 0],
      0.66,
    )
    const driver = front && s < 0
    const key = z + 0.137
    padded(m, at(0.681, h + 0.033, key), [0.039, 0.01, 0.067], rubber, 23, 0.38, undefined, 12)
    if (full) {
      for (const a of driver ? [-1, 1] : [0])
        for (const b of driver ? [-1, 1] : [0]) {
          m.box(at(0.68 + 0.014 * a, h + 0.044, key + 0.021 * b), 0.024, 0.009, 0.036, graphite, 23)
          m.box(at(0.68 + 0.014 * a, h + 0.049, key + 0.021 * b), 0.009, 0.001, 0.003, 0xe6957f, 3)
        }
      if (driver) {
        for (const j of [-1, 1]) {
          m.box(at(0.71, y + 0.015 * j, lock + 0.067), 0.016, 0.026, 0.027, graphite, 23)
          m.box(at(0.701, y + 0.015 * j, lock + 0.067), 0.001, 0.007, 0.008, 0xe6957f, 3)
        }
        padded(m, at(0.687, h + 0.05, key + 0.074), [0.018, 0.02, 0.018], rubber, 23, 0.65, undefined, 12)
        m.box(at(0.687, h + 0.069, key + 0.081), 0.006, 0.003, 0.01, 0xdc9a84, 3)
      }
    }
    if (front) {
      // Circular tweeter in the cloth, with a larger woofer in the footwell.
      for (const [cy, cz, r] of [
        [h + 0.121, z + 0.177, 0.066],
        [h - 0.163, z + 0.256, 0.109],
      ]) {
        const disk = (u: number, v: number): Point =>
          at(
            0.708 - r * 0.064 * (1 - v * v),
            cy + r * v * Math.cos(u * Math.PI * 2),
            cz + r * v * Math.sin(u * Math.PI * 2),
          )
        surface(m, 24, 4, (u, v) => disk(u, 0.004 + 0.996 * v), 0x17191d, 31, true)
        sweep(
          m,
          Array.from({ length: 25 }, (_, i): Joint => [...disk(i / 24, 1), 0.004]),
          0x44474b,
          23,
          6,
          [1, 0, 0],
        )
        surface(
          m,
          24,
          1,
          (u, v) => [s * (0.709 + 0.04 * v), disk(u, 1)[1], disk(u, 1)[2]],
          graphite,
          23,
          true,
        )
      }
      padded(m, at(0.703, h - 0.198, z - 0.017), [0.04, 0.079, 0.188], graphite, 23, 0.37)
      padded(m, at(0.708, h - 0.122, z - 0.017), [0.031, 0.008, 0.168], rubber, 23, 0.46, undefined, 12)
    }
  }
  padded(m, at(0.773, 0.667, -0.227), [0.051, 0.368, 0.04], graphite, 23, 0.51)
}
