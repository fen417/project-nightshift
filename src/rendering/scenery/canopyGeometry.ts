import { random } from '../../../shared/random'
import { SurfaceBatch, type Point, packedNormals, packedPalette } from '../surfaceBatch'
import type { CanopySite } from './canopySites'

export const branchBark = 12 + 3 / 16
export const leafCluster = 9 + 1 / 8
const TAU = Math.PI * 2
const plus = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
const scale = (a: Point, k: number): Point => [a[0] * k, a[1] * k, a[2] * k]
const colors = [0x544b40, 0x5e5143, 0x655b4b, 0x494539, 0x756655]
const brown = (i: number) => colors[((i % colors.length) + colors.length) % colors.length]
/** One slanted volumetric leaf patch. Reuses the dense, trunk-free side crop
 * of each existing photographic atlas species; irregular alpha silhouette is
 * applied only to the new leafCluster material, never to legacy tree cards. */
export function canopyPatch(
  b: SurfaceBatch,
  p: Point,
  yaw: number,
  w: number,
  h: number,
  tilt: number,
  species: number,
  drop = 0,
) {
  // On conifers the outer end follows the downward slope of the branch.
  // Place the thin, open edge of the atlas crop there, away from the trunk.
  const axis: Point = [Math.cos(yaw) * w * 0.5, -drop * 0.5, Math.sin(yaw) * w * 0.5]
  const up: Point = [
    -Math.sin(yaw) * Math.sin(tilt) * h * 0.5,
    Math.cos(tilt) * h * 0.5,
    Math.cos(yaw) * Math.sin(tilt) * h * 0.5,
  ]
  const corner = (s: number, t: number) =>
    plus(p, plus(scale(axis, s), scale(up, drop ? t * (1 - s * 0.32) : t)))
  b.quad(
    corner(-1, -1),
    corner(1, -1),
    corner(1, 1),
    corner(-1, 1),
    0xffffff,
    leafCluster,
    (drop ? -0.32 : 0.32) / 4,
    0.061,
    (species + (drop ? 0.44 : 0.12)) / 4,
    0.066,
  )
}
/** Clipping-free small leaf sprays for existing planted beds. No new planter
 * volume or collisions; both High and Ultra can call the same primitive. */
export function shrubVolume(b: SurfaceBatch, s: CanopySite, quality: number) {
  const r = random(Math.floor(s.foot[0] * 17 + s.foot[2] * 31 + s.foot[1] * 13) + 103)
  const count = quality >= 3 ? 6 : 4
  for (let j = 0; j < count; j++) {
    const a = s.yaw + j * 2.399963
    const radial = s.width * (0.12 + 0.09 * r()),
      h = s.height * (0.31 + 0.19 * r())
    const p = plus(s.foot, [Math.cos(a) * radial * 0.7, h, Math.sin(a) * radial * 0.7])
    canopyPatch(b, p, a + 0.4, s.width * 0.59, s.height * 0.68, 0.34 + r() * 0.59, s.species)
    if (quality >= 3) canopyPatch(b, p, a + 1.4, s.width * 0.48, s.height * 0.65, -0.33, s.species)
  }
}
export function treeVolume(b: SurfaceBatch, s: CanopySite, quality: number) {
  if (s.height <= 2.1) {
    shrubVolume(b, s, quality)
    return
  }
  const high = quality >= 3,
    fir = s.species < 2
  const seed = Math.floor(s.foot[0] * 71 + s.foot[2] * 31 + s.height * 113)
  const r = random(seed + 41013),
    h = s.height,
    w = s.width
  const phase = s.yaw + r() * TAU
  const lean = w * 0.04 * (r() - 0.5),
    leanZ = w * 0.05 * (r() - 0.5)
  const centre = (t: number): Point => plus(s.foot, [lean * t * t, h * t, leanZ * t * t])
  const radius = Math.min(0.27, Math.max(0.052, h * (fir ? 0.015 : 0.018)))
  // Real tapered bark shaft. It fills the alpha tree card's paper trunk,
  // preserving its centre/root and extending no higher than the old crown.
  const sides = high ? 8 : 6,
    segments = 3,
    trunkTop = fir ? 0.85 : 0.66
  const ring = (t: number, j: number): Point => {
    const a = (j * TAU) / sides + phase,
      rr = radius * (1 - 0.82 * t) * (1 + 0.09 * Math.sin(a * 3 + t * 8))
    return plus(centre(t), [rr * Math.cos(a), 0, rr * Math.sin(a)])
  }
  for (let k = 0; k < segments; k++)
    for (let j = 0; j < sides; j++) {
      const u = (trunkTop * k) / segments,
        v = (trunkTop * (k + 1)) / segments
      b.quad(
        ring(u, j),
        ring(u, j + 1),
        ring(v, j + 1),
        ring(v, j),
        brown(k + j + seed),
        branchBark,
        1,
        v - u,
        j / sides,
        u,
      )
    }
  if (fir) {
    const pine = s.species === 1
    const levels = high ? 7 : 5,
      n = high ? 4 : 3
    const low = pine ? 0.31 : 0.17
    const step = (0.86 - low) / (levels - 1)
    for (let k = 0; k < levels; k++) {
      for (let j = 0; j < n; j++) {
        const t = low + (k + (r() - 0.5) * 0.63) * step
        const reach = w * (pine ? 0.44 - 0.27 * t : 0.46 * Math.pow(1 - t, 0.76))
        const a = phase + (j * TAU) / n + k * 2.399963 + (r() - 0.5) * 0.38
        const length = reach * (0.74 + 0.26 * r())
        const drop = length * (pine ? 0.12 + 0.33 * r() : 0.24 + 0.32 * r())
        const from = centre(t)
        const span: Point = [Math.cos(a) * length, -drop, Math.sin(a) * length]
        b.beam(from, plus(from, span), Math.max(0.012, radius * 0.24 * (1 - t)), brown(k + j), branchBark)
        const depth = Math.min(h * ((pine ? 0.16 : 0.13) - 0.055 * t), length * (0.62 + 0.34 * r()))
        const roll = (r() - 0.5) * 1.3
        canopyPatch(b, plus(from, scale(span, 0.61)), a, length * 1.22, depth, roll, s.species, drop * 1.22)
        if (high) {
          // A shorter fan leans out across the stem, alternating sides.
          const side = (k + j) % 2 ? 1 : -1
          canopyPatch(
            b,
            plus(from, scale(span, 0.72)),
            a + side * 0.84,
            length * 0.82,
            depth * 0.87,
            -side * 0.91,
            s.species,
            drop * 0.52,
          )
        }
      }
    }
  } else {
    const n = high ? 10 : 7
    for (let j = 0; j < n; j++) {
      const a = phase + j * 2.399963
      const level = j % 3,
        t = 0.51 + level * 0.14 + r() * 0.055
      const radiusX = w * (0.33 - 0.105 * level) * (0.7 + 0.3 * r())
      const p = plus(centre(t), [Math.cos(a) * radiusX, 0, Math.sin(a) * radiusX])
      const from = centre(0.22 + 0.1 * level)
      b.beam(from, p, Math.max(0.018, radius * (0.3 - 0.053 * level)), brown(j), branchBark)
      const cw = w * (0.44 - 0.052 * level),
        ch = h * (0.33 - 0.038 * level)
      canopyPatch(b, p, a, cw, ch, 0.25 + (r() - 0.5) * 0.55, s.species)
      canopyPatch(b, plus(p, [0, -h * 0.022, 0]), a + 1.22, cw * 0.82, ch * 0.87, -0.28, s.species)
      if (high) canopyPatch(b, p, a + 2.31, cw * 0.66, ch * 0.72, 0.55, s.species)
    }
  }
}

export type CrownData = ReturnType<typeof packCanopy>
export function packCanopy(b: SurfaceBatch) {
  return {
    pos: new Float32Array(b.pos),
    norm: packedNormals(b.norm),
    col: packedPalette(b.col),
    uv: new Float32Array(b.uv),
    idx: b.pos.length < 65536 * 3 ? new Uint16Array(b.idx) : new Uint32Array(b.idx),
  }
}

export function buildCanopy(sites: CanopySite[], tier: number) {
  const batch = new SurfaceBatch()
  for (const site of sites) treeVolume(batch, site, tier)
  return packCanopy(batch)
}
