import { mix } from '../../shared/roads'
import profiles from '../../shared/bodyProfiles.json'
import { type Batch, type Point } from './geometry'
import { TrimBatch } from './keycaps'
import { curve, padded, surface, sweep, type Joint } from './trimGeometry'

const cloth = 0x444b52,
  weave = 0x657079,
  seam = 0x353c45,
  thread = 0x858d91,
  ash = 0x77797b,
  charcoal = 0x343940,
  shadow = 0x14191e,
  satin = 0xa4abad,
  beltColour = 0x272d35
const detailed = (m: Batch) => !(m instanceof TrimBatch && m.roadLod)

// The two jump seats live between the wheel housings. At the second row
// the seat bases step forward of the arches, independently of their backs.
export function vertoSeats(m: Batch) {
  const full = detailed(m)
  function head(x: number, y: number, z: number, front: boolean, small: boolean) {
    const h = front ? 0.099 : small ? 0.057 : 0.067,
      w = front ? 0.128 : small ? 0.095 : 0.111
    for (const sign of [-1, 1]) {
      const q = x + sign * w * 0.52
      m.box([q, y - h - 0.012, z], 0.012, 0.123, 0.012, satin, 13)
      if (full)
        padded(
          m,
          [q, y - h - (front ? 0.043 : 0.024), z],
          [0.018, 0.009, 0.019],
          shadow,
          23,
          0.61,
          undefined,
          12,
        )
    }
    padded(
      m,
      [x, y, z],
      [w, h, front ? 0.077 : 0.058],
      cloth,
      28,
      0.53,
      ([a, b, c], u, v) => [a - u * v * 0.011, b, c + 0.011 * v - 0.012 * u * u],
      front ? 20 : 16,
    )
    if (!full) return
    for (const s of [-1, 1])
      sweep(
        m,
        Array.from({ length: 11 }, (_, i): Joint => {
          const phi = (i - 5) * 0.273,
            f = curve(Math.cos(phi), 0.53),
            v = curve(Math.sin(phi), 0.53),
            u = s * f * curve(Math.cos(0.84), 0.53),
            a = f * curve(Math.sin(0.84), 0.53)
          return [
            x + u * (w - 0.011 * v),
            y + h * v,
            z + (front ? 0.077 : 0.058) * a + 0.011 * v - 0.012 * u * u,
            0.0013,
          ]
        }),
        seam,
        28,
        5,
        [1, 0, 0],
      )
  }

  function insert(at: (u: number, v: number, loft: number) => Point, back: boolean, front: boolean) {
    const place = (u: number, v: number) => {
      const a = u * 2 - 1,
        b = v * 2 - 1
      const crease = Math.exp(-(((b - (back ? 5 : -3) / 11) / 0.084) ** 2))
      const crown = 0.009 * (1 - crease) - 0.031 * a ** 10 - (back ? 0.026 : 0.047) * b ** 16
      return at(a, b, crown)
    }
    // Keep full longitudinal resolution across the crease; the narrower
    // rear inserts need fewer spans across the smooth centre section.
    const nx = front ? 16 : 10
    surface(m, full ? nx : 8, full ? 22 : 10, place, weave, 28.136)
    if (!full) return
    for (const sign of [-1, 1]) {
      // Follow vertices of the actual quilt, including the transverse seam
      // and the tucked ends, so the piping never bridges the hollow.
      const offset = 0.5 + sign * (0.5 - (front ? 2 : 1) / nx)
      sweep(
        m,
        Array.from({ length: 23 }, (_, j): Joint => [...place(offset, j / 22), 0.0012]),
        thread,
        28,
        4,
      )
    }
    if (front || back)
      sweep(
        m,
        Array.from({ length: nx + 1 }, (_, j): Joint => [...place(j / nx, (back ? 16 : 8) / 22), 0.0013]),
        seam,
        28,
        4,
      )
  }

  function place(row: 0 | 1 | 2, x: number) {
    const front = row === 0,
      last = row === 2,
      mid = x === 0,
      sign = x < 0 ? -1 : 1
    const w = front ? 0.25 : last ? 0.247 : mid ? 0.188 : 0.211
    const z = front ? -0.396 : last ? -1.642 : -1.006
    const hip = front ? 0.587 : last ? 0.612 : 0.611,
      depth = front ? 0.237 : last ? 0.17 : 0.195
    const shoulder = front ? 1.156 : last ? 1.046 : mid ? 1.073 : 1.099
    const backY = (hip + shoulder) / 2,
      h = (shoulder - hip) / 2 + 0.038
    const tilt = front ? 0.079 : last ? 0.038 : 0.057
    const seatZ = z + depth + tilt - 0.012
    const footZ = row === 1 ? seatZ + 0.018 : seatZ
    const rail = last ? 0.175 : front ? 0.17 : 0.137
    for (const s of [-1, 1]) {
      const u = x + s * rail
      // Outer second-row mount stays forward of the arch liner.
      const length = last ? 0.296 : front ? 0.568 : 0.322
      m.box([u, 0.366, footZ], 0.035, 0.061, length, shadow, 23)
      m.box([u, 0.409, footZ], 0.026, 0.041, length * 0.84, charcoal, 23)
      if (full) m.box([u, 0.412, footZ + length * 0.41], 0.019, 0.029, 0.009, satin, 13)
    }
    padded(m, [x, 0.462, footZ], [w * 0.946, 0.059, depth * 0.965], charcoal, 23, 0.42, undefined, 12)
    padded(m, [x, hip - 0.057, seatZ], [w, 0.068, depth], cloth, 28, 0.425, undefined, 12)
    const panelW = 0.712 * w
    insert(
      (a, b, l) => [
        x + (panelW - 0.009 * b ** 4) * a,
        hip + 0.0215 + 0.009 * b + 0.012 * a * a + l,
        seatZ + depth * 0.961 * b - 0.008 * a * a,
      ],
      false,
      front,
    )
    const rest = ([a, b, c]: Point, u: number, v: number): Point => [
      a - u * (0.016 * v + 0.014 * v ** 4),
      b,
      c - tilt * v + 0.021 * u * u + 0.014 * v * v,
    ]
    padded(m, [x, backY, z], [w * 0.981, h, 0.063], cloth, 28, 0.416, rest, full ? 24 : 16)
    insert(
      (a, b, l) => rest([x + panelW * a, backY + h * b * 0.893, z + 0.069 + l], a, b * 0.893),
      true,
      front,
    )
    for (const s of [-1, 1]) {
      const u = x + s * w * 0.811
      padded(
        m,
        [u, hip - 0.031, seatZ],
        [w * 0.202, front ? 0.083 : 0.062, depth * 0.995],
        cloth,
        28,
        0.605,
        ([a, b, c], _, v, r) => [a + s * (0.006 * r - 0.006 * v), b - 0.026 * r ** 4, c],
        full ? 16 : 12,
      )
      padded(
        m,
        [u, backY, z + 0.058],
        [w * 0.222, h * 0.944, front ? 0.073 : 0.049],
        cloth,
        28,
        0.58,
        ([a, b, c], q, v, r) => [
          a - s * (0.014 * v + 0.025 * v ** 4) - 0.009 * q * v,
          b,
          c - tilt * v - 0.042 * v ** 4 + 0.007 * r,
        ],
        full ? 16 : 12,
      )
      if (full) {
        const trimZ = seatZ - depth * 0.732
        padded(
          m,
          [x + s * (w - 0.017), hip - 0.075, trimZ],
          [0.027, 0.061, 0.064],
          charcoal,
          23,
          0.654,
          undefined,
          12,
        )
        m.box([x + s * (w - 0.013), hip - 0.068, trimZ + 0.053], 0.025, 0.015, 0.047, shadow, 23)
      }
    }
    head(x, shoulder + (front ? 0.14 : 0.105), z - tilt + 0.021, front, mid || last)
    const buckleX = x - sign * (w - (front ? -0.009 : 0.023))
    const buckleZ = seatZ - (front ? 0.134 : 0.092)
    padded(m, [buckleX, hip + 0.019, buckleZ], [0.02, 0.044, 0.028], shadow, 23, 0.397, undefined, 12)
    m.box([buckleX, hip + 0.062, buckleZ + 0.008], 0.028, 0.007, 0.024, 0xc23b32, 23)
    m.box([buckleX, hip + 0.063, buckleZ - 0.009], 0.024, 0.003, 0.005, 0x090d12, 23)
    if (front) {
      // Each front backrest carries an inboard armrest and a stowed tray.
      padded(
        m,
        [x - sign * 0.287, 0.775, -0.205],
        [0.039, 0.041, 0.175],
        cloth,
        28,
        0.527,
        ([a, b, c], _, v, r) => [a, b + 0.008 * r, c + 0.006 * v],
      )
      padded(m, [x - sign * 0.274, 0.76, -0.35], [0.036, 0.049, 0.051], charcoal, 23, 0.565, undefined, 12)
      if (full) {
        const follow = ([a, b, c]: Point): Point => [a, b, c - (tilt * (b - backY)) / h]
        padded(m, [x, 0.826, z - 0.067], [0.179, 0.112, 0.017], charcoal, 23, 0.313, follow)
        padded(m, [x, 0.826, z - 0.079], [0.167, 0.102, 0.009], 0x555961, 23, 0.305, follow)
        padded(m, follow([x, 0.932, z - 0.087]), [0.043, 0.017, 0.008], shadow, 23, 0.54, undefined, 12)
      }
    }
  }
  for (const side of [-1, 1]) {
    place(0, side * 0.398)
    place(1, side * 0.417)
    place(2, side * 0.259)
  }
  place(1, 0)
}

// Dashboard and raised eye are in separate frames. Door heights here are
// absolute, measured from the road, to follow the rising outside window line.
export function vertoSide(m: Batch, s: number, floor: number, roof: (side: number, t: number) => Point) {
  const p = profiles.verto,
    full = detailed(m)
  const at = (x: number, y: number, z: number): Point => [s * x, y, z]
  const belt = (z: number) => 0.99 - 0.069 * z + 0.021 * Math.max(0, Math.min(1, (-z - 0.5) / 0.81))
  const arch = (y: number) =>
    -1.34 + (Math.sqrt(Math.max(0, 0.409 ** 2 - Math.max(0, y - 0.32) ** 2)) * 2.68) / 2.75
  if (s === 1) {
    m.box([0, floor, -0.002], 1.49, 0.027, 1.81, 0x1f2227, 28)
    surface(
      m,
      22,
      1,
      (u, t) => {
        const k = 2 * u - 1
        return [0.751 * k, mix(0.76, 0.952 + 0.073 * k * k, t), -1.864 + 0.106 * k ** 6 + 0.038 * t]
      },
      charcoal,
    )
    padded(m, [0, 0.91, -1.826], [0.26, 0.032, 0.032], shadow, 23, 0.522)
    padded(m, [0, 0.916, -1.796], [0.145, 0.019, 0.014], ash, 23, 0.62, undefined, 12)
  }
  padded(m, at(0.394, floor + 0.015, 0.146), [0.257, 0.012, 0.319], 0x2b3036, 28, 0.34, undefined, 12)
  // Inboard boot wall, cup recess, shoulder belt and lining above the tub.
  surface(
    m,
    12,
    12,
    (u, v) => {
      const z = mix(-1.746, -0.866, u),
        y = mix(floor, belt(z), v)
      return at(0.517 + 0.211 * Math.max(0, (y - 0.726) / 0.43) ** 0.7, y, z)
    },
    charcoal,
  )
  padded(m, at(0.654, 0.814, -1.395), [0.121, 0.094, 0.311], ash, 23, 0.421)
  padded(m, at(0.637, 0.889, -1.449), [0.086, 0.012, 0.106], charcoal, 23, 0.425, undefined, 12)
  surface(
    m,
    20,
    4,
    (u, v) => {
      const [a, h] = [
        [0.059, 0.889],
        [0.055, 0.899],
        [0.049, 0.901],
        [0.046, 0.891],
        [0.001, 0.886],
      ][Math.round(4 * v)]
      return at(0.625 + a * Math.cos(u * 2 * Math.PI), h, -1.46 + a * Math.sin(u * 2 * Math.PI))
    },
    shadow,
    23,
    true,
  )
  surface(
    m,
    8,
    1,
    (u, v) => {
      const z = mix(-1.715, -1.13, u)
      return at(mix(0.712, 0.808, v), belt(z) - 0.024 - 0.01 * v, z)
    },
    charcoal,
  )
  const joint = (x: number, y: number, z: number, r: number, h?: number): Joint => [s * x, y, z, r, h]
  // Follow the lower A pillar and the quarter-light separator independently.
  const pillar = (v: number): Point => {
    const z = mix(p.screen, p.crown, v),
      x = mix(0.834 + 0.016 * Math.exp(-((z + 0.55) ** 2)), p.roof_width, v) + 0.014 * Math.sin(Math.PI * v)
    return at(
      x - 0.047,
      mix(p.belt, p.height - 0.036 - p.front_drop, v) +
        p.lift * Math.sin(Math.PI * v) -
        0.028 -
        0.016 * v ** 5,
      z - 0.046,
    )
  }
  sweep(
    m,
    Array.from({ length: 26 }, (_, i): Joint => [...pillar(i / 25), 0.029, 0.047]),
    ash,
    23,
    12,
    [1, 0, 0],
    0.617,
  )
  for (const j of [-1, 1]) {
    sweep(
      m,
      Array.from({ length: 22 }, (_, i): Joint => {
        const [x, y, z] = pillar(i / 21)
        return [x + s * j * 0.024, y - j * 0.022, z - j * 0.032, 0.007]
      }),
      shadow,
      23,
      6,
    )
  }
  // Mould the divider into the underside of the A pillar. The two flanges
  // close against the black edge of the fixed pane and the door seal.
  const divider = (u: number, v: number) => {
    const edge = u * 2 - 1
    const width = 0.028 + 0.032 * (1 - v) ** 5 + 0.019 * v ** 5
    return at(0.802 - 0.072 * v + 0.014 * edge ** 4, 0.89 + 0.33 * v, 0.749 + width * edge)
  }
  surface(m, 8, 12, divider, ash)
  for (const u of [0, 1]) {
    sweep(
      m,
      Array.from({ length: 13 }, (_, j): Joint => [...divider(u, j / 12), 0.005]),
      shadow,
      23,
      6,
      [1, 0, 0],
    )
  }
  // The curved headliner return runs from the front screen to the D post.
  const rail = (z: number) => {
    const u = (z - p.sail) / (p.crown - p.sail)
    return p.height - 0.067 - p.front_drop * u ** 4 - p.rear_drop * (1 - u) ** 3
  }
  surface(
    m,
    12,
    5,
    (u, v) => {
      const [x, y, z] = roof(s, u)
      return [x + s * (0.021 * v - 0.012 * Math.sin(Math.PI * v)), y - 0.044 * v, z]
    },
    ash,
  )
  sweep(
    m,
    Array.from({ length: 30 }, (_, i) => {
      const z = mix(p.sail + 0.032, p.crown - 0.017, i / 29)
      return joint(0.678, rail(z) - 0.037, z, 0.009)
    }),
    shadow,
    23,
    6,
  )
  const upright = (z: number, topZ: number, r: number, foot: number) => {
    const step = (v: number) => {
      const pos = mix(z, topZ, v),
        y = mix(foot, rail(topZ) - 0.022, v)
      return at(0.786 - 0.129 * v + 0.014 * Math.sin(Math.PI * v), y, pos)
    }
    sweep(
      m,
      Array.from({ length: 13 }, (_, i): Joint => [...step(i / 12), 0.031, r]),
      ash,
      23,
      10,
      [1, 0, 0],
      0.54,
    )
    for (const edge of [-1, 1]) {
      sweep(
        m,
        Array.from({ length: 11 }, (_, i): Joint => {
          const [x, y, z] = step(i / 10)
          return [x + s * 0.015, y, z + edge * r, 0.0065]
        }),
        shadow,
        23,
        6,
      )
    }
  }
  upright(-0.085, -0.092, 0.046, 0.888)
  upright(-1.145, -1.138, 0.032, 1.014)
  // A dark lower moulding closes the joint between the two door cards.
  // Its upper socket overlaps the shoulder-belt trim.
  sweep(
    m,
    [
      joint(0.759, floor - 0.008, -0.085, 0.039, 0.049),
      joint(0.747, floor + 0.105, -0.085, 0.038, 0.043),
      joint(0.735, 0.654, -0.085, 0.031, 0.035),
      joint(0.751, 0.824, -0.085, 0.034, 0.036),
      joint(0.766, 0.881, -0.085, 0.038, 0.045),
      joint(0.78, 0.901, -0.085, 0.032, 0.047),
      joint(0.786, 0.917, -0.085, 0.023, 0.039),
    ],
    0x303740,
    23,
    10,
    [1, 0, 0],
    0.524,
  )
  const rear = (t: number, v: number) => {
    const z = mix(-1.749 + 0.157 * v, -1.312 - 0.263 * v - 0.033 * Math.sin(v * Math.PI), t)
    return at(0.775 - 0.12 * v - 0.016 * Math.sin(Math.PI * t), mix(1.075, 1.482, v), z)
  }
  surface(m, 8, 12, rear, ash)
  for (const j of [0, 1])
    sweep(
      m,
      Array.from({ length: 15 }, (_, i): Joint => [...rear(j, i / 14), 0.011]),
      charcoal,
      23,
      7,
    )
  // Return shoulder straps to the outboard edge of each seat.
  for (const [x, y, z, z0, low, end] of [
    [0.698, 1.309, -0.092, -0.4, 0.459, 0.67],
    [0.716, 1.334, -1.137, -1.029, 0.73, 0.676],
    [0.68, 1.324, -1.669, -1.624, 0.824, 0.53],
  ]) {
    const anchor = at(x, y, z)
    padded(m, anchor, [0.027, 0.046, 0.029], charcoal, 23, 0.51, undefined, 12)
    m.beam(at(x - 0.021, y - 0.009, z - 0.027), at(x - 0.021, y - 0.009, z + 0.027), 0.004, satin, 13)
    surface(
      m,
      2,
      7,
      (u, v) => at(mix(end, x - 0.012, v), mix(low, y - 0.01, v), mix(z0, z, v) + 0.043 * (u - 0.5)),
      beltColour,
      28,
    )
    if (full)
      padded(
        m,
        at(mix(end, x, 0.729) - 0.008, mix(low, y, 0.729), mix(z0, z, 0.729)),
        [0.012, 0.036, 0.026],
        shadow,
        23,
        0.58,
        undefined,
        12,
      )
  }
  // Split lower cards at the real B-post. Keep the lower rear pocket forward
  // of the moving tire while letting the upper card extend over the wheel.
  for (const front of [true, false]) {
    const back = front ? -0.073 : -1.141,
      tip = front ? 0.881 : -0.097
    const card = (u: number, v: number, offset = 0): Point => {
      const h = mix(floor - 0.012, belt(mix(back, tip, u)) - 0.013, v)
      const start = front ? back : Math.max(back, arch(h))
      const z = mix(start, tip, u)
      const x = 0.76 + 0.045 * v ** 7 - 0.026 * Math.sin(v * Math.PI) - 0.007 * Math.sin(u * Math.PI)
      return at(x + offset, h, z)
    }
    // Nearly straight door cards. Align the cover, pocket and seal stations
    // to the same lattice rather than oversampling each narrow strip.
    const spans = full ? 12 : 8
    surface(m, spans, 12, card, charcoal)
    surface(m, spans, 6, (u, v) => card(u, 0.037 + 0.413 * v, -0.005), 0x777777, 28)
    surface(m, spans, 3, (u, v) => card(u, 0.474 + 0.24 * v, -0.004), 0x545e68, 28.136)
    surface(
      m,
      spans,
      2,
      (u, v) => {
        const [x, y, z] = card(u, 1)
        return [x + s * 0.044 * v, y - 0.014 * v - 0.006 * Math.sin(v * Math.PI), z]
      },
      charcoal,
    )
    for (const h of [0.448, 0.729, 1]) {
      sweep(
        m,
        Array.from({ length: spans + 1 }, (_, i): Joint => [...card(i / spans, h, -0.001), 0.004]),
        h === 0.729 ? ash : shadow,
        23,
        5,
      )
    }
    const z = front ? 0.189 : -0.578,
      y = belt(z) - 0.281
    const handle = front ? 0.272 : -0.403
    const h = belt(handle) - 0.133
    padded(m, at(0.731, h, handle), [0.022, 0.043, 0.095], shadow, 23, 0.53, undefined, 12)
    sweep(
      m,
      [
        joint(0.72, h - 0.012, handle - 0.061, 0.011),
        joint(0.707, h + 0.006, handle - 0.05, 0.01),
        joint(0.704, h + 0.018, handle + 0.039, 0.011),
        joint(0.719, h + 0.003, handle + 0.067, 0.014),
      ],
      satin,
      29,
      10,
    )
    m.box(at(0.707, h - 0.001, handle + 0.061), 0.009, 0.011, 0.023, 0xa44336, 23)
    padded(
      m,
      at(0.703, y - 0.04, z),
      [0.052, 0.047, front ? 0.248 : 0.223],
      0x565d62,
      28,
      0.439,
      ([x, h, k], _, __, w) => [x, h + 0.026 * w, k],
    )
    // Characteristic diagonal cast handle from the arm pad up to the latch.
    sweep(
      m,
      [
        joint(0.729, y - 0.056, z - 0.071, 0.033, 0.034),
        joint(0.704, y - 0.052, z - 0.074, 0.031, 0.037),
        joint(0.68, y - 0.039, z - 0.079, 0.029, 0.034),
        joint(0.665, y - 0.024, z - 0.077, 0.026, 0.032),
        joint(0.657, y - 0.004, z - 0.071, 0.023, 0.028),
        joint(0.654, y + 0.016, z - 0.061, 0.019, 0.025),
        joint(0.655, h - 0.071, handle - 0.105, 0.017, 0.023),
        joint(0.658, h - 0.054, handle - 0.097, 0.017, 0.023),
        joint(0.663, h - 0.039, handle - 0.088, 0.018, 0.023),
        joint(0.673, h - 0.026, handle - 0.08, 0.019, 0.024),
        joint(0.685, h - 0.015, handle - 0.073, 0.02, 0.025),
        joint(0.699, h - 0.009, handle - 0.07, 0.021, 0.026),
        joint(0.716, h - 0.007, handle - 0.07, 0.021, 0.027),
        joint(0.732, h - 0.007, handle - 0.07, 0.021, 0.027),
      ],
      0x898f96,
      29,
      12,
      [1, 0, 0],
      0.706,
    )
    const driver = front && s < 0
    const keys = z + 0.096
    padded(m, at(0.692, y + 0.016, keys), [0.039, 0.013, 0.082], shadow, 23, 0.426, undefined, 12)
    for (let i = 0; i < (driver ? 4 : 1); i++) {
      const x = 0.692 + (driver ? ((i % 2) - 0.5) * 0.032 : 0),
        k = keys + (driver ? (Math.floor(i / 2) - 0.5) * 0.049 : 0)
      m.box(at(x, y + 0.028, k), 0.025, 0.012, 0.041, 0x383d44, 23)
      m.box(at(x, y + 0.034, k - 0.003), 0.011, 0.0014, 0.003, 0xbed1ca, 3)
    }
    // Open map bin and elliptical grille. Relief on the inner face only.
    padded(m, at(0.726, floor + 0.099, z - 0.018), [0.036, 0.079, 0.202], 0x606568, 23, 0.482, undefined, 12)
    padded(m, at(0.721, floor + 0.175, z - 0.018), [0.028, 0.008, 0.177], shadow, 23, 0.44, undefined, 12)
    const speaker = front ? 0.623 : -0.239
    padded(
      m,
      at(0.726, floor + 0.132, speaker),
      [0.017, 0.104, 0.106],
      0x23272e,
      15,
      0.886,
      undefined,
      full ? 20 : 12,
    )
    if (full)
      sweep(
        m,
        Array.from({ length: 29 }, (_, j) =>
          joint(
            0.718,
            floor + 0.132 + 0.103 * Math.sin((j * Math.PI) / 14),
            speaker + 0.106 * Math.cos((j * Math.PI) / 14),
            0.004,
          ),
        ),
        ash,
        23,
        6,
        [1, 0, 0],
      )
  }
}
