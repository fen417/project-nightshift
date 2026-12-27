import { volfDoor } from './volfCabin'
import { yarixDoor } from './yarixCabin'
import { sideBow, starterGlass } from './starterGlazing'
import { dimensions, highRoof, wheelRadius, type Model } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import { mix, clamp } from '../../shared/roads'
import { Batch, type Point } from './geometry'
import { padded, panel, sweep, surface, type Joint } from './trimGeometry'
const rubber = 0x0b1016,
  satin = 0x7c848d,
  plastic = 0x222730

export function enclosure(m: Batch, shape: Model['shape'], lift: number, accent: number) {
  const fit = starterGlass(shape)
  const p = profiles[shape],
    tall = highRoof(shape),
    four = tall || shape === 'sedan'
  const frontPower = 'roof_front_power' in p ? p.roof_front_power : 3
  const yarix = shape === 'yarix',
    volf = shape === 'volf',
    verto = shape === 'verto',
    city = yarix || volf || verto
  const sporty = shape === 'sport' || shape === 'coupe' || shape === 'fastback' || shape === 'gt'
  const trim = verto
    ? 0x383939
    : volf
      ? 0x333639
      : shape === 'suv'
        ? 0x493632
        : shape === 'sedan'
          ? 0x4c392d
          : 0x262a33
  const lining = city ? 0x74767b : sporty ? 0x25262c : 0x4a494c
  // Body.form in tools/vehicles/surfaces.py draws the back corners in
  // after lofting the glass. Fit the headliner and the two jambs to the
  // same curved seam, above the arch and the lower bumper recesses.
  const radius = wheelRadius(shape)
  const limit = 1.34 + ((radius + p.gap) * 1.015) / dimensions[shape][1]
  const corner = verto ? 0.132 : 0.71 * p.roundness
  const ramp = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)
  }
  const station = 2.235
  const formed = (x: number, y: number, z: number) => {
    if (yarix || volf || z >= -limit + 0.27) return z
    const lock = limit - 0.27 * ramp(2 * radius + 0.018, 2 * radius + 0.184, y)
    if (z >= -lock) return z
    const u = Math.min(1, Math.abs(x) / 0.906)
    const fall = 0.039 + 0.029 * ramp(p.boot - 0.135, p.boot + 0.02, y)
    const span = Math.max(
      0.034,
      p.rear_end - lock - corner * (0.32 * u * u + 0.47 * u ** 5 + 0.21 * u ** 12) - fall,
    )
    const v = (-z - lock) / (station - lock)
    return -lock - (span * v) / (1 + (span / (station - lock) - 1) * (1 - v))
  }
  const tuck = (u: number) => 0.028 * (1 - u) ** 12 - 0.016 * u ** 12
  const roof = (u: number, t: number, h = 0): Point => [
    (p.roof_width - 0.013) * u,
    p.height - 0.062 - p.front_drop * t ** frontPower - p.rear_drop * (1 - t) ** 3 + 0.045 * (1 - u * u) + h,
    formed(u * p.roof_width, p.height, mix(p.sail, p.crown, t)) + tuck(t),
  ]
  surface(m, 24, 12, (u, v) => roof(u * 2 - 1, v), lining, 28)
  for (const end of [0, 1]) {
    surface(m, 22, 1, (u, h) => roof(u * 2 - 1, end, 0.023 * h), plastic)
    sweep(
      m,
      Array.from({ length: 25 }, (_, i): Joint => [...roof(i / 12 - 1, end), 0.005]),
      rubber,
      0,
      6,
    )
  }
  const rear = {
    coupe: -1.557,
    fastback: -1.739,
    sedan: -1.469,
    gt: -1.88,
    sport: -1.29,
    yarix: -1.709,
    volf: -1.856,
    verto: -1.827,
    suv: -1.888,
    hatch: -1.802,
  }[shape]
  const floor = 0.264 + lift * 0.52
  const shelf = tall ? p.belt - 0.061 : p.belt + p.kick - 0.072
  const fireWall = ['gt', 'sport'].includes(shape) ? -0.68 : rear
  m.box(
    [0, floor - 0.046, (rear + 0.877) * 0.5],
    yarix || volf ? 1.078 : 1.588,
    0.103,
    0.877 - rear,
    rubber,
    28,
  )
  if (!tall) {
    const z = Math.max(rear + 0.25, shape === 'sedan' ? -1.117 : sporty ? -1.04 : -1.19)
    const front = Math.max(z, fireWall)
    padded(
      m,
      [0, shelf - 0.044, (front + rear) * 0.5],
      [0.71, 0.042, (front - rear) * 0.5 + 0.021],
      plastic,
      28,
      0.45,
    )
    m.box([0, (shelf + floor) * 0.5, front - 0.015], 1.448, shelf - floor, 0.051, plastic, 28)
    for (const s of [-1, 1])
      padded(m, [s * 0.471, shelf - 0.007, (rear + front) * 0.5], [0.115, 0.009, 0.064], rubber, 15)
  } else {
    m.box(
      [0, (shelf + floor) * 0.5, rear + 0.032],
      yarix || volf ? 1.08 : 1.453,
      shelf - floor,
      0.077,
      plastic,
      23,
    )
    if (!verto && !yarix && !volf)
      padded(
        m,
        [0, shelf - 0.046, (rear - 1.28) * 0.5],
        [0.714, 0.04, (-1.24 - rear) * 0.5],
        0x1c2025,
        28,
        0.39,
      )
  }
  const underside = (x: number, z: number) =>
    roof(x / (p.roof_width - 0.013), (z - p.sail) / (p.crown - p.sail))[1]
  const follow = ([x, y, z]: Point): Point => [x, underside(x, z) + y, z]
  // The lamp housings, visor clips and folding handles hug the lining,
  // including where it rolls down to meet the windshield surround.
  const light = (z: number, rear: boolean) => {
    const w = rear ? 0.074 : 0.105,
      d = rear ? 0.041 : 0.067
    padded(m, [0, -0.008, z], [w, 0.012, d], plastic, 23, 0.34, follow)
    padded(m, [0, -0.016, z], [w - 0.003, 0.009, d - 0.003], lining, 23, 0.34, follow)
    for (const s of [-1, 1]) {
      const x = s * w * 0.523
      padded(m, [x, -0.023, z + 0.006], [w * 0.315, 0.004, d * 0.559], 0xada99b, 29, 0.413, follow, 12)
      for (let i = -3; i <= 3; i++) {
        const a = x + w * 0.073 * i
        m.beam(follow([a, -0.027, z - 0.34 * d]), follow([a, -0.027, z + 0.46 * d]), 0.0011, 0x767372, 23)
      }
    }
    for (const j of [-1, 1])
      padded(m, [0, -0.026, z + j * d * 0.27], [0.013, 0.005, d * 0.19], plastic, 23, 0.42, follow, 12)
  }
  light(p.crown - 0.163, false)
  if (four) light(-0.767, true)
  for (const s of [-1, 1]) {
    if (!sporty)
      for (const z of four ? [-0.827, -0.012] : [-0.066]) {
        const x = s * (p.roof_width - 0.084)
        const handle = (dz: number, h: number, r: number): Joint => [...follow([x, -h, z + dz]), r]
        for (const k of [-1, 1]) {
          padded(m, [x, -0.009, z + k * 0.106], [0.024, 0.016, 0.029], lining, 23, 0.49, follow, 12)
          padded(m, [x, -0.022, z + k * 0.106], [0.015, 0.008, 0.017], plastic, 23, 0.51, follow, 12)
        }
        sweep(
          m,
          [
            handle(-0.106, 0.02, 0.011),
            handle(-0.102, 0.038, 0.012),
            handle(-0.089, 0.046, 0.012),
            handle(-0.074, 0.048, 0.012),
            handle(0, 0.049, 0.012),
            handle(0.074, 0.048, 0.012),
            handle(0.089, 0.046, 0.012),
            handle(0.102, 0.038, 0.012),
            handle(0.106, 0.02, 0.011),
          ],
          lining,
          23,
          10,
          [1, 0, 0],
          0.79,
        )
      }
    const visorZ = p.crown - 0.123
    padded(
      m,
      [s * p.roof_width * 0.513, -0.012, visorZ],
      [p.roof_width * 0.296, 0.007, 0.066],
      lining,
      28,
      0.318,
      ([x, y, z]) => [x, underside(x, z) + y, z],
    )
    for (const x of [s * p.roof_width * 0.24, s * p.roof_width * 0.77]) {
      const z = visorZ + 0.061
      padded(m, [x, underside(x, z) - 0.01, z], [0.018, 0.01, 0.012], lining, 23, 0.5, undefined, 12)
    }
    // Inner pressings meet the same side glass section as the exported body.
    const belt = (z: number) => {
      const t = clamp((p.screen - z) / (p.screen - p.back))
      return p.belt + p.kick * (0.48 * t + 0.52 * t * t * (3 - 2 * t))
    }
    // On the two formed hatches the glass ends further aft in the
    // centre. Join the C-pillar at the corresponding side station.
    const backEdge = yarix ? -1.622 : volf ? -1.777 : p.back
    const side = (u: number, v: number, inset: number): Point => {
      const foot = mix(backEdge, p.screen, u),
        z = mix(foot, mix(p.sail, p.crown, u), v)
      const w =
        mix(
          (tall ? 0.834 : 0.81) +
            0.016 * Math.exp(-((z + 0.55) ** 2)) -
            0.025 * ramp(1.55, station, Math.abs(z)) -
            (yarix ? 0.04 * (1 - ramp(0, 0.19, u)) : volf ? 0.029 * (1 - ramp(0, 0.17, u)) : 0),
          p.roof_width,
          v,
        ) +
        sideBow(shape) * Math.sin(Math.PI * v)
      const y =
        mix(belt(foot), p.height - 0.036 - p.front_drop * u ** frontPower - p.rear_drop * (1 - u) ** 3, v) +
        p.lift * Math.sin(Math.PI * v)
      return [s * (w - inset), y - 0.009, formed(w, y, z) + tuck(u)]
    }
    const inner = (z: number, v: number, inset: number) => {
      const a = mix(backEdge, p.sail, v),
        b = mix(p.screen, p.crown, v)
      return side((z - a) / (b - a), v, inset)
    }
    for (const end of [0, 1]) {
      surface(
        m,
        9,
        18,
        (u, v) => {
          const z = mix(end ? p.screen : backEdge, end ? p.crown : p.sail, v)
          const edge = end
            ? fit
              ? z - fit.post - 0.082 * (1 - v) ** 6 - 0.085 * v ** 8
              : z - 0.103 - 0.064 * (1 - v) ** 5 - 0.045 * v ** 5
            : mix(p.quarter_base, p.quarter_head, v) +
              p.fillet * ((1 - v) ** 8 + v ** 9) -
              0.042 * Math.sin(Math.PI * v)
          const pt = inner(mix(z, edge, u), v, 0.017 + 0.021 * Math.sin(Math.PI * u))
          pt[1] -= 0.014 * (1 - u)
          return pt
        },
        lining,
      )
      sweep(
        m,
        Array.from({ length: 19 }, (_, i): Joint => {
          const [x, y, z] = side(end, i / 18, 0.022)
          return [x, y - 0.01, z, 0.013]
        }),
        plastic,
        23,
        7,
        [1, 0, 0],
      )
    }
    // The upper rail, door seal and lining form a continuous closed edge.
    surface(
      m,
      24,
      4,
      (u, t) => {
        const [x, y, z] = side(u, 0.935, 0.014),
          b = roof(s, u)
        return [
          mix(x, b[0], t) - s * 0.021 * Math.sin(t * Math.PI),
          mix(y, b[1], t) - 0.011 * Math.sin(t * Math.PI),
          mix(z, b[2], t),
        ]
      },
      lining,
    )
    sweep(
      m,
      Array.from({ length: 24 }, (_, i): Joint => {
        const [x, y, z] = side(i / 23, 0.94, 0.02)
        return [x, y - 0.006, z, 0.01]
      }),
      rubber,
      0,
      6,
    )
    const base = four ? p.post : shape === 'sport' ? -0.743 : -0.687
    const post = (v: number) =>
      shape === 'sport'
        ? base + 0.414 * v - 0.077 * Math.sin(Math.PI * v)
        : base + (yarix || volf ? -0.012 : four ? -0.076 : 0.106) * v
    const bHalf = yarix ? 0.041 : volf ? 0.043 : four ? 0.054 : 0.026
    surface(
      m,
      5,
      12,
      (u, v) => inner(post(v) + (u * 2 - 1) * bHalf, v, 0.018 + 0.036 * Math.sin(u * Math.PI)),
      plastic,
    )
    for (const u of [-1, 1]) {
      sweep(
        m,
        Array.from({ length: 11 }, (_, i): Joint => [
          ...inner(post(i / 10) + u * bHalf, i / 10, 0.016),
          0.008,
        ]),
        rubber,
        0,
        6,
        [1, 0, 0],
      )
    }
    const anchor = inner(post(0.632), 0.632, shape === 'sport' ? 0.081 : 0.058)
    padded(m, anchor, [0.019, 0.041, 0.029], plastic, 23, 0.52, undefined, 12)
    const foot: Point = [s * 0.683, floor + 0.096, -0.439]
    surface(
      m,
      2,
      8,
      (u, v) => [
        mix(foot[0], anchor[0] - s * 0.009, v),
        mix(foot[1], anchor[1], v),
        mix(foot[2], anchor[2], v) + 0.042 * (u - 0.5),
      ],
      rubber,
      28,
    )
    m.beam(
      [anchor[0] - s * 0.021, anchor[1] - 0.011, anchor[2] - 0.026],
      [anchor[0] - s * 0.021, anchor[1] - 0.011, anchor[2] + 0.026],
      0.004,
      satin,
      13,
    )
    if (yarix) {
      // Line the hatch below the glass. Keep all trim inside the quarter
      // panels and let the cargo shelf cover the inner wheel housings.
      if (s === 1) {
        padded(m, [0, 0.911, -1.532], [0.698, 0.029, 0.198], 0x414752, 28, 0.42, ([x, y, z]) => [
          x,
          y,
          z + 0.09 * (x / 0.698) ** 4 * ramp(-1.4, -1.73, z),
        ])
        surface(
          m,
          32,
          6,
          (q, t) => {
            const u = 2 * q - 1
            return [u * 0.709, 0.827 + 0.202 * t - 0.021 * u * u, -1.72 + 0.123 * u ** 4]
          },
          0x323941,
          23,
        )
      }
      padded(m, [s * 0.58, 0.786, -1.345], [0.121, 0.117, 0.354], 0x4e5864, 23, 0.56)
      yarixDoor(m, s, floor)
      continue
    }
    if (volf) {
      volfDoor(m, s, floor, belt)
      continue
    }
    const profile = [
      [0.814, -0.007],
      [0.768, -0.011],
      [0.724, -0.046],
      [0.714, -0.113],
      [0.735, -0.18],
      [0.737, -0.37],
      [0.7, -0.422],
      [0.713, -0.68],
    ]
    surface(
      m,
      24,
      profile.length - 1,
      (u, t) => {
        const z = mix(rear, p.screen, u)
        const [w, h] = profile[Math.round(t * (profile.length - 1))]
        return [s * w, Math.max(floor - 0.05, belt(z) + h), z]
      },
      trim,
    )
    sweep(
      m,
      Array.from({ length: 22 }, (_, i): Joint => {
        const z = mix(rear, p.screen, i / 21)
        return [s * 0.788, belt(z) - 0.008, z, 0.009]
      }),
      rubber,
      23,
      6,
    )
    // The inner sail meets the door foot (Verso) or the outer mirror triangle.
    const [, my, mz] = side(fit?.mount ?? 0.854, fit?.mountV ?? 0.114, 0)
    const bottom = belt(mz) - 0.022
    const height = fit?.doorFoot ? 0.039 : my + 0.083 - bottom
    // Balance the return of the mirror mount against the much lower
    // side glass of the mid-engine car and the two sports coupes.
    const rake = shape === 'sport' ? 0.075 : sporty ? 0.037 : 0.019
    const face = (u: number, t: number): Point => {
      const a = mz - 0.12 + 0.028 * t + 0.052 * t ** 5
      const b = mz + 0.143 - 0.053 * t - 0.095 * t ** 7
      return [s * (0.759 - rake * t - 0.014 * Math.sin(u * Math.PI)), bottom + height * t, mix(a, b, u)]
    }
    surface(m, 12, 12, face, plastic)
    for (const end of [0, 1]) {
      surface(
        m,
        6,
        12,
        (u, t) => {
          const [x, y, z] = face(end, t)
          return [
            x + s * (0.055 - 0.018 * t) * u,
            y,
            z + (end === 1 ? 1 : -1) * 0.014 * Math.sin(u * Math.PI),
          ]
        },
        plastic,
      )
    }
    surface(
      m,
      12,
      4,
      (u, t) => {
        const [x, y, z] = face(u, 1)
        return [x + s * 0.037 * t, y + 0.006 * Math.sin(t * Math.PI), z]
      },
      plastic,
    )
    // Recessed tweeter. The perforated cone and the chamfer share a lip.
    const [mx, cy, cz] = face(0.405, 0.613)
    const bezel = [
      [0.032, 0.018],
      [0.031, 0.003],
      [0.029, -0.004],
      [0.026, -0.005],
      [0.024, -0.003],
    ]
    const cone = (u: number, r: number, d: number): Point => [
      mx + s * d,
      cy + r * Math.sin(u * 2 * Math.PI),
      cz + r * Math.cos(u * 2 * Math.PI),
    ]
    surface(
      m,
      24,
      4,
      (u, t) => {
        const [r, d] = bezel[Math.round(4 * t)]
        return cone(u, r, d)
      },
      city ? 0x323943 : satin,
      city ? 23 : 29,
      true,
    )
    surface(m, 24, 3, (u, t) => cone(u, 0.0242 * (1 - 0.99 * t), -0.003 - t * 0.002), rubber, 15, true)
    // Door insets taper into the card at both ends.
    const door = (a: number, b: number, driver: boolean) => {
      const z = (a + b) * 0.5,
        d = (b - a) * 0.485,
        sy = belt(z) - 0.179
      if (city && b > 0) return frontDoor(m, s, z, sy, d, verto)
      padded(
        m,
        [s * 0.731, sy, z],
        [0.037, 0.146, d],
        city ? 0x494d53 : trim,
        city ? 28 : 23,
        0.49,
        ([x, y, p], _, v, w) => [x + s * 0.014 * w * w, y + 0.029 * w - 0.025 * w * w * v, p],
      )
      const line = (u: number, dy: number, r: number): Joint => {
        const w = (u - 0.5) * 1.78
        return [s * (0.696 + 0.015 * w * w), sy + dy + 0.026 * w, z + w * d, r]
      }
      sweep(
        m,
        Array.from({ length: 14 }, (_, i) => line(i / 13, 0.086, 0.008)),
        city ? plastic : satin,
        city ? 23 : 13,
        7,
      )
      if (!city)
        sweep(
          m,
          Array.from({ length: 14 }, (_, i) => line(i / 13, 0.076, 0.0017)),
          accent,
          3,
          5,
        )
      const center = z + d * 0.544
      padded(m, [s * 0.693, sy + 0.047, center], [0.018, 0.04, 0.098], rubber, 23, 0.54)
      sweep(
        m,
        [
          [s * 0.684, sy + 0.025, center + 0.064, 0.007],
          [s * 0.664, sy + 0.056, center + 0.044, 0.011],
          [s * 0.666, sy + 0.062, center - 0.063, 0.007],
        ],
        satin,
        13,
        8,
      )
      const padY = sy - 0.104
      padded(
        m,
        [s * 0.688, padY, z - 0.018],
        [0.057, 0.038, d * 0.772],
        plastic,
        23,
        0.52,
        ([x, y, k], _, __, w) => [x, y + 0.042 * w, k],
      )
      sweep(
        m,
        [
          [s * 0.688, padY, z - 0.169, 0.023],
          [s * 0.649, padY + 0.019, z - 0.136, 0.021],
          [s * 0.654, padY + 0.05, z + 0.012, 0.021],
          [s * 0.701, sy + 0.039, z + 0.106, 0.021],
        ],
        city ? trim : plastic,
        23,
        10,
      )
      if (driver) {
        const k = z + 0.145,
          h = padY + 0.055
        padded(m, [s * 0.668, h, k], [0.036, 0.015, 0.08], rubber, 23, 0.42, undefined, 12)
        for (const l of [-1, 1])
          for (const j of [-1, 1]) {
            m.box([s * 0.668 + 0.014 * j, h + 0.015, k + 0.022 * l], 0.021, 0.011, 0.037, 0x323641, 23)
            m.box(
              [s * 0.668 + 0.014 * j, h + 0.021, k + 0.022 * l],
              0.009,
              0.001,
              0.003,
              city ? 0xa1a5a9 : accent,
              3,
            )
          }
      }
    }
    door(base + 0.006, 0.364, s < 0)
    if (four) door(p.jamb - 0.036, base - 0.014, false)
    else padded(m, [s * 0.711, belt(-0.936) - 0.205, -0.999], [0.063, 0.19, 0.35], trim)
    padded(m, [s * 0.694, floor + 0.233, -1.446], [0.099, 0.264, 0.326], plastic, 28, 0.5)
    if (!verto) padded(m, [s * 0.696, floor + 0.162, 0.31], [0.031, 0.103, 0.108], rubber, 15)
    padded(m, [s * 0.384, floor + 0.01, 0.194], [0.246, 0.02, 0.338], 0x171a20, 28, 0.31)
  }
}

// The front handles and switch packs follow the door pressings. Resolve
// mounting locations in the card's local coordinates for left and right.
function frontDoor(m: Batch, s: number, z: number, y: number, d: number, verto: boolean) {
  const metal = 0x9ba2a9,
    tone = verto ? 0x44484f : 0x33363a
  const ridge = verto ? 0x232732 : 0x191d24
  const width = 2 * d
  const h = (u: number) => y + 0.029 * (u - 0.5) * 2
  const at = (u: number) => z + width * (u - 0.5)
  // Tuck the top edge under the window ledge, with a folded return
  // running all the way from the B-pillar to the dash end cap.
  const insert = [
    [0.759, 0.165],
    [0.717, 0.154],
    [0.702, 0.133],
    [0.695, 0.101],
    [0.694, 0.023],
    [0.699, -0.101],
    [0.706, -0.157],
    [0.721, -0.186],
    [0.748, -0.189],
  ]
  surface(
    m,
    26,
    insert.length - 1,
    (u, t) => {
      const [w, h] = insert[Math.round(t * (insert.length - 1))]
      const q = 2 * u - 1,
        flare = q ** 10
      return [s * (w + 0.041 * flare), y + h + 0.017 * q - 0.014 * flare, at(u) + 0.171 * u - 0.04 * (1 - u)]
    },
    verto ? 0x333841 : 0x36393e,
    28,
  )
  const handle = verto ? 0.372 : 0.762
  const cy = h(handle) + 0.052,
    cz = at(handle)
  const slot = verto ? 0.074 : 0.099
  padded(m, [s * 0.691, cy, cz], [0.018, 0.042, slot], ridge, 23, 0.417)
  padded(m, [s * 0.679, cy, cz], [0.012, 0.034, slot - 0.009], rubber, 23, 0.523)
  sweep(
    m,
    [
      [s * 0.683, cy + 0.002, cz + slot * 0.65, 0.01],
      [s * 0.664, cy - 0.008, cz + slot * 0.5, 0.011],
      [s * 0.659, cy - 0.009, cz + slot * 0.21, 0.008],
      [s * 0.66, cy + 0.002, cz - slot * 0.53, 0.0065],
      [s * 0.664, cy + 0.005, cz - slot * 0.63, 0.004],
    ],
    metal,
    13,
    10,
  )
  m.box([s * 0.666, cy + 0.01, cz + slot * 0.564], 0.009, 0.021, 0.011, 0x4f555c, 23)
  m.box([s * 0.66, cy + 0.012, cz + slot * 0.577], 0.003, 0.011, 0.006, 0x9f3e30)
  // Sloped armrest on the early hatch, switch ramp rising into the
  // front of the door on the MPV and a flatter palm rest on the Plus.
  const rise = verto ? 0.238 : 0.044
  const perch = (u: number) => y - 0.113 + rise * u
  const a = verto ? 0.383 : 0.149,
    b = verto ? 0.986 : 0.932
  const run = at(b) - at(a)
  const spine = (u: number): Point => [s * (0.66 + 0.043 * (2 * u - 1) ** 4), perch(u), at(a) + u * run]
  const path: Joint[] = Array.from({ length: 15 }, (_, i) => {
    const u = i / 14,
      taper = 1 - 0.57 * (u * 2 - 1) ** 6
    return [...spine(u), 0.043 * taper, 0.025 * taper]
  })
  sweep(m, path, tone, 23, 14, [1, 0, 0], 0.48)
  // Use the exact plane of the armrest for the bezels and the switches.
  const pitch = Math.atan2(rise, run)
  const controls = s < 0 ? 4 : 1
  const start = m.pos.length
  padded(m, [0, 0, 0], [0.033, 0.011, controls > 1 ? 0.062 : 0.033], plastic, 23, 0.386, undefined, 12)
  for (let i = 0; i < controls; i++) {
    const dx = controls > 1 ? ((i % 2) - 0.5) * 0.027 : 0
    const dz = controls > 1 ? (Math.floor(i / 2) - 0.5) * 0.046 : 0
    padded(m, [dx, 0.011, dz], [0.011, 0.0065, 0.019], 0x41474f, 23, 0.425, undefined, 12)
    m.box([dx, 0.018, dz - 0.006], 0.01, 0.001, 0.003, 0xbfc8cd, 3)
  }
  const [x, hy, k] = spine(0.694)
  for (let i = start; i < m.pos.length; i += 3) {
    const dy = m.pos[i + 1],
      dz = m.pos[i + 2],
      ny = m.norm[i + 1],
      nz = m.norm[i + 2]
    m.pos[i] += x
    m.pos[i + 1] = hy + 0.027 + dy * Math.cos(pitch) + dz * Math.sin(pitch)
    m.pos[i + 2] = k + dz * Math.cos(pitch) - dy * Math.sin(pitch)
    m.norm[i + 1] = ny * Math.cos(pitch) + nz * Math.sin(pitch)
    m.norm[i + 2] = nz * Math.cos(pitch) - ny * Math.sin(pitch)
  }

  if (verto) {
    sweep(
      m,
      Array.from({ length: 15 }, (_, i) => {
        const u = i / 14
        return [
          s * (0.71 - 0.018 * Math.sin(u * Math.PI)),
          y - 0.234 + 0.106 * u,
          at(u),
          0.009,
          0.014,
        ] as Joint
      }),
      metal,
      29,
      10,
      [1, 0, 0],
    )
    padded(
      m,
      [s * 0.694, y - 0.068, at(0.962)],
      [0.019, 0.115, 0.117],
      0x161c23,
      15,
      0.54,
      ([x, py, z], _, v) => [x, py, z + 0.047 * v],
    )
  } else {
    sweep(
      m,
      [
        [s * 0.68, y - 0.11, at(0.44), 0.018],
        [s * 0.64, y - 0.086, at(0.486), 0.02],
        [s * 0.64, y + 0.003, at(0.596), 0.021],
        [s * 0.674, y + 0.038, at(0.657), 0.026],
      ],
      0x252933,
      23,
      12,
    )
    sweep(
      m,
      [
        [s * 0.715, y + 0.089, at(-0.014), 0.003],
        [s * 0.696, y + 0.111, at(0.66), 0.004],
        [s * 0.705, y + 0.128, at(1.19), 0.003],
      ],
      0x777c84,
      29,
      8,
    )
  }
}

// The driving camera uses the live lens pass in rearView.ts. Other views
// see both sides of the actual housing, including its mounting foot.
export function cabinMirror(shape: Model['shape']) {
  const m = new Batch(),
    p = profiles[shape]
  const y = p.height - p.front_drop - 0.019,
    z = p.crown - 0.047
  const w = highRoof(shape) ? 0.256 : 0.232
  padded(m, [0, y, z], [0.031, 0.013, 0.031], rubber, 23, 0.48)
  sweep(
    m,
    [
      [0, y, z, 0.012],
      [0, y - 0.035, z - 0.002, 0.011],
      [0, y - 0.067, z - 0.032, 0.009],
      [0, y - 0.069, z - 0.081, 0.008],
    ],
    plastic,
    23,
    12,
    [1, 0, 0],
  )
  padded(m, [0, y - 0.069, z - 0.081], [0.029, 0.021, 0.019], plastic)
  const origin = m.pos.length
  panel(m, [0, 0, -0.022], w, 0.077, 0.044, 0.025, rubber)
  panel(m, [0, 0, -0.023], w - 0.009, 0.069, 0.014, 0.019, 0x474c53)
  panel(m, [0, 0, -0.024], w - 0.015, 0.063, 0.003, 0.016, 0x49576b, 8)
  padded(m, [0, -0.041, -0.002], [0.021, 0.009, 0.012], plastic, 23, 0.4, undefined, 12)
  const a = 0.138
  for (let i = origin; i < m.pos.length; i += 3) {
    const x = m.pos[i],
      d = m.pos[i + 2],
      nx = m.norm[i],
      nz = m.norm[i + 2]
    m.pos[i] = x * Math.cos(a) + d * Math.sin(a)
    m.pos[i + 1] += y - 0.078
    m.pos[i + 2] = z - 0.103 + d * Math.cos(a) - x * Math.sin(a)
    m.norm[i] = nx * Math.cos(a) + nz * Math.sin(a)
    m.norm[i + 2] = nz * Math.cos(a) - nx * Math.sin(a)
  }
  return m
}
