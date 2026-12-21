import { Batch, type Point, RGB } from './geometry'
import { models, type Build } from '../../shared/catalog'
import { mix } from '../../shared/roads'
import { illumination } from './gauges'
const black = 0x070a0e,
  graphite = 0x181e26,
  satin = 0x677281
function rim(m: Batch, accent: number, sport: boolean) {
  const hoop = (a: number, r: number, z: number): Point => [
    Math.cos(a) * r,
    Math.max(sport ? -0.161 : -0.199, Math.sin(a) * r),
    z,
  ]
  const at = (a: number, t: number, r: number): Point => hoop(a, 0.181 + Math.cos(t) * r, Math.sin(t) * r)
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36,
      b = a + Math.PI / 36
    const t = 0.021 + Math.pow(Math.cos(a), 6) * 0.006,
      u = 0.021 + Math.pow(Math.cos(b), 6) * 0.006
    for (let j = 0; j < 12; j++) {
      const x = (j * Math.PI) / 6,
        y = x + Math.PI / 6
      const band = sport && (i === 17 || i === 18)
      m.quad(at(a, x, t), at(b, x, u), at(b, y, u), at(a, y, t), band ? 0xea3521 : graphite, band ? 3 : 23)
    }
    if (i % 2) m.beam(hoop(a, 0.164, -0.015), hoop(b, 0.164, -0.015), 0.00125, sport ? accent : 0x627080)
  }
}
function hub(m: Batch) {
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      b = a + Math.PI / 16
    const v = (a: number, r: number, z: number): Point => [Math.cos(a) * r, Math.sin(a) * r * 0.93 - 0.011, z]
    for (const [r, d, s, e, color, k] of [
      [0.079, 0.033, 0.078, -0.032, black, 0],
      [0.078, -0.032, 0.071, -0.041, satin, 13],
      [0.071, -0.041, 0.064, -0.046, black, 0],
      [0.064, -0.046, 0.001, -0.049, graphite, 23],
    ])
      m.quad(v(a, r, d), v(b, r, d), v(b, s, e), v(a, s, e), color, k)
  }
  for (const s of [-1, 1]) {
    m.quad(
      [s * 0.045, 0.014, -0.024],
      [s * 0.161, 0.036, -0.01],
      [s * 0.16, -0.027, -0.014],
      [s * 0.04, -0.054, -0.028],
      0x252f3a,
      14,
    )
    m.beam([s * 0.054, 0.014, -0.027], [s * 0.173, 0.036, -0.01], 0.006, satin, 13)
    m.beam([s * 0.054, -0.04, -0.027], [s * 0.16, -0.022, -0.016], 0.005, satin, 13)
    m.beam([s * 0.039, -0.072, -0.026], [s * 0.018, -0.148, -0.007], 0.014, 0x374352, 13)
    m.box([s * 0.119, -0.003, -0.024], 0.048, 0.034, 0.012, black)
    for (let i = 0; i < 3; i++) {
      m.box([s * 0.119, 0.008 - i * 0.011, -0.031], 0.029, 0.009, 0.006, graphite, 23)
      m.box([s * 0.119, 0.008 - i * 0.011, -0.035], 0.008, 0.0014, 0.001, 0x98c4e0, 3)
      if (i === 0) m.box([s * 0.119, 0.008, -0.035], 0.0014, 0.006, 0.001, 0x98c4e0, 3)
    }
    m.beam([s * 0.05, -0.054, -0.029], [s * 0.023, -0.159, -0.005], 0.005, satin, 13)
    m.beam([s * 0.022, 0.006, -0.052], [0, -0.019, -0.052], 0.0043, 0xa2b5c8, 13)
  }
}
function vent(m: Batch, x: number, y: number, z: number, r: number) {
  const at = (a: number, s: number, d: number): Point => [
    x + Math.cos(a) * r * s,
    y + Math.sin(a) * r * s,
    z + d,
  ]
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12,
      b = ((i + 1) * Math.PI) / 12
    for (const [outer, inner, d, e, c, k] of [
      [1.05, 1, 0.035, 0, black, 0],
      [1, 0.867, 0, -0.004, satin, 13],
      [0.867, 0.74, -0.004, 0.009, graphite, 23],
      [0.74, 0, 0.009, 0.018, black, 0],
    ])
      m.quad(at(a, outer, d), at(b, outer, d), at(b, inner, e), at(a, inner, e), c, k)
  }
  for (let j = -2; j <= 2; j++)
    m.box([x, y + r * j * 0.246, z + 0.004], r * (1.4 - 0.089 * j * j), 0.004, 0.007, 0x505967, 13)
  m.box([x, y, z - 0.003], 0.021, 0.007, 0.009, 0xc3cdda, 13)
}
function bench(m: Batch, row: number, count: number, head: number, cloth: number) {
  const w = count === 3 ? 0.43 : 0.513
  for (let i = 0; i < count; i++) {
    const x = (i - 0.5 * (count - 1)) * w
    m.box([x, 0.498, row + 0.188], w - 0.009, 0.157, 0.421, graphite, 23)
    m.box([x, 0.768, row], w - 0.009, 0.532, 0.134, cloth, 23)
    m.box([x, head, row - 0.018], w * 0.577, 0.172, 0.133, graphite, 23)
    for (const s of [-1, 1]) {
      m.beam([x + s * 0.07, 0.951, row], [x + s * 0.07, head, row], 0.01, satin, 13)
      m.beam(
        [x + s * w * 0.398, 0.553, row + 0.064],
        [x + s * w * 0.38, 1.008, row + 0.064],
        0.026,
        graphite,
        23,
      )
      m.beam(
        [x + s * w * 0.305, 0.563, row + 0.072],
        [x + s * w * 0.305, 0.987, row + 0.072],
        0.0025,
        0x9da5af,
      )
    }
    m.box([x + w * 0.416, 0.581, row + 0.093], 0.044, 0.043, 0.032, 0xc6312e)
    if (i === 0 || i === count - 1)
      m.beam(
        [x + (i ? 0.22 : -0.22), head - 0.053, row],
        [x + (i ? 0.15 : -0.15), 0.561, row + 0.104],
        0.015,
        black,
      )
  }
}
export function cabin(b: Build) {
  const wheelIn = new Batch(),
    inside = new Batch(),
    accent = RGB(b.accent)
  const shape = models[b.id].shape
  const trim = RGB(illumination[shape])
  const top = {
    suv: 1.445,
    sport: 1.061,
    hatch: 1.314,
    volf: 1.337,
    verto: 1.359,
    yarix: 1.281,
    gt: 1.144,
    coupe: 1.16,
    sedan: 1.216,
    fastback: 1.165,
  }[shape]
  const raised = {
    suv: 0.166,
    sport: -0.05,
    hatch: 0.033,
    volf: 0.11,
    verto: 0.132,
    yarix: 0.055,
    gt: -0.017,
    coupe: 0,
    sedan: 0.027,
    fastback: 0.038,
  }[shape]
  const center = shape === 'yarix'
  const cloth = shape === 'verto' ? 0x504b47 : shape === 'volf' ? 0x2a313e : center ? 0x27394a : 0x1c2430
  if (shape === 'verto') {
    bench(inside, -1.128, 3, 1.203, cloth)
    bench(inside, -1.705, 2, 1.182, cloth)
  } else if (!['gt', 'sport'].includes(shape)) {
    const rear = shape === 'fastback' || shape === 'coupe'
    bench(inside, rear ? -1.187 : -1.329, rear ? 2 : 3, Math.min(top - 0.082, 1.19), cloth)
  }
  for (const s of [-1, 1]) {
    // Seat backs stay behind the driver's eye even on the shortest chassis.
    const seat = (x: number, y: number, z: number): Point => [s * 0.4 + x, y, z]
    inside.box(seat(0, 0.733, -0.573), 0.494, 0.662, 0.146, cloth, 23)
    inside.box(seat(0, 0.464, -0.297), 0.498, 0.143, 0.472, cloth, 23)
    for (let i = 0; i < 6; i++) inside.box(seat(0, 0.614 + i * 0.062, -0.497), 0.297, 0.004, 0.008, graphite)
    for (const l of [-1, 1]) {
      inside.beam(seat(l * 0.235, 0.509, -0.438), seat(l * 0.189, 0.974, -0.513), 0.069, graphite, 23)
      inside.beam(seat(l * 0.189, 0.52, -0.397), seat(l * 0.157, 0.984, -0.464), 0.006, accent, 1)
      inside.beam(seat(l * 0.069, 0.96, -0.575), seat(l * 0.069, top - 0.061, -0.575), 0.01, satin, 13)
    }
    inside.box(seat(0, top - 0.081, -0.59), 0.285, 0.19, 0.122, graphite, 23)
    inside.box([s * 0.757, 0.593, 0], 0.072, 0.457, 1.627, 0x171d25, 23)
    inside.box([s * 0.721, 0.749, 0.181], 0.023, 0.038, 1.026, accent, 1)
    inside.beam([s * 0.715, 0.776, 0.222], [s * 0.716, 0.773, 0.612], 0.0025, trim, 3)
    inside.box([s * 0.712, 0.707, 0.213], 0.026, 0.027, 0.174, satin, 13)
    inside.beam([s * 0.733, 0.635, 0.05], [s * 0.67, 0.603, 0.284], 0.035, graphite, 23)
    for (let j = 0; j < 4; j++) inside.box([s * 0.671, 0.641, 0.146 + 0.031 * j], 0.034, 0.004, 0.018, black)
  }
  const dash = new Batch()
  // Curved brow over the two displays and a stitched pad across the passenger side.
  const skin = (u: number, t: number): Point => {
    const f = Math.exp(-(((u + (center ? 0.042 : 0.406)) / 0.283) ** 4))
    return [
      u,
      0.816 + f * (center ? 0.026 : 0.112) + 0.058 * Math.sin(t * Math.PI) - 0.059 * t * t,
      0.384 + t * 0.496 + 0.093 * (u * u),
    ]
  }
  for (let i = 0; i < 42; i++) {
    const x = mix(-0.781, 0.781, i / 42),
      y = mix(-0.781, 0.781, (i + 1) / 42)
    for (let j = 0; j < 9; j++) {
      const t = j / 9,
        u = (j + 1) / 9
      dash.quad(skin(x, t), skin(y, t), skin(y, u), skin(x, u), 0x242933, 23)
    }
    dash.beam(skin(x, 0.145), skin(y, 0.145), 0.0026, i % 2 ? satin : graphite)
  }
  dash.box([0, 0.642, 0.627], 1.532, 0.324, 0.436, graphite, 23)
  if (center) {
    dash.box([-0.054, 0.946, 0.589], 0.41, 0.155, 0.064, black)
    dash.box([-0.054, 1.023, 0.625], 0.441, 0.023, 0.199, graphite, 23)
    for (let j = 0; j < 24; j++) {
      const cap = (i: number, t: number): Point => [
        -0.054 + 0.221 * Math.cos((i * Math.PI) / 24),
        1.025 + (0.036 - 0.017 * t) * Math.sin((i * Math.PI) / 24) - 0.124 * t * t,
        0.532 + 0.28 * t,
      ]
      dash.quad(cap(j, 0), cap(j + 1, 0), cap(j + 1, 1), cap(j, 1), graphite, 23)
    }
    for (const s of [-1, 1])
      dash.beam([-0.054 + s * 0.213, 1.017, 0.55], [-0.054 + s * 0.241, 0.839, 0.532], 0.014, graphite, 23)
    dash.box([-0.396, 0.815, 0.461], 0.337, 0.048, 0.171, graphite, 23)
    dash.box([-0.396, 0.813, 0.37], 0.297, 0.02, 0.017, black)
  } else {
    dash.box([-0.406, 0.839, 0.418], 0.496, 0.189, 0.106, black)
    const hood = (i: number, t: number): Point => {
      const f = (i / 40) * 2 - 1
      return [
        -0.406 + 0.259 * f,
        0.922 + 0.037 * (1 - f ** 4) - 0.123 * Math.abs(f) ** 12 - 0.046 * t * t,
        0.336 + 0.188 * t + 0.023 * f * f,
      ]
    }
    for (let i = 0; i < 40; i++) {
      const a = hood(i, 0),
        b = hood(i + 1, 0)
      dash.quad(a, b, hood(i + 1, 1), hood(i, 1), graphite, 23)
      dash.beam(a, b, 0.005, black)
    }
    for (const s of [-1, 1])
      dash.beam([-0.406 + 0.232 * s, 0.921, 0.359], [-0.406 + 0.25 * s, 0.731, 0.357], 0.005, graphite, 23)
  }
  dash.box([0.041, 0.786, 0.403], 0.3, 0.198, 0.053, black)
  dash.box([0.041, 0.892, 0.391], 0.314, 0.008, 0.061, graphite, 23)
  dash.box([0.04, 0.683, 0.398], 0.304, 0.006, 0.05, trim, 3)
  for (const s of [-1, 1]) {
    const rail = (y: number, z: number, w: number): Point => [0.041 + s * w, y, z]
    dash.quad(
      rail(0.895, 0.369, 0.154),
      rail(0.849, 0.414, 0.179),
      rail(0.537, 0.381, 0.173),
      rail(0.571, 0.34, 0.151),
      graphite,
      23,
    )
    dash.quad(
      rail(0.673, 0.361, 0.151),
      rail(0.673, 0.361, 0),
      rail(0.546, 0.332, 0),
      rail(0.546, 0.332, 0.151),
      0x151a20,
      14,
    )
    dash.quad(
      rail(0.557, 0.335, 0.152),
      rail(0.557, 0.335, 0),
      rail(0.441, 0.078, 0),
      rail(0.441, 0.078, 0.12),
      graphite,
      23,
    )
    dash.beam(rail(0.558, 0.335, 0.152), rail(0.443, 0.078, 0.12), 0.005, satin, 13)
    dash.beam([-0.406 + s * 0.081, 0.766, 0.306], [-0.406 + s * 0.229, 0.82, 0.331], 0.014, black)
    dash.box([-0.406 + s * 0.212, 0.817, 0.326], 0.047, 0.032, 0.033, graphite, 23)
    for (let i = 0; i < 3; i++)
      dash.box([-0.406 + s * (0.19 + 0.011 * i), 0.817, 0.308], 0.002, 0.014, 0.004, 0xbccbd4, 3)
    if (['yarix', 'volf', 'verto'].includes(shape)) continue
    dash.box([-0.406 + s * 0.182, 0.858, 0.301], 0.042, 0.139, 0.013, satin, 13)
    dash.box([-0.406 + s * 0.182, 0.897, 0.293], 0.023, 0.003, 0.003, 0xe3f3eb)
    if (s === 1) dash.box([-0.406 + s * 0.182, 0.898, 0.293], 0.003, 0.023, 0.003, 0xe3f3eb)
  }
  if (shape === 'volf') {
    for (const x of [-0.707, 0.262, 0.675]) for (const y of [0.717, 0.813]) vent(dash, x, y, 0.363, 0.044)
  } else if (center || shape === 'gt' || shape === 'hatch') {
    for (const x of [-0.711, 0.258, 0.665]) vent(dash, x, 0.78, 0.357, 0.057)
  } else
    for (const x of [-0.721, 0.263, 0.667]) {
      const w = x === -0.721 ? 0.078 : 0.104
      dash.box([x, 0.765, 0.411], w, 0.139, 0.063, black)
      for (let i = 0; i < 7; i++)
        dash.box([x, 0.711 + i * 0.018, 0.371], w * 0.94, 0.004, 0.031, graphite, 23)
      for (const side of [-1, 1])
        dash.box([x + w * 0.51 * side, 0.765, 0.369], 0.005, 0.139, 0.009, satin, 13)
      dash.box([x, 0.763, 0.35], 0.034, 0.008, 0.007, satin, 13)
    }
  dash.box([0.465, 0.781, 0.408], 0.268, 0.076, 0.039, 0x171e26, 14)
  dash.box([0.465, 0.779, 0.387], 0.26, 0.008, 0.008, trim, 3)
  for (const s of [-1, 1]) {
    dash.beam([0.041 + s * 0.157, 0.892, 0.373], [0.041 + s * 0.151, 0.591, 0.345], 0.007, satin, 13)
    dash.box([0.041 + s * 0.143, 0.874, 0.366], 0.008, 0.012, 0.004, trim, 3)
    dash.beam([-0.405 + s * 0.16, 0.682, 0.374], [-0.405 + s * 0.102, 0.784, 0.349], 0.021, black)
  }
  for (const x of [-0.054, 0.038, 0.131]) {
    vent(dash, x, 0.602, 0.326, 0.033)
    for (let j = -7; j <= 7; j++) {
      const a = 0.284 * j
      dash.box(
        [x + 0.037 * Math.sin(a), 0.602 + 0.037 * Math.cos(a), 0.326],
        0.003,
        0.003,
        0.003,
        j < 0 ? 0x485fbc : 0xbb3a26,
        3,
      )
    }
  }
  dash.box([0.044, 0.489, 0.171], 0.107, 0.013, 0.173, black)
  dash.beam([0.023, 0.471, 0.172], [0.023, 0.556, 0.191], 0.013, satin, 13)
  dash.box([0.023, 0.559, 0.19], 0.046, 0.052, 0.066, graphite, 23)
  dash.box([0.023, 0.586, 0.19], 0.037, 0.005, 0.049, satin, 13)
  for (let j = 0; j < 4; j++)
    dash.box([0.08, 0.506, 0.168 + j * 0.017], 0.014, 0.004, 0.006, j === 3 ? trim : 0x647285, 3)
  dash.box([0.455, 0.642, 0.405], 0.422, 0.163, 0.021, black)
  dash.box([0.455, 0.64, 0.391], 0.413, 0.152, 0.012, graphite, 23)
  dash.box([0.456, 0.699, 0.382], 0.084, 0.012, 0.016, satin, 13)
  dash.beam([0.209, 0.729, 0.383], [0.628, 0.729, 0.383], 0.002, 0x8c9dae)
  dash.box([0.04, 0.899, 0.374], 0.041, 0.017, 0.009, 0x862017)
  for (const s of [-1, 1])
    dash.beam([0.04, 0.906, 0.367], [0.04 + s * 0.009, 0.894, 0.367], 0.0015, 0xef6153, 3)
  dash.beam([0.031, 0.894, 0.367], [0.049, 0.894, 0.367], 0.0015, 0xef6153, 3)
  for (let j = 0; j < 14; j++) dash.box([0.315 + j * 0.022, 0.843, 0.621], 0.012, 0.006, 0.043, black)
  for (let i = 0; i < 6; i++) {
    dash.box([-0.064 + i * 0.042, 0.659, 0.353], 0.038, 0.018, 0.015, black)
    dash.box([-0.064 + i * 0.042, 0.659, 0.345], 0.011, 0.002, 0.001, 0x98c4e0, 3)
  }
  for (let i = 0; i < dash.pos.length; i += 3) dash.pos[i + 1] += raised
  const n = inside.pos.length / 3
  inside.pos.push(...dash.pos)
  inside.norm.push(...dash.norm)
  inside.col.push(...dash.col)
  inside.uv.push(...dash.uv)
  for (const ix of dash.idx) inside.idx.push(n + ix)
  inside.box([0, 0.41, 0.12], 0.244, 0.393, 0.826, black)
  rim(wheelIn, trim, ['gt', 'coupe', 'sport', 'fastback'].includes(shape))
  hub(wheelIn)
  return { inside, wheelIn, raised }
}
