import { highRoof, type Model } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import { clamp, mix } from '../../shared/roads'
import { Batch, type Point } from './geometry'
const black = 0x070a0e,
  graphite = 0x181e26,
  satin = 0x677281

// A seam follows the outer radius of each control and its mounting bezel.
export function dial(m: Batch, x: number, y: number, z: number, r: number, trim: number) {
  const point = (j: number, w: number, d: number): Point => [
    x + Math.cos((j * Math.PI) / 16) * w,
    y + Math.sin((j * Math.PI) / 16) * w,
    z + d,
  ]
  for (let j = 0; j < 32; j++) {
    for (const [rad, h, r2, h2, c, k] of [
      [r * 1.045, 0.022, r * 1.045, 0.004, black, 0],
      [r * 1.045, 0.004, r * 0.96, -0.001, satin, 13],
      [r * 0.96, -0.001, r * 0.822, 0.003, black, 0],
      [r * 0.816, 0.003, r * 0.793, -0.019, j % 2 === 0 ? 0x516274 : graphite, 13],
      [r * 0.793, -0.019, r * 0.709, -0.022, satin, 13],
      [r * 0.709, -0.022, 0, -0.024, graphite, 23],
    ])
      m.quad(point(j, rad, h), point(j + 1, rad, h), point(j + 1, r2, h2), point(j, r2, h2), c, k)
  }
  m.beam(point(7, r * 0.59, -0.025), point(7, r * 0.78, -0.025), 0.0019, trim, 3)
  m.box([x, y - 0.006, z - 0.026], r * 0.44, 0.0016, 0.001, 0x96a1ad)
}

export function shift(m: Batch, shape: Model['shape'], trim: number) {
  const auto = ['suv', 'sport', 'sedan', 'gt'].includes(shape)
  const rise = shape === 'verto' ? 0.049 : shape === 'volf' ? 0.019 : shape === 'yarix' ? 0.009 : 0
  const x = auto ? 0.027 : 0.034
  const point = (i: number, y: number, w: number, z: number, depth: number, fold: number): Point => {
    const a = (i * Math.PI) / 12
    const f = (q: number) => Math.sign(q) * Math.abs(q) ** 0.71 * (1 + fold * Math.sin(6 * a))
    return [x + f(Math.cos(a)) * w, y, z + depth * f(Math.sin(a))]
  }
  const y = 0.488 + rise
  const levels = [
    [0.417, 0.086, 0.172, 0.102, 0, graphite, 23],
    [y, 0.081, 0.17, 0.092, 0, satin, 13],
    [y + 0.007, 0.074, 0.17, 0.086, 0, black, 0],
    [y + 0.008, 0.069, 0.17, 0.082, 0, graphite, 23],
    [y + 0.029, 0.053, 0.176, 0.064, 0.078, graphite, 23],
    [y + 0.045, 0.041, 0.169, 0.052, 0.109, graphite, 23],
    [y + 0.068, 0.016, 0.17, 0.016, 0, satin, 13],
    [y + 0.084, 0.016, 0.171, 0.018, 0, black, 0],
    [y + 0.091, 0.031, 0.17, auto ? 0.057 : 0.032, 0, graphite, 23],
    [y + 0.127, 0.037, 0.165, auto ? 0.067 : 0.039, 0, satin, 13],
    [y + 0.14, 0.031, 0.164, auto ? 0.058 : 0.031, 0, black, 0],
    [y + 0.144, 0.026, 0.164, auto ? 0.047 : 0.026, 0, 0x182333, 13],
    [y + 0.148, 0, 0.164, 0, 0, black, 0],
  ]
  for (let i = 0; i < 24; i++) {
    const section = (j: number, k: number) => {
      const [h, w, z, d, f] = levels[k]
      return point(j, h, w, z, d, f)
    }
    for (let j = 1; j < levels.length; j++)
      m.quad(
        section(i, j - 1),
        section(i + 1, j - 1),
        section(i + 1, j),
        section(i, j),
        levels[j - 1][5],
        levels[j - 1][6],
      )
  }
  if (auto) {
    for (let j = 0; j < 4; j++)
      m.box([0.078, 0.506, 0.168 + j * 0.017], 0.014, 0.004, 0.006, j === 3 ? trim : 0x647285, 3)
    m.box([x, y + 0.148, 0.161], 0.006, 0.002, 0.043, trim, 3)
  } else {
    m.box([x, y + 0.149, 0.164], 0.038, 0.001, 0.0016, 0xc6d5dc, 3)
    for (let i = -1; i <= 1; i++) m.box([x + i * 0.014, y + 0.149, 0.164], 0.0016, 0.001, 0.025, 0xc6d5dc, 3)
  }
  for (let i = 0; i < 3; i++) {
    m.box([-0.075, 0.48, 0.127 + i * 0.044], 0.042, 0.014, 0.033, black)
    m.box([-0.075, 0.488, 0.127 + i * 0.044], 0.014, 0.003, 0.002, i === 1 ? trim : 0x7b8c96, 3)
  }
}

// The horn pad, spoke roots and switch pods follow the steering wheel.
// The column shrouds and stalks stay attached to the dash.
export function commuterHub(m: Batch, shape: Model['shape'], trim: number) {
  const simple = shape === 'yarix',
    van = shape === 'verto'
  const width = simple ? 0.093 : van ? 0.089 : 0.081
  const radial = (i: number, r: number, h: number): Point => {
    const a = (i * Math.PI) / 24
    const curve = (f: number) => Math.sign(f) * Math.abs(f) ** (simple ? 0.63 : van ? 0.791 : 0.97)
    return [width * r * curve(Math.cos(a)), 0.0705 * r * curve(Math.sin(a)) - 0.011, h]
  }
  const skin = simple ? 0x313946 : van ? 0x383532 : 0x202430
  const shell = [
    [1, 0.022, black, 0],
    [1, -0.022, skin, 23],
    [0.92, -0.033, simple ? skin : satin, simple ? 23 : 13],
    [0.884, -0.036, black, 0],
    [0.856, -0.038, skin, 23],
    [0.77, -0.042, skin, 23],
    [0.47, -0.046, skin, 23],
    [0, -0.047, skin, 23],
  ]
  for (let i = 0; i < 48; i++)
    for (let j = 1; j < shell.length; j++) {
      const [r, z, c, k] = shell[j - 1],
        [t, u] = shell[j]
      m.quad(radial(i, r, z), radial(i + 1, r, z), radial(i + 1, t, u), radial(i, t, u), c, k)
    }
  for (const side of [-1, 1]) {
    const at = (x: number, y: number, z: number): Point => [side * x, y, z]
    const upper = at(0.154, van ? 0.046 : 0.028, -0.005)
    m.quad(at(0.046, 0.027, -0.029), upper, at(0.159, -0.033, -0.009), at(0.056, -0.049, -0.026), skin, 23)
    m.beam(at(0.072, 0.022, -0.027), upper, 0.006, van ? satin : skin, van ? 13 : 23)
    m.beam(at(0.056, -0.052, -0.026), at(0.161, -0.035, -0.01), 0.006, skin, 23)
    const root = simple ? 0.04 : van ? 0.014 : 0.084
    m.quad(
      at(0.026, -0.052, -0.027),
      at(0.069, -0.046, -0.028),
      at(root + 0.026, -0.148 + root * 0.19, -0.008),
      at(root - 0.016, -0.162 + root * 0.17, -0.007),
      skin,
      23,
    )
    if (!simple) {
      m.beam(at(0.056, -0.054, -0.031), at(root + 0.016, -0.147 + root * 0.18, -0.012), 0.006, satin, 13)
      for (let j = -1; j <= 1; j++) {
        m.box(at(0.117, 0.014 * j - 0.004, -0.028), 0.048, 0.012, 0.009, black)
        m.box(at(0.117, 0.014 * j - 0.004, -0.033), 0.011, 0.0014, 0.002, trim, 3)
        if (j > 0) m.box(at(0.117, 0.014 * j - 0.004, -0.033), 0.0014, 0.007, 0.002, trim, 3)
      }
    } else {
      for (let j = 0; j < 3; j++)
        m.beam(at(0.114, 0.004 - 0.009 * j, -0.021), at(0.141, 0.005 - 0.009 * j, -0.019), 0.0014, black)
    }
  }
  // Small, raised enamel badge on the horn. Use the same V motif as the wheel caps.
  for (let i = 0; i < 24; i++) {
    const f = (i: number, r: number): Point => [
      Math.cos((i * Math.PI) / 12) * r,
      -0.002 + Math.sin((i * Math.PI) / 12) * r,
      -0.048,
    ]
    m.quad(f(i, 0.023), f(i + 1, 0.023), f(i + 1, 0.02), f(i, 0.02), 0xb1bbc2, 13)
    m.quad(f(i, 0.02), f(i + 1, 0.02), f(i + 1, 0), f(i, 0), 0x0c1724)
  }
  for (const s of [-1, 1]) m.beam([s * 0.013, 0.005, -0.05], [0, -0.013, -0.05], 0.0028, 0xa2b5c8, 13)
}

export function fitCabin(inside: Batch, dash: Batch, shape: Model['shape'], raised: number, trim: number) {
  const p = profiles[shape],
    util = shape === 'suv',
    yarix = shape === 'yarix',
    wagon = shape === 'verto'
  const sport = shape === 'gt' || shape === 'sport'
  const skin = yarix ? 0x384453 : wagon ? 0x514944 : util ? 0x453533 : sport ? 0x1c2024 : 0x272e38
  const accent = util ? 0x9a6e43 : sport ? 0x773531 : yarix ? 0x4d6374 : wagon ? 0x786e61 : 0x545f71
  const roof = (u: number, t: number, h = 0): Point => [
    (p.roof_width - 0.011) * u,
    p.height - 0.058 - p.front_drop * t ** 3 - p.rear_drop * (1 - t) ** 3 + 0.045 * (1 - u * u) + h,
    mix(p.sail, p.crown, t),
  ]
  for (let i = 0; i < 16; i++) {
    const a = i / 8 - 1,
      b = (i + 1) / 8 - 1
    for (let j = 0; j < 8; j++) {
      const t = j / 8,
        v = (j + 1) / 8
      inside.quad(roof(a, t), roof(b, t), roof(b, v), roof(a, v), graphite, 23)
    }
    inside.quad(roof(a, 1), roof(b, 1), roof(b, 1, 0.022), roof(a, 1, 0.022), black)
    inside.beam(roof(a, 1), roof(b, 1), 0.005, black)
    if (Math.abs(a + 0.0625) > 0.21 && Math.abs(a + 0.0625) < 0.89) {
      inside.quad(
        roof(a, 0.81, -0.01),
        roof(b, 0.81, -0.01),
        roof(b, 0.95, -0.01),
        roof(a, 0.95, -0.01),
        skin,
        23,
      )
      inside.beam(roof(a, 0.81, -0.009), roof(b, 0.81, -0.009), 0.004, black)
    }
  }
  // Inner skins close the gap between seat trim, beltline and screen. Hide
  // the reverse face of wet exterior paint from the driver's seat.
  for (const s of [-1, 1]) {
    const rail = (z: number, h: number, w: number): Point => {
      const top = p.belt + p.kick * clamp((p.screen - z) / (p.screen - p.back))
      return [s * w, top + h, z]
    }
    for (let i = 0; i < 9; i++) {
      const foot = (v: number): Point => {
        const z = mix(p.screen, p.crown, v)
        return [
          s *
            (mix((highRoof(shape) ? 0.834 : 0.81) + 0.016 * Math.exp(-((z + 0.55) ** 2)), p.roof_width, v) +
              0.026 * Math.sin(v * Math.PI) -
              0.016),
          mix(p.belt, p.height - 0.036 - p.front_drop, v) + p.lift * Math.sin(v * Math.PI) - 0.012,
          z,
        ]
      }
      inside.beam(foot(i / 9), foot((i + 1) / 9), 0.019, graphite, 23)
    }
    const z0 = -1.16,
      z1 = p.screen
    inside.quad(
      rail(z0, -0.026, 0.804),
      rail(z1, -0.026, 0.804),
      rail(z1, -0.077, 0.691),
      rail(z0, -0.077, 0.691),
      skin,
      23,
    )
    inside.quad(
      rail(z0, -0.077, 0.691),
      rail(z1, -0.077, 0.691),
      rail(z1, -0.247, 0.708),
      rail(z0, -0.247, 0.708),
      skin,
      23,
    )
    inside.beam(rail(-0.67, -0.103, 0.689), rail(0.793, -0.103, 0.689), 0.004, satin, 13)
    inside.quad(
      rail(-0.59, -0.109, 0.691),
      rail(0.664, -0.109, 0.691),
      rail(0.617, -0.162, 0.696),
      rail(-0.51, -0.162, 0.696),
      accent,
      sport ? 14 : 23,
    )
    inside.box(rail(0.23, -0.14, 0.684), 0.018, 0.039, 0.197, black)
    inside.beam(rail(0.185, -0.145, 0.666), rail(0.319, -0.142, 0.666), 0.009, satin, 13)
    inside.beam(rail(0.04, -0.158, 0.689), [s * 0.65, 0.596, 0.122], 0.019, graphite, 23)
    inside.beam([s * 0.671, 0.595, 0.008], [s * 0.659, 0.595, 0.36], 0.023, skin, 23)
    // The small triangular sail covers the inner mounting of the mirror.
    const end = rail(p.screen - 0.032, 0.007, 0.788),
      post = rail(p.screen - 0.459, 0.005, 0.799)
    inside.quad(post, end, rail(p.screen - 0.27, 0.143, 0.776), rail(p.screen - 0.41, 0.115, 0.779), black)
    const mount = (z: number, t: number): Point => [s * (0.793 - 0.027 * t), p.belt + 0.031 + t * 0.105, z]
    for (let j = 0; j < 9; j++) {
      inside.beam(
        mount(p.screen - 0.397 + j * 0.012, 0),
        mount(p.screen - 0.385 + j * 0.012, j < 4 ? 0.76 : 0.67),
        0.0025,
        graphite,
      )
    }
    // Return the dash to the base of the pillar, with a paired demister slot.
    const side = (t: number, u: number): Point => {
      const x = 0.794 * u,
        z = mix(0.655, p.screen + 0.018, t)
      return [s * x, mix(0.852 + raised, p.belt + 0.018 + 0.03 * (1 - u * u), t), z]
    }
    for (let j = 0; j < 12; j++) {
      inside.quad(side(0, j / 12), side(1, j / 12), side(1, (j + 1) / 12), side(0, (j + 1) / 12), skin, 23)
    }
    if (p.screen > 0.82) {
      const gap = (u: number, t: number) => {
        const v = side(t, u)
        v[1] += 0.004
        return v
      }
      for (const t of [0.68, 0.754])
        inside.quad(gap(0.16, t), gap(0.83, t), gap(0.83, t + 0.041), gap(0.16, t + 0.041), black)
    }
    // A recessed side cheek, ridged push-buttons and satin edge rail.
    const taper = yarix ? 0.035 : wagon ? 0.019 : 0.001
    const face = (w: number, y: number, z: number): Point => [0.041 + s * w, y, z]
    dash.quad(
      face(0.155, 0.879, 0.367),
      face(0.192, 0.854, 0.399),
      face(0.191 - taper, 0.512, 0.305),
      face(0.152 - taper, 0.513, 0.305),
      accent,
      sport ? 14 : 23,
    )
    dash.beam(face(0.193, 0.854, 0.397), face(0.192 - taper, 0.514, 0.302), 0.0045, satin, 13)
    dash.box(face(0.121, 0.657, 0.332), 0.026, 0.017, 0.026, graphite, 23)
    for (let j = 0; j < 3; j++) dash.box(face(0.12, 0.652 + j * 0.004, 0.318), 0.015, 0.001, 0.002, trim, 3)
    dash.beam(face(0.094, 0.43, 0.075), face(0.106, 0.523, 0.32), 0.025, skin, 23)
  }
  // Join the passenger pad and glovebox into the footwell.
  dash.box([0.449, 0.633, 0.456], 0.471, 0.216, 0.119, skin, 23)
  dash.quad(
    [0.218, 0.524, 0.402],
    [0.69, 0.524, 0.402],
    [0.69, 0.342, 0.739],
    [0.226, 0.342, 0.739],
    graphite,
    23,
  )
  dash.box([0.461, 0.742, 0.373], 0.293, 0.014, 0.027, accent, 13)
  for (let j = 0; j < 16; j++) dash.box([0.323 + j * 0.018, 0.755, 0.387], 0.011, 0.0019, 0.004, satin, 13)
  dash.box([0.015, 0.423, 0.186], 0.227, 0.102, 0.235, graphite, 23)
  dash.box([-0.075, 0.476, 0.17], 0.05, 0.006, 0.15, 0x3a424f, 13)
  dash.box([0.012, 0.397, -0.049], 0.226, 0.097, 0.245, skin, 23)
  for (const side of [-1, 1]) {
    const x = 0.012 + side * 0.096
    dash.beam([x, 0.445, -0.161], [x, 0.445, 0.066], 0.0018, satin, 13)
  }
  if (yarix) {
    dash.box([-0.397, 0.767, 0.387], 0.278, 0.088, 0.068, skin, 23)
    dash.box([-0.397, 0.771, 0.348], 0.246, 0.043, 0.009, black)
    dash.box([-0.397, 0.747, 0.342], 0.253, 0.009, 0.012, satin, 13)
  }
}
