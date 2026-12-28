import { Batch, type Point } from './geometry'
import { padded, panel, surface, sweep, type Joint } from './trimGeometry'
import { family, type Shape } from './cabinLayout'
import { oriaHub } from './oriaHub'
import { ionHub } from './ionHub'
import { crimson } from './ionCabin'
import { black, button, ring, satin } from './dashControls'

const tau = 2 * Math.PI
export const wheelRadius = 0.174
export const flatWheel = (shape: Shape) => ['coupe', 'sport', 'gt', 'fastback'].includes(shape)
export function rimCenter(angle: number, flat: boolean) {
  const y = Math.sin(angle) * wheelRadius
  return flat && y < -0.129 ? -0.129 - 0.024 * Math.tanh((-y - 0.129) / 0.024) : y
}

function compactHub(m: Batch, hide: number) {
  // An early three-spoke wheel. The horn pad flares into two short
  // lateral grips and tapers continuously into the lower spoke.
  const cross = [
    [-0.132, 0.034, 0.016],
    [-0.121, 0.039, 0.021],
    [-0.105, 0.039, 0.023],
    [-0.078, 0.049, 0.026],
    [-0.054, 0.073, 0.029],
    [-0.038, 0.1, 0.031],
    [-0.026, 0.127, 0.032],
    [-0.021, 0.138, 0.033],
    [0.013, 0.138, 0.033],
    [0.023, 0.135, 0.032],
    [0.032, 0.112, 0.031],
    [0.048, 0.075, 0.026],
    [0.059, 0.038, 0.021],
    [0.061, 0.003, 0.008],
  ]
  sweep(
    m,
    cross.map(([y, w, d]) => [0, y, -0.019, w, d]),
    hide,
    23,
    40,
    [1, 0, 0],
    0.68,
  )
  for (const s of [-1, 1]) {
    padded(m, [s * 0.15, -0.002, -0.006], [0.029, 0.022, 0.02], hide, 23, 0.62)
    padded(m, [s * 0.134, -0.002, -0.013], [0.0018, 0.023, 0.022], 0x343d49, 23, 0.53)
  }
  padded(m, [0, -0.151, -0.004], [0.036, 0.032, 0.018], hide, 23, 0.62)
  padded(m, [0, -0.131, -0.012], [0.034, 0.0024, 0.021], 0x313948, 23, 0.44)
  // Moulded finger scallops on the back of the urethane rim.
  for (const s of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const a = s === 1 ? 0.45 + j * 0.155 : Math.PI - 0.45 - j * 0.155
      padded(
        m,
        [Math.cos(a) * 0.174, Math.sin(a) * 0.174, 0.011],
        [0.012, 0.013, 0.009],
        hide,
        23,
        0.86,
        undefined,
        12,
      )
    }
  }
}

// The early three-spoke MPV wheel has a low split spoke, a broad ribbed pad
// and two triangular switch pods. Give the thumb rests a continuous back.
function vertoHub(m: Batch, hide: number) {
  for (const s of [-1, 1]) {
    const satin = 0xa8afb3
    padded(m, [s * 0.109, -0.003, -0.008], [0.062, 0.04, 0.024], hide, 23, 0.535, ([x, y, z], u, v) => [
      x,
      y + 0.007 * s * u,
      z + 0.009 * s * u + 0.005 * v * v,
    ])
    padded(
      m,
      [s * 0.114, -0.004, -0.026],
      [0.037, 0.039, 0.011],
      satin,
      29,
      0.412,
      ([x, y, z], u, v) => [x + s * (0.008 * v + 0.009 * u * s * v), y + 0.008 * s * u, z + 0.004 * s * u],
      20,
    )
    padded(
      m,
      [s * 0.115, 0.001, -0.036],
      [0.028, 0.027, 0.006],
      0x272b30,
      23,
      0.553,
      ([x, y, z], u, v) => [x + s * (0.006 * v + 0.005 * u * s * v), y + 0.005 * s * u, z + 0.004 * s * u],
      16,
    )
    const x = s * 0.116
    for (const j of [-1, 1]) {
      const q = x + s * j * 0.012
      padded(
        m,
        [q, 0.005 + j * 0.002, -0.042 + j * 0.002],
        [0.011, 0.015, 0.003],
        0x41464a,
        23,
        0.534,
        undefined,
        12,
      )
      for (const side of [-1, 1]) {
        const y = 0.005 + j * 0.002 + side * 0.007,
          z = -0.0456 + j * 0.002
        if (j > 0) {
          m.box([q, y, z], 0.008, 0.0015, 0.001, 0xd3d9db, 23)
          if (side > 0) m.box([q, y, z], 0.0015, 0.008, 0.001, 0xd3d9db, 23)
        } else
          for (const a of [-1, 1])
            m.beam([q + a * 0.0033, y - side * 0.0016, z], [q, y + side * 0.0017, z], 0.0011, 0xc3c7ca, 23)
      }
    }
    button(m, s * 0.11, -0.019, -0.042, 0.026, 0.01, 0xacb3b7, 0x34373c)
    // Split lower grip flows from the horn surround into the leather rim.
    sweep(
      m,
      [
        [s * 0.055, -0.028, -0.02, 0.027, 0.022],
        [s * 0.047, -0.064, -0.024, 0.024, 0.021],
        [s * 0.035, -0.094, -0.023, 0.019, 0.02],
        [s * 0.027, -0.127, -0.014, 0.017, 0.018],
        [s * 0.024, -0.161, -0.004, 0.022, 0.019],
        [s * 0.022, -0.172, 0.002, 0.016, 0.014],
      ],
      hide,
      23,
      16,
      [1, 0, 0],
      0.679,
    )
    sweep(
      m,
      [
        [s * 0.049, -0.062, -0.044, 0.003, 0.003],
        [s * 0.038, -0.085, -0.043, 0.005, 0.003],
        [s * 0.029, -0.111, -0.039, 0.006, 0.003],
        [s * 0.022, -0.138, -0.03, 0.005, 0.003],
        [s * 0.021, -0.155, -0.023, 0.002, 0.002],
      ],
      0x8d959b,
      29,
      9,
      [1, 0, 0],
    )
    padded(m, [s * 0.163, 0.039, 0.002], [0.016, 0.036, 0.018], hide, 23, 0.584, ([x, y, z], _, v) => [
      x - s * 0.007 * v,
      y,
      z,
    ])
  }
  const front = ([x, y, z]: Point, _u: number, v: number, w: number): Point => [
    x * (0.93 + 0.284 * v - 0.081 * v * v),
    y,
    z - 0.007 * v - 0.004 * w,
  ]
  padded(m, [0, -0.007, -0.016], [0.094, 0.076, 0.03], 0x14171b, 23, 0.454, front, 28)
  padded(m, [0, -0.008, -0.021], [0.091, 0.074, 0.031], hide, 23, 0.489, front, 32)
  const badge = (u: number, v: number, h: number): Point => [
    0.029 * u,
    0.006 + 0.019 * v,
    -0.058 - 0.002 * v - h,
  ]
  surface(
    m,
    36,
    5,
    (u, v) => {
      const [r, h] = [
        [1.1, -0.006],
        [1.08, 0.001],
        [1, 0.003],
        [0.919, 0.003],
        [0.873, 0],
        [0.84, -0.004],
      ][Math.round(v * 5)]
      return badge(r * Math.cos(tau * u), r * Math.sin(tau * u), h)
    },
    0xc5cbce,
    13,
    true,
  )
  padded(m, [0, 0.006, -0.056], [0.026, 0.018, 0.003], 0x0e1116, 23, 0.886)
  sweep(
    m,
    [
      [-0.49, -0.46],
      [-0.33, 0.48],
      [-0.23, 0.48],
      [0.245, -0.469],
      [0.326, -0.469],
      [0.473, 0.48],
    ].map(([x, y]): Joint => [...badge(x, y, 0.004), 0.00177]),
    0xbec8cc,
    13,
    8,
    [0, 0, 1],
  )
  for (let j = -4; j <= 4; j++) m.box([j * 0.0033, -0.033, -0.051], 0.002, 0.004, 0.001, 0x191c20, 23)
}

function kaddyHub(m: Batch, hide: number) {
  // Plain three-spoke wheel with the silver fork below the airbag.
  for (const s of [-1, 1]) {
    sweep(m, [
      [s * 0.049, -0.052, -0.019, 0.023, 0.02],
      [s * 0.038, -0.088, -0.014, 0.019, 0.017],
      [s * 0.026, -0.13, -0.005, 0.014, 0.014],
      [s * 0.025, -0.167, -0.002, 0.015, 0.012],
    ], hide, 23, 12, [1, 0, 0], 0.65)
    sweep(m, [
      [s * 0.044, -0.075, -0.039, 0.01, 0.004],
      [s * 0.033, -0.096, -0.032, 0.011, 0.004],
      [s * 0.024, -0.132, -0.019, 0.009, 0.003],
      [s * 0.02, -0.15, -0.016, 0.008, 0.003],
      [0, -0.151, -0.016, 0.007, 0.003],
    ], 0xb3b9bf, 13, 10, [1, 0, 0], 0.48)
  }
  padded(m, [0, -0.011, -0.019], [0.102, 0.085, 0.031], hide, 23, 0.72,
    ([x,y,z], u, v) => [x * (1 + v * 0.19), y, z + u * u * 0.018], 32)
  ring(m, 0, -0.004, -0.052, 0.066,
    [[1.08,0.024],[1.032,0.004],[1,0],[0.967,-0.001],[0.85,-0.004],[0.01,-0.007]], 0x2b2e32, 23, 48)
  ring(m, 0, -0.004, -0.06, 0.034,
    [[1.12,0.013],[1.075,0.002],[1,0],[0.021,0]], black, 23, 36)
  ring(m, 0, -0.004, -0.061, 0.034,
    [[1,0.002],[0.982,0],[0.913,-0.001],[0.88,0.001]], satin, 13, 36)
  for (const s of [-1, 1]) {
    m.beam([s * 0.02, 0.01, -0.063], [0, -0.022, -0.063], 0.003, 0xe2e4e6, 13)
    m.beam([s * 0.008, 0.016, -0.063], [0, -0.006, -0.063], 0.0023, 0xbec6d0, 13)
  }
}

export function steering(shape: Shape, trim: number) {
  const m = new Batch()
  const compact = shape === 'yarix',
    plus = shape === 'volf',
    van = shape === 'verto',
    city = family(shape)
  const luxe = shape === 'sedan' || shape === 'suv',
    retro = shape === 'fastback',
    hatch = shape === 'hatch',
    gt = shape === 'gt'
  const flat = flatWheel(shape),
    hide = compact
      ? 0x888e91
      : plus || shape === 'kaddy'
        ? 0x272a2e
        : van
          ? 0x202429
          : luxe
            ? 0x332821
            : gt
              ? 0x1f1b20
              : hatch
                ? 0x282f38
                : 0x181e26
  const at = (a: number, t: number, offset = 0): Point => {
    const r = (city ? 0.017 : 0.0182) + 0.0035 * Math.cos(a) ** 8 + offset
    return [
      Math.cos(a) * (wheelRadius + r * Math.cos(t)),
      rimCenter(a, flat) + Math.sin(a) * r * Math.cos(t),
      r * Math.sin(t),
    ]
  }
  surface(m, 96, 16, (u, v) => at(tau * u, tau * v), hide, 23, true, true)
  if (!compact) {
    const color = gt ? 0xc28557 : flat ? trim : luxe ? 0xb78a64 : 0x71747a
    for (let j = 0; j < 124; j++) {
      const a = (tau * j) / 124
      m.beam(at(a, -2.346, 0.0007), at(a + 0.031, -2.346, 0.0007), 0.00078, color, 23)
    }
  }
  if (luxe || retro) {
    const from = retro ? 0.74 : 0.526
    for (const phase of shape === 'sedan' ? [0] : [0, Math.PI]) {
      surface(
        m,
        48,
        12,
        (u, v) => at(from + (Math.PI - 2 * from) * u + phase, tau * v, 0.00092),
        retro ? 0x282a2b : 0x533424,
        retro ? 14 : 29.29,
        false,
        true,
      )
      for (const end of [from, Math.PI - from])
        surface(m, 16, 2, (u, v) => at(end + phase + 0.041 * (v - 0.5), tau * u, 0.00144), satin, 29, true)
    }
  }
  if (flat && !retro)
    surface(
      m,
      14,
      5,
      (u, v) => at(Math.PI * 0.5 + (v - 0.5) * (gt ? 0.062 : 0.115), tau * u, 0.00083),
      shape === 'sport' ? crimson : trim,
      23,
      true,
    )
  if (shape === 'sedan') {
    oriaHub(m)
    return m
  }
  if (shape === 'sport') {
    for (const phase of [0, Math.PI]) {
      surface(m, 29, 12, (u, v) => at(phase + 1.375 * (u - 0.5), tau * v, 0.00061),
        0x212126, 28.25, false, true)
    }
    ionHub(m, hide)
    return m
  }
  for (const s of [-1, 1]) {
    if (compact || van) continue
    const end = plus ? 0.034 : 0.037
    // Broad moulded top spokes, narrowing to meet the finger rests.
    padded(m, [s * 0.109, -0.005, -0.007], [0.074, end, 0.023], hide, 23, 0.46, ([x, y, z], u, v) => [
      x,
      y + 0.012 * s * u - 0.006 * u * u,
      z + 0.012 * s * u + 0.004 * v * v,
    ])
    if (plus) {
      const x = s * 0.121
      padded(
        m,
        [x, -0.003, -0.027],
        [0.032, 0.031, 0.009],
        0x17191e,
        23,
        0.37,
        ([a, b, c], u, v) => [a + 0.006 * s * v, b, c + 0.004 * s * u],
        16,
      )
      for (const j of [-1, 1])
        for (const i of [-1, 1]) {
          const a = x + i * 0.012 + j * 0.003 * s,
            b = -0.002 + j * 0.013,
            d = -0.037 + 0.002 * i * s
          padded(m, [a, b, d], [0.011, 0.012, 0.003], 0x3a3c40, 23, 0.62, undefined, 12)
          const ink = 0xb8b5b1
          if (i * s > 0) {
            m.box([a, b, d - 0.0032], 0.01, 0.0014, 0.0009, ink, 23)
            if (j > 0) m.box([a, b, d - 0.0032], 0.0014, 0.01, 0.0009, ink, 23)
          } else
            for (const k of [-1, 1])
              m.beam(
                [a + k * 0.004, b - j * 0.002, d - 0.0031],
                [a, b + j * 0.002, d - 0.0031],
                0.0014,
                ink,
                23,
              )
        }
    }
    if (gt) {
      const x = s * 0.108
      padded(m, [x, -0.006, -0.028], [0.046, 0.026, 0.009], 0xcbb398, 29, 0.479, undefined, 16)
      padded(m, [x, -0.006, -0.031], [0.043, 0.023, 0.009], black, 23, 0.457, undefined, 16)
      ring(m, x, -0.006, -0.044, 0.012, [[1, 0.006], [1, 0], [0.897, -0.002], [0, 0]], 0x39333a, 29, 16)
      for (const side of [-1, 1]) {
        const a = x + 0.028 * side
        m.box([a, -0.006, -0.04], 0.017, 0.001, 0.001, 0x857564)
        for (const j of [-1, 1]) {
          const y = -0.006 + j * 0.009
          m.box([a, y, -0.041], 0.008, 0.001, 0.001, 0xe8dbc7, 23)
          if (j > 0) m.box([a, y, -0.041], 0.001, 0.008, 0.001, 0xe8dbc7, 23)
        }
      }
    } else if (!city && !retro) {
      const x = s * 0.111
      padded(m, [x, -0.008, -0.03], [0.05, 0.029, 0.009], 0x262d34, 14, 0.44, undefined, 12)
      for (let i = 0; i < 3; i++) {
        const y = 0.007 - 0.014 * i
        button(m, x, y, -0.042, 0.037 - 0.003 * i, 0.011, 0x708794, black)
        if (i === 0) m.box([x, y, -0.043], 0.0014, 0.006, 0.001, 0x8f9bac)
      }
      sweep(
        m,
        [
          [s * 0.065, 0.015, -0.038, 0.0035],
          [s * 0.12, 0.023, -0.038, 0.0035],
          [s * 0.162, 0.022, -0.018, 0.003],
        ],
        satin,
        13,
      )
    }
    if (retro) {
      padded(m, [s * 0.112, -0.003, -0.029], [0.04, 0.024, 0.009], 0x72787e, 29, 0.58, undefined, 12)
      for (let j = 0; j < 3; j++)
        ring(
          m,
          s * (0.091 + j * 0.021),
          0,
          -0.039,
          0.0078 - j * 0.0008,
          [
            [1, 0.002],
            [1, -0.001],
            [0.867, 0],
            [0.031, 0.001],
          ],
          black,
          0,
          14,
        )
    }
    if (flat && !retro) {
      // Brushed paddles sit behind the horizontal spokes, within finger reach.
      padded(
        m,
        [s * 0.121, 0.002, 0.044],
        [0.014, 0.051, 0.01],
        gt ? 0xcbb398 : 0x646c71,
        29,
        0.496,
        ([x, y, z], _, t) => [x - s * 0.006 * t * t, y, z - 0.008 * t * t],
        16,
      )
      m.box([s * 0.118, 0.042, 0.028], 0.012, 0.002, 0.002, black, 0)
      if (s > 0) m.box([s * 0.118, 0.042, 0.028], 0.002, 0.012, 0.002, black, 0)
    }
    if (plus) {
      for (const a of [0.776, -1.024]) {
        const q = s < 0 ? Math.PI - a : a
        surface(m, 12, 1, (u, t) => at(q + 0.016 * t, tau * u, 0.00051), black, 0, true)
      }
    }
  }
  if (shape === 'kaddy') {
    kaddyHub(m, hide)
    return m
  }
  if (van) {
    vertoHub(m, hide)
    return m
  }
  if (compact) compactHub(m, hide)
  else if (luxe) {
    for (const s of [-1, 1]) {
      padded(
        m,
        [s * 0.072, -0.082, -0.009],
        [0.026, 0.083, 0.018],
        hide,
        23,
        0.55,
        ([x, y, z], _, v) => [x - s * 0.026 * v, y - 0.023 * v, z - 0.01 * v],
        16,
      )
      sweep(
        m,
        [
          [s * 0.048, -0.047, -0.033, 0.005],
          [s * 0.074, -0.088, -0.026, 0.004],
          [s * 0.098, -0.132, -0.017, 0.003],
        ],
        satin,
        29,
        8,
      )
    }
  } else if (city || hatch || retro) {
    padded(m, [0, -0.105, -0.011], [0.041, 0.073, 0.026], hide, 23, 0.52, ([x, y, z], _, v) => [
      x * (1 + 0.232 * v + 0.128 * v * v),
      y,
      z - 0.015 * v,
    ])
    if (retro || hatch)
      panel(m, [0, -0.119, -0.034], 0.059, 0.025, 0.011, 0.01, retro ? 0x888c91 : 0x485367, 29)
    if (plus)
      sweep(
        m,
        [
          [-0.038, -0.109, -0.035, 0.0015],
          [0, -0.109, -0.037, 0.0015],
          [0.038, -0.109, -0.035, 0.0015],
        ],
        black,
        23,
        6,
      )
  } else {
    for (const s of [-1, 1])
      sweep(
        m,
        [
          [s * 0.051, -0.044, -0.019, 0.015, 0.012],
          [s * 0.037, -0.082, -0.018, 0.014, 0.012],
          [s * 0.018, -0.138, -0.008, 0.012, 0.01],
          [s * 0.022, -0.163, -0.002, 0.014, 0.012],
        ],
        gt ? 0xcbb398 : 0x727984,
        13,
        12,
        [1, 0, 0],
        0.56,
      )
  }
  if (!compact) {
    const width = plus ? 0.102 : luxe ? 0.09 : gt || retro ? 0.066 : 0.079
    const height = plus ? 0.09 : luxe ? 0.063 : retro ? 0.066 : 0.069
    const deform = (p: Point, u: number, v: number): Point => [
      p[0] * (city ? 0.93 + 0.249 * v - 0.043 * v * v : 1),
      p[1],
      p[2] + 0.015 * u * u - 0.003 * v,
    ]
    padded(
      m,
      [0, -0.018, -0.017],
      [width + 0.004, height + 0.003, 0.031],
      black,
      23,
      luxe ? 0.46 : retro || gt ? 0.935 : 0.763,
      deform,
      28,
    )
    padded(
      m,
      [0, -0.016, -0.027],
      [width, height, 0.026],
      hide,
      23,
      luxe ? 0.44 : retro || gt ? 0.926 : 0.744,
      deform,
      28,
    )
  }
  if (gt) {
    sweep(m, [[-0.021, -0.148, -0.006, 0.009], [0, -0.152, -0.006, 0.009],
      [0.021, -0.148, -0.006, 0.009]], 0xcbb398, 29, 10)
    for (const s of [-1, 1])
      sweep(m, [
        [0, -0.019, -0.055, 0.0031], [s * 0.012, -0.009, -0.055, 0.0038],
        [s * 0.027, -0.007, -0.054, 0.0029], [s * 0.039, -0.005, -0.052, 0.0008],
      ], 0xe8d7bd, 29, 7)
    return m
  }
  const radius = plus ? 0.03 : retro ? 0.031 : luxe ? 0.024 : 0.022
  ring(
    m,
    0,
    -0.002,
    -0.053,
    radius,
    [
      [1.15, 0.005],
      [1.097, 0.001],
      [1.002, 0],
      [0.88, 0.001],
      [0.018, 0.0003],
    ],
    compact ? 0x69747a : black,
    23,
  )
  ring(
    m,
    0,
    -0.002,
    -0.054,
    radius,
    [
      [1, 0.003],
      [0.991, 0],
      [0.923, -0.0005],
      [0.88, 0],
    ],
    compact ? 0x899194 : 0xacb7c0,
    13,
  )
  if (compact) {
    // Inset maker's mark matching the grille and tailgate badges.
    sweep(
      m,
      [
        [-0.012, -0.011, -0.055, 0.0021],
        [-0.009, 0.007, -0.055, 0.0021],
        [-0.007, 0.007, -0.055, 0.0021],
        [0.006, -0.011, -0.055, 0.0021],
        [0.008, -0.011, -0.055, 0.0021],
        [0.012, 0.007, -0.055, 0.0021],
      ],
      0xc0c9cf,
      13,
      8,
      [0, 0, 1],
    )
  } else if (shape === 'coupe') {
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.008
      m.beam([x - 0.004, -0.01, -0.055], [x + 0.004, 0.006, -0.055], 0.0022, i === 1 ? trim : 0xc4cbd2, 13)
    }
  } else
    for (const s of [-1, 1]) {
      m.beam([s * radius * 0.63, 0.005, -0.055], [0, -0.012, -0.055], 0.0023, 0xc4cbd2, 13)
    }
  for (let j = -3; j <= 3; j++)
    m.box([0.004 * j, -0.039, -0.052], 0.002, 0.004, 0.001, compact ? 0x535b65 : 0x1e232a, 23)
  return m
}
