import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { Batch, type Point } from './geometry'
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData'
import { settings } from '../settings'
import { vehicleGrade } from '../graphicsProfile'
import { heroWheelFace, fixedHeroBrake, plusCasting, ionCasting, oriaCasting, soraCasting, kaddyCasting, velisCasting, vertoCasting } from './wheelHero'
import { rimSpokes, aftermarketFace, aftermarketRim, rimEdge, brakeRadius } from './rimDesign'
import { models, wheelRadius, type Build } from '../../shared/catalog'
import { wheelSites } from '../../shared/physics'
import type { VehiclePose } from './vehiclePose'
import type { Car } from '../../shared/physics'

const tau = Math.PI * 2
const rubber = 0x111520,
  bore = 0x090c12,
  gunmetal = 0x48515f
const v = (x: number, r: number, a: number): Point => [x, Math.sin(a) * r, Math.cos(a) * r]
type Section = [number, number]
function profile(
  m: Batch,
  path: Section[],
  color: number,
  mode: number,
  n = 56,
  smooth = true,
  outward = false,
) {
  const normal = (j: number, angle: number) => {
    const [x, r] = path[Math.min(path.length - 1, j + 1)],
      [x0, r0] = path[Math.max(0, j - 1)]
    const length = Math.hypot(x - x0, r - r0) || 1
    // The revolution's correct outward direction is the face winding
    // (x0 -> x at angle a, then positive angle). Preserve the legacy
    // low-buffer normal path but correct close rubber/lip lighting.
    const sign = outward ? -1 : 1
    return v((sign * (r - r0)) / length, (sign * (x0 - x)) / length, angle)
  }
  for (let j = 0; j < path.length - 1; j++) {
    const [x, r] = path[j],
      [u, h] = path[j + 1]
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n
      m.quad(v(x, r, a), v(u, h, a), v(u, h, b), v(x, r, b), color, mode)
      if (smooth)
        m.norm.splice(
          m.norm.length - 12,
          12,
          ...normal(j, a),
          ...normal(j + 1, a),
          ...normal(j + 1, b),
          ...normal(j, b),
        )
    }
  }
}
function spoke(
  m: Batch,
  at: number,
  to: number,
  r: number,
  h: number,
  x0: number,
  x1: number,
  w0: number,
  w1: number,
  color: number,
) {
  const points = (d: number, inset: number) =>
    [
      v(x0 + d, r, at - (w0 - inset) / r),
      v(x0 + d, r, at + (w0 - inset) / r),
      v(x1 + d, h, to + (w1 - inset) / h),
      v(x1 + d, h, to - (w1 - inset) / h),
    ] as [Point, Point, Point, Point]
  const face = points(0.004, 0.0035),
    edge = points(0, 0),
    rear = points(-0.025, 0)
  m.quad(...face, color, 16)
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4
    m.quad(face[i], edge[i], edge[j], face[j], color, 16)
    m.quad(edge[i], rear[i], rear[j], edge[j], gunmetal, 13)
  }
}
function bolt(m: Batch, x: number, r: number, angle: number) {
  const point = (i: number, d: number, rad: number): Point => [
    x + d,
    r * Math.sin(angle) + rad * Math.sin((tau * i) / 6),
    r * Math.cos(angle) + rad * Math.cos((tau * i) / 6),
  ]
  for (let i = 0; i < 6; i++) {
    m.quad(
      point(i, -0.011, 0.012),
      point(i + 1, -0.011, 0.012),
      point(i + 1, 0.003, 0.008),
      point(i, 0.003, 0.008),
      bore,
    )
    m.quad(
      point(i, 0.003, 0.008),
      point(i + 1, 0.003, 0.008),
      point(i + 1, 0.004, 0.005),
      point(i, 0.004, 0.005),
      0xadb6c3,
      16,
    )
    m.quad(
      point(i, 0.004, 0.005),
      point(i + 1, 0.004, 0.005),
      point(i + 1, 0.004, 0.0003),
      point(i, 0.004, 0.0003),
      gunmetal,
    )
  }
}
// A domed wheel centre pierced by tapered windows. Edge returns and the
// undercut follow the outer lip so the vents remain open at every rim size.
function wheelCover(m: Batch, count: number, lip: number, edge: number, paint: number) {
  const shoulder = edge - 0.04
  profile(
    m,
    [
      [lip + 0.003, edge - 0.008],
      [lip + 0.009, edge - 0.023],
      [lip + 0.009, shoulder],
    ],
    paint,
    16,
  )
  profile(
    m,
    [
      [lip + 0.013, 0.059],
      [lip + 0.019, 0.081],
      [lip + 0.02, 0.105],
    ],
    paint,
    16,
  )
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count
    const side = (t: number, sign: number, depth: number): Point => {
      const radius = 0.105 + (shoulder - 0.105) * t
      const cut = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2))
      const angle = a + sign * (Math.PI / count - 0.103 * cut)
      return v(lip + 0.02 - 0.011 * t * t - depth, radius, angle)
    }
    for (let j = 0; j < 9; j++) {
      const t = 0.5 - 0.5 * Math.cos((j * Math.PI) / 9),
        u = 0.5 - 0.5 * Math.cos(((j + 1) * Math.PI) / 9)
      m.quad(side(t, 1, 0), side(t, -1, 0), side(u, -1, 0), side(u, 1, 0), paint, 16)
      for (const sign of [-1, 1])
        m.quad(side(t, sign, 0), side(u, sign, 0), side(u, sign, 0.013), side(t, sign, 0.013), gunmetal, 13)
    }
  }
}
export function tireWidth(b: Build) {
  const shape = models[b.id].shape
  const stockWidth = {
    yarix: 0.093,
    volf: 0.104,
    verto: 0.107,
    kaddy: 0.109,
    hatch: 0.111,
    sedan: 0.119,
    fastback: 0.129,
    coupe: 0.122,
    suv: 0.128,
    gt: 0.128,
    sport: 0.121,
  }[shape]
  return stockWidth + b.mods.tires * 0.003 + (b.body ? 0.011 : 0)
}

// High/Ultra-only casing relief. The existing radius, wheel width, bead and
// steering/flat pivots remain authoritative; all grooves are recessed into
// the 340 mm normalized casing. One continuous grid, not overlay blocks or
// additional meshes/materials. Three longitudinal channels carry staggered
// lateral cuts, and shoulder cuts run out into the contact patch.
function tread(m: Batch, t: number) {
  const bands = [
    [-1, 0],
    [-0.86, 0],
    [-0.61, 0],
    [-0.54, 0.004],
    [-0.46, 0.004],
    [-0.39, 0],
    [-0.09, 0],
    [-0.045, 0.005],
    [0.045, 0.005],
    [0.09, 0],
    [0.39, 0],
    [0.46, 0.004],
    [0.54, 0.004],
    [0.61, 0],
    [0.86, 0],
    [1, 0],
  ]
  const half = t - 0.04,
    n = 72
  const point = (j: number, i: number): Point => {
    const [u, channel] = bands[j],
      shoulder = Math.abs(u)
    const phase = ((i % 3) + 3) % 3
    // Keep the two outer rings exactly coincident with the revolution rings.
    const inset = Math.min(1, (1 - shoulder) * 5)
    const stagger = (phase === 1 ? 0.63 : phase === 2 ? 0.26 : 0) * inset
    const sweep = Math.sin(u * Math.PI) * 0.58 * inset
    const angle = ((i + stagger + sweep) * tau) / n
    const siping = phase === 2 ? 0.0032 * inset * (channel > 0 ? 0.17 : 1) : 0
    return v(u * half, 0.34 - channel - siping, angle)
  }
  for (let j = 0; j < bands.length - 1; j++)
    for (let i = 0; i < n; i++) {
      // Follow the casing winding. The actual recess walls carry their own
      // normal, so the groove still reads when the shader pattern is filtered.
      m.quad(point(j, i), point(j + 1, i), point(j + 1, i + 1), point(j, i + 1), rubber, 19)
    }
}

// Surface-following molded lettering: no floating planes and no noisy white
// stripes. Real tires carry embossed load/size marks on the outer sidewall.
// The fictional factory sidewall mark is rendered into the wheel batch.
const glyphs: Record<string, string[]> = {
  L: ['100', '100', '100', '100', '111'],
  I: ['111', '010', '010', '010', '111'],
  O: ['111', '101', '101', '101', '111'],
  R: ['110', '101', '110', '101', '101'],
  A: ['010', '101', '111', '101', '101'],
  S: ['111', '100', '111', '001', '111'],
  T: ['111', '010', '010', '010', '010'],
  1: ['010', '110', '010', '010', '111'],
  5: ['111', '100', '111', '001', '111'],
  6: ['111', '100', '111', '101', '111'],
  7: ['111', '001', '010', '010', '010'],
  8: ['111', '101', '111', '101', '111'],
  9: ['111', '101', '111', '001', '111'],
}
function sidewall(m: Batch, t: number, edge: number, b: Build) {
  const skin = (r: number) => t + 0.018 - 0.004 * Math.max(0, (r - 0.263) / 0.035)
  const mark = 0x202329
  // Two narrow molded parting lines. Keep color near rubber, never chrome.
  for (const radius of [0.281, 0.305]) {
    const x = radius > 0.298 ? t + 0.014 - (0.012 * (radius - 0.298)) / 0.02 : skin(radius)
    profile(
      m,
      [
        [x + 0.00025, radius - 0.00095],
        [x + 0.00105, radius],
        [x + 0.00025, radius + 0.00095],
      ],
      mark,
      0,
      72,
      true,
      true,
    )
  }
  const letters = (word: string, centre: number, size: number) => {
    const angular = size / 0.286,
      start = centre - ((word.length * 4 - 1) * angular) / 2
    for (let g = 0; g < word.length; g++) {
      const grid = glyphs[word[g]]
      if (!grid) continue
      for (let row = 0; row < 5; row++)
        for (let col = 0; col < 3; col++)
          if (grid[row][col] === '1') {
            const r = 0.29 - row * size,
              a = start + (g * 4 + col) * angular
            const rr = r - size * 0.87,
              aa = a + angular * 0.87
            m.quad(
              v(skin(r) + 0.001, r, a),
              v(skin(rr) + 0.001, rr, a),
              v(skin(rr) + 0.001, rr, aa),
              v(skin(r) + 0.001, r, aa),
              mark,
              0,
            )
          }
    }
  }
  const shape = models[b.id].shape
  const rim =
    shape === 'yarix' ? '15' : shape === 'volf' || shape === 'verto' || shape === 'kaddy' ? '16' : edge < 0.242 ? '17' : '18'
  letters('LIORA', 0, 0.0027)
  letters('ST ' + rim, Math.PI, 0.0023)
}

// Close-only directional machining slots on the brake disc. The casting
// stays on its knuckle; the dark grooves and machined edges turn with the hub.
function rotorFace(m: Batch, disc: number) {
  const n = 24,
    inner = 0.111
  const outer = disc - 0.009,
    dark = 0x35383a
  for (let i = 0; i < n; i++) {
    const a = (i * tau) / n
    const point = (r: number, theta: number, x: number) => v(x, r, a + theta)
    const width = 0.014,
      begin = inner
    const p = point(begin, 0, 0.0743),
      q = point(begin, width, 0.0743)
    const u = point(outer, width + 0.12, 0.0743),
      w = point(outer, 0.12, 0.0743)
    m.quad(p, q, u, w, dark, 0)
    m.quad(q, point(begin, width + 0.009, 0.0743), point(outer, width + 0.129, 0.0743), u, 0x6d747a, 16)
  }
}
function rolling(b: Build, close = false) {
  const shape = models[b.id].shape
  const city = wheelRadius(shape) < 0.34
  const custom = aftermarketRim(b.rims)
  const m = new Batch(),
    factory = city ? 0xb1b9c4 : shape === 'sport' ? 0x252a2e : shape === 'coupe' ? 0x171b20 : shape === 'sedan' ? 0x353941 : 0x4a5463,
    paint = custom?.paint ?? [factory, shape === 'gt' ? 0xdba65f : 0xe29d39, 0x252a33][b.rims] ?? 0xb1b9c4
  const ring = (path: Section[], color: number, mode: number, n = 56, smooth = true) =>
    profile(m, path, color, mode, n, smooth, close)
  const t = tireWidth(b)
  const lip = t + 0.021
  const edge = rimEdge(b)
  // A single revolved casing, including its shoulder, bead seat, lip and inner barrel.
  const casing: Section[] = [
    [-t, 0.215],
    [-t - 0.01, 0.29],
    [-t - 0.002, 0.318],
    [-t + 0.012, 0.335],
    [-t + 0.04, 0.34],
    [t - 0.04, 0.34],
    [t - 0.012, 0.335],
    [t + 0.002, 0.318],
    [t + 0.014, 0.298],
    [t + 0.018, 0.263],
    [t + 0.018, edge - 0.006],
  ]
  if (close) {
    ring(casing.slice(0, 5), rubber, 19, 72)
    tread(m, t)
    ring(casing.slice(5), rubber, 19, 72)
    sidewall(m, t, edge, b)
  } else ring(casing, rubber, 19, 56)
  if (!close)
    ring(
      [
        [t + 0.014, 0.305],
        [t + 0.016, 0.299],
        [t + 0.018, 0.295],
      ],
      0x252a31,
      0,
    )
  ring(
    [
      [lip - 0.006, edge + 0.009],
      [lip, edge + 0.008],
      [lip + 0.007, edge],
      [lip + 0.003, edge - 0.007],
      [lip - 0.012, edge - 0.009],
    ],
    paint,
    16,
  )
  ring(
    [
      [lip - 0.012, edge - 0.009],
      [-0.105, edge - 0.009],
      [-0.105, 0.012],
    ],
    bore,
    0,
    44,
    false,
  )
  // Rotor turns with the axle. Calliper stays on the steering knuckle.
  const cover = b.rims === 0 && shape === 'yarix'
  const disc = brakeRadius(b) - .001
  ring(
    [
      [0.056, disc - 0.003],
      [0.065, disc],
      [0.074, disc - 0.004],
      [0.074, 0.079],
    ],
    close && cover ? 0x373b40 : 0x757c84,
    close && cover ? 0 : 18,
    52,
    false,
  )
  ring(
    [
      [0.075, 0.086],
      [0.086, 0.077],
      [0.087, 0],
    ],
    gunmetal,
    13,
    30,
  )
  const count = rimSpokes(shape, b.rims)
  if (close && !cover) rotorFace(m, disc)
  const hub = custom ? lip + .002 - Math.min(custom.lip === 'step' ? .045 : .034, Math.max(.008, lip - .108)) : cover ? lip + 0.008 : city ? 0.107 : 0.097
  ring(
    [
      [lip + 0.001, edge + 0.007],
      [lip + 0.006, edge + 0.003],
      [lip + 0.008, edge],
    ],
    custom?.machined ?? (b.rims === 1 ? 0xffc472 : 0xb9c4d2),
    16,
    64,
  )
  ring(
    [
      [0.072, 0.094],
      [0.078, 0.091],
      [0.079, 0.074],
      [hub, 0.059],
    ],
    gunmetal,
    13,
    40,
  )
  for (let j = 0; j < 24; j++) {
    const a = (tau * j) / 24
    m.beam(v(0.08, 0.078, a), v(0.08, 0.084, a), 0.0028, 0xa8adb8, 16)
  }
  const cast = b.rims === 0 && (shape === 'volf' ? plusCasting : shape === 'verto' ? vertoCasting : shape === 'kaddy' ? kaddyCasting : null)
  const sportCast = shape === 'coupe' ? soraCasting : shape === 'gt' ? velisCasting : shape === 'sport' ? ionCasting :
    shape === 'sedan' ? oriaCasting : null
  if (close) heroWheelFace(m, b, lip, edge, hub, paint)
  else if (!custom && sportCast) sportCast(m, lip, edge, hub, paint, false, b.rims)
  else if (cast) cast(m, lip, edge, hub, paint, false)
  else if (cover) wheelCover(m, count, lip, edge, paint)
  else if (custom) aftermarketFace(m,b,lip,edge,'road')
  for (let j = 0; !close && !cover && !custom && !cast && !sportCast && j < count; j++) {
    const a = (tau * j) / count
    if (b.rims === 0) {
      spoke(m, a, a + 0.039, 0.036, 0.123, hub, lip - 0.014, 0.018, 0.022, paint)
      for (const side of [-1, 1])
        spoke(
          m,
          a + side * 0.065,
          a + side * 0.236,
          0.113,
          edge - 0.006,
          lip - 0.014,
          lip - 0.004,
          0.013,
          0.01,
          paint,
        )
    } else if (b.rims === 1) {
      for (const side of [-1, 1])
        spoke(m, a, a + side * 0.224, 0.045, edge - 0.009, hub, lip - 0.014, 0.009, 0.01, paint)
    } else if (shape === 'fastback' || shape === 'suv') {
      const block = shape === 'suv'
      spoke(m, a, a, 0.049, edge - 0.009, hub, lip - 0.004, 0.018, block ? 0.044 : 0.035, paint)
      for (const s of [-1, 1]) {
        spoke(
          m,
          a + s * 0.139,
          a + s * 0.144,
          0.082,
          edge - 0.01,
          hub + 0.004,
          lip + 0.002,
          0.008,
          block ? 0.012 : 0.007,
          block ? 0x88949f : 0xc9cdd3,
        )
      }
    } else {
      const rake = shape === 'sport' ? 0.218 : 0.057
      const split = shape === 'hatch' ? 0.129 : 0.176
      const end = 0.014
      spoke(m, a, a + rake * 0.54, 0.044, 0.127, hub, lip - 0.021, 0.023, 0.031, paint)
      for (const s of [-1, 1]) {
        const a0 = a + rake * 0.45 + s * 0.129,
          a1 = a + rake + s * split
        spoke(m, a0, a1, 0.102, edge - 0.005, lip - 0.026, lip - 0.003, 0.016, end, paint)
        spoke(
          m,
          a0 + s * 0.067,
          a1 + s * 0.035,
          0.109,
          edge - 0.009,
          lip - 0.023,
          lip + 0.001,
          0.0045,
          0.005,
          0x97a4b6,
        )
      }
    }
  }
  if (!close || !cover) ring(
    [
      [0.087, 0.066],
      [hub + 0.005, 0.063],
      [hub + 0.009, 0.057],
      [hub + 0.009, 0.029],
    ],
    paint,
    16,
    32,
    false,
  )
  if (!close || !cover) ring(
    [
      [hub + 0.01, 0.03],
      [hub + 0.014, 0.027],
      [hub + 0.015, 0],
    ],
    bore,
    13,
    26,
  )
  const studs = shape === 'yarix' || shape === 'hatch' ? 4 : 5
  for (let i = 0; i < studs; i++) bolt(m, hub + 0.012, 0.045, (i * tau) / studs)
  // Tyre valve sits behind the lip, between the first two spokes.
  const valve = Math.PI / count
  m.beam(v(lip - 0.025, edge - 0.005, valve), v(lip + 0.002, edge - 0.019, valve), 0.005, bore)
  m.beam(v(lip, edge - 0.018, valve), v(lip + 0.006, edge - 0.021, valve), 0.005, 0xafbac8, 16)
  if (shape === 'sedan') {
    const oval = (i: number, r: number): Point => {
      const a = i * tau / 18
      return [hub + 0.016, Math.sin(a) * r * 0.74, Math.cos(a) * r]
    }
    for (let i = 0; i < 18; i++)
      m.quad(oval(i, 0.021), oval(i + 1, 0.021), oval(i + 1, 0.015), oval(i, 0.015), 0xe5e7ea, 16)
  } else if (shape === 'sport') {
    const x = hub + 0.016
    for (let i = 0; i < 4; i++) {
      const a = i * tau / 4, u = a + tau / 4
      m.quad(v(x, 0.021, a), v(x + 0.001, 0.021, u), v(x, 0.013, u), v(x, 0.013, a), 0xe3e4e0, 16)
    }
  } else if (shape === 'gt') {
    const x = hub + 0.016
    for (const s of [-1, 1]) {
      m.quad([x, -0.012, 0], [x, -0.005, 0], [x, 0.011, s * 0.014], [x, 0.011, s * 0.02], 0xffebcb, 16)
    }
  } else if (shape === 'coupe') {
    // Keep the three-bar centre cap on all thirteen wheel designs.
    for (const s of [-1, 0, 1]) {
      const x = hub + 0.016, z = s * 0.011
      m.quad([x, -0.011, z - 0.008], [x, -0.011, z - 0.002], [x, 0.011, z + 0.008], [x, 0.011, z + 0.002],
        s === 1 ? 0x50cfc4 : 0xdbe2ec, 16)
    }
  } else if (!cast && (!close || !cover)) for (let s = -1; s <= 1; s++)
    m.beam([hub + 0.017, -0.009, 0.008 * s], [hub + 0.017, 0.009, 0.008 * s + 0.005], 0.0027, 0xdbe2ec, 16)
  return m
}
function caliper(b: Build) {
  const m = new Batch(),
    r = brakeRadius(b)
  const color =
    b.mods.brakes === 3
      ? 0xff9b17
      : b.mods.brakes
        ? 0xff2518
        : wheelRadius(models[b.id].shape) < 0.34
          ? 0x59636d
          : 0xdf2819
  for (let i = -5; i < 5; i++) {
    const a = Math.PI + i * 0.074,
      t = a + 0.074
    const ring = (h: number, x: number) => [v(x, h, a), v(x, h, t)]
    const [p, q] = ring(r + 0.011, 0.097),
      [u, w] = ring(r - 0.042, 0.097),
      [e, f] = ring(r + 0.015, 0.062)
    m.quad(p, q, w, u, color, 17)
    m.quad(p, e, f, q, color, 17)
  }
  for (let i = 0; i < 4; i++) m.box([0.098, 0.018 - 0.011 * i, -r + 0.016], 0.006, 0.006, 0.018, 0xdecaba)
  if (aftermarketRim(b.rims)) for(let i=0;i<m.pos.length;i+=3) m.pos[i]-=.009
  return m
}
// Offline catalog previews reuse the exact high-detail garage geometry.
export function previewWheelMesh(build: Build, close = true) {
  return [rolling(build, close), close ? fixedHeroBrake(build) : caliper(build)]
}
export class WheelSet {
  private hubs: TransformNode[] = []
  private wheels: Mesh[] = []
  private caliper!: Mesh
  private low?: [VertexData, VertexData]
  private close = false
  private readonly configuration: Build
  private readonly wheelScene: Scene
  constructor(scene: Scene, root: TransformNode, b: Build, mat: Material, width: number, length: number) {
    this.configuration = structuredClone(b)
    this.wheelScene = scene
    for (const [x, z] of wheelSites) {
      const hub = new TransformNode('wheel carrier', scene)
      hub.parent = root
      const r = wheelRadius(models[b.id].shape)
      hub.position.set(x * width, r, z * length)
      hub.scaling.set(Math.sign(x) * width, r / 0.34, r / 0.34)
      const wheel = this.wheels[0]?.clone('rim', hub, true) ?? rolling(b).mesh('rim', scene, mat)
      wheel.parent = hub
      const brake = this.hubs.length
        ? this.hubs[0]
            .getChildMeshes()
            .find((m) => m.name === 'brake')!
            .clone('brake', hub, true)!
        : caliper(b).mesh('brake', scene, mat)
      if (!this.hubs.length) this.caliper = brake as Mesh
      brake.parent = hub
      this.hubs.push(hub)
      this.wheels.push(wheel)
    }
  }
  private geometry(near: boolean) {
    if (near === this.close) return
    const rim = this.wheels[0]
    if (near) {
      this.low = [
        VertexData.ExtractFromMesh(rim, true, true),
        VertexData.ExtractFromMesh(this.caliper, true, true),
      ]
      const replace = (m: Mesh, b: Batch) => {
        const d = new VertexData()
        d.positions = new Float32Array(b.pos)
        d.normals = new Float32Array(b.norm)
        d.uvs = new Float32Array(b.uv)
        d.colors = new Float32Array(b.col)
        d.indices = new Uint16Array(b.idx)
        d.applyToMesh(m)
      }
      replace(rim, rolling(this.configuration, true))
      replace(this.caliper, fixedHeroBrake(this.configuration))
    } else {
      this.low![0].applyToMesh(rim)
      this.low![1].applyToMesh(this.caliper)
      this.low = undefined
    }
    this.close = near
  }
  update(c: Car, visible: boolean, quality = vehicleGrade(settings), pose: VehiclePose = c) {
    // Race distance is always zero for the hero; use the *rendering camera*,
    // so a free photo camera far away does not render close wheel tessellation.
    const eye = this.wheelScene.activeCamera?.globalPosition
    const d2 = eye ? (eye.x - c.x) ** 2 + (eye.y - c.y) ** 2 + (eye.z - c.z) ** 2 : Infinity
    this.geometry(visible && quality >= 2 && d2 < (this.close ? 19 : 14) ** 2)
    for (let i = 0; i < 4; i++) {
      const hub = this.hubs[i]
      hub.setEnabled(visible)
      if (!visible) continue
      const radius = wheelRadius(c.spec.shape)
      hub.position.y = radius + pose.wheels[i]
      hub.scaling.y = (radius - (c.flats & (1 << i) ? 0.073 : 0)) / 0.34
      hub.rotation.y = pose.tires[i].steer
      this.wheels[i].rotation.x = pose.tires[i].rotation
    }
  }
}
