import type { Batch, Point } from './geometry'
import { black, graphite, satin } from './dashControls'
import { printKey } from './keycaps'
import { curve, padded, surface, sweep, type Joint } from './trimGeometry'

const leather = 0x1c222b,
  alcantara = 0x29313b,
  weave = 0x343d49

// One frameless door. A blade-shaped pull and a thin light pipe tuck
// below the belt, with the speaker and the switch bank on separate planes.
export function soraDoor(m: Batch, s: number, floor: number, accent: number) {
  const belt = (z: number) => 0.909 - 0.039 * z + 0.01 * z * z
  const path = [
    [0.83, 0.005],
    [0.809, 0.003],
    [0.786, -0.004],
    [0.757, -0.018],
    [0.735, -0.049],
    [0.734, -0.085],
    [0.756, -0.163],
    [0.752, -0.328],
    [0.735, -0.379],
    [0.699, -0.489],
    [0.693, -0.695],
  ]
  const card = (u: number, v: number): Point => {
    const [w, h] = path[Math.round(v * (path.length - 1))]
    const z = -1.59 + 2.365 * u
    return [s * (w - 0.035 * Math.max(0, -z - 0.42) ** 2), Math.max(floor - 0.012, belt(z) + h), z]
  }
  surface(m, 26, path.length - 1, card, leather)
  const rail = (inset: number, dy: number, radius: number): Joint[] =>
    Array.from({ length: 17 }, (_, i): Joint => {
      const u = i / 16,
        z = -0.636 + u * 1.184
      return [s * (inset + 0.034 * (2 * u - 1) ** 4), belt(z) + dy - 0.051 * (1 - u) ** 3, z, radius]
    })
  sweep(m, rail(0.808, 0.005, 0.007), black, 0, 6)
  sweep(m, rail(0.732, -0.071, 0.003), 0x68847f, 23, 5)
  // A broad carbon insert bows around the latch pocket.
  const blade = (u: number, v: number): Point => {
    const z = -0.601 + 1.107 * u,
      span = 0.2 + 0.8 * Math.sin(Math.PI * u)
    return [
      s * (0.703 + 0.036 * (2 * u - 1) ** 4 + 0.017 * v * v),
      belt(z) - 0.099 - 0.077 * (1 - u) ** 3 - v * 0.092 * span,
      z,
    ]
  }
  surface(m, 24, 4, blade, weave, 14)
  for (const t of [0, 1])
    surface(
      m,
      24,
      1,
      (u, v) => {
        const [x, y, z] = blade(u, t)
        return [x + s * v * 0.071, y - 0.008 * v, z]
      },
      graphite,
    )
  sweep(
    m,
    Array.from({ length: 23 }, (_, i): Joint => [...blade(i / 22, 0.08), 0.0021]),
    accent,
    3,
    6,
  )
  padded(
    m,
    [s * 0.732, 0.659, -0.102],
    [0.046, 0.149, 0.447],
    alcantara,
    28.26,
    0.46,
    ([x, y, z], _, v, w) => [x + s * 0.037 * w * w, y + 0.03 * w - 0.054 * v * w * w, z],
  )
  padded(m, [s * 0.7, 0.761, 0.213], [0.019, 0.04, 0.102], black, 23, 0.46, undefined, 12)
  sweep(
    m,
    [
      [s * 0.697, 0.778, 0.293, 0.009],
      [s * 0.674, 0.777, 0.268, 0.01],
      [s * 0.669, 0.765, 0.171, 0.009],
      [s * 0.68, 0.749, 0.138, 0.005],
    ],
    satin,
    29,
    8,
    [0, 1, 0],
    0.65,
  )
  // Padded armrest and driver-side twin window switches.
  padded(m, [s * 0.68, 0.592, -0.072], [0.066, 0.042, 0.36], leather, 23, 0.52, ([x, y, z], _, __, w) => [
    x + s * 0.035 * w ** 2,
    y + 0.041 * w,
    z,
  ])
  sweep(
    m,
    [
      [s * 0.666, 0.549, -0.427, 0.002],
      [s * 0.623, 0.579, -0.241, 0.002],
      [s * 0.614, 0.598, -0.088, 0.002],
      [s * 0.627, 0.625, 0.115, 0.002],
      [s * 0.648, 0.644, 0.242, 0.002],
    ],
    0x608982,
    23,
    5,
  )
  padded(m, [s * 0.663, 0.65, 0.09], [0.045, 0.012, 0.071], black, 23, 0.38, undefined, 12)
  for (const z of s < 0 ? [0.058, 0.119] : [0.092]) {
    padded(m, [s * 0.663, 0.663, z], [0.025, 0.006, 0.022], graphite, 23, 0.36, undefined, 12)
    m.box([s * 0.663, 0.67, z + 0.008], 0.016, 0.001, 0.004, accent, 3)
  }
  const speaker = (z: number, y: number, x: number, r: number) => {
    const point = (u: number, radius: number, h: number): Point => [
      s * (x + h),
      y + radius * Math.sin(2 * Math.PI * u),
      z + radius * Math.cos(2 * Math.PI * u),
    ]
    surface(m, 24, 1, (u, v) => point(u, r * (1 - 0.984 * v), -0.002), black, 15, true)
    sweep(
      m,
      Array.from({ length: 25 }, (_, i): Joint => [...point(i / 24, r, 0), 0.003]),
      satin,
      29,
      6,
      [1, 0, 0],
    )
  }
  padded(m, [s * 0.705, 0.49, 0.325], [0.052, 0.113, 0.121], leather, 23, 0.535)
  speaker(0.325, 0.49, 0.652, 0.087)
  padded(m, [s * 0.753, 0.884, 0.473], [0.048, 0.068, 0.118], leather, 23, 0.64, undefined, 12)
  speaker(0.473, 0.894, 0.709, 0.031)
  // Return into the rear parcel shelf and the wheel tub.
  padded(m, [s * 0.702, 0.686, -1.068], [0.075, 0.226, 0.418], leather, 28, 0.42)
  padded(m, [s * 0.653, 0.518, -1.332], [0.104, 0.262, 0.323], graphite, 28, 0.58)
  padded(m, [s * 0.392, floor + 0.008, 0.168], [0.242, 0.019, 0.376], black, 28, 0.35, undefined, 12)
}

// Low bridge console. The PRND legends share the existing dashboard atlas.
// Its short selector leaves the driver's right hand clear of the wheel.
export function soraTunnel(m: Batch, accent: number) {
  const rails = [
    [-0.379, 0.132, 0.454],
    [-0.286, 0.135, 0.473],
    [-0.132, 0.134, 0.466],
    [-0.04, 0.133, 0.453],
    [0.18, 0.14, 0.467],
    [0.304, 0.156, 0.491],
    [0.394, 0.164, 0.553],
  ]
  const top = (u: number, v: number): Point => {
    const [z, w, y] = rails[Math.round(v * (rails.length - 1))]
    const x = 2 * u - 1
    return [x * w, y - 0.016 * x ** 6, z]
  }
  surface(m, 10, rails.length - 1, top, weave, 14)
  for (const s of [-1, 1]) {
    surface(
      m,
      rails.length - 1,
      3,
      (u, v) => {
        const [x, y, z] = top((s + 1) / 2, u)
        return [x - s * v * 0.024, y + (0.241 - y) * v, z]
      },
      leather,
    )
    sweep(
      m,
      rails.map(([z, w, y]): Joint => [s * (w - 0.006), y - 0.012, z, 0.004]),
      satin,
      29,
      6,
    )
    sweep(
      m,
      rails.map(([z, w, y]): Joint => [s * (w - 0.002), y - 0.024, z, 0.0016]),
      accent,
      3,
      5,
    )
  }
  surface(
    m,
    8,
    1,
    (u, v) => {
      const [x, y, z] = top(u, 0)
      return [x, y + (0.241 - y) * v, z]
    },
    leather,
  )
  padded(m, [0, 0.476, -0.238], [0.122, 0.041, 0.149], leather, 23, 0.465)
  padded(m, [-0.028, 0.469, 0.131], [0.079, 0.012, 0.146], satin, 29, 0.44)
  padded(m, [-0.028, 0.475, 0.131], [0.072, 0.011, 0.14], black, 23, 0.411)
  const selector = [
    [0.483, 0.053, 0.091, 0.134],
    [0.497, 0.051, 0.086, 0.134],
    [0.512, 0.032, 0.051, 0.13],
    [0.538, 0.03, 0.058, 0.117],
    [0.562, 0.031, 0.071, 0.101],
    [0.572, 0.024, 0.06, 0.097],
  ]
  surface(
    m,
    18,
    selector.length - 1,
    (u, v) => {
      const [y, w, d, z] = selector[Math.round(v * (selector.length - 1))]
      return [
        -0.028 + w * curve(Math.cos(2 * Math.PI * u), 0.63),
        y,
        z + d * curve(Math.sin(2 * Math.PI * u), 0.63),
      ]
    },
    graphite,
    23,
    true,
  )
  padded(m, [-0.028, 0.572, 0.097], [0.026, 0.009, 0.062], satin, 29, 0.46, undefined, 12)
  m.box([-0.028, 0.582, 0.088], 0.005, 0.003, 0.037, accent, 3)
  padded(m, [0.019, 0.488, 0.123], [0.012, 0.004, 0.067], black, 23, 0.37, undefined, 12)
  for (let i = 0; i < 4; i++)
    printKey(m, 'DNRP'[i], 0.019, 0.493, 0.078 + 0.03 * i, 0.02, 0.02, 0xf5f7ff, black, Math.PI / 2)
  // Knurled mode dial recessed in the passenger-side channel.
  const profile = [
    [0.039, 0.46],
    [0.041, 0.478],
    [0.037, 0.485],
    [0.037, 0.503],
    [0.033, 0.506],
    [0.001, 0.506],
  ]
  surface(
    m,
    36,
    profile.length - 1,
    (u, t) => {
      const i = Math.round(t * (profile.length - 1))
      const [r, y] = profile[i]
      const radius = i === 2 || i === 3 ? r + 0.0014 * Math.cos(36 * Math.PI * u) : r
      return [0.089 + radius * Math.cos(2 * Math.PI * u), y, 0.113 + radius * Math.sin(2 * Math.PI * u)]
    },
    graphite,
    29,
    true,
  )
  printKey(m, 'MODE', 0.089, 0.507, 0.113, 0.046, 0.018, 0xe7f6f6, graphite, Math.PI / 2)
  m.box([0.089, 0.508, 0.139], 0.005, 0.001, 0.011, accent, 3)
}
