import { models, wheelRadius, type Build } from '../../shared/catalog'
import { Batch, type Point } from './geometry'

/** Aftermarket face IDs are append-only. Radii, spoke half widths and sweeps
 * are normalized to the available bead, not to one donor car's wheel. */
type Knot = readonly [radius: number, sweep: number, width: number, dish: number]
type Design = {
  count: number
  paint: number
  machined: number
  paths: readonly (readonly Knot[])[]
  lip?: 'step' | 'hardware' | 'vent'
  disc?: boolean
}
const alloys: readonly Design[] = [
  // 3: Forged 5 — one broad scalloped, tapered forging per sector.
  {
    count: 5,
    paint: 0xbac2cc,
    machined: 0xe0e6eb,
    paths: [
      [
        [0.2, 0, 0.13, 1],
        [0.39, 0.025, 0.116, 0.91],
        [0.62, 0.055, 0.065, 0.56],
        [0.83, 0.035, 0.088, 0.22],
        [0.94, 0, 0.111, 0],
      ],
    ],
  },
  // 4: Twin-6 — two separate spokes from the hub, widening the slot outward.
  {
    count: 6,
    paint: 0x71869a,
    machined: 0xc2d4e4,
    paths: [
      [
        [0.22, -0.13, 0.042, 0.88],
        [0.55, -0.18, 0.042, 0.52],
        [0.94, -0.25, 0.048, 0],
      ],
      [
        [0.22, 0.13, 0.042, 0.88],
        [0.55, 0.18, 0.042, 0.52],
        [0.94, 0.25, 0.048, 0],
      ],
    ],
  },
  // 5: Mesh 10 — alternating diagonal links crossing into the next sector.
  {
    count: 10,
    paint: 0x8f7758,
    machined: 0xe1c9a0,
    lip: 'hardware',
    paths: [
      [
        [0.23, -0.018, 0.044, 0.92],
        [0.46, 0.11, 0.027, 0.84],
        [0.63, 0.313, 0.028, 0.52],
        [0.91, 0.57, 0.034, 0],
      ],
      [
        [0.23, 0.018, 0.044, 0.92],
        [0.46, -0.11, 0.027, 0.84],
        [0.63, -0.313, 0.028, 0.52],
        [0.91, -0.57, 0.034, 0],
      ],
    ],
  },
  // 6: Aero Disc — mostly closed forged face, actual vent windows at the lip.
  { count: 12, paint: 0x333e49, machined: 0x85a1b4, disc: true, lip: 'vent', paths: [] },
  // 7: Deep Dish — inset five spokes with machined stepped barrel and fasteners.
  {
    count: 5,
    paint: 0x6c737e,
    machined: 0xe0e7ee,
    lip: 'step',
    paths: [
      [
        [0.21, 0, 0.118, 0.95],
        [0.45, 0, 0.09, 1],
        [0.7, 0, 0.075, 1],
        [0.83, 0.018, 0.11, 0.88],
      ],
    ],
  },
  // 8: Rally 8 — short, thick radial webs and a strong raised hub ring.
  {
    count: 8,
    paint: 0xd6d6d2,
    machined: 0xf1f0e6,
    paths: [
      [
        [0.22, 0, 0.071, 0.6],
        [0.44, 0, 0.072, 0.73],
        [0.75, 0, 0.071, 0.42],
        [0.94, 0.045, 0.085, 0],
      ],
    ],
  },
  // 9: Turbine — directional fan profiles, mirrored on the left by wheel rigs.
  {
    count: 10,
    paint: 0x56606d,
    machined: 0xd3dde2,
    paths: [
      [
        [0.24, -0.19, 0.055, 0.88],
        [0.41, -0.1, 0.06, 0.72],
        [0.65, 0.1, 0.075, 0.44],
        [0.94, 0.38, 0.085, 0],
      ],
    ],
  },
  // 10: Cross 4 — angular four-arm street mesh with rectangular shoulders.
  {
    count: 4,
    paint: 0x9aa0ad,
    machined: 0xcddce9,
    lip: 'hardware',
    paths: [
      [
        [0.22, 0, 0.135, 0.72],
        [0.44, 0, 0.16, 0.75],
        [0.78, 0, 0.13, 0.33],
        [0.94, 0, 0.126, 0],
      ],
      [
        [0.48, -0.23, 0.042, 0.65],
        [0.67, -0.48, 0.036, 0.45],
        [0.94, -0.62, 0.049, 0],
      ],
      [
        [0.48, 0.23, 0.042, 0.65],
        [0.67, 0.48, 0.036, 0.45],
        [0.94, 0.62, 0.049, 0],
      ],
    ],
  },
  // 11: Motorsport 12 — near-straight slim spokes and a large brake opening.
  {
    count: 12,
    paint: 0xacaeae,
    machined: 0xdde2e2,
    paths: [
      [
        [0.26, 0, 0.038, 0.89],
        [0.55, -0.025, 0.033, 0.61],
        [0.94, -0.065, 0.039, 0],
      ],
    ],
  },
  // 12: Y-Split — five sculpted stems branch into ten deeply recessed Y tips.
  {
    count: 5,
    paint: 0x637d8c,
    machined: 0xc1dbe3,
    paths: [
      [
        [0.21, 0, 0.111, 0.88],
        [0.42, 0, 0.091, 0.92],
        [0.56, 0, 0.072, 0.76],
      ],
      [
        [0.49, 0, 0.052, 0.8],
        [0.71, -0.155, 0.047, 0.51],
        [0.94, -0.29, 0.053, 0],
      ],
      [
        [0.49, 0, 0.052, 0.8],
        [0.71, 0.155, 0.047, 0.51],
        [0.94, 0.29, 0.053, 0],
      ],
    ],
  },
]
export function aftermarketRim(id: number) {
  return alloys[id - 3]
}
export function rimEdge(b: Build) {
  const shape = models[b.id].shape
  return b.compound === 1
    ? 0.266
    : b.compound === 2
      ? 0.218
      : shape === 'yarix'
        ? 0.211
        : wheelRadius(shape) < 0.34
          ? 0.222
          : shape === 'suv'
            ? 0.232
            : shape === 'sport' ? 0.261 : 0.253
}
/** Physical envelope of the visual rotor, with room for caliper bridge. */
export function brakeRadius(b: Build) {
  const stockRadius = models[b.id].shape === 'sport' ? 0.192 : 0.178
  return Math.min(stockRadius + 0.006 * b.mods.brakes, rimEdge(b) - 0.034)
}
const tau = Math.PI * 2
const v = (side: number, x: number, r: number, theta: number): Point => [
  side * x,
  Math.sin(theta) * r,
  Math.cos(theta) * r,
]
/** Bevel is a separate machined facet between the crowned face and the cast
 * sidewall. Low/traffic uses the same silhouettes and depths with fewer facets. */
export function aftermarketFace(
  m: Batch,
  b: Build,
  lip: number,
  edge: number,
  detail: 'high' | 'road' | 'proxy',
  side = 1,
) {
  const d = aftermarketRim(b.rims)
  if (!d) return
  // The outer envelope equals the original lip; the small city wheel gets a
  // shallower dish but retains real physical spoke thickness and open windows.
  const depth = Math.min(d.lip === 'step' ? 0.045 : 0.034, Math.max(0.008, lip - 0.108))
  const xAt = (dish: number) => lip + 0.002 - depth * dish
  const q = (a: Point, b: Point, c: Point, e: Point, color: number, mode: number) => {
    if (side === 1) m.quad(a, b, c, e, color, mode)
    else m.quad(a, e, c, b, color, mode)
  }
  const sectors = detail === 'high' ? 64 : detail === 'road' ? 40 : 32
  const section = (path: readonly (readonly [number, number])[], color: number, mode: number) => {
    // Outer face winding is consistent with its front-facing surface normal.
    for (let j = 1; j < path.length; j++)
      for (let i = 0; i < sectors; i++) {
        const a = (tau * i) / sectors,
          t = (tau * (i + 1)) / sectors
        const [x0, r0] = path[j - 1],
          [x, r] = path[j]
        q(v(side, x0, r0, a), v(side, x0, r0, t), v(side, x, r, t), v(side, x, r, a), color, mode)
      }
  }
  if (d.disc) {
    // Broad face covers the inner rotor; the peripheral punched slots are real openings.
    section(
      [
        [xAt(0.9), 0.055],
        [xAt(0.72), edge * 0.43],
        [xAt(0.31), edge * 0.73],
      ],
      d.paint,
      16,
    )
    section(
      [
        [xAt(0.31), edge * 0.73],
        [xAt(0.2), edge * 0.78],
      ],
      d.machined,
      16,
    )
    for (let i = 0; i < d.count; i++) {
      const a = (tau * i) / d.count
      // Each slot is bounded by a thick bridge and the adjoining machined ring.
      const slot = (r: number, s: number, x: number) => v(side, x, edge * r, a + s * 0.15 + (r - 0.78) * 0.72)
      q(
        slot(0.78, -1, xAt(0.2)),
        slot(0.78, 1, xAt(0.2)),
        slot(0.94, 1, xAt(0)),
        slot(0.94, -1, xAt(0)),
        d.paint,
        16,
      )
      for (const s of [-1, 1])
        q(
          slot(0.78, s, xAt(0.2)),
          slot(0.94, s, xAt(0)),
          slot(0.94, s, xAt(0) - 0.008),
          slot(0.78, s, xAt(0.2) - 0.008),
          0x232a32,
          0,
        )
    }
  } else {
    const crown = (a: number, k: Knot, s: number, dz: number) =>
      v(side, xAt(k[3]) + dz, edge * k[0], a + k[1] + (s * k[2]) / k[0])
    for (let i = 0; i < d.count; i++)
      for (const path of d.paths) {
        const a = (tau * i) / d.count
        const p = (k: Knot, s: number, dz: number) => crown(a, k, s, dz)
        // Side face depth is guaranteed even on the smallest tyre.
        const thick = 0.009
        for (let j = 1; j < path.length; j++) {
          const k = path[j - 1],
            n = path[j]
          if (detail === 'high') {
            q(p(k, -0.74, 0.003), p(k, 0.74, 0.003), p(n, 0.74, 0.003), p(n, -0.74, 0.003), d.paint, 16)
            q(p(k, -1, 0), p(k, -0.74, 0.003), p(n, -0.74, 0.003), p(n, -1, 0), d.machined, 16)
            q(p(k, 0.74, 0.003), p(k, 1, 0), p(n, 1, 0), p(n, 0.74, 0.003), d.machined, 16)
          } else q(p(k, -1, 0), p(k, 1, 0), p(n, 1, 0), p(n, -1, 0), d.paint, 16)
          q(p(k, -1, -thick), p(n, -1, -thick), p(n, -1, 0), p(k, -1, 0), 0x343d47, 0)
          q(p(k, 1, 0), p(n, 1, 0), p(n, 1, -thick), p(k, 1, -thick), 0x343d47, 0)
        }
      }
  }
  const inner = d.lip === 'step' ? 0.81 : 0.925
  section(
    [
      [lip + 0.001, edge - 0.004],
      [lip - 0.004, edge * 0.969],
      [xAt(d.lip === 'step' ? 0.86 : 0.05), edge * inner],
    ],
    d.machined,
    16,
  )
  if (d.lip === 'step')
    section(
      [
        [lip - 0.004, edge * 0.969],
        [lip - 0.01, edge * 0.94],
        [xAt(0.88), edge * 0.84],
      ],
      d.paint,
      16,
    )
  if (d.lip === 'hardware' && detail === 'high') {
    const r = edge * 0.965
    for (let i = 0; i < 24; i++) {
      const a = (tau * i) / 24,
        py = Math.sin(a) * r,
        pz = Math.cos(a) * r
      const bolt = (j: number, radius: number, x: number): Point => [
        side * x,
        py + radius * Math.sin((tau * j) / 6),
        pz + radius * Math.cos((tau * j) / 6),
      ]
      for (let j = 0; j < 6; j++) {
        q(
          bolt(j, 0.0037, lip - 0.003),
          bolt(j + 1, 0.0037, lip - 0.003),
          bolt(j + 1, 0.0027, lip + 0.001),
          bolt(j, 0.0027, lip + 0.001),
          0xd7dce2,
          16,
        )
      }
    }
  }
}

export function rimSpokes(shape: (typeof models)[number]['shape'], id: number) {
  const stockSpokes = {
    yarix: 8,
    volf: 6,
    verto: 5,
    kaddy: 5,
    coupe: 5,
    sedan: 8,
    hatch: 5,
    fastback: 5,
    gt: 10,
    sport: 5,
    suv: 6,
  }[shape]
  return aftermarketRim(id)?.count ?? (id === 0 ? stockSpokes : id === 1 ? 10 : shape === 'suv' ? 6 : 5)
}
